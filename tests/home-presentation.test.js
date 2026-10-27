import test from "node:test";
import assert from "node:assert/strict";
import { homePresentation } from "../app/services/home-presentation.js";
import { homeReferenceFixture } from "./fixtures/home-reference.js";
test("home reference scenarios select payment, checking, ready and cancelled layouts from DTO facts", () => {
  const kinds = [
    "transit",
    "transit",
    "payment",
    "checking",
    "ready",
    "cancelled",
    "transit",
  ];
  for (let i = 1; i <= 7; i++)
    assert.equal(
      homePresentation(homeReferenceFixture("home-ref-" + i).orders[0]).kind,
      kinds[i - 1],
    );
});
test("refund alone does not imply cancellation and payment never overrides delivered/completed status", () => {
  assert.equal(
    homePresentation({ paymentStatus: "refunded", isCompleted: false }).kind,
    "transit",
  );
  assert.notEqual(
    homePresentation({
      isCompleted: true,
      statusCode: "awaiting_payment",
      payment: { status: "pending" },
    }).kind,
    "checking",
  );
});
test("delay uses a documented changed baseline rather than the current date", () => {
  assert.equal(
    homePresentation(homeReferenceFixture("home-ref-2").orders[0]).delayed,
    true,
  );
  const value = homeReferenceFixture("home-ref-1").orders[0];
  assert.equal(homePresentation(value).delayed, false);
  value.schedule = value.schedule.map(
    ({ baselineFrom, baselineTo, ...s }) => s,
  );
  assert.equal(homePresentation(value).hasBaseline, false);
  assert.equal(homePresentation(value).delayed, false);
});
test("tracking number alone cannot make the order ready for pickup", () => {
  assert.equal(
    homePresentation({
      statusName: "В пути",
      delivery: { trackingNumber: "123" },
    }).kind,
    "transit",
  );
  assert.equal(
    homePresentation({
      statusName: "Можно забирать",
      delivery: { deliveredAt: "2026-10-15T12:00:00Z" },
    }).kind,
    "transit",
  );
});
import { loadHomeOrders } from "../app/services/home-orders.js";
import {
  homeEventTime,
  homeDateRange,
} from "../app/services/home-presentation.js";
test("home never loses an active order behind the first page of completed orders", async () => {
  const calls = [];
  const first = homeReferenceFixture("home-ref-1").orders[0];
  const service = {
    orders: async (p) => {
      calls.push(p.scope);
      return {
        items:
          p.scope === "active"
            ? [first]
            : [{ ...first, id: "other", isCompleted: true }],
      };
    },
    summary: async () => ({ total: 100, active: 1, completed: 99 }),
    order: async () => first,
  };
  const result = await loadHomeOrders(service);
  assert.deepEqual(calls, ["active", "completed"]);
  assert.equal(result.first.id, first.id);
  assert.equal(result.orders.length, 2);
});
test("completed list failure retains active orders and exposes retry; empty mistaken for no orders is rejected", async () => {
  const first = homeReferenceFixture("home-ref-1").orders[0];
  let active = [first];
  const service = {
    orders: async (p) => {
      if (p.scope === "completed") throw Error("Нет связи");
      return { items: active };
    },
    summary: async () => ({ total: 1, completed: 1 }),
    order: async () => first,
  };
  const result = await loadHomeOrders(service);
  assert.equal(result.first.id, first.id);
  assert.equal(result.completedError, "Нет связи");
  active = [];
  await assert.rejects(loadHomeOrders(service), /Нет связи/);
});
test("event relative time does not invent a recent time for old or future events; full date stays valid", () => {
  const now = Date.parse("2026-10-27T10:00:00Z");
  assert.equal(homeEventTime("2026-10-27T01:00:00Z", now), "9 ч назад");
  assert.equal(homeEventTime("2026-10-10T01:00:00Z", now), "10.10");
  assert.equal(homeEventTime("invalid", now), "—");
  assert.equal(homeDateRange("2026-11-02", "2026-11-04"), "2–4 ноября");
  assert.equal(homeDateRange("2026-11-04", "2026-11-02"), "Срок уточняется");
});
