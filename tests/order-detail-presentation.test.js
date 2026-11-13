import { baseOrder } from "./fixtures/base-order.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  detailPresentation,
  detailTimeline,
  detailTrackingRows,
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
  assert.ok(
    rows.every((row) => row.state !== "planned" && !row.date.startsWith("≈")),
  );
});
test("missing statusHistory never creates fictional events", () => {
  assert.deepEqual(detailTimeline(baseOrder), []);
  assert.deepEqual(detailTimeline({ ...baseOrder, statusHistory: [] }), []);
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
    detailPresentation({
      ...baseOrder,
      items: [{ quantity: 3 }, { quantity: 2 }],
    }).count,
    5,
  );
});

const transition = (statusCode, changedAt = "2026-11-03T10:00:00Z") => ({
  statusCode,
  changedAt,
});
test("tracking separates actual transitions, current status and undated future stages", () => {
  const order = {
    ...baseOrder,
    statusCode: "purchased_us",
    paymentStatus: "paid",
    statusHistory: [transition("purchased_us")],
  };
  const rows = detailTrackingRows(order);
  assert.equal(rows.length, 10);
  assert.equal(rows[0].source, "history");
  assert.equal(rows[0].state, "active");
  assert.equal(rows[0].date, "03.11");
  assert.ok(
    rows
      .slice(1)
      .every(
        (row) =>
          row.source === "plan" &&
          row.state === "planned" &&
          row.date === "—" &&
          row.startedAt === null,
      ),
  );
  assert.equal(rows.at(-1).statusCode, "received_moscow");
  assert.equal(detailPresentation(order).next.workingDayValue, "2–3");
});
test("missing history shows current DTO status without inventing its date or skipped events", () => {
  const order = {
    ...baseOrder,
    statusCode: "departed_us",
    paymentStatus: "paid",
    statusHistory: [],
  };
  const rows = detailTrackingRows(order);
  assert.equal(rows[0].source, "current");
  assert.equal(rows[0].state, "active");
  assert.equal(rows[0].date, "—");
  assert.equal(rows.length, 7);
  assert.ok(rows.every((row) => row.state !== "completed"));
  assert.equal(detailPresentation(order).currentDate, null);
});
test("tracking preserves repeated transitions and unknown events on a return to an earlier stage", () => {
  const statusHistory = [
    transition("purchased_us"),
    transition("customs"),
    transition("new_code"),
    transition("received_us"),
    transition("received_us"),
  ];
  const rows = detailTrackingRows({
    ...baseOrder,
    statusCode: "received_us",
    paymentStatus: "paid",
    statusHistory,
  });
  assert.deepEqual(
    rows.filter((row) => row.source === "history").map((row) => row.statusCode),
    statusHistory.map((row) => row.statusCode),
  );
  assert.equal(new Set(rows.map((row) => row.key)).size, rows.length);
  assert.equal(rows.filter((row) => row.state === "active").length, 1);
  assert.equal(
    rows.find((row) => row.source === "plan").statusCode,
    "international_carrier",
  );
});
test("confirmation, unknown, completed and delivered orders do not gain fabricated delivery stages", () => {
  const pending = detailTrackingRows({
    ...baseOrder,
    statusCode: "confirmed",
    paymentStatus: "paid",
  });
  assert.equal(pending[0].statusCode, "confirmed");
  assert.equal(pending[0].date, "—");
  assert.equal(pending.filter((row) => row.source === "plan").length, 10);
  for (const extra of [
    { statusCode: "unapproved" },
    { isCompleted: true },
    { delivery: { deliveredAt: "2026-11-04T10:00:00Z" } },
  ]) {
    const order = {
      ...baseOrder,
      statusCode: "received_us",
      paymentStatus: "paid",
      statusHistory: [transition("received_us")],
      ...extra,
    };
    assert.ok(
      detailTrackingRows(order).every((row) => row.source === "history"),
    );
    if (!extra.statusCode) assert.equal(detailPresentation(order).next, null);
  }
  assert.equal(
    detailTrackingRows({
      ...baseOrder,
      statusCode: "received_moscow",
      paymentStatus: "paid",
    }).length,
    1,
  );
});
test("stale history cannot put a different transition date next to the current status", () => {
  const order = {
    ...baseOrder,
    statusCode: "received_us",
    paymentStatus: "paid",
    statusHistory: [transition("purchased_us")],
  };
  assert.equal(detailPresentation(order).currentLabel, "Склад США");
  assert.equal(detailPresentation(order).currentDate, null);
  assert.equal(
    detailTrackingRows(order).find((row) => row.state === "active").source,
    "current",
  );
});
