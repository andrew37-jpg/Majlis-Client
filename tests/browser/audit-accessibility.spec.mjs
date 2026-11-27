import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { catalogFixture } from "./catalog-fixture.mjs";

test("the login status gives way to a catalog with keyboard and new-tab navigation", async ({
  context,
  page,
}) => {
  const { products } = await catalogFixture(context);
  const login = Promise.withResolvers();
  await context.route("**/api/auth/client/refresh", async (route) => {
    await login.promise;
    await route.fallback();
  });
  await page.goto("/catalog", { waitUntil: "domcontentloaded" });
  const status = page
    .getByRole("status")
    .filter({ hasText: "Загружаем Majlis" });
  try {
    await expect(status).toBeVisible();
    await expect(status).toContainText("Входим в аккаунт.");
    await expect(page.getByRole("main")).toHaveCount(1);
  } finally {
    login.resolve();
  }
  const link = page.getByRole("link", { name: products[0].name, exact: true });
  await expect(link).toBeVisible();
  await expect(link).not.toHaveAttribute("aria-current", "page");
  await expect(status).toHaveCount(0);
  const href = "/catalog?product=" + products[0].id;
  await expect(link).toHaveAttribute("href", href);

  const opened = context.waitForEvent("page");
  await link.click({ button: "middle" });
  const tab = await opened;
  await expect(tab).toHaveURL(new URL(href, page.url()).href);
  await expect(tab.locator(".product-heading")).toHaveText(products[0].name);
  await tab.close();
  await expect(page).toHaveURL(/\/catalog$/);
  await page.bringToFront();

  const sort = page.getByRole("button", { name: "Сортировка" });
  await sort.focus();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.locator(".product-heading")).toHaveText(products[0].name);
  await page.goBack();
  await expect(link).toBeVisible();
});

test("widget keeps the displayed revision when an update contains a malformed step", async ({
  page,
}) => {
  const widget = await readFile(
    new URL("../../integrations/telegram-widget/order.html", import.meta.url),
    "utf8",
  );
  await page.route("https://widget.test/order", (route) =>
    route.fulfill({ contentType: "text/html", body: widget }),
  );
  await page.addInitScript(() => {
    const listeners = new Map();
    window.TelegramWidget = {
      chatData: JSON.stringify({
        revision: 1,
        number: "TEST-1",
        status: "В пути",
        steps: ["В пути"],
        stage: 0,
      }),
      onEvent(name, callback) {
        listeners.set(name, callback);
      },
      ready() {},
    };
    window.updateTestWidget = (payload) => {
      window.TelegramWidget.chatData = JSON.stringify(payload);
      listeners.get("chatDataChanged")();
    };
  });
  await page.goto("https://widget.test/order");
  await expect(page.locator("#steps .done")).toHaveText("В пути");
  const update = {
    revision: 2,
    number: "TEST-2",
    status: "Получен",
    steps: ["Доставка", "Получен"],
    stage: 1,
  };
  await page.evaluate((payload) => window.updateTestWidget(payload), {
    ...update,
    steps: ["Доставка", { name: "Получен" }],
  });
  await expect(page.locator("#status")).toHaveText("В пути");
  await expect(page.locator("#number")).toHaveText("TEST-1");
  await expect(page.locator("#steps > span")).toHaveText(["В пути"]);
  await page.evaluate((payload) => window.updateTestWidget(payload), update);
  await expect(page.locator("#status")).toHaveText("Получен");
  await expect(page.locator("#steps .done")).toHaveText(update.steps);
});
