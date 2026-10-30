import type { OrdersReader } from "../types/domain";
// Fetch the full active collection for calendar markers and export.
export async function activeOrders(service: Pick<OrdersReader, "orders">, signal?: AbortSignal) {
  const items = [], seen = new Set();
  let offset = 0;
  const limit = 100;
  while (true) {
    signal?.throwIfAborted();
    const page = await service.orders({ scope: "active", limit, offset }, signal);
    signal?.throwIfAborted();
    let added = 0;
    for (const item of page.items) {
      if (!seen.has(item.id)) { seen.add(item.id); items.push(item); added++; }
    }
    const more = page.hasMore ?? (Number.isFinite(page.total)
      ? offset + page.items.length < (page.total ?? 0) : page.items.length === limit);
    if (!more) return { items, hasMore: false };
    if (!page.items.length || !added) throw new Error("Не удалось загрузить все заказы. Повторите попытку.");
    offset += page.items.length;
  }
}
