import { decimal } from "../decimal.js";
// Presentation fields only. No guessed delivery dates, swatch colors or compatible accessories.
export function catalogProduct(dto) {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description || "",
    price: dto.priceOnRequest ? null : decimal(dto.unitPrice),
    currency: dto.currency,
    priceOnRequest: dto.priceOnRequest,
    priceLabel: dto.priceLabel || "Цена по запросу",
    family: dto.categoryName || "",
    categoryId: dto.categoryId,
    image: [...dto.images].sort(
      (a, b) => Number(a.position) - Number(b.position),
    )[0]?.thumbnailUrl,
    photos: [...dto.images]
      .sort((a, b) => Number(a.position) - Number(b.position))
      .map((i) => i.contentUrl),
    memories: dto.options.memory.map((m) => ({
      label: m.value,
      price: dto.priceOnRequest ? null : decimal(m.unitPrice),
    })),
    colors: dto.options.color.map((name) => ({ name })),
    selectableVariants: dto.selectableVariants || [],
    attributes: dto.attributes || {},
  };
}
