<script setup>
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { ref, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import { useResource } from "~/composables/useResource.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
import { adaptOrder, money, eventDate } from "~/services/adapters/order.js";
import { copyText } from "~/integrations/telegram/index.js";
import OrderHero from "~/components/orders/OrderHero.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
const route = useRoute(),
  router = useRouter(),
  app = useApp(),
  history = ref(route.query.history === "1"),
  items = ref(false);
const {
  data: order,
  error,
  loading,
  load,
} = useResource(async (signal) =>
  adaptOrder(await service.order(route.params.id, signal)),
);
watch(
  () => route.params.id,
  () => {
    history.value = route.query.history === "1";
    items.value = false;
    load();
  },
  { immediate: true },
);
function open(type) {
  app.open(type, {
    order: order.value,
    onUpdated: (value) => {
      order.value = adaptOrder(value);
    },
  });
}
async function copy() {
  try {
    await copyText(order.value.number);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(e.message);
  }
}
function manager() {
  app.selection = order.value;
  router.push("/manager");
}
</script>
<template>
  <button class="back text-button" @click="router.push('/orders')">
    ‹ Назад</button
  ><ResourceState :loading="loading" :error="error" @retry="load"
    ><template v-if="order"
      ><div class="order-meta">
        <button class="number-tag" @click="copy">
          {{ order.number || "Заказ" }}<Icon name="copy" /></button
        ><small>от {{ eventDate(order.createdAt) }}</small>
      </div>
      <OrderHero
        :order="order"
        detail
        @open="open('items')"
        @pay="open('payment')"
      />
      <div v-if="true" class="card event-card">
        <div class="split">
          <small>{{ "Последнее событие" }}</small
          ><small>{{ eventDate(order.history?.at(-1)?.createdAt) }}</small>
        </div>
        <p>{{ order.history?.at(-1)?.clientMessage || order.statusName }}</p>
        <hr />
        <button
          class="text-button accent split full"
          @click="history = !history"
        >
          {{ history ? "Скрыть этапы" : "Все этапы и документы"
          }}<span>{{ history ? "⌃" : "›" }}</span>
        </button>
      </div>
      <div v-if="history" class="card timeline">
        <p v-if="!order.history">История не передана сервером.</p>
        <div
          v-for="event in order.history"
          :key="event.id"
          class="timeline-row"
        >
          <i />
          <div>
            {{ event.statusName || "Событие"
            }}<small>{{ event.clientMessage }}</small>
          </div>
          <small>{{ eventDate(event.createdAt) }}</small>
        </div>
        <p v-if="order.history && !order.history.length" class="muted">
          Опубликованных событий пока нет.
        </p>
      </div>
      <div v-if="order.clientComment" class="card comment">
        <span class="avatar"><Icon name="chat" /></span>
        <div>
          <small>Комментарий к заказу</small>
          <p>{{ order.clientComment }}</p>
        </div>
      </div>
      <div class="card detail-rows">
        <button class="row" @click="items = !items">
          <ProductThumb :name="order.previewName" /><span class="row-content"
            ><strong>Состав</strong><small>{{ order.previewName }}</small></span
          ><b>{{ money(order.total, order.currency) }}</b
          ><Icon name="arrow" />
        </button>
        <div v-if="items" class="inline-items">
          <p v-if="!order.items">Состав не передан сервером.</p>
          <p v-else-if="!order.items.length">В заказе нет позиций.</p>
          <div v-for="i in order.items" :key="i.id" class="item">
            <div class="split">
              <strong>{{ i.name }}</strong
              ><b>{{ money(i.lineAmount, order.currency) }}</b>
            </div>
            <small
              >{{ Object.values(i.attributes || {}).join(", ") }} ·
              {{ i.quantity ?? "—" }} шт.</small
            ><button
              v-if="i.productUrl"
              class="text-button accent"
              @click="open('items')"
            >
              Товар в магазине ↗
            </button>
          </div>
          <div class="split">
            <small
              >Доставка до {{ order.delivery?.carrier || "получателя" }}</small
            ><small>{{ money(order.deliveryAmount, order.currency) }}</small>
          </div>
        </div>
        <button class="row" @click="open('payment')">
          <span class="thumb"><Icon name="shield" /></span
          ><span class="row-content"
            ><strong>Оплата</strong
            ><small>{{ order.paymentLabel }}</small></span
          ><Icon name="arrow" /></button
        ><button class="row" @click="open('delivery')">
          <span class="thumb"><Icon name="truck" /></span
          ><span class="row-content"
            ><strong>Доставка</strong
            ><small>{{
              order.delivery
                ? [order.delivery.pickupName, order.delivery.recipientName]
                    .filter(Boolean)
                    .join(" · ")
                : "Данные уточняются"
            }}</small></span
          ><Icon name="arrow" />
        </button>
      </div>
      <button class="button" @click="manager">
        <Icon name="chat" />Связаться с менеджером</button
      ><button class="text-button correction" @click="open('correction')">
        Нашли ошибку в данных? Сообщить менеджеру</button
      ><button class="button" @click="open('tracking')">
        Отслеживание
      </button></template
    ></ResourceState
  >
</template>
