import type { Order } from "../types/domain";

// Presentation only: never infer readiness or dispatch from a city/carrier.
export function orderDestination(order?: Order | null) {
  const delivery = order?.delivery;
  const method = delivery?.deliveryType || delivery?.method;
  const city =
    delivery?.city?.trim() || (method === "ivanovo_office" ? "Иваново" : "");
  const carrier = delivery?.carrier?.trim().toLowerCase();
  const kind =
    method === "ivanovo_office" || carrier === "office"
      ? "Самовывоз"
      : method === "cdek_pickup" ||
          (carrier === "cdek" && !!delivery?.pickupCode)
        ? "СДЭК · ПВЗ"
        : carrier === "cdek"
          ? "СДЭК"
          : "Получение";
  const place =
    city ||
    delivery?.pickupName?.trim() ||
    delivery?.address?.trim() ||
    delivery?.pickupCode?.trim();
  return { city, kind, label: [kind, place || "место не указано"].join(" · ") };
}
