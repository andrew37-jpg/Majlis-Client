import { test, expect } from "@playwright/test";
import { catalogFixture } from "./catalog-fixture.mjs";
const id = (i) => "cb000000-0000-4000-8000-" + String(i).padStart(12, "0");
const tab = (page, path) =>
  page.locator('nav.bottom-nav a[href="' + path + '"]');
const headers = {
  "access-control-allow-origin": "http://127.0.0.1:5395",
  "access-control-allow-credentials": "true",
  "access-control-expose-headers": "X-Total-Count,X-Has-More",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitDOM(page, selector, n) {
  await page.waitForFunction(
    ([s, n]) => document.querySelectorAll(s).length === n,
    [selector, n],
  );
}
test.use({ viewport: { width: 375, height: 812 } });

test("profile reuses pages and refreshes the identity shared with home", async ({
  page,
  context,
}) => {
  const { state } = await catalogFixture(context);
  let name = "Исходное имя",
    profileReads = 0;
  await context.route("**/api/client/profile", (r) => {
    profileReads++;
    return r.fulfill({
      headers,
      json: {
        user: {
          id: state.user,
          displayName: name,
          provider: "telegram",
          providerUserId: 123,
        },
        accounts: [],
      },
    });
  });
  const rows = Array.from({ length: 21 }, (_, j) => ({
    ...state.order,
    id: id(j + 1),
    number: "TEST-" + j,
    isCompleted: true,
    delivery: { deliveredAt: "2026-10-01T10:00:00Z" },
  }));
  const calls = [];
  await context.route("**/api/client/orders**", async (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get("scope") === "completed") {
      const off = Number(u.searchParams.get("offset") || 0);
      calls.push("list:" + off);
      return r.fulfill({
        headers: {
          ...headers,
          "X-Total-Count": "21",
          "X-Has-More": String(off === 0),
        },
        json: rows
          .slice(off, off + 20)
          .map(({ id, number, isCompleted }) => ({ id, number, isCompleted })),
      });
    }
    const row = rows.find((x) => u.pathname.endsWith("/" + x.id));
    if (!row) return r.fallback();
    calls.push("detail");
    await sleep(40);
    return r.fulfill({ headers, json: row });
  });
  await page.goto("/profile");
  await waitDOM(page, ".profile-received", 20);
  const cold = calls.splice(0);
  const initialProfile = profileReads;
  await page.getByRole("button", { name: "Показать ещё" }).click();
  await waitDOM(page, ".profile-received", 21);
  const append = calls.splice(0);
  await tab(page, "/catalog").click();
  await waitDOM(page, ".commerce-card", 20);
  name = "Обновлённое имя";
  await tab(page, "/profile").click();
  await expect(page.locator(".profile-identity")).toContainText(name);
  await expect(page.locator(".profile-received")).toHaveCount(21);
  const back = calls.splice(0);
  await tab(page, "/").click();
  await expect(page.locator(".user-header .identity")).toContainText(name);
  expect(initialProfile).toBe(1);
  expect(profileReads).toBe(2);
  expect(cold.length).toBe(21);
  expect(append).toEqual(["list:20", "detail"]);
  expect(back).toEqual([]);
});
test("catalog preserves editorial order without downloading the full catalog", async ({
  page,
  context,
}) => {
  const { products, categories, control } = await catalogFixture(context, 40);
  categories[2].name = "Новинки";
  const first = structuredClone(products[0]);
  products.length = 0;
  for (let j = 0; j < 301; j++)
    products.push({
      ...first,
      id: id(j + 1),
      name: j === 300 ? "iPhone 18" : "Товар " + j,
      categoryId: categories[j === 299 ? 2 : 0].id,
    });

  await page.goto("/catalog");
  await waitDOM(page, ".commerce-card", 20);
  control.requests.length = 0;
  await tab(page, "/profile").click();
  await expect(page.locator(".profile-about")).toBeVisible();
  control.requests.length = 0;
  await tab(page, "/catalog").click();
  await waitDOM(page, ".commerce-card", 20);
  expect(control.requests.splice(0)).toEqual([]);
  const btn = page.getByRole("button", { name: "Новинки", exact: true });
  await btn.click();
  await waitDOM(page, ".commerce-card", 2);
  const news = control.requests.splice(0);
  await page.locator(".commerce-card").first().click();
  await expect(page.locator(".product-heading")).toHaveText("Товар 299");
  await page.locator(".commerce-back").first().click();
  await waitDOM(page, ".commerce-card", 2);
  expect(news).toHaveLength(3);
  expect(news.some((p) => p.includes("q=iPhone"))).toBe(true);
  expect(news.some((p) => p.includes("categoryId="))).toBe(true);
  expect(news.some((p) => p.includes("offset=281"))).toBe(true);
});
for (const delivered of [false, true])
  test(
    "empty state waits for the last page: " + delivered,
    async ({ page, context }) => {
      const { state } = await catalogFixture(context);
      const rows = Array.from({ length: 21 }, (_, i) => ({
        ...state.order,
        id: id(i + 1),
        isCompleted: true,
        delivery: {
          deliveredAt: delivered && i === 20 ? "2026-10-01T10:00:00Z" : null,
        },
      }));
      await context.route("**/api/client/orders**", (r) => {
        const u = new URL(r.request().url());
        if (u.searchParams.get("scope") === "completed") {
          const off = Number(u.searchParams.get("offset") || 0);
          return r.fulfill({
            headers: { ...headers, "X-Has-More": String(off === 0) },
            json: rows
              .slice(off, off + 20)
              .map(({ id, isCompleted }) => ({ id, isCompleted })),
          });
        }
        const row = rows.find((o) => u.pathname.endsWith("/" + o.id));
        return row ? r.fulfill({ headers, json: row }) : r.fallback();
      });
      await page.goto("/profile");
      const empty = page.getByText("Пока нет полученных заказов");
      const more = page.getByRole("button", { name: "Показать ещё" });
      await expect(more).toBeVisible();
      await expect(empty).toHaveCount(0);
      await more.click();
      await expect(more).toHaveCount(0);
      await expect(page.locator(".profile-received")).toHaveCount(
        delivered ? 1 : 0,
      );
      await expect(empty).toHaveCount(delivered ? 0 : 1);
    },
  );
