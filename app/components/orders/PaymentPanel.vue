<script setup>
import PickupPoint from "~/components/orders/PickupPoint.vue";
import { canChangeDelivery } from "~/services/delivery.js";
import DeliverySelector from "./DeliverySelector.vue";
import { ref, computed, onMounted, onScopeDispose } from "vue";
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
let disposed = false;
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
    openExternal(url);
  } catch (e) {
    error.value = e.message;
  }
}
function manager() {
  app.selection = order.value;
  app.sheet = null;
  router.push("/manager");
}
function onVisible() {
  if (document.visibilityState === "visible" && !busy.value) refresh();
}
onMounted(() => {
  refresh();
  document.addEventListener("visibilitychange", onVisible);
});
onScopeDispose(() =>
  document.removeEventListener("visibilitychange", onVisible),
);
</script>
<template>
  <section class="payment-panel" :aria-busy="busy">
    <template v-if="order">
      <DeliverySelector
        v-if="canChangeDelivery(order)"
        :order="order"
        :disabled="busy || mustRefresh"
        @save="
          (body) =>
            perform(() =>
              service.selectDelivery(props.orderId, body, controller.signal),
            )
        "
      />
      <p>
        Проверьте получателя, место получения и состав заказа перед
        подтверждением.
      </p>
      <div class="card">
        <p>
          <small>Получатель</small><br /><strong>{{
            order.delivery?.recipientName || "Не указан"
          }}</strong>
        </p>
        <p v-if="!order.delivery?.pickupCode">
          <small>Город</small><br /><strong>{{
            order.delivery?.city || "Не указан"
          }}</strong>
        </p>
        <p v-if="order.delivery?.address">{{ order.delivery.address }}</p>
        <PickupPoint :order="order" />
        <div v-for="item in order.items" :key="item.id" class="row">
          <span class="row-content"
            ><strong>{{ item.name }}</strong
            ><small>{{ item.quantity ?? "—" }} шт.</small></span
          >
          <b>{{ money(item.lineAmount, order.currency) }}</b>
        </div>
        <p v-if="!order.items?.length">Состав заказа не указан.</p>
        <p>Товары: {{ money(order.subtotal, order.currency) }}</p>
        <p>Доставка: {{ money(order.deliveryAmount, order.currency) }}</p>
        <p v-if="order.payment">
          Сумма платежа:
          <strong>{{
            money(order.payment.amount, order.payment.currency)
          }}</strong>
        </p>
        <p>Статус: {{ order.paymentLabel }}</p>
        <p>Внесено: {{ money(order.paid, order.currency) }}</p>
        <p>Возвращено: {{ money(order.refunded, order.currency) }}</p>
        <p>После возвратов: {{ money(order.netPaid, order.currency) }}</p>
      </div>
      <p v-if="state.review" role="status">
        Платёж требует проверки менеджером.
      </p>
      <p v-else-if="state.paid" role="status">Платёж подтверждён сервером.</p>
      <p v-else-if="state.creating" role="status">
        Ссылка оплаты готовится. Обновите статус через некоторое время.
      </p>
      <template v-else-if="state.canConfirm">
        <label class="choice"
          ><input
            v-model="checked"
            type="checkbox"
            :disabled="busy || mustRefresh"
          />Получатель, место получения и товары указаны верно</label
        >
        <button
          class="button primary"
          :disabled="busy || !checked || mustRefresh"
          @click="confirm"
        >
          Далее — подготовить оплату
        </button>
      </template>
      <template v-else-if="state.canPrepare">
        <button
          v-if="state.checkoutUrl"
          class="button primary"
          :disabled="busy || mustRefresh"
          @click="checkout"
        >
          Перейти к оплате
        </button>
        <template v-else>
          <p>Активная ссылка оплаты пока недоступна.</p>
          <button
            class="button primary"
            :disabled="busy || mustRefresh"
            @click="prepare"
          >
            Получить ссылку оплаты
          </button>
        </template>
      </template>
      <p v-else-if="order.requiresDeliverySelection">
        Сначала сохраните способ получения заказа.
      </p>
      <p v-else>Оплата для текущего состояния заказа недоступна.</p>
      <p v-if="state.canPrepare" class="muted">
        После оплаты вернитесь сюда и проверьте статус. Открытие ссылки не
        подтверждает оплату.
      </p>
      <button class="button" :disabled="busy" @click="manager">
        Связаться с менеджером
      </button>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="mustRefresh" class="muted">
      Перед повторным действием обновите данные заказа и проверьте их.
    </p>
    <button class="button" :disabled="busy" @click="refresh">
      {{ busy ? "Загружаем…" : "Обновить статус оплаты" }}
    </button>
  </section>
</template>
<style scoped>
.payment-panel {
  min-width: 0;
  overflow-wrap: anywhere;
}
.payment-panel .row {
  gap: 12px;
}
.payment-panel .row-content {
  min-width: 0;
}
.payment-panel .row b {
  flex-shrink: 0;
}
.payment-panel .choice {
  align-items: center;
}
</style>
