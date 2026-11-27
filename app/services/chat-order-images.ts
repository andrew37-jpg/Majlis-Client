import type { Order, OrdersReader } from "../types/domain";

import { orderThumbnailItem } from "./adapters/order.ts";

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
  const pending = new Set<string>();
  const withoutPhoto = new Map<string, Pick<Order, "updatedAt" | "previewPhotoKey">>();

  function clear() {
    ++generation;
    controller.abort();
    controller = new AbortController();
    queue.length = 0;
    next = 0;
    pending.clear();
    withoutPhoto.clear();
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
      if (detail.id !== order.id) return;
      if (orderThumbnailItem(detail)) {
        onImage(order.id, detail.items);
      } else {
        withoutPhoto.set(order.id, { updatedAt: order.updatedAt, previewPhotoKey: order.previewPhotoKey });
      }
    } catch {
      // The next list load can retry a failed detail request.
    } finally {
      if (current === generation) {
        pending.delete(order.id);
        --active;
        pump();
      }
    }
  }

  function load(items: Order[]) {
    for (const order of items) {
      if (pending.has(order.id)) continue;
      if (orderThumbnailItem(order)) {
        withoutPhoto.delete(order.id);
        continue;
      }
      const missing = withoutPhoto.get(order.id);
      if (missing && missing.updatedAt === order.updatedAt && missing.previewPhotoKey === order.previewPhotoKey) continue;
      pending.add(order.id);
      queue.push(order);
    }
    pump();
  }

  return { load, clear };
}
