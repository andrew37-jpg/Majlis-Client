import test from "node:test";
import assert from "node:assert/strict";
import { orderDestination } from "../app/services/order-destination.ts";
import { orderArrival } from "../app/services/order-dates.ts";
test("destination is order-specific and never infers pickup readiness from Moscow", () => {
  assert.equal(
    orderDestination({ delivery: { city: "Иваново", carrier: "office" } })
      .label,
    "Самовывоз · Иваново",
  );
  assert.equal(
    orderDestination({ delivery: { city: "Москва", carrier: "office" } }).label,
    "Самовывоз · Москва",
  );
  assert.equal(
    orderDestination({ delivery: { city: "Москва" } }).label,
    "Получение · Москва",
  );
  assert.equal(
    orderDestination({ delivery: { method: "ivanovo_office" } }).city,
    "Иваново",
  );
  assert.equal(
    orderDestination({
      delivery: { city: "Казань", deliveryType: "cdek_pickup" },
    }).label,
    "СДЭК · ПВЗ · Казань",
  );
  assert.equal(
    orderDestination({ delivery: { city: "Казань", carrier: "cdek" } }).label,
    "СДЭК · Казань",
  );
  assert.equal(
    orderDestination({
      delivery: { city: "Казань", carrier: "cdek", pickupCode: "TEST" },
    }).label,
    "СДЭК · ПВЗ · Казань",
  );
  const o = {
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
    orderDestination({ delivery: { carrier: "cdek", pickupCode: "TEST" } })
      .label,
    "СДЭК · ПВЗ · TEST",
  );
});
