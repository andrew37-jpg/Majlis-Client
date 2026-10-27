import { idPath, query } from "./client.js";
const sorts = ["catalog", "created_desc", "price_asc", "price_desc"];
function integer(value) {
  return (
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === "string" &&
      /^(0|[1-9]\d*)$/.test(value) &&
      Number.isSafeInteger(Number(value)))
  );
}
export function createCatalogApi(http) {
  function product(value) {
    if (
      !value ||
      typeof value.name !== "string" ||
      typeof value.currency !== "string" ||
      typeof value.priceOnRequest !== "boolean" ||
      !Array.isArray(value.images) ||
      !value.options ||
      !Array.isArray(value.options.memory) ||
      !Array.isArray(value.options.color)
    )
      throw new Error("Сервер вернул некорректный товар.");
    idPath(value.id);
    return value;
  }
  async function page(path, params, signal, products) {
    const value = (await http.request(path + "?" + query(params), { signal }))
      .data;
    if (
      !value ||
      !Array.isArray(value.items) ||
      typeof value.hasMore !== "boolean" ||
      !["totalCount", "limit", "offset"].every((k) => integer(value[k])) ||
      Number(value.limit) < 1 ||
      Number(value.limit) > 100 ||
      value.items.length > Number(value.limit) ||
      (value.hasMore && value.items.length === 0)
    )
      throw new Error("Сервер вернул некорректную страницу каталога.");
    for (const row of value.items) {
      idPath(row.id);
      if (products) product(row);
      else if (typeof row.name !== "string")
        throw new Error("Некорректная категория.");
    }
    return value;
  }
  return {
    products(params = {}, signal) {
      if (params.sort && !sorts.includes(params.sort))
        throw new Error("Неизвестная сортировка.");
      if (params.categoryId) idPath(params.categoryId);
      return page("/api/client/products", params, signal, true);
    },
    categories: (params = {}, signal) =>
      page("/api/client/categories", params, signal, false),
    async product(id, signal) {
      const value = product(
        (await http.request("/api/client/products/" + idPath(id), { signal }))
          .data,
      );
      if (value.id !== id) throw new Error("Сервер вернул другой товар.");
      return value;
    },
  };
}
