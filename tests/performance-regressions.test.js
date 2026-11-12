import test from "node:test";
import assert from "node:assert/strict";
import { effectScope } from "vue";
import { mergeMessages } from "../app/services/chat.ts";
import { createChatTimeline } from "../app/services/chat-timeline.ts";
import { createCatalogReferenceData } from "../app/services/catalog-reference-data.ts";
import { useReceivedOrders } from "../app/composables/useReceivedOrders.ts";
import { bindMainButton } from "../app/services/telegram-main-button.ts";
const message = (id, extra = {}) => ({ id, sequence: id, text: "Hello", createdAt: "2026-10-30T09:00:00Z", ...extra });
const page = (items, hasMore = false) => ({ items, hasMore, totalCount: items.length });
const dto = (id, name = "iPhone 18 Pro") => ({ id, name, unitPrice: "100", images: [], options: { memory: [], color: [] } });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

test("chat merging retains unchanged records but applies status and text changes", () => {
  const previous = [message("1"), message("9007199254740993")];
  const refreshed = mergeMessages(previous, previous.map(m => ({ ...m })));
  assert.equal(refreshed[0], previous[0]);
  assert.equal(refreshed[1], previous[1]);
  const changed = mergeMessages(previous, [message("1", { status: "read" }), message("2")]);
  assert.notEqual(changed[0], previous[0]);
  assert.equal(changed[0].status, "read");
  assert.equal(changed[2], previous[1]);
  assert.deepEqual(changed.map(m => m.id), ["1", "2", "9007199254740993"]);
});
test("chat timeline preserves identities, day grouping and label overrides", () => {
  const prepare = createChatTimeline(), a = message("1"), b = message("2", { timeLabel: "09:45", dayLabel: "Сегодня" });
  const event = { statusCode: "purchased_us", changedAt: "2026-10-30T08:00:00Z" };
  const rows = prepare([a, b], [event]);
  assert.equal(rows[1].message, a);
  assert.equal(rows[1].showDay, false);
  assert.equal(rows[2].showDay, true);
  assert.equal(rows[2].timeLabel, "09:45");
  assert.equal(prepare([a, b, message("3")], [event])[0].message, rows[0].message);
  b.timeLabel = "10:00";
  assert.equal(prepare([b], [])[0].timeLabel, "10:00");
  event.statusCode = "received_moscow";
  assert.equal(prepare([], [event])[0].message.text, "Поступление на склад в Москве");
  assert.equal(prepare([message("4", { createdAt: "bad" })], [])[0].dayLabel, "Дата не указана");
});

test("received pagination loads only new pages, keeps delivered records and sorts them", async () => {
  const offsets = [], details = [], scope = effectScope();
  const service = {
    orders: async ({ offset }) => { offsets.push(offset); return page(Array.from({ length: 20 }, (_, i) => ({ id: String(offset + i) })), offset < 40); },
    order: async id => { details.push(id); return { id, delivery: { deliveredAt: `2026-10-${String(1 + Number(id) % 28).padStart(2, '0')}T12:00:00Z` } }; },
  };
  const received = scope.run(() => useReceivedOrders(service));
  try {
    await received.load(); await received.load(true); await received.load(true); await received.load(true);
    assert.deepEqual(offsets, [0, 20, 40]);
    assert.equal(details.length, 60);
    assert.equal(received.data.value.items.length, 60);
    assert.equal(received.data.value.hasMore, false);
  } finally { scope.stop(); }
});
test("received retry repeats only the failed page and does not advance past errors", async () => {
  const offsets = [], scope = effectScope(); let fail = true;
  const received = scope.run(() => useReceivedOrders({
    orders: async ({ offset }) => { offsets.push(offset); if (offset === 1 && fail) throw Error("offline"); return page([{ id: String(offset) }], offset === 0); },
    order: async id => ({ id, delivery: { deliveredAt: "2026-10-15T12:00:00Z" } }),
  }));
  try {
    await received.load(); await received.load(true);
    assert.equal(received.error.value, "offline"); fail = false; await received.retry();
    assert.deepEqual(offsets, [0, 1, 1]);
    assert.deepEqual(received.data.value.items.map(o => o.id), ["0", "1"]);
    await received.load(); assert.equal(offsets.at(-1), 0); assert.equal(received.data.value.items.length, 1);
  } finally { scope.stop(); }
});
test("received empty delivered page can continue; disposal rejects late results", async () => {
  const scope = effectScope(), pending = deferred(); let captured;
  const received = scope.run(() => useReceivedOrders({
    orders: async ({ offset }, signal) => { captured = signal; return offset ? pending.promise : page([{ id: "cancelled" }], true); },
    order: async id => ({ id, delivery: null }),
  }));
  await received.load(); assert.equal(received.data.value.items.length, 0); assert.equal(received.data.value.hasMore, true);
  const more = received.load(true); scope.stop(); assert.equal(captured.aborted, true);
  pending.resolve(page([{ id: "late" }])); await more; assert.equal(received.data.value, null);
});

