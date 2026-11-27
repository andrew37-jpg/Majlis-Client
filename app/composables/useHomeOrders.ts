import type { OrdersReader } from "../types/domain";
import { errorInfo } from "../utils/errors";
import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import { useResource } from "./useResource.ts";
import { useOrderImages } from "./useOrderImages.ts";
import { loadHomeOrders } from "../services/home-orders.ts";
import { adaptOrder, orderThumbnailItem } from "../services/adapters/order.ts";
import { homePresentation } from "../services/home-presentation.ts";
import { orderProgress } from "../services/order-presentation.ts";

import type { Snapshot } from "../services/tab-views";
export function useHomeOrders(service: OrdersReader, selectedId: Ref<string> = ref(""), snapshot?: Snapshot<Awaited<ReturnType<typeof loadHomeOrders>>>) {
  if (snapshot?.value && selectedId.value && snapshot.value.first?.id !== selectedId.value) snapshot.value = null;
  const { data, error, loading, load: loadResource, refresh: refreshResource, revalidate, refreshError, refreshing } = useResource((signal) =>
    loadHomeOrders(service, signal, selectedId.value),
  snapshot);
  const order = computed(() => data.value?.first);
  const rows = ref<ReturnType<typeof adaptOrder>[]>([]);
  const images = useOrderImages(service, rows);
  const initialSnapshot = data.value;
  watch(data, (value) => {
    if (!value) {
      images.clear();
      rows.value = [];
      return;
    }
    const previous = new Map(rows.value.map((item) => [item.id, item]));
    rows.value = value.orders.map((item) => {
      if (item.id === value.first?.id) return value.first;
      const known = previous.get(item.id);
      // Summary DTOs omit items. Keep resolved photos across background refreshes,
      // but retain the latest list status, totals and completion flag.
      return !item.items?.length && known && orderThumbnailItem(known) &&
        item.previewPhotoKey === known.previewPhotoKey && item.updatedAt === known.updatedAt
        ? adaptOrder({ ...item, items: known.items })
        : item;
    });
    // The featured order has already been read in full by loadHomeOrders.
    if (value !== initialSnapshot) images.load(rows.value.filter((item) => item.id !== value.first?.id));
  }, { flush: "sync", immediate: true });
  const verificationError = ref("");
  const pending = ref(false);
  let disposed = false;
  let version = 0;
  let verification: AbortController | undefined;
  function cancelVerification() {
    ++version;
    verification?.abort();
    verification = undefined;
    pending.value = false;
  }
  function load() {
    if (disposed) return;
    cancelVerification();
    verificationError.value = "";
    return loadResource();
  }
  function refresh() {
    if (disposed || pending.value) return Promise.resolve();
    return refreshResource();
  }
  async function verify() {
    if (
      pending.value || refreshing.value || loading.value ||
      disposed ||
      !order.value ||
      document.visibilityState !== "visible"
    )
      return;
    pending.value = true;
    verificationError.value = "";
    const current = ++version;
    const controller = new AbortController();
    verification = controller;
    const id = order.value.id;
    try {
      const fresh = adaptOrder(await service.order(id, controller.signal));
      if (disposed || current !== version) return;
      if (data.value?.first?.id === id) data.value.first = fresh;
      verificationError.value = "";
    } catch (e) {
      if (!disposed && current === version && errorInfo(e).name !== "AbortError")
        verificationError.value = errorInfo(e).message;
    } finally {
      if (!disposed && current === version) {
        pending.value = false;
        verification = undefined;
      }
    }
  }
  onScopeDispose(() => {
    if (snapshot?.value && data.value) snapshot.value = { ...data.value, orders: rows.value.slice() };
    disposed = true;
    cancelVerification();
  });
  watch(selectedId, load, { flush: "sync" });
  void revalidate();
  const presentation = computed(() => homePresentation(order.value));
  const nextStep = computed(() => orderProgress(order.value).next);
  // Keep the summary card and its list row in sync after payment verification.
  const orders = computed(() =>
    rows.value.map((item) =>
      item.id === order.value?.id ? order.value : item,
    ),
  );
  const activeOrders = computed(() => orders.value.filter((item) => !item.isCompleted));
  const completedOrders = computed(() => orders.value.filter((item) => item.isCompleted));
  return {
    data,
    orders,
    error,
    loading,
    load,
    order,
    verificationError,
    pending,
    verify,
    presentation,
    nextStep,
    activeOrders,
    completedOrders,
    refresh,
    refreshError,
  };
}
