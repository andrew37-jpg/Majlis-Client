export interface OrderStatus {
  code: string;
  name: string;
  description: string;
  kind: "unknown" | "transit" | "payment" | "ready" | "received" | "cancelled";
  workingDays?: readonly [number, number];
}
// Approved working-day ranges, not per-order dates or remaining durations.
export const supplyStatuses: readonly OrderStatus[] = [
  { code: "purchased_us", name: "Подтверждение заказа и выкуп товара", description: "Рабочий день 1", kind: "transit", workingDays: [1, 1] },
  { code: "received_us", name: "Поступление товара на склад в США", description: "Рабочие дни 2–3", kind: "transit", workingDays: [2, 3] },
  { code: "international_carrier", name: "Проверка и подготовка к отправке", description: "Рабочий день 4", kind: "transit", workingDays: [4, 4] },
  { code: "departed_us", name: "Международная перевозка из США", description: "Рабочие дни 5–7", kind: "transit", workingDays: [5, 7] },
  { code: "in_transit_turkey", name: "Следование в Турцию", description: "Рабочие дни 8–10", kind: "transit", workingDays: [8, 10] },
  { code: "arrived_istanbul", name: "Прибытие в Стамбул", description: "Рабочий день 11", kind: "transit", workingDays: [11, 11] },
  { code: "processing_turkey", name: "Транзитная обработка в Турции", description: "Рабочие дни 12–14", kind: "transit", workingDays: [12, 14] },
  { code: "departed_turkey", name: "Международная перевозка Турция → Россия", description: "Рабочие дни 15–17", kind: "transit", workingDays: [15, 17] },
  { code: "customs", name: "Таможенное оформление в России", description: "Рабочие дни 18–19", kind: "transit", workingDays: [18, 19] },
  { code: "received_moscow", name: "Поступление на склад в Москве", description: "Рабочий день 20", kind: "transit", workingDays: [20, 20] },
];
export const orderStatuses: readonly OrderStatus[] = [
  { code: "awaiting_confirmation", name: "Ожидает подтверждения", description: "Проверьте данные заказа.", kind: "payment" },
  { code: "awaiting_payment", name: "Ожидание оплаты", description: "Ожидаем подтверждение оплаты.", kind: "payment" },
  { code: "confirmed", name: "Заказ подтверждён", description: "Заказ принят к исполнению.", kind: "transit" },
  ...supplyStatuses,
  // Post-Moscow delivery/pickup/receipt/cancellation codes are not approved yet.
];
const byCode = new Map(orderStatuses.map(status => [status.code, status]));
const unknownStatus: OrderStatus = { code: "", name: "Статус уточняется", description: "", kind: "unknown" };
export function orderStatus(code?: string | null): OrderStatus {
  return byCode.get(code || "") || unknownStatus;
}
