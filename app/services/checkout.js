import { compareDecimal } from "./decimal.js";
import { requiresDeliveryChoice } from "./delivery.js";
import { paymentState } from "./payments.js";

// Only server DTOs enter this decision. No fallback products, totals or local paid flags.
export function checkoutDecision(order, previous, confirmed, now = Date.now()) {
  const state = paymentState(order, now);
  if (state.paid && !state.refunded) return "success";
  if (!order?.id || !Array.isArray(order.items) || !order.items.length)
    throw new Error("Состав заказа не загружен. Обновите данные заказа.");
  if (
    compareDecimal(order.total, "0") === null ||
    compareDecimal(order.total, "0") <= 0 ||
    !order.currency
  )
    throw new Error(
      "Сумма или валюта заказа не подтверждена сервером. Обновите заказ.",
    );
  if (
    previous &&
    ["revision", "total", "currency"].some(
      (key) => String(previous[key]) !== String(order[key]),
    )
  )
    throw new Error(
      "Данные заказа обновились. Проверьте сумму и состав перед оплатой.",
    );
  const expiry = Date.parse(order.price_valid_until || "");
  if (Number.isFinite(expiry) && expiry <= now)
    throw new Error(
      "Срок действия цены истёк. Уточните актуальную стоимость у менеджера.",
    );
  if (!order.delivery?.recipientName?.trim() || !order.delivery?.phone?.trim())
    return "recipient";
  if (requiresDeliveryChoice(order)) return "pickup";
  if (state.review) throw new Error("Платёж требует проверки менеджером.");
  if (state.creating || state.checking) return "checking";
  if (!state.canConfirm && !state.canPrepare && !state.checkoutUrl)
    throw new Error("Оплата недоступна для текущего состояния заказа.");
  if (!confirmed)
    throw new Error("Подтвердите получателя, состав и место получения заказа.");
  return "payment";
}