test("catalog shares category requests with accessories and reuses sibling results", async () => {
  const calls = [], pending = deferred();
  const cache = createCatalogReferenceData({
    categories: () => { calls.push("categories"); return pending.promise; },
    products: async params => { calls.push(params.categoryId || params.q); return page([dto(params.categoryId ? "case" : "pro")]); },
  });
  try {
    const cats = cache.categories(), accessories = cache.accessories();
    pending.resolve(page([{ id: "extras", name: "Аксессуары" }]));
    await Promise.all([cats, accessories, cache.models("18"), cache.models("18")]);
    await cache.accessories(); await cache.categories(); await cache.models("18");
    assert.equal(calls.filter(c => c === "categories").length, 1);
    assert.equal(calls.filter(c => c === "extras").length, 1);
    assert.equal(calls.filter(c => c === "iPhone 18").length, 1);
  } finally { cache.dispose(); }
});
test("catalog expiry and explicit retry refresh data, failed responses are not cached", async () => {
  let now = 0, calls = 0, fail = true;
  const cache = createCatalogReferenceData({
    categories: async () => { calls++; if (fail) throw Error("offline"); return page([]); }, products: async () => page([]),
  }, () => now);
  try {
    await assert.rejects(cache.categories(), /offline/); fail = false;
    await cache.categories(); await cache.categories(); assert.equal(calls, 2);
    now = 60_001; await cache.categories(); assert.equal(calls, 3);
    await cache.categories(true); assert.equal(calls, 4);
  } finally { cache.dispose(); }
});
test("catalog disposal aborts shared requests and discards non-cooperating late responses", async () => {
  const pending = deferred(); let signal;
  const cache = createCatalogReferenceData({ categories: (_, s) => { signal = s; return pending.promise; }, products: async () => page([]) });
  const result = cache.categories(); cache.dispose(); assert.equal(signal.aborted, true);
  pending.resolve(page([])); await assert.rejects(result, { name: "AbortError" });
  assert.throws(() => cache.categories(), { name: "AbortError" });
});

test("MainButton ignores identical state, updates changed fields only, and stops after disposal", () => {
  const calls = [];
  const button = Object.fromEntries(["onClick", "offClick", "setText", "setParams", "disable", "showProgress", "hideProgress", "enable", "show", "hide"].map(key => [key, (...args) => calls.push([key, ...args])]));
  const binding = bindMainButton({ initData: "fixture", MainButton: button, isVersionAtLeast: () => true }, () => {});
  const state = { text: "Оплатить 100 ₽", visible: true, busy: false };
  binding.update(state); const initial = calls.length;
  for (let i = 0; i < 30; i++) binding.update(state);
  assert.equal(calls.length, initial);
  binding.update({ ...state, text: "Оплатить 200 ₽" }); assert.deepEqual(calls.slice(initial), [["setText", "Оплатить 200 ₽"]]);
  const beforeBusy = calls.length; binding.update({ ...state, text: "Оплатить 200 ₽", busy: true });
  assert.deepEqual(calls.slice(beforeBusy), [["disable"], ["showProgress", false]]);
  binding.destroy(); const destroyed = calls.length; binding.update(state); binding.destroy(); assert.equal(calls.length, destroyed);
});

test("received tabs reuse a fresh cursor, refresh the loaded prefix and forget revoked rows", async () => {
  const offsets = [], cache = {value:null};
  let failure = 0;
  const service = {
    orders: async ({offset}) => { offsets.push(offset); return page([{id:String(offset)}],offset===0); },
    order: async id => { if(failure) throw Object.assign(new Error("failed"),{status:failure}); return {id,delivery:{deliveredAt:"2026-10-01T00:00:00Z"}}; }
  };
  const mount = () => { const scope=effectScope();return {scope,tab:scope.run(()=>useReceivedOrders(service,cache))}; };
  let {scope,tab}=mount();
  await tab.enter(); scope.stop(); ({scope,tab}=mount());
  await tab.enter(); await tab.load(true);
  assert.deepEqual(offsets,[0,1]);
  scope.stop(); ({scope,tab}=mount()); await tab.enter(); assert.equal(tab.data.value.items.length,2);
  assert.deepEqual(offsets,[0,1]);
  cache.value.readAt-=60_001; await tab.enter(); assert.deepEqual(offsets,[0,1,0,1]);
  failure=503; await tab.load(); assert.equal(tab.refreshError.value,"failed"); assert.equal(tab.data.value.items.length,2);
  failure=403; await tab.retry(); assert.equal(tab.data.value,null);assert.equal(cache.value,null);
  failure=0; await tab.retry(); assert.equal(tab.data.value.items.length,1);assert.equal(offsets.at(-1),0);
  scope.stop();
});
