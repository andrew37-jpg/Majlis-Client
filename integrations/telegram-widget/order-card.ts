import type { Order } from "../../app/types/domain";
import { orderStatus } from "../../app/services/order-status.ts";
import { confirmedDelivery, deliveryLabels } from "../../app/services/delivery-method.ts";
import { isReceivedOrder } from "../../app/services/receipt.ts";
import { isId } from "../../app/services/api/params.ts";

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
  const kind = confirmedDelivery(order, facts.moscowCourier);
  const method = deliveryLabels[kind];
  const courier = kind === "courier" || kind === "region_courier";
  const pickup = kind === "office" || kind === "ivanovo_office";
  const cdek = kind === "cdek" || kind === "cdek_pickup";
  const status = orderStatus(order.statusCode);
  const steps = ["Подготовка", pickup ? "Готов к выдаче" : "Доставка", "Получен"];
  const data = {
    revision, number: order.number || "", title: (order.previewName || order.items?.[0]?.name || "").slice(0, 70), method, steps,
    status: status.name,
    stage: status.kind === "unknown" ? -1 : 0,
    hint: "Подробности — в карточке заказа.",
    info: "",
  };

  if (status.kind === "cancelled") {
    data.steps = [];
    data.stage = -1;
  } else if (isReceivedOrder(order)) {
    data.status = "Заказ получен";
    data.stage = 2;
    data.hint = "Детали доступны в заказе.";
  } else if (pickup && facts.pickupReady === true) {
    data.status = "Готов к выдаче";
    data.stage = 1;
    data.hint = "Можно приехать за заказом.";
    data.info = [delivery?.address, facts.pickupHours].filter(Boolean).join("\n");
  } else {
    if (!pickup && delivery?.shippedAt) data.stage = 1;
    if (pickup && status.kind === "transit") data.hint = "Дождитесь готовности к выдаче.";
    if (cdek) data.info = [delivery?.pickupName || delivery?.pickupCode, delivery?.trackingNumber].filter(Boolean).join("\n");
    if (courier) data.info = facts.courierInterval || "";
  }

  const encoder = new TextEncoder();
  let payload = JSON.stringify(data);
  for (const field of ["info", "title", "number"] as const) {
    if (encoder.encode(payload).length <= 1024) break;
    const chars = Array.from(data[field]);
    let low = 0, high = chars.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      data[field] = chars.slice(0, mid).join("") + "…";
      if (encoder.encode(JSON.stringify(data)).length > 1024) high = mid - 1;
      else low = mid;
    }
    data[field] = low ? chars.slice(0, low).join("") + "…" : "";
    payload = JSON.stringify(data);
  }
  return payload;
}

// Called by the bot after verification of chat ownership. origin is deployment configuration.
export function orderWidgetMessage(chatId: number, origin: string, orderId: string, html: string, chatData: string) {
  const base = new URL(origin);
  if (base.protocol !== "https:" || !isId(orderId)) {
    throw new Error("Invalid Mini App destination");
  }
  const url = new URL("/orders/" + encodeURIComponent(orderId), base.origin).href;
  return {
    chat_id: chatId, html, chat_data: chatData,
    reply_markup: { inline_keyboard: [[{ text: "Открыть заказ", web_app: { url } }]] },
  };
}
