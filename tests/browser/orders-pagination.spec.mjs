import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";

test("overlapping order pages update a row and advance by the number of records read", async ({ page, context }) => {
  const { order } = await mockApi(context);
  const rows = ["А", "Б", "В", "Г"].map((name, index) => ({
    ...order,
    id: "fa000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
    previewName: "Заказ " + name,
    items: [{ id: "image", name, imageUrl: "/design/background.png" }],
  }));
  const pages = new Map([
    [0, rows.slice(0, 2)],
    [2, [{ ...rows[1], previewName: "Обновлённый Б" }, rows[2]]],
    [4, [rows[3]]],
  ]);
  const offsets = [];
  await context.route("**/api/client/orders?**", (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
    offsets.push(offset);
    return route.fulfill({
      headers: {
        "access-control-allow-origin": "http://127.0.0.1:5395",
        "access-control-expose-headers": "X-Has-More",
        "X-Has-More": String(offset < 4),
      },
      json: pages.get(offset) || [],
    });
  });
  await page.goto("/orders");
  const more = page.getByRole("button", { name: "Показать ещё" });
  const titles = page.locator(".rows .row-content strong");
  await more.click();
  await expect(titles).toHaveText(["Заказ А", "Обновлённый Б", "Заказ В"]);
  await more.click();
  await expect(titles).toHaveText(["Заказ А", "Обновлённый Б", "Заказ В", "Заказ Г"]);
  await expect(more).toHaveCount(0);
  expect(offsets).toEqual([0, 2, 4]);
});
