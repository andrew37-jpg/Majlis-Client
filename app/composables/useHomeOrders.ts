import type { OrdersReader } from "../types/domain";
import { errorInfo } from "../utils/errors";
import { computed, onScopeDispose, ref } from "vue";
import { useResource } from "./useResource.ts";
import { loadHomeOrders } from "../services/home-orders.ts";
import { adaptOrder } from "../services/adapters/order.ts";
import { homePresentation } from "../services/home-presentation.ts";
import { orderProgress } from "../services/order-presentation.ts";

export function useHomeOrders(service: OrdersReader) {
  const { data, error, loading, load } = useResource((signal) =>
    loadHomeOrders(service, signal),
  );
  load();
  const order = computed(() => data.value?.first);
  const verificationError = ref("");
  const pending = ref(false);
  let disposed = false;
  const verification = new AbortController();
  async function verify() {
    if (
      pending.value ||
      disposed ||
      !order.value ||
      document.visibilityState !== "visible"
    )
      return;
    pending.value = true;
    const id = order.value.id;
    try {
      const fresh = adaptOrder(await service.order(id, verification.signal));
      if (!disposed && data.value?.first?.id === id) data.value.first = fresh;
      verificationError.value = "";
    } catch (e) {
      if (!disposed && errorInfo(e).name !== "AbortError")
        verificationError.value = errorInfo(e).message;
    } finally {
      pending.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
    verification.abort();
  });
  const presentation = computed(() => homePresentation(order.value));
  const nextStep = computed(() => orderProgress(order.value).next);
  const otherActive = computed(
    () =>
      data.value?.orders.filter(
        (o) => !o.isCompleted && o.id !== order.value?.id,
      ) || [],
  );
  const completedOrders = computed(
    () =>
      data.value?.orders.filter(
        (o) => o.isCompleted && o.id !== order.value?.id,
      ) || [],
  );
  return {
    data,
    error,
    loading,
    load,
    order,
    verificationError,
    pending,
    verify,
    presentation,
    nextStep,
    otherActive,
    completedOrders,
  };
}
