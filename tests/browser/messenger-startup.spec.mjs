import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";
const sdk = "https://telegram.org/js/telegram-web-app.js";
test("slow Telegram SDK shows the shell before choosing signed login", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  const gate = Promise.withResolvers();
  await context.route(sdk, async (r) => {
    await gate.promise;
    await r.fulfill({
      contentType: "application/javascript",
      body: "window.Telegram={WebApp:{initData:'fixture-only'}}",
    });
  });
  try {
    await page.goto("/catalog", { waitUntil: "commit" });
    await expect(page.getByText("Открываем приложение…")).toBeVisible();
    expect(api.calls).toEqual([]);
  } finally {
    gate.resolve();
  }
  await expect(
    page.getByRole("heading", { name: "Каталог", exact: true }),
  ).toBeVisible();
  expect(api.loginBodies).toEqual([{ initData: "fixture-only" }]);
  expect(
    api.calls.some(
      (c) => c.path.endsWith("/refresh") || c.path.includes("/oidc/"),
    ),
  ).toBe(false);
});
test("SDK failure can retry without starting browser login prematurely", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  let attempts = 0;
  await context.route(sdk, (r) =>
    ++attempts === 1
      ? r.abort()
      : r.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.goto("/catalog");
  await expect(page.getByRole("alert")).toContainText(
    "Не удалось загрузить мессенджер",
  );
  expect(api.calls).toEqual([]);
  await page.getByRole("button", { name: "Попробовать снова" }).click();
  await expect(
    page.getByRole("heading", { name: "Каталог", exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(2);
  expect(api.calls.some((c) => c.path.endsWith("/refresh"))).toBe(true);
});
test("public delivery form opens without requesting a messenger SDK", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  let requests = 0;
  await context.route(sdk, (r) => {
    requests++;
    return r.abort();
  });
  await page.goto("/open-order?startapp=order_fixture");
  await expect(
    page.getByRole("heading", { name: "Данные для доставки" }),
  ).toBeVisible();
  expect(requests).toBe(0);
  expect(api.calls).toEqual([]);
});

test("MAX runtime waits for its own SDK and uses the native login", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  await context.route("http://127.0.0.1:5395/catalog", async (r) => {
    const response = await r.fetch();
    const body = await response.text();
    expect(body).toContain('messenger:"telegram"');
    await r.fulfill({
      response,
      body: body.replace('messenger:"telegram"', 'messenger:"max"'),
    });
  });
  let loads = 0;
  await context.route("https://st.max.ru/js/max-web-app.js", (r) => {
    loads++;
    return r.fulfill({
      contentType: "application/javascript",
      body: "window.WebApp={initData:'max-fixture-only'}",
    });
  });
  await context.route("**/api/auth/client/max", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fallback();
    expect(r.request().postDataJSON()).toEqual({
      initData: "max-fixture-only",
    });
    return r.fulfill({
      json: {
        accessToken: "fixture-only",
        expiresAt: "2099-01-01T00:00:00Z",
        user: { id: api.user },
        audience: "client",
      },
      headers: {
        "access-control-allow-origin": "http://127.0.0.1:5395",
        "access-control-allow-credentials": "true",
      },
    });
  });
  await page.goto("/catalog");
  await expect(
    page.getByRole("heading", { name: "Каталог", exact: true }),
  ).toBeVisible();
  expect(loads).toBe(1);
  expect(api.calls.some((c) => c.path.endsWith("/refresh"))).toBe(false);
});
