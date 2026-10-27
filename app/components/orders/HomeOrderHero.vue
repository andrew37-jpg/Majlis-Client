<script setup>
import { computed } from "vue";
import { dateParts } from "~/services/order-presentation.js";
import {
  dateRange,
  money,
  splitMoneyLabel,
} from "~/services/adapters/order.js";
import { homePresentation } from "~/services/home-presentation.js";
import OrderProgress from "./OrderProgress.vue";
const props = defineProps({ order: Object });
defineEmits(["open", "pay", "history"]);
const view = computed(() => homePresentation(props.order));
const date = computed(() =>
  dateParts(props.order.expectedFrom, props.order.expectedTo),
);
const amount = computed(() =>
  splitMoneyLabel(money(props.order.total, props.order.currency)),
);
</script>
<template>
  <section class="home-order-hero" :class="'home-kind-' + view.kind">
    <button class="home-caption" @click="$emit('open')">
      <template v-if="view.kind === 'checking'"
        >Заказ {{ order.number }}</template
      >
      <template v-else
        >{{ order.previewName || order.number
        }}<template v-if="view.kind === 'payment'"> · к оплате</template
        ><template v-else-if="view.kind === 'ready'"> ждёт вас</template
        ><template v-else-if="view.kind === 'cancelled'">
          · {{ order.number }}</template
        ><template v-else> приедет</template></template
      >
      <span
        v-if="view.kind === 'payment' || view.kind === 'transit'"
        aria-hidden="true"
      >
        ›</span
      >
    </button>
    <h1 v-if="view.kind === 'payment'" class="home-amount">
      <span>{{ amount.amount }}</span
      ><small>{{ amount.unit }}</small>
    </h1>
    <h1 v-else-if="view.kind === 'checking'" class="home-message">
      Проверяем<br />оплату
    </h1>
    <h1 v-else-if="view.kind === 'ready'" class="home-message">
      Можно<br />забирать
    </h1>
    <h1 v-else-if="view.kind === 'cancelled'" class="home-message">
      Заказ<br />отменён
    </h1>
    <h1 v-else class="home-dates">
      <template v-if="date.days"
        ><span>{{ date.days }}</span
        ><small>{{ date.unit }}</small></template
      ><template v-else>{{ date.label }}</template>
    </h1>
    <p v-if="view.kind === 'transit'" class="home-date-caption">
      ожидаемый срок<template v-if="view.delayed">
        · было {{ view.baseline
        }}<template v-if="order.statusDescription"
          >, {{ order.statusDescription }}</template
        ></template
      >
    </p>
    <div class="home-status-line">
      <span
        class="home-pill"
        :class="{
          'home-pill-green':
            view.kind === 'ready' ||
            (view.kind === 'transit' && view.hasBaseline && !view.delayed),
          'home-pill-delay': view.delayed,
          'home-pill-payment': view.kind === 'payment',
        }"
        >{{
          view.kind === "transit" && view.hasBaseline
            ? view.delayed
              ? "Задержка"
              : "В срок"
            : view.kind === "checking"
              ? "Проверяем"
              : view.kind === "payment"
                ? "Ждёт оплаты"
                : view.refunded
                  ? "Возврат оформлен"
                  : order.statusName
        }}</span
      >
      <span v-if="view.kind === 'transit'">{{ view.stage }}</span>
      <span v-else-if="view.kind === 'payment'">{{ order.number }}</span>
    </div>
    <template v-if="view.kind === 'checking'"
      ><p class="home-checking-note">
        Заказ сохранён, ничего не нужно делать заново.
      </p>
      <span class="home-spinner" role="status" aria-label="Проверяем оплату"
    /></template>
    <button
      v-if="view.kind === 'payment'"
      class="button primary home-payment-action"
      @click="$emit('pay')"
    >
      Перейти к оплате
    </button>
    <OrderProgress
      v-if="view.kind === 'transit' || view.kind === 'ready'"
      :order="order"
      :route-label="view.route"
      @history="$emit('history')"
    />
  </section>
</template>
<style scoped>
.home-caption {
  display: block;
  text-align: left;
  padding: 0;
  color: #b7bdd9;
  font: 400 14px/1.4 var(--font);
  margin: 0 0 10px;
  max-width: 100%;
  overflow-wrap: anywhere;
}
h1.home-dates {
  display: flex;
  gap: 14px;
  align-items: baseline;
  font: 500 clamp(54px, 18vw, 70px) / 0.95 var(--heading);
  letter-spacing: -0.065em;
  white-space: nowrap;
}
h1.home-dates small {
  font: 500 32px/0.95 var(--heading);
  letter-spacing: -0.045em;
  color: #aeb8e2;
}
h1.home-message {
  font: 500 clamp(40px, 13vw, 52px) / 0.92 var(--heading);
  letter-spacing: -0.065em;
}
h1.home-amount {
  display: flex;
  align-items: baseline;
  gap: 14px;
  font: 500 clamp(39px, 13.3vw, 52px) / 0.95 var(--heading);
  letter-spacing: -0.065em;
}
h1.home-amount small {
  font: 500 32px/1 var(--heading);
  color: #aeb8e2;
  letter-spacing: -0.045em;
}
.home-date-caption {
  color: #9092a3;
  font-size: 12px;
  line-height: 1.4;
  margin: 10px 0 14px;
}
.home-status-line {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  color: #b7bdd9;
  font-size: 14px;
  line-height: 1.3;
  margin-top: 16px;
}
.home-pill {
  display: inline-block;
  border-radius: 20px;
  padding: 4px 10px;
  background: #b5bfff26;
  font-size: 12px;
  font-weight: 500;
  color: #c8d0ff;
}
.home-pill-green {
  color: #77e9c7;
  background: #158c7438;
}
.home-pill-delay {
  color: #ff9878;
  background: #ff987826;
}
.home-pill-payment {
  color: #ffd173;
  background: #ffd17326;
}
.home-payment-action {
  margin: 18px -6px 0;
  width: calc(100% + 12px);
  min-height: 54px;
  font-size: 16px;
}
.home-checking-note {
  margin-top: 14px;
  color: #b7bdd9;
  font-size: 14px;
  line-height: 1.45;
}
.home-spinner {
  display: block;
  width: 44px;
  height: 44px;
  margin-top: 60px;
  border: 3px solid #ffffff30;
  border-top-color: white;
  border-radius: 50%;
  animation: home-payment-spin 1s linear infinite;
}
@keyframes home-payment-spin {
  to {
    transform: rotate(360deg);
  }
}
.home-kind-checking .home-status-line,
.home-kind-ready .home-status-line,
.home-kind-cancelled .home-status-line {
  margin-top: 16px;
}
@media (max-width: 359px) {
  h1.home-dates {
    font-size: 58px;
    gap: 8px;
  }
  h1.home-dates small {
    font-size: 26px;
  }
  h1.home-amount {
    font-size: 42px;
    gap: 8px;
  }
  h1.home-amount small {
    font-size: 28px;
  }
  h1.home-message {
    font-size: 44px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .home-spinner {
    animation: none;
  }
}
</style>
<style scoped>
.home-date-caption {
  margin-top: 2px;
  margin-bottom: 12px;
}
.home-kind-transit .home-status-line {
  margin-top: 14px;
}
</style>
