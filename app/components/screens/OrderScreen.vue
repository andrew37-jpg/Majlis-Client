<script setup lang="ts">
import { errorInfo } from "~/utils/errors";
import OrderDetailTimeline from "~/components/orders/OrderDetailTimeline.vue";
import OrderDetailHero from "~/components/orders/OrderDetailHero.vue";
import { detailPresentation } from "~/services/order-detail-presentation.ts";
import {
  orderLocation,
  orderBackLocation,
} from "~/services/order-navigation.ts";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { ref, computed, watch, onScopeDispose } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.ts";
import { useResource } from "~/composables/useResource.ts";
import { useService } from "~/composables/useService.ts";
const { service } = useService();
import { adaptOrder, money, eventDate } from "~/services/adapters/order.ts";
import { copyText, openExternal } from "~/integrations/telegram/index.ts";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
const route = useRoute(),
  router = useRouter(),
  app = useApp(),
  history = ref(route.query.history === "1"),
  items = ref(app.views["order:" + route.params.id]?.items || false);
const {
  data: order,
  error,
  loading,
  load,
} = useResource(async (signal) =>
  adaptOrder(await service.order(String(route.params.id), signal)),
);
watch(
  () => route.params.id,
  () => {
    history.value =
      route.query.history === "1" ||
      app.views["order:" + route.params.id]?.history ||
      false;
    items.value = app.views["order:" + route.params.id]?.items || false;
    load();
  },
  { immediate: true },
);
watch(
  () => route.query.history,
  (value) => {
    history.value = value === "1";
  },
);
const contextKey = "order:" + route.params.id,
  session = app.sessionVersion;
