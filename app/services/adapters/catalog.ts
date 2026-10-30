import type { ClientProductDetails } from "../../types/api";
import type { CatalogProduct } from "../../types/catalog";
import type { ClientApi, Query } from "../api/client";
import { decimal } from "../decimal.ts";
// Presentation fields only. No guessed delivery dates, swatch colors or compatible accessories.
export function catalogProduct(dto: ClientProductDetails): CatalogProduct {
  const images = [...dto.images].sort((a, b) => Number(a.position) - Number(b.position));
  return {
    id: dto.id,
    name: dto.name,
    isNew: /^iphone\s+18(?:\s|$)/i.test(dto.name.trim()),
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
  бордовый: "#753640", серебристый: "#d8d9dc", черный: "#292b30",
  чёрный: "#292b30", белый: "#f1f0ec", голубой: "#a7c9df",
  синий: "#34445e", оранжевый: "#e88940",
};
export function catalogSwatch(color: {name:string;hex?:string}) {
  return color.hex || swatches[String(color.name).trim().toLowerCase()] ||
    "linear-gradient(135deg, #555 48%, #aaa 49%, #aaa 51%, #555 52%)";
}

// Merge the backend editorial category with the explicitly requested iPhone 18 rule.
export async function catalogNewProducts(source: Pick<ClientApi,"products">, params: Query, categoryId: string, signal?: AbortSignal) {
  const items = [], seen = new Set();
  let offset = 0;
  while (true) {
    signal?.throwIfAborted();
    const page = await source.products({ ...params, categoryId: undefined, limit: 100, offset }, signal);
    signal?.throwIfAborted();
    let added = 0;
    for (const dto of page.items) {
      if (seen.has(dto.id)) continue;
      seen.add(dto.id); added++;
      const product = catalogProduct(dto);
      if (dto.categoryId === categoryId || product.isNew) items.push(dto);
    }
    if (!page.hasMore) return { items, totalCount: items.length, hasMore: false };
    if (!added) throw new Error("Не удалось загрузить все новинки. Повторите попытку.");
    offset += page.items.length;
  }
}
