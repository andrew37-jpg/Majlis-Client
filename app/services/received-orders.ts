import { hasReceiptDate, isReceivedOrder } from "./receipt.ts";
import type { OrdersReader } from "../types/domain";
const receiptFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Moscow",
});
// The completed list also includes cancellations.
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
      if (isReceivedOrder(order) && !seen.has(order.id)) {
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
  return hasReceiptDate(value) ? receiptFormatter.format(new Date(value)) : "";
}
