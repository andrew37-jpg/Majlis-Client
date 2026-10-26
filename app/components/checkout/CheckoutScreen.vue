<script setup>
import { ref, computed, onMounted, onScopeDispose, nextTick, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.js";
import { useApp } from "~/stores/app.js";
import {
  adaptOrder,
  money,
  dateRange,
  splitMoneyLabel,
} from "~/services/adapters/order.js";
import { checkoutDecision } from "~/services/checkout.js";
import { dateParts } from "~/services/order-presentation.js";
import { paymentState } from "~/services/payments.js";
import { runPaymentCommand } from "~/services/payment-command.js";
import { orderEntryView, orderLocation } from "~/services/order-navigation.js";
import { canChangeDelivery } from "~/services/delivery.js";
import {
  copyText,
  openExternal,
  telegram,
  safeUrl,
} from "~/integrations/telegram/index.js";
import ProductImage from "~/components/orders/ProductImage.vue";
import CdekWidget from "~/components/orders/CdekWidget.vue";
import PickupPoint from "~/components/orders/PickupPoint.vue";
import QuestionForm from "~/components/orders/QuestionForm.vue";
import { bindMainButton } from "~/services/telegram-main-button.js";
import BottomSheet from "~/components/ui/BottomSheet.vue";
import Icon from "~/components/ui/Icon.vue";
const { service } = useService(),
  app = useApp(),
  route = useRoute(),
  router = useRouter();
const nativeMain = ref(false),
  sheet = ref(null),
  shake = ref(false);
let mainBinding,
  successHaptic = false;
const order = ref(null),
  error = ref(""),
  busy = ref(false),
  view = ref("checkout"),
  item = ref(null),
  staged = ref(""),
  checked = ref(false),
  outcome = ref(""),
  elapsed = ref(false);
const state = computed(() => paymentState(order.value));
const animatedTotal = ref(null);
let amountFrame;
const total = computed(() =>
  money(animatedTotal.value ?? order.value?.total, order.value?.currency),
);
watch(
  () => order.value?.total,
  (value, old) => {
    cancelAnimationFrame(amountFrame);
    if (
      value == null ||
      old == null ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animatedTotal.value = value;
      return;
    }
    const from = Number(animatedTotal.value ?? old),
      target = Number(value),
      start = performance.now();
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(target) ||
      Math.abs(from) > Number.MAX_SAFE_INTEGER / 100 ||
      Math.abs(target) > Number.MAX_SAFE_INTEGER / 100
    ) {
      animatedTotal.value = value;
      return;
    }
    const tick = (now) => {
      const t = Math.min((now - start) / 300, 1);
      animatedTotal.value =
        t === 1
          ? value
          : Math.round(
              (from + (target - from) * (1 - Math.pow(1 - t, 3))) / 100,
            ) * 100;
      if (t < 1) amountFrame = requestAnimationFrame(tick);
    };
    amountFrame = requestAnimationFrame(tick);
  },
);
const totalParts = computed(() => splitMoneyLabel(total.value));
const priceExpiry = computed(() => {
  const raw = order.value?.price_valid_until;
  return raw && Number.isFinite(Date.parse(raw)) ? new Date(raw) : null;
});
const paid = computed(() => state.value.paid);
const paidDate = computed(() =>
  dateParts(order.value?.expectedFrom, order.value?.expectedTo),
);
const pickup = ref(null),
  statuses = ref([]);
const deliveryLabel = computed(() =>
  order.value?.delivery?.pickupCode
    ? `СДЭК · ${pickup.value?.address || order.value.delivery.pickupCode}`
    : order.value?.delivery?.address || "Выбрать пункт выдачи",
);
let disposed = false,
  timer,
  deadline = 0,
  scroll = 0;
