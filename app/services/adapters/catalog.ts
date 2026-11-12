import type { ClientProductDetails } from "~/types/api";
import type { CatalogProduct } from "~/types/catalog";
import type { ClientApi, Query } from "../api/client";
import { decimal } from "../decimal.ts";
export function iphoneSeries(name: string) {
  return name.trim().match(/^iphone\s+(\d+)(?=\s|$)/i)?.[1];
}
const isNewModel = (name: string) => iphoneSeries(name) === "18";

// Presentation fields only. No guessed delivery dates, swatch colors or compatible accessories.
export function catalogProduct(dto: ClientProductDetails): CatalogProduct {
  const images = [...dto.images].sort((a, b) => Number(a.position) - Number(b.position));
  return {
    id: dto.id,
    name: dto.name,
    isNew: isNewModel(dto.name),
    description: dto.description || "",
    price: dto.priceOnRequest ? null : decimal(dto.unitPrice),
    currency: dto.currency,
    priceOnRequest: dto.priceOnRequest,
    priceLabel: dto.priceLabel || "Цена по запросу",
    family: dto.categoryName || "",
    categoryId: dto.categoryId,
    image: images[0]?.thumbnailUrl,
    photos: images.map((image) => image.contentUrl),
    memories: dto.options.memory.map((m) => ({
      label: m.value,
      price: dto.priceOnRequest ? null : decimal(m.unitPrice),
    })),
    colors: dto.options.color.map((name) => ({ name })),
    selectableVariants: dto.selectableVariants || [],
    attributes: dto.attributes || {},
  };
}

// UI swatches approximate named finishes; they are not manufacturer color specifications.
const swatches: Record<string,string> = {
  midnight: "#303945", starlight: "#e8dfce", "sky blue": "#c8dce7",
  "space black": "#303135", "space gray": "#85868b", "space grey": "#85868b",
  indigo: "#737ba5", blush: "#e8c5cc", citrus: "#e1e69a",
  "полуночный": "#303945", "сияющая звезда": "#e8dfce",
  "небесно-голубой": "#c8dce7", "космический черный": "#303135",
  "космический чёрный": "#303135", "серый космос": "#85868b",
  "индиго": "#737ba5", "розовый": "#e8c5cc", "цитрус": "#e1e69a",
  burgundy: "#753640", glacier: "#dbe7eb", silver: "#d8d9dc", black: "#292b30",
  "cosmic orange": "#e88940", "deep blue": "#34445e",
  white: "#f1f0ec", blue: "#a7c9df", pink: "#e6bdcc", green: "#a4bca7",
  "бордовый": "#753640", "серебристый": "#d8d9dc", "черный": "#292b30",
  "чёрный": "#292b30", "белый": "#f1f0ec", "голубой": "#a7c9df",
  "синий": "#34445e", "оранжевый": "#e88940",
};
export function catalogSwatch(color: {name:string;hex?:string}) {
  return color.hex || swatches[String(color.name).trim().toLowerCase()] ||
    "linear-gradient(135deg, #555 48%, #aaa 49%, #aaa 51%, #555 52%)";
}

// Keep server ordering (including equal prices). The DTO has no creation date or
// stable secondary sort key, so two independently sorted lists cannot be concatenated.
export async function catalogNewProducts(source: Pick<ClientApi,"products">, params: Query, categoryId: string, signal?: AbortSignal, totalHint?: number) {
  const news = (dto: ClientProductDetails) => dto.categoryId === categoryId || isNewModel(dto.name);
  const result = (items: ClientProductDetails[]) => ({ items, totalCount: items.length, hasMore: false });
  const read = async (query: Query, offset: number, limit = 100) => {
    signal?.throwIfAborted();
    const page = await source.products({ ...params, categoryId: undefined, ...query, offset, limit }, signal);
    signal?.throwIfAborted();
    if (page.hasMore && !page.items.length) throw new Error("Не удалось загрузить все новинки. Повторите попытку.");
    return page;
  };
  async function collect(query: Query, include: (dto: ClientProductDetails) => boolean) {
    const rows = new Map<string, ClientProductDetails>(), seen = new Set<string>();
    for (let offset = 0;;) {
      const page = await read(query, offset);
      const previous = seen.size;
      for (const dto of page.items) {
        seen.add(dto.id);
        if (include(dto)) rows.set(dto.id, dto);
      }
      if (!page.hasMore) return rows;
      if (seen.size === previous) throw new Error("Не удалось загрузить все новинки. Повторите попытку.");
      offset += page.items.length;
    }
  }
  // The server also searches SKU and slug. Never reproduce those rules in the UI.
  if (params.q) return result([...(await collect({}, news)).values()]);
  const [editorial, models] = await Promise.all([
    collect({categoryId}, dto => dto.categoryId === categoryId),
    collect({q: "iPhone"}, dto => isNewModel(dto.name)),
  ]);
  const remaining = new Set([...editorial.keys(), ...models.keys()]);
  let editorialOnly = remaining.size - models.size;
  let modelsOnly = remaining.size - editorial.size;
  const orderedRemainder = () => {
    const group = editorialOnly === 0 ? models : modelsOnly === 0 ? editorial : null;
    return group && [...group.values()].filter(dto => remaining.has(dto.id));
  };
  let ordered = orderedRemainder();
  if (ordered) return result(ordered);
  const prefix: ClientProductDetails[] = [], suffix: ClientProductDetails[] = [];
  const take = (rows: ClientProductDetails[], into: ClientProductDetails[]) => {
    for (const dto of rows) {
      if (!remaining.delete(dto.id)) continue;
      if (!models.has(dto.id)) editorialOnly--;
      if (!editorial.has(dto.id)) modelsOnly--;
      into.push(dto);
    }
  };
  // A bounded tail page often places the last few candidates. Only use it as
  // a suffix if the server confirms it is the end; the cached count is a hint.
  let tailStart = Infinity;
  const windowSize = Math.min(100, Math.max(20, remaining.size));
  if (totalHint && totalHint > windowSize) {
    const start = totalHint - windowSize;
    const page = await read({}, start, windowSize);
    if (!page.hasMore && page.items.length) {
      take(page.items, suffix);
      tailStart = start;
      ordered = orderedRemainder();
      if (ordered) return result([...ordered, ...suffix]);
    }
  }
  const visited = new Set<string>();
  for (let offset = 0; offset < tailStart;) {
    const page = await read({}, offset, Math.min(100, tailStart - offset));
    const before = visited.size;
    for (const dto of page.items) visited.add(dto.id);
    if (page.hasMore && before === visited.size) throw new Error("Не удалось загрузить все новинки. Повторите попытку.");
    take(page.items, prefix);
    ordered = orderedRemainder();
    if (ordered) return result([...prefix, ...ordered, ...suffix]);
    if (!page.hasMore) break;
    offset += page.items.length;
  }
  // Candidate disappeared/moved during the reads. Reconcile once using one
  // authoritative ordered query instead of inventing a position for it.
  return result([...(await collect({}, news)).values()]);
}