onScopeDispose(() => {
  if (app.authorized && app.sessionVersion === session)
    app.views[contextKey] = { history: history.value, items: items.value };
});
const presentation = computed(() => detailPresentation(order.value));
const next = computed(() => presentation.value.next);
function external(url: string) {
  try {
    openExternal(url);
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
function bottomAction() {
  if (presentation.value.action === "checkout") open("payment");
  else if (order.value!.delivery?.trackingUrl)
    external(order.value!.delivery.trackingUrl);
  else open("tracking");
}
async function copyTracking() {
  try {
    await copyText(order.value!.delivery?.trackingNumber);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
function open(type: string) {
  app.open(type, {
    order: order.value,
    onUpdated: (value) => {
      order.value = adaptOrder(value);
    },
  });
}
async function copy() {
  try {
    await copyText(order.value!.number);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
function manager() {
  app.selection = order.value;
  router.push({ path: "/chats", query: { order: order.value!.id } });
}
</script>
<template>
  <section
    class="order-detail"
    :class="[
      { 'has-detail-action': !!presentation.action },
      'detail-view-' + presentation.kind,
    ]"
  >
    <button
      class="detail-back"
      @click="router.push(orderBackLocation(route.query))"
    >
      <Icon name="arrow" />Назад
    </button>
    <ResourceState :loading="loading" :error="error" @retry="load"
      ><template v-if="order">
        <div class="detail-meta">
          <button
            class="detail-number"
            :aria-label="'Скопировать номер заказа ' + (order.number || '')"
            @click="copy"
          >
            {{ order.number || "Заказ" }}<Icon name="copy" /></button
          ><small>от {{ eventDate(order.createdAt) }}</small>
        </div>
        <OrderDetailHero :order="order" />
        <section v-if="presentation.showProgress || presentation.lastEvent" class="card detail-event">
          <div class="split">
            <small>{{
              presentation.progress.current >= 0
                ? `Сейчас · ${presentation.progress.current + 1} из ${presentation.progress.total}`
                : "Последнее событие"
            }}</small
            ><small>{{ eventDate(presentation.lastEvent?.startedAt) }}</small>
          </div>
          <p>{{ presentation.lastEvent?.name || order.statusName }}</p>
          <div v-if="next" class="detail-next">
            <small>Дальше</small>
            <div class="split">
              <span>{{ next.name }}</span
              ><strong>{{
                /^\d+(?:[–-]\d+)?\s*дн$/u.test(next.description)
                  ? next.description
                  : next.description || "План уточняется"
              }}</strong>
            </div>
          </div>
          <div
            v-if="
              presentation.kind === 'ready' && order.delivery?.trackingNumber
            "
            class="detail-tracking"
          >
            <div class="split">
              <small>Трек {{ order.delivery.carrier }}</small
              ><small>{{ order.delivery.pickupName }}</small>
            </div>
            <div class="split detail-track-number">
              <strong>{{ order.delivery.trackingNumber }}</strong
              ><button
                aria-label="Скопировать трек-номер"
                @click="copyTracking"
              >
                <Icon name="copy" />
              </button>
            </div>
          </div>
          <button
            class="detail-history-toggle"
            :aria-expanded="history"
            aria-controls="detail-timeline"
            @click="history = !history"
          >
            {{ history ? "Скрыть этапы" : "Все этапы и документы"
            }}<Icon name="arrow" :class="{ rotated: history }" />
          </button>
        </section>
        <OrderDetailTimeline
          v-if="history && order.statusHistory?.length"
          id="detail-timeline"
          :order="order"
        />
        <div v-if="order.clientComment" class="card detail-comment">
          <span class="avatar" aria-hidden="true"><Icon name="chat" /></span>
          <div>
            <small>Комментарий к заказу</small>
            <p>{{ order.clientComment }}</p>
          </div>
        </div>
        <div class="card detail-sections">
          <button
            class="detail-row"
            :aria-expanded="items"
            aria-controls="detail-items"
            @click="items = !items"
          >
            <span class="detail-product-thumb"
              ><ProductThumb
                :name="order.previewName"
                :image-url="order.items?.[0]?.imageUrl"
              /><b v-if="Number(presentation.count) > 1" class="detail-count">{{
                presentation.count
              }}</b></span
            ><span class="detail-row-copy"
              ><strong>Состав</strong
              ><small>{{ order.previewName }}</small></span
            ><b v-if="Number(presentation.count) > 1" class="detail-row-amount">{{
              money(order.total, order.currency)
            }}</b
            ><Icon name="arrow" :class="{ rotated: items }" />
          </button>
          <div v-if="items" id="detail-items" class="detail-items">
            <p v-if="!order.items">Состав не передан сервером.</p>
            <p v-else-if="!order.items.length">В заказе нет позиций.</p>
            <div v-for="item in order.items" :key="item.id" class="detail-item">
              <ProductThumb
                v-if="item.imageUrl"
                :name="item.name"
                :image-url="item.imageUrl"
              />
              <div class="detail-item-copy">
                <div class="split">
                  <span>{{ item.name }}</span
                  ><b>{{ money(item.lineAmount, order.currency) }}</b>
                </div>
                <small
                  >{{ Object.values(item.attributes || {}).join(", ")
                  }}<template v-if="Object.keys(item.attributes || {}).length">
                    · </template
                  >{{ item.quantity ?? "—" }} шт.<template
                    v-if="item.unitPrice != null"
                  >
                    × {{ money(item.unitPrice, order.currency) }}</template
                  ></small
                ><button
                  v-if="item.productUrl"
                  class="detail-product-link"
                  @click="external(item.productUrl)"
                >
                  Товар в магазине<Icon name="external" />
                </button>
              </div>
            </div>
            <div class="split detail-delivery-amount">
              <small
                >Доставка до
                {{ order.delivery?.carrier || "получателя" }}</small
              ><span>{{ money(order.deliveryAmount, order.currency) }}</span>
            </div>
          </div>
          <button class="detail-row" @click="open('payment')">
            <span class="thumb"><Icon name="shield" /></span
            ><span class="detail-row-copy"
              ><strong>Оплата</strong
              ><small>{{ presentation.paymentLabel }}</small></span
            ><Icon name="arrow" />
          </button>
          <button class="detail-row" @click="open('delivery')">
            <span class="thumb"><Icon name="truck" /></span
            ><span class="detail-row-copy"
              ><strong>Доставка</strong
              ><small>{{
                order.delivery
                  ? [
                      order.delivery.pickupName || order.delivery.pickupCode,
                      order.delivery.recipientName,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Данные уточняются"
                  : "Данные уточняются"
              }}</small></span
            ><Icon name="arrow" />
          </button>
        </div>
        <button class="button detail-manager" @click="manager">
          <Icon name="chat" />Связаться с менеджером
        </button>
        <button class="detail-correction" @click="open('correction')">
          Нашли ошибку в данных? Сообщить менеджеру
        </button>
        <button
          v-if="presentation.action"
          class="button primary detail-bottom-action"
          @click="bottomAction"
        >
          {{
            presentation.action === "checkout"
              ? presentation.kind === "checking"
                ? "Проверить оплату"
                : "Перейти к оплате · " + money(order.total, order.currency)
              : "Отследить доставку"
          }}
        </button>
      </template></ResourceState
    >
  </section>
</template>
<style scoped>
.order-detail {
  padding: 0;
}
.has-detail-action {
  padding-bottom: 110px;
}
.detail-back {
  transform: translateY(-8px);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  margin: 0 0 8px;
  font: 400 16px/1.3 var(--font);
  color: #b7bdd9;
}
.detail-back svg {
  transform: rotate(180deg);
  width: 12px;
  height: 16px;
}
.detail-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
}
.detail-meta small {
  font-size: 12px;
}
.detail-number {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #10183f;
  border-radius: 24px;
  padding: 7px 12px;
  font: 500 14px/1.2 var(--heading);
  letter-spacing: -0.04em;
  max-width: 75%;
  overflow-wrap: anywhere;
}
.detail-number svg {
  width: 14px;
  height: 14px;
}
.detail-event {
  margin: 24px -6px 0;
  padding: 16px;
  width: calc(100% + 12px);
}
.detail-event p {
  font-size: 16px;
  line-height: 1.4;
  margin: 6px 0 8px;
}
.detail-next,
.detail-tracking {
  border-top: 1px solid var(--line);
  padding-top: 10px;
  margin-top: 8px;
}
.detail-next .split {
  gap: 12px;
  align-items: baseline;
  margin-top: 5px;
}
.detail-next span {
  font-size: 16px;
  line-height: 1.4;
}
.detail-next strong {
  font: 500 16px/1.2 var(--heading);
  letter-spacing: -0.04em;
  text-align: right;
}
.detail-history-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  border-top: 1px solid var(--line);
  margin-top: 10px;
  padding: 10px 0 0;
  text-align: left;
  font-size: 14px;
  line-height: 1.4;
  color: #b5bfff;
}
.detail-history-toggle svg {
  width: 15px;
  height: 15px;
}
.detail-row svg.rotated,
.detail-history-toggle svg.rotated {
  transform: rotate(90deg);
}
.detail-comment {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  margin: 8px -6px 0;
  width: calc(100% + 12px);
}
.detail-comment .avatar {
  width: 32px;
  height: 32px;
  background: #e8e9f3;
  color: #0c1020;
}
.detail-comment .avatar svg {
  width: 18px;
  height: 18px;
}
.detail-comment p {
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.4;
}
.detail-sections {
  padding: 0 16px;
  margin: 8px -6px 0;
  width: calc(100% + 12px);
}
.detail-row {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  width: 100%;
  padding: 12px 0;
  min-width: 0;
}
.detail-row + .detail-row {
  border-top: 1px solid var(--line);
}
.detail-row > .thumb,
.detail-product-thumb {
  position: relative;
  display: flex;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
}
.detail-row > .thumb svg {
  width: 22px;
  height: 22px;
}
.detail-product-thumb :deep(.thumb) {
  width: 42px;
  height: 42px;
}
.detail-count {
  position: absolute;
  right: -5px;
  bottom: -5px;
  min-width: 15px;
  height: 15px;
  border-radius: 10px;
  text-align: center;
  padding: 0 3px;
  background: #fff;
  color: #0c1020;
  font: 600 10px/15px var(--font);
}
.detail-row-copy {
  flex: 1;
  min-width: 0;
}
.detail-row-copy strong {
  display: block;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 400;
}
.detail-row-copy small {
  display: block;
  font-size: 13px;
  line-height: 1.4;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.detail-row-amount {
  font: 500 15px/1.2 var(--heading);
  letter-spacing: -0.045em;
  white-space: nowrap;
}
.detail-row > svg {
  width: 16px;
  height: 16px;
  color: #636573;
  flex-shrink: 0;
}
.detail-items {
  padding: 0 0 14px 52px;
  border-bottom: 1px solid var(--line);
}
.detail-item {
  display: flex;
  gap: 12px;
  margin: 0 0 16px;
  align-items: flex-start;
}
.detail-item :deep(.thumb) {
  width: 42px;
  height: 42px;
}
.detail-item-copy {
  min-width: 0;
  flex: 1;
}
.detail-item-copy .split {
  align-items: baseline;
  gap: 12px;
  font-size: 14px;
  line-height: 1.4;
}
.detail-item-copy b {
  font-size: 14px;
  font-weight: 400;
  white-space: nowrap;
}
.detail-item-copy small {
  display: block;
  line-height: 1.5;
  margin-top: 3px;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.detail-product-link {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.4;
  color: #b5bfff;
  text-align: left;
}
.detail-product-link svg {
  width: 12px;
  height: 12px;
}
.detail-delivery-amount {
  align-items: baseline;
  gap: 12px;
  font-size: 14px;
}
.detail-delivery-amount span {
  white-space: nowrap;
}
.detail-manager {
  margin: 8px -6px 0;
  width: calc(100% + 12px);
  min-height: 50px;
  font-size: 16px;
  gap: 10px;
}
.detail-manager svg {
  width: 20px;
  height: 20px;
}
.detail-correction {
  display: block;
  width: 100%;
  padding: 0;
  margin: 10px 0 0;
  text-align: center;
  font: 400 14px/1.5 var(--font);
  color: #90919c;
}
.detail-bottom-action {
  position: fixed;
  z-index: var(--layer-nav);
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(34px + max(var(--safe-bottom), env(safe-area-inset-bottom)));
  width: calc(100% - 24px);
  max-width: 406px;
  min-height: 54px;
  padding: 12px;
  font-size: 16px;
  line-height: 1.3;
}
.detail-track-number {
  margin-top: 10px;
  gap: 12px;
}
.detail-track-number strong {
  font: 500 20px/1.3 var(--heading);
  letter-spacing: -0.04em;
  overflow-wrap: anywhere;
}
.detail-track-number button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #ffffff18;
  flex-shrink: 0;
}
@media (max-width: 359px) {
  .detail-sections {
    padding-inline: 12px;
  }
  .detail-row {
    gap: 8px;
  }
  .detail-row-copy strong {
    font-size: 15px;
  }
  .detail-row-copy small {
    font-size: 12px;
  }
  .detail-row-amount {
    font-size: 13px;
  }
  .detail-items {
    padding-left: 0;
  }
  .detail-bottom-action {
    font-size: 14px;
  }
}
</style>

<style scoped>
.detail-view-transit .detail-event {
  margin-top: 28px;
}
</style>
<style scoped>
/* The supplied reference fades to the same blue-black as the page surface.
   Blend the asset's opaque bottom into that surface without changing other routes. */
:global(html[data-majlis-ui="client"] .app-frame:has(.order-detail)) {
  background-image:
    linear-gradient(180deg, transparent 480px, #040509 640px),
    url("/design/background.png");
  background-size:
    100% 100%,
    100% auto;
  background-repeat: no-repeat;
}
</style>
