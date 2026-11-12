<script setup lang="ts">
import { useAnimatedAmount } from "~/composables/useAnimatedAmount";
import { supplyDateLabel } from "~/services/order-dates.ts";
import UiActionRow from "~/components/ui/UiActionRow.vue";
import UiButton from "~/components/ui/UiButton.vue";
import CheckoutItemRow from "~/components/checkout/CheckoutItemRow.vue";
import type { DeliverySelection } from "~/types/domain";
import type { Order, OrderItem } from "~/types/domain";
import type { CdekPickupPoint } from "~/types/api";
import { errorInfo } from "~/utils/errors";
import { useHaptics } from "~/stores/haptics.ts";
const haptics = useHaptics();
import { ref, computed, onMounted, onScopeDispose, nextTick, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.ts";
import { useApp } from "~/stores/app.ts";
import {
  adaptOrder,
  money,
  splitMoneyLabel,
} from "~/services/adapters/order.ts";
import { checkoutDecision } from "~/services/checkout.ts";
import { supplyDateParts } from "~/services/order-presentation.ts";
import { paymentState } from "~/services/payments.ts";
import { runPaymentCommand } from "~/services/payment-command.ts";
import { orderEntryView, orderLocation } from "~/services/order-navigation.ts";
import {
  canChangeDelivery,
  requiresDeliveryChoice,
} from "~/services/delivery.ts";
import {
  copyText,
  openExternal,
  telegram,
  safeUrl,
} from "~/integrations/telegram/index.ts";
import ProductImage from "~/components/orders/ProductImage.vue";
import DeliverySelector from "~/components/orders/DeliverySelector.vue";
import { deliveryTitle } from "~/services/delivery-selection.ts";
import AvitoCheckout from "./AvitoCheckout.vue";
import OrderOutcome from "~/components/orders/OrderOutcome.vue";
import PickupPoint from "~/components/orders/PickupPoint.vue";
import QuestionForm from "~/components/orders/QuestionForm.vue";
import { bindMainButton } from "~/services/telegram-main-button.ts";
import BottomSheet from "~/components/ui/BottomSheet.vue";
import Icon from "~/components/ui/Icon.vue";
import { createCheckoutDelivery } from "~/services/checkout-delivery";
const { service } = useService(),
  app = useApp(),
  route = useRoute(),
  router = useRouter();
const nativeMain = ref(false),
  sheet = ref<string | null>(null),
  shake = ref(false);
let mainBinding: ReturnType<typeof bindMainButton>,
  successHaptic = false;
const order = ref<ReturnType<typeof adaptOrder> | null>(null),
  error = ref(""),
  busy = ref(false),
  view = ref("checkout"),
  item = ref<OrderItem | null>(null),
  staged = ref(""),
  checked = ref(false),
  outcome = ref(""),
  elapsed = ref(false);
const state = computed(() => paymentState(order.value));
const animatedTotal = useAnimatedAmount(() => order.value?.total);
const total = computed(() =>
  money(animatedTotal.value ?? order.value?.total, order.value?.currency),
);
const totalParts = computed(() => splitMoneyLabel(total.value));
const priceExpiry = computed(() => {
  const raw = order.value?.price_valid_until;
  return raw && Number.isFinite(Date.parse(raw)) ? new Date(raw) : null;
});
const paid = computed(() => state.value.paid);
const paidDate = computed(() => supplyDateParts(order.value));
const pickup = ref<CdekPickupPoint | null>(null);
const deliveryLabel = computed(() =>
  deliveryTitle(order.value, pickup.value?.address),
);
let disposed = false,
  scroll = 0;
let entryResolved = false;
const controller = new AbortController();
async function refresh() {
  return applyOrder(
    await service.order(String(route.params.id), controller.signal),
  );
}
async function applyOrder(dto: Order) {
  if (disposed) return;
  order.value = adaptOrder(dto);
  if (!entryResolved) {
    entryResolved = true;
    if (orderEntryView(order.value, route.query) === "details") {
      await router.replace(
        orderLocation(
          order.value!.id,
          "details",
          typeof route.query.from === "string" ? route.query.from : undefined,
        ),
      );
      return dto;
    }
    if (state.value.failed) {
      outcome.value = order.value?.payment?.status || "";
      view.value = "failed";
    } else if (
      state.value.creating ||
      state.value.checking ||
      route.query.verify === "1"
    ) {
      // Initial read is the only automatic verification. Further reads are explicit.
      view.value = "checking";
      elapsed.value = true;
    }
  }
  const code = dto.delivery?.pickupCode;
  pickup.value = null;
  if (code)
    service
      .pickupPoint(code, controller.signal)
      .then((point) => {
        if (!disposed && order.value?.delivery?.pickupCode === code)
          pickup.value = point;
      })
      .catch(() => {});
  if (paid.value) {
    // A successful read resolves an earlier ambiguous command/network error.
    error.value = "";
    view.value = "success";
    if (!successHaptic) {
      successHaptic = true;
      haptics.play("success");
    }
  }
  return dto;
}
async function checkPayment() {
  if (disposed || busy.value) return;
  view.value = "checking";
  outcome.value = "";
  elapsed.value = false;
  busy.value = true;
  try {
    await refresh();
    error.value = "";
    if (state.value.failed) {
      outcome.value = order.value?.payment?.status || "";
      view.value = "failed";
    }
  } catch (e) {
    if (errorInfo(e).name !== "AbortError") error.value = errorInfo(e).message;
  } finally {
    busy.value = false;
    if (!disposed && view.value === "checking") elapsed.value = true;
  }
}
async function change(next: string) {
  if (busy.value) return;
  if (view.value === "checkout") scroll = window.scrollY;
  view.value = next;
  error.value = "";
  if (next === "pickup") staged.value = order.value!.delivery?.pickupCode || "";
  await nextTick();
  window.scrollTo(0, next === "checkout" ? scroll : 0);
}
async function copy() {
  try {
    await copyText(order.value!.number);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}
const persistDelivery = createCheckoutDelivery(service);
async function saveDelivery(body: DeliverySelection) {
  if (busy.value || !order.value) throw new Error("Сохранение недоступно.");
  busy.value = true;
  error.value = "";
  try {
    const result = await persistDelivery(
      order.value.id,
      body,
      controller.signal,
    );
    if (disposed || result.kind === "aborted")
      throw new DOMException("Aborted", "AbortError");
    if (result.kind === "busy") throw new Error("Сохранение уже выполняется.");
    if (result.kind === "unavailable") {
      order.value = null;
      error.value = result.message;
      throw new Error(result.message);
    }
    if ("order" in result && result.order) await applyOrder(result.order);
    if (disposed) throw new DOMException("Aborted", "AbortError");
    if (result.kind === "conflict" || result.kind === "unconfirmed") {
      error.value = result.message;
      throw new Error(result.message);
    }
    busy.value = false;
    if (!paid.value) await change("checkout");
    if (!disposed)
      app.notify(
        result.kind === "savedWithoutRefresh"
          ? "Выбор сохранён. Не удалось обновить данные заказа."
          : "Способ получения сохранён",
      );
  } finally {
    busy.value = false;
  }
}
async function savePickup(code = staged.value) {
  if (!code || !order.value) {
    app.notify("Нажмите на пункт на карте или в списке");
    shake.value = false;
    await nextTick();
    shake.value = true;
    return;
  }
  await saveDelivery({
    revision: order.value.revision,
    method: "cdek_pickup",
    pickupCode: code,
  });
}
async function primary() {
  if (busy.value || sheet.value || app.sheet) return;
  if (view.value === "pickup") return savePickup().catch(() => {});
  if (view.value === "success")
    return router.replace(
      orderLocation(
        order.value!.id,
        "details",
        typeof route.query.from === "string" ? route.query.from : undefined,
      ),
    );
  if (state.value.creating || state.value.checking) return checkPayment();
  if (requiresDeliveryChoice(order.value)) {
    await change("pickup");
    app.notify("Сначала выберите способ получения");
    return;
  }
  sheet.value = "method";
}
const mainTotal = computed(() =>
  money(order.value?.total, order.value?.currency),
);
function syncMain() {
  mainBinding?.update({
    text:
      view.value === "pickup"
        ? staged.value
          ? `Выбрать · ${staged.value}`
          : "Выберите пункт"
        : view.value === "success"
          ? "Готово"
          : `Оплатить ${mainTotal.value}`,
    visible:
      !!order.value &&
      order.value!.source !== "avito" &&
      ["checkout", "product"].includes(view.value) &&
      !sheet.value &&
      !app.sheet,
    busy: busy.value,
    shine: view.value === "checkout" && !busy.value,
  });
}
watch([view, mainTotal, busy, sheet, () => app.sheet, staged, order], syncMain);
async function pay() {
  if (busy.value) return;
  sheet.value = null;
  error.value = "";
  busy.value = true;
  try {
    const previous = order.value;
    await refresh();
    const next = checkoutDecision(order.value, previous, checked.value);
    if (next === "success") return;
    if (next === "recipient" || next === "pickup") {
      busy.value = false;
      await change(next);
      return;
    }
    if (next === "checking") {
      busy.value = false;
      await checkPayment();
      return;
    }
    let s = paymentState(order.value);
    if (s.canConfirm) {
      await applyOrder(
        await runPaymentCommand(
          service,
          "confirmOrder",
          order.value!.id,
          order.value!.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
      if (s.paid) return;
      if (s.failed) {
        outcome.value = order.value?.payment?.status || "";
        view.value = "failed";
        return;
      }
    }
    if (s.canPrepare && !s.checkoutUrl) {
      await applyOrder(
        await runPaymentCommand(
          service,
          "preparePayment",
          order.value!.id,
          order.value!.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
      if (s.paid) return;
    }
    if (s.checkoutUrl) {
      openExternal(s.checkoutUrl);
      busy.value = false;
      await checkPayment();
    } else if (s.creating || s.checking) {
      busy.value = false;
      await checkPayment();
    } else if (s.failed) {
      outcome.value = order.value?.payment?.status || "";
      view.value = "failed";
    } else
      throw new Error(
        s.review
          ? "Платёж требует проверки менеджером."
          : "Оплата недоступна для текущего состояния заказа.",
      );
  } catch (e) {
    if (errorInfo(e).name !== "AbortError") error.value = errorInfo(e).message;
    checked.value = false;
    await refresh().catch(() => {});
  } finally {
    busy.value = false;
  }
}
async function retryPayment() {
  await router.replace(
    orderLocation(
      order.value!.id,
      "details",
      typeof route.query.from === "string" ? route.query.from : undefined,
    ),
  );
  if (order.value) app.open("payment", { order: order.value });
}
function backEvent(e: Event) {
  if (
    order.value?.source === "avito" &&
    !["failed", "chat"].includes(view.value)
  )
    return;
  if (sheet.value) {
    e.preventDefault();
    sheet.value = null;
    return;
  }
  if (view.value !== "checkout" && view.value !== "success") {
    e.preventDefault();
    change("checkout");
  }
}
onMounted(async () => {
  mainBinding = bindMainButton(telegram(), primary);
  nativeMain.value = !!mainBinding;
  syncMain();
  // Register before awaiting: disposal must always be able to remove this listener.
  window.addEventListener("majlis:checkout-back", backEvent);
  try {
    await refresh();
  } catch (e) {
    if (!disposed && errorInfo(e).name !== "AbortError")
      error.value = errorInfo(e).message;
  }
});
onScopeDispose(() => {
  disposed = true;
  mainBinding?.destroy();
  controller.abort();
  window.removeEventListener("majlis:checkout-back", backEvent);
});
function product(i: OrderItem) {
  item.value = i;
  change("product");
}
</script>
<template>
  <AvitoCheckout
    v-if="order?.source === 'avito' && !['failed', 'chat'].includes(view)"
    :order="order"
    :status="view"
    :request-error="error"
    manual-check
    :checking-busy="busy"
    @check="checkPayment"
    :actions="{
      delivery: saveDelivery,
      pickup: (point: { code: string }) => savePickup(point.code),
    }"
    @pay="
      checked = true;
      pay();
    "
    @manager="change('chat')"
    @done="
      router.replace(
        orderLocation(
          order!.id,
          'details',
          typeof route.query.from === 'string' ? route.query.from : undefined,
        ),
      )
    "
  />
  <section
    v-else
    class="buyer-phone"
    :data-view="view"
    :class="{
      'outcome-host': ['success', 'failed'].includes(view),
      'buyer-depth': sheet,
      'buyer-shake': shake,
    }"
    :inert="!!sheet"
  >
    <button
      v-if="!['checkout', 'success', 'checking', 'failed'].includes(view)"
      class="buyer-back"
      @click="change('checkout')"
    >
      ‹ Назад
    </button>
    <p v-if="!order && !error">Загружаем заказ…</p>
    <template v-if="order">
      <template v-if="view === 'checkout'">
        <div class="buyer-source">
          <span>{{
            order!.source === "avito" ? "Заказ с Авито" : "Заказ"
          }}</span
          ><button @click="copy">
            {{ order!.number || "Без номера" }} <Icon name="copy" />
          </button>
        </div>
        <h1 class="buyer-amount" :aria-label="total">
          <span>{{ totalParts.amount }}</span>
          <em v-if="totalParts.unit">{{ totalParts.unit }}</em>
        </h1>
        <p class="buyer-sub">
          {{ supplyDateLabel(order) }} · поступление в Москву
        </p>
        <div class="buyer-status">
          <span>{{ order!.statusName }}</span
          ><small v-if="priceExpiry"
            >цена действует до
            {{ priceExpiry.toLocaleDateString("ru-RU") }}</small
          >
        </div>
        <div class="buyer-caption">
          СОСТАВ
          <span>{{ order!.itemCount ?? order!.items?.length ?? 0 }} ПОЗ.</span>
        </div>
        <div class="buyer-card buyer-items">
          <CheckoutItemRow
            v-for="i in order!.items"
            :key="i.id"
            :i="i"
            :amount="money(i.lineAmount, order!.currency)"
            @open="product(i)"
          />
          <p v-if="!order!.items?.length" class="buyer-sub">
            Состав заказа не предоставлен.
          </p>
        </div>
        <div class="buyer-caption">
          ПРОВЕРЬТЕ ДАННЫЕ <span>ДАННЫЕ ЗАКАЗА</span>
        </div>
        <div class="buyer-card">
          <UiActionRow class="buyer-row" @click="sheet = 'recipient'">
            <span class="buyer-icon"><Icon name="user" /></span>
            <div class="buyer-grow">
              <b>{{
                order!.delivery?.recipientName || "Уточнить получателя"
              }}</b
              ><small>{{
                order!.delivery?.phone || "Телефон не указан"
              }}</small>
            </div>
            <Icon name="arrow" /></UiActionRow
          ><UiActionRow class="buyer-row" @click="change('pickup')">
            <span class="buyer-icon"><Icon name="pin" /></span>
            <div class="buyer-grow">
              <b :class="{ 'buyer-link': !order!.delivery?.pickupCode }">{{
                deliveryLabel
              }}</b
              ><small>{{
                pickup?.city ||
                order!.delivery?.city ||
                order!.delivery?.carrier ||
                "Место получения заказа"
              }}</small>
            </div>
            <Icon name="arrow" />
          </UiActionRow>
        </div>
        <button
          class="buyer-card buyer-row buyer-after"
          @click="sheet = 'after'"
        >
          <span class="buyer-icon"><Icon name="shield" /></span>
          <div class="buyer-grow">
            <b>Что будет после оплаты</b
            ><small>Этапы выполнения заказа и связь с менеджером</small>
          </div>
          <Icon name="arrow" />
        </button>
        <button class="buyer-textlink" @click="change('chat')">
          Вопрос менеджеру
        </button>
        <button
          v-if="state.canPrepare"
          class="buyer-textlink"
          @click="checkPayment"
        >
          Проверить оплату
        </button>
      </template>
      <template v-else-if="view === 'product'">
        <div class="buyer-product-image">
          <ProductImage :image-url="item!.imageUrl" :name="item!.name" />
        </div>
        <h1>{{ item!.name }}</h1>
        <div class="buyer-pills">
          <span
            v-for="(value, key) in item!.selectedOptions || item!.attributes"
            :key="key"
            >{{ value }}</span
          ><span>{{ item!.quantity }} шт.</span>
        </div>
        <h2>{{ money(item!.lineAmount, order!.currency) }}</h2>
        <div class="buyer-caption">ХАРАКТЕРИСТИКИ</div>
        <div class="buyer-card buyer-specs">
          <div v-for="(value, key) in item!.attributes" :key="key">
            <small>{{ key }}</small
            ><span>{{ value }}</span>
          </div>
          <p
            v-if="!Object.keys(item!.attributes || {}).length"
            class="buyer-sub"
          >
            Характеристики не предоставлены.
          </p>
        </div>
        <button
          v-if="safeUrl(item!.productUrl || '')"
          class="buyer-textlink"
          @click="openExternal(item!.productUrl || '')"
        >
          Страница товара в магазине ↗</button
        ><button
          class="buyer-textlink buyer-muted"
          @click="
            app.chatDrafts[order!.id] = `Вопрос о товаре: ${item!.name}. `;
            change('chat');
          "
        >
          Нужен другой цвет или память? Спросить менеджера
        </button>
      </template>
      <template v-else-if="view === 'pickup'">
        <h1>Получение заказа</h1>
        <p class="buyer-sub">{{ deliveryLabel }}</p>
        <DeliverySelector
          :order="order"
          :disabled="busy"
          @save="(body) => saveDelivery(body).catch(() => {})"
        />
        <PickupPoint :order="order" />
      </template>
      <template v-else-if="view === 'recipient'"
        ><h1>Получатель</h1>
        <div class="buyer-card buyer-specs">
          <p>{{ order!.delivery?.recipientName || "Не указан" }}</p>
          <p>{{ order!.delivery?.phone || "Телефон не указан" }}</p>
        </div>
        <button
          class="buyer-textlink"
          @click="app.open('correction', { order })"
        >
          Уточнить данные у менеджера
        </button></template
      >
      <template v-else-if="view === 'chat'"
        ><div class="buyer-manager">
          <div class="buyer-avatar"><Icon name="user" /></div>
          <h1>Менеджер</h1>
          <p class="buyer-sub">Вопрос по вашему заказу</p>
        </div>
        <div class="buyer-card buyer-row">
          <span class="buyer-thumb"
            ><ProductImage :image-url="order!.items?.[0]?.imageUrl"
          /></span>
          <div class="buyer-grow">
            <small>Вопрос по заказу</small><b>{{ order!.previewName }}</b>
          </div>
          <small class="buyer-link">{{ order!.number }}</small>
        </div>
        <QuestionForm
          :key="order!.id"
          :order-id="order!.id"
          :order-number="order!.number"
      /></template>
      <template v-else-if="view === 'checking'"
        ><div v-if="!elapsed && !outcome" class="buyer-spinner" />
        <h1 class="buyer-checking">
          {{
            elapsed
              ? "Оплата пока не подтверждена"
              : outcome
                ? "Платёж не завершён"
                : "Проверяем оплату"
          }}
        </h1>
        <p class="buyer-sub">
          {{
            elapsed
              ? "Проверьте статус позже. Не оплачивайте повторно, пока не выяснен результат."
              : outcome
                ? "Обновите статус перед повторной попыткой."
                : "Банк подтверждает платёж…"
          }}
        </p>
        <UiButton
          v-if="elapsed || outcome"
          :disabled="busy"
          class="buyer-primary"
          @click="checkPayment"
        >
          Проверить ещё раз</UiButton
        ><button class="buyer-textlink" @click="change('checkout')">
          Вернуться к заказу
        </button></template
      >
      <OrderOutcome
        v-else-if="['failed', 'success'].includes(view)"
        :kind="view"
        :order="order"
        @open="primary"
        @retry="retryPayment"
        @back="
          router.replace(
            orderLocation(
              order!.id,
              'details',
              typeof route.query.from === 'string'
                ? route.query.from
                : undefined,
            ),
          )
        "
        @manager="change('chat')"
      />
      <footer v-if="['checkout', 'product'].includes(view)">
        <div class="buyer-actions">
          <UiButton
            v-if="!nativeMain"
            class="buyer-primary"
            :disabled="busy || (view === 'pickup' && !canChangeDelivery(order))"
            @click="primary"
          >
            {{
              busy
                ? "Проверяем…"
                : view === "success"
                  ? "Готово"
                  : view === "pickup"
                    ? staged
                      ? "Выбрать · " + staged
                      : "Выберите пункт"
                    : "Оплатить " + total
            }}</UiButton
          ><button
            v-if="view === 'checkout'"
            class="buyer-round"
            aria-label="Отправить оплату другому человеку"
            @click="sheet = 'payfor'"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />
            </svg>
          </button>
        </div>
        <small v-if="view === 'checkout' || view === 'product'"
          >Перед оплатой проверьте данные заказа.
          <button @click="sheet = 'terms'">Условия</button></small
        >
      </footer>
    </template>
    <div v-if="error" class="buyer-live-error" role="alert">
      {{ error
      }}<button
        v-if="!order"
        @click="refresh().catch((e) => (error = errorInfo(e).message))"
      >
        Повторить загрузку
      </button>
    </div>
  </section>
  <BottomSheet
    v-if="sheet"
    swipe
    variant="checkout"
    :busy="busy"
    :title="
      {
        payfor: 'Оплатить может другой',
        method: 'Способ оплаты',
        recipient: 'Получатель',
        terms: 'Условия',
        after: 'Что будет после оплаты',
      }[sheet]
    "
    @close="sheet = null"
  >
    <template v-if="sheet === 'payfor'"
      ><p class="buyer-sub">
        Заказ остаётся вашим. Для передачи оплаты нужна защищённая ссылка.
      </p>
      <div class="buyer-preview">
        <strong>Оплата заказа {{ order!.number }}</strong>
        <p>{{ order!.previewName }} · {{ total }}</p>
      </div>
      <p>
        Оплата другим человеком пока недоступна. Уточните возможность у
        менеджера.
      </p>
      <button class="buyer-button buyer-primary" disabled>Выбрать чат</button
      ><button class="buyer-button" disabled>
        Скопировать ссылку
      </button></template
    >
    <template v-else-if="sheet === 'method'"
      ><p>Оплата всего заказа · {{ total }}</p>
      <p class="buyer-sub">
        Переход на защищённую страницу оплаты по ссылке сервера.
      </p>
      <label class="buyer-live-confirm"
        ><input v-model="checked" type="checkbox" />Получатель, состав и место
        получения указаны верно</label
      >
      <button class="buyer-button buyer-primary" :disabled="busy" @click="pay">
        Продолжить к оплате
      </button></template
    >
    <template v-else-if="sheet === 'recipient'"
      ><p>{{ order!.delivery?.recipientName || "Имя не указано" }}</p>
      <p>{{ order!.delivery?.phone || "Телефон не указан" }}</p>
      <p class="buyer-sub">Для изменения данных свяжитесь с менеджером.</p>
      <button
        class="buyer-button buyer-primary"
        @click="
          sheet = null;
          if (order) app.open('correction', { order });
        "
      >
        Передать исправления менеджеру
      </button></template
    >
    <template v-else-if="sheet === 'terms'"
      ><p>
        Перед оплатой проверьте состав, сумму, контакты и место получения.
        Полные условия уточните у менеджера.
      </p></template
    >
    <template v-else
      ><p>
        После подтверждения оплаты сервером следите за этапами заказа в
        приложении.
      </p>
      <button
        class="buyer-button buyer-primary"
        @click="
          router.push(
            orderLocation(
              order!.id,
              'history',
              typeof route.query.from === 'string'
                ? route.query.from
                : undefined,
            ),
          )
        "
      >
        История и отслеживание
      </button></template
    >
  </BottomSheet>
</template>
<style scoped src="./live-theme.css"></style>

<style scoped>
.buyer-phone.outcome-host {
  background: none;
  min-height: 0;
  padding: 0 16px;
  font-family: var(--font);
}
</style>
<style scoped>
.buyer-phone.outcome-host {
  margin-top: 0;
  padding-inline: 12px;
}
.buyer-phone.outcome-host > .order-outcome {
  animation: none;
  translate: none;
}
</style>
