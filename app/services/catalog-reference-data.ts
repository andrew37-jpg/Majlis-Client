import type { ClientApi } from "./api/client";
import type { createCatalogView } from "./tab-views";
import { catalogProduct, iphoneSeries } from "./adapters/catalog";
import type { CatalogProduct } from "../types/catalog";

// Pending requests and product references belong to the mounted catalog.
// Only confirmed categories are shared with the current session on a quick return.
// Product details and checkout continue to fetch fresh server data.
export function createCatalogReferenceData(
  source: Pick<ClientApi, "products" | "categories">,
  now = Date.now,
  view?: Pick<ReturnType<typeof createCatalogView>, "categories" | "categoriesReadAt">,
) {
  const controller = new AbortController(),
    signal = controller.signal;
  function cache<T>(limit: number) {
    type Entry = { value?: T; expires: number; pending?: Promise<T> };
    const entries = new Map<string, Entry>();
    return (
      key: string,
      loader: () => Promise<T>,
      force = false,
    ): Promise<T> => {
      signal.throwIfAborted();
      const existing = entries.get(key);
      if (existing?.pending) return existing.pending;
      if (!force && existing?.value !== undefined && existing.expires > now())
        return Promise.resolve(existing.value);
      const entry: Entry = { expires: 0 };
      entries.delete(key);
      entries.set(key, entry);
      const pending = loader()
        .then((value) => {
          signal.throwIfAborted();
          entry.value = value;
          entry.expires = now() + 60_000;
          return value;
        })
        .finally(() => {
          entry.pending = undefined;
          if (entry.value === undefined) entries.delete(key);
          for (const [oldKey, old] of entries) {
            if (entries.size <= limit) break;
            if (!old.pending) entries.delete(oldKey);
          }
        });
      entry.pending = pending;
      return pending;
    };
  }
  const cachedCategories =
    cache<Awaited<ReturnType<ClientApi["categories"]>>["items"]>(1);
  const cachedProducts = cache<CatalogProduct[]>(9);
  const categories = (force = false) => {
    signal.throwIfAborted();
    if (!force && view && view.categoriesReadAt !== null && now() - view.categoriesReadAt < 60_000) return Promise.resolve(view.categories);
    return cachedCategories(
      "categories",
      async () => {
        const result: Awaited<ReturnType<ClientApi["categories"]>>["items"] =
          [];
        let offset = 0;
        while (true) {
          signal.throwIfAborted();
          const page = await source.categories({ limit: 100, offset }, signal);
          signal.throwIfAborted();
          result.push(...page.items);
          if (!page.hasMore) {
            if (view) { view.categories = result; view.categoriesReadAt = now(); }
            return result;
          }
          if (!page.items.length) throw new Error("Категории не загружены");
          offset += page.items.length;
        }
      },
      force,
    );
  };
  return {
    categories,
    models: (series: string, force = false) =>
      cachedProducts(
        `models:${series}`,
        async () => {
          const found = new Map<string, CatalogProduct>();
          let offset = 0;
          while (true) {
            signal.throwIfAborted();
            const page = await source.products(
              { q: `iPhone ${series}`, limit: 100, offset, sort: "price_asc" },
              signal,
            );
            signal.throwIfAborted();
            for (const dto of page.items)
              if (iphoneSeries(dto.name) === series)
                found.set(dto.id, catalogProduct(dto));
            if (!page.hasMore) return [...found.values()];
            if (!page.items.length)
              throw new Error("Не удалось загрузить модели");
            offset += page.items.length;
          }
        },
        force,
      ),
    accessories: (force = false) =>
      cachedProducts(
        "accessories",
        async () => {
          const categoryIds = (await categories())
            .filter((c) => /^(аксессуары|accessories)$/i.test(c.name.trim()))
            .map((c) => c.id);
          const found = new Map<string, CatalogProduct>();
          for (const categoryId of categoryIds) {
            let offset = 0;
            while (true) {
              signal.throwIfAborted();
              const page = await source.products(
                { categoryId, limit: 100, offset, sort: "catalog" },
                signal,
              );
              signal.throwIfAborted();
              let added = 0;
              for (const dto of page.items)
                if (!found.has(dto.id)) {
                  found.set(dto.id, catalogProduct(dto));
                  added++;
                }
              if (!page.hasMore) break;
              if (!added) throw new Error("Аксессуары не загружены");
              offset += page.items.length;
            }
          }
          return [...found.values()];
        },
        force,
      ),
    dispose: () => controller.abort(),
  };
}
