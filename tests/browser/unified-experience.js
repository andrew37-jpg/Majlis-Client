import { reactive } from "vue";
import mapImage from "../fixtures/avito-reference/map.png?url";
import { accessories } from "./catalog-fixtures.js";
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

export { experience };
