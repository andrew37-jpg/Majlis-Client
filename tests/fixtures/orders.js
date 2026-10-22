import { ApiError } from "../../app/services/api/http.js";
export const scenarios = [
  "transit",
  "delayed",
  "unpaid",
  "checking",
  "ready",
  "cancelled",
  "multiple",
  "empty",
  "completed",
  "stress",
  "error",
  "loading",
];
export const demoNames = {
  transit: "В пути",
  delayed: "Задержка",
  unpaid: "Ожидает оплаты",
  checking: "Проверка оплаты",
  ready: "Можно забирать",
  cancelled: "Отменён",
  multiple: "Несколько заказов",
  empty: "Нет заказов",
  completed: "Получен",
  error: "Ошибка сети",
  stress: "Длинные тексты и суммы",
  loading: "Загрузка",
};
const titles = [
  "PlayStation 5 Pro и геймпад",
  "AirPods Max",
  "iPhone 16 Pro и чехол",
  "iPhone 16 Pro",
  "Dyson V15 Detect",
  "GoPro HERO13 Black",
  "Sony A7 IV и ещё 9 товаров",
  "GoPro HERO13",
];
const kinds = [
  "transit",
  "delayed",
  "unpaid",
  "checking",
  "ready",
  "cancelled",
  "transit",
  "completed",
];
export const fixtures = titles.map((name, i) => ({
  id: `a1000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  number: [
    "MJL-001045",
    "MJL-001063",
    "MJL-001058",
    "MJL-001064",
    "MJL-001052",
    "MJL-001033",
    "MJL-001062",
    "MJL-001041",
  ][i],
  previewName: name,
  previewPhotoKey: null,
  statusCode: `demo_${kinds[i]}`,
  statusName: [
    "Транзит",
    "В Россию",
    "Ожидает оплаты",
    "Заказ сохранён",
    "Можно забирать",
    "Отменён",
    "Из США",
    "Получен",
  ][i],
  paymentStatus:
    i === 2
      ? "Ждёт оплаты"
      : i === 3
        ? "Проверяем"
        : i === 5
          ? "Возврат оформлен"
          : "Оплачено полностью",
  isCompleted: [5, 7].includes(i),
  currency: "RUB",
  total: String(
    [103000, 58000, 118000, 118000, 65000, 55500, 350000, 32000][i],
  ),
  expectedFrom: i === 1 ? "2026-10-19" : i === 2 ? "2026-11-02" : "2026-10-18",
  expectedTo: i === 1 ? "2026-10-22" : i === 2 ? "2026-11-04" : "2026-10-21",
  createdAt: "2026-10-02T10:00:00Z",
  updatedAt: "2026-10-10T10:00:00Z",
  itemCount: 2,
  quantityCount: 2,
  subtotal: i === 2 ? 114500 : 99500,
  deliveryAmount: 3500,
  paid: i === 2 ? 0 : 103000,
  refunded: i === 5 ? 55500 : 0,
  netPaid: i === 2 ? 0 : 103000,
  clientComment:
    i === 0 ? "Положили в коробку плёнку для геймпада — в подарок." : null,
  delivery: {
    carrier: "СДЭК",
    recipientName: "Никита Силаев",
    phone: "+7 900 000-00-00",
    city: "Москва",
    address: "Тверская, 12",
    pickupName: "СДЭК Тверская",
    deliveryType: "Пункт выдачи",
    trackingNumber: "12345 6789 01",
    trackingUrl: null,
  },
  items: [
    {
      id: "item-1",
      name: i === 2 ? "iPhone 16 Pro" : name.split(" и ")[0],
      quantity: "1",
      unitPrice: i === 2 ? "109000" : "76000",
      lineAmount: i === 2 ? "109000" : "76000",
      attributes: {
        Цвет: i === 2 ? "Титановый" : "Белый",
        Объём: i === 2 ? "256 ГБ" : "2 ТБ",
      },
      photoKey: null,
      productUrl: null,
    },
    {
      id: "item-2",
      name: i === 2 ? "Чехол MagSafe" : "DualSense Edge",
      quantity: 1,
      unitPrice: i === 2 ? 5500 : 23500,
      lineAmount: i === 2 ? 5500 : 23500,
      attributes: {},
      photoKey: null,
      productUrl: null,
    },
  ],
  history: [
    "Выкуплен в США",
    "На складе в США",
    "Отправлен из США",
    "В транзитной стране",
  ].map((s, j) => ({
    id: `event-${j}`,
    createdAt: `2026-10-${String(4 + j * 2).padStart(2, "0")}T10:00:00Z`,
    statusName: s,
    clientMessage: s,
  })),
  _demo: {
    kind: kinds[i],
    step: ["transit", "delayed", "ready"].includes(kinds[i])
      ? i === 1
        ? 5
        : i === 4
          ? 7
          : 4
      : null,
    next: i === 1 ? "В Москве" : "Отправлен в Россию",
    duration: i === 1 ? "2–5 дн" : "1–3 дн",
  },
}));
// Demo financial values are internally consistent; they are not production business rules.
for (const [index, o] of fixtures.entries()) {
  const total = Number(o.total);
  o.subtotal = total - o.deliveryAmount;
  if (![0, 2, 3].includes(index)) {
    o.items = [
      {
        id: "demo-item-1",
        name: o.previewName,
        quantity: 1,
        unitPrice: o.subtotal,
        lineAmount: o.subtotal,
        attributes: {},
        photoKey: null,
        productUrl: null,
      },
    ];
  }
  if (index === 3) o.items = structuredClone(fixtures[2].items);
  if (index === 6)
    o.items = Array.from({ length: 10 }, (_, j) => ({
      id: `demo-item-${j + 1}`,
      name: j === 0 ? "Sony A7 IV" : `Дополнительная позиция ${j} (демо)`,
      quantity: 1,
      unitPrice: j === 0 ? 301500 : 5000,
      lineAmount: j === 0 ? 301500 : 5000,
      attributes: {},
      photoKey: null,
      productUrl: null,
    }));
  o.itemCount = o.items.length;
  o.quantityCount = o.items.reduce((sum, i) => sum + Number(i.quantity), 0);
  o.paid = [2, 3].includes(index) ? 0 : total;
  o.refunded = index === 5 ? total : 0;
  o.netPaid = o.paid - o.refunded;
  if (index === 4)
    o.history = [
      {
        id: "demo-delivered-carrier",
        createdAt: "2026-10-12T10:00:00Z",
        statusName: "Передан в СДЭК",
        clientMessage: "Передан в СДЭК",
      },
    ];
  if (index === 7)
    o.history = [
      {
        id: "demo-received",
        createdAt: "2026-10-15T10:00:00Z",
        statusName: "Получен",
        clientMessage: "Получен",
      },
    ];
}
export function createMock(getScenario) {
  const requests = [],
    links = new Map();
  let profile = {
    user: {
      displayName: "Алексей",
      providerUserId: "777000099",
      provider: "telegram",
    },
    accounts: [
      {
        identityId: "b1000000-0000-4000-8000-000000000001",
        provider: "telegram",
        displayName: "Алексей",
        username: "alexey_demo",
      },
    ],
  };
  const delay = async (signal) => {
    await new Promise((resolve, reject) => {
      const t = setTimeout(resolve, getScenario() === "loading" ? 60000 : 180);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(t);
          reject(new DOMException("Aborted", "AbortError"));
        },
        { once: true },
      );
    });
    if (getScenario() === "error")
      throw new ApiError(0, "Нет связи с сервером. Повторите запрос.");
  };
  const list = () => {
    const s = getScenario();
    if (s === "empty") return [];
    if (s === "stress")
      return [
        {
          ...fixtures[0],
          previewName:
            "Очень длинное название товара с дополнительными характеристиками и комплектом аксессуаров",
          total: "999999999.99",
          paymentStatus: "Ждёт оплаты",
          statusName: "Ожидает оплаты",
          _demo: { ...fixtures[0]._demo, kind: "unpaid" },
        },
      ];
    if (s === "multiple")
      return [fixtures[0], fixtures[6], fixtures[2], fixtures[7]];
    return [fixtures.find((o) => o._demo.kind === s) || fixtures[0]];
  };
  return {
    login: async () => ({ user: profile.user }),
    me: async () => profile.user,
    logout: async () => {},
    profile: async () => profile,
    accounts: async () => profile.accounts,
    statuses: async () =>
      fixtures.map((o) => ({
        code: o.statusCode,
        name: o.statusName,
        isTerminal: o.isCompleted,
      })),
    summary: async (signal) => {
      await delay(signal);
      return {
        total: list().length,
        active: list().filter((o) => !o.isCompleted).length,
        completed: list().filter((o) => o.isCompleted).length,
      };
    },
    orders: async (p = {}, signal) => {
      await delay(signal);
      const rows = list().filter(
        (o) =>
          (!p.scope ||
            p.scope === "all" ||
            (p.scope === "completed") === o.isCompleted) &&
          (!p.status || o.statusCode === p.status) &&
          (!p.q ||
            `${o.number} ${o.previewName}`
              .toLowerCase()
              .includes(p.q.toLowerCase())),
      );
      return {
        items: rows.slice(p.offset || 0, (p.offset || 0) + (p.limit || 20)),
        total: rows.length,
        hasMore: (p.offset || 0) + (p.limit || 20) < rows.length,
      };
    },
    order: async (id, signal) => {
      await delay(signal);
      const o =
        getScenario() === "stress"
          ? list()[0]
          : fixtures.find((o) => o.id === id);
      if (!o) throw new ApiError(404, "Заказ не найден или удалён.");
      return structuredClone(o);
    },
    tracking: async (id, signal) => {
      await delay(signal);
      return {
        available: true,
        carrier: "СДЭК",
        number: "12345 6789 01",
        url: null,
      };
    },
    requests: async (id) => requests.filter((r) => r.orderId === id),
    createRequest: async (id, body, key) => {
      await delay();
      const existing = requests.find((r) => r.key === key);
      if (existing) return existing;
      const r = {
        ...body,
        key,
        id: crypto.randomUUID(),
        orderId: id,
        status: "open",
        createdAt: new Date().toISOString(),
      };
      requests.unshift(r);
      return r;
    },
    createLink: async () => {
      await delay();
      links.clear();
      const request = {
        id: crypto.randomUUID(),
        status: "pending",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
        source: profile.accounts[0],
        candidate: null,
      };
      links.set(request.id, request);
      return { request, linkToken: "DEMO-LINK-2026" };
    },
    link: async (id) => {
      await delay();
      return links.get(id);
    },
    confirmLink: async (id, candidateIdentityId) => {
      const r = links.get(id);
      if (!r?.candidate || r.candidate.identityId !== candidateIdentityId)
        throw new ApiError(409, "Сначала подтвердите кандидата.");
      r.status = "confirmed";
      profile.accounts.push(r.candidate);
      return r;
    },
    cancelLink: async (id) => {
      const r = links.get(id);
      r.status = "cancelled";
      return r;
    },
    simulateCandidate: (id) => {
      const r = links.get(id);
      r.candidate = {
        identityId: "b1000000-0000-4000-8000-000000000002",
        provider: "max",
        displayName: "Алексей (MAX)",
        username: null,
      };
      return structuredClone(r);
    },
    rename: async (name) => {
      await delay();
      profile.user.displayName = name;
      return profile;
    },
  };
}
