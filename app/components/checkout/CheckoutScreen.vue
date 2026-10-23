<script setup>
import { ref, computed, onMounted, onScopeDispose, nextTick, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useService } from "~/composables/useService.js";
import { useApp } from "~/stores/app.js";
import { adaptOrder, money, dateRange } from "~/services/adapters/order.js";
import { paymentState } from "~/services/payments.js";
import { canChangeDelivery } from "~/services/delivery.js";
import {
  copyText,
  openExternal,
  telegram,
  safeUrl,
} from "~/integrations/telegram/index.js";
import CdekWidget from "~/components/orders/CdekWidget.vue";
import PickupPoint from "~/components/orders/PickupPoint.vue";
import OrderChat from "~/components/orders/OrderChat.vue";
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
    if (!Number.isFinite(from) || !Number.isFinite(target)) {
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
const priceExpiry = computed(() => {
  const raw = order.value?.price_valid_until;
  return raw && Number.isFinite(Date.parse(raw)) ? new Date(raw) : null;
});
const paid = computed(() => !!order.value?.payment?.confirmedAt);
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
const controller = new AbortController();
async function refresh() {
  const dto = await service.order(route.params.id, controller.signal);
  if (disposed) return;
  order.value = adaptOrder({
    ...dto,
    statusName:
      dto.statusName ||
      statuses.value.find((s) => s.code === dto.statusCode)?.name,
  });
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
  try {
    await refresh();
    error.value = "";
  } catch (e) {
    if (e.name !== "AbortError") error.value = e.message;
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
    stop();
    return;
  }
  timer = setTimeout(poll, 3000);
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
    return router.push({ path: route.path, query: { details: "1" } });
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
    if (paid.value) return;
    if (
      String(previous.revision) !== String(order.value.revision) ||
      String(previous.total) !== String(order.value.total)
    ) {
      checked.value = false;
      throw new Error(
        "Данные заказа обновились. Проверьте сумму и состав перед оплатой.",
      );
    }
    if (priceExpiry.value && priceExpiry.value.getTime() <= Date.now())
      throw new Error(
        "Срок действия цены истёк. Уточните актуальную стоимость у менеджера.",
      );
    if (!order.value.delivery?.recipientName || !order.value.delivery?.phone) {
      busy.value = false;
      await change("recipient");
      return;
    }
    if (order.value.requiresDeliverySelection) {
      busy.value = false;
      await change("pickup");
      return;
    }
    if (!checked.value) {
      throw new Error(
        "Подтвердите получателя, состав и место получения заказа.",
      );
    }
    let s = paymentState(order.value);
    if (s.canConfirm) {
      order.value = adaptOrder(
        await service.confirmOrder(
          order.value.id,
          order.value.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
    }
    if (s.canPrepare && !s.checkoutUrl) {
      order.value = adaptOrder(
        await service.preparePayment(
          order.value.id,
          order.value.revision,
          controller.signal,
        ),
      );
      s = paymentState(order.value);
    }
    if (s.checkoutUrl) {
      openExternal(s.checkoutUrl);
      busy.value = false;
      checkPayment();
    } else if (s.creating) {
      busy.value = false;
      checkPayment();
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
    class="phone"
    :class="{ depth: sheet, 'buyer-shake': shake }"
    :inert="!!sheet"
  >
    <header v-if="!telegram()?.initData">
      <button @click="router.push('/')">Закрыть</button>
      <div><b>MAJLIS</b><small>мини-приложение</small></div>
      <i aria-hidden="true" />
    </header>
    <button
      v-if="!['checkout', 'success', 'checking'].includes(view)"
      class="back"
      @click="change('checkout')"
    >
      ‹ Назад
    </button>
    <p v-if="!order && !error">Загружаем заказ…</p>
    <template v-if="order">
      <template v-if="view === 'checkout'">
        <div class="source">
          <span>{{ order.source === "avito" ? "Заказ с Авито" : "Заказ" }}</span
          ><button @click="copy">
            {{ order.number || "Без номера" }} <Icon name="copy" />
          </button>
        </div>
        <h1 class="amount">{{ total }}</h1>
        <p class="sub">
          {{ dateRange(order.expectedFrom, order.expectedTo) }} · ожидаемый срок
          доставки
        </p>
        <div class="status">
          <span>{{ order.statusName }}</span
          ><small v-if="priceExpiry"
            >цена действует до
            {{ priceExpiry.toLocaleDateString("ru-RU") }}</small
          >
        </div>
        <div class="caption">
          СОСТАВ
          <span>{{ order.itemCount ?? order.items?.length ?? 0 }} ПОЗ.</span>
        </div>
        <div class="card items">
          <button
            v-for="i in order.items"
            :key="i.id"
            class="row"
            @click="product(i)"
          >
            <span class="thumb"
              ><img
                v-if="safeUrl(i.imageUrl)"
                :src="i.imageUrl"
                :alt="i.name" /><Icon v-else name="box"
            /></span>
            <div class="grow">
              <b>{{ i.name }}</b
              ><small
                >{{ Object.values(i.attributes || {}).join(" · ") }} ·
                {{ i.quantity ?? "—" }} шт.</small
              >
            </div>
            <strong>{{ money(i.lineAmount, order.currency) }}</strong>
          </button>
          <p v-if="!order.items?.length" class="sub">
            Состав заказа не предоставлен.
          </p>
        </div>
        <div class="caption">ПРОВЕРЬТЕ ДАННЫЕ <span>ДАННЫЕ ЗАКАЗА</span></div>
        <div class="card">
          <button class="row" @click="sheet = 'recipient'">
            <span class="icon"><Icon name="user" /></span>
            <div class="grow">
              <b>{{ order.delivery?.recipientName || "Уточнить получателя" }}</b
              ><small>{{ order.delivery?.phone || "Телефон не указан" }}</small>
            </div>
            <Icon name="arrow" /></button
          ><button class="row" @click="change('pickup')">
            <span class="icon"><Icon name="truck" /></span>
            <div class="grow">
              <b :class="{ link: !order.delivery?.pickupCode }">{{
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
        <button class="card row after" @click="sheet = 'after'">
          <span class="icon"><Icon name="shield" /></span>
          <div class="grow">
            <b>Что будет после оплаты</b
            ><small>Этапы выполнения заказа и связь с менеджером</small>
          </div>
          <Icon name="arrow" />
        </button>
        <button class="textlink" @click="change('chat')">
          Вопрос менеджеру
        </button>
        <button v-if="state.canPrepare" class="textlink" @click="checkPayment">
          Проверить оплату
        </button>
      </template>
      <template v-else-if="view === 'product'">
        <div class="product-image">
          <img
            v-if="safeUrl(item.imageUrl)"
            :src="item.imageUrl"
            :alt="item.name"
          /><span v-else>Изображение не предоставлено</span>
        </div>
        <h1>{{ item.name }}</h1>
        <div class="pills">
          <span
            v-for="(value, key) in item.selectedOptions || item.attributes"
            :key="key"
            >{{ value }}</span
          ><span>{{ item.quantity }} шт.</span>
        </div>
        <h2>{{ money(item.lineAmount, order.currency) }}</h2>
        <div class="caption">ХАРАКТЕРИСТИКИ</div>
        <div class="card specs">
          <div v-for="(value, key) in item.attributes" :key="key">
            <small>{{ key }}</small
            ><span>{{ value }}</span>
          </div>
          <p v-if="!Object.keys(item.attributes || {}).length" class="sub">
            Характеристики не предоставлены.
          </p>
        </div>
        <button
          v-if="safeUrl(item.productUrl)"
          class="textlink"
          @click="openExternal(item.productUrl)"
        >
          Страница товара в магазине ↗</button
        ><button
          class="textlink muted"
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
        <p class="sub">
          СДЭК ·
          {{
            pickup?.city || order.delivery?.city || "Выберите город на карте"
          }}
        </p>
        <CdekWidget
          v-if="canChangeDelivery(order)"
          :disabled="busy"
          @choose="(code) => (staged = code)" />
        <p v-else class="sub">
          Изменение доставки для этого заказа недоступно.
        </p>
        <p class="sub">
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
        <div class="card specs">
          <p>{{ order.delivery?.recipientName || "Не указан" }}</p>
          <p>{{ order.delivery?.phone || "Телефон не указан" }}</p>
        </div>
        <button class="textlink" @click="change('chat')">
          Уточнить данные у менеджера
        </button></template
      >
      <template v-else-if="view === 'chat'"
        ><div class="manager">
          <div class="avatar"><Icon name="user" /></div>
          <h1>Менеджер</h1>
          <p class="sub">Вопрос по вашему заказу</p>
        </div>
        <div class="card row">
          <span class="thumb"
            ><img
              v-if="safeUrl(order.items?.[0]?.imageUrl)"
              :src="order.items[0].imageUrl"
              alt="" /><Icon v-else name="box"
          /></span>
          <div class="grow">
            <small>Вопрос по заказу</small><b>{{ order.previewName }}</b>
          </div>
          <small class="link">{{ order.number }}</small>
        </div>
        <div class="caption">БЫСТРЫЙ ВОПРОС</div>
        <div class="questions">
          <button
            v-for="q in [
              'Можно другой цвет?',
              'Можно быстрее?',
              'Есть гарантия?',
            ]"
            :key="q"
            @click="app.chatDrafts[order.id] = q"
          >
            {{ q }}
          </button>
        </div>
        <OrderChat empty-prompt :order-id="order.id"
      /></template>
      <template v-else-if="view === 'checking'"
        ><div v-if="!elapsed && !outcome" class="spinner" />
        <h1 class="checking">
          {{
            elapsed
              ? "Оплата пока не подтверждена"
              : outcome
                ? "Платёж не завершён"
                : "Проверяем оплату"
          }}
        </h1>
        <p class="sub">
          {{
            elapsed
              ? "Проверьте статус позже. Не оплачивайте повторно, пока не выяснен результат."
              : outcome
                ? "Обновите статус перед повторной попыткой."
                : "Банк подтверждает платёж…"
          }}
        </p>
        <button v-if="elapsed || outcome" class="primary" @click="checkPayment">
          Проверить ещё раз</button
        ><button class="textlink" @click="change('checkout')">
          Вернуться к заказу
        </button></template
      >
      <template v-else-if="view === 'success'"
        ><p class="sub">Заказ {{ order.number }} оплачен</p>
        <h1 class="amount">
          {{ dateRange(order.expectedFrom, order.expectedTo) }}
        </h1>
        <p class="sub">ожидаемый срок доставки</p>
        <p class="status paid">
          <span>Оплачено</span
          >{{ money(order.payment.amount, order.payment.currency) }}
        </p>
        <div class="card row">
          <span class="thumb"
            ><img
              v-if="safeUrl(order.items?.[0]?.imageUrl)"
              :src="order.items[0].imageUrl"
              alt="" /><Icon v-else name="box"
          /></span>
          <div>
            <b>{{ order.previewName }}</b
            ><small>{{ order.number }} · {{ total }}</small>
          </div>
        </div>
        <div class="card row">
          <span class="icon"><Icon name="shield" /></span>
          <div>
            <b>Следите за этапами выполнения</b
            ><small>История заказа и отслеживание доступны в приложении</small>
          </div>
        </div>
        <div class="card row">
          <span class="icon"><Icon name="truck" /></span>
          <div>
            <b>{{ deliveryLabel }}</b
            ><small>{{ pickup?.addressFull || order.delivery?.address }}</small>
          </div>
        </div></template
      >
      <footer
        v-if="['checkout', 'product', 'pickup', 'success'].includes(view)"
      >
        <div class="actions">
          <button
            v-if="!nativeMain"
            class="primary"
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
            class="round"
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
    <div v-if="error" class="live-error" role="alert">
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
      ><p class="sub">
        Заказ остаётся вашим. Для передачи оплаты нужна защищённая ссылка.
      </p>
      <div class="preview">
        <strong>Оплата заказа {{ order.number }}</strong>
        <p>{{ order.previewName }} · {{ total }}</p>
      </div>
      <p>
        Оплата другим человеком пока недоступна. Уточните возможность у
        менеджера.
      </p>
      <button class="button primary" disabled>Выбрать чат</button
      ><button class="button" disabled>Скопировать ссылку</button></template
    >
    <template v-else-if="sheet === 'method'"
      ><p>Оплата всего заказа · {{ total }}</p>
      <p class="sub">
        Переход на защищённую страницу оплаты по ссылке сервера.
      </p>
      <label class="live-confirm"
        ><input v-model="checked" type="checkbox" />Получатель, состав и место
        получения указаны верно</label
      >
      <button class="button primary" :disabled="busy" @click="pay">
        Продолжить к оплате
      </button></template
    >
    <template v-else-if="sheet === 'recipient'"
      ><p>{{ order.delivery?.recipientName || "Имя не указано" }}</p>
      <p>{{ order.delivery?.phone || "Телефон не указан" }}</p>
      <p class="sub">Для изменения данных свяжитесь с менеджером.</p>
      <button
        class="button primary"
        @click="
          sheet = null;
          change('chat');
        "
      >
        Уточнить у менеджера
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
        class="button primary"
        @click="router.push({ path: route.path, query: { details: '1' } })"
      >
        История и отслеживание
      </button></template
    >
  </BottomSheet>
</template>
<style scoped src="./live-theme.css"></style>
