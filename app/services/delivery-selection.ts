import type { Order } from "../types/domain";
import {
  confirmedDelivery,
  deliveryLabels,
  pickupPointLocation,
  officeAddress,
} from "./delivery-method.ts";
import { deliveryArea } from "./delivery-geography.ts";

export function deliveryTitle(
  order: Order | null | undefined,
  pickupAddress?: string | null,
) {
  const method = confirmedDelivery(order);
  const d = order?.delivery;
  if (method === "conflict") return deliveryLabels.conflict;
  if (method === "unknown")
    return d?.address?.trim() || "Способ получения не указан";
  if (method === "cdek_pickup") {
    const place = pickupAddress?.trim() || pickupPointLocation(d);
    return [deliveryLabels[method], place].filter(Boolean).join(" · ");
  }
  const pointAddress = method === "cdek" ? pickupAddress : undefined;
  const place =
    pointAddress ||
    officeAddress(order) ||
    d?.address ||
    d?.pickupName ||
    d?.city;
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
  if (method === "ivanovo_office" || method === "office") return false;
  if (present(delivery?.pickupCode)) return false;
  if (
    present(delivery?.address) &&
    (method !== "unknown" ||
      deliveryArea(delivery?.city, delivery?.address) !== "region")
  )
    return false;
  if (order?.clientConfirmedAt) return false;
  if (typeof order?.requiresDeliverySelection === "boolean")
    return order.requiresDeliverySelection;
  return true;
}
