import type { Order } from "../types/domain";
import { dateRange } from "./adapters/order.ts";
import { statusHistoryRows } from "./order-schedule.ts";
import { supplyStatuses } from "./order-status.ts";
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
  const steps = hasSupply ? supplyStatuses.map((status, index) => {
    const visits = history.filter(row => row.event.statusCode === status.code);
    const lastVisit = visits.at(-1);
    return {
      key: status.code, name: status.name, description: status.description,
      startedAt: lastVisit?.startedAt || null,
      state: index === current ? "active" : lastVisit ? "completed" : "planned",
    };
  }) : [];
  return {
    steps, current,
    done: steps.filter(step => step.state === "completed").length,
    total: steps.length,
    next: current >= 0 ? steps[current + 1] || null : null,
  };
}
