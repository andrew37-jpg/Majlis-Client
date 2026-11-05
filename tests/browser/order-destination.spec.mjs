import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";
for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
])
  test(`separate orders Moscow and Ivanovo ${width}`, async ({
    page,
    context,
  }, testInfo) => {
    const api = await mockApi(context);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    Object.assign(api.order, {
      previewName: "Заказ Москва",
      number: "MJL-001",
      paymentStatus: "paid",
      statusCode: "customs",
      statusHistory: [],
      delivery: {
        city: "Москва",
        carrier: "office",
        expectedFrom: "2026-12-03",
        expectedTo: "2026-12-03",
      },
    });
    api.order.payment.status = "succeeded";
    const other = {
      ...structuredClone(api.order),
      id: "a2000000-0000-4000-8000-000000000002",
      number: "MJL-002",
      previewName: "Заказ Иваново",
      statusCode: "received_us",
      delivery: {
        city: "Иваново",
        carrier: "office",
        expectedFrom: "2026-12-08",
        expectedTo: "2026-12-09",
      },
    };
    await context.route(
      "https://api.audit.invalid/api/client/orders**",
      async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        const url = new URL(route.request().url());
        let body;
        if (url.pathname === "/api/client/orders")
          body =
            url.searchParams.get("scope") === "completed"
              ? []
              : [api.order, other];
        else if (url.pathname === "/api/client/orders/summary")
          body = { total: 2, active: 2, completed: 0 };
        else if (url.pathname === `/api/client/orders/${other.id}`)
          body = other;
        else return route.fallback();
        return route.fulfill({
          json: body,
          headers: {
            "access-control-allow-origin": "http://127.0.0.1:5395",
            "access-control-allow-credentials": "true",
            "access-control-expose-headers": "X-Total-Count,X-Has-More",
            "X-Total-Count": "2",
            "X-Has-More": "false",
          },
        });
      },
    );
    await page.setViewportSize({ width, height });
    await page.clock.install();
    await page.goto("/");
    await expect(page.locator(".home-caption")).toContainText("Заказ Москва");
    await expect(page.getByRole("region", { name: "Выбор заказа для отслеживания" })).toHaveCount(0);
    await expect(page.getByText("Отслеживать заказ", { exact: true })).toHaveCount(0);
    await expect(page.locator(".home-order-rows .row")).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath(`home-without-picker-${width}.png`), fullPage: true });
    await page.locator(".home-order-rows .row").filter({ hasText: "Заказ Иваново" }).click();
    await expect(page).toHaveURL(new RegExp(other.id));
    await expect(page.locator(".order-detail-hero")).toContainText("Иваново");
    await page.locator(".detail-back").click();
    await expect(page.locator(".home-caption")).toContainText("Заказ Иваново");
    await expect(page.locator(".home-date-caption")).toContainText("Иваново");
    await expect(page.locator(".home-dates")).toContainText("8–9");
    await expect(page.locator(".client-progress .done")).toHaveCount(1);
    await expect(page.locator(".home-order-rows")).toContainText("Москва");
    await expect(page.locator(".home-order-rows")).toContainText("Иваново");
    other.statusCode = "departed_us";
    await page.clock.fastForward(31_000);
    await expect(page.locator(".home-status-stage")).toContainText("Из США");
    await expect(page.locator(".home-caption")).toContainText("Иваново");
    await page.screenshot({
      path: testInfo.outputPath(`selected-ivanovo-${width}.png`),
      fullPage: true,
    });
    await page.locator(".event-card").click();
    await expect(page).toHaveURL(new RegExp(other.id));
    await expect(page.locator(".order-detail-hero")).toContainText("Иваново");
    await expect(page.locator(".detail-date-note")).toContainText("Иваново");
    await page.getByRole("button", { name: "Все этапы", exact: true }).click();
    await expect(page.locator(".detail-timeline")).toContainText(
      "Поставка до склада в Москве",
    );
    await expect(page.locator(".detail-destination")).toContainText(
      "Самовывоз · Иваново",
    );
    await page.screenshot({
      path: testInfo.outputPath(`detail-ivanovo-${width}.png`),
      fullPage: true,
    });
    await page.locator(".detail-back").click();
    await expect(page.locator(".home-caption")).toContainText("Иваново");
    await page.locator(".home-order-rows .row").filter({ hasText: "Заказ Москва" }).click();
    await expect(page).toHaveURL(new RegExp(api.order.id));
    await expect(page.locator(".order-detail-hero")).toContainText("Москва");
    await page.locator(".detail-back").click();
    await expect(page.locator(".home-caption")).toContainText("Москва");
    await expect(page.locator(".home-date-caption")).toContainText("Москва");
    await expect(page.locator(".client-progress .done")).toHaveCount(8);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    delete other.delivery.expectedFrom;
    delete other.delivery.expectedTo;
    other.expectedFrom = "2026-12-03";
    other.expectedTo = "2026-12-03";
    await page.locator(".home-order-rows .row").filter({ hasText: "Заказ Иваново" }).click();
    await expect(page).toHaveURL(new RegExp(other.id));
    await expect(page.locator(".order-detail-hero")).toContainText("Иваново");
    await page.locator(".detail-back").click();
    await expect(page.locator(".home-date-caption")).toContainText("Москву");
    await expect(
      page.locator(".order-row-destination").filter({ hasText: "Иваново" }),
    ).toHaveCount(1);
    await expect(
      page
        .locator(".home-order-rows .row")
        .filter({ hasText: "Заказ Иваново" })
        .locator(".row-date-context"),
    ).toHaveText("склад Москва");
    expect(errors).toEqual([]);
    expect(api.unknown).toEqual([]);
  });
