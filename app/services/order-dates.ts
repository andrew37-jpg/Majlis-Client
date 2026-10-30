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
