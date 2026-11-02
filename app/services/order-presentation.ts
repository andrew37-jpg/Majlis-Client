import type { Order } from "../types/domain";
import { dateRange } from "./adapters/order.ts";
import { statusHistoryRows } from "./order-schedule.ts";
import { orderStatusLabel, supplyStatuses } from "./order-status.ts";
import { supplyDates, supplyDateLabel } from "./order-dates.ts";
export function dateParts(from?: string | null, to?: string | null) {
  const label = dateRange(from, to),
    m = label.match(/^(\d+(?:–\d+)?)\s+([^\s]+)$/u);
  return m ? { days: m[1], unit: m[2]!.slice(0, 3), label } : { label };
}
export function supplyDateParts(order?: Order | null) {
  const { from, to } = supplyDates(order);
  return { ...dateParts(from, to), label: supplyDateLabel(order) };
}
export function orderProgress(order?: Order | null) {
  const history = statusHistoryRows(order?.statusHistory, order?.statusCode);
  const current = supplyStatuses.findIndex(s => s.code === order?.statusCode);
  const hasSupply = current >= 0 || history.some(row => supplyStatuses.some(s => s.code === row.event.statusCode));
  // Confirmation precedes the supply plan; it is not proof of a purchased item.
  const awaitingSupply = order?.statusCode === "confirmed" && !hasSupply;
  const steps = hasSupply || order?.statusCode === "confirmed" ? supplyStatuses.map((status, index) => {
    const visits = history.filter(row => row.event.statusCode === status.code);
    const lastVisit = visits.at(-1);
    return {
      key: status.code, name: status.name, label: status.nextName || orderStatusLabel(status.code), description: status.description,
      workingDayLabel: status.workingDays?.[0] === status.workingDays?.[1] ? "рабочий день" : "рабочие дни",
      workingDayValue: status.workingDays ? status.workingDays[0] === status.workingDays[1]
        ? String(status.workingDays[0]) : status.workingDays.join("–") : "",
      startedAt: lastVisit?.startedAt || null,
      state: index === current ? "active" : lastVisit ? "completed" : "planned",
    };
  }) : [];
  return {
    steps, current, awaitingSupply,
    done: steps.filter(step => step.state === "completed").length,
    total: steps.length,
    next: current >= 0 ? steps[current + 1] || null : awaitingSupply ? steps[0] || null : null,
  };
}

// List rows need no history traversal to display the current stage.
export function orderStageLabel(order?: Order | null): string {
  const current = supplyStatuses.findIndex(status => status.code === order?.statusCode);
  const label = orderStatusLabel(order?.statusCode);
  return current >= 0 ? `${label} · ${current + 1}\u00a0из\u00a0${supplyStatuses.length}` : label;
}
