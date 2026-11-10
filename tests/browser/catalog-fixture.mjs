import { mockApi } from "./api.mjs";

export async function catalogFixture(context, delay = 0) {
  const state = await mockApi(context);
  const id = (n) => "fa000000-0000-4000-8000-" + String(n).padStart(12, "0");
  const categories = ["PlayStation", "Apple", "Пусто"].map((name, i) => ({
    id: id(i + 1),
    description: null,
    slug: null,
    sortOrder: i,
    name,
  }));
  const products = Array.from({ length: 44 }, (_, i) => ({
    id: id(100 + i),
    sku: "fixture-" + i,
    description: null,
    categoryName: categories[i % 2].name,
    slug: null,
    priceLabel: null,
    sortOrder: i,
    selectableVariants: [],
    attributes: {},
    name: i === 0 ? "Steam Machine" : (i % 2 ? "Apple " : "PlayStation ") + i,
    categoryId: categories[i % 2].id,
    unitPrice: String(2000 - i),
    priceOnRequest: false,
    currency: "RUB",
    options: { color: [], memory: [] },
    images: [
      {
        id: id(1000 + i),
        width: 160,
        height: 160,
        byteSize: 160,
        contentType: "image/svg+xml",
        position: 0,
        contentUrl: "/media/fixture.svg",
        thumbnailUrl: "/media/fixture.svg",
      },
    ],
  }));
  const control = {
    delay,
    failList: false,
    failProduct: false,
    gates: new Map(),
    requests: [],
  };
  await context.route("**/media/fixture.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#3247a4"/><rect x="30" y="54" width="100" height="55" rx="8" fill="#171a27"/></svg>',
    }),
  );
  await context.route(
    "https://api.audit.invalid/api/client/{categories,products,products/**}*",
    async (route) => {
      const url = new URL(route.request().url()),
        q = url.searchParams,
        group = q.get("categoryId"),
        detail = url.pathname.includes("/products/");
      control.requests.push(url.pathname + url.search);
      await control.gates.get(group || (detail ? "detail" : "all"));
      if (control.delay)
        await new Promise((resolve) => setTimeout(resolve, control.delay));
      const headers = {
        "access-control-allow-origin": "http://127.0.0.1:5395",
        "access-control-allow-credentials": "true",
      };
      if (detail) {
        const product = products.find((p) => url.pathname.endsWith("/" + p.id));
        return route.fulfill({
          headers,
          status: control.failProduct || !product ? 404 : 200,
          json: product || {},
        });
      }
      if (control.failList && url.pathname.endsWith("/products"))
        return route.fulfill({ headers, status: 500, json: {} });
      let rows = url.pathname.endsWith("/categories")
        ? categories
        : products.filter(
            (p) =>
              (!group || group === p.categoryId) &&
              p.name.toLowerCase().includes((q.get("q") || "").toLowerCase()),
          );
      if (q.get("sort") === "price_asc") rows = [...rows].reverse();
      const limit = Number(q.get("limit") || 20),
        offset = Number(q.get("offset") || 0);
      return route.fulfill({
        headers,
        json: {
          items: rows.slice(offset, offset + limit),
          totalCount: rows.length,
          hasMore: offset + limit < rows.length,
          limit,
          offset,
        },
      });
    },
  );
  return { state, control, categories, products };
}
