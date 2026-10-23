// Only the server confirms payment. Opening checkout never changes payment status.
export function paymentState(order, now = Date.now()) {
  const payment = order?.payment;
  const review = payment?.requiresReview === true;
  const paid = !!payment?.confirmedAt;
  const creating = payment?.status === "creating";
  let checkoutUrl = null;
  try {
    const url = new URL(payment?.checkoutUrl);
    const expiry = payment?.expiresAt;
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!expiry ||
        (Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > now)) &&
      !review &&
      !paid &&
      !creating &&
      payment?.status !== "failed"
    )
      checkoutUrl = url.href;
  } catch {
    /* No usable checkout link yet. */
  }
  return {
    review,
    paid,
    creating,
    checkoutUrl,
    canConfirm:
      order?.requiresDeliverySelection !== true &&
      order?.statusCode === "awaiting_confirmation" &&
      !order?.clientConfirmedAt &&
      !review &&
      !paid &&
      !creating,
    canPrepare:
      order?.statusCode === "awaiting_payment" &&
      !!order?.clientConfirmedAt &&
      !review &&
      !paid &&
      !creating,
  };
}
