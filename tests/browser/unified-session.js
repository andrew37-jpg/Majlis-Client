import { reactive } from "vue";
import product from "../fixtures/avito-reference/chat-phone.png?url";
const ids = [1, 2, 3].map((n) => "c1000000-0000-4000-8000-00000000000" + n);
const manager = {
  managerName: "Анна",
  managerNote: "Обычно отвечаем за 15 минут · 10:00–22:00",
  replyNote: "Ответ придёт сюда и в бот",
};
const rows = reactive(
  ids.map((id, i) => ({
    id,
    number: ["MJL-001045", "MJL-001067", "MJL-001062"][i],
    previewName: [
      "iPhone 17 Pro 256 ГБ",
      "iPhone 17e 128 ГБ",
      "iPhone Air 256 ГБ",
    ][i],
    statusName: ["Склад США · 2/8", "Выкуп · 1/8", "Получен"][i],
    statusCode: i === 2 ? "delivered" : "purchased",
    isCompleted: i === 2,
    source: "telegram",
    total: [119000, 64000, 109000][i],
    currency: "RUB",
    paymentStatus: "paid",
    itemCount: 1,
    expectedFrom: "2026-11-" + (i === 1 ? "10" : "12"),
    expectedTo: "2026-11-14",
    items: [
      {
        id: id + "a",
        name: [
          "iPhone 17 Pro 256 ГБ",
          "iPhone 17e 128 ГБ",
          "iPhone Air 256 ГБ",
        ][i],
        quantity: 1,
        lineAmount: [119000, 64000, 109000][i],
        imageUrl: "fixture-phone",
      },
    ],
    delivery: {
      deliveredAt: i === 2 ? "2026-10-15T14:05:00Z" : null,
      recipientName: "Алексей",
      method: "cdek_pickup",
      pickupCode: "MSK93",
      address: "Тверская, 12",
    },
    history: [],
    chatPresentation: manager,
    chatPreview: {
      text: [
        "Вы: Когда будет в Москве?",
        "Анна: Андрей, да, в коробку ничего не кладём.",
        "Андрей, спасибо за покупку. Если будут вопросы — напишите.",
      ][i],
      stage: ["Склад США · 2 из 8", "Выкуп · 1 из 8", "Получен 15 октября"][i],
      time: ["09:30", "вчера", "17:05"][i],
      unread: i === 1 ? 1 : 0,
    },
  })),
);
function message(n, text, day, role = "system", time = "09:30") {
  return {
    id: "m" + n,
    sequence: String(n),
    text,
    dayLabel: day,
    createdAt: "2026-10-20T06:30:00Z",
    authorRole: role,
    authorName: role === "manager" ? "Анна" : "Алексей",
    kind: role === "system" ? "system" : "message",
    timeLabel: time,
    status: "sent",
    readLabel: role === "client" ? "Прочитано" : undefined,
  };
}
const feeds = {
  [ids[0]]: [
    message(1, "Оплата получена · 119 000 ₽", "15 октября"),
    message(2, "Товар куплен в США", "17 октября"),
    message(3, "Товар на складе в США", "20 октября"),
    message(4, "Когда будет в Москве?", "Сегодня", "client"),
  ],
  [ids[1]]: [
    message(1, "Оплата получена · 64 000 ₽", "Вчера"),
    message(
      2,
      "Это подарок жене, можно упаковать без лишних вкладышей?",
      "Вчера",
      "client",
      "19:20",
    ),
    message(
      3,
      "Андрей, да, в коробку ничего не кладём.",
      "Вчера",
      "manager",
      "19:31",
    ),
    message(4, "Товар куплен в США", "Сегодня"),
  ],
  [ids[2]]: [
    message(
      1,
      "Андрей, спасибо за покупку. Если будут вопросы — напишите.",
      "15 октября",
      "manager",
      "17:05",
    ),
  ],
};
const service = {
  imageContent: async (name) =>
    (await fetch(name?.startsWith("/") ? name : product)).blob(),
  orders: async ({ scope }) => {
    const items =
      scope === "completed"
        ? rows.filter((o) => o.isCompleted)
        : scope === "active"
          ? rows.filter((o) => !o.isCompleted)
          : rows;
    return { items, total: items.length, hasMore: false };
  },
  order: async (id) => {
    const o = rows.find((o) => o.id === id);
    if (!o) throw new Error("Заказ не найден");
    return o;
  },
  profile: async () => ({
    user: { displayName: "Алексей", providerUserId: "77700099" },
  }),
  summary: async () => ({
    total: rows.length,
    active: rows.filter((o) => !o.isCompleted).length,
    completed: rows.filter((o) => o.isCompleted).length,
  }),
  chatMessages: async (id, after) => ({
    items: (feeds[id] || []).filter((m) => BigInt(m.sequence) > BigInt(after)),
    nextAfter: String(feeds[id]?.length || 0),
    hasMore: false,
    canSend: true,
    lastReadSequence: "0",
    unreadCount: "0",
  }),
  markChatRead: async (id, sequence) => {
    const row = rows.find((o) => o.id === id);
    if (row?.chatPreview) row.chatPreview.unread = 0;
    return { lastReadSequence: sequence, unreadCount: "0" };
  },
  sendMessage: async (id, text) => {
    const m = message(
      (feeds[id]?.length || 0) + 1,
      text,
      "Сегодня",
      "client",
      new Date().toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    m.readLabel = "Сохранено в чате";
    (feeds[id] ||= []).push(m);
    const row = rows.find((o) => o.id === id);
    if (row)
      row.chatPreview = {
        ...row.chatPreview,
        text: "Вы: " + text,
        time: m.timeLabel,
      };
    return m;
  },
  statuses: async () => [],
  clearSession: () => {},
  logout: async () => {},
};
const general = {
  intro:
    "Менеджер отвечает здесь. Когда приложение закрыто, бот пришлёт уведомление.",
  presentation: manager,
  send: async (text) => ({
    ...message(
      Date.now(),
      text,
      "Сегодня",
      "client",
      new Date().toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    ),
    readLabel: "Сохранено в чате",
  }),
};

general.messages = reactive([]);
export { rows, service, general, manager, message, feeds };
