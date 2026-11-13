import type { Order } from "../types/domain";

export function isMoscow(city?: string | null) {
  return (
    (city || "")
      .trim()
      .toLowerCase()
      .replace(/^г[.]?\s*/, "") === "москва"
  );
}

// Read only documented signals. A city helps choose options but does not assign a carrier.
export function confirmedDelivery(order?: Order | null, moscowCourier = false) {
  const d = order?.delivery;
  const city = typeof d?.city === "string" ? d.city.trim() : "";
  const methods = [d?.method, d?.deliveryType].filter(Boolean);
  const carrier =
    typeof d?.carrier === "string" ? d.carrier.trim().toLowerCase() : "";
  const ivanovo = methods.includes("ivanovo_office");
  const office = ivanovo || carrier === "office";
  const point =
    methods.includes("cdek_pickup") ||
    (typeof d?.pickupCode === "string" && !!d.pickupCode.trim());
  const cdek = point || carrier === "cdek";
  const courier = moscowCourier && isMoscow(city);
  if (
    (office && cdek) ||
    (courier && (office || cdek)) ||
    (ivanovo && city && city.toLowerCase() !== "иваново") ||
    new Set(methods).size > 1
  )
    return "conflict";
  if (ivanovo) return "ivanovo_office";
  if (office) return "office";
  if (point) return "cdek_pickup";
  if (cdek) return "cdek";
  return courier ? "courier" : "unknown";
}
export const deliveryLabels = {
  office: "Самовывоз",
  ivanovo_office: "Самовывоз",
  cdek: "СДЭК",
  cdek_pickup: "Пункт выдачи СДЭК",
  courier: "Курьер по Москве",
  unknown: "Получение",
  conflict: "Способ уточняется",
} as const;

export function pickupPointLocation(delivery: Order["delivery"]) {
  const code = delivery?.pickupCode?.trim();
  return [delivery?.address, delivery?.pickupName, delivery?.city]
    .map((value) => value?.trim())
    .find((value) => value && value !== code);
}
