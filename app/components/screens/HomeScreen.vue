<script setup lang="ts">
import { orderStatusLabel } from "~/services/order-status.ts";
import { useOrderRefresh } from "~/composables/useOrderRefresh.ts";
import { computed } from "vue";
import OrderPicker from "~/components/orders/OrderPicker.vue";
import { supplyDateLabel } from "~/services/order-dates.ts";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { Order } from "~/types/domain";
import { errorInfo } from "~/utils/errors";
import { useHomeOrders } from "~/composables/useHomeOrders.ts";
import { copyText, openExternal } from "~/integrations/telegram/index.ts";
import { homeEventTime } from "~/services/home-presentation.ts";
import { paymentState } from "~/services/payments.ts";
import { useRouter } from "#imports";
import { useApp } from "~/stores/app.ts";
import { useService } from "~/composables/useService.ts";
const { service } = useService();
import { money } from "~/services/adapters/order.ts";
import UserAvatar from "~/components/ui/UserAvatar.vue";
import HomeOrderHero from "~/components/orders/HomeOrderHero.vue";
import OrderRows from "~/components/orders/OrderRows.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
import { orderLocation } from "~/services/order-navigation.ts";
const app = useApp(),
  router = useRouter();
const selectedId = computed({
  get: () => app.views.home?.orderId || "",
  set: (orderId: string) => { app.views.home = { ...app.views.home, orderId }; },
});
const { data, orders, error, loading, load, order, verificationError, pending, verify,
  presentation, nextStep, activeOrders, completedOrders, refresh, refreshError } = useHomeOrders(service, selectedId);
