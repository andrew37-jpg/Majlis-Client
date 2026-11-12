import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";

async function mockCompletedOrders(context) {
  const { order } = await mockApi(context);
  const terminal = [
    ["completed", "Ray-Ban Wayfarer Gen 2"],
    ["cancelled", "Отменённый заказ"],
    ["future_terminal", "Неизвестный исход"],
  ].map(([statusCode, previewName], index) => ({
    ...order,
    id: "fa000000-0000-4000-8000-" + String(index + 50).padStart(12, "0"),
    statusCode,
    previewName,
    isCompleted: true,
    paymentStatus: "paid",
    delivery: {
      carrier: "office",
      deliveryType: "office",
      city: "Иваново",
      deliveredAt: null,
    },
    payment: null,
    statusHistory: [],
    items: [],
  }));
  const headers = {
    "access-control-allow-origin": "http://127.0.0.1:5395",
    "access-control-allow-credentials": "true",
    "X-Has-More": "false",
  };
  await context.route("**/api/client/orders**", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/summary"))
      return route.fulfill({
        headers,
        json: { total: 4, active: 1, completed: 3 },
      });
    if (searchParams.get("scope") === "completed")
      return route.fulfill({
        headers,
        json: terminal.map(({ id, statusCode, previewName, isCompleted }) => ({
          id,
          statusCode,
          previewName,
          isCompleted,
        })),
      });
    const detail = terminal.find((row) => pathname.endsWith("/" + row.id));
    return detail ? route.fulfill({ headers, json: detail }) : route.fallback();
  });
  return terminal;
}

for (const width of [375, 768, 1440]) {
  test(`completed order without a receipt date shows its outcome at ${width}px`, async ({
    page,
    context,
  }, testInfo) => {
    await page.setViewportSize({
      width,
      height: width === 375 ? 812 : width === 768 ? 1024 : 900,
    });
    const [received] = await mockCompletedOrders(context);
    await page.goto("/");
    const rows = page.locator(".home-completed-row");
    const glasses = rows.filter({ hasText: received.previewName });
    await expect(glasses.getByText("Получен", { exact: true })).toHaveCount(1);
    await expect(glasses).not.toContainText("Статус уточняется");
    await expect(
      rows
        .filter({ hasText: "Отменённый заказ" })
        .getByText("Отменён", { exact: true }),
    ).toHaveCount(1);
    await expect(
      rows
        .filter({ hasText: "Неизвестный исход" })
        .getByText("Статус уточняется", { exact: true }),
    ).toHaveCount(1);
    await expect(glasses.locator(".row-value")).toHaveCount(0);
    await glasses.evaluate((row) => row.scrollIntoView({ block: "center", behavior: "instant" }));
    await glasses.screenshot({ path: testInfo.outputPath("received-row.png") });
    await glasses.click();
    await expect(page).toHaveURL(new RegExp("/orders/" + received.id));
    await expect(
      page.getByRole("heading", { name: "Получен", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".detail-status")).not.toContainText("—");
    await page.goto("/profile");
    await expect(page.locator(".profile-received")).toHaveCount(1);
    await expect(page.locator(".profile-received")).toContainText(
      received.previewName,
    );
  });
}
