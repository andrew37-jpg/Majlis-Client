import { statusHistoryRows } from "./order-schedule.ts";
import type { Order } from "../types/domain";
import { homePresentation } from "./home-presentation.ts";
import { eventDate } from "./adapters/order.ts";
export function detailPresentation(order?: Order | null) {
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
export function detailTimeline(order?: Order | null) {
  return statusHistoryRows(order?.statusHistory, order?.statusCode).map(row => ({
    ...row,
    date: eventDate(row.startedAt),
  }));
}
