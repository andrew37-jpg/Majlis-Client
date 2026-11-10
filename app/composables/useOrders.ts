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
      const page = await service.orders(
        {
          scope: app.scope,
          q: app.q,
          status: app.status,
          limit: 20,
          offset: append === true ? offset.value : 0,
        },
        signal,
      );
      const items = page.items.map(adaptOrder);
      return { ...page, items, append: append === true };
    },
  );
  watch(data, (v) => {
    if (v) {
      rows.value = v.append
        ? [...rows.value, ...v.items]
        : v.items;
      offset.value = rows.value.length;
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
