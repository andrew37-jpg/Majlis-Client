import type { HttpTransport } from './http';
import type { Query } from './params';
import type { ClientProductDetails, ClientProductPage, ClientCategoryPage } from '../../types/api';
import { decimal } from "../decimal";
import { isRecord } from '../../utils/errors';
import { idPath, query } from "./params.ts";
const sorts = ["catalog", "created_desc", "price_asc", "price_desc"];
function integer(value: unknown) {
  return (
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === "string" &&
      /^(0|[1-9]\d*)$/.test(value) &&
      Number.isSafeInteger(Number(value)))
  );
}
function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function validOptions(value: unknown) {
  return isRecord(value) && stringList(value.color) && Array.isArray(value.memory) &&
    value.memory.every((option) => isRecord(option) && typeof option.value === "string" && decimal(option.unitPrice) !== null);
}
function validImages(value: unknown) {
  return Array.isArray(value) && value.every((image) =>
    isRecord(image) && integer(image.position) &&
    typeof image.contentUrl === "string" && typeof image.thumbnailUrl === "string",
  );
}
function optionalText(value: unknown) {
  return value == null || typeof value === "string";
}
// Validate nested fields before the presentation adapter reads them. Decimal
// strings stay strings so prices beyond Number.MAX_SAFE_INTEGER remain exact.
function validProductFields(value: Record<string, unknown>) {
  return decimal(value.unitPrice) !== null && validOptions(value.options) && validImages(value.images) &&
    ["description", "priceLabel", "categoryName", "categoryId"].every((key) => optionalText(value[key])) &&
    (value.selectableVariants == null || stringList(value.selectableVariants)) &&
    (value.attributes == null || (isRecord(value.attributes) && Object.values(value.attributes).every((item) => typeof item === "string")));
}
export function createCatalogApi(http: HttpTransport) {
  function product(value: unknown): ClientProductDetails {
    if (
      !isRecord(value) ||
      typeof value.name !== "string" ||
      typeof value.currency !== "string" ||
      typeof value.priceOnRequest !== "boolean" ||
      !validProductFields(value)
    )
      throw new Error("Сервер вернул некорректный товар.");
    if (typeof value.id !== "string") throw new Error("Сервер вернул некорректный товар.");
    idPath(value.id);
    return value as ClientProductDetails;
  }
  async function page<T extends ClientProductPage | ClientCategoryPage>(path: string, params: Query, signal: AbortSignal | undefined, products: boolean): Promise<T> {
    const value = (await http.request(path + "?" + query(params), { signal }))
      .data;
    if (
      !isRecord(value) ||
      !Array.isArray(value.items) ||
      typeof value.hasMore !== "boolean" ||
      !["totalCount", "limit", "offset"].every((k) => integer(value[k])) ||
      Number(value.offset) !== (params.offset ?? 0) ||
      Number(value.limit) < 1 ||
      Number(value.limit) > 100 ||
      value.items.length > Number(value.limit) ||
      (value.hasMore && value.items.length === 0)
    )
      throw new Error("Сервер вернул некорректную страницу каталога.");
    for (const row of value.items) {
      if (!isRecord(row) || typeof row.id !== "string") throw new Error("Некорректная категория.");
      idPath(row.id);
      if (products) product(row);
      else if (typeof row.name !== "string")
        throw new Error("Некорректная категория.");
    }
    return value as T;
  }
  return {
    products(params: Query = {}, signal?: AbortSignal) {
      if (params.sort && !sorts.includes(params.sort))
        throw new Error("Неизвестная сортировка.");
      if (params.categoryId) idPath(params.categoryId);
      return page<ClientProductPage>("/api/client/products", params, signal, true);
    },
    categories: (params: Query = {}, signal?: AbortSignal) =>
      page<ClientCategoryPage>("/api/client/categories", params, signal, false),
    async product(id: string, signal?: AbortSignal) {
      const value = product(
        (await http.request("/api/client/products/" + idPath(id), { signal }))
          .data,
      );
      if (value.id !== id) throw new Error("Сервер вернул другой товар.");
      return value;
    },
  };
}
