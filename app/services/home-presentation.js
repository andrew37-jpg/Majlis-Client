import { orderPaymentAction } from "./order-navigation.js";
import { orderProgress } from "./order-presentation.js";
import { paymentState } from "./payments.js";
import { dateRange, calendarDate, eventDate } from "./adapters/order.js";

// Presentation derives only from existing DTO facts; no new backend fields/codes.
export function homePresentation(order) {
  const progress = orderProgress(order);
  const payment = orderPaymentAction(order);
  const cancelled =
    order?.isCompleted === true && /отмен/iu.test(order.statusName || "");
  const ready =
    !order?.delivery?.deliveredAt &&
    /^(можно забирать|готов к выдаче)$/iu.test(order?.statusName || "");
  const kind =
    payment === "check"
      ? "checking"
      : payment === "pay"
        ? "payment"
        : cancelled
          ? "cancelled"
          : ready
            ? "ready"
            : "transit";
  const step = progress.steps[progress.current];
  const rawStep = order?.schedule?.[progress.current];
  const baseline =
    rawStep &&
    calendarDate(rawStep.baselineFrom) &&
    calendarDate(rawStep.baselineTo)
      ? dateRange(rawStep.baselineFrom, rawStep.baselineTo)
      : "";
  const delayed =
    !!rawStep &&
    !!baseline &&
    ((calendarDate(rawStep.expectedTo) &&
      rawStep.expectedTo > rawStep.baselineTo) ||
      (calendarDate(rawStep.expectedFrom) &&
        rawStep.expectedFrom > rawStep.baselineFrom));
  return {
    kind,
    progress,
    delayed,
    hasBaseline: !!baseline,
    baseline,
    step,
    refunded: cancelled && paymentState(order).refunded,
    stage:
      progress.current >= 0
        ? `${step.name} · ${progress.current + 1} из ${progress.total}`
        : order?.statusName,
    // route is the documented server route label, not an inferred origin country.
    route: order?.route || "",
    next: progress.next,
  };
}

export function homeEventTime(value, now = Date.now()) {
  const time = Date.parse(value),
    delta = now - time;
  if (!Number.isFinite(time)) return "—";
  if (delta < 0 || delta >= 86400000) return eventDate(value);
  if (delta < 60000) return "только что";
  if (delta < 3600000) return `${Math.floor(delta / 60000)} мин назад`;
  return `${Math.floor(delta / 3600000)} ч назад`;
}
export function homeDateRange(from, to) {
  if (!calendarDate(from) || (to && (!calendarDate(to) || to < from)))
    return "Срок уточняется";
  const full = (value) =>
    new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(calendarDate(value));
  if (!to || from === to) return full(from);
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${Number(from.slice(8))}–${full(to)}`
    : `${full(from)} – ${full(to)}`;
}
