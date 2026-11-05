<script setup lang="ts">
import AvitoRecipientForm from "./AvitoRecipientForm.vue";
import { supplyDateLabel } from "~/services/order-dates.ts";
import AvitoItemSummary from "~/components/checkout/AvitoItemSummary.vue";
import UiActionRow from "~/components/ui/UiActionRow.vue";
import UiButton from "~/components/ui/UiButton.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type {
  CheckoutExperience,
  CheckoutActions,
  Accessory,
  LegalRow,
} from "~/types/checkout";
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { errorInfo } from "~/utils/errors";
import {
  computed,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
} from "vue";
import { requiresDeliveryChoice } from "../../services/delivery.ts";
import Icon from "../ui/Icon.vue";
import BottomSheet from "../ui/BottomSheet.vue";
import ProductImage from "../orders/ProductImage.vue";
import CdekWidget from "../orders/CdekWidget.vue";
import DeliverySelector from "../orders/DeliverySelector.vue";
import {
  deliveryTitle,
  deliveryMode,
} from "../../services/delivery-selection.ts";
import { money, dateRange } from "../../services/adapters/order.ts";
import {
  copyText,
  openExternal,
  safeUrl,
} from "../../integrations/telegram/index.ts";
const props = defineProps({
  manualCheck: Boolean,
  checkingBusy: Boolean,
  requestError: { type: String, default: "" },
  order: { type: Object as PropType<Order>, required: true },
  experience: {
    type: Object as PropType<CheckoutExperience>,
    default: () => ({}),
  },
  actions: { type: Object as PropType<CheckoutActions>, default: () => ({}) },
  status: { type: String, default: "checkout" },
  initialView: { type: String, default: "checkout" },
  initialSheet: String,
  initialSearch: { type: String, default: "" },
  initialPoint: String,
  initialPhone: String,
  initialMessages: {
    type: Array as PropType<{ text: string; answer?: string }[]>,
    default: () => [],
  },
  initialToast: Object as PropType<Accessory | { name: string; price?: never }>,
});
const emit = defineEmits<{
  manager: [];
  done: [];
  pay: [];
  delivery: [code: string];
  check: [];
}>();
const page = ref(props.initialView),
  sheet = ref(props.initialSheet || ""),
  query = ref(props.initialSearch),
  point = ref(props.initialPoint || ""),
  method = ref("sbp"),
  pending = ref(false),
  error = ref(""),
  phoneError = ref(""),
  toast = ref<Accessory | { name: string; price?: never } | null>(
    props.initialToast || null,
  ),
  draft = ref(""),
  messages = ref(props.initialMessages),
  accessory = ref(props.experience.accessories?.[0]),
  legal = ref<LegalRow | null>(null);
const recipient = ref(props.order.delivery?.recipientName || ""),
  phone = ref(props.initialPhone ?? props.order.delivery?.phone ?? "");
const originalRecipient = ref(recipient.value),
  originalPhone = ref(phone.value);
