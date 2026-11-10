import { errorInfo } from "../utils/errors";
import type { Order, OrdersReader } from "../types/domain";
import { adaptOrder } from "./adapters/order.ts";
export async function loadHomeOrders(service: OrdersReader, signal?: AbortSignal, selectedId?: string) {
  const [active, counts] = await Promise.all([
    service.orders({ scope: "active", limit: 20, offset: 0 }, signal),
    service.summary(signal),
  ]);
  let completed: Order[] = [],
    completedError = "";
  if (counts.completed == null || Number(counts.completed) > 0) {
    try {
      completed = (
        await service.orders(
          { scope: "completed", limit: 20, offset: 0 },
          signal,
        )
      ).items;
    } catch (e) {
      if (errorInfo(e).name === "AbortError" || errorInfo(e).status === 401) throw e;
      completedError = errorInfo(e).message;
    }
  }
  const orders = [...active.items, ...completed];
  if (!orders.length && (completedError || Number(counts.total) > 0))
    throw new Error(
      completedError || "Не удалось загрузить заказы. Попробуйте снова.",
    );
  const selected = orders.find(order => order.id === selectedId) || orders[0];
  const first = selected
    ? adaptOrder(await service.order(selected.id, signal))
    : null;
  return { orders: orders.map(adaptOrder), first, counts, completedError };
}
