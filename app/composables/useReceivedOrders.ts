import type { OrdersReader } from "../types/domain";
import { receivedOrderPage } from "../services/received-orders";
import { useResource } from "./useResource";

export function useReceivedOrders(
  service: Pick<OrdersReader, "orders" | "order">,
) {
  let snapshot: Awaited<ReturnType<typeof receivedOrderPage>> = {
    items: [],
    hasMore: true,
    nextOffset: 0,
  };
  let appendOnRetry = false;
  const resource = useResource(async (signal, append: boolean) => {
    const page = await receivedOrderPage(
      service,
      signal,
      append ? snapshot.nextOffset : 0,
    );
    signal.throwIfAborted();
    const items = new Map(
      (append ? snapshot.items : []).map((order) => [order.id, order]),
    );
    for (const order of page.items) items.set(order.id, order);
    const result = {
      ...page,
      items: [...items.values()].sort(
        (a, b) =>
          Date.parse(b.delivery?.deliveredAt || "") -
          Date.parse(a.delivery?.deliveredAt || ""),
      ),
    };
    // Commit the cursor only after the entire page, including details, succeeds.
    snapshot = result;
    return result;
  });
  function load(append = false) {
    if (append && (resource.loading.value || !snapshot.hasMore)) return;
    appendOnRetry = append;
    return resource.load(append);
  }
  return { ...resource, load, retry: () => load(appendOnRetry) };
}
