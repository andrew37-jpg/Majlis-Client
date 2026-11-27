import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";

let api;
let errors;
test.beforeEach(async ({ context, page }) => {
  api = await mockApi(context);
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      ["warning", "error"].includes(message.type()) &&
      !message.text().startsWith("Failed to load resource:")
    )
      errors.push(message.text());
  });
  Object.assign(api.order, {
    previewName: "MacBook Pro 14 M5 16 GB",
    statusCode: "purchased_us",
    paymentStatus: "paid",
    expectedFrom: "2026-11-25",
    expectedTo: "2026-11-25",
    quantityCount: 1,
    itemCount: 1,
    items: [{ ...api.order.items[0], name: "MacBook Pro 14 M5 16 GB" }],
    statusHistory: [
      { statusCode: "purchased_us", changedAt: "2026-11-03T10:00:00Z" },
    ],
  });
  api.order.payment.status = "succeeded";
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(api.unknown).toEqual([]);
  expect(
    api.calls.filter(
      (call) => call.method === "POST" && !call.path.startsWith("/api/auth/"),
    ),
  ).toEqual([]);
});
for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
]) {
  test(`order tracking, sections and keyboard navigation ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/orders/${api.order.id}?details=1&history=1`);
    const timeline = page.getByRole("region", {
      name: "Этапы и события заказа",
    });
    await expect(timeline.locator("li")).toHaveCount(10);
    await expect(timeline.locator('[aria-current="step"]')).toContainText(
      "Выкуп товара",
    );
    await expect(timeline.locator('[data-source="plan"]')).toHaveCount(9);
    await expect(timeline.locator('[data-source="plan"] time')).toHaveCount(0);
    await expect(page.locator(".detail-next-plan")).toMatchAriaSnapshot(
      "- text: Рабочие дни 2–3 от начала поставки",
    );
    await expect(
      timeline.locator('[data-source="plan"]').first(),
    ).toContainText("Дата пока не указана");
    await expect(page.locator(".detail-row-amount")).toContainText("118");
    await expect(page.locator(".detail-count")).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`order-${width}.png`),
      fullPage: true,
    });
    const toggle = page.getByRole("button", {
      name: "Скрыть этапы",
      exact: true,
    });
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(timeline).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Все этапы", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(timeline).toBeVisible();
    await page.getByRole("button", { name: /Состав/ }).click();
    await expect(page.locator("#detail-items")).toBeVisible();
    for (const label of ["Оплата", "Доставка"]) {
      const trigger = page.locator(".detail-row").filter({ hasText: label });
      await trigger.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .getByRole("button", { name: "Связаться с менеджером", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/chats\\?order=${api.order.id}`));
    await page.goBack();
    await expect(timeline).toBeVisible();
  });

  test(`payment loading can be dismissed without a late update ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/orders/${api.order.id}?details=1`);
    const trigger = page.locator(".detail-row").filter({ hasText: "Оплата" });
    await expect(trigger).toBeVisible();
    let release;
    api.orderDelay = new Promise((resolve) => {
      release = resolve;
    });
    const aborted = [];
    page.on("requestfailed", (request) => {
      if (
        new URL(request.url()).pathname === `/api/client/orders/${api.order.id}`
      )
        aborted.push(request.failure()?.errorText);
    });
    try {
      await trigger.click();
      await expect(page.locator(".payment-panel")).toHaveAttribute(
        "aria-busy",
        "true",
      );
      await expect(
        page.locator(".payment-panel").getByRole("status"),
      ).toHaveText("Загружаем…");
      await testInfo.attach("payment-loading", {
        body: JSON.stringify({
          closeDisabled: await page
            .getByRole("button", { name: "Закрыть", exact: true })
            .last()
            .isDisabled(),
        }),
        contentType: "application/json",
      });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect.poll(() => aborted.length).toBe(1);
      await page.locator(".detail-row").filter({ hasText: "Доставка" }).click();
      api.order.total = "999";
      release();
      api.orderDelay = undefined;
      await expect(page.getByRole("dialog")).toContainText("Доставка");
      await expect(page.locator(".detail-row-amount")).toContainText("118");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } finally {
      api.orderDelay = undefined;
      release();
    }
  });
}

test("tracking without history shows no fabricated dates and a pending ETA", async ({
  page,
}) => {
  api.order.statusHistory = [];
  api.order.statusCode = "departed_us";
  api.order.supplyPlanPending = true;
  await page.goto(`/orders/${api.order.id}?details=1&history=1`);
  await expect(page.locator(".detail-dates")).toHaveText("Дата рассчитывается");
  await expect(
    page.locator('.detail-timeline li[aria-current="step"]'),
  ).toContainText("Из США");
  await expect(page.locator(".detail-timeline time")).toHaveCount(0);
  await expect(page.locator(".detail-timeline li")).toHaveCount(7);
  await expect(page.locator(".detail-timeline .step-completed")).toHaveCount(0);
});

test("unknown status keeps every repeated history event without a fictional future", async ({
  page,
}) => {
  api.order.statusCode = "unapproved";
  api.order.statusHistory = [
    "purchased_us",
    "customs",
    "purchased_us",
    "purchased_us",
    "unapproved",
  ].map((statusCode) => ({ statusCode, changedAt: "2026-11-03T10:00:00Z" }));
  await page.goto(`/orders/${api.order.id}?details=1&history=1`);
  await expect(page.locator(".detail-timeline li")).toHaveCount(5);
  await expect(
    page.locator('.detail-timeline [data-source="plan"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('.detail-timeline [aria-current="step"]'),
  ).toContainText("Статус уточняется");
});

test("long content and a large amount fit a narrow order screen", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 812 });
  api.order.previewName =
    "Очень длинное название товара и его подробная комплектация без сокращений";
  api.order.total = "12345678901.99";
  api.order.clientComment = "Комментарий без пробелов: " + "a".repeat(200);
  api.order.delivery.recipientName = "Получатель с длинной фамилией";
  await page.goto(`/orders/${api.order.id}?details=1&history=1`);
  await expect(page.locator(".detail-timeline li")).toHaveCount(10);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.screenshot({
    path: testInfo.outputPath("order-long-320.png"),
    fullPage: true,
  });
});
