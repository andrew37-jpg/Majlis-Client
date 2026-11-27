import type { CatalogQuestion } from "../types/catalog";

// The chat remains the order's; only the editable draft is scoped to this variant.
export const productDraftKey = (
  order: string,
  product: string,
  variant: string,
) => JSON.stringify([order, product, variant]);

export function prepareProductQuestion(
  drafts: Record<string, string>,
  order: string,
  { productId, name, variant }: CatalogQuestion,
) {
  const key = productDraftKey(order, productId, variant);
  if (!drafts[key]?.trim()) {
    drafts[key] =
      `«${name}»${variant ? ` (${variant})` : ""} — подскажите, пожалуйста, есть ли в наличии?`;
  }
  return {
    path: "/chats",
    query: { order, product: productId, ...(variant ? { variant } : {}) },
  };
}
