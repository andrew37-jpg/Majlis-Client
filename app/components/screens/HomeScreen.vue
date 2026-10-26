<script setup>
import SupportContact from "~/components/ui/SupportContact.vue";
import { watch, computed, onMounted, onScopeDispose, ref } from "vue";
import { paymentState } from "~/services/payments.js";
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
import { orderProgress } from "~/services/order-presentation.js";
import OrderHero from "~/components/orders/OrderHero.vue";
import OrderRows from "~/components/orders/OrderRows.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
import { orderLocation } from "~/services/order-navigation.js";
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
const verificationError = ref("");
let timer,
  pending = false,
  disposed = false;
const verification = new AbortController();
function scheduleVerification(delay = 5000) {
  clearTimeout(timer);
  if (
    !disposed &&
    document.visibilityState === "visible" &&
    paymentState(order.value).checking
  )
    timer = setTimeout(verify, delay);
}
async function verify() {
  if (
    pending ||
    disposed ||
    !order.value ||
    document.visibilityState !== "visible"
  )
    return;
  pending = true;
  const id = order.value.id;
  let delay = 5000;
  try {
    const fresh = adaptOrder(await service.order(id, verification.signal));
    if (!disposed && data.value?.first?.id === id) data.value.first = fresh;
    verificationError.value = "";
  } catch (e) {
    if (!disposed && e.name !== "AbortError")
      verificationError.value = e.message;
    if (e.status === 429) delay = e.retryAfterMs || 60000;
  } finally {
    pending = false;
    scheduleVerification(delay);
  }
}
function visible() {
  clearTimeout(timer);
  if (document.visibilityState === "visible") scheduleVerification(0);
}
watch(
  () => [order.value?.id, paymentState(order.value).checking],
  () => scheduleVerification(),
);
onMounted(() => document.addEventListener("visibilitychange", visible));
onScopeDispose(() => {
  disposed = true;
  clearTimeout(timer);
  verification.abort();
  document.removeEventListener("visibilitychange", visible);
});
const nextStep = computed(() => orderProgress(order.value).next);
function detail(o = order.value) {
  router.push(orderLocation(o.id, "details", "home"));
}
function sheet(type) {
  app.open(type, { order: order.value });
}
</script>
<template>
  <section class="home-screen">
    <header v-if="!error" class="user-header">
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
          @pay="router.push(orderLocation(order.id, 'checkout', 'home'))"
          @history="router.push(orderLocation(order.id, 'history', 'home'))"
        />
        <p v-if="verificationError" class="error" role="alert">
          {{ verificationError }}
          <button class="text-button" @click="verify">Проверить снова</button>
        </p>
        <button class="card event-card event-link" @click="detail()">
          <div class="split">
            <small>Последнее событие</small
            ><small>{{ eventDate(order.history?.at(-1)?.createdAt) }}</small>
          </div>
          <p>
            {{ order.history?.at(-1)?.clientMessage || order.statusName }}
          </p>
          <div v-if="nextStep" class="client-next">
            <small>Дальше</small>
            <div class="split">
              <strong>{{ nextStep.name }}</strong
              ><b>{{ nextStep.expected || "План уточняется" }}</b>
            </div>
          </div></button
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
        ><button
          v-if="data.counts.total > 1"
          class="text-button all-orders"
          @click="router.push('/orders')"
        >
          Все заказы · {{ data.counts.total ?? "—" }} ›
        </button></template
      >
      <section v-else-if="data" class="empty-home">
        <h1>Нет активных<br />заказов</h1>
        <p>
          Сервер не вернул активных заказов. Все доступные заказы можно
          посмотреть в списке.
        </p>
        <SupportContact />
        <button class="button" @click="router.push('/orders')">
          Все заказы
        </button>
      </section></ResourceState
    >
  </section>
</template>
