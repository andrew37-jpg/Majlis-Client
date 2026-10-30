import test from "node:test";
import assert from "node:assert/strict";
import {
  detailPresentation,
  detailTimeline,
} from "../app/services/order-detail-presentation.ts";
import { orderReferenceFixture } from "./fixtures/order-reference.js";
test("detail variants preserve payment, transit and receipt facts; unapproved pickup stays neutral", () => {
  for (const [index, kind] of [
    "payment",
    "transit",
    "transit",
    "transit",
    "unknown",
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
test("timeline consists only of actual statusHistory transitions", () => {
  const order = orderReferenceFixture("order-ref-3").orders[0];
  const rows = detailTimeline(order);
  assert.equal(rows.length, order.statusHistory.length);
  assert.equal(rows[0].date, "04.10");
  assert.equal(rows.at(-1).state, "active");
  assert.ok(rows.every(row => row.state !== "planned" && !row.date.startsWith("≈")));
});
test("missing statusHistory never creates fictional events", () => {
  assert.deepEqual(detailTimeline({}), []);
  assert.deepEqual(detailTimeline({ statusHistory: [] }), []);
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