useOrderRefresh(refresh, () => app.authorized && !app.sheet);
async function copyTracking() {
  try {
    await copyText(order.value?.delivery?.trackingNumber);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
function track() {
  try {
    openExternal(order.value?.delivery?.trackingUrl || "");
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
function detail(o: Order | null | undefined = order.value) {
  if (!o) return;
  router.push(orderLocation(o.id, "details", "home"));
}
function sheet(type: string) {
  app.open(type, { order: order.value ?? null });
}
</script>
<template>
  <section class="home-screen" :class="'home-view-' + presentation.kind">
    <header v-if="!error" class="user-header">
      <button class="text-button identity" @click="router.push('/profile')">
        <UserAvatar :name="app.profile?.user?.displayName"
          :user-id="app.profile?.user?.providerUserId" :user-provider="app.profile?.user?.provider" />{{ app.profile?.user?.displayName || "Профиль" }}
        <span class="muted">›</span></button
      ><button
        class="avatar manager-avatar"
        aria-label="Менеджер"
        @click="router.push('/manager')"
      >
        <span aria-hidden="true">A</span><i aria-hidden="true" />
      </button>
    </header>
    <OrderPicker v-if="orders.length > 1" :orders="orders" :selected-id="order?.id" @select="selectedId = $event" />
    <UiInlineError v-if="refreshError" role="status">
      Не удалось обновить заказы. Показаны последние загруженные данные.
      <button class="text-button" @click="refresh">Повторить</button>
    </UiInlineError>
    <ResourceState :loading="loading" :error="error" @retry="load"
      ><template v-if="order"
        ><HomeOrderHero
          :order="order"
          @open="sheet('items')"
          @pay="router.push(orderLocation(order.id, 'checkout', 'home'))"
          @history="router.push(orderLocation(order.id, 'history', 'home'))"
        />
        <button
          v-if="paymentState(order).checking"
          class="text-button"
          :disabled="pending"
          @click="verify"
        >
          Проверить статус оплаты
        </button>
        <UiInlineError v-if="verificationError" class="error" role="alert">
          {{ verificationError }}
          <button class="text-button" @click="verify">Проверить снова</button>
        </UiInlineError>
        <div v-if="presentation.kind === 'payment'" class="card home-estimate">
          <div class="split">
            <small>Поступление в Москву</small
            ><span>{{
              supplyDateLabel(order)
            }}</span>
          </div>
          <p>
            Плановая дата поступления на склад. Если изменится — напишем.<br />Состав и сумма
            — в заказе.
          </p>
        </div>
        <div
          v-else-if="
            presentation.kind === 'ready' && order.delivery?.trackingNumber
          "
          class="card home-tracking"
        >
          <div class="split">
            <small>Трек {{ order.delivery.carrier }}</small
            ><small>{{ order.delivery.pickupName }}</small>
          </div>
          <div class="split home-tracking-number">
            <strong>{{ order.delivery.trackingNumber }}</strong
            ><button
              class="home-copy"
              aria-label="Скопировать трек-номер"
              @click="copyTracking"
            >
              <Icon name="copy" />
            </button>
          </div>
          <button
            v-if="order.delivery.trackingUrl"
            class="home-track-link"
            @click="track"
          >
            Отследить на сайте {{ order.delivery.carrier
            }}<Icon name="external" />
          </button>
          <p v-else class="muted">Ссылка отслеживания пока недоступна.</p>
        </div>
        <div
          v-else-if="presentation.kind === 'cancelled'"
          class="card home-refund"
        >
          <div class="split">
            <small>Возврат</small
            ><small>{{ homeEventTime(order.updatedAt) }}</small>
          </div>
          <p v-if="presentation.refunded">
            {{ money(order.refunded, order.currency) }} · возврат оформлен
          </p>
          <p v-else>
            {{ order.statusDescription || "Статус возврата уточняется" }}
          </p>
          <small v-if="presentation.refunded"
            >Срок зачисления зависит от банка.</small
          >
        </div>
        <button
          v-else-if="presentation.kind === 'transit'"
          class="card event-card event-link"
          @click="detail()"
        >
          <div class="split">
            <small>{{ presentation.lastEvent?.event.statusCode === order.statusCode ? "Последнее событие" : "Текущий статус" }}</small>
            <time v-if="presentation.lastEvent && presentation.lastEvent.event.statusCode === order.statusCode && homeEventTime(presentation.lastEvent.startedAt) !== '—'"
              :datetime="presentation.lastEvent.startedAt">{{ homeEventTime(presentation.lastEvent.startedAt) }}</time>
          </div>
          <p>{{ orderStatusLabel(order.statusCode) }}</p>
          <div v-if="nextStep" class="client-next">
            <div class="home-next-stage">
              <small>Дальше</small>
              <strong>{{ nextStep.label }}</strong>
            </div>
            <div v-if="nextStep.workingDayValue" class="home-next-days"
              :aria-label="`${nextStep.description} графика поставки`">
              <small>{{ nextStep.workingDayLabel }}</small>
              <b>{{ nextStep.workingDayValue }}</b>
            </div>
          </div>
        </button>
        <template v-if="activeOrders.length"
          ><div class="section-label split">
            <span>Активные</span><span>{{ activeOrders.length }}</span>
          </div>
          <OrderRows home :orders="activeOrders" @select="detail"
        /></template>
        <UiInlineError v-if="data?.completedError" class="error">
          Не удалось загрузить завершённые заказы. {{ data.completedError }}
          <button class="text-button" @click="load()">Попробовать снова</button>
        </UiInlineError>
        <template v-if="completedOrders.length"
          ><div class="section-label split">
            <span>Завершённые</span><span>{{ completedOrders.length }}</span>
          </div>
          <OrderRows home :orders="completedOrders" @select="detail"
        /></template>
        <button
          v-if="Number(data?.counts.total) > data!.orders.length"
          class="text-button all-orders"
          @click="router.push('/orders')"
        >
          Все заказы · {{ data?.counts.total }} ›
        </button></template
      >
      <section v-else-if="data" class="empty-home">
        <h1>Здесь<br />будет<br />ваш заказ</h1>
        <p>
          Менеджер пришлёт ссылку на заказ. Откройте её — заказ появится здесь.
        </p>
        <button class="button primary" @click="router.push('/manager')">
          <Icon name="chat" />Написать менеджеру
        </button>
        <button class="button home-bind" @click="app.open('bind')">
          Привязать заказ по коду
        </button>
      </section></ResourceState
    >
  </section>
</template>
<style scoped>
.home-screen .home-estimate,
.home-screen .home-tracking,
.home-screen .home-refund {
  margin: 8px -6px 0;
  padding: 16px;
  width: calc(100% + 12px);
  text-align: left;
}
.home-estimate p {
  color: #90919c;
  font-size: 13px;
  line-height: 1.5;
  margin: 8px 0 0;
}
.home-screen .home-tracking {
  margin-top: 30px;
}
.home-screen .home-refund {
  margin-top: 24px;
}
.home-refund p {
  font-size: 16px;
  margin: 6px 0;
}
.home-tracking-number {
  margin: 12px 0;
  gap: 12px;
}
.home-tracking-number strong {
  font: 500 20px/1.3 var(--heading);
  letter-spacing: -0.04em;
  overflow-wrap: anywhere;
}
.home-copy {
  display: grid;
  place-items: center;
  background: #ffffff18;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
}
.home-track-link {
  display: flex;
  justify-content: space-between;
  width: 100%;
  align-items: center;
  color: #b5bfff;
  font-size: 14px;
  border-top: 1px solid var(--line);
  padding: 14px 0 0;
  text-align: left;
}
.home-screen .empty-home {
  margin-top: 42px;
}
.empty-home h1 {
  font: 500 clamp(42px, 13vw, 52px) / 0.92 var(--heading);
  letter-spacing: -0.065em;
}
.home-screen .empty-home p {
  font-size: 14px;
  line-height: 1.45;
  margin: 16px 0 18px;
}
.home-screen .empty-home .button {
  min-height: 54px;
  margin: 8px -6px 0;
  width: calc(100% + 12px);
  font-size: 16px;
}
.home-bind {
  background: rgba(9, 11, 24, 0.88);
  border: 1px solid var(--line);
}
</style>
<style scoped>
/* The screenshot shows the manager mark as artwork, not an online-status API. */
.home-screen .manager-avatar > span {
  font: 500 15px/1 var(--font);
}
.home-screen :deep(.client-progress .current) {
  background: #fff;
}
</style>
<style scoped>
.home-screen .event-card > .split time {
  flex-shrink: 0;
  font-size: 11px;
  line-height: 1.3;
  color: var(--muted);
}
.home-screen .event-card p {
  font-size: 16px;
  font-weight: 400;
  overflow-wrap: anywhere;
}
.home-screen .client-next {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: end;
}
.home-next-stage, .home-next-days {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.home-next-days {
  text-align: right;
}
.home-screen .client-next small {
  font-size: 11px;
  line-height: 1.3;
  color: var(--muted);
}
.home-screen .client-next strong {
  font-size: 16px;
  line-height: 1.35;
  font-weight: 400;
  overflow-wrap: anywhere;
}
</style>
