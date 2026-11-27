import { onScopeDispose, type Ref } from "vue";
import type { OrdersReader } from "../types/domain";
import { createOrderImageLoader } from "../services/chat-order-images.ts";
import { adaptOrder, orderThumbnailItem } from "../services/adapters/order.ts";

export function useOrderImages(
  service: Pick<OrdersReader, "order">,
  rows: Ref<ReturnType<typeof adaptOrder>[]>,
) {
  const images = createOrderImageLoader(service, (id, items) => {
    const index = rows.value.findIndex((order) => order.id === id);
    const current = rows.value[index];
    if (!current || orderThumbnailItem(current)) return;
    // Preserve list status, amounts, pagination and messages; patch only item imagery.
    rows.value[index] = adaptOrder({ ...current, items });
  });
  onScopeDispose(images.clear);
  return images;
}
