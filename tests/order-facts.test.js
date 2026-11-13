import { baseOrder } from "./fixtures/base-order.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmedDelivery,
  deliveryLabels,
} from "../app/services/delivery-method.ts";
import {
  deliveryMode,
  deliveryTitle,
} from "../app/services/delivery-selection.ts";
import { orderDestination } from "../app/services/order-destination.ts";
import { orderCardData } from "../integrations/telegram-widget/order-card.ts";
import { detailPresentation } from "../app/services/order-detail-presentation.ts";
import { paymentState } from "../app/services/payments.ts";
import { receivedDate } from "../app/services/receipt.ts";

test("one set of delivery facts for list, form, sheet and bot", () => {
  for (const [delivery, kind, suggestion] of [
    [{ city: "Иваново", carrier: "office" }, "office", "office"],
    [{ city: "Москва", carrier: "office" }, "office", "office"],
    [
      { city: "Москва", pickupCode: "PVZ", deliveryType: "cdek_pickup" },
      "cdek_pickup",
      "cdek",
    ],
    [{ city: "Москва" }, "unknown", "courier"],
    [{ city: "Другой" }, "unknown", "cdek"],
    [{}, "unknown", "cdek"],
    [{ carrier: "office", method: "cdek_pickup" }, "conflict", null],
    [
      { deliveryType: "ivanovo_office", method: "cdek_pickup" },
      "conflict",
      null,
    ],
  ]) {
    const order = { ...baseOrder, delivery };
    assert.equal(confirmedDelivery(order), kind);
    assert.equal(deliveryMode(order), suggestion);
    assert.equal(orderDestination(order).kind, deliveryLabels[kind]);
    assert.equal(
      JSON.parse(orderCardData(order, 1)).method,
      deliveryLabels[kind],
    );
    if (kind !== "unknown")
      assert.ok(deliveryTitle(order).startsWith(deliveryLabels[kind]));
    if (delivery.city === "Москва")
      assert.doesNotMatch(deliveryTitle(order), /Зверева|Иваново/);
  }
});
test("payment labels and receipt reflect the same server facts", () => {
  for (const [fields, label] of [
    [{ payment: { status: "succeeded" } }, "Оплачено полностью"],
    [{ payment: { confirmedAt: "2026-10-10" } }, "Оплачено полностью"],
    [{ paymentStatus: "paid", payment: { status: "refunded" } }, "Возвращено"],
  ]) {
    const order = { ...baseOrder, ...fields };
    assert.equal(detailPresentation(order).paymentLabel, label);
    assert.equal(paymentState(order).paid, label === "Оплачено полностью");
  }
  for (const [date, received] of [
    [null, false],
    ["", false],
    ["invalid", false],
    ["2026-11-11T11:00:00Z", true],
  ]) {
    const order = { ...baseOrder, delivery: { deliveredAt: date } };
    assert.equal(detailPresentation(order).kind === "received", received);
    assert.equal(Boolean(receivedDate(date)), received);
    assert.equal(
      JSON.parse(orderCardData(order, 1)).status === "Заказ получен",
      received,
    );
  }
});

test("terminal widget outcomes override stale pickup and delivery facts", () => {
  const office = { method: "ivanovo_office", address: "Адрес офиса" };
  const ready = { pickupReady: true, pickupHours: "10–18" };
  const received = JSON.parse(orderCardData({ ...baseOrder, statusCode: "completed", delivery: office }, 1, ready));
  assert.equal(received.status, "Заказ получен");
  assert.equal(received.steps[received.stage], "Получен");
  assert.equal(received.info, "");
  assert.doesNotMatch(received.hint, /приехать/);

  for (const deliveredAt of [null, "2026-10-15T22:00:00Z"]) {
    const order = { ...baseOrder, statusCode: "cancelled", delivery: { ...office, deliveredAt } };
    const cancelled = JSON.parse(orderCardData(order, 2, ready));
    assert.equal(cancelled.status, "Отменён");
    assert.equal(cancelled.stage, -1);
    assert.deepEqual(cancelled.steps, []);
    assert.equal(cancelled.info, "");
    assert.doesNotMatch(cancelled.hint, /приехать/);
  }
});
