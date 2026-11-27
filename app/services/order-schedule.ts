import type { OrderStatusEvent } from "../types/order-contract";
import { orderStatus } from "./order-status.ts";
// Every transition is kept, including repeat codes and equal timestamps.
export function statusHistoryRows(history?: readonly OrderStatusEvent[] | null, currentCode?: string | null) {
  const occurrences = new Map<string, number>();
  const rows = (history || []).map((event, index) => {
    const identity = `${event.statusCode}:${event.changedAt}`;
    const occurrence = occurrences.get(identity) || 0;
    occurrences.set(identity, occurrence + 1);
    const timestamp = Date.parse(event.changedAt);
    return {
      key: `${identity}:${occurrence}`, event, index,
      timestamp: Number.isFinite(timestamp) ? timestamp : 0,
      name: orderStatus(event.statusCode).name,
      description: orderStatus(event.statusCode).description,
      startedAt: event.changedAt,
      state: "completed" as "completed" | "active",
    };
  }).sort((a, b) => a.timestamp - b.timestamp || a.index - b.index);
  const last = rows.at(-1);
  if (last && last.event.statusCode === currentCode) last.state = "active";
  return rows;
}
