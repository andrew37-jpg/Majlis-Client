import test from "node:test";
import assert from "node:assert/strict";
import {
  catalogNewProducts,
  iphoneSeries,
} from "../app/services/adapters/catalog.ts";

const rows = Array.from({ length: 301 }, (_, id) => ({
  id: String(id),
  name: "Товар " + id,
  sku: "",
  categoryId: "ordinary",
  price: id % 4,
}));
Object.assign(rows[12], { name: "iPhone 18 Pro", sku: "find_me" });
Object.assign(rows[280], { categoryId: "news", sku: "find_me" });
Object.assign(rows[290], {
  categoryId: "news",
  name: "iPhone 18",
  sku: "find_me",
});
Object.assign(rows[299], { name: "iPhone   18 Plus" });
Object.assign(rows[291], { name: "Case iPhone 18" });
Object.assign(rows[297], { name: "iPhone 180" });
for (const sort of ["created_desc", "price_asc", "price_desc", "catalog"]) {
  test(
    "news retain exact server order, SKU search, overlaps and pagination: " +
      sort,
    async () => {
      const ordered = [...rows].sort((a, b) =>
        sort === "price_asc"
          ? a.price - b.price
          : sort === "price_desc"
            ? b.price - a.price
            : sort === "created_desc"
              ? Number(b.id) - Number(a.id)
              : 0,
      );
      // The server is free to cap pages below the requested limit.
      const source = {
        products: async ({ offset, limit, q, categoryId }) => {
          const filtered = ordered.filter(
            (p) =>
              (!categoryId || categoryId === p.categoryId) &&
              (!q ||
                (p.name + " " + p.sku).toLowerCase().includes(q.toLowerCase())),
          );
          const items = filtered.slice(offset, offset + Math.min(25, limit));
          return { items, hasMore: offset + items.length < filtered.length };
        },
      };
      for (const q of ["", "find_me", "absent"]) {
        const response = await catalogNewProducts(
          source,
          { sort, q },
          "news",
          undefined,
          301,
        );
        assert.deepEqual(
          response.items.map((x) => x.id),
          ordered
            .filter(
              (p) =>
                ["12", "280", "290", "299"].includes(p.id) &&
                (!q || p.sku === q),
            )
            .map((p) => p.id),
        );
      }
    },
  );
}
test("iPhone series matches a whole model prefix", () => {
  for (const [name, series] of [
    ["iPhone 18", "18"],
    [" IPHONE  18 Pro ", "18"],
    ["iPhone 180", "180"],
    ["iPhone 18x", undefined],
    ["Case iPhone 18", undefined],
  ])
    assert.equal(iphoneSeries(name), series);
});
