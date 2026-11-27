import { baseOrder } from "./fixtures/base-order.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  deliveryArea,
  invitationMethodFor,
  OFFICE_ADDRESS,
} from "../app/services/delivery-geography.ts";
import { confirmedDelivery } from "../app/services/delivery-method.ts";
import {
  deliveryTitle,
  requiresDeliveryChoice,
} from "../app/services/delivery-selection.ts";
import { orderDestination } from "../app/services/order-destination.ts";

test("available delivery follows the recipient locality; region requires a manager", () => {
  for (const [city, area, allowed] of [
    ["г. Москва", "moscow", "moscowCourier"],
    ["город Москва", "moscow", "moscowCourier"],
    ["Ивановская область, г. Иваново", "ivanovo", "pickup"],
    ["г. Ивановоград", "other", "cdek"],
    ["Московский", "other", "cdek"],
    ["Казань", "other", "cdek"],
    ["МО, г. Химки", "region", ""],
    ["Химки, Московская обл.", "region", ""],
    ["", "unknown", ""],
  ]) {
    assert.equal(deliveryArea(city), area);
    assert.equal(invitationMethodFor(area, false), allowed);
  }
  assert.equal(
    deliveryArea("Химки", "Московская область, ул. Примерная"),
    "region",
  );
  assert.equal(invitationMethodFor("region", true), "cdek");
});

test("an address in the region does not confirm the radius; the server can clear the selection requirement", () => {
  const order = {
    ...baseOrder,
    requiresDeliverySelection: true,
    delivery: { city: "МО, Химки", address: "ул. Тестовая, 1" },
  };
  assert.equal(confirmedDelivery(order), "unknown");
  assert.equal(requiresDeliveryChoice(order), true);
  assert.equal(
    requiresDeliveryChoice({ ...order, requiresDeliverySelection: false }),
    false,
  );
  assert.equal(confirmedDelivery(order, true), "region_courier");
  assert.equal(
    requiresDeliveryChoice({
      ...order,
      delivery: { city: "г. Москва", address: "Адрес" },
    }),
    false,
  );
});

test("confirmed methods survive new rules and Ivanovo office has a usable address", () => {
  const moscow = {
    ...baseOrder,
    delivery: {
      city: "Москва",
      deliveryType: "cdek_pickup",
      pickupCode: "PVZ",
    },
  };
  assert.equal(deliveryTitle(moscow), "Пункт выдачи СДЭК · Москва");
  assert.equal(requiresDeliveryChoice(moscow), false);
  const office = {
    ...baseOrder,
    requiresDeliverySelection: true,
    delivery: { deliveryType: "ivanovo_office", city: "г. Иваново" },
  };
  assert.equal(requiresDeliveryChoice(office), false);
  assert.equal(deliveryTitle(office), "Самовывоз · " + OFFICE_ADDRESS);
  assert.equal(orderDestination(office).label, deliveryTitle(office));
});
