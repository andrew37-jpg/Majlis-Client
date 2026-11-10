import type { OrderQuery } from "../../types/domain";

export type Query = OrderQuery & {sort?: string; categoryId?: string};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isId(id: unknown): id is string {
  return typeof id === "string" && uuid.test(id) && id !== "00000000-0000-0000-0000-000000000000";
}
export function idPath(id: string) {
  if (!isId(id))
    throw new Error("Некорректный идентификатор");
  return id;
}
export function query(params: Query = {}) {
  const p = { ...params };
  if ((p.q?.length ?? 0) > 100) throw new Error("Поиск: не более 100 символов");
  if (
    p.limit !== undefined &&
    (!Number.isInteger(p.limit) || p.limit < 1 || p.limit > 100)
  )
    throw new Error("Некорректный размер страницы");
  if (p.offset !== undefined && (!Number.isInteger(p.offset) || p.offset < 0))
    throw new Error("Некорректное смещение");
  if (p.scope && !["all", "active", "completed"].includes(p.scope))
    throw new Error("Некорректная вкладка");
  return new URLSearchParams(
    Object.entries(p).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ).map(([key, value]) => [key, String(value)]),
  ).toString();
}
