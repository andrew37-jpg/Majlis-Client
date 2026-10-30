import type { Order } from "../types/domain";
import { requiresDeliveryChoice } from "./delivery-selection.ts";
// Payment facts are server DTO fields, never redirect/query/local flags.
export function paymentState(order: Order | null | undefined, now = Date.now()) {
  const payment = order?.payment;
  const review = payment?.requiresReview === true;
  const refunded =
    payment?.status === "refunded" || order?.paymentStatus === "refunded";
  const paid =
    !refunded &&
    (order?.paymentStatus === "paid" ||
      !!payment?.confirmedAt ||
      payment?.status === "succeeded");
  const creating =
    payment?.status === "creating" ||
    payment?.failureCode === "creation_unknown";
  const failed = ["failed", "cancelled", "canceled", "expired"].includes(
    payment?.status || "",
  );
  let checkoutUrl = null;
  try {
    const url = new URL(payment?.checkoutUrl || ""),
      expiry = payment?.expiresAt;
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!expiry ||
        (Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > now)) &&
      !review &&
      !paid &&
      !refunded &&
      !creating &&
      !failed
    )
      checkoutUrl = url.href;
  } catch {
    /* No usable server link. */
  }
  const checking =
    !review &&
    !paid &&
    !refunded &&
    (creating || (payment?.status === "pending" && !checkoutUrl));
  return {
    review,
    paid,
    refunded,
    creating,
    checking,
    failed,
    checkoutUrl,
    canConfirm:
      (order?.requiresDeliverySelection !== true || !requiresDeliveryChoice(order)) &&
      order?.statusCode === "awaiting_confirmation" &&
      !order?.clientConfirmedAt &&
      !review &&
      !paid &&
      !refunded &&
      !creating,
    canPrepare:
      order?.statusCode === "awaiting_payment" &&
      !!order?.clientConfirmedAt &&
      !review &&
      !paid &&
      !refunded &&
      !creating &&
      (!payment || failed),
  };
}
