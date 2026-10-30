import type { ClientApi } from "./api/client";
import { catalogProduct } from "./adapters/catalog";
import type { CatalogProduct } from "../types/catalog";

// This cache belongs to one mounted catalog, never to an account/global store.
// Product details and checkout continue to fetch fresh server data.
export function createCatalogReferenceData(
  source: Pick<ClientApi, "products" | "categories">,
  now = Date.now,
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
  const categories = (force = false) =>
    cachedCategories(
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
          if (!page.hasMore) return result;
          if (!page.items.length) throw new Error("Категории не загружены");
          offset += page.items.length;
        }
      },
      force,
    );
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
              if (dto.name.match(/^iPhone\s+(\d+)(?=\s|$)/i)?.[1] === series)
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
