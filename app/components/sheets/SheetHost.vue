<script setup>
import DeliverySelector from "../orders/DeliverySelector.vue";
import { canChangeDelivery } from "~/services/delivery.js";
import PickupPoint from "../orders/PickupPoint.vue";
import PaymentPanel from "../orders/PaymentPanel.vue";
import ProductThumb from "../orders/ProductThumb.vue";
import { ref, computed, watch, onScopeDispose } from "vue";
import { useRouter } from "#imports";
import BottomSheet from "../ui/BottomSheet.vue";
import Icon from "../ui/Icon.vue";
import OrderRows from "../orders/OrderRows.vue";
import { useApp } from "../../stores/app.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
import { money, dateRange, dateLabel } from "../../services/adapters/order.js";
import { createRequestSender } from "../../services/requests.js";
import { copyText, openExternal } from "../../integrations/telegram/index.js";
import { calendarOrders, downloadCalendar } from "../../utils/calendar.js";
const app = useApp(),
  router = useRouter(),
  busy = ref(false),
  error = ref(""),
  success = ref(""),
  message = ref(""),
  category = ref("Получатель или телефон"),
  code = ref(""),
  name = ref(""),
  orders = ref([]),
  hasMoreOrders = ref(false),
  tracking = ref(null),
  link = ref(null),
  linkToken = ref(""),
  selected = ref([]),
  finished = ref(false);
const send = createRequestSender(service.createRequest);
const s = computed(() => app.sheet),
  order = computed(() => s.value?.order);
const titles = {
  payment: "Оплата",
  items: "Состав заказа",
  delivery: "Доставка",
  tracking: "Отслеживание",
  correction: "Ошибка в данных",
  choose: "По какому заказу?",
  bind: "Привязать заказ по коду",
  name: "Изменить имя",
  accounts: "Другой мессенджер",
  calendar: "В календарь телефона",
  about: "Как мы работаем",
  catalog: "Каталог",
  day: "Ожидаемые доставки",
};
const title = computed(() =>
  s.value?.type === "payment"
    ? `Оплата ${money(order.value?.total, order.value?.currency)}`
    : titles[s.value?.type] || "Информация",
);
const dirty = computed(
  () =>
    !success.value &&
    (!!message.value ||
      !!code.value ||
      (s.value?.type === "name" &&
        name.value !== (app.profile?.user?.displayName || ""))),
);
let generation = 0,
  controller;
