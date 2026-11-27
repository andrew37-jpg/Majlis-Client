import type { OrdersReader } from "../types/domain";
import type { Snapshot } from "../services/tab-views";
import { receivedOrderPage } from "../services/received-orders";
import { useResource } from "./useResource";

type Page = Awaited<ReturnType<typeof receivedOrderPage>> & { readAt: number };
const freshFor = 60_000;

export function useReceivedOrders(
  service: Pick<OrdersReader, "orders" | "order">,
  saved?: Snapshot<Page>,
) {
  let local: Page | null = null;
  const current = () => saved ? saved.value : local;
  let appendOnRetry = false;
  const resource = useResource(async (signal, append: boolean) => {
    const previous = current();
    const items = new Map((append ? previous?.items ?? [] : []).map(order => [order.id, order]));
    const target = !append && saved ? previous?.nextOffset ?? 0 : 0;
    let offset = append ? previous?.nextOffset ?? 0 : 0;
    let page;
    do {
      page = await receivedOrderPage(service, signal, offset);
      signal.throwIfAborted();
      if (page.hasMore && page.nextOffset <= offset)
        throw new Error("Не удалось загрузить следующую страницу заказов.");
      for (const order of page.items) items.set(order.id, order);
      offset = page.nextOffset;
    } while (page.hasMore && offset < target);
    // Appending confirms only the new page; it doesn't renew the older pages.
    const result = {
      ...page, readAt: append && previous ? previous.readAt : Date.now(),
      items: [...items.values()].sort((a, b) =>
        (Date.parse(b.delivery?.deliveredAt || "") || 0) - (Date.parse(a.delivery?.deliveredAt || "") || 0)),
    };
    if (!saved) local = result;
    return result;
  }, saved);
  async function load(append = false) {
    if (resource.loading.value || resource.refreshing.value) return;
    if (append && current()?.hasMore === false) return;
    appendOnRetry = append && !!current();
    await (saved ? resource.revalidate(appendOnRetry) : resource.load(appendOnRetry));
    // A permission error invalidates both the rows and the cursor.
    if ([401,403,404].includes(Number(resource.status.value))) {
      local = null;
      appendOnRetry = false;
    }
  }
  function enter() {
    if (saved?.value && Date.now() - saved.value.readAt < freshFor) return;
    return load();
  }
  return { ...resource, enter, load, retry: () => load(appendOnRetry) };
}
