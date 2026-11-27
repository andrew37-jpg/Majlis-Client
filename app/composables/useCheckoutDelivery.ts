import { computed, nextTick, ref } from "vue";
import type { CdekPickupPoint } from "~/types/api";
import type { CheckoutContext } from "~/types/checkout";
import type { DeliverySelection } from "~/types/domain";
import { useService } from "~/composables/useService";
import { useApp } from "~/stores/app";
import { createCheckoutDelivery } from "~/services/checkout-delivery";
import { deliveryTitle } from "~/services/delivery-selection";
import { paymentState } from "~/services/payments";

export function useCheckoutDelivery({
  order,
  busy,
  error,
  signal,
  applyOrder,
  change,
}: CheckoutContext) {
  const { service } = useService();
  const app = useApp();
  const persistDelivery = createCheckoutDelivery(service);
  const pickup = ref<CdekPickupPoint | null>(null);
  const staged = ref("");
  const shake = ref(false);
  const deliveryLabel = computed(() =>
    deliveryTitle(order.value, pickup.value?.address),
  );

  function startPickup() {
    staged.value = order.value?.delivery?.pickupCode || "";
  }

  async function loadPickup(code?: string | null) {
    pickup.value = null;
    if (!code) return;
    try {
      const point = await service.pickupPoint(code, signal);
      if (!signal.aborted && order.value?.delivery?.pickupCode === code)
        pickup.value = point;
    } catch {
      // The saved delivery label is still available when the pickup lookup fails.
    }
  }

  async function saveDelivery(body: DeliverySelection) {
    if (busy.value || !order.value) throw new Error("Сохранение недоступно.");
    busy.value = true;
    error.value = "";
    try {
      const result = await persistDelivery(order.value.id, body, signal);
      if (signal.aborted || result.kind === "aborted")
        throw new DOMException("Aborted", "AbortError");
      if (result.kind === "busy")
        throw new Error("Сохранение уже выполняется.");
      if (result.kind === "unavailable") {
        order.value = null;
        error.value = result.message;
        throw new Error(result.message);
      }
      if ("order" in result && result.order) await applyOrder(result.order);
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (result.kind === "conflict" || result.kind === "unconfirmed") {
        error.value = result.message;
        throw new Error(result.message);
      }
      busy.value = false;
      if (!paymentState(order.value).paid) await change("checkout");
      if (!signal.aborted)
        app.notify(
          result.kind === "savedWithoutRefresh"
            ? "Выбор сохранён. Не удалось обновить данные заказа."
            : "Способ получения сохранён",
        );
    } finally {
      busy.value = false;
    }
  }

  async function savePickup(code = staged.value) {
    if (!code || !order.value) {
      app.notify("Нажмите на пункт на карте или в списке");
      shake.value = false;
      await nextTick();
      shake.value = true;
      return;
    }
    await saveDelivery({
      revision: order.value.revision,
      method: "cdek_pickup",
      pickupCode: code,
    });
  }

  return {
    pickup,
    deliveryLabel,
    staged,
    shake,
    startPickup,
    loadPickup,
    saveDelivery,
    savePickup,
  };
}
