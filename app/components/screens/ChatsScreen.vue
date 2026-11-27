<script setup lang="ts">
import { productDraftKey } from "~/services/product-question";
import { isReceivedOrder } from "~/services/receipt";
import { useOrderRefresh } from "~/composables/useOrderRefresh.ts";
import ChatListItem from "~/components/orders/ChatListItem.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { Order } from "~/types/domain";
import { useOrderImages } from "~/composables/useOrderImages.ts";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.ts";
import { useResource } from "~/composables/useResource.ts";
import { useApp } from "~/stores/app.ts";
import { idPath } from "~/services/api/client.ts";
import { orderStatusLabel } from "~/services/order-status.ts";
import { supplyDateParts } from "~/services/order-presentation.ts";
import { adaptOrder } from "~/services/adapters/order.ts";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { orderLocation } from "~/services/order-navigation.ts";
import OrderChat from "~/components/orders/OrderChat.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
import SupportContact from "~/components/ui/SupportContact.vue";
import { useRuntimeConfig } from "#imports";
const supportConfigured = !!useRuntimeConfig().public.supportUrl;
import GeneralChat from "~/components/orders/GeneralChat.vue";
const { service, generalChat } = useService(),
  app = useApp(),
  route = useRoute(),
  router = useRouter();
const savedList = app.tabViews.chats;
const rows = ref<ReturnType<typeof adaptOrder>[]>(savedList.value?.rows ?? []),
  offset = ref(savedList.value?.offset ?? 0),
  hasMore = ref(savedList.value?.hasMore ?? false),
  selected = ref<{ id: string } | null>(null),
  selectionError = ref("");
