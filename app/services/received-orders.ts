import { hasReceiptDate } from "./receipt.ts";
import type { OrdersReader } from "../types/domain";
// Completed includes other terminal outcomes. Only actual delivery qualifies.
export async function receivedOrders(
  service: Pick<OrdersReader, "orders" | "order">,
  signal?: AbortSignal,
  pages = 1,
) {
  const items = [],
    seen = new Set();
  let hasMore = false, offset = 0;
  for (let page = 0; page < pages; page++) {
    signal?.throwIfAborted();
    const result = await receivedOrderPage(service, signal, offset);
    offset = result.nextOffset;
    for (const order of result.items)
      if (!seen.has(order.id)) {
        seen.add(order.id);
        items.push(order);
      }
    hasMore = result.hasMore;
    if (!hasMore) break;
  }
  items.sort(
    (a, b) =>
      Date.parse(b.delivery?.deliveredAt || "") -
      Date.parse(a.delivery?.deliveredAt || ""),
  );
  return { items, hasMore };
}
export async function receivedOrderPage(
  service: Pick<OrdersReader, "orders" | "order">,
  signal?: AbortSignal,
  offset = 0,
) {
  const items = [],
    seen = new Set();
  signal?.throwIfAborted();
  const result = await service.orders(
    { scope: "completed", limit: 20, offset },
    signal,
  );
  for (let i = 0; i < result.items.length; i += 4) {
    signal?.throwIfAborted();
    const details = await Promise.all(
      result.items.slice(i, i + 4).map((o) => service.order(o.id, signal)),
    );
    for (const order of details) {
      if (receivedDate(order.delivery?.deliveredAt) && !seen.has(order.id)) {
        seen.add(order.id);
        items.push(order);
      }
    }
  }
  signal?.throwIfAborted();
  return {
    items,
    hasMore: result.hasMore ?? result.items.length === 20,
    nextOffset: offset + result.items.length,
  };
}
export function receivedDate(value: unknown) {
  if (!hasReceiptDate(value))
    return "";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Moscow",
  }).format(new Date(value));
}
