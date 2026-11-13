import { expect, test } from "@playwright/test";
import { catalogFixture } from "./catalog-fixture.mjs";

// PNG byte equality also detects visually identical pixels rounded by the compositor.
async function maxChannelDifference(page, first, second) {
  return page.evaluate(
    async (encoded) => {
      const pixels = await Promise.all(
        encoded.map(async (data) => {
          const image = new Image();
          image.src = "data:image/png;base64," + data;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      if (pixels[0].length !== pixels[1].length)
        throw Error("Different capture sizes");
      return pixels[0].reduce(
        (maximum, value, i) =>
          Math.max(maximum, Math.abs(value - pixels[1][i])),
        0,
      );
    },
    [first.toString("base64"), second.toString("base64")],
  );
}

const cards = (page) => page.getByRole("link").and(page.locator(".commerce-card"));
const tab = (page, path) =>
  page.locator('nav.bottom-nav a[href="' + path + '"]');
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
test.describe("liquid glass when switching tabs", () => {
  test.use({ hasTouch: true, reducedMotion: "no-preference" });

  test("only the confirmed tab animates its glyph when the lens arrives", async ({
    page,
    context,
  }) => {
    await catalogFixture(context);
    await page.goto("/");
    const nav = page.locator("nav.bottom-nav.glass-glide");
    await expect(nav).toBeVisible();
    const plays = [];
    await page.exposeFunction("recordGlyph", (entry) => plays.push(entry));
    await nav.evaluate((dock) => {
      for (const link of dock.querySelectorAll("a")) {
        const glyph = link.querySelector("svg");
        const first = glyph.querySelector('[begin="indefinite"]');
        first.addEventListener("beginEvent", () => {
          const lens = dock
            .querySelector(".glass-lens")
            .getBoundingClientRect();
          const icon = glyph.getBoundingClientRect();
          const centre = icon.left + icon.width / 2;
          window.recordGlyph([
            link.pathname,
            location.pathname,
            centre >= lens.left && centre <= lens.right,
          ]);
        });
      }
    });
    await tab(page, "/profile").tap();
    const expected = [["/profile", "/profile", true]];
    await expect.poll(() => plays).toEqual(expected);
    await tab(page, "/profile").tap();
    await expect(nav.locator(".glass-lens")).not.toHaveClass(/moving/);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tab(page, "/catalog").press("Enter");
    await expect(tab(page, "/catalog")).toHaveAttribute("aria-current", "page");
    expect(plays).toEqual(expected);
  });

  test("switching sections compresses the whole dock while all four hit areas stay in place", async ({
    page,
    context,
  }) => {
    await catalogFixture(context);
    await page.goto("/");
    const nav = page.locator("nav.bottom-nav");
    await expect(nav).toHaveClass(/glass-glide/);
    const geometry = () =>
      nav.evaluate((el) =>
        [el, ...el.querySelectorAll("a")].map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
    const [rest, ...hitAreas] = await geometry();
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const tap = async (index) => {
      const a = hitAreas[index];
      await page.touchscreen.tap(a.x + a.width / 2, a.y + a.height / 2);
    };
    const waitForRoute = async (path) => {
      const link = tab(page, path);
      // Nuxt can yield to a new frame while resolving a lazy page.
      for (
        let i = 0;
        i < 100 && (await link.getAttribute("aria-current")) !== "page";
        i++
      )
        await page.clock.runFor(16);
      await expect(link).toHaveAttribute("aria-current", "page");
    };
    await tap(1);
    await waitForRoute("/catalog");
    await page.clock.runFor(96);
    const [pressed, ...during] = await geometry();
    expect(pressed.width).toBeLessThan(rest.width * 0.98);
    expect(pressed.height).toBeLessThan(rest.height * 0.98);
    expect(pressed.x + pressed.width / 2).toBeCloseTo(
      rest.x + rest.width / 2,
      0,
    );
    for (const [i, box] of during.entries()) {
      for (const field of ["x", "y", "width", "height"])
        expect(box[field]).toBeCloseTo(hitAreas[i][field], 0);
    }
    // The far edge of Profile lies outside the compressed paint but still accepts a tap.
    const last = hitAreas[3];
    await page.touchscreen.tap(
      last.x + last.width - 1,
      last.y + last.height / 2,
    );
    await waitForRoute("/profile");
    await page.clock.runFor(700);
    expect((await geometry())[0]).toEqual(rest);
    await tap(3);
    await page.clock.runFor(96);
    expect((await geometry())[0]).toEqual(rest);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tap(2);
    await waitForRoute("/chats");
    await page.clock.runFor(96);
    expect((await geometry())[0]).toEqual(rest);
  });

  test("the moving lens overhangs symmetrically by 15% in total and leaves only the active icon and label blue", async ({
    page,
    context,
  }) => {
    await catalogFixture(context);
    await page.goto("/");
    const nav = page.locator("nav.bottom-nav");
    await expect(nav).toHaveClass(/glass-glide/);
    const links = nav.locator("a");
    const chip = nav.locator(".glass-lens");
    await expect(chip).toHaveCount(1);
    await expect(chip).toBeVisible();
    await expect(links.first()).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    const bounds = await links.evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }),
    );
    const tap = async (i) => page.touchscreen.tap(bounds[i].x, bounds[i].y);
    const colors = (link) =>
      link.evaluate((el) => [
        getComputedStyle(el.querySelector("svg")).color,
        getComputedStyle(el.querySelector(".glass-ink > span")).color,
      ]);
    const blue = "rgb(146, 213, 255)";
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await tap(3);
    await page.clock.runFor(80);
    const [bar, lens] = await Promise.all([
      nav.boundingBox(),
      chip.boundingBox(),
    ]);
    expect(lens.height / bar.height).toBeCloseTo(1.15, 3);
    expect((bar.y - lens.y) / bar.height).toBeCloseTo(0.075, 3);
    await expect(nav.locator(".glass-ink")).toHaveCount(4);
    await expect(chip.locator(".glass-ink")).toHaveCount(0);
    expect(
      await nav
        .locator(".glass-links")
        .evaluate((el) => getComputedStyle(el).filter),
    ).not.toBe("none");
    await tap(0);
    await page.clock.runFor(16);
    await tap(0);
    await page.clock.runFor(800);
    await expect(links.first()).toHaveAttribute("aria-current", "page");
    await expect(chip).not.toHaveClass(/moving/);
    for (const [i, link] of (await links.all()).entries()) {
      const [icon, label] = await colors(link);
      expect(icon === blue).toBe(i === 0);
      expect(label).toBe(icon);
    }
    await page.clock.resume();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await links.nth(2).press("Enter");
    await expect(links.nth(2)).toHaveAttribute("aria-current", "page");
    await expect(chip).toBeHidden();
    await expect(links.nth(2)).toHaveCSS(
      "background-color",
      "rgba(255, 255, 255, 0.1)",
    );
    expect(await colors(links.nth(2))).toEqual([blue, blue]);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(chip).toBeVisible();
    await expect(links.nth(2)).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
  });

  test("the bevel softens a crossing grid stroke and leaves the centre sharp", async ({
    page,
    context,
  }) => {
    await catalogFixture(context);
    await page.setViewportSize({ width: 390, height: 750 });
    await page.goto("/");
    const dock = page.locator("nav.glass-glide");
    await expect(dock).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const home = await tab(page, "/").boundingBox();
    const grid = await tab(page, "/catalog").locator("svg").boundingBox();
    const start = home.x + home.width / 2;
    const centre = grid.x + grid.width / 2;
    const y = home.y + home.height / 2;
    const blur = dock.locator("feGaussianBlur");
    const opticalGrid = tab(page, "/catalog").locator("svg");

    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.mouse.move(start, y);
    await page.mouse.down();
    for (const [x, crossing] of [
      [(start + centre) / 2 + 4, true],
      [centre, false],
      [(start + centre) / 2 + 4, true],
    ]) {
      await page.mouse.move(x, y, { steps: 4 });
      await page.clock.runFor(900);
      if (!crossing) {
        expect((await opticalGrid.boundingBox()).width).toBeGreaterThan(
          grid.width * 1.15,
        );
      }
      // Compare the original strokes in the centre of both the glyph and its caption.
      const label = await tab(page, "/catalog")
        .locator(".glass-ink > span")
        .boundingBox();
      const captionCore = {
        x: label.x + label.width / 4,
        y: label.y,
        width: label.width / 2,
        height: label.height,
      };
      const caption = crossing
        ? null
        : await page.screenshot({ clip: captionCore });
      const focused = await page.screenshot({ clip: grid });
      const sigma = await blur.evaluate((el) => {
        const value = el.stdDeviationX.baseVal;
        el.setStdDeviation(0, 0);
        return value;
      });
      const sharp = await page.screenshot({ clip: grid });
      expect(sigma).toBeGreaterThan(0);
      const change = await maxChannelDifference(page, focused, sharp);
      if (crossing) expect(change).toBeGreaterThan(2);
      else expect(change).toBeLessThanOrEqual(2);
      if (!crossing) {
        // Once the bevel has passed, only the single, vector-scaled icon is visible.
        expect(
          await maxChannelDifference(
            page,
            caption,
            await page.screenshot({ clip: captionCore }),
          ),
        ).toBeLessThanOrEqual(2);
        const core = {
          x: centre - grid.width / 4,
          y: grid.y + grid.height / 4,
          width: grid.width / 2,
          height: grid.height / 2,
        };
        const bentCore = await page.screenshot({ clip: core });
        const bend = dock.locator("feDisplacementMap");
        const scale = await bend.evaluate((el) => {
          const old = el.scale.baseVal;
          el.scale.baseVal = 0;
          return old;
        });
        expect(
          await maxChannelDifference(
            page,
            bentCore,
            await page.screenshot({ clip: core }),
          ),
        ).toBeLessThanOrEqual(2);
        await bend.evaluate((el, value) => {
          el.scale.baseVal = value;
        }, scale);
      }
      await blur.evaluate(
        (el, value) => el.setStdDeviation(value, value),
        sigma,
      );
    }
    await page.mouse.up();
  });

  test("a single tap and Enter lift the lens between tabs, then it settles", async ({
    page,
    context,
  }) => {
    await catalogFixture(context);
    await page.goto("/");
    const nav = page.locator("nav.bottom-nav.glass-glide");
    await expect(nav).toBeVisible();
    const lens = nav.locator(".glass-lens");
    for (const [path, input] of [
      ["/catalog", "tap"],
      ["/profile", "keyboard"],
    ]) {
      const link = tab(page, path);
      const from = await lens.boundingBox();
      const to = await link.boundingBox();
      const start = from.x + from.width / 2;
      const end = to.x + to.width / 2;
      const inFlight = page.waitForFunction(
        ([start, end]) => {
          const lens = document.querySelector(".glass-lens.moving");
          if (!lens?.classList.contains("refracting")) return false;
          const box = lens.getBoundingClientRect();
          const center = box.x + box.width / 2;
          return center > start + 2 && center < end - 2;
        },
        [start, end],
        { timeout: 4000 },
      );
      await Promise.all([
        inFlight,
        input === "tap" ? link.tap() : link.press("Enter"),
      ]);
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(lens).not.toHaveClass(/moving/);
      await expect
        .poll(async () => {
          const box = await lens.boundingBox();
          return Math.abs(box.x + box.width / 2 - end);
        })
        .toBeLessThan(2);
    }
  });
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
  state.user = "fa000000-0000-4000-8000-000000000002";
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
