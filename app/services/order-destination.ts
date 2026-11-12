import { confirmedDelivery, deliveryLabels } from "./delivery-method.ts";
import type { Order } from "../types/domain";

// Presentation only: never infer readiness or dispatch from a city/carrier.
export function orderDestination(order?: Order | null) {
  const delivery = order?.delivery;
  const method = confirmedDelivery(order);
  const city = delivery?.city?.trim() || (method === "ivanovo_office" ? "Иваново" : "");
  const kind = deliveryLabels[method];
  const place =
    city ||
    delivery?.pickupName?.trim() ||
    delivery?.address?.trim() ||
    delivery?.pickupCode?.trim();
  return { city, kind, label: [kind, place || "место не указано"].join(" · ") };
}
