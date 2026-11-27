import type { Order } from "../types/domain";
import { calendarDate, dateRange } from "./adapters/order.ts";
// Top-level dates are the Moscow supply window, never last-mile delivery.
export function supplyDates(order?: Order | null) {
  return order?.supplyPlanPending === true
    ? { from: null, to: null }
    : { from: order?.expectedFrom, to: order?.expectedTo };
}
export function supplyDateLabel(order?: Order | null) {
  if (order?.supplyPlanPending === true) return "Дата рассчитывается";
  const { from, to } = supplyDates(order);
  return dateRange(from, to);
}
export function hasSupplyDate(order: Order) {
  const { from, to } = supplyDates(order);
  return !!calendarDate(from) && (!to || (!!calendarDate(to) && to >= from!));
}
export function supplyOnDay(order: Order, date: string) {
  return hasSupplyDate(order) && date >= order.expectedFrom! && date <= (order.expectedTo || order.expectedFrom)!;
}
export function buyerDeliveryDateLabel(order?: Order | null) {
  return dateRange(order?.delivery?.expectedFrom, order?.delivery?.expectedTo);
}

// Prefer the customer's delivery window. A Moscow date is never relabelled as last-mile delivery.
export function orderArrival(order?: Order | null) {
  const delivery = order?.delivery;
  const validWindow = (from?: string | null, to?: string | null) =>
    !!calendarDate(from) && (!to || (!!calendarDate(to) && to >= from!));
  if (validWindow(delivery?.expectedFrom, delivery?.expectedTo)) return {
    from: delivery?.expectedFrom, to: delivery?.expectedTo, source: "delivery" as const,
    label: buyerDeliveryDateLabel(order),
    caption: delivery?.city?.trim() ? `ожидаемое поступление · ${delivery.city.trim()}` : "ожидаемый срок доставки",
  };
  if (order && hasSupplyDate(order)) return {
    ...supplyDates(order), source: "supply" as const, label: supplyDateLabel(order), caption: "плановое поступление в Москву",
  };
  return { from: null, to: null, source: null,
    label: order?.supplyPlanPending ? "Дата рассчитывается" : "Дата пока не назначена",
    caption: "ожидаемая дата поступления",
  };
}
