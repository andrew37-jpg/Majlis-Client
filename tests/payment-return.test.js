import test from "node:test";
import assert from "node:assert/strict";
import { observePaymentReturn } from "../app/services/payment-return.ts";
import { createRequestSender } from "../app/services/requests.ts";

test("bank return is one read, hidden events do not consume it, disposal stops listeners", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const win = new EventTarget(),
    doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let reads = 0;
  const observe = observePaymentReturn(
    async () => {
      reads++;
    },
    win,
    doc,
  );
  win.dispatchEvent(new Event("focus"));
  t.mock.timers.tick(200);
  assert.equal(reads, 0);
  observe.arm();
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(200);
  assert.equal(reads, 0);
  doc.visibilityState = "visible";
  for (const name of ["focus", "pageshow"]) win.dispatchEvent(new Event(name));
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(200);
  assert.equal(reads, 1);
  win.dispatchEvent(new Event("focus"));
  t.mock.timers.tick(10000);
  assert.equal(reads, 1);
  observe.arm();
  win.dispatchEvent(new Event("focus"));
  observe.dispose();
  t.mock.timers.tick(200);
  assert.equal(reads, 1);
});

test("session-owned send state survives remount, retries one record and renews after success", async () => {
  const state = {},
    records = new Map(),
    keys = [];
  let lost = true,
    serial = 0;
  const server = async (id, body, key) => {
    keys.push(key);
    if (!records.has(key)) records.set(key, { id: key, orderId: id, ...body });
    if (lost) {
      lost = false;
      throw new Error("response lost");
    }
    return records.get(key);
  };
  const make = () => createRequestSender(server, () => String(++serial), state);
  await assert.rejects(make()("order", "contact_manager", " Where? "));
  await make()("order", "contact_manager", "Where?");
  assert.deepEqual(keys, ["1", "1"]);
  assert.equal(records.size, 1);
  await make()("order", "contact_manager", "Where?");
  assert.equal(keys[2], "2");
  assert.equal(records.size, 2);
});
