export const numeric = (v) =>
  v === null || v === undefined || v === ""
    ? null
    : Number.isFinite(Number(v))
      ? Number(v)
      : null;
export function adaptOrder(dto) {
  return {
    ...dto,
    total: numeric(dto.total),
    itemCount: numeric(dto.itemCount),
    quantityCount: numeric(dto.quantityCount),
    statusName: dto.statusName || "Статус уточняется",
    paymentLabel: dto.paymentStatus || "Статус оплаты уточняется",
    items: (dto.items || []).map((i) => ({
      ...i,
      quantity: numeric(i.quantity),
      unitPrice: numeric(i.unitPrice),
      lineAmount: numeric(i.lineAmount),
    })),
    history: dto.history || [],
    delivery: dto.delivery || null,
  };
}
// No payment/status code semantics are invented. Mock presentation is separate.
export function money(value, currency) {
  if (value === null || value === undefined || value === "") return "—";
  if (!currency)
    return `${new Intl.NumberFormat("ru-RU").format(Number(value))} (валюта не указана)`;
  try {
    return new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency,
      maximumFractionDigits: Number(value) % 1 ? 2 : 0,
    }).format(Number(value));
  } catch {
    return `${value} ${currency}`;
  }
}
export function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toISOString().slice(0, 10) === value ? date : null;
}
export function dateLabel(value) {
  const date = calendarDate(value);
  return date
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
        .format(date)
        .replace(".", "")
    : "Срок уточняется";
}
export function dateRange(a, b) {
  if (!a) return "Срок уточняется";
  if (!b || a === b) return dateLabel(a);
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${Number(a.slice(8))}–${dateLabel(b)}`
    : `${dateLabel(a)} – ${dateLabel(b)}`;
}
export function eventDate(value) {
  return value
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "2-digit",
        month: "2-digit",
      }).format(new Date(value))
    : "—";
}
