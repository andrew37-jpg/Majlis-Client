import { calendarDate, dateRange } from "./adapters/order.js";

const timestamp = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value))
    ? value
    : null;
const range = (from, to) =>
  calendarDate(from) && (!to || (calendarDate(to) && to >= from))
    ? dateRange(from, to)
    : null;

// Preserve the server sequence. Planned dates are never treated as completion.
export function scheduleRows(schedule) {
  if (!Array.isArray(schedule)) return [];
  return schedule
    .filter((step) => step && typeof step === "object")
    .map((step, index) => {
      const completedAt = timestamp(step.completedAt),
        startedAt = timestamp(step.startedAt);
      return {
        key: `${step.stage ?? "step"}-${index}`,
        name:
          typeof step.name === "string" && step.name.trim()
            ? step.name
            : "Этап без названия",
        description:
          typeof step.description === "string" ? step.description : "",
        expected: range(step.expectedFrom, step.expectedTo),
        baseline: range(step.baselineFrom, step.baselineTo),
        startedAt,
        completedAt,
        state: completedAt ? "completed" : startedAt ? "active" : "planned",
      };
    });
}
