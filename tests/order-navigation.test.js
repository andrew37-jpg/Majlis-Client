import { baseOrder } from "./fixtures/base-order.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  orderPaymentAction,
  orderLocation,
  usesOrderDetails,
  orderBackLocation,
  orderEntryView,
} from "../app/services/order-navigation.ts";
import { statusHistoryRows } from "../app/services/order-schedule.ts";
const waiting = {
  ...baseOrder,
  statusCode: "awaiting_confirmation",
  requiresDeliverySelection: true,
};
test("home payment starts checkout even before delivery is selected; no terminal/review payment", () => {
  assert.equal(orderPaymentAction(waiting), "pay");
  assert.equal(
    orderPaymentAction({
      ...baseOrder,
      statusCode: "awaiting_payment",
      clientConfirmedAt: "2026-10-25",
    }),
    "pay",
  );
  for (const patch of [
    { isCompleted: true },
    { statusCode: "cancelled" },
    { statusCode: "unknown" },
    { payment: { requiresReview: true } },
    { payment: { confirmedAt: "2026-10-25" } },
  ])
    assert.equal(orderPaymentAction({ ...waiting, ...patch }), null);
  assert.equal(orderPaymentAction({ ...baseOrder, statusCode: "awaiting_payment" }), null);
});
test("creating payment resumes verification instead of preparing a second transaction", () => {
  assert.equal(
    orderPaymentAction({ ...waiting, payment: { status: "creating" } }),
    "check",
  );
});
test("all stages targets the same order details and preserves the home return route", () => {
  const target = orderLocation("order-123", "history", "home");
  assert.equal(target.path, "/orders/order-123");
  assert.equal(usesOrderDetails(target.query), true);
  assert.equal(usesOrderDetails({ history: "1" }), true);
  assert.equal(orderBackLocation(target.query), "/");
  assert.equal(orderBackLocation({}), "/orders");
  assert.deepEqual(orderLocation("order-123", "checkout", "home").query, {
    checkout: "1",
    from: "home",
  });
});
test("paid reopen enters tracking; only explicit checkout may show server-confirmed receipt", () => {
  const paid = { ...waiting, payment: { confirmedAt: "2026-10-25" } };
  assert.equal(orderEntryView(paid, {}), "details");
  assert.equal(orderEntryView(paid, { checkout: "1" }), "success");
  assert.equal(
    orderEntryView(waiting, { paid: "true", success: "1" }),
    "checkout",
  );
  assert.equal(
    orderEntryView({ ...waiting, statusCode: "in_transit" }, { checkout: "1" }),
    "details",
  );
});
test("history keeps repeat codes and sorts equal timestamps stably", () => {
  const rows = statusHistoryRows([
    { statusCode: "received_us", changedAt: "2026-10-25T12:00:00Z" },
    { statusCode: "purchased_us", changedAt: "2026-10-25T10:00:00Z" },
    { statusCode: "purchased_us", changedAt: "2026-10-25T12:00:00Z" },
  ], "purchased_us");
  assert.deepEqual(rows.map(r => r.event.statusCode), ["purchased_us", "received_us", "purchased_us"]);
  assert.deepEqual(rows.map(r => r.state), ["completed", "completed", "active"]);
});
test("absent history remains empty; invalid dates and unknown codes are retained safely", () => {
  assert.deepEqual(statusHistoryRows(null), []);
  const [row] = statusHistoryRows([{statusCode:"future_status", changedAt:"invalid"}]);
  assert.equal(row.name, "Статус уточняется");
  assert.equal(row.timestamp, 0);
});

// Cancelled/expired checkout URLs must not be reused even when expiresAt is in the future.
import { paymentState } from "../app/services/payments.ts";
test("cancelled and expired payments discard old checkout links while allowing server retry", () => {
  for (const status of ["cancelled", "canceled", "expired"]) {
    const state = paymentState({
      ...baseOrder,
      statusCode: "awaiting_payment",
      clientConfirmedAt: "2026-10-25",
      payment: {
        status,
        checkoutUrl: "https://bank.example.test/old",
        expiresAt: "2099-01-01",
      },
    });
    assert.equal(state.checkoutUrl, null);
    assert.equal(state.canPrepare, true);
  }
});

import { money, splitMoneyLabel } from "../app/services/adapters/order.ts";
test("currency styling preserves the exact shared formatted amount, including fractional totals", () => {
  for (const currency of ["RUB", "USD", "EUR"])
    for (const value of [109000, 114500, 1250.35]) {
      const label = money(value, currency),
        parts = splitMoneyLabel(label);
      assert.ok(parts.unit);
      assert.equal(parts.amount + "\u00a0" + parts.unit, label);
    }
  assert.deepEqual(splitMoneyLabel("—"), { amount: "—", unit: "" });
});
