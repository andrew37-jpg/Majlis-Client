<script setup>
// Isolated, deterministic preview. No bank, messaging, CDEK or order API writes.
import { ref, reactive, onBeforeUnmount } from "vue";
import AvitoCheckout from "~/components/checkout/AvitoCheckout.vue";
import AppHeader from "~/components/layout/AppHeader.vue";
import mapImage from "../fixtures/avito-reference/map.png?url";
const index = Number(new URLSearchParams(location.search).get("state")) || 1;
const order = reactive({
  id: "avito-reference",
  number: "MJL-001070",
  source: "avito",
  currency: "RUB",
  total: 109000,
  items: [
    {
      id: "iphone",
      name: "iPhone 16 Pro",
      quantity: 1,
      lineAmount: 109000,
      attributes: { Память: "256 ГБ", Цвет: "Natural Titanium" },
      imageUrl: "iphone",
      productUrl: "",
    },
  ],
  delivery: {
    recipientName: "Смирнов Алексей Игоревич",
    phone: "+7 912 345-67-89",
    pickupCode: [2, 9, 15, 16].includes(index) ? "MSK1" : "",
  },
});
const accessories = [
  {
    id: "case",
    name: "Чехол MagSafe",
    icon: "case",
    price: 5500,
    description:
      "Чехол с магнитами MagSafe: держит беспроводную зарядку и кошелёк, защищает углы и камеру.",
  },
  {
    id: "glass",
    name: "Защитное стекло",
    icon: "glass",
    price: 1500,
    description: "Защитное стекло для экрана iPhone 16 Pro.",
  },
  {
    id: "adapter",
    name: "Адаптер 20 Вт",
    icon: "plug",
    price: 2900,
    description: "Адаптер питания USB-C мощностью 20 Вт.",
  },
];
const experience = reactive({
  accessories,
  city: "Москва",
  storageDays: 7,
  successDelivery: "пришлём трек, когда заказ приедет в Москву",
  mapImage,
  productImage: "product",
  showProductLink: true,
  recipientShort: "Алексей Смирнов",
  senderName: "Алексей",
  dateLabel: "12–18 ноября",
  shortDate: "12–18 ноя",
  priceLabel: "22 октября",
  afterText: "выкупим в США за 1–3 дня, каждый этап придёт в Telegram",
  productNote: "Выкупаем новый товар в официальном магазине в США.",
  specs: {
    Модель: "iPhone 16 Pro",
    Память: "256 ГБ",
    Цвет: "Natural Titanium",
    Версия: "США, только eSIM",
    Состояние: "новый, запечатан",
  },
  manager: {
    name: "Анна",
    online: true,
    description: "Ваш менеджер · отвечает в среднем за 10 минут",
  },
  successManager: "Анна выкупит заказ в США",
  journeyText:
    "Каждый этап придёт сообщением в Telegram. Если срок сдвинется, напишем причину и новую дату.",
  journey: [
    { title: "Оплата", note: "сразу начинаем выкуп", date: "сегодня" },
    { title: "Выкуп в США", note: "сообщим, когда выкупим", date: "1–3 дня" },
    {
      title: "Склад в США",
      note: "фото коробки и серийный номер",
      date: "2–5 дней",
    },
    {
      title: "Перелёт и таможня",
      note: "через транзитную страну",
      date: "~2 недели",
    },
    {
      title: "Пункт СДЭК",
      note: "пришлём трек и код получения",
      date: "12–18 ноя",
    },
  ],
  paymentMethods: [
    { id: "sbp", title: "СБП", note: "через приложение вашего банка" },
    { id: "card", title: "Банковская карта", note: "карты российских банков" },
  ],
  terms: [
    {
      title: "Договор оферты",
      icon: "document",
      note: "как мы выкупаем и везём",
    },
    {
      title: "Возврат и отмена",
      icon: "shield",
      note: "до выкупа — деньги полностью",
    },
    { title: "Персональные данные", icon: "user", note: "только для доставки" },
  ],
  points: [
    {
      code: "MSK1",
      address: "Тверская, 12",
      metro: "Пушкинская",
      hours: "ежедневно 10–21",
      x: 38.5,
      y: 72.5,
    },
    {
      code: "MSK2",
      address: "Малый Гнездниковский, 9",
      metro: "Тверская",
      hours: "пн–сб 10–20",
      x: 43.5,
      y: 5,
    },
    {
      code: "MSK3",
      address: "Страстной бульвар, 4",
      metro: "Чеховская",
      hours: "ежедневно 9–21",
      x: 83,
      y: 11,
    },
    {
      code: "MSK4",
      address: "Петровка, 26",
      metro: "Трубная",
      hours: "ежедневно 10–22",
      x: 18,
      y: 98,
    },
    {
      code: "MSK5",
      address: "Большая Никитская, 21",
      metro: "Арбатская",
      hours: "пн–пт 10–20",
      x: 60,
      y: 50,
    },
  ],
});
const status = ref(
  index === 8 ? "checking" : index === 9 ? "success" : "checkout",
);
let timer;
const actions = {
  accessory: async (a, add) => {
    if (add && !order.items.some((i) => i.id === a.id))
      order.items.push({
        id: a.id,
        name: a.name,
        quantity: 1,
        lineAmount: a.price,
      });
    else if (!add) order.items = order.items.filter((i) => i.id !== a.id);
    order.total = order.items.reduce((sum, i) => sum + i.lineAmount, 0);
  },
  recipient: async (data) => {
    Object.assign(order.delivery, data);
    experience.recipientShort = data.recipientName;
  },
  pickup: async (point) => {
    order.delivery.pickupCode = point.code;
    order.delivery.address = point.address;
  },
  question: async () =>
    "Получила вопрос. Отвечу в чате Telegram в течение 10 минут, заказ пока сохранён.",
  payment: async (method) => {
    status.value = "checking";
    window.parent.postMessage(
      { type: "avito-proof", method, amount: order.total },
      location.origin,
    );
    timer = setTimeout(() => (status.value = "success"), 1800);
  },
  share: async (copy) => {
    if (!copy)
      notice.value =
        "Тестовый режим: выбор чата Telegram не открывается, сообщение не отправлено.";
    return location.origin + "/avito-review.html?state=1&demo-share=1";
  },
};
if ([2, 9, 15, 16].includes(index)) actions.accessory(accessories[0], true);
const notice = ref("");
const sheetMap = {
  10: "accessory",
  11: "recipient",
  12: "recipient",
  13: "after",
  14: "terms",
  15: "method",
  16: "payfor",
};
const page = [3, 4, 5].includes(index)
  ? "pickup"
  : index === 6
    ? "product"
    : index === 7
      ? "chat"
      : "checkout";
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <div class="av-reference-frame">
    <AppHeader /><AvitoCheckout
      :order="order"
      :experience="experience"
      :actions="actions"
      :status="status"
      :initial-view="page"
      :initial-toast="index === 2 ? accessories[0] : undefined"
      :initial-messages="
        index === 7
          ? [
              {
                text: 'Можно другой цвет?',
                answer:
                  'Получила вопрос. Отвечу в чате Telegram в течение 10 минут, заказ пока сохранён.',
              },
            ]
          : []
      "
      :initial-sheet="sheetMap[index]"
      :initial-search="index === 5 ? 'Арбат, 50' : ''"
      :initial-point="index === 4 ? 'MSK1' : ''"
      :initial-phone="index === 12 ? '+7 912' : undefined"
      @done="
        notice =
          'Тестовый заказ оплачен. Данные сохранены до перезагрузки страницы.'
      "
    />
    <div v-if="notice" class="av-demo-notice" role="status">
      {{ notice }}<button @click="notice = ''">Закрыть</button>
    </div>
  </div>
</template>
<style>
.av-reference-frame {
  background: #050609 url("/design/background.png") center top / 100% auto
    no-repeat;
  min-height: 100svh;
}
.av-demo-notice {
  position: fixed;
  z-index: 1000;
  bottom: 10px;
  left: 10px;
  right: 10px;
  border: 1px solid #aab5ff;
  border-radius: 18px;
  background: #202642;
  color: white;
  padding: 16px;
}
.av-demo-notice button {
  display: block;
  color: #aab5ff;
  padding-top: 12px;
}
.av-reference-frame .avito {
  background: linear-gradient(180deg, transparent 250px, #050609 620px);
}
.av-reference-frame .avito[data-avito-view="checking"],
.av-reference-frame .avito[data-avito-view="success"] {
  background: linear-gradient(180deg, transparent 250px, #050609 550px);
}
</style>
