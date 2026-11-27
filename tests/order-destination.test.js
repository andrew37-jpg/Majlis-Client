import { baseOrder } from "./fixtures/base-order.js";
import test from "node:test";
import assert from "node:assert/strict";
import { orderDestination } from "../app/services/order-destination.ts";
import { deliveryTitle } from "../app/services/delivery-selection.ts";
import { orderArrival } from "../app/services/order-dates.ts";
test("destination is order-specific and never infers pickup readiness from Moscow", () => {
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { city: "Иваново", carrier: "office" } })
      .label,
    "Самовывоз · Иваново, ул. Зверева, д. 8",
  );
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { city: "Москва", carrier: "office" } }).label,
    "Самовывоз · Москва",
  );
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { city: "Москва" } }).label,
    "Доступна доставка курьером по Москве",
  );
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { method: "ivanovo_office" } }).city,
    "Иваново",
  );
  assert.equal(
    orderDestination({
      ...baseOrder,
      delivery: { city: "Казань", deliveryType: "cdek_pickup" },
    }).label,
    "Пункт выдачи СДЭК · Казань",
  );
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { city: "Казань", carrier: "cdek" } }).label,
    "СДЭК · Казань",
  );
  assert.equal(
    orderDestination({
      ...baseOrder,
      delivery: { city: "Казань", carrier: "cdek", pickupCode: "TEST" },
    }).label,
    "Пункт выдачи СДЭК · Казань",
  );
  const o = {
    ...baseOrder,
    expectedFrom: "2026-12-03",
    delivery: { city: "Иваново", carrier: "office" },
  };
  assert.equal(orderArrival(o).caption, "плановое поступление в Москву");
  assert.equal(orderDestination(o).city, "Иваново");
  assert.equal(orderArrival(o).source, "supply");
  assert.equal(
    orderArrival({
      ...o,
      delivery: { ...o.delivery, expectedFrom: "2026-12-08" },
    }).source,
    "delivery",
  );
  assert.equal(
    orderDestination({ ...baseOrder, delivery: { carrier: "cdek", pickupCode: "TEST" } })
      .label,
    "Пункт выдачи СДЭК",
  );
});

test("pickup summary uses the address or a readable location, never the point code", () => {
  const delivery = { pickupCode: "RDN4", pickupName: "RDN4", city: "Иваново" };
  for (const [overrides, expected] of [
    [{ address: "ул. Тестовая, 1" }, "ул. Тестовая, 1"],
    [{ pickupName: "У вокзала" }, "У вокзала"],
    [{}, "Иваново"],
    [{ city: " " }, ""],
  ]) {
    const order = { ...baseOrder, delivery: { ...delivery, ...overrides } };
    const label = ["Пункт выдачи СДЭК", expected].filter(Boolean).join(" · ");
    assert.equal(orderDestination(order).label, label);
    assert.equal(deliveryTitle(order), label);
  }
});
