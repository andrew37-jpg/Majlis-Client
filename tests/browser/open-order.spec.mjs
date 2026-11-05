import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import { mockApi } from "./api.mjs";

let api, errors, telegramRequests;
test.beforeEach(async ({ context, page }) => {
  api = await mockApi(context);
  errors = [];
  telegramRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Never contact Telegram or launch a real application. An aborted navigation simulates a blocked handoff.
  await context.route("https://t.me/**", async (route) => {
    telegramRequests.push(route.request());
    await route.abort("aborted");
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(api.unknown).toEqual([]);
});

async function publicPage(page, url = "/open-order?startapp=order_fixture") {
  const response = await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Ваш заказ в MAJLIS" }),
  ).toBeVisible();
  await expect(
    page.locator(".app-frame, .auth-screen, .bottom-nav, .client-chrome"),
  ).toHaveCount(0);
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toBe("no-store");
  return response;
}

async function configuredBot(context, username) {
  // Only replace the public runtime setting in the local HTML, not application behavior.
  await context.route("http://127.0.0.1:5395/open-order**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const original = 'telegramClientBotUsername:"majlis_test_bot"';
    expect(body).toContain(original);
    await route.fulfill({
      response,
      body: body.replace(
        original,
        `telegramClientBotUsername:${JSON.stringify(username)}`,
      ),
    });
  });
}

test("public order entry skips auth and preserves the full token in automatic and manual links", async ({
  page,
}) => {
  api.expired = true;
  const token = "order_fixture+A/B=&?#%25";
  await publicPage(
    page,
    `/open-order?startapp=${encodeURIComponent(token)}&authError=cancelled`,
  );
  const link = page.getByRole("link", { name: "Открыть в Telegram" });
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  const destination = new URL(href);
  expect(destination.origin + destination.pathname).toBe(
    "https://t.me/majlis_test_bot",
  );
  expect([...destination.searchParams]).toEqual([["startapp", token]]);
  await expect.poll(() => telegramRequests.length).toBe(1);
  expect(telegramRequests[0].url()).toBe(href);
  expect(telegramRequests[0].headers().referer).toBeUndefined();
  expect(new URL(page.url()).searchParams.get("authError")).toBe("cancelled");
  await link.focus();
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => telegramRequests.length).toBe(2);
  expect(telegramRequests[1].url()).toBe(href);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.reload();
  await expect(link).toBeVisible();
  await page.waitForTimeout(200);
  expect(telegramRequests.length).toBe(2);
  expect(api.calls).toEqual([]);
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem("majlis:oidc-redirect-pending"),
    ),
  ).toBeNull();
});

test("returning from the external handoff does not automatically redirect again", async ({
  context,
  page,
}) => {
  await publicPage(page);
  await expect.poll(() => telegramRequests.length).toBe(1);
  await context.route("https://t.me/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<h1>Isolated Telegram navigation target</h1>",
    }),
  );
  await page.getByRole("link", { name: "Открыть в Telegram" }).click();
  await expect(page).toHaveURL(/https:\/\/t.me\/majlis_test_bot/);
  await page.goBack();
  await expect(
    page.getByRole("link", { name: "Открыть в Telegram" }),
  ).toBeVisible();
  await page.waitForTimeout(200);
  expect(page.url()).toContain("/open-order?");
  expect(api.calls).toEqual([]);
});

for (const query of [
  "",
  "?startapp",
  "?startapp=",
  "?startapp=order_",
  "?startapp=checkout_x",
  "?startapp=order_a&startapp=order_b",
]) {
  test(`invalid public order link does not redirect: ${query || "missing"}`, async ({
    page,
  }) => {
    await publicPage(page, "/open-order" + query);
    await expect(page.getByRole("alert")).toHaveText("Некорректная ссылка");
    await expect(
      page.getByRole("link", { name: "Открыть в Telegram" }),
    ).toHaveCount(0);
    expect(telegramRequests).toEqual([]);
    expect(api.calls).toEqual([]);
  });
}

