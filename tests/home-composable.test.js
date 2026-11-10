import test from "node:test";
import assert from "node:assert/strict";
import { effectScope, ref } from "vue";
import { useHomeOrders } from "../app/composables/useHomeOrders.ts";
const settle = () => new Promise((r) => setImmediate(r));
function setup(overrides = {}, selectedId) {
  const scope = effectScope();
  const service = {
    orders: async ({ scope }) => ({
      items:
        scope === "active"
          ? [{ id: "a" }, { id: "b" }]
          : [{ id: "c", isCompleted: true }],
    }),
    summary: async () => ({ total: 3, completed: 1 }),
    order: async (id) => ({ id }),
    ...overrides,
  };
  return { scope, home: scope.run(() => useHomeOrders(service, selectedId)) };
}
test("home keeps featured order and active/completed grouping", async () => {
  const f = setup();
  try {
    await settle();
    assert.equal(f.home.order.value.id, "a");
    assert.deepEqual(
      f.home.activeOrders.value.map((x) => x.id),
      ["a", "b"],
    );
    assert.deepEqual(
      f.home.completedOrders.value.map((x) => x.id),
      ["c"],
    );
    assert.equal(f.home.loading.value, false);
  } finally {
    f.scope.stop();
  }
});
test("home load failure supports manual retry", async () => {
  let fail = true;
  const f = setup({
    summary: async () => {
      if (fail) throw Error("offline");
      return { total: 2, completed: 0 };
    },
  });
  try {
    await settle();
    assert.equal(f.home.error.value, "offline");
    fail = false;
    await f.home.load();
    assert.equal(f.home.order.value.id, "a");
    assert.equal(f.home.error.value, "");
  } finally {
    f.scope.stop();
  }
});
test("verification prevents concurrent calls and aborts on exit without replacing data", async () => {
  globalThis.document = { visibilityState: "visible" };
  let calls = 0,
    finish,
    signal;
  const f = setup({
    order: async (id, s) => {
      if (id !== "a") return { id };
      calls++;
      if (calls === 1) return { id };
      signal = s;
      return new Promise((r) => (finish = r));
    },
  });
  try {
    await settle();
    const pending = f.home.verify();
    await f.home.verify();
    assert.equal(calls, 2);
    assert.equal(f.home.pending.value, true);
    f.scope.stop();
    assert.equal(signal.aborted, true);
    finish({ id: "a", statusName: "late" });
    await pending;
    assert.notEqual(f.home.order.value.statusName, "late");
  } finally {
    f.scope.stop();
    delete globalThis.document;
  }
});

for (const completed of [false, true]) {
  test(`home lists its only order when completed=${completed}`, async () => {
    const item = { id: "only", isCompleted: completed };
    const f = setup({
      orders: async ({ scope }) => ({ items: (scope === "completed") === completed ? [item] : [] }),
      summary: async () => ({ total: 1, completed: Number(completed) }),
      order: async () => item,
    });
    try {
      await settle();
      assert.equal(f.home.order.value.id, "only");
      assert.deepEqual(f.home.activeOrders.value.map(x => x.id), completed ? [] : ["only"]);
      assert.deepEqual(f.home.completedOrders.value.map(x => x.id), completed ? ["only"] : []);
    } finally { f.scope.stop(); }
  });
}
test("home list reflects verified server state of the featured order", async () => {
  globalThis.document = { visibilityState: "visible" };
  let completed = false;
  const f = setup({ order: async id => ({ id, isCompleted: completed }) });
  try {
    await settle();
    completed = true;
    await f.home.verify();
    assert.deepEqual(f.home.activeOrders.value.map(x => x.id), ["b"]);
    assert.deepEqual(f.home.completedOrders.value.map(x => x.id), ["a", "c"]);
  } finally { f.scope.stop(); delete globalThis.document; }
});

test("background home refresh synchronizes hero and all list rows without clearing them", async () => {
  let stage = "purchased_us";
  const f = setup({
    orders: async () => ({ items: [{ id: "a", statusCode: stage }, { id: "b", statusCode: stage }] }),
    summary: async () => ({ total: 2, completed: 0 }),
    order: async id => ({ id, statusCode: stage }),
  });
  try {
    await settle(); stage = "received_moscow";
    const work = f.home.refresh();
    assert.equal(f.home.order.value.statusCode, "purchased_us");
    assert.equal(f.home.loading.value, false);
    await work;
    assert.equal(f.home.order.value.statusCode, stage);
    assert.ok(f.home.activeOrders.value.every(o => o.statusCode === stage));
  } finally { f.scope.stop(); }
});
test("selected order keeps its own city/status on refresh and ignores late responses for another order", async () => {
 const selected=ref('b'); let finish;
 const a={id:'a',statusCode:'customs',delivery:{city:'Москва'},items:[{imageUrl:'https://images.test/a.png'}]};
 const b={id:'b',statusCode:'received_us',delivery:{city:'Иваново'},items:[{imageUrl:'https://images.test/b.png'}]};
 let slow=false;
 const f=setup({summary:async()=>({total:2,completed:0}),orders:async()=>({items:[a,b]}),order:async id=>{
   if(id==='b'&&slow)return new Promise(r=>finish=r);return id==='a'?a:b;
 }},selected);
 try {
  await settle();assert.equal(f.home.order.value.id,'b');assert.equal(f.home.order.value.delivery.city,'Иваново');
  await f.home.refresh();assert.equal(f.home.order.value.id,'b');
  slow=true;const previous=f.home.refresh();await settle();selected.value='a';await settle();
  assert.equal(f.home.order.value.id,'a');finish({...b,statusCode:'received_moscow'});await previous;
  assert.equal(f.home.order.value.id,'a');assert.equal(f.home.order.value.statusCode,'customs');
  selected.value='missing';await settle();assert.equal(f.home.order.value.id,'a');
 }finally{f.scope.stop();}
});

