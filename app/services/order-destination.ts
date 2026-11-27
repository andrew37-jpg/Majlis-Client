import {
  confirmedDelivery,
  deliveryLabels,
  pickupPointLocation,
  officeAddress,
} from "./delivery-method.ts";
import { deliveryArea, OFFICE_ADDRESS } from "./delivery-geography.ts";
import type { Order } from "../types/domain";

// Presentation only: never infer readiness or dispatch from a city/carrier.
export function orderDestination(order?: Order | null) {
  const delivery = order?.delivery;
  const method = confirmedDelivery(order);
  const city =
    delivery?.city?.trim() || (method === "ivanovo_office" ? "Иваново" : "");
  const kind = deliveryLabels[method];
  if (method === "cdek_pickup") {
    const label = [kind, pickupPointLocation(delivery)]
      .filter(Boolean)
      .join(" · ");
    return { city, kind, label };
  }
  const area = deliveryArea(city, delivery?.address);
  if (method === "unknown") {
    // Describe what can be arranged without presenting it as a saved method.
    const guidance = {
      moscow: "Доступна доставка курьером по Москве",
      region: "Курьер до 30 км от МКАД · зону уточнит менеджер",
      ivanovo: `Доступен самовывоз · ${OFFICE_ADDRESS}`,
      other: `Доступна доставка СДЭК · ${city}`,
      unknown: [
        kind,
        delivery?.address?.trim() ||
          delivery?.pickupName?.trim() ||
          "место не указано",
      ].join(" · "),
    };
    return { city, kind, label: guidance[area] };
  }
  const place =
    officeAddress(order) ||
    city ||
    delivery?.pickupName?.trim() ||
    delivery?.address?.trim();
  return { city, kind, label: [kind, place || "место не указано"].join(" · ") };
}
