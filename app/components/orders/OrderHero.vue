<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed } from "vue";
import OrderProgress from "./OrderProgress.vue";
import { supplyDateParts } from "~/services/order-presentation.ts";
import { paymentState } from "~/services/payments.ts";
import { supplyDateLabel, hasSupplyDate } from "~/services/order-dates.ts";
import { money, splitMoneyLabel } from "../../services/adapters/order.ts";
import { orderPaymentAction } from "~/services/order-navigation.ts";
defineEmits<{ "open": []; "history": []; "pay": [] }>();
const props = defineProps({ order: {type: Object as PropType<Order>, required: true}, detail: Boolean });
const heading = computed(() =>
  supplyDateLabel(props.order),
);
const amountParts = computed(() =>
  splitMoneyLabel(money(props.order.total, props.order.currency)),
);
const date = computed(() =>
  supplyDateParts(props.order),
);
const state = computed(() => paymentState(props.order));
const paymentAction = computed(() => orderPaymentAction(props.order));
</script>
<template>
  <section class="hero">
    <button class="text-button hero-caption" @click="$emit('open')">
      {{ order.previewName || order.number || "Заказ" }} <span>›</span>
    </button>
    <h1
      v-if="paymentAction === 'pay'"
      class="hero-amount"
      :aria-label="money(order.total, order.currency)"
    >
      <span>{{ amountParts.amount }}</span>
      <small v-if="amountParts.unit">{{ amountParts.unit }}</small>
    </h1>
    <h1 v-else-if="paymentAction === 'check'" class="dates dates-pending">
      Проверяем оплату
    </h1>
    <h1 v-else class="dates" :class="{ 'dates-pending': !hasSupplyDate(order) }">
      <template v-if="date.days"
        ><span>{{ date.days }}</span
        ><small>{{ date.unit }}</small></template
      ><template v-else>{{ date.label }}</template>
    </h1>
    <small v-if="hasSupplyDate(order)">{{
      paymentAction ? heading + " · поступление в Москву" : "ожидаемое поступление в Москву"
    }}</small>
    <div class="status-line">
      <span
        class="badge"
        :class="{
          'badge-paid': state.paid,
          'badge-waiting': !!paymentAction,
        }"
        >{{ order.statusName }}</span
      ><span>{{ order.number }}</span>
    </div>
    <button
      v-if="paymentAction"
      class="button primary hero-pay"
      @click="$emit('pay')"
    >
      {{
        paymentAction === "check"
          ? "Проверить оплату"
          : "Оплатить " + money(order.total, order.currency)
      }}
    </button>
    <OrderProgress v-if="!detail" :order="order" @history="$emit('history')" />
  </section>
</template>
<style scoped>
.hero-amount {
  font: 500 clamp(30px, 11.3vw, 52px) / 0.95 var(--heading);
  letter-spacing: -0.055em;
  overflow-wrap: anywhere;
  margin: 12px 0;
}
.badge.badge-paid {
  color: var(--green);
  background: #158c7444;
}
.badge.badge-waiting {
  color: #ffd173;
  background: #ffffff1a;
}
.hero-amount small {
  margin-left: 8px;
  display: inline;
  font: 500 32px/0.9 var(--heading);
  color: var(--accent);
  letter-spacing: -0.04em;
}
.hero-pay {
  margin: 18px 0;
}
</style>
