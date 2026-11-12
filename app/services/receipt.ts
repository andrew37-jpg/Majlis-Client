export function hasReceiptDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
