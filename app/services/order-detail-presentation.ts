import { hasReceiptDate } from "./receipt.ts";
import { paymentState } from "./payments.ts";
import { statusHistoryRows } from "./order-schedule.ts";
import type { Order } from "../types/domain";
import { homePresentation } from "./home-presentation.ts";
import { eventDate } from "./adapters/order.ts";
import {
  orderStatus,
  orderStatusLabel,
  supplyStatuses,
} from "./order-status.ts";
export function detailPresentation(order?: Order | null) {
  const base = homePresentation(order);
  const delivered = hasReceiptDate(order?.delivery?.deliveredAt);
  const payment = paymentState(order);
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
    next: order?.isCompleted || delivered ? null : base.next,
    showProgress: ["transit", "ready"].includes(kind),
    // The current DTO status is authoritative even when history is absent or lags.
    currentLabel: orderStatusLabel(order?.statusCode),
    currentDate:
      base.lastEvent?.event.statusCode === order?.statusCode
        ? base.lastEvent?.startedAt
        : null,
    paymentLabel: payment.refunded
      ? "Возвращено"
      : payment.paid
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
  return statusHistoryRows(order?.statusHistory, order?.statusCode).map(
    (row) => ({
      ...row,
      date: eventDate(row.startedAt),
    }),
  );
}

export interface DetailTrackingRow {
  key: string;
  statusCode: string;
  source: "history" | "current" | "plan";
  name: string;
  fullName: string;
  state: "completed" | "active" | "planned";
  startedAt: string | null;
  date: string;
}

// Actual transitions are never collapsed or replaced by the reference supply plan.
export function detailTrackingRows(order?: Order | null): DetailTrackingRow[] {
  const view = detailPresentation(order);
  const finished = Boolean(order?.isCompleted || view.kind === "received");
  const rows: DetailTrackingRow[] = detailTimeline(order).map((row) => ({
    key: row.key,
    statusCode: row.event.statusCode,
    source: "history",
    name: orderStatusLabel(row.event.statusCode),
    fullName: row.name,
    state: finished ? "completed" : row.state,
    startedAt: row.date === "—" ? null : row.startedAt,
    date: row.date,
  }));
  const current = view.progress.current;
  const showSupplyPlan =
    !finished &&
    view.kind === "transit" &&
    (current >= 0 || view.progress.awaitingSupply);
  if (!showSupplyPlan) return rows;

  // statusCode confirms the current stage, but supplies no transition date itself.
  if (!rows.some((row) => row.state === "active") && order?.statusCode) {
    rows.push({
      key: `current:${order.statusCode}`,
      statusCode: order.statusCode,
      source: "current",
      name: view.currentLabel,
      fullName: orderStatus(order.statusCode).name,
      state: "active",
      startedAt: null,
      date: "—",
    });
  }
  for (const status of supplyStatuses.slice(current + 1)) {
    rows.push({
      key: `plan:${status.code}`,
      statusCode: status.code,
      source: "plan",
      name: status.nextName || orderStatusLabel(status.code),
      fullName: status.name,
      state: "planned",
      startedAt: null,
      date: "—",
    });
  }
  return rows;
}
