import { hasReceiptDate } from "./receipt.ts";
import type { Order } from "../types/domain";
import { orderPaymentAction } from "./order-navigation.ts";
import { orderStatus, orderStatusLabel } from "./order-status.ts";
import { statusHistoryRows } from "./order-schedule.ts";
import { orderProgress, orderStageLabel } from "./order-presentation.ts";
import { paymentState } from "./payments.ts";
import { calendarDate, eventDate } from "./adapters/order.ts";

// Presentation derives only from existing DTO facts; no new backend fields/codes.
export function homePresentation(order?: Order | null) {
  const progress = orderProgress(order);
  const payment = orderPaymentAction(order);
  const cancelled =
    orderStatus(order?.statusCode).kind === "cancelled";
  const ready =
    !hasReceiptDate(order?.delivery?.deliveredAt) &&
    orderStatus(order?.statusCode).kind === "ready";
  const kind =
    payment === "check"
      ? "checking"
      : payment === "pay"
        ? "payment"
        : cancelled
          ? "cancelled"
          : ready
            ? "ready"
            : orderStatus(order?.statusCode).kind === "unknown" ? "unknown" : "transit";
  const step = progress.steps[progress.current];
  const lastEvent = statusHistoryRows(order?.statusHistory, order?.statusCode).at(-1);
  return {
    kind,
    progress,
    lastEvent,
    eventLabel: orderStatusLabel(lastEvent?.event.statusCode || order?.statusCode),
    statusPill: order?.statusCode === "confirmed" ? "Подтверждён"
      : progress.current >= 0 ? "Поставка" : orderStatusLabel(order?.statusCode),
    step,
    refunded: cancelled && paymentState(order).refunded,
    stage: progress.awaitingSupply
      ? "Подготовка к поставке" : order?.statusCode === "confirmed"
      ? `${progress.total} этапов поставки` : orderStageLabel(order),
    route: progress.current >= 0 ? orderStatusLabel(order?.statusCode) : "Поставка в Москву",
    next: progress.next,
  };
}

export function homeEventTime(value: string | undefined, now = Date.now()) {
  const time = Date.parse(value || ""),
    delta = now - time;
  if (!Number.isFinite(time)) return "—";
  if (delta < 0 || delta >= 86400000) return eventDate(value);
  if (delta < 60000) return "только что";
  if (delta < 3600000) return `${Math.floor(delta / 60000)} мин назад`;
  return `${Math.floor(delta / 3600000)} ч назад`;
}
export function homeDateRange(from?: string | null, to?: string | null) {
  if (!from || !calendarDate(from) || (to && (!calendarDate(to) || to < from)))
    return "Срок уточняется";
  const full = (value: string) =>
    new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(calendarDate(value)!);
  if (!to || from === to) return full(from);
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${Number(from.slice(8))}–${full(to)}`
    : `${full(from)} – ${full(to)}`;
}
