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
  const paymentSheet = app.sheet;
  const controller = new AbortController();
  const isActive = () =>
    !disposed && !controller.signal.aborted && app.sheet === paymentSheet;
  onScopeDispose(() => {
    disposed = true;
    controller.abort();
  });
  async function perform(
    action: () => Promise<Order>,
    { blockClose = true } = {},
  ) {
    if (!isActive() || busy.value) return false;
    busy.value = true;
    // Keep controls busy during reads, but only mutations must prevent dismissal.
    // Closing a read-only refresh aborts it through the existing scope controller.
    if (blockClose) emit("busy", true);
    error.value = "";
    try {
      const result = await action();
      if (!isActive()) return false;
      order.value = adaptOrder(result);
      checked.value = false;
      mustRefresh.value = false;
      emit("updated", result);
      if (!isActive()) return false;
      if (awaitingBank.value && (state.value.paid || state.value.failed)) {
        app.sheet = null;
        await router.push({
          path: "/orders/" + orderId,
          query: { checkout: "1" },
        });
        return false;
      }
      return true;
    } catch (e) {
      if (isActive() && errorInfo(e).name !== "AbortError") {
        error.value = errorInfo(e).message;
        // A timeout can happen after the server accepted confirmation. Read before retrying.
        mustRefresh.value = true;
        if (errorInfo(e).status === 409) {
          try {
            const current = await service.order(orderId, controller.signal);
            if (!isActive()) return false;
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
      return false;
    } finally {
      if (isActive()) {
        busy.value = false;
        if (blockClose) emit("busy", false);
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
    return perform(() => service.order(orderId, controller.signal), {
      blockClose: false,
    });
  }
  function confirm() {
    if (
      !isActive() ||
      !checked.value ||
      !state.value.canConfirm ||
      mustRefresh.value
    )
      return false;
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
    if (!isActive() || !state.value.canPrepare || mustRefresh.value)
      return false;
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
    if (!isActive()) return;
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
    if (!isActive() || busy.value || mustRefresh.value) return;
    if (awaitingBank.value) {
      if (!(await refresh()) || !isActive() || mustRefresh.value || error.value)
        return;
    }
    if (state.value.canConfirm) {
      if (!(await confirm()) || !isActive() || mustRefresh.value || error.value)
        return;
    }
    if (state.value.canPrepare && !state.value.checkoutUrl) {
      if (!(await prepare()) || !isActive() || mustRefresh.value || error.value)
        return;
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
