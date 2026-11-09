import type { OrdersReader } from "../types/domain";
import { receivedOrderPage } from "../services/received-orders";
import { useResource } from "./useResource";

import type { Snapshot } from "../services/tab-views";
export function useReceivedOrders(
  service: Pick<OrdersReader, "orders" | "order">,
  saved?: Snapshot<Awaited<ReturnType<typeof receivedOrderPage>>>,
) {
  let snapshot: Awaited<ReturnType<typeof receivedOrderPage>> = saved?.value ?? {
    items: [],
    hasMore: true,
    nextOffset: 0,
  };
  let appendOnRetry = false;
  const resource = useResource(async (signal, append: boolean) => {
    const items = new Map(
      (append ? snapshot.items : []).map((order) => [order.id, order]),
    );
    const target = append || !saved?.value ? 0 : snapshot.nextOffset;
    let offset = append ? snapshot.nextOffset : 0;
    let page;
    do {
      page = await receivedOrderPage(service, signal, offset);
      signal.throwIfAborted();
      for (const order of page.items) items.set(order.id, order);
      offset = page.nextOffset;
    } while (page.hasMore && offset < target);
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
  }, saved);
  function load(append = false) {
    if (append && (resource.loading.value || resource.refreshing.value || !snapshot.hasMore)) return;
    appendOnRetry = append;
    return saved ? resource.revalidate(append) : resource.load(append);
  }
  return { ...resource, load, retry: () => load(appendOnRetry) };
}
