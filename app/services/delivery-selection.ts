import type { Order } from "../types/domain";
import { confirmedDelivery, deliveryLabels, pickupPointLocation, isMoscow } from "./delivery-method.ts";
export { isMoscow } from "./delivery-method.ts";
// Office address confirmed by the MAJLIS owner.
export const OFFICE_ADDRESS = "Иваново, улица Зверева, дом 8";
// Initial suggestion only. It never becomes a command until the customer chooses.
export function deliveryMode(order?: Order | null) {
  const method = confirmedDelivery(order);
  if (method === "conflict") return null;
  if (method === "office" || method === "ivanovo_office") return "office";
  if (method === "unknown" && isMoscow(order?.delivery?.city)) return "courier";
  return "cdek";
}
export function deliveryTitle(order: Order | null | undefined, pickupAddress?: string | null) {
  const method = confirmedDelivery(order);
  const d = order?.delivery;
  if (method === "conflict") return deliveryLabels.conflict;
  if (method === "unknown") return d?.address?.trim() || "Способ получения не указан";
  if (method === "cdek_pickup") {
    const place = pickupAddress?.trim() || pickupPointLocation(d);
    return [deliveryLabels[method], place].filter(Boolean).join(" · ");
  }
  const pointAddress = method === "cdek" ? pickupAddress : undefined;
  const place = pointAddress || d?.address || d?.pickupName ||
    (method === "ivanovo_office" ? OFFICE_ADDRESS : d?.city);
  return [deliveryLabels[method], place].filter(Boolean).join(" · ");
}

// Saved order delivery is already a selection, including manager-entered addresses.
// Never clear it just because the legacy requiresDeliverySelection flag remains true.
export function requiresDeliveryChoice(order?: Order | null) {
  const delivery = order?.delivery;
  const present = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0;
  const method = confirmedDelivery(order);
  if (method === "conflict") return true;
  if (method === "ivanovo_office" || method === "office")
    return false;
  if (present(delivery?.pickupCode) || present(delivery?.address)) return false;
  if (order?.clientConfirmedAt) return false;
  if (typeof order?.requiresDeliverySelection === "boolean")
    return order.requiresDeliverySelection;
  return true;
}