const images = useOrderImages(service, rows);
const {
  data,
  loading,
  error,
  load: loadResource,
  status,
  cancel,
} = useResource(async (signal, append = false) => {
  const target = append ? 0 : offset.value;
  let cursor = append ? offset.value : 0;
  const items: ReturnType<typeof adaptOrder>[] = [];
  let more;
  do {
    const page = await service.orders(
      { scope: "all", limit: 20, offset: cursor },
      signal,
    );
    signal.throwIfAborted();
    items.push(...page.items.map(adaptOrder));
    cursor += page.items.length;
    more =
      page.items.length > 0 &&
      (page.hasMore ??
        (page.total != null ? cursor < page.total : page.items.length === 20));
  } while (more && cursor < target);
  return { items, cursor, more, append };
});
let retryAppend = false;
function load(append = false) {
  retryAppend = append;
  if (!append) images.clear();
  return loadResource(append);
}
watch(data, (result) => {
  if (!result) return;
  const batch = result.items;
  rows.value = result.append
    ? [...new Map([...rows.value, ...batch].map((o) => [o.id, o])).values()]
    : batch;
  offset.value = result.cursor;
  hasMore.value = result.more;
  savedList.value = {
    rows: rows.value,
    offset: offset.value,
    hasMore: hasMore.value,
  };
  images.load(batch);
});
watch(status, (code) => {
  if (code === 401 || code === 403 || code === 404) {
    savedList.value = null;
    rows.value = [];
    hasMore.value = false;
    offset.value = 0;
  }
});
watch(
  () => [route.query.order, route.query.general] as const,
  async ([value, general]) => {
    selectionError.value = "";
    selected.value = null;
    if (general && !value) {
      cancel();
      images.clear();
      return;
    }
    if (!value) {
      load();
      return;
    }
    try {
      cancel();
      images.clear();
      const id = idPath(String(value));
      selected.value = { id };
    } catch {
      selectionError.value =
        "Не удалось открыть чат: неверная ссылка на заказ.";
    }
  },
  { immediate: true },
);
const detail = useResource(async (signal, id: string) =>
  adaptOrder(await service.order(id, signal)),
);
watch(
  () => selected.value?.id,
  (id) => {
    if (id) detail.load(id);
    else detail.cancel();
  },
  { immediate: true },
);
useOrderRefresh(
  () =>
    selected.value ? detail.refresh(selected.value.id) : Promise.resolve(),
  () => app.authorized && !app.sheet && !!selected.value,
);
// A cached list row is not evidence of current access to this order.
const selectedOrder = computed(() =>
  !detail.error.value && detail.data.value?.id === selected.value?.id
    ? detail.data.value
    : null,
);
const sourceProduct = computed(() =>
  typeof route.query.product === "string" ? route.query.product : "",
);
const draftKey = computed(() =>
  selected.value && sourceProduct.value
    ? productDraftKey(
        selected.value.id,
        sourceProduct.value,
        typeof route.query.variant === "string" ? route.query.variant : "",
      )
    : undefined,
);
function open(order: Order) {
  app.selection = order;
  router.push({ path: "/chats", query: { order: order.id } });
}
</script>
<template>
  <template v-if="selected">
    <button
      class="back text-button"
      @click="
        sourceProduct
          ? router.push({ path: '/catalog', query: { product: sourceProduct } })
          : router.push('/chats')
      "
    >
      {{ sourceProduct ? "‹ К товару" : "‹ Назад" }}
    </button>
    <h1 class="sr-only">Чат заказа</h1>
    <button
      v-if="selectedOrder"
      class="card row full chat-context chat-reference-context"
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
        ><b :title="selectedOrder.statusName" aria-hidden="true">{{
          orderStatusLabel(selectedOrder.statusCode)
        }}</b>
        <span class="sr-only">{{
          selectedOrder.statusName || orderStatusLabel(selectedOrder.statusCode)
        }}</span
        ><small>{{
          supplyDateParts(selectedOrder).days
            ? supplyDateParts(selectedOrder).days +
              " " +
              supplyDateParts(selectedOrder).unit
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
      :key="draftKey || selected.id"
      :draft-key="draftKey"
      :order-id="selected.id"
      :events="selectedOrder.statusHistory || []"
      conversation
      :presentation="selectedOrder.chatPresentation || {}"
    />
  </template>
  <template v-else-if="route.query.general">
    <button class="back text-button" @click="router.push('/chats')">
      ‹ Назад
    </button>
    <div class="card row chat-context chat-reference-context">
      <span class="thumb"><Icon name="chat" /></span
      ><span class="row-content"
        ><strong>Вопрос без заказа</strong
        ><small>{{
          generalChat
            ? "До покупки, по каталогу, по наличию"
            : "Можно сохранить черновик. Отправка пока недоступна."
        }}</small></span
      >
    </div>
    <h1 class="sr-only">Вопрос менеджеру без заказа</h1>
    <GeneralChat
      :key="generalChat ? 'connected' : 'draft'"
      :adapter="generalChat"
    />
  </template>
  <section v-else class="chat-list">
    <h1 class="page-title">Чаты</h1>
    <p class="chat-list-intro">
      Вопросы по товарам и переписка по вашим заказам.
    </p>
    <div class="section-label">ВОПРОС БЕЗ ЗАКАЗА</div>
    <button
      class="card chat-list-row general-question"
      @click="router.push({ path: '/chats', query: { general: '1' } })"
    >
      <span class="thumb"><Icon name="chat" /></span
      ><span class="row-content"
        ><strong>Задать вопрос</strong
        ><small>{{
          generalChat
            ? "До покупки, по каталогу, по наличию"
            : "Можно сохранить черновик. Отправка пока недоступна."
        }}</small></span
      ><Icon name="arrow" />
    </button>
    <SupportContact v-if="!generalChat && supportConfigured" />
    <UiInlineError v-if="selectionError" class="error" role="alert">{{
      selectionError
    }}</UiInlineError>
    <UiInlineError v-if="error && savedList.value" class="error" role="alert">
      {{ error }} <button @click="load(retryAppend)">Повторить</button>
    </UiInlineError>
    <ResourceState
      :loading="loading && !rows.length && !savedList.value"
      :error="savedList.value ? '' : error"
      @retry="load(false)"
    >
      <template
        v-for="group in [
          { title: 'ЗАКАЗЫ', rows: rows.filter((o) => !o.isCompleted) },
          {
            title: 'ПОЛУЧЕННЫЕ',
            rows: rows.filter((o) => o.isCompleted && isReceivedOrder(o)),
          },
          {
            title: 'ЗАВЕРШЁННЫЕ',
            rows: rows.filter((o) => o.isCompleted && !isReceivedOrder(o)),
          },
        ]"
        :key="group.title"
      >
        <template v-if="group.rows.length"
          ><div class="section-label">
            {{ group.title }}<span>{{ group.rows.length }}</span>
          </div>
          <div class="card">
            <ChatListItem
              v-for="order in group.rows"
              :key="order.id"
              :order="order"
              @open="open(order)"
            /></div
        ></template>
      </template>
      <p v-if="!rows.length" class="muted">
        Нет доступных заказов для переписки.
      </p>
    </ResourceState>
    <button
      v-if="hasMore"
      class="button"
      :disabled="loading"
      @click="load(true)"
    >
      Показать ещё
    </button>
  </section>
</template>
<style lang="scss" src="../orders/chat-reference.scss"></style>