let entryResolved = false;
const controller = new AbortController();
async function refresh() {
  return applyOrder(await service.order(route.params.id, controller.signal));
}
async function applyOrder(dto) {
  if (disposed) return;
  order.value = adaptOrder({
    ...dto,
    statusName:
      dto.statusName ||
      statuses.value.find((s) => s.code === dto.statusCode)?.name,
  });
  if (!entryResolved) {
    entryResolved = true;
    if (orderEntryView(order.value, route.query) === "details") {
      await router.replace(
        orderLocation(order.value.id, "details", route.query.from),
      );
      return dto;
    }
    if (
      state.value.creating ||
      state.value.checking ||
      route.query.verify === "1"
    ) {
      // Resume verification after reopening; do not create a second payment.
      view.value = "checking";
      deadline = Date.now() + 120000;
      timer = setTimeout(poll, 3000);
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
      telegram()?.HapticFeedback?.notificationOccurred?.("success");
    }
    stop();
  }
  return dto;
}
function stop() {
  clearTimeout(timer);
  timer = null;
}
async function poll() {
  timer = null;
  if (document.visibilityState !== "visible") return;
  if (disposed || view.value !== "checking" || busy.value) return;
  busy.value = true;
  let retryDelay = 3000;
  try {
    await refresh();
    error.value = "";
  } catch (e) {
    if (e.name !== "AbortError") error.value = e.message;
    if (e.status === 429) retryDelay = e.retryAfterMs || 60000;
  } finally {
    busy.value = false;
  }
  if (disposed || paid.value || view.value !== "checking") return;
  if (Date.now() >= deadline) {
    elapsed.value = true;
    stop();
    return;
  }
  if (
    ["failed", "cancelled", "canceled", "expired"].includes(
      order.value?.payment?.status,
    )
  ) {
    outcome.value = order.value.payment.status;
    view.value = "failed";
    stop();
    return;
  }
  timer = setTimeout(poll, retryDelay);
}
function checkPayment() {
  stop();
  view.value = "checking";
  outcome.value = "";
  elapsed.value = false;
  deadline = Date.now() + 120000;
  poll();
}
async function change(next) {
  if (busy.value) return;
  if (view.value === "checkout") scroll = window.scrollY;
  stop();
  view.value = next;
  error.value = "";
  if (next === "pickup") staged.value = order.value.delivery?.pickupCode || "";
  await nextTick();
  window.scrollTo(0, next === "checkout" ? scroll : 0);
}
async function copy() {
  try {
    await copyText(order.value.number);
    app.notify("Номер скопирован");
  } catch (e) {
    app.notify(e.message);
  }
}
async function savePickup() {
  if (busy.value) return;
  if (!staged.value) {
    app.notify("Нажмите на пункт на карте или в списке");
    shake.value = false;
    await nextTick();
    shake.value = true;
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    order.value = adaptOrder(
      await service.selectDelivery(
        order.value.id,
        {
          revision: order.value.revision,
          method: "cdek_pickup",
          pickupCode: staged.value,
        },
        controller.signal,
      ),
    );
    busy.value = false;
    await change("checkout");
    app.notify("Пункт выдачи сохранён");
    await refresh();
  } catch (e) {
    error.value = e.message;
    if (e.status === 409) await refresh().catch(() => {});
  } finally {
    busy.value = false;
  }
}
async function primary() {
  if (busy.value || sheet.value || app.sheet) return;
  if (view.value === "pickup") return savePickup();
  if (view.value === "success")
    return router.replace(
      orderLocation(order.value.id, "details", route.query.from),
    );
  if (state.value.creating || state.value.checking) return checkPayment();
  if (
    !order.value?.delivery?.pickupCode &&
    order.value?.delivery?.method !== "ivanovo_office" &&
    order.value?.delivery?.deliveryType !== "ivanovo_office"
  ) {
    await change("pickup");
    app.notify("Сначала выберите пункт выдачи");
    return;
  }
  sheet.value = "method";
}
function syncMain() {
  mainBinding?.update({
    text:
      view.value === "pickup"
        ? staged.value
          ? `Выбрать · ${staged.value}`
          : "Выберите пункт"
        : view.value === "success"
          ? "Готово"
          : `Оплатить ${total.value}`,
    visible:
      !!order.value &&
      ["checkout", "product", "pickup", "success"].includes(view.value) &&
      !sheet.value &&
      !app.sheet,
    busy: busy.value,
    shine: view.value === "checkout" && !busy.value,
  });
}
watch([view, total, busy, sheet, () => app.sheet, staged, order], syncMain);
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
      checkPayment();
      return;
    }
    let s = paymentState(order.value);
    if (s.canConfirm) {
      await applyOrder(
        await runPaymentCommand(
          service,
          "confirmOrder",
          order.value.id,
          order.value.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
      if (s.paid) return;
      if (s.failed) {
        outcome.value = order.value.payment.status;
        view.value = "failed";
        return;
      }
    }
    if (s.canPrepare && !s.checkoutUrl) {
      await applyOrder(
        await runPaymentCommand(
          service,
          "preparePayment",
          order.value.id,
          order.value.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
      if (s.paid) return;
    }
    if (s.checkoutUrl) {
      openExternal(s.checkoutUrl);
      busy.value = false;
      checkPayment();
    } else if (s.creating || s.checking) {
      busy.value = false;
      checkPayment();
    } else if (s.failed) {
      outcome.value = order.value.payment.status;
      view.value = "failed";
    } else
      throw new Error(
        s.review
          ? "Платёж требует проверки менеджером."
          : "Оплата недоступна для текущего состояния заказа.",
      );
  } catch (e) {
    if (e.name !== "AbortError") error.value = e.message;
    checked.value = false;
    await refresh().catch(() => {});
  } finally {
    busy.value = false;
  }
}
function backEvent(e) {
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
function visible() {
  if (
    document.visibilityState === "visible" &&
    view.value === "checking" &&
    !timer &&
    !busy.value
  )
    poll();
}
onMounted(async () => {
  mainBinding = bindMainButton(telegram(), primary);
  nativeMain.value = !!mainBinding;
  syncMain();
  try {
    statuses.value = await service.statuses(controller.signal).catch(() => []);
    await refresh();
  } catch (e) {
    error.value = e.message;
  }
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("majlis:checkout-back", backEvent);
});
onScopeDispose(() => {
  disposed = true;
  mainBinding?.destroy();
  cancelAnimationFrame(amountFrame);
  controller.abort();
  stop();
  document.removeEventListener("visibilitychange", visible);
  window.removeEventListener("majlis:checkout-back", backEvent);
});
function product(i) {
  item.value = i;
  change("product");
}
</script>
<template>
  <section
    class="buyer-phone"
    :data-view="view"
    :class="{ 'buyer-depth': sheet, 'buyer-shake': shake }"
    :inert="!!sheet"
  >
    <button
      v-if="!['checkout', 'success', 'checking'].includes(view)"
      class="buyer-back"
      @click="change('checkout')"
    >
      ‹ Назад
    </button>
    <p v-if="!order && !error">Загружаем заказ…</p>
    <template v-if="order">
      <template v-if="view === 'checkout'">
        <div class="buyer-source">
          <span>{{ order.source === "avito" ? "Заказ с Авито" : "Заказ" }}</span
          ><button @click="copy">
            {{ order.number || "Без номера" }} <Icon name="copy" />
          </button>
        </div>
        <h1 class="buyer-amount" :aria-label="total">
          <span>{{ totalParts.amount }}</span>
          <em v-if="totalParts.unit">{{ totalParts.unit }}</em>
        </h1>
        <p class="buyer-sub">
          {{ dateRange(order.expectedFrom, order.expectedTo) }} · ожидаемый срок
          доставки
        </p>
        <div class="buyer-status">
          <span>{{ order.statusName }}</span
          ><small v-if="priceExpiry"
            >цена действует до
            {{ priceExpiry.toLocaleDateString("ru-RU") }}</small
          >
        </div>
        <div class="buyer-caption">
          СОСТАВ
          <span>{{ order.itemCount ?? order.items?.length ?? 0 }} ПОЗ.</span>
        </div>
        <div class="buyer-card buyer-items">
          <button
            v-for="i in order.items"
            :key="i.id"
            class="buyer-row"
            @click="product(i)"
          >
            <span class="buyer-thumb"
              ><ProductImage :image-url="i.imageUrl" :name="i.name"
            /></span>
            <div class="buyer-grow">
              <b>{{ i.name }}</b
              ><small
                >{{ Object.values(i.attributes || {}).join(" · ") }} ·
                {{ i.quantity ?? "—" }} шт.</small
              >
            </div>
            <strong>{{ money(i.lineAmount, order.currency) }}</strong>
          </button>
          <p v-if="!order.items?.length" class="buyer-sub">
            Состав заказа не предоставлен.
          </p>
        </div>
        <div class="buyer-caption">
          ПРОВЕРЬТЕ ДАННЫЕ <span>ДАННЫЕ ЗАКАЗА</span>
        </div>
        <div class="buyer-card">
          <button class="buyer-row" @click="sheet = 'recipient'">
            <span class="buyer-icon"><Icon name="user" /></span>
            <div class="buyer-grow">
              <b>{{ order.delivery?.recipientName || "Уточнить получателя" }}</b
              ><small>{{ order.delivery?.phone || "Телефон не указан" }}</small>
            </div>
            <Icon name="arrow" /></button
          ><button class="buyer-row" @click="change('pickup')">
            <span class="buyer-icon"><Icon name="pin" /></span>
            <div class="buyer-grow">
              <b :class="{ 'buyer-link': !order.delivery?.pickupCode }">{{
                deliveryLabel
              }}</b
              ><small>{{
                pickup?.city ||
                order.delivery?.city ||
                order.delivery?.carrier ||
                "Место получения заказа"
              }}</small>
            </div>
            <Icon name="arrow" />
          </button>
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
          <ProductImage :image-url="item.imageUrl" :name="item.name" />
        </div>
        <h1>{{ item.name }}</h1>
        <div class="buyer-pills">
          <span
            v-for="(value, key) in item.selectedOptions || item.attributes"
            :key="key"
            >{{ value }}</span
          ><span>{{ item.quantity }} шт.</span>
        </div>
        <h2>{{ money(item.lineAmount, order.currency) }}</h2>
        <div class="buyer-caption">ХАРАКТЕРИСТИКИ</div>
        <div class="buyer-card buyer-specs">
          <div v-for="(value, key) in item.attributes" :key="key">
            <small>{{ key }}</small
            ><span>{{ value }}</span>
          </div>
          <p
            v-if="!Object.keys(item.attributes || {}).length"
            class="buyer-sub"
          >
            Характеристики не предоставлены.
          </p>
        </div>
        <button
          v-if="safeUrl(item.productUrl)"
          class="buyer-textlink"
          @click="openExternal(item.productUrl)"
        >
          Страница товара в магазине ↗</button
        ><button
          class="buyer-textlink buyer-muted"
          @click="
            app.chatDrafts[order.id] = `Вопрос о товаре: ${item.name}. `;
            change('chat');
          "
        >
          Нужен другой цвет или память? Спросить менеджера
        </button>
      </template>
      <template v-else-if="view === 'pickup'"
        ><h1>Пункт выдачи</h1>
        <p class="buyer-sub">
          СДЭК ·
          {{
            pickup?.city || order.delivery?.city || "Выберите город на карте"
          }}
        </p>
        <CdekWidget
          v-if="canChangeDelivery(order)"
          :disabled="busy"
          @choose="(code) => (staged = code)" />
        <p v-else class="buyer-sub">
          Изменение доставки для этого заказа недоступно.
        </p>
        <p class="buyer-sub">
          {{
            staged
              ? `Выбран ПВЗ ${staged}. Подтвердите выбор внизу.`
              : "Выберите пункт на карте. Возврат без подтверждения сохранит прежний адрес."
          }}
        </p>
        <PickupPoint :order="order"
      /></template>
      <template v-else-if="view === 'recipient'"
        ><h1>Получатель</h1>
        <div class="buyer-card buyer-specs">
          <p>{{ order.delivery?.recipientName || "Не указан" }}</p>
          <p>{{ order.delivery?.phone || "Телефон не указан" }}</p>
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
            ><ProductImage :image-url="order.items?.[0]?.imageUrl"
          /></span>
          <div class="buyer-grow">
            <small>Вопрос по заказу</small><b>{{ order.previewName }}</b>
          </div>
          <small class="buyer-link">{{ order.number }}</small>
        </div>
        <QuestionForm
          :key="order.id"
          :order-id="order.id"
          :order-number="order.number"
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
        <button
          v-if="elapsed || outcome"
          class="buyer-primary"
          @click="checkPayment"
        >
          Проверить ещё раз</button
        ><button class="buyer-textlink" @click="change('checkout')">
          Вернуться к заказу
        </button></template
      >
      <template v-else-if="view === 'failed'">
        <span class="result-icon"><Icon name="alert" /></span>
        <h1>Оплата не прошла</h1>
        <p class="buyer-sub">
          Платёжный статус обновлён сервером. Проверьте заказ перед новой
          попыткой.
        </p>
        <button class="buyer-button buyer-primary" @click="change('checkout')">
          Повторить оплату
        </button>
        <button class="buyer-button" @click="change('chat')">
          Написать менеджеру
        </button>
      </template>
      <template v-else-if="view === 'success'"
        ><p class="buyer-sub">Заказ {{ order.number }} оплачен</p>
        <h1
          class="buyer-success-date"
          :class="{ 'buyer-success-date-full': !paidDate.days }"
        >
          <template v-if="paidDate.days"
            ><span>{{ paidDate.days }}</span>
            <small>{{ paidDate.unit }}</small></template
          >
          <template v-else>{{ paidDate.label }}</template>
        </h1>
        <p class="buyer-sub">ожидаемый срок доставки</p>
        <p class="buyer-status buyer-paid">
          <span>Оплачено</span
          >{{
            money(
              order.payment?.amount ?? order.paid,
              order.payment?.currency || order.currency,
            )
          }}
        </p>
        <div class="buyer-card buyer-row">
          <span class="buyer-thumb"
            ><ProductImage :image-url="order.items?.[0]?.imageUrl"
          /></span>
          <div>
            <b>{{ order.previewName }}</b
            ><small
              >{{ order.number }} ·
              {{
                money(
                  order.payment?.amount ?? order.paid,
                  order.payment?.currency || order.currency,
                )
              }}</small
            >
          </div>
        </div>
        <div class="buyer-card buyer-row">
          <span class="buyer-icon"><Icon name="shield" /></span>
          <div>
            <b>Следите за этапами выполнения</b
            ><small>История заказа и отслеживание доступны в приложении</small>
          </div>
        </div>
        <div class="buyer-card buyer-row">
          <span class="buyer-icon"><Icon name="pin" /></span>
          <div>
            <b>{{ deliveryLabel }}</b
            ><small>{{ pickup?.addressFull || order.delivery?.address }}</small>
          </div>
        </div></template
      >
      <footer
        v-if="['checkout', 'product', 'pickup', 'success'].includes(view)"
      >
        <div class="buyer-actions">
          <button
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
            }}</button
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
        @click="refresh().catch((e) => (error = e.message))"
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
        <strong>Оплата заказа {{ order.number }}</strong>
        <p>{{ order.previewName }} · {{ total }}</p>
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
      ><p>{{ order.delivery?.recipientName || "Имя не указано" }}</p>
      <p>{{ order.delivery?.phone || "Телефон не указан" }}</p>
      <p class="buyer-sub">Для изменения данных свяжитесь с менеджером.</p>
      <button
        class="buyer-button buyer-primary"
        @click="
          sheet = null;
          app.open('correction', { order });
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
          router.push(orderLocation(order.id, 'history', route.query.from))
        "
      >
        История и отслеживание
      </button></template
    >
  </BottomSheet>
</template>
<style scoped src="./live-theme.css"></style>
