import { expect, test } from "@playwright/test";
import { catalogFixture } from "./catalog-fixture.mjs";

const cards = (page) => page.locator(".commerce-card[role=button]");
const tab = (page, path) =>
  page.locator('nav.bottom-nav > a[href="' + path + '"]');
const filter = (page, name) => page.getByRole("button", { name, exact: true });
function pause(control, key) {
  let release;
  control.gates.set(
    key,
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  return release;
}
const place = (page) =>
  page.evaluate(() => ({
    y: document.scrollingElement.scrollTop,
    row: [...document.querySelectorAll(".commerce-card")]
      .find((el) => el.getBoundingClientRect().bottom > 80)
      ?.getAttribute("aria-label"),
  }));

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
]) {
  test(
    "catalog restores the loaded row, sort and filter at " + width,
    async ({ page, context }) => {
      await page.setViewportSize({ width, height });
      const { control } = await catalogFixture(context);
      await page.goto("/catalog");
      await filter(page, "PlayStation").click();
      await filter(page, "Сортировка").click();
      await filter(page, "Сначала дешевле").click();
      await expect(cards(page).first()).toHaveAttribute(
        "aria-label",
        "PlayStation 42",
      );
      await filter(page, "Показать ещё").click();
      await expect(cards(page)).toHaveCount(22);
      // Test the appended page as well as the first page.
      const last = cards(page).last();
      await last.scrollIntoViewIfNeeded();
      const expected = await place(page);
      expect(expected.y).toBeGreaterThan(500);
      const reads = control.requests.filter((url) =>
        url.includes("/products?"),
      ).length;
      await tab(page, "/profile").click();
      await tab(page, "/catalog").click();
      await expect(cards(page)).toHaveCount(22);
      await expect.poll(() => place(page)).toEqual(expected);
      await expect(filter(page, "PlayStation")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(cards(page).first()).toHaveAttribute(
        "aria-label",
        "PlayStation 42",
      );
      expect(
        control.requests.filter((url) => url.includes("/products?")).length,
      ).toBe(reads);
      await last.click();
      await expect(page.locator(".product-heading")).toHaveText(
        "Steam Machine",
      );
      await page.locator(".commerce-back").click();
      await expect.poll(() => place(page)).toEqual(expected);
    },
  );
}
test("out-of-order filters retain geometry without displaying stale rows", async ({
  context,
  page,
}) => {
  const { control, categories } = await catalogFixture(context);
  const psDone = pause(control, categories[0].id),
    appleDone = pause(control, categories[1].id);
  await page.goto("/catalog");
  await expect(cards(page)).toHaveCount(20);
  const footer = () =>
    page
      .locator(".commerce-other")
      .evaluate((e) => e.getBoundingClientRect().top);
  const before = await footer();
  try {
    await filter(page, "PlayStation").click();
    await expect
      .poll(() => control.requests.some((r) => r.includes(categories[0].id)))
      .toBe(true);
    await expect(cards(page)).toHaveCount(0);
    await expect(page.locator(".commerce-grid")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(Math.abs((await footer()) - before)).toBeLessThan(1);
    await filter(page, "Apple").click();
    await expect(filter(page, "Apple")).toHaveAttribute("aria-pressed", "true");
    expect(Math.abs((await footer()) - before)).toBeLessThan(1);
    appleDone();
    await expect(cards(page).first()).toHaveAttribute("aria-label", "Apple 1");
    psDone();
    await expect(cards(page)).toHaveCount(20);
    expect(
      await cards(page).evaluateAll((nodes) =>
        nodes.every((n) => n.getAttribute("aria-label").startsWith("Apple ")),
      ),
    ).toBe(true);
  } finally {
    psDone();
    appleDone();
  }
  control.failList = true;
  await filter(page, "PlayStation").click();
  await expect(page.getByRole("alert")).toBeVisible();
  control.failList = false;
  await filter(page, "Повторить").click();
  await expect(cards(page).first()).toHaveAttribute(
    "aria-label",
    "Steam Machine",
  );
  await filter(page, "Пусто").click();
  await expect(
    page.getByRole("heading", { name: "Ничего не нашли" }),
  ).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
});
test("list preview and direct detail reserve the gallery; only confirmed details expose actions", async ({
  context,
  page,
}) => {
  const { control, products } = await catalogFixture(context);
  await page.goto("/catalog");
  const done = pause(control, "detail");
  try {
    await cards(page).first().click();
    await expect(page.locator(".product-heading")).toHaveText("Steam Machine");
    await expect(page.locator(".commerce-gallery img").first()).toBeVisible();
    await expect(page.locator(".product-contact")).toHaveCount(0);
    control.failProduct = true;
  } finally {
    done();
  }
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".commerce-back")).toBeVisible();
  control.failProduct = false;
  await filter(page, "Повторить").click();
  await expect(page.locator(".product-contact")).toBeVisible();
  const direct = pause(control, "detail");
  try {
    await page.goto("/catalog?product=" + products[1].id);
    await expect(page.locator(".catalog-loading-cover")).toBeVisible();
    await expect(page.locator(".product-heading,.product-contact")).toHaveCount(
      0,
    );
    const height = await page
      .locator(".commerce-gallery")
      .evaluate((el) => el.offsetHeight);
    direct();
    await expect(page.locator(".product-heading")).toHaveText("Apple 1");
    expect(
      await page.locator(".commerce-gallery").evaluate((el) => el.offsetHeight),
    ).toBe(height);
  } finally {
    direct();
  }
});
for (const motion of ["reduce", "no-preference"]) {
  test(
    "rapid taps, drag and keyboard select the last tab with motion " + motion,
    async ({ context, page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.emulateMedia({ reducedMotion: motion });
      const { state } = await catalogFixture(context);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      const dock = page.locator("nav.bottom-nav");
      await expect(dock).toBeVisible();
      const r = await dock.boundingBox(),
        y = r.y + r.height / 2;
      const x = (i) => r.x + (r.width * (i + 0.5)) / 4;
      for (const i of [1, 2, 3, 2, 1, 0]) await page.mouse.click(x(i), y);
      await expect(tab(page, "/")).toHaveAttribute("aria-current", "page");
      await page.mouse.move(x(0), y);
      await page.mouse.down();
      await page.mouse.move(x(3), y, { steps: 15 });
      if (motion === "reduce")
        await expect(dock.locator(".glass-lens")).toBeHidden();
      await page.mouse.up();
      await expect(page).toHaveURL(/\/profile$/);
      await expect(tab(page, "/profile")).toHaveClass(/active/);
      await expect(dock.locator("a.active")).toHaveCount(1);
      await tab(page, "/chats").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/chats$/);
      await expect(tab(page, "/chats")).toBeFocused();
      expect(errors).toEqual([]);
      expect(state.unknown).toEqual([]);
    },
  );
}

