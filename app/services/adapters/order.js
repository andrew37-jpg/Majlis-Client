export const numeric = (v) => {
  if (typeof v !== "number" && typeof v !== "string") return null;
  if (typeof v === "string" && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v))
    return null;
  return Number.isFinite(Number(v)) ? Number(v) : null;
};
export function adaptOrder(dto) {
  if (!dto || typeof dto !== "object" || Array.isArray(dto))
    throw new Error("Некорректные данные заказа.");
  for (const key of ["items", "history"])
    if (dto[key] != null && !Array.isArray(dto[key]))
      throw new Error("Некорректные данные заказа.");
  return {
    ...dto,
    total: numeric(dto.total),
    itemCount: numeric(dto.itemCount),
    quantityCount: numeric(dto.quantityCount),
    statusName: dto.statusName || "Статус уточняется",
    paymentLabel: dto.paymentStatus || "Статус оплаты уточняется",
    items: dto.items?.map((i) => ({
      ...i,
      quantity: numeric(i.quantity),
      unitPrice: numeric(i.unitPrice),
      lineAmount: numeric(i.lineAmount),
    })),
    history: dto.history ?? null,
    delivery: dto.delivery || null,
  };
}
// Status and payment semantics are displayed as supplied by the backend.
export function money(value, currency) {
  if (numeric(value) === null) return "—";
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
  if (!calendarDate(a)) return "Срок уточняется";
  if (b && (!calendarDate(b) || b < a)) return "Срок уточняется";
  if (!b || a === b) return dateLabel(a);
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${Number(a.slice(8))}–${dateLabel(b)}`
    : `${dateLabel(a)} – ${dateLabel(b)}`;
}
export function eventDate(value) {
  return value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      }).format(new Date(value))
    : "—";
}
