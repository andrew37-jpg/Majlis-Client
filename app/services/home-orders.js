import { adaptOrder } from "./adapters/order.js";
export async function loadHomeOrders(service, signal) {
  const [active, counts] = await Promise.all([
    service.orders({ scope: "active", limit: 20, offset: 0 }, signal),
    service.summary(signal),
  ]);
  let completed = [],
    completedError = "";
  if (Number(counts.completed) > 0) {
    try {
      completed = (
        await service.orders(
          { scope: "completed", limit: 20, offset: 0 },
          signal,
        )
      ).items;
    } catch (e) {
      if (e.name === "AbortError" || e.status === 401) throw e;
      completedError = e.message;
    }
  }
  const orders = [...active.items, ...completed];
  if (!orders.length && Number(counts.total) > 0)
    throw new Error(
      completedError || "Не удалось загрузить заказы. Попробуйте снова.",
    );
  const first = orders[0]
    ? adaptOrder(await service.order(orders[0].id, signal))
    : null;
  return { orders: orders.map(adaptOrder), first, counts, completedError };
}
