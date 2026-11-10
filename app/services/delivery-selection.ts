import type { Order } from "../types/domain";
// Office address confirmed by the MAJLIS owner.
export const OFFICE_ADDRESS = "Иваново, улица Зверева, дом 8";
export function isMoscow(city?: string | null) {
  return String(city || "").trim().toLowerCase().replace(/^г[.]?\s*/, "") === "москва";
}
export function deliveryMode(order?: Order | null) {
  const d = order?.delivery;
  if (d?.deliveryType === "ivanovo_office" || d?.method === "ivanovo_office")
    return "office";
  // An explicit CDEK selection takes precedence over the city.
  if (
    d?.pickupCode ||
    d?.deliveryType === "cdek_pickup" ||
    d?.method === "cdek_pickup"
  )
    return "cdek";
  return isMoscow(d?.city) ? "courier" : "cdek";
}
export function deliveryTitle(order: Order | null | undefined, pickupAddress?: string | null) {
  const d = order?.delivery;
  if (deliveryMode(order) === "office") return `Самовывоз · ${OFFICE_ADDRESS}`;
  if (deliveryMode(order) === "courier")
    return d?.address
      ? `Курьер · ${d.address}`
      : "Укажите адрес курьера в Москве";
  return pickupAddress || d?.address || d?.pickupCode
    ? `СДЭК · ${pickupAddress || d?.address || d?.pickupCode}`
    : "Выбрать пункт СДЭК";
}

// Saved order delivery is already a selection, including manager-entered addresses.
// Never clear it just because the legacy requiresDeliverySelection flag remains true.
export function requiresDeliveryChoice(order?: Order | null) {
  const delivery = order?.delivery;
  const present = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0;
  if (
    delivery?.deliveryType === "ivanovo_office" ||
    delivery?.method === "ivanovo_office"
  )
    return false;
  if (present(delivery?.pickupCode) || present(delivery?.address)) return false;
  if (order?.clientConfirmedAt) return false;
  if (typeof order?.requiresDeliverySelection === "boolean")
    return order.requiresDeliverySelection;
  return true;
}
