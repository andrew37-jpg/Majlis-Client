import { homeReferenceFixture } from "./home-reference.js";
export function orderReferenceFixture(name) {
  const index = Number(name.match(/^order-ref-([1-6])$/)?.[1]);
  if (!index) return null;
  const result = homeReferenceFixture(
    index === 1 ? "home-ref-3" : index === 5 ? "home-ref-5" : "home-ref-1",
  );
  const o = result.orders[0];
  o.createdAt =
    index === 1
      ? "2026-10-14T10:00:00Z"
      : index === 5
        ? "2026-10-01T10:00:00Z"
        : index === 6
          ? "2026-09-28T10:00:00Z"
          : "2026-10-02T10:00:00Z";
  o.quantityCount = index === 5 || index === 6 ? 1 : 2;
  o.itemCount = o.quantityCount;
  o.clientComment =
    index >= 2 && index <= 4
      ? "Положили в коробку плёнку для геймпада — в подарок."
      : null;
  o.delivery = {
    ...o.delivery,
    carrier: "СДЭК",
    pickupName: "СДЭК Тверская",
    recipientName: "Никита Силаев",
    trackingNumber: index === 5 ? "12345 6789 01" : null,
    trackingUrl: index === 5 ? "https://www.cdek.ru/ru/tracking/" : null,
  };
  const image =
    index === 1
      ? "iphone"
      : index === 5
        ? "ready"
        : index === 6
          ? "gopro"
          : "playstation";
  const imageUrl = `https://test-only.invalid/reference-image/${image}`;
  o.items = [
    {
      id: "p-1",
      name:
        index === 1
          ? "iPhone 16 Pro"
          : index === 5
            ? "Dyson V15 Detect"
            : index === 6
              ? "GoPro HERO13"
              : "PlayStation 5 Pro",
      imageUrl,
      quantity: 1,
      unitPrice:
        index === 1
          ? "109000"
          : index === 5
            ? "65000"
            : index === 6
              ? "32000"
              : "76000",
      lineAmount:
        index === 1
          ? "109000"
          : index === 5
            ? "65000"
            : index === 6
              ? "32000"
              : "76000",
      attributes:
        index === 1
          ? { Память: "256 ГБ", Цвет: "Титановый" }
          : index <= 4
            ? { Объём: "2 ТБ", Цвет: "белый" }
            : {},
      productUrl: index <= 4 ? "https://store.playstation.com/" : null,
    },
  ];
  if (index <= 4)
    o.items.push({
      id: "p-2",
      name: index === 1 ? "Чехол MagSafe" : "DualSense Edge",
      quantity: 1,
      unitPrice: index === 1 ? "5500" : "23500",
      lineAmount: index === 1 ? "5500" : "23500",
      attributes: index === 1 ? {} : { Описание: "беспроводной геймпад" },
    });
  o.deliveryAmount = index === 1 ? "3500" : index <= 4 ? "3500" : "0";
  if (index === 5) {
    o.number = "MJL-001052";
    o.history = [
      {
        id: "e-ready",
        createdAt: "2026-10-12T10:00:00Z",
        statusName: "Передан в СДЭК",
        clientMessage: "Передан в СДЭК",
      },
    ];
  }
  if (index === 6) {
    Object.assign(o, {
      number: "MJL-001041",
      previewName: "GoPro HERO13",
      statusName: "Получен",
      isCompleted: true,
      paymentStatus: "paid",
      total: "32000",
      delivery: { ...o.delivery, deliveredAt: "2026-10-15T12:00:00Z" },
    });
  }
  const labels = [
    "Выкуплен в США",
    "На складе в США",
    "Отправлен из США",
    "В транзитной стране",
    "Отправлен в Россию",
    "В Москве",
    "Передан в СДЭК",
    "Получен",
  ];
  o.schedule = o.schedule.map((s, i) => ({
    ...s,
    name: labels[i],
    completedAt:
      i < (index === 5 ? 6 : 3)
        ? `2026-10-${String(4 + i * 2).padStart(2, "0")}T10:00:00Z`
        : null,
    startedAt: i === (index === 5 ? 6 : 3) ? "2026-10-10T10:00:00Z" : null,
    description: i === 4 ? "1–3 дн" : "",
    expectedFrom: i === 7 ? "2026-10-21" : o.expectedFrom,
    expectedTo: i === 7 ? "2026-10-21" : o.expectedTo,
  }));
  for (const [i, step] of o.schedule.entries()) {
    if (i > 3 && i < 7 && index !== 5) {
      delete step.expectedFrom;
      delete step.expectedTo;
    }
    if (index === 5 && i < 6)
      step.completedAt = `2026-10-${String(4 + i).padStart(2, "0")}T10:00:00Z`;
    if (index === 5 && i === 6) step.startedAt = "2026-10-12T10:00:00Z";
  }
  if (index === 5)
    Object.assign(o.schedule[7], {
      name: "Получение",
      expectedFrom: "2026-10-24",
      expectedTo: "2026-10-24",
    });
  return result;
}
