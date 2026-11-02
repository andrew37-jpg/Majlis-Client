import test from "node:test";
import assert from "node:assert/strict";
import { effectScope } from "vue";
import { useHomeOrders } from "../app/composables/useHomeOrders.ts";
const settle = () => new Promise((r) => setImmediate(r));
function setup(overrides = {}) {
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
  return { scope, home: scope.run(() => useHomeOrders(service)) };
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
