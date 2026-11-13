import type { Order } from "../types/domain";
import { paymentState } from "./payments.ts";
import { configurationError } from "./api/config.ts";
export { requiresDeliveryChoice } from "./delivery-selection.ts";
// Delivery can still be changed explicitly before server confirmation.
export function canChangeDelivery(order?: Order | null) {
  const state = paymentState(order);
  return (
    order?.statusCode === "awaiting_confirmation" &&
    order.clientConfirmedAt == null &&
    order.isCompleted !== true &&
    !state.paid &&
    !state.refunded &&
    !state.creating &&
    !state.review &&
    order.payment?.status !== "pending"
  );
}
export function pickupCode(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100)
    throw new Error("Выберите пункт выдачи СДЭК на карте.");
  return value.trim();
}
export function cdekWidgetOptions(config: {apiBaseUrl: string; yandexMapsKey?: string}, root: string, onChoose: (code: string) => void, onReady: () => void, destination = "Москва") {
  if (configurationError(config.apiBaseUrl))
    throw new Error("Не настроен HTTPS-адрес API для СДЭК.");
  const base = new URL(config.apiBaseUrl);
  if (!config.yandexMapsKey?.trim())
    throw new Error(
      "Карта СДЭК пока недоступна: не настроен ключ Яндекс.Карт.",
    );
  return {
    root,
    apiKey: config.yandexMapsKey.trim(),
    servicePath: new URL("/api/shipping/cdek/widget", base).href,
    from: "Москва",
    defaultLocation: destination,
    popup: false,
    hideDeliveryOptions: { door: true },
    forceFilters: { type: "PVZ" as const },
    onReady,
    onChoose(mode: string, _tariff: unknown, point?: {code?: string}) {
      if (mode === "office") onChoose(pickupCode(point?.code));
    },
  };
}
