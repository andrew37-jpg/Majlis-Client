import test from "node:test";
import assert from "node:assert/strict";
import {
  receivedOrders,
  receivedDate,
} from "../app/services/received-orders.ts";
import { profileNativeTop } from "../app/integrations/telegram/safe-area.ts";
test("received excludes terminal orders without an actual delivery date", async () => {
  const rows = [
    { id: "cancelled", delivery: null },
    { id: "bad", delivery: { deliveredAt: "invalid" } },
    { id: "received", delivery: { deliveredAt: "2026-10-15T12:00:00Z" } },
  ];
  const service = {
    orders: async () => ({ items: rows, hasMore: false }),
    order: async (id) => rows.find((o) => o.id === id),
  };
  assert.deepEqual(
    (await receivedOrders(service)).items.map((o) => o.id),
    ["received"],
  );
  assert.equal(receivedDate(null), "");
});
test("received pagination continues after a page with no delivered orders", async () => {
  const offsets = [];
  const service = {
    orders: async ({ offset }) => {
      offsets.push(offset);
      return { items: [{ id: String(offset) }], hasMore: offset === 0 };
    },
    order: async (id) => ({
      id,
      delivery: id === "20" ? { deliveredAt: "2026-10-15T12:00:00Z" } : null,
    }),
  };
  assert.deepEqual(
    (await receivedOrders(service, undefined, 2)).items.map((o) => o.id),
    ["20"],
  );
  assert.deepEqual(offsets, [0, 20]);
});
test("a details failure is not presented as an empty received list", async () => {
  await assert.rejects(
    receivedOrders({
      orders: async () => ({ items: [{ id: "x" }], hasMore: false }),
      order: async () => {
        throw Error("503");
      },
    }),
    /503/,
  );
});
test("aborted received load performs no requests", async () => {
  const c = new AbortController();
  c.abort();
  await assert.rejects(
    receivedOrders(
      { orders: () => assert.fail("request after abort") },
      c.signal,
    ),
    { name: "AbortError" },
  );
});
test("profile reserves native controls at startup and respects device insets", () => {
  assert.equal(profileNativeTop({}), 48);
  assert.equal(
    profileNativeTop({
      safeAreaInset: { top: 44 },
      contentSafeAreaInset: { top: 56 },
    }),
    100,
  );
  assert.equal(
    profileNativeTop({
      safeAreaInset: { top: -1 },
      contentSafeAreaInset: { top: NaN },
    }),
    48,
  );
});

import { orderLocation, orderBackLocation } from "../app/services/order-navigation.ts";
test("received order returns to profile; unknown origins cannot redirect", () => {
  assert.equal(orderBackLocation(orderLocation("order", "details", "profile").query), "/profile");
  assert.equal(orderBackLocation({from:"https://example.com"}), "/orders");
});
