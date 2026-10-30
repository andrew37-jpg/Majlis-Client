import type { Order } from "../types/domain";
import { paymentState } from "./payments.ts";

// Server payment/status fields decide availability. A URL flag never proves payment.
export function orderPaymentAction(order?: Order | null) {
  if (
    !order ||
    order.isCompleted ||
    paymentState(order).paid ||
    paymentState(order).refunded ||
    order.payment?.requiresReview
  )
    return null;
  if (!["awaiting_confirmation", "awaiting_payment"].includes(order.statusCode || ""))
    return null;
  const state = paymentState(order);
  if (state.creating || state.checking) return "check";
  if (order.statusCode === "awaiting_confirmation" && !order.clientConfirmedAt)
    return "pay";
  return state.canPrepare || state.checkoutUrl ? "pay" : null;
}

export function orderLocation(id: string, mode = "details", from?: string) {
  const query: Record<string, string> =
    mode === "history"
      ? { details: "1", history: "1" }
      : mode === "checkout"
        ? { checkout: "1" }
        : { details: "1" };
  if (["home", "profile"].includes(from || "")) query.from = from!;
  return { path: `/orders/${id}`, query };
}

export const usesOrderDetails = (query: Record<string, unknown>) =>
  query.details === "1" || query.history === "1";
export const orderBackLocation = (query: Record<string, unknown>) =>
  query.from === "home" ? "/" : query.from === "profile" ? "/profile" : "/orders";

export function orderEntryView(order: Order | null | undefined, query: Record<string, unknown>) {
  if (usesOrderDetails(query)) return "details";
  if (paymentState(order).paid)
    return query.checkout === "1" ? "success" : "details";
  return orderPaymentAction(order) ? "checkout" : "details";
}
