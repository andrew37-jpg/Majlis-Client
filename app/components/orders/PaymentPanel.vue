<script setup>
import PickupPoint from "~/components/orders/PickupPoint.vue";
import { canChangeDelivery } from "~/services/delivery.js";
import DeliverySelector from "./DeliverySelector.vue";
import { ref, computed, onMounted } from "vue";
import { useService } from "~/composables/useService.js";
import { useApp } from "~/stores/app.js";
import { useRouter } from "#imports";
import { adaptOrder, money } from "~/services/adapters/order.js";
import { paymentState } from "~/services/payments.js";
import { runPaymentCommand } from "~/services/payment-command.js";
import { openExternal } from "~/integrations/telegram/index.js";
const props = defineProps({ orderId: { type: String, required: true } });
const emit = defineEmits(["busy", "updated"]);
const { service } = useService();
const app = useApp(),
  router = useRouter();
const order = ref(null),
  busy = ref(false),
  error = ref(""),
  checked = ref(false),
  mustRefresh = ref(false);
const state = computed(() => paymentState(order.value));
let disposed = false,
  awaitingBank = false;
const controller = new AbortController();
onScopeDispose(() => {
  disposed = true;
  controller.abort();
});
async function perform(action) {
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
    if (awaitingBank && (state.value.paid || state.value.failed)) {
      app.sheet = null;
      await router.push({
        path: "/orders/" + props.orderId,
        query: { checkout: "1" },
      });
    }
  } catch (e) {
    if (!disposed && e.name !== "AbortError") {
      error.value = e.message;
      // A timeout can happen after the server accepted confirmation. Read before retrying.
      mustRefresh.value = true;
      if (e.status === 409) {
        try {
          const current = await service.order(props.orderId, controller.signal);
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
function refresh() {
  return perform(() => service.order(props.orderId, controller.signal));
}
function confirm() {
  if (!checked.value || !state.value.canConfirm || mustRefresh.value) return;
  return perform(() =>
    runPaymentCommand(
      service,
      "confirmOrder",
      props.orderId,
      order.value.revision,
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
      props.orderId,
      order.value.revision,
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
    awaitingBank = true;
    openExternal(url);
  } catch (e) {
    error.value = e.message;
  }
}
async function proceed() {
  if (busy.value || mustRefresh.value) return;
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
      path: "/orders/" + props.orderId,
      query: { checkout: "1" },
    });
  }
  if (state.value.checkoutUrl) checkout();
}
function manager() {
  app.selection = order.value;
  app.sheet = null;
  router.push("/manager");
}
onMounted(() => {
  refresh();
});
</script>
<template>
  <section class="payment-panel" :aria-busy="busy">
    <template v-if="order">
      <div class="payment-breakdown">
        <div v-for="item in order.items" :key="item.id" class="payment-line">
          <span>{{ item.name }}</span
          ><b>{{ money(item.lineAmount, order.currency) }}</b>
        </div>
        <div class="payment-line">
          <span>Доставка до {{ order.delivery?.carrier || "получателя" }}</span
          ><b>{{ money(order.deliveryAmount, order.currency) }}</b>
        </div>
      </div>
      <p v-if="state.paid" role="status">Оплачено полностью</p>
      <p v-else-if="state.review" role="status">
        Платёж требует проверки менеджером.
      </p>
      <p v-else-if="state.creating || state.checking" role="status">
        Проверяем оплату. Заказ сохранён.
      </p>
      <template
        v-else-if="state.canConfirm || state.canPrepare || state.checkoutUrl"
      >
        <p class="payment-note">
          Откроется страница оплаты банка. После оплаты вернитесь в приложение —
          проверим статус.
        </p>
        <template v-if="state.canConfirm">
          <DeliverySelector
            v-if="canChangeDelivery(order)"
            :order="order"
            :disabled="busy || mustRefresh"
            @save="
              (body) =>
                perform(() =>
                  service.selectDelivery(
                    props.orderId,
                    body,
                    controller.signal,
                  ),
                )
            "
          />
          <label class="choice"
            ><input
              v-model="checked"
              type="checkbox"
              :disabled="busy || mustRefresh"
            />Получатель, состав и место получения указаны верно</label
          >
        </template>
        <button
          class="button primary"
          :disabled="busy || mustRefresh || (state.canConfirm && !checked)"
          @click="proceed"
        >
          {{ busy ? "Проверяем…" : "Перейти к оплате" }}
        </button>
      </template>
      <p v-else>Оплата для текущего состояния заказа недоступна.</p>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="mustRefresh" class="muted">
      Обновите данные заказа перед повторной попыткой.
    </p>
    <button
      v-if="
        mustRefresh || state.creating || state.checking || (!order && !busy)
      "
      class="button"
      :disabled="busy"
      @click="refresh"
    >
      Обновить статус оплаты
    </button>
    <p v-if="busy && !order" role="status">Загружаем…</p>
  </section>
</template>
<style scoped>
.payment-panel {
  min-width: 0;
  overflow-wrap: anywhere;
}
.payment-breakdown {
  padding: 0 16px;
  background: #0b0d1d66;
  border-radius: 22px;
  margin: 17px 0 14px;
}
.payment-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 11px 0;
  border-bottom: 1px solid #ffffff14;
  font-size: 13px;
  line-height: 1.4;
}
.payment-line:last-child {
  border: 0;
}
.payment-line span {
  color: #9394a3;
}
.payment-line b {
  font-weight: 500;
  flex-shrink: 0;
}
.payment-note {
  font-size: 13px;
  color: #9394a3;
  line-height: 1.45;
  margin: 14px 0 17px;
}
.payment-panel .button.primary {
  min-height: 56px;
  font-size: 17px;
  margin-top: 0;
}
</style>