test("visited tabs stay visible during refresh and a different user starts with a fresh catalog", async ({
  page,
  context,
}) => {
  const { state, control } = await catalogFixture(context);
  await page.addInitScript(() => {
    window.Telegram = {
      WebApp: {
        initData: "fixture-native-init-data",
        isVersionAtLeast: () => false,
      },
    };
  });
  await page.goto("/");
  const home = page.locator(".home-screen .home-estimate");
  await expect(home).toBeVisible();
  await tab(page, "/chats").click();
  await expect(page.locator(".chat-list-row").first()).toBeVisible();
  await tab(page, "/profile").click();
  await expect(page.locator(".profile-empty")).toBeVisible();
  await tab(page, "/catalog").click();
  await filter(page, "Apple").click();
  await expect(cards(page).first()).toHaveAttribute("aria-label", "Apple 1");
  const waiters = new Set();
  let holding = true;
  await context.route(
    "https://api.audit.invalid/api/client/**",
    async (route) => {
      if (holding && route.request().method() === "GET")
        await new Promise((resolve) => waiters.add(resolve));
      return route.fallback();
    },
  );
  try {
    await tab(page, "/").click();
    await expect(home).toBeVisible();
    await tab(page, "/chats").click();
    await expect(page.locator(".chat-list-row").first()).toBeVisible();
    await tab(page, "/profile").click();
    await expect(page.locator(".profile-identity")).toBeVisible();
    await expect(page.locator(".profile-empty")).toBeVisible();
  } finally {
    holding = false;
    for (const resume of waiters) resume();
  }
  await filter(page, "Выйти из аккаунта").click();
  await expect(
    page.getByText("Вы вышли из аккаунта.", { exact: false }),
  ).toBeVisible();
  state.user = "second-catalog-fixture";
  await page
    .getByRole("button", { name: /Попробовать снова|Обновить сессию/ })
    .first()
    .click();
  const done = pause(control, "all");
  try {
    await tab(page, "/catalog").click();
    await expect(filter(page, "Все")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".catalog-placeholder").first()).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
  } finally {
    done();
  }
  await expect(cards(page).first()).toHaveAttribute(
    "aria-label",
    "Steam Machine",
  );
});
