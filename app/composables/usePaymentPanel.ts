import { observePaymentReturn } from "~/services/payment-return";

import type { Order, DeliverySelection } from "~/types/domain";
import { errorInfo } from "~/utils/errors";

import { ref, computed, onMounted, onScopeDispose } from "vue";
import { useService } from "~/composables/useService.ts";
import { useApp } from "~/stores/app.ts";
import { useRouter } from "#imports";
import { adaptOrder } from "~/services/adapters/order.ts";
import { paymentState } from "~/services/payments.ts";
import { runPaymentCommand } from "~/services/payment-command.ts";
import { openExternal } from "~/integrations/telegram/index.ts";
export function usePaymentPanel(
  orderId: string,
  emit: {
    (event: "busy", value: boolean): void;
    (event: "updated", order: Order): void;
  },
) {
  const { service } = useService();
  const app = useApp(),
    router = useRouter();
  const order = ref<ReturnType<typeof adaptOrder> | null>(null),
    busy = ref(false),
    error = ref(""),
    checked = ref(false),
    mustRefresh = ref(false),
    awaitingBank = ref(false);
  const state = computed(() => paymentState(order.value));
  let disposed = false;
  const controller = new AbortController();
  onScopeDispose(() => {
    disposed = true;
    controller.abort();
  });
  async function perform(action: () => Promise<Order>) {
    if (busy.value) return;
    busy.value = true;
    emit("busy", true);
    error.value = "";
    try {
      const result = await action();
      if (disposed) return;
      order.value = adaptOrder(result);
      checked.value = false;
      mustRefresh.value = false;
      emit("updated", result);
      if (awaitingBank.value && (state.value.paid || state.value.failed)) {
        app.sheet = null;
        await router.push({
          path: "/orders/" + orderId,
          query: { checkout: "1" },
        });
      }
    } catch (e) {
      if (!disposed && errorInfo(e).name !== "AbortError") {
        error.value = errorInfo(e).message;
        // A timeout can happen after the server accepted confirmation. Read before retrying.
        mustRefresh.value = true;
        if (errorInfo(e).status === 409) {
          try {
            const current = await service.order(orderId, controller.signal);
            if (disposed) return;
            order.value = adaptOrder(current);
            checked.value = false;
            mustRefresh.value = false;
            emit("updated", current);
            error.value =
              "Заказ изменился. Данные обновлены — проверьте их перед повторным действием.";
          } catch {
            /* Explicit refresh remains available if reloading failed. */
          }
        }
      }
    } finally {
      if (!disposed) {
        busy.value = false;
        emit("busy", false);
      }
    }
  }
  function saveDelivery(body: DeliverySelection) {
    return perform(() =>
      service.selectDelivery(orderId, body, controller.signal),
    );
  }
  const bankReturn = observePaymentReturn(() => refresh());
  onScopeDispose(bankReturn.dispose);
  function refresh() {
    return perform(() => service.order(orderId, controller.signal));
  }
  function confirm() {
    if (!checked.value || !state.value.canConfirm || mustRefresh.value) return;
    return perform(() =>
      runPaymentCommand(
        service,
        "confirmOrder",
        orderId,
        order.value!.revision,
        controller.signal,
      ),
    );
  }
  function prepare() {
    if (!state.value.canPrepare || mustRefresh.value) return;
    return perform(() =>
      runPaymentCommand(
        service,
        "preparePayment",
        orderId,
        order.value!.revision,
        controller.signal,
      ),
    );
  }
  function checkout() {
    // Re-evaluate expiry at click time, even if the user left the sheet open.
    const url = paymentState(order.value).checkoutUrl;
    if (!url) {
      error.value = "Ссылка недоступна. Обновите статус оплаты.";
      mustRefresh.value = true;
      return;
    }
    try {
      openExternal(url);
      awaitingBank.value = true;
      bankReturn.arm();
    } catch (e) {
      error.value = errorInfo(e).message;
    }
  }
  async function proceed() {
    if (busy.value || mustRefresh.value) return;
    if (awaitingBank.value) {
      await refresh();
      if (disposed || mustRefresh.value || error.value) return;
    }
    if (state.value.canConfirm) {
      await confirm();
      if (mustRefresh.value || error.value) return;
    }
    if (state.value.canPrepare && !state.value.checkoutUrl) {
      await prepare();
      if (mustRefresh.value || error.value) return;
    }
    if (state.value.paid || state.value.failed) {
      app.sheet = null;
      return router.push({
        path: "/orders/" + orderId,
        query: { checkout: "1" },
      });
    }
    if (state.value.checkoutUrl) checkout();
  }
  onMounted(() => {
    refresh();
  });

  return {
    order,
    busy,
    error,
    checked,
    mustRefresh,
    awaitingBank,
    state,
    saveDelivery,
    refresh,
    proceed,
  };
}