for (const username of [
  "",
  "@mets_majlis_bot",
  "https://t.me/mets_majlis_bot",
  "bot/invalid",
]) {
  test(`unavailable bot configuration shows no broken link: ${username || "missing"}`, async ({
    context,
    page,
  }) => {
    await configuredBot(context, username);
    await publicPage(page);
    await expect(page.getByRole("alert")).toHaveText(
      "Переход в Telegram временно недоступен",
    );
    await expect(
      page.getByRole("link", { name: "Открыть в Telegram" }),
    ).toHaveCount(0);
    expect(telegramRequests).toEqual([]);
    expect(api.calls).toEqual([]);
  });
}

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
]) {
  test(`public order entry layout ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await publicPage(page);
    await expect.poll(() => telegramRequests.length).toBe(1);
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(page.locator(".order-entry")).toHaveCSS(
      "background-color",
      "rgb(3, 6, 22)",
    );
    const link = page.getByRole("link", { name: "Открыть в Telegram" });
    await link.focus();
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toBeInViewport();
    await fs.mkdir(testInfo.outputDir, { recursive: true });
    await page.screenshot({
      path: path.join(testInfo.outputDir, `open-order-${width}.png`),
      fullPage: true,
    });
    expect(api.calls).toEqual([]);
  });
}

test("other routes still require a session, including paths below open-order", async ({
  context,
  page,
}) => {
  api.expired = true;
  await context.addInitScript(() =>
    sessionStorage.setItem("majlis:oidc-redirect-pending", "1"),
  );
  for (const url of [
    "/",
    "/catalog",
    "/chats",
    "/profile",
    "/manager",
    "/orders",
    `/orders/${api.order.id}`,
    "/result/success",
    "/open-order/anything",
  ]) {
    const before = api.calls.length;
    await page.goto(url);
    await expect(page.locator(".auth-screen")).toBeVisible();
    await expect(page.locator(".order-entry")).toHaveCount(0);
    expect(
      api.calls
        .slice(before)
        .some((call) => call.path === "/api/auth/client/refresh"),
    ).toBe(true);
    expect(
      api.calls
        .slice(before)
        .every((call) => call.path.startsWith("/api/auth/")),
    ).toBe(true);
  }
});

test("automatic browser OIDC login remains enabled on a protected route", async ({
  context,
  page,
}) => {
  api.expired = true;
  let destination;
  await context.route("**/api/auth/client/telegram/oidc/start?**", (route) => {
    destination = route.request().url();
    return route.fulfill({ status: 204 });
  });
  await page.goto("/catalog");
  await expect.poll(() => destination).toBeTruthy();
  expect(new URL(destination).searchParams.get("returnUrl")).toBe(
    "http://127.0.0.1:5395/catalog",
  );
});

test("Mini App forwards only original signed initData and opens the server-selected Avito order", async ({
  context,
  page,
}) => {
  const initData =
    "query_id=fixture&start_param=order_fixture&auth_date=1&hash=fixture-not-a-real-signature";
  await context.addInitScript((raw) => {
    window.Telegram = {
      WebApp: {
        initData: raw,
        initDataUnsafe: { start_param: "order_untrusted" },
      },
    };
  }, initData);
  api.loginOrderId = api.order.id;
  api.order.source = "avito";
  await page.goto("/?startapp=order_untrusted_url");
  await expect(page).toHaveURL(new RegExp(`/orders/${api.order.id}`));
  await expect(page.locator(".avito")).toBeVisible();
  expect(api.loginBodies).toEqual([{ initData }]);
  expect(
    api.calls.some((call) => call.path === "/api/auth/client/refresh"),
  ).toBe(false);
  expect(
    api.calls.some(
      (call) => call.path === `/api/client/orders/${api.order.id}`,
    ),
  ).toBe(true);
  expect(
    api.calls.filter((call) => call.method === "POST").map((call) => call.path),
  ).toEqual(["/api/auth/client/telegram"]);
});

test("public entry with trailing slash works even without API configuration", async ({
  context,
  page,
}) => {
  await context.route("http://127.0.0.1:5395/open-order/**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const original = 'apiBaseUrl:"https://api.audit.invalid"';
    expect(body).toContain(original);
    await route.fulfill({
      response,
      body: body.replace(original, 'apiBaseUrl:""'),
    });
  });
  await publicPage(page, "/open-order/?startapp=order_fixture");
  await expect.poll(() => telegramRequests.length).toBe(1);
  await expect(
    page.getByRole("link", { name: "Открыть в Telegram" }),
  ).toBeVisible();
  expect(api.calls).toEqual([]);
});

test("public entry remains anonymous even when Telegram initData is available", async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    window.Telegram = {
      WebApp: {
        initData:
          "query_id=fixture&start_param=order_fixture&auth_date=1&hash=fixture-not-a-real-signature",
      },
    };
  });
  await publicPage(page);
  await expect.poll(() => telegramRequests.length).toBe(1);
  expect(api.calls).toEqual([]);
  expect(api.loginBodies).toEqual([]);
  await expect(page.locator(".splash-overlay")).toHaveCount(0);
});

test("public splash respects reduced motion and keeps the Telegram action usable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await publicPage(page);
  const particles = page.locator(".splash-backdrop-star");
  await expect(particles.first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".splash-backdrop-ray")).toHaveCSS(
    "animation-name",
    "none",
  );
  expect(
    await particles
      .first()
      .evaluate(
        (element) => getComputedStyle(element, "::after").animationName,
      ),
  ).toBe("none");
  const link = page.getByRole("link", { name: "Открыть в Telegram" });
  await expect(link).toBeInViewport();
  await link.focus();
  await expect(link).toBeFocused();
  expect(api.calls).toEqual([]);
});
