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
import { receivedDate } from "../app/services/received-orders.ts";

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
    const order = { id: "11111111-1111-4111-8111-111111111111", delivery };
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
  for (const [order, label] of [
    [{ payment: { status: "succeeded" } }, "Оплачено полностью"],
    [{ payment: { confirmedAt: "2026-10-10" } }, "Оплачено полностью"],
    [{ paymentStatus: "paid", payment: { status: "refunded" } }, "Возвращено"],
  ]) {
    assert.equal(detailPresentation(order).paymentLabel, label);
    assert.equal(paymentState(order).paid, label === "Оплачено полностью");
  }
  for (const [date, received] of [
    [null, false],
    ["", false],
    ["invalid", false],
    ["2026-11-11T11:00:00Z", true],
  ]) {
    const order = { delivery: { deliveredAt: date } };
    assert.equal(detailPresentation(order).kind === "received", received);
    assert.equal(Boolean(receivedDate(date)), received);
    assert.equal(
      JSON.parse(orderCardData(order, 1)).status === "Заказ получен",
      received,
    );
  }
});
