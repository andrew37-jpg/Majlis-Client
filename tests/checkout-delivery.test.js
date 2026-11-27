import test from "node:test";
import assert from "node:assert/strict";
import { createCheckoutDelivery } from "../app/services/checkout-delivery.ts";

test("delivery distinguishes writing, conflict and readback", async () => {
  const saved = { id: "A", revision: 2 },
    fresh = { ...saved, revision: 3 };
  for (const [writeError, readError, expected] of [
    [0, 0, "saved"],
    [0, 503, "savedWithoutRefresh"],
    [409, 0, "conflict"],
    [409, 503, "conflict"],
    [503, 0, "unconfirmed"],
  ]) {
    let puts = 0,
      gets = 0;
    const save = createCheckoutDelivery({
      selectDelivery: async () => {
        puts++;
        if (writeError)
          throw Object.assign(new Error("PUT"), { status: writeError });
        return saved;
      },
      order: async () => {
        gets++;
        if (readError)
          throw Object.assign(new Error("GET"), { status: readError });
        return fresh;
      },
    });
    const result = await save("A", {}, new AbortController().signal);
    assert.equal(result.kind, expected);
    assert.equal(puts, 1);
    assert.equal(gets, writeError === 503 ? 0 : 1);
    assert.equal(
      result.order,
      writeError === 503 || (writeError && readError)
        ? undefined
        : readError
          ? saved
          : fresh,
    );
  }
});
test("parallel tap and unmount do not replay delivery or apply the late response", async () => {
  let finish,
    reads = 0,
    puts = 0;
  const save = createCheckoutDelivery({
    selectDelivery: () => {
      puts++;
      return new Promise((r) => (finish = r));
    },
    order: async () => {
      reads++;
    },
  });
  const c = new AbortController(),
    first = save("A", {}, c.signal);
  assert.equal((await save("A", {}, c.signal)).kind, "busy");
  c.abort();
  finish({ id: "A" });
  assert.equal((await first).kind, "aborted");
  assert.equal(puts, 1);
  assert.equal(reads, 0);
});
