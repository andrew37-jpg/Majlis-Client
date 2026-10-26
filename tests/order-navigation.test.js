import test from "node:test";
import assert from "node:assert/strict";
import {
  orderPaymentAction,
  orderLocation,
  usesOrderDetails,
  orderBackLocation,
  orderEntryView,
} from "../app/services/order-navigation.js";
import { scheduleRows } from "../app/services/order-schedule.js";
const waiting = {
  statusCode: "awaiting_confirmation",
  requiresDeliverySelection: true,
};
test("home payment starts checkout even before delivery is selected; no terminal/review payment", () => {
  assert.equal(orderPaymentAction(waiting), "pay");
  assert.equal(
    orderPaymentAction({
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
  assert.equal(orderPaymentAction({ statusCode: "awaiting_payment" }), null);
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
test("schedule separates planned dates from actual completion and preserves server order", () => {
  const rows = scheduleRows([
    {
      stage: "delivery",
      name: "Delivery",
      expectedFrom: "2000-01-01",
      expectedTo: "2000-01-03",
    },
    { stage: "purchase", name: "Purchase", startedAt: "2026-10-25T10:00:00Z" },
    { stage: "complete", name: "Done", completedAt: "2026-10-25T12:00:00Z" },
  ]);
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Delivery", "Purchase", "Done"],
  );
  assert.deepEqual(
    rows.map((r) => r.state),
    ["planned", "active", "completed"],
  );
  assert.ok(rows[0].expected);
});
test("invalid or absent schedule values do not become completed events or invalid dates", () => {
  assert.deepEqual(scheduleRows(null), []);
  const [row] = scheduleRows([
    null,
    {
      name: "",
      startedAt: "invalid",
      completedAt: "invalid",
      expectedFrom: "2026-02-30",
      expectedTo: "2026-01-01",
    },
  ]);
  assert.equal(row.state, "planned");
  assert.equal(row.expected, null);
  assert.equal(row.completedAt, null);
  assert.equal(
    scheduleRows([{ expectedFrom: "2026-11-20", expectedTo: "2026-11-12" }])[0]
      .expected,
    null,
  );
});

// Cancelled/expired checkout URLs must not be reused even when expiresAt is in the future.
import { paymentState } from "../app/services/payments.js";
test("cancelled and expired payments discard old checkout links while allowing server retry", () => {
  for (const status of ["cancelled", "canceled", "expired"]) {
    const state = paymentState({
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

import { money, splitMoneyLabel } from "../app/services/adapters/order.js";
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
