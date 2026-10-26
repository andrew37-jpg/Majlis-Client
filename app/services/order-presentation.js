import { dateRange } from "./adapters/order.js";
import { scheduleRows } from "./order-schedule.js";
export function dateParts(from, to) {
  const label = dateRange(from, to),
    m = label.match(/^(\d+(?:–\d+)?)\s+([^\s]+)$/u);
  return m ? { days: m[1], unit: m[2].slice(0, 3), label } : { label };
}
export function orderProgress(order) {
  const steps = scheduleRows(order?.schedule);
  const active = steps.findIndex((s) => s.state === "active");
  const done = steps.filter((s) => s.state === "completed").length;
  const current =
    active >= 0 ? active : steps.findIndex((s) => s.state === "planned");
  return {
    steps,
    current,
    done,
    total: steps.length,
    next:
      steps.find(
        (s, i) => s.state === "planned" && (active < 0 || i > active),
      ) || null,
  };
}
