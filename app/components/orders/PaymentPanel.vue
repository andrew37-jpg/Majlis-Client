<script setup lang="ts">
import UiInlineError from "~/components/ui/UiInlineError.vue";
import DeliverySelector from "./DeliverySelector.vue";
import { canChangeDelivery, requiresDeliveryChoice } from "~/services/delivery";
import { money } from "~/services/adapters/order";
import { usePaymentPanel } from "~/composables/usePaymentPanel";
import type { Order } from "~/types/domain";
const props = defineProps<{ orderId: string }>();
const emit = defineEmits<{ busy: [value: boolean]; updated: [order: Order] }>();
const {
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
} = usePaymentPanel(props.orderId, emit);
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
      <p v-if="state.refunded" role="status">Возвращено</p>
      <p v-else-if="state.paid" role="status">Оплачено полностью</p>
      <p v-else-if="state.review" role="status">
        Платёж требует проверки менеджером.
      </p>
      <p v-else-if="state.creating || state.checking" role="status">
        Проверяем оплату. Заказ сохранён.
      </p>
      <DeliverySelector
        v-else-if="requiresDeliveryChoice(order) && canChangeDelivery(order)"
        :order="order"
        :disabled="busy || mustRefresh"
        @save="saveDelivery"
      />
      <template
        v-else-if="state.canConfirm || state.canPrepare || state.checkoutUrl"
      >
        <p class="payment-note">
          Откроется страница оплаты банка. После оплаты вернитесь в приложение —
          проверим статус.
        </p>
        <template v-if="state.canConfirm">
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
    <UiInlineError v-if="error" class="error" role="alert">{{
      error
    }}</UiInlineError>
    <p v-if="mustRefresh" class="muted">
      Обновите данные заказа перед повторной попыткой.
    </p>
    <button
      v-if="
        awaitingBank ||
        mustRefresh ||
        state.creating ||
        state.checking ||
        (!order && !busy)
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
