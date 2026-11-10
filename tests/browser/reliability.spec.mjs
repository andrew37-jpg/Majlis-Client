import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";
import fs from "node:fs/promises";
import path from "node:path";
let api, errors;
test.beforeEach(async ({ context, page }) => {
  api = await mockApi(context);
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    if (
      ["warning", "error"].includes(message.type()) &&
      !message.text().startsWith("Failed to load resource:")
    )
      errors.push(message.text());
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(api.unknown).toEqual([]);
});
async function payment(page) {
  await page.goto(`/orders/${api.order.id}?details=1`);
  await page.locator(".detail-row").filter({ hasText: "Оплата" }).click();
  await expect(
    page.getByRole("button", { name: "Перейти к оплате", exact: true }),
  ).toBeVisible();
}
async function bank(page) {
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("button", { name: "Перейти к оплате", exact: true })
    .click();
  const tab = await popup;
  await tab.waitForLoadState();
  return tab;
}
async function returned(page, tab) {
  await tab.close();
  await page.bringToFront();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
for (const status of ["pending", "succeeded", "failed"])
  test(`bank return reads server ${status} without replaying commands`, async ({
    page,
  }) => {
    await payment(page);
    const tab = await bank(page);
    const before = api.reads;
    api.order.payment.status = status;
    if (status === "succeeded") api.order.paymentStatus = "paid";
    await returned(page, tab);
    await expect.poll(() => api.reads).toBeGreaterThan(before);
    if (status === "pending") {
      await expect(
        page.getByRole("button", { name: "Обновить статус оплаты" }),
      ).toBeVisible();
      await page.waitForTimeout(400);
      expect(api.reads).toBe(before + 1);
    } else
      await expect(page.locator(".order-outcome h1")).toContainText(
        status === "succeeded" ? "получена" : "не прошла",
      );
    expect(
      api.calls.filter(
        (c) => c.method === "POST" && /\/(payment|confirm)$/.test(c.path),
      ),
    ).toEqual([]);
  });
test("return network error retains manual retry and recovers paid state", async ({
  page,
}) => {
  await payment(page);
  const tab = await bank(page);
  api.orderError = 503;
  await returned(page, tab);
  await expect(page.locator('.payment-panel [role="alert"]')).toBeVisible();
  api.orderError = 0;
  api.order.paymentStatus = "paid";
  await page.getByRole("button", { name: "Обновить статус оплаты" }).click();
  await expect(page.locator(".order-outcome h1")).toContainText("получена");
});
test("expired session on return cannot display payment success", async ({
  page,
}) => {
  await payment(page);
  const tab = await bank(page);
  api.orderError = 401;
  api.expired = true;
  await returned(page, tab);
  await expect(
    page
      .getByRole("button", { name: /Войти через Telegram|Попробовать снова/ })
      .first(),
  ).toBeVisible();
  await expect(page.locator(".order-outcome")).toHaveCount(0);
});
test("unmounted payment sheet does not refresh on return", async ({ page }) => {
  await payment(page);
  const tab = await bank(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const reads = api.reads;
  await returned(page, tab);
  await page.waitForTimeout(400);
  expect(api.reads).toBe(reads);
});
test("a payment mutation still blocks dismissal until its response", async ({
  context,
  page,
}) => {
  api.order.payment = null;
  let release;
  const response = new Promise((resolve) => {
    release = resolve;
  });
  let commands = 0;
  await context.route(
    `https://api.audit.invalid/api/client/orders/${api.order.id}/payment`,
    async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      commands++;
      await response;
      return route.fulfill({
        status: 503,
        json: { message: "Изолированная ошибка платёжной команды" },
        headers: {
          "access-control-allow-origin": "http://127.0.0.1:5395",
          "access-control-allow-credentials": "true",
        },
      });
    },
  );
  try {
    await payment(page);
    await page
      .getByRole("button", { name: "Перейти к оплате", exact: true })
      .click();
    await expect.poll(() => commands).toBe(1);
    const close = page
      .getByRole("dialog")
      .getByRole("button", { name: "Закрыть", exact: true });
    await expect(close).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeVisible();
    release();
    await expect(page.locator('.payment-panel [role="alert"]')).toBeVisible();
    await expect(close).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(commands).toBe(1);
    expect(api.bankOpens).toBe(0);
  } finally {
    release();
  }
});
async function manager(page) {
  await page.goto("/manager");
  await page.locator(".manager-order-picker").click();
  await page
    .getByRole("dialog")
    .getByText(api.order.previewName, { exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Спросить: Где сейчас заказ?" }),
  ).toBeVisible();
}
async function remountManager(page) {
  await page.getByRole("link", { name: "Главная", exact: true }).click();
  await page.locator(".home-screen .manager-avatar").click();
  await expect(page.locator(".manager-heading")).toBeVisible();
}
test("accepted request with lost response keeps key across navigation, then renews", async ({
  page,
}) => {
  await manager(page);
  api.loseResponse = true;
  await page
    .getByRole("button", { name: "Спросить: Где сейчас заказ?" })
    .click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await remountManager(page);
  await page
    .getByRole("button", { name: "Спросить: Где сейчас заказ?" })
    .click();
  await expect(
    page.getByText("Обращение сохранено сервером.", { exact: true }),
  ).toBeVisible();
  expect(api.keys).toHaveLength(2);
  expect(api.keys[0]).toBe(api.keys[1]);
  expect(api.records.size).toBe(1);
  await page
    .getByRole("button", { name: "Спросить: Где сейчас заказ?" })
    .click();
  await expect.poll(() => api.keys.length).toBe(3);
  expect(api.keys[2]).not.toBe(api.keys[0]);
});
test("logout clears pending request and drafts before another user enters", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Telegram = {
      WebApp: {
        initData: "fixture-native-init-data",
        isVersionAtLeast: () => false,
      },
    };
  });
  await manager(page);
  api.loseResponse = true;
  await page
    .getByRole("button", { name: "Спросить: Где сейчас заказ?" })
    .click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  const key = api.keys[0];
  await page.getByRole("link", { name: "Профиль", exact: true }).click();
  await page
    .getByRole("button", { name: "Выйти из аккаунта", exact: true })
    .click();
  await expect(
    page.getByText("Вы вышли из аккаунта.", { exact: false }),
  ).toBeVisible();
  api.user = "fa000000-0000-4000-8000-000000000002";
  // Login through the same app/store; no page reload or test-only store mutation.
  await page
    .getByRole("button", { name: /Попробовать снова|Обновить сессию/ })
    .first()
    .click();
  await page.getByRole("link", { name: "Главная", exact: true }).click();
  await page.locator(".home-screen .manager-avatar").click();
  await page.locator(".manager-order-picker").click();
  await page
    .getByRole("dialog")
    .getByText(api.order.previewName, { exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Спросить: Где сейчас заказ?" })
    .click();
  await expect.poll(() => api.keys.length).toBe(2);
  expect(api.keys[1]).not.toBe(key);
});
test("orders error retries, dialog traps focus and Escape restores focus", async ({
  page,
}) => {
  api.listError = 503;
  await page.goto("/orders");
  await expect(page.getByRole("alert")).toBeVisible();
  api.listError = 0;
  await page
    .getByRole("button", { name: "Попробовать снова", exact: true })
    .click();
  await expect(
    page.getByText(api.order.previewName, { exact: true }).first(),
  ).toBeVisible();
  await page.locator(".stage-trigger").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"]'),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".stage-trigger")).toBeFocused();
});
test("unconnected general chat announces limitation and preserves draft; cart is disabled", async ({
  page,
}) => {
  await page.goto("/chats");
  await expect(page.locator(".general-question")).toContainText(
    "Отправка пока недоступна",
  );
  await page.locator(".general-question").click();
  await page
    .getByRole("textbox", { name: "Сообщение", exact: true })
    .fill("Локальный черновик");
  await expect(
    page.getByRole("button", { name: "Отправить сообщение" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "‹ Назад", exact: true }).click();
  await page.locator(".general-question").click();
  await expect(
    page.getByRole("textbox", { name: "Сообщение", exact: true }),
  ).toHaveValue("Локальный черновик");
  await page.goto("/catalog");
  await expect(
    page.getByRole("button", { name: "Корзина пока недоступна" }),
  ).toBeDisabled();
});
for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
])
  test(`screens and keyboard dialog ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    for (const [label, url] of [
      ["checkout", `/orders/${api.order.id}?checkout=1`],
      ["details", `/orders/${api.order.id}?details=1`],
      ["manager", "/manager"],
      ["general-chat", "/chats?general=1"],
    ]) {
      await page.goto(url);
      await page.waitForTimeout(800);
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const out = process.env.MAJLIS_SCREENSHOTS || testInfo.outputDir;
      await fs.mkdir(out, { recursive: true });
      await page.screenshot({
        path: path.join(out, `${label}-${width}.png`),
        fullPage: true,
      });
      if (label === "details") {
        await page.getByRole("button", { name: /Состав/ }).click();
        await expect(page.locator("#detail-items")).toBeVisible();
        await expect(page.locator("#detail-items")).toHaveCSS(
          "padding-left",
          "52px",
        );
        await page.screenshot({
          path: path.join(out, `items-${width}.png`),
          fullPage: true,
        });
        await page.locator(".detail-row").filter({ hasText: "Оплата" }).click();
        await page
          .getByRole("button", { name: "Перейти к оплате", exact: true })
          .waitFor();
        await page.screenshot({
          path: path.join(out, `payment-${width}.png`),
          fullPage: true,
        });
      }
    }
    api.order.source = "avito";
    await page.goto(`/orders/${api.order.id}?checkout=1`);
    await expect(page.locator(".avito")).toBeVisible();
  });

test("compact order items retain the narrow-screen breakpoint", async ({
  page,
}) => {
  await page.setViewportSize({ width: 359, height: 812 });
  await page.goto(`/orders/${api.order.id}?details=1`);
  await page.getByRole("button", { name: /Состав/ }).click();
  await expect(page.locator("#detail-items")).toHaveCSS("padding-left", "0px");
});

async function trackCheckoutListeners(page) {
  await page.addInitScript(() => {
    const listeners = new Set();
    const add = window.addEventListener.bind(window);
    const remove = window.removeEventListener.bind(window);
    window.addEventListener = (type, listener, options) => {
      if (type === "majlis:checkout-back") listeners.add(listener);
      return add(type, listener, options);
    };
    window.removeEventListener = (type, listener, options) => {
      if (type === "majlis:checkout-back") listeners.delete(listener);
      return remove(type, listener, options);
    };
    window.checkoutListenerCount = () => listeners.size;
  });
}

test("checkout leaves no back listener after leaving during initial loading", async ({
  page,
}) => {
  await trackCheckoutListeners(page);
  for (let attempt = 0; attempt < 3; attempt++) {
    let release;
    api.orderDelay = new Promise((resolve) => {
      release = resolve;
    });
    const before = api.reads;
    try {
      if (attempt === 0) await page.goto(`/orders/${api.order.id}?checkout=1`);
      else await page.goBack();
      await expect.poll(() => api.reads).toBeGreaterThan(before);
      await expect(
        page.getByText("Загружаем заказ…", { exact: true }),
      ).toBeVisible();
      await page
        .locator(".client-chrome")
        .getByRole("button", { name: "Закрыть", exact: true })
        .click();
      await expect(page).toHaveURL("http://127.0.0.1:5395/");
      api.orderDelay = undefined;
      release();
      await expect
        .poll(() => page.evaluate(() => window.checkoutListenerCount()))
        .toBe(0);
      expect(
        await page.evaluate(() =>
          window.dispatchEvent(
            new Event("majlis:checkout-back", { cancelable: true }),
          ),
        ),
      ).toBe(true);
    } finally {
      api.orderDelay = undefined;
      release();
    }
  }
});

test("checkout redirect to order details leaves no back listener", async ({
  page,
}) => {
  await trackCheckoutListeners(page);
  api.order.paymentStatus = "paid";
  api.order.payment.status = "succeeded";
  api.order.statusCode = "purchased_us";
  await page.goto(`/orders/${api.order.id}`);
  await expect(page).toHaveURL(/details=1/);
  await expect(
    page.locator(".detail-row").filter({ hasText: "Оплата" }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.checkoutListenerCount()))
    .toBe(0);
});

test("direct product entry returns to a loaded catalog without duplicate list requests", async ({
  page,
}) => {
  const product = {
    id: "c1000000-0000-4000-8000-000000000001",
    name: "Товар для проверки возврата",
    unitPrice: "10000",
    currency: "RUB",
    priceOnRequest: false,
    description: "Описание тестового товара",
    images: [],
    options: { memory: [], color: [] },
  };
  api.products = [product];
  await page.goto(`/catalog?product=${product.id}`);
  await expect(
    page.getByRole("heading", { name: product.name, exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "‹ Назад", exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:5395/catalog");
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await expect(
    page.getByText("В каталоге пока пусто", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Сервер вернул некорректную страницу каталога.", {
      exact: true,
    }),
  ).toHaveCount(0);
  expect(
    api.calls.filter(
      (call) => call.path === "/api/client/products" && call.method === "GET",
    ),
  ).toHaveLength(1);
  await page.getByText(product.name, { exact: true }).click();
  await page.getByRole("button", { name: "‹ Назад", exact: true }).click();
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  expect(
    api.calls.filter(
      (call) => call.path === "/api/client/products" && call.method === "GET",
    ),
  ).toHaveLength(1);
});

test("direct payment return shows a failed server payment immediately", async ({
  page,
}) => {
  api.order.payment.status = "failed";
  await page.goto(`/orders/${api.order.id}?checkout=1&verify=1`);
  await expect(page.locator(".outcome-failed")).toBeVisible({ timeout: 2500 });
  expect(
    api.calls.filter(
      (c) => c.method === "POST" && /\/(confirm|payment)$/.test(c.path),
    ),
  ).toEqual([]);
});

test("order chat sends once and reloads the server message after returning", async ({
  page,
}) => {
  const path = `/orders/${api.order.id}/chat/messages`;
  await page.goto(`/chats?order=${api.order.id}`);
  const draft = page.getByPlaceholder("Сообщение", { exact: true });
  await draft.fill("Тестовое сообщение на изолированных данных");
  await draft.press("Enter");
  await expect(
    page
      .locator(".reader-message")
      .filter({ hasText: "Тестовое сообщение на изолированных данных" }),
  ).toHaveCount(1);
  await page.reload();
  await expect(
    page
      .locator(".reader-message")
      .filter({ hasText: "Тестовое сообщение на изолированных данных" }),
  ).toHaveCount(1);
  expect(
    api.calls.filter(
      (call) => call.path.endsWith(path) && call.method === "POST",
    ),
  ).toHaveLength(1);
});

test("correction retries after closing the sheet reuse only the matching pending operation", async ({
  page,
}) => {
  await page.goto(`/orders/${api.order.id}?details=1`);
  async function submit(text) {
    await page.locator(".detail-correction").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("textbox").fill(text);
    await sheet.getByRole("button", { name: "Отправить менеджеру" }).click();
    return sheet;
  }
  api.loseResponse = true;
  let sheet = await submit("Проверьте адрес");
  await expect(
    sheet.getByRole("button", { name: "Отправить менеджеру" }),
  ).toBeEnabled();
  await expect.poll(() => api.keys.length).toBe(1);
  await page.keyboard.press("Escape");
  await sheet.getByRole("button", { name: "Закрыть без сохранения" }).click();
  sheet = await submit("Проверьте получателя");
  await expect(
    sheet.getByText("Обращение сохранено.", { exact: false }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  sheet = await submit("Проверьте адрес");
  await expect(
    sheet.getByText("Обращение сохранено.", { exact: false }),
  ).toBeVisible();
  expect(api.keys).toEqual([api.keys[0], api.keys[1], api.keys[0]]);
  expect(api.records.size).toBe(2);
});
