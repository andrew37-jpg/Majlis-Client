import test from "node:test";
import assert from "node:assert/strict";
import {
  detailPresentation,
  detailTimeline,
} from "../app/services/order-detail-presentation.js";
import { orderReferenceFixture } from "./fixtures/order-reference.js";
test("six detail reference variants preserve payment, transit, pickup and receipt states", () => {
  for (const [index, kind] of [
    "payment",
    "transit",
    "transit",
    "transit",
    "ready",
    "received",
  ].entries())
    assert.equal(
      detailPresentation(
        orderReferenceFixture("order-ref-" + (index + 1)).orders[0],
      ).kind,
      kind,
    );
});
test("receipt cannot offer a second payment even if stale payment fields still look payable", () => {
  const order = orderReferenceFixture("order-ref-1").orders[0];
  order.delivery.deliveredAt = "2026-10-15T12:00:00Z";
  const view = detailPresentation(order);
  assert.equal(view.kind, "received");
  assert.equal(view.action, null);
  assert.equal(view.showProgress, false);
});
test("tracking number alone is not readiness and a terminal order is not a payment action", () => {
  const order = orderReferenceFixture("order-ref-2").orders[0];
  order.delivery.trackingNumber = "123";
  assert.equal(detailPresentation(order).action, null);
  order.statusCode = "awaiting_confirmation";
  order.paymentStatus = "unpaid";
  order.isCompleted = true;
  assert.equal(detailPresentation(order).action, null);
});
test("expanded timeline is one server sequence: dates never mark a planned step completed", () => {
  const rows = detailTimeline(orderReferenceFixture("order-ref-3").orders[0]);
  assert.equal(rows.length, 8);
  assert.equal(rows[0].date, "04.10");
  assert.equal(rows[3].state, "active");
  assert.equal(rows[4].state, "planned");
  assert.equal(rows[4].date, "—");
  assert.equal(rows[7].state, "planned");
  assert.equal(rows[7].date, "≈ 21.10");
});
test("missing schedule falls back to published events without adding eight fictitious stages", () => {
  const order = orderReferenceFixture("order-ref-2").orders[0];
  order.schedule = null;
  assert.equal(detailTimeline(order).length, order.history.length);
  assert.deepEqual(detailTimeline({ history: [] }), []);
});
test("count badge uses provided quantities without assuming two items for every product", () => {
  assert.equal(
    detailPresentation(orderReferenceFixture("order-ref-1").orders[0]).count,
    2,
  );
  assert.equal(
    detailPresentation(orderReferenceFixture("order-ref-6").orders[0]).count,
    1,
  );
  assert.equal(
    detailPresentation({ items: [{ quantity: 3 }, { quantity: 2 }] }).count,
    5,
  );
});
