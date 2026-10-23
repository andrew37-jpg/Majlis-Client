<script setup>
import { watch, computed } from "vue";
import { useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import { useResource } from "~/composables/useResource.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
import {
  adaptOrder,
  dateRange,
  money,
  eventDate,
} from "~/services/adapters/order.js";
import OrderHero from "~/components/orders/OrderHero.vue";
import OrderRows from "~/components/orders/OrderRows.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
const app = useApp(),
  router = useRouter();
const { data, error, loading, load } = useResource(async (signal) => {
  const [page, counts] = await Promise.all([
    service.orders({ scope: "active", limit: 20, offset: 0 }, signal),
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
load();
const order = computed(() => data.value?.first);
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
        app.profile?.user?.displayName?.[0] || "?"
      }}</span
      >{{ app.profile?.user?.displayName || "Профиль" }}
      <span class="muted">›</span></button
    ><button
      class="avatar manager-avatar"
      aria-label="Менеджер"
      @click="router.push('/manager')"
    >
      <Icon name="chat" />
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
      <button class="card event-card event-link" @click="detail()">
        <div class="split">
          <small>Последнее событие</small
          ><small>{{ eventDate(order.history?.at(-1)?.createdAt) }}</small>
        </div>
        <p>
          {{ order.history?.at(-1)?.clientMessage || order.statusName }}
        </p></button
      ><template v-if="data.orders.length > 1"
        ><div class="section-label split">
          <span>Активные</span><span>{{ data.counts.active ?? "—" }}</span>
        </div>
        <OrderRows
          :orders="
            data.orders.filter((o) => !o.isCompleted && o.id !== order.id)
          "
          @select="detail"
        /> </template
      ><button class="text-button all-orders" @click="router.push('/orders')">
        Все заказы · {{ data.counts.total ?? "—" }} ›
      </button></template
    >
    <section v-else-if="data" class="empty-home">
      <h1>Нет активных<br />заказов</h1>
      <p>
        Сервер не вернул активных заказов. Все доступные заказы можно посмотреть
        в списке.
      </p>
      <button class="button primary" @click="router.push('/manager')">
        <Icon name="chat" />Написать менеджеру</button
      ><button class="button" @click="router.push('/orders')">
        Все заказы
      </button>
    </section></ResourceState
  >
</template>
