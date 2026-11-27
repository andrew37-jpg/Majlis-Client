import type { Order } from "../types/domain";
import { orderStatus } from "./order-status.ts";

export function hasReceiptDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function isReceivedOrder(order?: Order | null): boolean {
  const kind = orderStatus(order?.statusCode).kind;
  return kind === "received" || (kind !== "cancelled" && hasReceiptDate(order?.delivery?.deliveredAt));
}

const receiptTimeZone = "Europe/Moscow";
const receiptDates = {
  long: new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: receiptTimeZone }),
  short: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", timeZone: receiptTimeZone }),
};

export function receivedDate(value: unknown, format: keyof typeof receiptDates = "long") {
  return hasReceiptDate(value) ? receiptDates[format].format(new Date(value)) : "";
}
