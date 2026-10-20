<script setup>
import { watch, computed } from "vue";
import { useRouter } from "vue-router";
import { useApp } from "../stores/app.js";
import { useResource } from "../composables/useResource.js";
import { service } from "../services/index.js";
import {
  adaptOrder,
  dateRange,
  money,
  eventDate,
} from "../services/adapters/order.js";
import OrderHero from "../components/orders/OrderHero.vue";
import OrderRows from "../components/orders/OrderRows.vue";
import ResourceState from "../components/ui/ResourceState.vue";
import Icon from "../components/ui/Icon.vue";
const app = useApp(),
  router = useRouter();
const { data, error, loading, load } = useResource(async (signal) => {
  const [page, counts] = await Promise.all([
    service.orders({ scope: "all", limit: 20, offset: 0 }, signal),
    service.summary(signal),
  ]);
  let first = page.items[0];
  if (first) first = await service.order(first.id, signal);
  return {
    orders: page.items.map(adaptOrder),
    first: first ? adaptOrder(first) : null,
    counts,
  };
});
watch(
  () => app.scenario,
  () => load(),
  { immediate: true },
);
const order = computed(() => data.value?.first),
  kind = computed(() => order.value?._demo?.kind);
function detail(o = order.value) {
  router.push("/orders/" + o.id);
}
function sheet(type) {
  app.open(type, { order: order.value });
}
</script>
<template>
  <header class="user-header">
    <button class="text-button identity" @click="router.push('/profile')">
      <span class="avatar">{{
        app.profile?.user?.displayName?.[0] || "А"
      }}</span
      >{{ app.profile?.user?.displayName || "Профиль" }}
      <span class="muted">›</span></button
    ><button
      class="avatar manager-avatar"
      aria-label="Менеджер"
      @click="router.push('/manager')"
    >
      А<i v-if="app.isMock" />
    </button>
  </header>
  <ResourceState :loading="loading" :error="error" @retry="load"
    ><template v-if="order"
      ><OrderHero
        :order="order"
        @open="sheet('items')"
        @pay="sheet('payment')"
        @history="
          router.push({ path: '/orders/' + order.id, query: { history: '1' } })
        "
      />
      <div v-if="kind === 'checking'" class="spinner large-spinner" />
      <div v-else-if="kind === 'unpaid'" class="card event-card">
        <div class="split">
          <small>Ожидаемый срок</small
          ><b>{{ dateRange(order.expectedFrom, order.expectedTo) }}</b>
        </div>
        <p class="muted">
          Считаем после оплаты. Если изменится — напишем.<br />Состав и сумма —
          в заказе.
        </p>
      </div>
      <div v-else-if="kind === 'cancelled'" class="card event-card">
        <small>Возврат</small>
        <p>{{ money(order.refunded, order.currency) }} вернутся на карту</p>
        <small>Демонстрационный статус возврата</small>
      </div>
      <div v-else-if="kind === 'ready'" class="card event-card">
        <small>Трек {{ order.delivery?.carrier }}</small
        ><button class="row" @click="sheet('tracking')">
          <strong>{{ order.delivery?.trackingNumber || "Отслеживание" }}</strong
          ><Icon name="copy" /></button
        ><button class="text-button accent" @click="sheet('tracking')">
          Отследить доставку ↗
        </button>
      </div>
      <div v-else-if="kind === 'completed'" class="card event-card">
        <small>Заказ завершён</small>
        <p>Получен</p>
        <button class="text-button accent" @click="detail()">
          Открыть заказ ›
        </button>
      </div>
      <button v-else class="card event-card event-link" @click="detail()">
        <div class="split">
          <small>Последнее событие</small
          ><small>{{ eventDate(order.history.at(-1)?.createdAt) }}</small>
        </div>
        <p>{{ order.history.at(-1)?.clientMessage || order.statusName }}</p>
        <template v-if="order._demo"
          ><hr />
          <small>Дальше</small>
          <div class="split">
            <span>{{ order._demo.next }}</span
            ><b>{{ order._demo.duration }}</b>
          </div></template
        ></button
      ><template v-if="data.orders.length > 1"
        ><div class="section-label split">
          <span>Активные</span><span>{{ data.counts.active }}</span>
        </div>
        <OrderRows
          :orders="
            data.orders.filter((o) => !o.isCompleted && o.id !== order.id)
          "
          @select="detail" />
        <div class="section-label split">
          <span>Завершённые</span><span>{{ data.counts.completed }}</span>
        </div>
        <OrderRows
          :orders="data.orders.filter((o) => o.isCompleted)"
          @select="detail" /></template
      ><button class="text-button all-orders" @click="router.push('/orders')">
        Все заказы · {{ data.counts.total }} ›
      </button></template
    >
    <section v-else class="empty-home">
      <h1>Здесь<br />будет<br />ваш заказ</h1>
      <p>
        Менеджер пришлёт ссылку на заказ. Откройте её — заказ появится здесь.
        Или введите код из ссылки в профиле.
      </p>
      <button class="button primary" @click="router.push('/manager')">
        <Icon name="chat" />Написать менеджеру</button
      ><button class="button" @click="app.open('bind')">
        Привязать заказ по коду
      </button>
    </section></ResourceState
  >
</template>