test("home hydrates summary thumbnails without blocking rows or overwriting refreshed order facts", async () => {
  const calls = [], finish = new Map();
  let statusCode = "purchased_us";
  const f = setup({
    orders: async ({ scope }) => ({ items: (scope === "active" ? ["a", "b"] : ["c"]).map(id => ({
      id, statusCode, total: "200", isCompleted: id === "c",
    })) }),
    order: async id => {
      calls.push(id);
      if (id === "a") return { id, statusCode, items: [{ imageUrl: "https://images.test/a.png" }] };
      return new Promise(resolve => finish.set(id, resolve));
    },
  });
  try {
    await settle();
    assert.equal(f.home.loading.value, false);
    assert.equal(f.home.orders.value.length, 3);
    assert.deepEqual(calls, ["a", "b", "c"]);
    statusCode = "received_moscow";
    await f.home.refresh();
    for (const id of ["b", "c"]) finish.get(id)({
      id, statusCode: "purchased_us", total: "100", isCompleted: false,
      items: [{ imageUrl: `https://images.test/${id}.png` }],
    });
    await settle();
    for (const row of f.home.orders.value) {
      assert.equal(row.items[0].imageUrl, `https://images.test/${row.id}.png`);
      assert.equal(row.statusCode, "received_moscow");
      if (row.id !== "a") assert.equal(row.total, "200");
    }
    assert.deepEqual(f.home.completedOrders.value.map(row => row.id), ["c"]);
    await f.home.refresh();
    assert.ok(f.home.orders.value.every(row => row.items?.[0]?.imageUrl));
    assert.equal(calls.filter(id => id === "b").length, 1);
    assert.equal(calls.filter(id => id === "c").length, 1);
  } finally { f.scope.stop(); }
});

test("home retries failed thumbnail reads on background refresh and skips unchanged orders without photos", async () => {
  let fail = true;
  const calls = [];
  const f = setup({ order: async id => {
    calls.push(id);
    if (id === "b" && fail) throw Error("image detail offline");
    return { id, items: id === "c" ? [] : [{ imageUrl: `https://images.test/${id}.png` }] };
  } });
  try {
    await settle();
    assert.equal(f.home.error.value, "");
    assert.equal(f.home.activeOrders.value.length, 2);
    assert.equal(f.home.activeOrders.value[1].items, undefined);
    fail = false;
    await f.home.refresh(); await settle();
    assert.equal(f.home.activeOrders.value[1].items[0].imageUrl, "https://images.test/b.png");
    assert.equal(f.home.completedOrders.value[0].items, undefined);
    assert.equal(calls.filter(id => id === "c").length, 1);
  } finally { f.scope.stop(); }
});

test("home cancels thumbnail work on reload/disposal and ignores old responses", async () => {
  const pending = [];
  const f = setup({ order: async (id, signal) => {
    if (id !== "b") return { id };
    return new Promise(resolve => pending.push({ resolve, signal }));
  } });
  try {
    await settle();
    assert.equal(pending.length, 1);
    await f.home.load(); await settle();
    assert.equal(pending[0].signal.aborted, true);
    assert.equal(pending.length, 2);
    pending[0].resolve({ id: "b", items: [{ imageUrl: "https://images.test/stale.png" }] });
    await settle();
    assert.equal(f.home.activeOrders.value[1].items, undefined);
    f.scope.stop();
    assert.equal(pending[1].signal.aborted, true);
    pending[1].resolve({ id: "b", items: [{ imageUrl: "https://images.test/late.png" }] });
    await settle();
    assert.equal(f.home.activeOrders.value[1].items, undefined);
  } finally { f.scope.stop(); }
});

test("missing optional completed count still loads completed orders and exposes failed reads", async () => {
  let offline = true;
  const item = { id: "archived", isCompleted: true };
  const f = setup({
    summary: async () => ({}),
    orders: async ({ scope }) => {
      if (scope === "active") return { items: [] };
      if (offline) throw new Error("archive offline");
      return { items: [item] };
    },
    order: async () => item,
  });
  try {
    await settle();
    assert.equal(f.home.error.value, "archive offline");
    offline = false;
    await f.home.load();
    assert.deepEqual(f.home.completedOrders.value.map(row => row.id), ["archived"]);
  } finally {
    f.scope.stop();
  }
});