const h = {
  "access-control-allow-origin": "http://127.0.0.1:5395",
  "access-control-allow-credentials": "true",
};
test("recipient correction opens for the current order", async ({
  page,
  context,
}) => {
  const { state } = await catalogFixture(context);
  Object.assign(state.order, {
    source: "direct",
    statusCode: "awaiting_confirmation",
    payment: null,
    paymentStatus: "unpaid",
    clientConfirmedAt: null,
    delivery: {
      recipientName: "Тест-аудит",
      city: "Иваново",
      carrier: "office",
    },
  });
  await page.goto("/orders/" + state.order.id + "?checkout=1");
  const after = page.getByRole("button", { name: /Что будет после оплаты/ });
  await after.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog")).toContainText(
    "После подтверждения оплаты",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Тест-аудит/ })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Передать исправления менеджеру" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Ошибка в данных");
  await expect(page.getByRole("dialog")).toContainText(state.order.number);
  expect(state.records.size).toBe(0);
});
test("profile uses the second-item photo and returns to the same order", async ({
  page,
  context,
}) => {
  const { state } = await catalogFixture(context);
  const item = state.order.items[0];
  state.order.items = [
    { ...item, id: "first", imageUrl: null },
    {
      ...item,
      id: "second",
      imageUrl: "http://127.0.0.1:5395/media/fixture.svg",
    },
  ];
  state.order.delivery = { deliveredAt: "2026-10-01T10:00:00Z" };
  state.order.isCompleted = true;
  await context.route("**/api/client/orders?**", (r) =>
    new URL(r.request().url()).searchParams.get("scope") === "completed"
      ? r.fulfill({
          headers: h,
          json: [{ id: state.order.id, isCompleted: true }],
        })
      : r.fallback(),
  );
  await page.goto("/profile");
  const row = page.locator(".profile-received").first();
  await expect(row).toBeVisible();
  await expect(row.locator('img[src$="/media/fixture.svg"]')).toBeVisible();
  await row.click();
  await expect(page.locator(".detail-number")).toContainText(
    state.order.number,
  );
  await page.locator(".detail-back").click();
  await expect(page.locator(".profile-received").first()).toBeVisible();
});

test("home status card has an accessible name and opens the order with Enter", async ({
  page,
  context,
}) => {
  const { state } = await catalogFixture(context);
  Object.assign(state.order, {
    statusCode: "received_moscow",
    paymentStatus: "paid",
    statusHistory: [
      { statusCode: "purchased_us", changedAt: "2026-11-01T10:00:00Z" },
    ],
  });
  state.order.payment.status = "succeeded";
  await page.goto("/");
  const event = page.getByRole("button", { name: /Текущий статус.*В Москве/ });
  await event.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".detail-number")).toContainText(
    state.order.number,
  );
});

test("a late profile refresh cannot rename a different signed-in customer", async ({
  page,
  context,
}) => {
  const { state } = await catalogFixture(context);
  await context.addInitScript(() => {
    window.Telegram = {
      WebApp: { initData: "fixture-only", isVersionAtLeast: () => false },
    };
  });
  const firstId = state.user,
    started = Promise.withResolvers(),
    release = Promise.withResolvers(),
    finished = Promise.withResolvers();
  let reads = 0;
  await context.route("**/api/client/profile", async (route) => {
    const user = state.user,
      late = ++reads === 2;
    try {
      if (late) {
        started.resolve();
        await release.promise;
      }
      await route.fulfill({
        headers,
        json: {
          user: {
            id: user,
            displayName:
              user === firstId
                ? late
                  ? "Запоздавшее имя"
                  : "Первый клиент"
                : "Второй клиент",
            provider: "telegram",
            providerUserId: 123,
          },
          accounts: [],
        },
      });
    } finally {
      if (late) finished.resolve();
    }
  });
  try {
    await page.goto("/");
    await expect(page.locator(".user-header .identity")).toContainText(
      "Первый клиент",
    );
    await tab(page, "/profile").click();
    await started.promise;
    await page.getByRole("button", { name: "Выйти из аккаунта" }).click();
    await expect(page.getByText(/Вы вышли из аккаунта/)).toBeVisible();
    state.user = id(100);
    await page.getByRole("button", { name: /Попробовать снова/ }).click();
    await expect(page.locator(".profile-identity")).toContainText(
      "Второй клиент",
    );
  } finally {
    release.resolve();
  }
  await finished.promise;
  await tab(page, "/").click();
  await expect(page.locator(".user-header .identity")).toContainText(
    "Второй клиент",
  );
});
