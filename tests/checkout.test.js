import test from "node:test";
import assert from "node:assert/strict";
import { checkoutDecision } from "../app/services/checkout.ts";
const order = {
  id: "a1000000-0000-4000-8000-000000000001",
  revision: "9007199254740993",
  total: "109000",
  currency: "RUB",
  items: [{ id: "item" }],
  statusCode: "awaiting_confirmation",
  clientConfirmedAt: null,
  requiresDeliverySelection: false,
  delivery: { recipientName: "Тест", phone: "+70000000000" },
};
test("server order is required; missing total, items and currency cannot initiate payment", () => {
  for (const patch of [
    { total: null },
    { total: 0 },
    { items: [] },
    { currency: null },
  ])
    assert.throws(() => checkoutDecision({ ...order, ...patch }, null, true));
  assert.equal(checkoutDecision(order, null, true), "payment");
});
test("changed revision, total or currency require a new review, preserving exact revision strings", () => {
  for (const patch of [
    { revision: "9007199254740994" },
    { total: "114500" },
    { currency: "USD" },
  ])
    assert.throws(
      () => checkoutDecision({ ...order, ...patch }, order, true),
      /обновились/,
    );
});
test("recipient and required pickup are routed to their real screens; empty confirmation never pays", () => {
  assert.equal(
    checkoutDecision(
      { ...order, delivery: { recipientName: "", phone: "" } },
      null,
      true,
    ),
    "recipient",
  );
  assert.equal(
    checkoutDecision({ ...order, requiresDeliverySelection: true }, null, true),
    "pickup",
  );
  assert.throws(() => checkoutDecision(order, null, false), /Подтвердите/);
});
test("only server payment confirmation yields success; creating waits, reviewed and terminal orders cannot pay", () => {
  assert.equal(
    checkoutDecision(
      { ...order, payment: { confirmedAt: "2026-10-24T10:00:00Z" } },
      null,
      false,
    ),
    "success",
  );
  assert.equal(
    checkoutDecision({ ...order, payment: { status: "creating" } }, null, true),
    "checking",
  );
  assert.throws(
    () =>
      checkoutDecision(
        { ...order, payment: { requiresReview: true } },
        null,
        true,
      ),
    /менеджером/,
  );
  assert.throws(
    () => checkoutDecision({ ...order, statusCode: "delivered" }, null, true),
    /недоступна/,
  );
  assert.throws(
    () =>
      checkoutDecision(
        { ...order, price_valid_until: "2020-01-01" },
        null,
        true,
      ),
    /истёк/,
  );
  assert.notEqual(
    checkoutDecision(
      { ...order, paid: true, checkoutUrl: "https://example.test/success" },
      null,
      true,
    ),
    "success",
  );
});

test("saved delivery bypasses repeated selection even when the legacy requirement flag remains true", () => {
  for (const delivery of [
    { pickupCode: "MSK1" },
    { address: "Сохранённый адрес" },
    { deliveryType: "ivanovo_office" },
    { method: "ivanovo_office" },
  ]) {
    const saved = {
      ...order,
      requiresDeliverySelection: undefined,
      delivery: { recipientName: "Тест", phone: "+70000000000", ...delivery },
    };
    assert.equal(checkoutDecision(saved, null, true), "payment");
    assert.equal(
      checkoutDecision(
        { ...saved, requiresDeliverySelection: true },
        null,
        true,
      ),
      "payment",
    );
  }
  assert.equal(
    checkoutDecision(
      { ...order, requiresDeliverySelection: undefined },
      null,
      true,
    ),
    "pickup",
  );
  assert.equal(
    checkoutDecision(
      { ...order, requiresDeliverySelection: false },
      null,
      true,
    ),
    "payment",
  );
});

test("manager-entered address with legacy required flag reaches server confirmation without opening pickup", async () => {
  const { paymentState } = await import("../app/services/payments.ts");
  const saved = {
    ...order,
    requiresDeliverySelection: true,
    delivery: {
      recipientName: "Тест",
      phone: "+70000000000",
      address: "Адрес из заказа",
      deliveryType: "cdek_pickup",
    },
  };
  assert.equal(paymentState(saved).canConfirm, true);
  assert.equal(checkoutDecision(saved, saved, true), "payment");
  assert.throws(() => checkoutDecision(saved, saved, false), /Подтвердите/);
  const blank = { ...saved, delivery: { ...saved.delivery, address: "  " } };
  assert.equal(paymentState(blank).canConfirm, false);
  assert.equal(checkoutDecision(blank, blank, true), "pickup");
});