onScopeDispose(() => {
  ++generation;
  controller?.abort();
});
watch(s, async (value) => {
  const g = ++generation;
  controller?.abort();
  controller = new AbortController();
  orders.value = [];
  hasMoreOrders.value = false;
  link.value = null;
  linkToken.value = "";
  busy.value = false;
  error.value = "";
  success.value = "";
  message.value = "";
  code.value = "";
  name.value = app.profile?.user?.displayName || "";
  tracking.value = null;
  finished.value = false;
  selected.value = [];
  if (!value) return;
  try {
    if (value.type === "choose") {
      busy.value = true;
      const p = await service.orders(
        { scope: "all", limit: 100, offset: 0 },
        controller.signal,
      );
      if (g === generation) {
        orders.value = p.items;
        hasMoreOrders.value = p.hasMore;
      }
    }
    if (value.type === "tracking") {
      busy.value = true;
      const t = await service.tracking(value.order.id, controller.signal);
      if (g === generation) tracking.value = t;
    }
  } catch (e) {
    if (g === generation && e.name !== "AbortError") error.value = e.message;
  } finally {
    if (g === generation) busy.value = false;
  }
});
async function run(fn) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  success.value = "";
  const g = generation;
  try {
    await fn(() => {
      if (g !== generation) throw new DOMException("Aborted", "AbortError");
    });
  } catch (e) {
    if (g === generation && e.name !== "AbortError") error.value = e.message;
  } finally {
    if (g === generation) busy.value = false;
  }
}
function close() {
  if (!busy.value) app.sheet = null;
}
function detail(o) {
  app.sheet = null;
  router.push({ path: "/orders/" + o.id, query: { details: "1" } });
}
function copy(value) {
  run(async (current) => {
    await copyText(value);
    current();
    success.value = "Скопировано";
  });
}
function external(url) {
  try {
    openExternal(url);
  } catch (e) {
    error.value = e.message;
  }
}
async function submitCorrection() {
  await run(async (current) => {
    const text = message.value.trim();
    if (!text) throw new Error("Опишите, что нужно проверить.");
    await send(order.value.id, "data_correction", `${category.value}: ${text}`);
    current();
    message.value = "";
    success.value = "Обращение сохранено. Данные заказа не изменены.";
  });
}
function moreOrders() {
  run(async (current) => {
    const p = await service.orders({
      scope: "all",
      limit: 100,
      offset: orders.value.length,
    });
    current();
    orders.value.push(...p.items);
    hasMoreOrders.value = p.hasMore;
  });
}
function choose(o) {
  app.selection = o;
  app.sheet = null;
}
function saveDelivery(body) {
  const context = s.value;
  run(async (current) => {
    try {
      const updated = await service.selectDelivery(
        context.order.id,
        body,
        controller.signal,
      );
      current();
      context.order = updated;
      context.onUpdated?.(updated);
      app.notify("Место получения сохранено");
    } catch (e) {
      // A failed response may follow a completed write. Read the revision before retrying.
      try {
        const fresh = await service.order(context.order.id, controller.signal);
        current();
        context.order = fresh;
        context.onUpdated?.(fresh);
      } catch {}
      throw e;
    }
  });
}
function exportCalendar() {
  run(async (current) => {
    const list = (s.value.orders || []).filter((o) =>
      selected.value.includes(o.id),
    );
    downloadCalendar(list);
    success.value =
      "Файл календаря подготовлен. Откройте его, чтобы добавить события.";
  });
}
function createLink() {
  run(async (current) => {
    const r = await service.createLink();
    current();
    link.value = r.request;
    linkToken.value = r.linkToken;
    finished.value = false;
  });
}
function acceptLink() {
  run(async (current) => {
    const token = code.value.trim();
    if (!token) throw new Error("Введите код из другого мессенджера.");
    const result = await service.acceptLink(token);
    current();
    code.value = "";
    link.value = result;
    linkToken.value = "";
    finished.value = true;
    success.value =
      "Код принят сервером. Подтвердите связь в исходном мессенджере.";
  });
}
function refreshLink() {
  run(async (current) => {
    const result = await service.link(link.value.id);
    current();
    link.value = result;
  });
}
function confirmLink() {
  run(async (current) => {
    const result = await service.confirmLink(
      link.value.id,
      link.value.candidate.identityId,
    );
    current();
    link.value = result;
    finished.value = true;
    linkToken.value = "";
    success.value = "Связь подтверждена сервером.";
  });
}
function cancelLink() {
  run(async (current) => {
    const result = await service.cancelLink(link.value.id);
    current();
    link.value = result;
    finished.value = true;
    linkToken.value = "";
    success.value = "Заявка отменена.";
  });
}
</script>
<template>
  <BottomSheet
    v-if="s"
    :key="s.type"
    :title="title"
    :variant="
      s.type === 'about' ? 'about' : ['payment', 'items', 'correction'].includes(s.type)
        ? 'reference'
        : undefined
    "
    swipe
    :dirty="dirty"
    :busy="busy"
    @close="close"
    ><p
      v-if="
        order && ['items', 'payment', 'delivery', 'tracking'].includes(s.type)
      "
      class="muted sheet-subtitle"
    >
      {{ s.type === "payment" ? "Заказ " + order.number + "." : order.number
      }}<template v-if="s.type === 'items'">
        · {{ order.itemCount ?? "—" }} позиции,
        {{ order.quantityCount ?? "—" }} шт. ·
        {{ money(order.total, order.currency) }}</template
      >
    </p>
    <PaymentPanel
      v-if="s.type === 'payment'"
      :order-id="order.id"
      @busy="busy = $event"
      @updated="s.onUpdated?.($event)"
    />
    <template v-else-if="s.type === 'items'"
      ><div class="card sheet-items">
        <p v-if="!order?.items">Состав не передан сервером.</p>
        <p v-else-if="!order.items.length">В заказе нет позиций.</p>
        <div v-for="i in order?.items" :key="i.id" class="row">
          <ProductThumb
            v-if="i.imageUrl"
            :name="i.name"
            :image-url="i.imageUrl"
          /><span v-else class="thumb delivery-icon"
            ><Icon name="phone"
          /></span>
          <div class="row-content">
            <strong>{{ i.name }}</strong
            ><small v-if="s.type === 'items'"
              >{{ i.quantity ?? "—" }} шт.
            </small>
          </div>
          <b>{{ money(i.lineAmount, order.currency) }}</b>
        </div>
        <div class="row delivery-item">
          <span class="thumb delivery-icon"><Icon name="truck" /></span>
          <div class="row-content">
            <strong
              >Доставка до
              {{ order?.delivery?.carrier || "получателя" }}</strong
            ><small>до пункта выдачи</small>
          </div>
          <b>{{ money(order?.deliveryAmount, order?.currency) }}</b>
        </div>
      </div>
      <button class="button primary" @click="detail(order)">
        Открыть заказ
      </button></template
    ><template v-else-if="s.type === 'delivery'">
      <DeliverySelector
        v-if="canChangeDelivery(order)"
        :order="order"
        :disabled="busy"
        @save="saveDelivery"
      />
      <div v-if="order.delivery" class="card">
        <div
          v-for="[label, key] in [
            ['Получатель', 'recipientName'],
            ['Телефон', 'phone'],
            ['Город', 'city'],
            ['Адрес', 'address'],
            ['Пункт выдачи', 'pickupName'],
            ['Код ПВЗ', 'pickupCode'],
            ['Способ', 'method'],
          ].filter(
            ([, key]) =>
              !order.delivery.pickupCode ||
              !['city', 'address', 'pickupName', 'pickupCode'].includes(key),
          )"
          :key="key"
          class="row"
        >
          <small>{{ label }}</small
          ><span>{{
            key === "method"
              ? {
                  cdek_pickup: "Пункт выдачи СДЭК",
                  ivanovo_office: "Офис MAJLIS в Иваново",
                }[order.delivery[key]] ||
                order.delivery[key] ||
                "Не указан"
              : order.delivery[key] || "Не указан"
          }}</span>
        </div>
      </div>
      <p v-else>Данные доставки пока не указаны.</p>
      <PickupPoint :order="order" />
      <button class="button" @click="app.open('tracking', { order })">
        Отслеживание</button
      ><button
        class="button primary"
        @click="app.open('correction', { order })"
      >
        Сообщить об ошибке
      </button></template
    ><template v-else-if="s.type === 'tracking'"
      ><div v-if="tracking?.available" class="card">
        <p>{{ tracking.carrier || "Доставка" }}</p>
        <p class="tracking-number">
          {{ tracking.number || "Номер отсутствует" }}
        </p>
        <button
          v-if="tracking.number"
          class="button"
          @click="copy(tracking.number)"
        >
          <Icon name="copy" />Скопировать номер</button
        ><button
          v-if="tracking.url"
          class="button primary"
          @click="external(tracking.url)"
        >
          Отследить на сайте перевозчика
        </button>
        <p v-else class="muted">Ссылка отслеживания пока недоступна.</p>
      </div>
      <p v-else-if="!busy && !error && tracking">
        Данные отслеживания пока недоступны.
      </p></template
    >
    <form
      v-else-if="s.type === 'correction'"
      @submit.prevent="submitCorrection"
    >
      <p class="muted sheet-subtitle">
        Заказ {{ order.number }}. Менеджер проверит и исправит.
      </p>
      <label
        v-for="c in [
          'Получатель или телефон',
          'Адрес или пункт выдачи',
          'Состав заказа',
          'Другое',
        ]"
        :key="c"
        class="choice"
        :class="{ selected: category === c }"
        ><input
          v-model="category"
          type="radio"
          name="correction-category"
          :value="c"
          :disabled="busy || !!success"
        />{{ c }}</label
      ><label class="field"
        ><span class="sr-only">Что не так?</span
        ><textarea
          v-model="message"
          maxlength="1900"
          placeholder="Что не так? Например: телефон +7 900…"
          rows="3"
          :disabled="busy || !!success"
        /></label
      ><button class="button primary" :disabled="busy || !!success">
        {{ busy ? "Сохраняем…" : "Отправить менеджеру" }}
      </button>
    </form>
    <template v-else-if="s.type === 'choose'"
      ><OrderRows :orders="orders" @select="choose" /><button
        v-if="hasMoreOrders"
        class="button"
        :disabled="busy"
        @click="moreOrders"
      >
        Показать ещё
      </button>
      <p v-if="!orders.length && !busy && !error">
        Нет заказов для обращения.
      </p></template
    >
    <template v-else-if="s.type === 'bind'">
      <p class="muted">
        Привязка по коду пока недоступна. Откройте персональную ссылку менеджера
        в Telegram.
      </p>
      <label class="field">Код<input disabled placeholder="Код заказа" /></label
      ><button class="button primary" disabled>Привязать</button>
    </template>
    <template v-else-if="s.type === 'name'">
      <p class="muted">Изменение имени пока не подключено.</p>
      <label class="field">Имя<input :value="name" disabled /></label
      ><button class="button primary" disabled>Сохранить</button>
    </template>
    <template v-else-if="s.type === 'accounts'"
      ><p>
        Создайте код и введите его в клиенте другого мессенджера. Затем
        проверьте кандидата и подтвердите связь здесь.
      </p>
      <form @submit.prevent="acceptLink">
        <label class="field"
          >Код из другого мессенджера<input
            v-model="code"
            :disabled="busy"
            autocomplete="off" /></label
        ><button class="button" :disabled="busy || !code.trim()">
          Принять код
        </button>
      </form>
      <button class="button primary" :disabled="busy" @click="createLink">
        {{ link ? "Создать новый код" : "Создать код" }}
      </button>
      <div v-if="link && !finished" class="card">
        <small
          >Действует до
          {{ new Date(link.expiresAt).toLocaleTimeString("ru-RU") }}</small
        ><button v-if="linkToken" class="row full" @click="copy(linkToken)">
          {{ linkToken }}<Icon name="copy" />
        </button>
        <p>Состояние: {{ link.status }}</p>
        <button class="button" :disabled="busy" @click="refreshLink">
          Проверить состояние
        </button>
        <div v-if="link.candidate">
          <h3>Проверьте аккаунт</h3>
          <p>
            {{ link.candidate.provider }} ·
            {{ link.candidate.displayName || link.candidate.username }}
          </p>
          <small>{{ link.candidate.identityId }}</small
          ><button
            class="button primary"
            :disabled="busy || Date.now() >= Date.parse(link.expiresAt)"
            @click="confirmLink"
          >
            Подтвердить этот аккаунт
          </button>
        </div>
        <button class="button" :disabled="busy" @click="cancelLink">
          Отменить заявку
        </button>
      </div></template
    ><template v-else-if="s.type === 'calendar'"
      ><p class="muted">Добавим ожидаемые даты. Сроки могут измениться.</p>
      <label
        v-for="o in calendarOrders(s.orders || [])"
        :key="o.id"
        class="choice"
        :class="{ selected: selected.includes(o.id) }"
        ><input v-model="selected" type="checkbox" :value="o.id" /><span
          >{{ o.previewName || o.number
          }}<small
            >ожидаем {{ dateRange(o.expectedFrom, o.expectedTo) }}</small
          ></span
        ></label
      >
      <p v-if="!calendarOrders(s.orders || []).length">
        Нет заказов с ожидаемыми датами.
      </p>
      <button
        class="button primary"
        :disabled="!selected.length"
        @click="exportCalendar"
      >
        Добавить
      </button></template
    ><template v-else-if="s.type === 'day'"
      ><p>{{ dateLabel(s.date) }}</p>
      <OrderRows :orders="s.orders" @select="detail" />
      <p v-if="!s.orders.length">
        На эту дату нет ожидаемых доставок.
      </p></template
    ><template v-else-if="s.type === 'about'"
      ><div class="card">
        <div
          v-for="[label, text] in [
            ['Заказ', 'Менеджер собирает состав и присылает ссылку.'],
            [
              'Оплата',
              'Условия и доступный способ оплаты уточните у менеджера.',
            ],
            ['Срок', 'Ожидаемые даты указаны в карточке заказа.'],
            ['Изменения', 'Сообщите менеджеру, что нужно изменить.'],
            ['Отмена', 'Порядок отмены и возврата уточните у менеджера.'],
          ]"
          :key="label"
          class="item"
        >
          <strong>{{ label }}</strong>
          <p class="muted">{{ text }}</p>
        </div>
      </div>
      <button class="button" @click="close">Понятно</button></template
    ><template v-else-if="s.type === 'catalog'"
      ><h3>{{ s.category }}</h3>
      <p>
        Каталог пока не подключён. Для подбора товара обратитесь к менеджеру.
      </p>
      <button
        class="button primary"
        @click="
          app.sheet = null;
          router.push('/manager');
        "
      >
        Обсудить с менеджером
      </button></template
    >
    <p v-if="busy" role="status" class="muted">Подождите…</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <button
      v-if="error && ['tracking', 'choose'].includes(s.type)"
      class="button"
      :disabled="busy"
      @click="app.open(s.type, { order: s.order })"
    >
      Попробовать снова
    </button>
    <p v-if="success" role="status" class="success">
      {{ success }}
    </p></BottomSheet
  >
