import type { OrdersReader } from "../types/domain";
import type { ClientOrderCounts } from "../types/api";
import { orderStatuses } from "../services/order-status.ts";
import { ref, watch, onScopeDispose } from "vue";
import { useOrderImages } from "./useOrderImages.ts";
import { adaptOrder } from "../services/adapters/order.ts";
import { useResource } from "./useResource.ts";

// Owns list requests and metadata for one mounted orders screen.
export function useOrders(app: {scope:string;q:string;status:string}, service: OrdersReader) {
  const rows = ref<ReturnType<typeof adaptOrder>[]>([]),
    offset = ref(0),
    statuses = orderStatuses,
    counts = ref<ClientOrderCounts | null>(null);
  const images = useOrderImages(service, rows);
  const { data, error, loading, load: loadResource, cancel } = useResource(
    async (signal, append = false) => {
      const pageOffset = append ? offset.value : 0;
      const page = await service.orders(
        {
          scope: app.scope,
          q: app.q,
          status: app.status,
          limit: 20,
          offset: pageOffset,
        },
        signal,
      );
      const items = page.items.map(adaptOrder);
      return { ...page, items, append, nextOffset: pageOffset + items.length };
    },
  );
  watch(data, (v) => {
    if (v) {
      const byId = new Map((v.append ? rows.value : []).map(order => [order.id, order]));
      for (const order of v.items) byId.set(order.id, order);
      rows.value = [...byId.values()];
      offset.value = v.nextOffset;
      images.load(v.items);
    }
  });
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let retryAppend = false;
  function load(append = false) {
    retryAppend = append;
    clearTimeout(searchTimer);
    if (!append) images.clear();
    return loadResource(append);
  }
  onScopeDispose(() => clearTimeout(searchTimer));
  watch(
    () => [app.scope, app.q, app.status],
    () => {
      cancel();
      images.clear();
      rows.value = [];
      offset.value = 0;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => load(), app.q ? 250 : 0);
    },
    { immediate: true, flush: "sync" },
  );
  const {
    data: metadata,
    error: metadataError,
    loading: metadataLoading,
    load: loadMetadata,
  } = useResource(async (signal) => {
    return service.summary(signal);
  });
  watch(metadata, (v) => {
    if (v) counts.value = v;
  });
  loadMetadata();
  return {
    rows,
    statuses,
    counts,
    data,
    error,
    loading,
    load,
    retry: () => load(retryAppend),
    metadataError,
    metadataLoading,
    loadMetadata,
  };
}
