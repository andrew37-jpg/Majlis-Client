<script setup>
import ProductThumb from "../orders/ProductThumb.vue";
import { ref, computed, watch } from "vue";
import { useRouter } from "vue-router";
import BottomSheet from "../ui/BottomSheet.vue";
import Icon from "../ui/Icon.vue";
import OrderRows from "../orders/OrderRows.vue";
import { useApp } from "../../stores/app.js";
import { service } from "../../services/index.js";
import { money, dateRange, dateLabel } from "../../services/adapters/order.js";
import { fixtures } from "../../services/mock/index.js";
import { createRequestSender } from "../../services/requests.js";
import { copyText, openExternal } from "../../integrations/telegram/index.js";
import { downloadCalendar } from "../../utils/calendar.js";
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
  bind: "Привязать заказ",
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
let generation = 0;
watch(s, async (value) => {
  const g = ++generation;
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
      const p = await service.orders({ scope: "all", limit: 100, offset: 0 });
      if (g === generation) {
        orders.value = p.items;
        hasMoreOrders.value = p.hasMore;
      }
    }
    if (value.type === "tracking") {
      busy.value = true;
      const t = await service.tracking(value.order.id);
      if (g === generation) tracking.value = t;
    }
  } catch (e) {
    if (g === generation) error.value = e.message;
  } finally {
    if (g === generation) busy.value = false;
  }
});
async function run(fn) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  success.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
function close() {
  if (!busy.value) app.sheet = null;
}
function detail(o) {
  app.sheet = null;
  router.push("/orders/" + o.id);
}
function copy(value) {
  run(async () => {
    await copyText(value);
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
  await run(async () => {
    const text = message.value.trim();
    if (!text) throw new Error("Опишите, что нужно проверить.");
    await send(order.value.id, "data_correction", `${category.value}: ${text}`);
    message.value = "";
    success.value = app.isMock
      ? "Демонстрация: обращение сохранено."
      : "Обращение сохранено. Данные заказа не изменены.";
  });
}
function bind() {
  run(async () => {
    if (!code.value.trim()) throw new Error("Введите код из ссылки.");
    if (!app.isMock) {
      app.unavailable();
      return;
    }
    const match = /^DEMO0([1-7])$/i.exec(code.value.trim());
    if (!match)
      throw new Error("Код не найден. Для демонстрации: DEMO01–DEMO07.");
    code.value = "";
    detail(fixtures[Number(match[1]) - 1]);
  });
}
function rename() {
  run(async () => {
    if (!name.value.trim() || name.value.trim().length > 80)
      throw new Error("Введите имя до 80 символов.");
    if (!app.isMock) {
      app.unavailable();
      return;
    }
    app.profile = await service.rename(name.value.trim());
    success.value = "Имя изменено в демонстрации.";
  });
}
function payment(state) {
  if (!app.isMock) {
    app.unavailable();
    return;
  }
  app.sheet = null;
  router.push("/result/" + state);
}
function moreOrders() {
  run(async () => {
    const p = await service.orders({
      scope: "all",
      limit: 100,
      offset: orders.value.length,
    });
    orders.value.push(...p.items);
    hasMoreOrders.value = p.hasMore;
  });
}
function choose(o) {
  app.selection = o;
  app.sheet = null;
}
function exportCalendar() {
  run(async () => {
    const list = (s.value.orders || []).filter((o) =>
      selected.value.includes(o.id),
    );
    downloadCalendar(list);
    success.value =
      "Файл календаря подготовлен. Откройте его, чтобы добавить события.";
  });
}
function createLink() {
  run(async () => {
    const r = await service.createLink();
    link.value = r.request;
    linkToken.value = r.linkToken;
    finished.value = false;
  });
}
function refreshLink() {
  run(async () => {
    link.value = await service.link(link.value.id);
  });
}
function confirmLink() {
  run(async () => {
    link.value = await service.confirmLink(
      link.value.id,
      link.value.candidate.identityId,
    );
    finished.value = true;
    linkToken.value = "";
    success.value = "Связь подтверждена сервером.";
    if (app.isMock) success.value = "Связь подтверждена в демонстрации.";
  });
}
function cancelLink() {
  run(async () => {
    link.value = await service.cancelLink(link.value.id);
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
    :dirty="dirty || busy"
    @close="close"
    ><p
      v-if="
        order &&
        ['items', 'payment', 'delivery', 'tracking', 'correction'].includes(
          s.type,
        )
      "
      class="muted"
    >
      {{ order.number
      }}<template v-if="s.type === 'items'">
        · {{ order.itemCount }} позиции, {{ order.quantityCount }} шт. ·
        {{ money(order.total, order.currency) }}</template
      >
    </p>
    <template v-if="['items', 'payment'].includes(s.type)"
      ><div class="card sheet-items">
        <div v-for="i in order?.items" :key="i.id" class="row">
          <ProductThumb
            v-if="s.type === 'items'"
            :name="i.name"
            :demo="app.isMock"
          />
          <div class="row-content">
            <strong>{{ i.name }}</strong
            ><small v-if="s.type === 'items'"
              >{{ i.quantity }} шт.
              {{
                Object.entries(i.attributes || {})
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")
              }}</small
            ><button
              v-if="i.productUrl"
              class="text-button accent"
              @click="external(i.productUrl)"
            >
              Товар в магазине ↗
            </button>
          </div>
          <b>{{ money(i.lineAmount, order.currency) }}</b>
        </div>
        <div class="row">
          <span>Доставка до {{ order?.delivery?.carrier || "получателя" }}</span
          ><b>{{ money(order?.deliveryAmount, order?.currency) }}</b>
        </div>
      </div>
      <template v-if="s.type === 'payment'"
        ><p>
          {{
            app.isMock
              ? "Демонстрация оплаты: деньги не списываются."
              : "Оплата сейчас недоступна. Попробуйте позже."
          }}
        </p>
        <div v-if="!app.isMock" class="card">
          <p>Статус: {{ order.paymentLabel || order.paymentStatus }}</p>
          <p>Внесено: {{ money(order.paid, order.currency) }}</p>
          <p>Возвращено: {{ money(order.refunded, order.currency) }}</p>
          <p>После возвратов: {{ money(order.netPaid, order.currency) }}</p>
        </div>
        <button class="button primary" @click="payment('checking')">
          Перейти к оплате</button
        ><template v-if="app.isMock"
          ><button class="text-button correction" @click="payment('failed')">
            Тест: банк отказал
          </button></template
        ></template
      ><button v-else class="button primary" @click="detail(order)">
        Открыть заказ
      </button></template
    ><template v-else-if="s.type === 'delivery'"
      ><div v-if="order.delivery" class="card">
        <div
          v-for="[label, key] in [
            ['Получатель', 'recipientName'],
            ['Телефон', 'phone'],
            ['Город', 'city'],
            ['Адрес', 'address'],
            ['Пункт выдачи', 'pickupName'],
            ['Код получения', 'pickupCode'],
            ['Способ', 'deliveryType'],
          ]"
          :key="key"
          class="row"
        >
          <small>{{ label }}</small
          ><span>{{ order.delivery[key] || "Не указан" }}</span>
        </div>
      </div>
      <p v-else>Данные доставки пока не указаны.</p>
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
      <p v-else-if="!busy">Данные отслеживания пока недоступны.</p></template
    >
    <form
      v-else-if="s.type === 'correction'"
      @submit.prevent="submitCorrection"
    >
      <p class="muted">Сообщите, какие данные нужно проверить.</p>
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
        ><input v-model="category" type="radio" :value="c" />{{ c }}</label
      ><label class="field"
        ><span class="sr-only">Что не так?</span
        ><textarea
          v-model="message"
          maxlength="1900"
          placeholder="Что не так? Например: телефон +7 900…"
          rows="3"
          :disabled="busy"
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
      <p v-if="!orders.length && !busy">Нет заказов для обращения.</p></template
    >
    <form v-else-if="s.type === 'bind'" @submit.prevent="bind">
      <p class="muted">
        Введите код из ссылки менеджера.<template v-if="app.isMock">
          Для демонстрации: DEMO01–DEMO07.</template
        >
      </p>
      <label class="field"
        >Код<input
          v-model="code"
          autocomplete="off"
          maxlength="100"
          placeholder="Код заказа" /></label
      ><button class="button primary" :disabled="busy">Привязать</button>
    </form>
    <form v-else-if="s.type === 'name'" @submit.prevent="rename">
      <label class="field"
        >Имя<input
          v-model="name"
          maxlength="80"
          autocomplete="given-name" /></label
      ><button class="button primary" :disabled="busy">Сохранить</button>
    </form>
    <template v-else-if="s.type === 'accounts'"
      ><p>
        Создайте код и введите его в клиенте другого мессенджера. Затем
        проверьте кандидата и подтвердите связь здесь.
      </p>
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
          Проверить состояние</button
        ><button
          v-if="app.isMock && !link.candidate"
          class="button"
          @click="link = service.simulateCandidate(link.id)"
        >
          Демо: кандидат из MAX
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
        v-for="o in (s.orders || []).filter((o) => o.expectedFrom)"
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
      <p v-if="!(s.orders || []).some((o) => o.expectedFrom)">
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
        Демонстрационная категория. Для подбора товара обратитесь к менеджеру.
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
    <p v-if="success" role="status" class="success">
      {{ success }}
    </p></BottomSheet
  >
</template>
