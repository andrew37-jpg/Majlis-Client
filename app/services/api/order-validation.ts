import type { ClientDelivery, DeliveryEvent, PaymentDetails } from "../../types/api";
import type { Order, OrderItem } from "../../types/domain";
import { isRecord } from "../../utils/errors";
import { ApiError } from "./http.ts";

type Guard = (value: unknown) => boolean;
type Shape<T> = Partial<Record<keyof T, Guard>>;
const text: Guard = (value) => typeof value === "string";
const boolean: Guard = (value) => typeof value === "boolean";
const nullable = (guard: Guard): Guard => (value) => value === null || guard(value);
const numeric: Guard = (value) =>
  (typeof value === "number" && Number.isFinite(value)) ||
  (typeof value === "string" && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value));
const integer: Guard = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value)) ||
  (typeof value === "string" && /^-?(?:0|[1-9]\d*)$/.test(value));
const list = (guard: Guard): Guard => (value) => Array.isArray(value) && value.every(guard);
const dictionary: Guard = (value) => isRecord(value) && Object.values(value).every(text);
function object(shape: Record<string, Guard>): Guard {
  const fields = Object.entries<Guard>(shape);
  return (value) => isRecord(value) && fields.every(
    ([key, guard]) => value[key] === undefined || guard(value[key]),
  );
}

// Optional fields remain optional; unknown status strings/extra fields are preserved.
// Nullable money/statusHistory retain the existing adapter's supported empty-data behavior.
const item = object({
  id: text, productId: nullable(text), imageId: nullable(text),
  imageUrl: nullable(text), position: integer, name: text,
  quantity: nullable(numeric), unitPrice: nullable(numeric), lineAmount: nullable(numeric),
  photoKey: nullable(text), productUrl: nullable(text), sku: nullable(text),
  attributes: dictionary, selectedOptions: dictionary,
} satisfies Shape<OrderItem>);
const history: Guard = (value) => isRecord(value) &&
  typeof value.statusCode === "string" && typeof value.changedAt === "string";
const deliveryEvent = object({
  code: text, name: text, occurredAt: text, city: text,
} satisfies Shape<DeliveryEvent>);
const delivery = object({
  carrier: text, method: nullable(text), recipientName: nullable(text), phone: nullable(text),
  deliveryType: nullable(text), city: nullable(text), address: nullable(text),
  pickupCode: nullable(text), pickupName: nullable(text), trackingNumber: nullable(text),
  trackingUrl: nullable(text), expectedFrom: nullable(text), expectedTo: nullable(text),
  events: list(deliveryEvent), shippedAt: nullable(text), deliveredAt: nullable(text),
} satisfies Shape<ClientDelivery & { method?: string | null }>);
const payment = object({
  id: text, status: text, amount: numeric, currency: text, checkoutUrl: nullable(text),
  expiresAt: nullable(text), confirmedAt: nullable(text), requiresReview: boolean,
  failureCode: nullable(text),
} satisfies Shape<PaymentDetails>);
const order = object({
  id: text, revision: integer, clientConfirmedAt: nullable(text),
  requiresDeliverySelection: boolean, payment: nullable(payment), clientComment: nullable(text),
  deliveryAmount: numeric, subtotal: numeric, paid: numeric, refunded: numeric, netPaid: numeric,
  items: list(item), delivery: nullable(delivery), statusHistory: nullable(list(history)),
  supplyPlanPending: boolean, number: nullable(text), statusCode: nullable(text),
  route: nullable(text), confirmedAt: nullable(text),
  isCompleted: boolean, paymentStatus: text, currency: text, total: nullable(numeric),
  expectedFrom: nullable(text), expectedTo: nullable(text), createdAt: text, updatedAt: text,
  itemCount: nullable(integer), quantityCount: nullable(integer),
  previewName: nullable(text), previewPhotoKey: nullable(text),
} satisfies Shape<Order>);

export function assertOrderData(value: unknown): asserts value is Order {
  if (!isRecord(value) || typeof value.id !== "string" || !order(value)) {
    throw new ApiError(502, "Сервер вернул некорректные данные заказа.");
  }
}
