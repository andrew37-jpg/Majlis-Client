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
    const imageRequests = [];
    await context.route("https://images.audit.invalid/**", async (route) => {
      imageRequests.push(route.request());
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#3040ff"/></svg>',
      });
    });
    api.order.items[0].imageUrl = "https://images.audit.invalid/moscow.svg";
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
    other.items[0].imageUrl = null;
    other.items[1].imageUrl = "https://images.audit.invalid/ivanovo.svg";
    const third = {
      ...structuredClone(api.order),
      id: "a3000000-0000-4000-8000-000000000003",
      previewName: "Заказ Steam Machine",
    };
    third.items[0].imageUrl = "https://images.audit.invalid/steam.svg";
    let otherReads = 0;
    const summary = ({ items: _items, ...order }) => order;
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
              : [api.order, other, third].map(summary);
        else if (url.pathname === "/api/client/orders/summary")
          body = { total: 3, active: 3, completed: 0 };
        else if (url.pathname === `/api/client/orders/${other.id}`) {
          otherReads++;
          body = other;
        } else if (url.pathname === `/api/client/orders/${third.id}`) body = third;
        else return route.fallback();
        return route.fulfill({
          json: body,
          headers: {
            "access-control-allow-origin": "http://127.0.0.1:5395",
            "access-control-allow-credentials": "true",
            "access-control-expose-headers": "X-Total-Count,X-Has-More",
            "X-Total-Count": "3",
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
    await expect(page.locator(".home-order-rows .row")).toHaveCount(3);
    const thumbnails = page.locator(".home-order-rows .thumb img");
    await expect(thumbnails).toHaveCount(3);
    await expect.poll(() => thumbnails.evaluateAll(images =>
      images.every(image => image.complete && image.naturalWidth > 0),
    )).toBe(true);
    expect(imageRequests.map(request => request.url()).sort()).toEqual([
      "https://images.audit.invalid/ivanovo.svg",
      "https://images.audit.invalid/moscow.svg",
      "https://images.audit.invalid/steam.svg",
    ]);
    expect(imageRequests.every(request => !request.headers().authorization)).toBe(true);
    expect(otherReads).toBe(1);
    await page.clock.fastForward(31_000);
    await expect.poll(() => api.reads).toBe(2);
    await expect(thumbnails).toHaveCount(3);
    expect(otherReads).toBe(1);
    await page.screenshot({ path: testInfo.outputPath(`home-without-picker-${width}.png`), fullPage: true });
    await page.locator(".home-order-rows .row").filter({ hasText: "Заказ Иваново" }).click();
    await expect(page).toHaveURL(new RegExp(other.id));
    await expect(page.locator(".order-detail-hero")).toContainText("Иваново");
    await page.locator(".detail-back").click();
    await expect(page.locator(".home-caption")).toContainText("Заказ Иваново");
    await expect(page.locator(".home-date-caption")).toContainText("Иваново");
    for (const [name, photo] of [
      ["Заказ Москва", "moscow"], ["Заказ Иваново", "ivanovo"], ["Заказ Steam Machine", "steam"],
    ]) {
      const image = page.locator(".home-order-rows .row").filter({ hasText: name }).locator(".thumb img");
      await expect(image).toHaveAttribute("src", `https://images.audit.invalid/${photo}.svg`);
      await expect.poll(() => image.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
    }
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

for (const [width, height] of [[375, 812], [768, 1024], [1440, 900]]) {
  test(`pickup location from home to delivery at ${width}px`, async ({ page, context }, testInfo) => {
    const api = await mockApi(context);
    api.order.delivery = { carrier: "cdek", pickupCode: "RDN4" };
    let lookups = 0;
    const { promise: firstLookup, resolve: failFirstLookup } = Promise.withResolvers();
    const address = "Тестовый город, Тестовая улица, 12";
    await context.route("**/api/shipping/cdek/pickup-points/RDN4", async route => {
      if (route.request().method() !== "GET") return route.fallback();
      lookups++;
      const headers = { "access-control-allow-origin": "http://127.0.0.1:5395", "access-control-allow-credentials": "true" };
      if (lookups === 1) {
        await firstLookup;
        return route.fulfill({ status: 503, headers, json: {} });
      }
      return route.fulfill({ headers, json: {
        code: "RDN4", city: "Тестовый город", address: "Тестовая улица, 12", addressFull: address,
      } });
    });

    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".order-destination strong")).toHaveText("Пункт выдачи СДЭК");
    const row = page.locator(".home-order-rows .row").first();
    await expect(row.locator(".order-row-destination")).toHaveText("Пункт выдачи СДЭК");
    expect(lookups).toBe(0);
    await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });
    await row.click();
    await page.getByRole("button", { name: /Доставка.*Пункт выдачи СДЭК/ }).click();

    const point = page.getByRole("dialog").locator(".pickup-point");
    try {
      await expect(point.getByRole("status")).toHaveText("Загружаем адрес пункта…");
    } finally {
      failFirstLookup();
    }
    await expect(point.getByRole("alert")).toBeVisible();
    await expect(point.getByText("Код пункта: RDN4", { exact: true })).toBeVisible();
    await point.getByRole("button", { name: "Повторить загрузку адреса" }).focus();
    await page.keyboard.press("Enter");
    await expect(point.getByText(address, { exact: true })).toBeVisible();
    await expect(point.getByRole("alert")).toHaveCount(0);
    expect(lookups).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("delivery.png"), fullPage: true });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
