import { orderReferenceFixture } from "./order-reference.js";
export function paymentReferenceFixture(name) {
  const index = Number(name.match(/^payment-ref-([1-8])$/)?.[1]);
  if (!index) return null;
  const fixture = orderReferenceFixture(
    index === 8 ? "order-ref-2" : "order-ref-1",
  );
  const o = fixture.orders[0];
  o.delivery = {
    ...o.delivery,
    method: "cdek_pickup",
    pickupCode: "MSK93",
    phone: "+79000000000",
  };
  o.requiresDeliverySelection = false;
  if (index !== 8) {
    o.statusCode = "awaiting_payment";
    o.clientConfirmedAt = "2026-10-26T10:00:00Z";
    o.payment = {
      status: "pending",
      checkoutUrl: "https://checkout.example.test/reference-only",
      expiresAt: "2099-01-01",
      amount: o.total,
      currency: o.currency,
    };
  }
  if (index === 1) {
    o.paymentStatus = "paid";
    o.paid = o.total;
    o.statusCode = "confirmed";
    o.payment = {
      ...o.payment,
      status: "succeeded",
      confirmedAt: "2026-10-26T10:00:00Z",
      checkoutUrl: null,
    };
  }
  if (index === 2)
    o.payment = {
      ...o.payment,
      status: "failed",
      failureCode: "provider_rejected",
      checkoutUrl: null,
    };
  if (index === 3) o.number = "MJL-001063";
  if (index === 4) o.number = "MJL-001033";
  return fixture;
}
