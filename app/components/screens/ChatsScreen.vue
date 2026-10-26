<script setup>
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.js";
import { useResource } from "~/composables/useResource.js";
import { useApp } from "~/stores/app.js";
import { idPath } from "~/services/api/client.js";
import { dateParts } from "~/services/order-presentation.js";
import { adaptOrder } from "~/services/adapters/order.js";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { orderLocation } from "~/services/order-navigation.js";
import OrderChat from "~/components/orders/OrderChat.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import SupportContact from "~/components/ui/SupportContact.vue";
import Icon from "~/components/ui/Icon.vue";
const { service } = useService(),
  app = useApp(),
  route = useRoute(),
  router = useRouter();
const rows = ref([]),
  offset = ref(0),
  hasMore = ref(false),
  selected = ref(null),
  selectionError = ref("");
const { data, loading, error, load } = useResource(
  async (signal, append = false) => {
    const page = await service.orders(
      { scope: "all", limit: 20, offset: append ? offset.value : 0 },
      signal,
    );
    return { page, append };
  },
);
watch(data, (result) => {
  if (!result) return;
  const batch = result.page.items.map(adaptOrder);
  rows.value = result.append
    ? [...new Map([...rows.value, ...batch].map((o) => [o.id, o])).values()]
    : batch;
  offset.value += result.append ? batch.length : 0;
  if (!result.append) offset.value = batch.length;
  hasMore.value =
    result.page.hasMore === true ||
    (result.page.total !== null && offset.value < result.page.total);
});
watch(
  () => route.query.order,
  async (value) => {
    selectionError.value = "";
    selected.value = null;
    if (!value) {
      load();
      return;
    }
    try {
      const id = idPath(value);
      selected.value = { id };
    } catch {
      selectionError.value =
        "Не удалось открыть чат: неверная ссылка на заказ.";
    }
  },
  { immediate: true },
);
const detail = useResource(async (signal, id) =>
  adaptOrder(await service.order(id, signal)),
);
watch(
  () => selected.value?.id,
  (id) => {
    if (id) detail.load(id);
  },
  { immediate: true },
);
// A cached list row is not evidence of current access to this order.
const selectedOrder = computed(() =>
  !detail.error.value && detail.data.value?.id === selected.value?.id
    ? detail.data.value
    : null,
);
function open(order) {
  app.selection = order;
  router.push({ path: "/chats", query: { order: order.id } });
}
</script>
<template>
  <template v-if="selected">
    <button class="back text-button" @click="router.push('/chats')">
      ‹ Назад
    </button>
    <h1 class="sr-only">Чат заказа</h1>
    <button
      v-if="selectedOrder"
      class="card row full chat-context"
      @click="router.push(orderLocation(selected.id, 'details'))"
    >
      <ProductThumb
        :name="selectedOrder.previewName"
        :image-url="selectedOrder.items?.[0]?.imageUrl"
      /><span class="row-content"
        ><strong>{{
          selectedOrder.previewName || selectedOrder.number || "Открыть заказ"
        }}</strong
        ><small>{{ selectedOrder.number }}</small></span
      ><span class="chat-context-facts"
        ><b>{{ selectedOrder.statusName }}</b
        ><small>{{
          dateParts(selectedOrder.expectedFrom, selectedOrder.expectedTo).days
            ? dateParts(selectedOrder.expectedFrom, selectedOrder.expectedTo)
                .days +
              " " +
              dateParts(selectedOrder.expectedFrom, selectedOrder.expectedTo)
                .unit
            : "Срок уточняется"
        }}</small></span
      >
    </button>
    <ResourceState
      :loading="detail.loading.value"
      :error="detail.error.value"
      @retry="detail.load(selected.id)"
    />
    <OrderChat
      v-if="selectedOrder"
      :key="selected.id"
      :order-id="selected.id"
      conversation
    />
  </template>
  <template v-else>
    <h1 class="page-title">Чаты</h1>
    <p class="muted">Вопросы по заказам и связь с менеджером.</p>
    <section class="card general-chat-gap">
      <strong>Вопрос без заказа</strong>
      <p class="muted">
        Общая переписка пока недоступна. Для вопроса по покупке выберите заказ
        ниже.
      </p>
      <SupportContact />
    </section>
    <div class="section-label">Выберите заказ для переписки</div>
    <p v-if="selectionError" class="error" role="alert">{{ selectionError }}</p>
    <ResourceState
      :loading="loading && !rows.length"
      :error="error"
      @retry="load(false)"
    >
      <div v-if="rows.length" class="card">
        <button
          v-for="order in rows"
          :key="order.id"
          class="row full"
          @click="open(order)"
        >
          <span class="thumb"><Icon name="chat" /></span
          ><span class="row-content"
            ><strong>{{ order.previewName || order.number || "Заказ" }}</strong
            ><small>{{ order.number }} · {{ order.statusName }}</small></span
          ><Icon name="arrow" />
        </button>
      </div>
      <p v-else class="muted">Нет доступных заказов для переписки.</p>
    </ResourceState>
    <button
      v-if="hasMore"
      class="button"
      :disabled="loading"
      @click="load(true)"
    >
      Показать ещё
    </button>
  </template>
</template>
