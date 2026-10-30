import type { Order, OrdersReader } from "../types/domain";

// Summary photo keys are opaque. Resolve documented detail images in the background.
// The queue is local to one list and never outlives its session/screen.
export function createOrderImageLoader(
  service: Pick<OrdersReader, "order">,
  onImage: (id: string, items: Order["items"]) => void,
) {
  let controller = new AbortController();
  let generation = 0;
  let active = 0;
  const queue: Order[] = [];
  let next = 0;
  const seen = new Set<string>();

  function clear() {
    ++generation;
    controller.abort();
    controller = new AbortController();
    queue.length = 0;
    next = 0;
    seen.clear();
    active = 0;
  }

  function pump() {
    while (active < 4 && next < queue.length) {
      const order = queue[next++]!;
      ++active;
      void resolve(order, generation, controller.signal);
    }
    if (next === queue.length) {
      queue.length = 0;
      next = 0;
    }
  }

  async function resolve(order: Order, current: number, signal: AbortSignal) {
    try {
      const detail = await service.order(order.id, signal);
      if (current !== generation || signal.aborted) return;
      if (detail.id === order.id && detail.items?.[0]?.imageUrl) {
        onImage(order.id, detail.items);
      }
    } catch {
      // Optional imagery must not fail the list. A list retry starts a fresh queue.
    } finally {
      if (current === generation) {
        --active;
        pump();
      }
    }
  }

  function load(items: Order[]) {
    for (const order of items) {
      if (order.items?.[0]?.imageUrl || seen.has(order.id)) continue;
      seen.add(order.id);
      queue.push(order);
    }
    pump();
  }

  return { load, clear };
}
