import type { Order } from "../../app/types/domain";
import { orderStatus } from "../../app/services/order-status.ts";
import { isMoscow } from "../../app/services/delivery-selection.ts";
import { orderDestination } from "../../app/services/order-destination.ts";

// These are confirmed fulfillment facts supplied by the sender, not API status codes.
interface Fulfillment {
  moscowCourier?: boolean;
  pickupReady?: boolean;
  pickupHours?: string;
  courierInterval?: string;
}
export function orderCardData(order: Order, revision: number, facts: Fulfillment = {}) {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error("Invalid widget revision");
  const delivery = order.delivery;
  const courier = facts.moscowCourier === true && isMoscow(delivery?.city);
  const method = courier ? "Курьер по Москве" : orderDestination(order).kind;
  const pickup = method === "Самовывоз";
  const cdek = method.startsWith("СДЭК");
  const received = !!delivery?.deliveredAt;
  const ready = pickup && facts.pickupReady === true;
  const status = orderStatus(order.statusCode);
  const data = {
    revision, number: order.number || "", method,
    status: received ? "Заказ получен" : ready ? "Готов к выдаче" : status.name,
    steps: pickup ? ["Подготовка", "Готов к выдаче", "Получен"] : ["Подготовка", "Доставка", "Получен"],
    stage: received ? 2 : ready || (!pickup && delivery?.shippedAt) ? 1 : status.kind === "unknown" ? -1 : 0,
    hint: received ? "Детали доступны в заказе." : ready ? "Можно приехать за заказом." :
      pickup && status.kind === "transit" ? "Дождитесь готовности к выдаче." : "Подробности — в карточке заказа.",
    info: received ? "" : ready ? [delivery?.address, facts.pickupHours].filter(Boolean).join("\n") :
      cdek ? [delivery?.pickupName || delivery?.pickupCode, delivery?.trackingNumber].filter(Boolean).join("\n") :
      courier ? facts.courierInterval : "",
  };
  const payload = JSON.stringify(data);
  if (new TextEncoder().encode(payload).length > 1024) throw new Error("Widget chat_data exceeds 1024 bytes");
  return payload;
}

// Called by the bot after verification of chat ownership. origin is deployment configuration.
export function orderWidgetMessage(chatId: number, origin: string, orderId: string, html: string, chatData: string) {
  const base = new URL(origin);
  if (base.protocol !== "https:" || !orderId || orderId === "." || orderId === "..") {
    throw new Error("Invalid Mini App destination");
  }
  const url = new URL("/orders/" + encodeURIComponent(orderId), base.origin).href;
  return {
    chat_id: chatId, html, chat_data: chatData,
    reply_markup: { inline_keyboard: [[{ text: "Открыть заказ", web_app: { url } }]] },
  };
}
