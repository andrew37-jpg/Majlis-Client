import { computed, ref, type Ref } from "vue";
import { useService } from "~/composables/useService";
import { openExternal } from "~/integrations/telegram";
import { checkoutDecision } from "~/services/checkout";
import { runPaymentCommand } from "~/services/payment-command";
import { paymentState } from "~/services/payments";
import { useApp } from "~/stores/app";
import { useHaptics } from "~/stores/haptics";
import type { CheckoutContext, CheckoutView } from "~/types/checkout";
import { errorInfo } from "~/utils/errors";

interface CheckoutPaymentOptions extends CheckoutContext {
  view: Ref<CheckoutView>;
  sheet: Ref<string | null>;
  refresh: () => Promise<void>;
  openDetails: () => Promise<unknown>;
}

export function useCheckoutPayment({
  order,
  busy,
  error,
  signal,
  applyOrder,
  change,
  view,
  sheet,
  refresh,
  openDetails,
}: CheckoutPaymentOptions) {
  const { service } = useService();
  const app = useApp();
  const haptics = useHaptics();
  const checked = ref(false);
  const outcome = ref("");
  const elapsed = ref(false);
  const state = computed(() => paymentState(order.value));
  let successHapticPlayed = false;

  function showFailed() {
    outcome.value = order.value?.payment?.status || "";
    view.value = "failed";
  }

  function syncPayment(initial: boolean, verify: boolean) {
    if (state.value.paid) {
      error.value = "";
      view.value = "success";
      if (!successHapticPlayed) {
        successHapticPlayed = true;
        haptics.play("success");
      }
    } else if (initial) {
      if (state.value.failed) showFailed();
      else if (state.value.creating || state.value.checking || verify) {
        // Only the initial read is automatic. Subsequent checks are explicit.
        view.value = "checking";
        elapsed.value = true;
      }
    }
  }

  async function checkPayment() {
    if (signal.aborted || busy.value) return;
    view.value = "checking";
    outcome.value = "";
    elapsed.value = false;
    busy.value = true;
    try {
      await refresh();
      if (signal.aborted) return;
      error.value = "";
      if (state.value.failed) showFailed();
    } catch (e) {
      const info = errorInfo(e);
      if (!signal.aborted && info.name !== "AbortError")
        error.value = info.message;
    } finally {
      busy.value = false;
      if (!signal.aborted && view.value === "checking") elapsed.value = true;
    }
  }

  async function runCommand(command: "confirmOrder" | "preparePayment") {
    const current = order.value!;
    await applyOrder(
      await runPaymentCommand(
        service,
        command,
        current.id,
        current.revision,
        signal,
      ),
    );
  }

  async function pay() {
    if (busy.value || signal.aborted) return;
    sheet.value = null;
    error.value = "";
    busy.value = true;
    try {
      const previous = order.value;
      await refresh();
      if (signal.aborted) return;
      const next = checkoutDecision(order.value, previous, checked.value);
      if (next === "success") return;
      if (next === "recipient" || next === "pickup") {
        busy.value = false;
        await change(next);
        return;
      }
      if (next === "checking") {
        busy.value = false;
        await checkPayment();
        return;
      }

      let payment = paymentState(order.value);
      if (payment.canConfirm) {
        await runCommand("confirmOrder");
        if (signal.aborted) return;
        payment = paymentState(order.value);
        if (payment.paid) return;
        if (payment.failed) return showFailed();
      }
      if (payment.canPrepare && !payment.checkoutUrl) {
        await runCommand("preparePayment");
        if (signal.aborted) return;
        payment = paymentState(order.value);
        if (payment.paid) return;
      }
      if (payment.checkoutUrl || payment.creating || payment.checking) {
        if (payment.checkoutUrl) openExternal(payment.checkoutUrl);
        busy.value = false;
        await checkPayment();
      } else if (payment.failed) {
        showFailed();
      } else {
        error.value = payment.review
          ? "Платёж требует проверки менеджером."
          : "Оплата недоступна для текущего состояния заказа.";
        checked.value = false;
        await refresh().catch(() => {});
      }
    } catch (e) {
      if (signal.aborted) return;
      const info = errorInfo(e);
      if (info.name !== "AbortError") error.value = info.message;
      checked.value = false;
      await refresh().catch(() => {});
    } finally {
      busy.value = false;
    }
  }

  async function retryPayment() {
    await openDetails();
    if (order.value) app.open("payment", { order: order.value });
  }

  return {
    state,
    checked,
    outcome,
    elapsed,
    syncPayment,
    checkPayment,
    pay,
    retryPayment,
  };
}