</template>

<style scoped>
.sheet-subtitle {
  font-size: 13px;
  color: #9394a3;
  line-height: 1.4;
  margin: 6px 0 17px;
}
.sheet-items {
  margin: 16px 0;
  padding: 0 14px;
  border-radius: 24px;
  background: #0b0d1d66;
}
.sheet-items .row {
  padding: 12px 0;
  gap: 12px;
  min-height: 69px;
  border-bottom: 1px solid #ffffff14;
}
.sheet-items .row:last-child {
  border: 0;
}
.sheet-items .thumb {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  background: #ffffff13;
}
.sheet-items strong {
  font-size: 16px;
  font-weight: 500;
  line-height: 1.3;
}
.sheet-items small {
  font-size: 13px;
  color: #9394a3;
  margin-top: 4px;
}
.sheet-items b {
  font: 500 16px/1.2 var(--heading);
  letter-spacing: -0.05em;
  flex-shrink: 0;
}
.delivery-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #b7b7c5;
  flex-shrink: 0;
}
form .choice {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  min-height: 53px;
  margin: 8px 0;
  background: #ffffff14;
  border: 1.5px solid transparent;
  border-radius: 28px;
  font-size: 16px;
}
form .choice.selected {
  border-color: white;
}
form .choice input {
  appearance: none;
  flex-shrink: 0;
  margin: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid #858696;
  background: transparent;
}
form .choice input:checked {
  border: 6px solid white;
  background: #222437;
}
form .field {
  margin: 14px 0 16px;
}
form textarea {
  border: 0;
  border-radius: 26px;
  min-height: 85px;
  background: #ffffff14;
  padding: 14px 15px;
  font: 16px/1.4 var(--font);
  resize: vertical;
}
form .button.primary,
.sheet-items + .button.primary {
  min-height: 56px;
  font-size: 17px;
  font-weight: 600;
}
</style>
<style scoped>
form .choice.selected {
  box-shadow: none !important;
}
form textarea {
  height: 82px;
  min-height: 82px;
  margin-top: 0;
}
form .button.primary {
  margin: 0;
}
</style>
<style scoped>
.sheet-subtitle {
  margin-bottom: 13px;
}
.sheet-items .row {
  min-height: 65px;
  padding-block: 10px;
}
.sheet-items + .button.primary {
  margin-bottom: 0;
}
form .choice {
  min-height: 51px;
  padding-block: 12px;
}
form .field {
  margin: 8px 0;
}
</style>
<style scoped>
form textarea {
  resize: none;
}
form textarea:placeholder-shown {
  white-space: nowrap;
  overflow-x: hidden;
  text-overflow: ellipsis;
}
</style>
