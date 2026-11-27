import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";

async function miniApp(page, options = {}) {
  const api = await mockApi(page.context());
  await page.addInitScript(
    ({
      version = 8,
      alreadyOpen = false,
      initData = "fixture-only",
      throws = false,
    }) => {
      const events = new EventTarget();
      const launch = {
        requests: 0,
        expansions: 0,
        report(name, detail) {
          events.dispatchEvent(new CustomEvent(name, { detail }));
        },
      };
      window.launchFixture = launch;
      const sdk = {
        initData,
        isVersionAtLeast: (min) => version >= Number(min),
        isFullscreen: alreadyOpen,
        safeAreaInset: { top: 0 },
        contentSafeAreaInset: { top: 0 },
        requestFullscreen() {
          launch.requests++;
          if (throws) throw Error("UNSUPPORTED");
        },
        expand: () => {
          launch.expansions++;
        },
        onEvent(name, callback) {
          events.addEventListener(name, (event) => callback(event.detail));
        },
      };
      window.Telegram = { WebApp: sdk };
    },
    options,
  );
  return api;
}

async function checkIdentity(page, selector, minimumTop) {
  const identity = page.locator(selector);
  await expect(identity).toContainText("Тестовый пользователь");
  for (const element of [identity, identity.locator(".user-avatar")]) {
    await expect(element).toBeInViewport();
    await expect
      .poll(async () => (await element.boundingBox()).y)
      .toBeGreaterThanOrEqual(minimumTop);
  }
}

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
]) {
  test(`bot launch requests fullscreen and keeps identity below Telegram at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height });
    await miniApp(page);
    await page.goto("/");
    const identity = ".user-header .identity";
    await checkIdentity(page, identity, 48);
    expect(await page.evaluate(() => window.launchFixture.requests)).toBe(1);

    await page.evaluate(() => {
      const sdk = window.Telegram.WebApp;
      sdk.isFullscreen = true;
      window.launchFixture.report("fullscreenChanged");
      sdk.safeAreaInset.top = 59;
      window.launchFixture.report("safeAreaChanged");
      sdk.contentSafeAreaInset.top = 54;
      window.launchFixture.report("contentSafeAreaChanged");
    });
    await checkIdentity(page, identity, 59 + 54);
    expect(
      await page
        .locator(".app-frame")
        .evaluate((el) => el.getBoundingClientRect().top),
    ).toBe(0);
    await page.screenshot({ path: testInfo.outputPath("home-fullscreen.png") });

    await page.locator(identity).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/profile$/);
    await checkIdentity(page, ".profile-identity", 59 + 54);

    await page.evaluate(() => {
      window.Telegram.WebApp.safeAreaInset.top = 24;
      window.launchFixture.report("safeAreaChanged");
      window.Telegram.WebApp.contentSafeAreaInset.top = 48;
      window.launchFixture.report("contentSafeAreaChanged");
    });
    await checkIdentity(page, ".profile-identity", 24 + 48);
    expect(await page.evaluate(() => window.launchFixture.requests)).toBe(1);
    expect(
      await page
        .locator(".app-frame")
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingTop)),
    ).toBe(24 + 48 + 20);

    await page.evaluate(() => {
      window.Telegram.WebApp.isFullscreen = false;
      window.Telegram.WebApp.safeAreaInset.top = 0;
      window.Telegram.WebApp.contentSafeAreaInset.top = 0;
      window.launchFixture.report("safeAreaChanged");
      window.launchFixture.report("contentSafeAreaChanged");
      window.launchFixture.report("fullscreenChanged");
    });
    await checkIdentity(page, ".profile-identity", 48);
    expect(await page.evaluate(() => window.launchFixture.requests)).toBe(1);
    await expect(page.locator(".app-frame")).toHaveCSS("padding-top", "20px");
  });
}

test("an order already opened in fullscreen stays there and opens the order returned by login", async ({
  page,
}) => {
  const initData = "start_param=order_fixture&hash=test-only";
  const api = await miniApp(page, { alreadyOpen: true, initData });
  api.loginOrderId = api.order.id;
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp("/orders/" + api.order.id));
  expect(api.loginBodies).toEqual([{ initData }]);
  expect(
    await page.evaluate(() => [
      window.launchFixture.requests,
      window.launchFixture.expansions,
    ]),
  ).toEqual([0, 0]);
  await expect(page.locator(".app-frame")).toHaveCSS("padding-top", "68px");
});

for (const mode of [
  "older client",
  "request rejected",
  "bridge throws",
  "ordinary browser",
]) {
  test(`home remains usable on ${mode}`, async ({ page }) => {
    await miniApp(page, {
      version: mode === "older client" ? 7 : 8,
      throws: mode === "bridge throws",
      initData: mode === "ordinary browser" ? "" : "fixture-only",
    });
    await page.goto("/");
    const identity = page.locator(".user-header .identity");
    await expect(identity).toBeVisible();
    if (mode === "request rejected") {
      await page.evaluate(() =>
        window.launchFixture.report("fullscreenFailed", {
          error: "UNSUPPORTED",
        }),
      );
    }
    const requested = ["request rejected", "bridge throws"].includes(mode);
    expect(await page.evaluate(() => window.launchFixture.requests)).toBe(
      Number(requested),
    );
    expect(await page.evaluate(() => window.launchFixture.expansions)).toBe(
      mode === "ordinary browser" ? 0 : 1,
    );
    await expect(page.locator("[data-telegram-fullscreen]")).toHaveCount(0);
    await identity.click();
    await expect(page.locator(".profile-identity")).toBeVisible();
  });
}
