import { paymentState } from "../payments.ts";
import { orderStatus } from "../order-status.ts";
import type { Order } from "../../types/domain";
import { decimal, decimalMoney } from "../decimal.ts";
import { isRecord } from "../../utils/errors";
export const numeric = (v: unknown) => {
  if (typeof v !== "number" && typeof v !== "string") return null;
  if (typeof v === "string" && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v))
    return null;
  return Number.isFinite(Number(v)) ? Number(v) : null;
};
export function orderThumbnailItem(order: Pick<Order, "items">) {
  return order.items?.find((item) => item.imageUrl?.trim());
}

export function adaptOrder(dto: Order) {
  if (!dto || typeof dto !== "object" || Array.isArray(dto))
    throw new Error("Некорректные данные заказа.");
  for (const key of ["items", "statusHistory"] as const)
    if (dto[key] != null && (!Array.isArray(dto[key]) || !dto[key].every(isRecord)))
      throw new Error("Некорректные данные заказа.");
  const payment = paymentState(dto);
  return {
    ...dto,
    total: decimal(dto.total),
    itemCount: numeric(dto.itemCount),
    quantityCount: numeric(dto.quantityCount),
    statusName: orderStatus(dto.statusCode).name,
    statusDescription: orderStatus(dto.statusCode).description,
    paymentLabel:
      payment.paid
        ? "Оплачено"
        : payment.refunded
          ? "Возвращено"
          : "Статус оплаты уточняется",
    items: dto.items?.map((i) => ({
      ...i,
      quantity: numeric(i.quantity),
      unitPrice: decimal(i.unitPrice),
      lineAmount: decimal(i.lineAmount),
    })),
    statusHistory: dto.statusHistory ?? null,
    delivery: dto.delivery || null,
  };
}
// Status labels are local; statusCode and payment facts remain server-owned.
export const money = decimalMoney;
// Split display only; all amounts still come from the same money() result.
export function splitMoneyLabel(label: unknown) {
  const parts = String(label).match(/^(.*\d)[\s\u00a0]+([^\d]+)$/u);
  return parts
    ? { amount: parts[1], unit: parts[2] }
    : { amount: String(label), unit: "" };
}
export function calendarDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d));
  return date.toISOString().slice(0, 10) === value ? date : null;
}
export function dateLabel(value?: string | null) {
  const date = calendarDate(value);
  return date
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
        .format(date)
        .replace(".", "")
    : "Срок уточняется";
}
export function dateRange(a?: string | null, b?: string | null) {
  if (!a || !calendarDate(a)) return "Срок уточняется";
  if (b && (!calendarDate(b) || b < a)) return "Срок уточняется";
  if (!b || a === b) return dateLabel(a);
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${Number(a.slice(8))}–${dateLabel(b)}`
    : `${dateLabel(a)} – ${dateLabel(b)}`;
}
export function eventDate(value?: string | null) {
  return value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      }).format(new Date(value))
    : "—";
}