const busy = computed(() => pending.value || props.checkingBusy);
const displayError = computed(() => error.value || props.requestError);
const total = computed(() => money(props.order.total, props.order.currency));
const mainItem = computed(() => props.order.items?.[0] || {});
const addons = computed(() => props.order.items?.slice(1) || []);
const count = computed(() => props.order.items?.length || 0);
const points = computed(() => props.experience.points || []);
const filtered = computed(() =>
  points.value.filter((p) =>
    `${p.address} ${p.metro}`
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
);
const selected = computed(() =>
  points.value.find((p) => p.code === point.value),
);
const savedPoint = computed(() =>
  points.value.find((p) => p.code === props.order.delivery?.pickupCode),
);
const dirty = computed(
  () =>
    sheet.value === "recipient" &&
    (recipient.value !== originalRecipient.value ||
      phone.value !== originalPhone.value),
);
const current = computed(() =>
  ["checking", "success"].includes(props.status) ? props.status : page.value,
);
const dates = computed(
  () => props.experience.dateLabel || supplyDateLabel(props.order),
);
const titles = computed(
  () =>
    (
      ({
        recipient: "Получатель",
        after: "Как поедет заказ",
        terms: "Условия заказа",
        method: `Оплата ${total.value}`,
        payfor: "Оплатить может другой",
        legal: legal.value?.title || "",
      }) as Record<string, string>
    )[sheet.value] || "",
);
let toastTimer: ReturnType<typeof setTimeout> | undefined,
  scroll = 0;
async function go(next: string) {
  error.value = "";
  if (page.value === "checkout") scroll = window.scrollY;
  page.value = next;
  await nextTick();
  window.scrollTo(0, next === "checkout" ? scroll : 0);
}
function show(name: string) {
  error.value = "";
  if (name === "recipient") {
    recipient.value = props.order.delivery?.recipientName || "";
    phone.value = props.order.delivery?.phone || "";
    originalRecipient.value = recipient.value;
    originalPhone.value = phone.value;
    phoneError.value = "";
  }
  sheet.value = name;
}
function close() {
  sheet.value = "";
  error.value = "";
}
async function run(fn: () => Promise<unknown>) {
  if (busy.value) return;
  pending.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value =
      errorInfo(e).message ||
      "Не удалось выполнить действие. Повторите попытку.";
  } finally {
    pending.value = false;
  }
}
function isAdded(a: { id?: string }) {
  return addons.value.some((i) => i.id === a.id);
}
async function toggle(a: Accessory | undefined) {
  if (!a) return;
  if (!props.actions.accessory) {
    error.value = "Изменение состава пока недоступно. Обратитесь к менеджеру.";
    return;
  }
  const remove = isAdded(a);
  await run(async () => {
    await props.actions.accessory!(a, !remove);
    close();
    toast.value = remove ? null : a;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.value = null), 5000);
  });
}
async function saveRecipient() {
  phoneError.value = "";
  if (!/^7\d{10}$/.test(phone.value.replace(/\D/g, ""))) {
    phoneError.value = "В номере не хватает цифр: нужно 11, начиная с 7";
    return;
  }
  if (recipient.value.trim().split(/\s+/).length < 2) {
    error.value = "Укажите фамилию и имя получателя.";
    return;
  }
  await run(async () => {
    if (!props.actions.recipient)
      throw new Error(
        "Изменение получателя пока недоступно. Обратитесь к менеджеру.",
      );
    await props.actions.recipient({
      recipientName: recipient.value.trim(),
      phone: phone.value,
    });
    close();
  });
}
async function savePoint() {
  if (!point.value) return;
  await run(async () => {
    if (props.actions.pickup)
      await props.actions.pickup(selected.value || { code: point.value });
    else emit("delivery", point.value);
    await go("checkout");
  });
}
function startPay() {
  if (busy.value) return;
  if (
    !props.order.delivery?.recipientName?.trim() ||
    !props.order.delivery?.phone?.trim()
  ) {
    show("recipient");
    return;
  }
  if (requiresDeliveryChoice(props.order)) {
    point.value = "";
    go("pickup");
    return;
  }
  show("method");
}
async function pay() {
  await run(async () => {
    if (props.actions.payment) {
      close();
      await props.actions.payment(method.value);
    } else {
      close();
      emit("pay");
    }
  });
}
function manager() {
  if (props.actions.question) go("chat");
  else emit("manager");
}
async function send(text = draft.value) {
  const content = text.trim();
  if (!content) return;
  await run(async () => {
    const answer = await props.actions.question!(content);
    messages.value.push({ text: content, answer });
    draft.value = "";
  });
}
async function share(copy = false) {
  await run(async () => {
    if (!props.actions.share)
      throw new Error("Ссылка для оплаты другим человеком пока недоступна.");
    const url = await props.actions.share(copy);
    if (copy && url) {
      await copyText(url);
      toast.value = { name: "Ссылка скопирована" };
    }
  });
}
function openLegal(row: LegalRow) {
  if (row.url && safeUrl(row.url)) openExternal(row.url);
  else {
    legal.value = row;
    sheet.value = "legal";
  }
}
function back(e?: Event) {
  if (sheet.value) {
    e?.preventDefault();
    window.dispatchEvent(new Event("majlis:close-sheet"));
  } else if (page.value !== "checkout") {
    e?.preventDefault();
    go("checkout");
  }
}
watch(query, () => {
  point.value = "";
});
watch(
  () => props.status,
  (status, previous) => {
    if (status === "recipient") {
      page.value = "checkout";
      show("recipient");
    } else {
      if (previous !== undefined) close();
      if (status === "pickup") {
        point.value = props.order.delivery?.pickupCode || "";
        page.value = "pickup";
      } else if (
        status === "checkout" &&
        ["recipient", "pickup"].includes(previous || "")
      ) {
        page.value = "checkout";
      }
    }
    if (previous !== undefined && typeof window !== "undefined")
      window.scrollTo(0, 0);
  },
  { immediate: true },
);
onMounted(() => {
  window.addEventListener("majlis:checkout-back", back);
  if (
    props.initialPhone &&
    !/^7\d{10}$/.test(props.initialPhone.replace(/\D/g, ""))
  )
    phoneError.value = "В номере не хватает цифр: нужно 11, начиная с 7";
});
onBeforeUnmount(() => {
  clearTimeout(toastTimer);
  window.removeEventListener("majlis:checkout-back", back);
});
</script>
<template>
  <div class="avito" :data-avito-view="current">
    <div class="avito-content" :inert="!!sheet">
      <button
        v-if="!['checkout', 'checking', 'success'].includes(current)"
        class="av-back"
        @click="go('checkout')"
      >
        ‹ Назад
      </button>
      <template v-if="current === 'checkout'">
        <div class="av-source">
          {{ experience.sourceLabel || "Заказ с Авито" }}
          <button class="av-code" @click="run(() => copyText(order.number))">
            {{ order.number }} <Icon name="copy" />
          </button>
        </div>
        <h1 class="av-total">{{ total.replace(/\s*₽$/, "") }} <em>₽</em></h1>
        <p class="av-estimate">привезём {{ dates }}, считаем со дня оплаты</p>
        <div class="av-status">
          <span>Ждёт оплаты</span>
          <p v-if="experience.priceLabel">
            цена действует до {{ experience.priceLabel }}
          </p>
        </div>
        <div class="av-caption">
          СОСТАВ
          <span
            >{{ count }}
            {{ count === 1 ? "ТОВАР" : count < 5 ? "ТОВАРА" : "ТОВАРОВ" }}</span
          >
        </div>
        <div class="av-card av-items">
          <div v-for="(item, i) in order.items" :key="item.id" class="av-row">
            <AvitoItemSummary
              :item="item"
              :i="i"
              @open="
                i === 0
                  ? go('product')
                  : ((accessory = experience.accessories?.find(
                      (a) => a.id === item.id,
                    )),
                    accessory ? show('accessory') : manager())
              "
            />
            <strong>{{ money(item.lineAmount, order.currency) }}</strong
            ><button
              v-if="i"
              class="av-remove"
              :disabled="busy || !actions.accessory"
              :aria-label="`Удалить ${item.name}`"
              @click="
                toggle(experience.accessories?.find((a) => a.id === item.id))
              "
            >
              <Icon name="close" />
            </button>
          </div>
        </div>
        <template v-if="experience.accessories?.length"
          ><div class="av-caption">
            ПОДОЙДЁТ К IPHONE <span>В ТОЙ ЖЕ ПОСЫЛКЕ</span>
          </div>
          <div class="av-accessories">
            <article
              v-for="a in experience.accessories"
              :key="a.id"
              :class="{ added: isAdded(a) }"
            >
              <button
                class="av-accessory-info"
                :aria-label="`Подробнее: ${a.name}`"
                @click="
                  accessory = a;
                  show('accessory');
                "
              >
                <span class="av-accessory-image"><Icon :name="a.icon" /></span
                ><b>{{ a.name }}</b
                ><strong>{{ money(a.price, order.currency) }}</strong></button
              ><button
                class="av-add"
                :class="{ added: isAdded(a) }"
                :disabled="busy"
                :aria-label="`${isAdded(a) ? 'Удалить' : 'Добавить'} ${a.name}`"
                @click="toggle(a)"
              >
                <Icon :name="isAdded(a) ? 'check' : 'plus'" />
              </button>
            </article>
          </div>
        </template>
        <div class="av-caption">
          ПРОВЕРЬТЕ ДАННЫЕ <span>ЗАПИСАЛИ ИЗ ПЕРЕПИСКИ</span>
        </div>
        <div class="av-card">
          <UiActionRow class="av-row" @click="show('recipient')">
            <span class="av-thumb"><Icon name="user" /></span
            ><span class="av-grow"
              ><b>{{
                experience.recipientShort ||
                order.delivery?.recipientName ||
                "Укажите получателя"
              }}</b
              ><small>{{ order.delivery?.phone }}</small></span
            ><Icon name="arrow" />
          </UiActionRow>
          <UiActionRow
            class="av-row"
            @click="
              point = order.delivery?.pickupCode || '';
              go('pickup');
            "
          >
            <span class="av-thumb"><Icon name="pin" /></span
            ><span class="av-grow"
              ><b :class="{ link: !order.delivery?.pickupCode }">{{
                deliveryTitle(order, savedPoint?.address)
              }}</b
              ><small>{{
                order.delivery?.pickupCode
                  ? [
                      order.delivery?.city || experience.city,
                      experience.storageDays
                        ? `хранение ${experience.storageDays} дней`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : order.delivery?.city || ""
              }}</small></span
            ><Icon name="arrow" />
          </UiActionRow>
        </div>
        <button class="av-card av-row av-after" @click="show('after')">
          <span class="av-thumb"><Icon name="shield" /></span
          ><span class="av-grow"
            ><b>Что будет после оплаты</b
            ><small>{{
              experience.afterText || "Этапы выполнения заказа"
            }}</small></span
          ><Icon name="arrow" />
        </button>
        <button class="av-text" @click="manager">Вопрос менеджеру</button>
      </template>
      <template v-else-if="current === 'pickup'">
        <h1 class="av-title">Получение заказа</h1>
        <DeliverySelector
          v-if="actions.delivery"
          :order="order"
          :disabled="busy"
          @save="
            (body) =>
              run(async () => {
                await actions.delivery!(body);
                await go('checkout');
              })
          "
        />
        <template v-else>
          <p class="av-sub">
            СДЭК,
            {{ order.delivery?.city || experience.city || "город не указан"
            }}<template v-if="experience.storageDays">
              · заказ хранится {{ experience.storageDays }} дней</template
            >
          </p>
          <template v-if="experience.mapImage"
            ><div
              class="av-map"
              :style="{ backgroundImage: `url(${experience.mapImage})` }"
            >
              <button
                v-for="p in points.slice(0, 4)"
                :key="p.code"
                :style="{ left: p.x + '%', top: p.y + '%' }"
                :aria-label="`На карте: ${p.address}`"
                :class="{ chosen: point === p.code }"
                @click="point = p.code"
              >
                <span v-if="point === p.code"
                  >СДЭК · {{ p.address!.split(",")[0] }}</span
                ></button
              ><small>© OpenStreetMap</small>
            </div>
            <label class="av-search"
              ><Icon name="search" /><input
                v-model="query"
                placeholder="Улица или метро"
                aria-label="Улица или метро"
            /></label>
            <div class="av-caption">ПУНКТЫ РЯДОМ</div>
            <div class="av-card av-points">
              <UiActionRow
                v-for="p in filtered"
                :key="p.code"
                class="av-row"
                :aria-pressed="point === p.code"
                @click="point = p.code"
              >
                <span class="av-thumb"><Icon name="pin" /></span
                ><span class="av-grow"
                  ><b>{{ p.address }}</b
                  ><small>м. {{ p.metro }} · {{ p.hours }}</small></span
                ><span
                  class="av-radio"
                  :class="{ selected: point === p.code }"
                />
              </UiActionRow>
              <p v-if="!filtered.length" class="av-empty">
                Ничего не нашли. Попробуйте улицу или станцию метро.
              </p>
            </div> </template
          ><CdekWidget v-else @choose="(code) => (point = code)"
        /></template>
      </template>
      <template v-else-if="current === 'product'">
        <div class="av-product-image">
          <ProductImage
            :image-url="experience.productImage || mainItem.imageUrl"
            :name="mainItem.name"
          />
        </div>
        <h1 class="av-title product-title">{{ mainItem.name }}</h1>
        <div class="av-pills">
          <span
            v-for="v in Object.values(mainItem.attributes || {}).slice(0, 2)"
            :key="v"
            >{{ v }}</span
          ><span>{{ mainItem.quantity }} шт.</span>
        </div>
        <h2 class="av-price">
          {{ money(mainItem.lineAmount, order.currency) }}
        </h2>
        <div class="av-caption">ХАРАКТЕРИСТИКИ</div>
        <div class="av-card av-specs">
          <div
            v-for="(value, key) in experience.specs || mainItem.attributes"
            :key="key"
          >
            <span>{{ key }}</span
            ><b>{{ value }}</b>
          </div>
        </div>
        <p v-if="experience.productNote" class="av-assurance">
          <Icon name="shield" />{{ experience.productNote }}
        </p>
        <button
          v-if="mainItem.productUrl || experience.showProductLink"
          class="av-text"
          @click="
            mainItem.productUrl
              ? openExternal(mainItem.productUrl)
              : openLegal({
                  title: 'Страница товара в магазине',
                  text: 'Адрес страницы магазина не предоставлен. Запросите ссылку у менеджера.',
                })
          "
        >
          Страница товара в магазине</button
        ><button class="av-text muted" @click="manager">
          Нужен другой цвет или память? Спросить менеджера
        </button>
      </template>
      <template v-else-if="current === 'chat'">
        <div class="av-manager">
          <span class="av-avatar"
            >{{ experience.manager?.name?.[0] || "А"
            }}<i v-if="experience.manager?.online"
          /></span>
          <h1 class="av-title">{{ experience.manager?.name || "Менеджер" }}</h1>
          <p class="av-sub">{{ experience.manager?.description }}</p>
        </div>
        <div class="av-card av-row">
          <span class="av-thumb white"
            ><ProductImage
              :image-url="mainItem.imageUrl"
              :name="mainItem.name" /></span
          ><span class="av-grow"
            ><small>Вопрос по заказу</small><b>{{ mainItem.name }}</b></span
          ><small class="link">{{ order.number }}</small>
        </div>
        <div class="av-caption">БЫСТРЫЙ ВОПРОС</div>
        <div class="av-questions">
          <button
            v-for="q in [
              'Можно другой цвет?',
              'Можно быстрее?',
              'Есть гарантия?',
            ]"
            :key="q"
            :disabled="busy"
            @click="send(q)"
          >
            {{ q }}
          </button>
        </div>
        <div class="av-caption">ИЛИ СВОЙ</div>
        <textarea
          v-model="draft"
          class="av-message"
          placeholder="Например: успеете до 15 ноября?"
          aria-label="Ваш вопрос"
        />
        <div v-for="(m, i) in messages" :key="i" class="av-conversation">
          <div class="av-sent">
            {{ m.text }}<small>{{ order.number }} · сейчас</small>
          </div>
          <div v-if="m.answer" class="av-answer">
            {{ m.answer }}<small>{{ experience.manager?.name }}</small>
          </div>
        </div>
      </template>
      <template v-else-if="current === 'checking'"
        ><div v-if="!manualCheck || checkingBusy" class="av-spinner" />
        <h1 class="av-status-title">
          {{
            manualCheck && !checkingBusy
              ? "Оплата пока не подтверждена"
              : "Проверяем оплату"
          }}
        </h1>
        <p class="av-sub">
          {{
            manualCheck && !checkingBusy
              ? "Нажмите кнопку, чтобы проверить актуальный статус."
              : "Банк подтверждает платёж…"
          }}
        </p>
        <UiButton
          v-if="manualCheck"
          class="av-primary"
          :disabled="checkingBusy"
          @click="emit('check')"
        >
          Проверить статус оплаты
        </UiButton></template
      >
      <template v-else-if="current === 'success'"
        ><p class="av-sub">Заказ {{ order.number }} оплачен</p>
        <h1 class="av-success-date">
          {{ (experience.shortDate || dates).split(" ")[0] }}
          <em>{{
            (experience.shortDate || dates).split(" ").slice(1).join(" ")
          }}</em>
        </h1>
        <p class="av-estimate">ожидаемое поступление в Москву</p>
        <div class="av-status paid">
          <span>Оплачено</span>
          <p>{{ total }}</p>
        </div>
        <button
          class="av-card av-row"
          @click="
            go('product');
            emit('done');
          "
        >
          <span class="av-thumb white"
            ><ProductImage
              :image-url="mainItem.imageUrl"
              :name="mainItem.name" /></span
          ><span class="av-grow"
            ><b
              >{{ mainItem.name
              }}{{ addons.length ? ` и ещё ${addons.length}` : "" }}</b
            ><small>{{ order.number }} · {{ total }}</small></span
          >
        </button>
        <div v-if="experience.successManager" class="av-card av-row">
          <span class="av-avatar small">А<i /></span
          ><span class="av-grow"
            ><b>{{ experience.successManager }}</b
            ><small>в ближайшие 1–3 дня, сообщим в Telegram</small></span
          >
        </div>
        <div class="av-card av-row">
          <span class="av-thumb"><Icon name="pin" /></span
          ><span class="av-grow"
            ><b
              >СДЭК ·
              {{
                savedPoint?.address ||
                order.delivery?.address ||
                order.delivery?.pickupCode
              }}</b
            ><small v-if="experience.successDelivery">{{
              experience.successDelivery
            }}</small></span
          >
        </div></template
      >
      <UiInlineError
        v-if="displayError && !sheet"
        class="av-error"
        role="alert"
        >{{ displayError }}</UiInlineError
      >
      <footer v-if="current !== 'checking'" class="av-footer">
        <template v-if="['checkout', 'product'].includes(current)"
          ><div class="av-pay-row">
            <UiButton class="av-primary" :disabled="busy" @click="startPay">
              Оплатить {{ total }}</UiButton
            ><button
              class="av-share"
              aria-label="Оплатить может другой"
              @click="show('payfor')"
            >
              <Icon name="send" />
            </button>
          </div>
          <button class="av-terms-link" @click="show('terms')">
            Нажимая «Оплатить», вы соглашаетесь с <span>условиями</span>
          </button></template
        ><UiButton
          v-else-if="current === 'pickup' && !actions.delivery"
          class="av-primary"
          :disabled="!point || busy"
          @click="savePoint"
        >
          {{
            point ? `Выбрать · ${selected?.address || point}` : "Выберите пункт"
          }}</UiButton
        ><UiButton
          v-else-if="current === 'chat'"
          class="av-primary"
          :disabled="busy || !draft.trim()"
          @click="send()"
        >
          Отправить</UiButton
        ><UiButton v-else class="av-primary" @click="emit('done')"
          >Готово</UiButton
        >
      </footer>
    </div>
    <div v-if="toast" class="av-toast" role="status" :inert="!!sheet">
      <Icon name="check" /><span
        >{{ toast.name
        }}{{
          toast.price ? ` · +${money(toast.price, order.currency)}` : ""
        }}</span
      ><button v-if="toast.price" @click="toggle(toast)">Отменить</button>
    </div>
    <BottomSheet
      v-if="sheet"
      :title="titles"
      variant="avito"
      swipe
      :dirty="dirty"
      :busy="busy"
      @close="close"
    >
      <div class="av-sheet-body">
        <template v-if="sheet === 'accessory' && accessory"
          ><div class="av-accessory-detail">
            <Icon :name="accessory.icon" />
          </div>
          <h2>{{ accessory.name }}</h2>
          <p>{{ accessory.description }}</p>
          <div class="av-sheet-card av-specs">
            <div>
              <span>Подходит к</span><b>{{ mainItem.name }}</b>
            </div>
            <div><span>Приедет</span><b>в той же посылке</b></div>
            <div>
              <span>Цена</span
              ><b>{{ money(accessory.price, order.currency) }}</b>
            </div>
          </div>
          <UiButton
            class="av-primary"
            :disabled="busy || !actions.accessory"
            @click="toggle(accessory)"
          >
            {{
              isAdded(accessory)
                ? "Удалить"
                : `Добавить · ${money(accessory.price, order.currency)}`
            }}
          </UiButton></template
        >
        <template v-else-if="sheet === 'recipient'">
          <AvitoRecipientForm
            v-model:recipient="recipient"
            v-model:phone="phone"
            :editable="!!actions.recipient"
            :pending="busy"
            :phone-error="phoneError"
            @clear-error="phoneError = ''"
            @save="saveRecipient"
          />
          <button
            v-if="!actions.recipient"
            type="button"
            class="av-text"
            @click="
              close();
              manager();
            "
          >
            Вопрос менеджеру
          </button>
        </template>
        <template v-else-if="sheet === 'after'"
          ><p>
            {{
              experience.journeyText || "Этапы и сроки уточняются у менеджера."
            }}
          </p>
          <div v-if="experience.journey" class="av-sheet-card av-journey">
            <div
              v-for="(step, i) in experience.journey"
              :key="step.title"
              :class="{ active: !i }"
            >
              <span class="av-dot" />
              <div>
                <b>{{ step.title }}</b
                ><small>{{ step.note }}</small>
              </div>
              <span>{{ step.date }}</span>
            </div>
          </div>
          <UiButton class="av-secondary" @click="close"
            >Понятно</UiButton
          ></template
        >
        <template v-else-if="sheet === 'terms'"
          ><p>
            Главное коротко. Полные тексты откроются отдельными страницами.
          </p>
          <div class="av-sheet-card">
            <UiActionRow
              v-for="row in experience.terms || [
                { title: 'Договор оферты', icon: 'document' },
                { title: 'Возврат и отмена', icon: 'shield' },
                { title: 'Персональные данные', icon: 'user' },
              ]"
              :key="row.title"
              class="av-row"
              @click="openLegal(row)"
            >
              <span class="av-thumb"><Icon :name="row.icon" /></span
              ><span class="av-grow"
                ><b>{{ row.title }}</b
                ><small>{{ row.note }}</small></span
              ><Icon name="arrow" />
            </UiActionRow>
          </div>
          <UiButton class="av-secondary" @click="close"
            >Понятно</UiButton
          ></template
        >
        <template v-else-if="sheet === 'legal'"
          ><p>
            {{
              legal?.text ||
              "Текст документа не предоставлен. Запросите его у менеджера перед оплатой."
            }}
          </p>
          <UiButton class="av-secondary" @click="sheet = 'terms'">
            Назад к условиям
          </UiButton></template
        >
        <template v-else-if="sheet === 'method'"
          ><p>
            Заказ {{ order.number }} · {{ count }}
            {{ count === 1 ? "товар" : "товара" }}
          </p>
          <div class="av-methods">
            <button
              v-for="m in experience.paymentMethods || [
                {
                  id: 'provider',
                  title: 'Страница оплаты банка',
                  note: 'Доступные способы покажет банк',
                },
              ]"
              :key="m.id"
              class="av-method"
              :class="{ active: method === m.id || !experience.paymentMethods }"
              :aria-pressed="method === m.id"
              @click="method = m.id"
            >
              <span
                class="av-radio"
                :class="{
                  selected: method === m.id || !experience.paymentMethods,
                }"
              /><span
                ><b>{{ m.title }}</b
                ><small>{{ m.note }}</small></span
              >
            </button>
          </div>
          <UiButton class="av-primary" :disabled="busy" @click="pay">
            Перейти к оплате
          </UiButton>
          <p class="av-center">
            Откроется страница банка. Деньги спишутся после подтверждения.
          </p></template
        >
        <template v-else-if="sheet === 'payfor'"
          ><p>
            Отправьте ссылку близкому в Telegram. Он увидит товары и сумму, ваш
            телефон и пункт выдачи скрыты. Заказ останется вашим.
          </p>
          <div class="av-share-preview">
            <b
              >{{ experience.senderName || "Покупатель" }} просит оплатить
              заказ</b
            >
            <div>
              {{ mainItem.name
              }}{{ addons.length ? ` и ещё ${addons.length}` : "" }} ·
              {{ order.number }}<br />привезём {{ dates }}
            </div>
            <span>Оплатить {{ total }}</span>
          </div>
          <p>
            Ссылка действует 24 часа. Когда оплатят, пришлём сообщение вам
            обоим.
          </p>
          <UiButton
            class="av-primary"
            :disabled="busy || !actions.share"
            @click="share(false)"
          >
            Выбрать чат</UiButton
          ><UiButton
            class="av-secondary"
            :disabled="busy || !actions.share"
            @click="share(true)"
          >
            Скопировать ссылку
          </UiButton>
          <p v-if="!actions.share">
            Создание ссылки пока недоступно.
          </p></template
        >
        <UiInlineError v-if="displayError" class="av-error" role="alert">{{
          displayError
        }}</UiInlineError>
      </div></BottomSheet
    >
  </div>
</template>
<style src="./avito.css"></style>
