import { reactive } from "vue";
import { rows, manager } from "./unified-session.js";
export const basket = reactive({ items: [] });
export const preferences = reactive({ statuses: true, haptics: true });
let sequence = 1071;
export function createLocalOrder(items) {
  const existing = rows.find(
    (o) => o.localBasket && o.paymentStatus !== "paid",
  );
  const id =
    existing?.id ||
    `d1000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
  const total = items.reduce((s, x) => s + x.price * x.quantity, 0);
  const order = {
    id,
    number: existing?.number || `MJL-${String(sequence++).padStart(6, "0")}`,
    localBasket: true,
    source: "catalog",
    previewName:
      items[0].name + (items.length > 1 ? " и ещё " + (items.length - 1) : ""),
    statusCode: "awaiting_confirmation",
    statusName: "Ждёт оплаты",
    paymentStatus: "unpaid",
    isCompleted: false,
    currency: "RUB",
    total,
    itemCount: items.length,
    quantityCount: items.reduce((s, x) => s + x.quantity, 0),
    expectedFrom: "2026-11-12",
    expectedTo: "2026-11-18",
    createdAt: new Date().toISOString(),
    items: items.map((x) => ({
      id: x.key,
      name: x.name,
      quantity: x.quantity,
      unitPrice: x.price,
      lineAmount: x.price * x.quantity,
      imageUrl: x.image,
      attributes: { Вариант: x.subtitle },
    })),
    delivery: existing?.delivery || {
      recipientName: "Смирнов Алексей Игоревич",
      phone: "+7 912 345-67-89",
      method: "cdek_pickup",
      pickupCode: "",
    },
    history: [],
    chatPresentation: manager,
    chatPreview: { text: "Заказ сохранён", time: "сейчас", unread: 0 },
  };
  if (existing) Object.assign(existing, order);
  else rows.unshift(order);
  return id;
}
export const demoState = reactive({ payment: "success" });
