<script setup lang="ts">
import ChatListItem from "~/components/orders/ChatListItem.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { PropType } from "vue";
import type { GeneralConversation } from "~/types/chat";
import type { Order } from "~/types/domain";
import { errorInfo } from "~/utils/errors";
import { useOrderImages } from "~/composables/useOrderImages.ts";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.ts";
import { useResource } from "~/composables/useResource.ts";
import { useApp } from "~/stores/app.ts";
import { idPath } from "~/services/api/client.ts";
import { supplyDateParts } from "~/services/order-presentation.ts";
import { adaptOrder } from "~/services/adapters/order.ts";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { orderLocation } from "~/services/order-navigation.ts";
import OrderChat from "~/components/orders/OrderChat.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import SupportContact from "~/components/ui/SupportContact.vue";
import Icon from "~/components/ui/Icon.vue";
import ChatConversation from "~/components/orders/ChatConversation.vue";
const props = defineProps({ generalConversation: Object as PropType<GeneralConversation> });
const generalText = computed({
    get: () => app.chatDrafts.general || "",
    set: (value) => (app.chatDrafts.general = value),
  }),
  generalRows = ref(props.generalConversation?.messages || []),
  generalSending = ref(false),
  generalError = ref("");
async function sendGeneral() {
  if (
    !props.generalConversation?.send ||
    generalSending.value ||
    !generalText.value.trim()
  )
    return;
  generalSending.value = true;
  try {
    const m = await props.generalConversation.send(generalText.value.trim());
    generalRows.value.push(m);
    generalText.value = "";
  } catch (e) {
    generalError.value = errorInfo(e).message;
  } finally {
    generalSending.value = false;
  }
}
const { service } = useService(),
  app = useApp(),
  route = useRoute(),
  router = useRouter();
const rows = ref<ReturnType<typeof adaptOrder>[]>([]),
  offset = ref(0),
  hasMore = ref(false),
  selected = ref<{id:string} | null>(null),
  selectionError = ref("");
const images = useOrderImages(service, rows);
const { data, loading, error, load: loadResource, cancel } = useResource(
  async (signal, append = false) => {
    const page = await service.orders(
      { scope: "all", limit: 20, offset: append ? offset.value : 0 },
      signal,
    );
    const items = page.items.map(adaptOrder);
    return { page: { ...page, items }, append };
  },
);
function load(append = false) {
  if (!append) images.clear();
  return loadResource(append);
}
watch(data, (result) => {
  if (!result) return;
  const batch = result.page.items;
  rows.value = result.append
    ? [...new Map([...rows.value, ...batch].map((o) => [o.id, o])).values()]
    : batch;
  offset.value += result.append ? batch.length : 0;
  if (!result.append) offset.value = batch.length;
  hasMore.value =
    result.page.hasMore === true ||
    (result.page.total !== null && offset.value < (result.page.total ?? 0));
  images.load(batch);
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
  },
  { immediate: true },
);
// A cached list row is not evidence of current access to this order.
const selectedOrder = computed(() =>
  !detail.error.value && detail.data.value?.id === selected.value?.id
    ? detail.data.value
    : null,
);
function open(order: Order) {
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
        ><b>{{ selectedOrder.statusName }}</b
        ><small>{{
          supplyDateParts(selectedOrder).days
            ? supplyDateParts(selectedOrder)
                .days +
              " " +
              supplyDateParts(selectedOrder)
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
        ><small>До покупки, по каталогу, по наличию</small></span
      >
    </div>
    <ChatConversation
      v-if="generalConversation?.send"
      general
      :messages="generalRows"
      v-model="generalText"
      :can-send="!!generalConversation?.send"
      :sending="generalSending"
      :error="generalError"
      :presentation="generalConversation?.presentation || {}"
      @send="sendGeneral"
    />
    <SupportContact v-else />
  </template>
  <section v-else class="chat-list">
    <h1 class="page-title">Чаты</h1>
    <p class="chat-list-intro">
      {{
        generalConversation?.intro ||
        "Менеджер отвечает здесь. Переписка по вашим заказам."
      }}
    </p>
    <div class="section-label">ВОПРОС БЕЗ ЗАКАЗА</div>
    <button
      class="card chat-list-row general-question"
      @click="router.push({ path: '/chats', query: { general: '1' } })"
    >
      <span class="thumb"><Icon name="chat" /></span
      ><span class="row-content"
        ><strong>Задать вопрос</strong
        ><small>До покупки, по каталогу, по наличию</small></span
      ><Icon name="arrow" />
    </button>
    <UiInlineError v-if="selectionError" class="error" role="alert">{{ selectionError }}</UiInlineError>
    <ResourceState
      :loading="loading && !rows.length"
      :error="error"
      @retry="load(false)"
    >
      <template
        v-for="group in [
          { title: 'ЗАКАЗЫ', rows: rows.filter((o) => !o.isCompleted) },
          {
            title: 'ПОЛУЧЕННЫЕ',
            rows: rows.filter((o) => o.isCompleted && o.delivery?.deliveredAt),
          },
          {
            title: 'ЗАВЕРШЁННЫЕ',
            rows: rows.filter((o) => o.isCompleted && !o.delivery?.deliveredAt),
          },
        ]"
        :key="group.title"
      >
        <template v-if="group.rows.length"
          ><div class="section-label">
            {{ group.title }}<span>{{ group.rows.length }}</span>
          </div>
          <div class="card">
            <ChatListItem v-for="order in group.rows" :key="order.id" :order="order" @open="open(order)" />
          </div></template
        >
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
<style src="../orders/chat-reference.css"></style>
