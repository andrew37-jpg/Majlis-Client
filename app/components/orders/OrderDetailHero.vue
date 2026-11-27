<script setup lang="ts">
import OrderDestination from "./OrderDestination.vue";
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed } from "vue";
import { detailPresentation } from "~/services/order-detail-presentation.ts";
import { receivedDate } from "~/services/receipt";
import { orderArrival, supplyDateLabel } from "~/services/order-dates.ts";
import { dateParts } from "~/services/order-presentation.ts";
import {
  money,
  splitMoneyLabel,
} from "~/services/adapters/order.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true} });
const receiptDate = computed(() => receivedDate(props.order.delivery?.deliveredAt, "short"));
const view = computed(() => detailPresentation(props.order));
const arrival = computed(() => orderArrival(props.order));
const date = computed(() => ({ ...dateParts(arrival.value.from, arrival.value.to), label: arrival.value.label }));
const amount = computed(() =>
  splitMoneyLabel(money(props.order.total, props.order.currency)),
);
</script>
<template>
  <header class="order-detail-hero" :class="'detail-kind-' + view.kind">
    <p class="detail-caption">{{ order.previewName || order.number }}</p>
    <h1
      v-if="view.kind === 'payment'"
      class="detail-amount"
      :aria-label="money(order.total, order.currency)"
    >
      <span>{{ amount.amount }}</span
      ><small>{{ amount.unit }}</small>
    </h1>
    <h1 v-else-if="view.kind === 'received'" class="detail-word">Получен</h1>
    <h1 v-else-if="view.kind === 'ready'" class="detail-word">
      Можно<br />забирать
    </h1>
    <h1 v-else-if="view.kind === 'checking'" class="detail-word">
      Проверяем<br />оплату
    </h1>
    <h1 v-else-if="view.kind === 'cancelled'" class="detail-word">
      Заказ<br />отменён
    </h1>
    <h1 v-else-if="view.kind === 'unknown'" class="detail-word">Статус уточняется</h1>
    <h1 v-else class="detail-dates" :class="{ 'supply-date-pending': !date.days }">
      <template v-if="date.days"
        ><span>{{ date.days }}</span
        ><small>{{ date.unit }}</small></template
      ><template v-else>{{ date.label }}</template>
    </h1>
    <p v-if="view.kind === 'transit'" class="detail-date-note">
      {{ arrival.caption }}
    </p>
    <OrderDestination :order="order" />
    <div class="detail-status">
      <span
        class="detail-pill"
        :class="{
          'detail-pill-green':
            view.kind === 'received' ||
            view.kind === 'ready',
          'detail-pill-pay': view.kind === 'payment',
        }"
        >{{
          view.kind === "received"
            ? "Получен"
            : view.kind === "payment"
              ? "Ждёт оплаты"
              : view.statusPill
        }}</span
      >
      <span v-if="view.kind === 'payment'"
        >поступление в Москву: {{ supplyDateLabel(order) }}</span
      >
      <span v-else-if="view.kind === 'transit'"
        >{{ view.stage }}</span
      >
      <span v-else-if="view.kind === 'received' && receiptDate">{{ receiptDate }}</span>
    </div>
  </header>
</template>
<style scoped>
.order-detail-hero {
  margin: 20px 0 8px;
}
.detail-caption {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.4;
  color: #b7bdd9;
  overflow-wrap: anywhere;
}
h1.detail-dates {
  display: flex;
  align-items: baseline;
  gap: 14px;
  font: 500 clamp(52px, 18.45vw, 72px) / 0.9 var(--heading);
  letter-spacing: -0.065em;
}
h1.detail-dates small {
  font: 500 32px/1 var(--heading);
  color: #aeb8e2;
  letter-spacing: -0.045em;
}
h1.detail-amount {
  display: flex;
  align-items: baseline;
  gap: 14px;
  font: 500 clamp(40px, 13.3vw, 52px) / 0.95 var(--heading);
  letter-spacing: -0.06em;
}
h1.detail-amount small {
  font: 500 32px/1 var(--heading);
  color: #aeb8e2;
}
h1.detail-word {
  font: 500 clamp(40px, 13.3vw, 52px) / 0.9 var(--heading);
  letter-spacing: -0.065em;
  overflow-wrap: anywhere;
}
.detail-date-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: #90919c;
  line-height: 1.4;
}
.detail-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.4;
  color: #b7bdd9;
}
.detail-pill {
  padding: 4px 10px;
  border-radius: 20px;
  background: #b5bfff26;
  color: #c7d1ff;
  font-size: 12px;
  line-height: 1.4;
  font-weight: 500;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}
.detail-pill-green {
  background: #158c7438;
  color: #77e9c7;
}
.detail-pill-pay {
  background: #ffd17326;
  color: #ffd173;
}
.detail-pill-delay {
  background: #ff987826;
  color: #ff9878;
}
@media (max-width: 359px) {
  h1.detail-dates {
    font-size: 58px;
    gap: 8px;
  }
  h1.detail-dates small {
    font-size: 26px;
  }
  h1.detail-amount {
    font-size: 42px;
    gap: 8px;
  }
  h1.detail-amount small {
    font-size: 28px;
  }
  h1.detail-word {
    font-size: 44px;
  }
}
</style>

<style scoped>
h1.supply-date-pending { font-size: clamp(26px, 8vw, 36px); line-height: 1.1; white-space: normal; overflow-wrap: anywhere; }
</style>
