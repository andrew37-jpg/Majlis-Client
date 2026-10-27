// Exact visual copy uses synthetic DTOs only. Never imported by app/.
const id = (n) => `a1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export function homeReferenceFixture(name) {
  const index = Number(name.match(/^home-ref-([1-8])$/)?.[1]);
  if (!index) return null;
  const order = {
    id: id(1),
    number: "MJL-001045",
    previewName: "PlayStation 5 Pro и геймпад",
    statusCode: "in_progress",
    statusName: "Транзит",
    statusDescription: "",
    route: "США",
    isCompleted: false,
    paymentStatus: "paid",
    currency: "RUB",
    total: "103000",
    revision: "1",
    expectedFrom: "2026-10-18",
    expectedTo: "2026-10-21",
    createdAt: "2026-10-02T10:00:00Z",
    updatedAt: "2026-10-10T10:00:00Z",
    items: [],
    history: [
      {
        id: id(9),
        createdAt: "2026-10-10T10:00:00Z",
        statusName: "Транзит",
        clientMessage: "В транзитной стране",
      },
    ],
    delivery: null,
  };
  let active = 3;
  if (index === 2) {
    Object.assign(order, {
      previewName: "AirPods Max",
      statusName: "В Россию",
      expectedFrom: "2026-10-19",
      expectedTo: "2026-10-22",
      statusDescription: "проверка на таможне",
    });
    order.history[0].createdAt = new Date(
      Date.now() - 9 * 3600000,
    ).toISOString();
    order.history[0].clientMessage = "срок перенесён: проверка на таможне";
    active = 4;
  }
  if (index === 3)
    Object.assign(order, {
      previewName: "iPhone 16 Pro и чехол",
      number: "MJL-001058",
      statusCode: "awaiting_confirmation",
      statusName: "Ждёт оплаты",
      paymentStatus: "unpaid",
      total: "118000",
      expectedFrom: "2026-11-02",
      expectedTo: "2026-11-04",
    });
  if (index === 4)
    Object.assign(order, {
      number: "MJL-001064",
      statusCode: "awaiting_payment",
      paymentStatus: "unpaid",
      clientConfirmedAt: "2026-10-26T10:00:00Z",
      payment: { status: "pending", checkoutUrl: null },
    });
  if (index === 5) {
    Object.assign(order, {
      previewName: "Dyson V15 Detect",
      statusName: "Можно забирать",
      delivery: {
        carrier: "СДЭК",
        pickupName: "СДЭК Тверская",
        trackingNumber: "12345 6789 01",
        trackingUrl: "https://www.cdek.ru/ru/tracking",
        expectedFrom: "2026-10-12",
        expectedTo: "2026-10-24",
      },
    });
    active = 6;
  }
  if (index === 6)
    Object.assign(order, {
      previewName: "GoPro HERO13 Black",
      number: "MJL-001033",
      isCompleted: true,
      statusName: "Отменён",
      paymentStatus: "refunded",
      updatedAt: new Date(Date.now() - 3 * 60000).toISOString(),
      refunded: "55500",
      total: "55500",
    });
  if (index === 7) {
    Object.assign(order, {
      previewName: "iPhone 16 Pro",
      expectedFrom: "2026-10-10",
      expectedTo: "2026-10-12",
      statusName: "Москва",
    });
    order.history[0].clientMessage = "В Москве";
    order.history[0].createdAt = "2026-10-02T10:00:00Z";
    active = 5;
  }
  const names = [
    "Выкуп",
    "Склад",
    "Из США",
    "Транзит",
    "В Россию",
    "Москва",
    "СДЭК",
    "Получение",
  ];
  order.schedule = names.map((name, i) => ({
    stage: i + 1,
    name,
    baselineFrom: index === 2 ? "2026-10-14" : order.expectedFrom,
    baselineTo: index === 2 ? "2026-10-16" : order.expectedTo,
    expectedFrom: order.expectedFrom,
    expectedTo: order.expectedTo,
    startedAt: i === active ? "2026-10-10T10:00:00Z" : null,
    completedAt: i < active ? "2026-10-10T10:00:00Z" : null,
  }));
  if (order.schedule[active + 1])
    order.schedule[active + 1].description =
      index === 2 ? "2–5 дн" : index === 7 ? "1 дн" : "1–3 дн";
  if (order.schedule[active + 1])
    order.schedule[active + 1].name =
      index === 2
        ? "В Москве"
        : index === 7
          ? "Передан в СДЭК"
          : "Отправлен в Россию";
  let orders = index === 8 ? [] : [order];
  if (index === 7)
    orders.push(
      {
        ...order,
        id: id(2),
        previewName: "Sony A7 IV и ещё 9 товаров",
        statusName: "Из США · 3 из 8",
        expectedFrom: "2026-10-22",
        expectedTo: "2026-10-25",
      },
      {
        ...order,
        id: id(3),
        previewName: 'MacBook Air 15"',
        statusName: "Из США · 3 из 8",
        expectedFrom: "2026-10-22",
        expectedTo: "2026-10-25",
      },
      {
        ...order,
        id: id(4),
        previewName: "GoPro HERO13",
        statusName: "Получен",
        isCompleted: true,
        delivery: { deliveredAt: "2026-10-15T12:00:00Z" },
      },
    );
  return {
    orders,
    profile: {
      user: { id: id(8), displayName: "Алексей", providerUserId: "777000099" },
      accounts: [],
    },
    summary: {
      total: orders.length,
      active: orders.filter((o) => !o.isCompleted).length,
      completed: orders.filter((o) => o.isCompleted).length,
    },
  };
}
