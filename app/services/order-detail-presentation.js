import { homePresentation } from "./home-presentation.js";
import { eventDate, calendarDate } from "./adapters/order.js";
export function detailPresentation(order) {
  const base = homePresentation(order);
  const delivered =
    typeof order?.delivery?.deliveredAt === "string" &&
    Number.isFinite(Date.parse(order.delivery.deliveredAt));
  const kind = delivered ? "received" : base.kind;
  const count =
    order?.quantityCount ??
    order?.items?.reduce(
      (total, item) => total + (Number(item.quantity) || 0),
      0,
    );
  return {
    ...base,
    kind,
    count,
    showProgress: ["transit", "ready"].includes(kind),
    paymentLabel:
      order?.paymentStatus === "paid"
        ? "Оплачено полностью"
        : kind === "payment"
          ? "Ждёт оплаты"
          : kind === "checking"
            ? "Проверяем оплату"
            : order?.paymentLabel || "Статус оплаты уточняется",
    action: ["payment", "checking"].includes(kind)
      ? "checkout"
      : kind === "ready"
        ? "tracking"
        : null,
  };
}
export function detailTimeline(order) {
  const view = homePresentation(order);
  if (view.progress.steps.length)
    return view.progress.steps.map((s, index) => {
      const raw = order.schedule?.[index];
      const expected =
        raw &&
        calendarDate(raw.expectedTo) &&
        (!raw.expectedFrom ||
          (calendarDate(raw.expectedFrom) &&
            raw.expectedFrom <= raw.expectedTo))
          ? eventDate(raw.expectedTo + "T00:00:00Z")
          : "";
      return {
        ...s,
        date: s.completedAt
          ? eventDate(s.completedAt)
          : s.startedAt
            ? eventDate(s.startedAt)
            : expected
              ? "≈ " + expected
              : "—",
      };
    });
  return (order?.history || []).map((e, index) => ({
    key: e.id || index,
    name: e.statusName || e.clientMessage || "Событие",
    description:
      e.clientMessage && e.clientMessage !== e.statusName
        ? e.clientMessage
        : "",
    state: "completed",
    date: eventDate(e.createdAt),
  }));
}
