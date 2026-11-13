import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {
  invitationFixture,
  visitInvitation,
} from "./invitation-delivery-fixture.mjs";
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
    page.getByRole("heading", { name: "Данные для доставки" }),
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

const saveButton = (page) =>
  page.getByRole("button", { name: "Сохранить и открыть в Telegram" });
const telegramLink = (page) =>
  page.getByRole("link", { name: "Открыть в Telegram" });
const contact = async (page) => {
  await page.getByLabel("ФИО получателя").fill("Тестовый Получатель");
  await page.getByLabel("Номер телефона").fill("+7 (900) 000-00-00");
};
const methodPicker = (page) =>
  page.getByRole("button", { name: /Способ получения/ });
const methodOption = (page, name) =>
  page.getByRole("dialog").getByRole("button", { name, exact: true });
async function chooseMethod(page, name) {
  await methodPicker(page).click();
  await methodOption(page, name).click();
  await expect(methodPicker(page)).toContainText(name);
}
const token = "order_fixture+A/B=&?#%25";
const entry = "/open-order?startapp=" + encodeURIComponent(token);
const secondId = "fa000000-0000-4000-8000-000000000002";
const fixtureOrder = (city = null) => ({
  id: api.order.id,
  city,
  delivery: null,
});

test("unconfigured delivery shows its limitation and never starts auth or Telegram", async ({
  page,
}) => {
  api.expired = true;
  await publicPage(page, entry + "&authError=cancelled");
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Сохранение данных временно недоступно",
  );
  await expect(saveButton(page)).toBeDisabled();
  await expect(telegramLink(page)).toHaveCount(0);
  expect(telegramRequests).toEqual([]);
  expect(api.calls).toEqual([]);
  expect(new URL(page.url()).searchParams.get("authError")).toBe("cancelled");
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem("majlis:oidc-redirect-pending"),
    ),
  ).toBeNull();
});

test("validates fields inline, keeps contact on method change and removes courier outside Moscow", async ({
  page,
}) => {
  const fixture = await invitationFixture(
    page,
    new Map([[token, fixtureOrder()]]),
  );
  await visitInvitation(page, entry);
  await saveButton(page).click();
  await expect(page.getByLabel("ФИО получателя")).toBeFocused();
  await expect(
    page.getByText("Укажите фамилию и имя получателя."),
  ).toBeVisible();
  await expect(page.getByText("Введите 10 цифр после +7.")).toBeVisible();
  await expect(
    page.getByText("Выберите доступный способ получения."),
  ).toBeVisible();
  await expect(page.getByLabel("Номер телефона")).toHaveAttribute(
    "type",
    "tel",
  );
  await contact(page);
  const city = page.getByLabel("Город доставки");
  await methodPicker(page).click();
  await expect(methodOption(page, "Курьером по Москве")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(methodPicker(page)).toBeFocused();
  await city.fill("Москва");
  await chooseMethod(page, "Курьером по Москве");
  await city.fill("Иваново");
  await expect(methodPicker(page)).toContainText("Выбрать способ");
  await methodPicker(page).click();
  await expect(methodOption(page, "Курьером по Москве")).toHaveCount(0);
  await expect(methodOption(page, "СДЭК")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toContainText(
    "Иваново, ул. Зверева, д. 8",
  );
  await methodOption(page, "Самовывоз").click();
  await expect(page.getByLabel("ФИО получателя")).toHaveValue(
    "Тестовый Получатель",
  );
  await expect(page.getByLabel("Номер телефона")).toHaveValue("9000000000");
  expect(fixture.saves).toHaveLength(0);
  expect(telegramRequests).toEqual([]);
});

test("public phone accepts digits only, normalizes a pasted number and preserves the caret", async ({
  page,
}) => {
  await publicPage(page);
  const phone = page.getByLabel("Номер телефона");
  await expect(phone).toHaveAttribute("inputmode", "numeric");
  await phone.pressSequentially("12ab34");
  await phone.press("ArrowLeft");
  await page.keyboard.insertText("я");
  await phone.pressSequentially("5");
  await expect(phone).toHaveValue("12354");
  await phone.selectText();
  await phone.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "8 (900) 000-00-00");
    input.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(phone).toHaveValue("9000000000");
  expect(api.calls).toEqual([]);
});

for (const [label, method, city] of [
  ["СДЭК", "cdek", "Казань"],
  ["Самовывоз", "pickup", "Иваново"],
  ["Курьером по Москве", "moscowCourier", "Москва"],
]) {
  test(`saves ${label} to the verified order before handoff, retry link only navigates`, async ({
    page,
  }) => {
    const order = fixtureOrder(city),
      other = { id: secondId, city: "Тула", delivery: null };
    const fixture = await invitationFixture(
      page,
      new Map([
        [token, order],
        ["order_other", other],
      ]),
    );
    await visitInvitation(page, entry + "&city=Москва&orderId=" + secondId);
    await expect(page.getByLabel("Город доставки")).toHaveValue(city);
    await expect(page.getByLabel("Город доставки")).not.toBeEditable();
    await contact(page);
    await chooseMethod(page, label);
    let finish;
    fixture.waitForSave = new Promise((resolve) => (finish = resolve));
    try {
      const button = saveButton(page);
      await button.evaluate((el) => {
        el.click();
        el.click();
      });
      await expect.poll(() => fixture.saves.length).toBe(1);
      await expect(
        page.getByRole("button", { name: "Сохраняем…" }),
      ).toBeDisabled();
      await expect(telegramLink(page)).toHaveCount(0);
      expect(telegramRequests).toEqual([]);
    } finally {
      finish();
    }
    await expect(telegramLink(page)).toBeVisible();
    await expect.poll(() => telegramRequests.length).toBe(1);
    const req = telegramRequests[0];
    const url = new URL(req.url());
    expect(url.origin + url.pathname).toBe("https://t.me/majlis_test_bot");
    expect([...url.searchParams]).toEqual([
      ["startapp", token],
      ["mode", "fullscreen"],
    ]);
    expect(req.headers().referer).toBeUndefined();
    expect(order.delivery).toEqual({
      method,
      city,
      recipientName: "Тестовый Получатель",
      phone: "+79000000000",
    });
    expect(other.delivery).toBeNull();
    await telegramLink(page).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => telegramRequests.length).toBe(2);
    expect(telegramRequests[1].url()).toBe(req.url());
    expect(fixture.saves).toHaveLength(1);
    expect(api.calls).toEqual([]);
    // Reopening an already saved invitation offers a manual link only.
    await visitInvitation(page, "/open-order");
    await visitInvitation(page, entry);
    await expect(telegramLink(page)).toBeVisible();
    expect(telegramRequests).toHaveLength(2);
  });
}

test("an unverifiable link, failed read, wrong receipt and lost response never start a handoff", async ({
  page,
}) => {
  const order = fixtureOrder("Иваново");
  const fixture = await invitationFixture(page, new Map([[token, order]]));
  await visitInvitation(page, "/open-order?startapp=order_revoked");
  await expect(
    page.getByText("Некорректная ссылка", { exact: true }),
  ).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
  fixture.failRead = true;
  await visitInvitation(page, entry);
  await expect(
    page.getByText("Не удалось проверить ссылку на заказ."),
  ).toBeVisible();
  fixture.failRead = false;
  await page.getByRole("button", { name: "Повторить" }).click();
  await contact(page);
  await chooseMethod(page, "Самовывоз");
  fixture.failSave = true;
  await saveButton(page).click();
  await expect(page.getByRole("alert")).toContainText(
    "Не удалось подтвердить сохранение",
  );
  await expect(page.getByLabel("Номер телефона")).toHaveValue("9000000000");
  await expect(methodPicker(page)).toContainText("Самовывоз");
  fixture.failSave = false;
  fixture.wrongReceipt = true;
  await saveButton(page).click();
  await expect.poll(() => fixture.saves.length).toBe(2);
  await expect(page.getByRole("alert")).toContainText(
    "Не удалось подтвердить сохранение",
  );
  expect(telegramRequests).toHaveLength(0);
  fixture.wrongReceipt = false;
  await saveButton(page).click();
  await expect(telegramLink(page)).toBeVisible();
  expect(
    new Set(fixture.saves.map((request) => request.operationId)).size,
  ).toBe(1);
});

test("changing invitation discards contact and ignores the previous save response", async ({
  page,
}) => {
  const fixture = await invitationFixture(
    page,
    new Map([
      [token, fixtureOrder("Казань")],
      ["order_other", { id: secondId, city: "Иваново", delivery: null }],
    ]),
  );
  await visitInvitation(page, entry);
  await contact(page);
  await chooseMethod(page, "СДЭК");
  let finish;
  fixture.waitForSave = new Promise((resolve) => (finish = resolve));
  try {
    await saveButton(page).click();
    await expect.poll(() => fixture.saves.length).toBe(1);
    await visitInvitation(page, "/open-order?startapp=order_other");
    await expect(page.getByLabel("Город доставки")).toHaveValue("Иваново");
  } finally {
    finish();
  }
  await expect(page.getByLabel("ФИО получателя")).toHaveValue("");
  await expect(telegramLink(page)).toHaveCount(0);
  expect(telegramRequests).toEqual([]);
});

test("a changed server city rejects the stale courier choice and preserves contact for retry", async ({
  page,
}) => {
  const order = fixtureOrder("Москва");
  await invitationFixture(page, new Map([[token, order]]));
  await visitInvitation(page, entry);
  await contact(page);
  await chooseMethod(page, "Курьером по Москве");
  // Simulate a manager changing the real order between resolve and save.
  order.city = "Иваново";
  await saveButton(page).click();
  await expect(page.getByLabel("Город доставки")).toHaveValue("Иваново");
  await expect(methodPicker(page)).toContainText("Выбрать способ");
  await methodPicker(page).click();
  await expect(methodOption(page, "Курьером по Москве")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("ФИО получателя")).toHaveValue(
    "Тестовый Получатель",
  );
  expect(order.delivery).toBeNull();
  expect(telegramRequests).toHaveLength(0);
  await chooseMethod(page, "Самовывоз");
  await saveButton(page).click();
  await expect(telegramLink(page)).toBeVisible();
  expect(order.delivery.city).toBe("Иваново");
});

test("the fixture invitation saved in the browser opens the matching order through the existing Mini App login", async ({
  page,
  context,
}) => {
  const order = fixtureOrder(null);
  const invites = new Map([[token, order]]);
  const seenUrls = [];
  page.on("request", (request) => seenUrls.push(request.url()));
  await invitationFixture(page, invites);
  await visitInvitation(page, entry);
  await contact(page);
  await page.getByLabel("Город доставки").fill("Москва");
  await chooseMethod(page, "Курьером по Москве");
  await saveButton(page).click();
  await expect.poll(() => telegramRequests.length).toBe(1);
  const forwarded = new URL(telegramRequests[0].url()).searchParams.get(
    "startapp",
  );
  expect(forwarded).toBe(token);
  const browserState = await page.evaluate(() =>
    JSON.stringify([
      location.href,
      history.state,
      { ...localStorage },
      { ...sessionStorage },
    ]),
  );
  for (const value of [...seenUrls, browserState]) {
    expect(value).not.toContain("Тестовый Получатель");
    expect(value).not.toContain(encodeURIComponent("Тестовый Получатель"));
    expect(value).not.toContain("79000000000");
  }
  // The isolated login double looks up the same persisted invitation as the form.
  // Telegram signing/validation and launching a native client are outside this test.
  await context.route("**/api/auth/client/telegram", async (route) => {
    const body = route.request().postDataJSON();
    expect(Object.keys(body)).toEqual(["initData"]);
    const key = new URLSearchParams(body.initData).get("start_param");
    const saved = invites.get(key);
    if (!saved?.delivery) return route.fulfill({ status: 404, json: {} });
    api.loginOrderId = saved.id;
    api.order.source = "avito";
    api.order.delivery = {
      ...api.order.delivery,
      city: saved.delivery.city,
      recipientName: saved.delivery.recipientName,
      phone: saved.delivery.phone,
    };
    return route.fallback();
  });
  const raw = new URLSearchParams({
    start_param: forwarded,
    hash: "fixture-signature",
  }).toString();
  await context.addInitScript((initData) => {
    window.Telegram = { WebApp: { initData, isVersionAtLeast: () => false } };
  }, raw);
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp("/orders/" + order.id + "$"));
  await expect(page.locator(".avito")).toBeVisible();
  await expect(
    page.getByText("Тестовый Получатель", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("+79000000000", { exact: true })).toBeVisible();
  expect(api.loginBodies).toEqual([{ initData: raw }]);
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
    expect(telegramRequests).toHaveLength(0);
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(page.locator(".order-entry")).toHaveCSS(
      "background-color",
      "rgb(3, 6, 22)",
    );
    await expect(saveButton(page)).toBeVisible();
    await expect(page.getByLabel("ФИО получателя")).toBeInViewport();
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
        isVersionAtLeast: (version) => version === "6.9",
        requestWriteAccess: (callback) => {
          window.widgetPromptCount = (window.widgetPromptCount || 0) + 1;
          callback(false);
        },
      },
    };
  }, initData);
  api.loginOrderId = api.order.id;
  api.order.source = "avito";
  await page.goto("/?startapp=order_untrusted_url");
  await expect(page).toHaveURL(new RegExp(`/orders/${api.order.id}`));
  await expect(page.locator(".avito")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.widgetPromptCount))
    .toBe(1);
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
  expect(telegramRequests).toHaveLength(0);
  await expect(saveButton(page)).toBeDisabled();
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
  expect(telegramRequests).toHaveLength(0);
  expect(api.calls).toEqual([]);
  expect(api.loginBodies).toEqual([]);
  await expect(page.locator(".splash-overlay")).toHaveCount(0);
});

test("public form respects reduced motion and permits keyboard focus", async ({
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
  const field = page.getByLabel("ФИО получателя");
  await field.focus();
  await expect(field).toBeFocused();
  expect(api.calls).toEqual([]);
});

test("region invitation asks for address confirmation before offering CDEK", async ({
  page,
}) => {
  const order = fixtureOrder("Московская область, г. Химки");
  const fixture = await invitationFixture(page, new Map([[token, order]]));
  await visitInvitation(page, entry);
  await contact(page);
  await expect(page.getByText(/до 30 км от МКАД/)).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
  await expect(methodPicker(page)).toHaveCount(0);
  expect(fixture.saves).toEqual([]);
  await page.getByLabel("Менеджер предложил доставку СДЭК").check();
  await chooseMethod(page, "СДЭК");
  await saveButton(page).click();
  await expect(telegramLink(page)).toBeVisible();
  expect(order.delivery.method).toBe("cdek");
});

test("browser draft validates, survives reload, stays scoped to the link and can be removed", async ({
  page,
}) => {
  const demo = "/open-order?draft=1";
  const save = page.getByRole("button", { name: "Сохранить черновик" });
  await publicPage(page, demo);
  await expect(page.getByText(/только в этой вкладке/)).toBeVisible();
  await save.click();
  await expect(page.getByLabel("ФИО получателя")).toBeFocused();
  await contact(page);
  await page.getByLabel("Город доставки").fill("Иваново");
  await chooseMethod(page, "Самовывоз");
  await save.click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Черновик сохранён в этой вкладке.",
  );
  await publicPage(page, entry + "&draft=1");
  await expect(page.getByLabel("ФИО получателя")).toBeEmpty();
  await publicPage(page, demo);
  await expect(page.getByLabel("ФИО получателя")).toHaveValue(
    "Тестовый Получатель",
  );
  await expect(page.getByLabel("Номер телефона")).toHaveValue("9000000000");
  await expect(page.getByLabel("Город доставки")).toHaveValue("Иваново");
  await expect(methodPicker(page)).toContainText("Самовывоз");
  await page.getByLabel("ФИО получателя").fill("Изменённый Получатель");
  await save.click();
  await page.reload();
  await expect(page.getByLabel("ФИО получателя")).toHaveValue(
    "Изменённый Получатель",
  );
  await page.getByRole("button", { name: "Удалить черновик" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Черновик удалён.",
  );
  await page.reload();
  await expect(page.getByLabel("ФИО получателя")).toBeEmpty();
  expect(telegramRequests).toEqual([]);
  expect(api.calls).toEqual([]);
});

test("a failed local draft save preserves the form and supports retry without a backend", async ({
  page,
}) => {
  await publicPage(page, entry + "&draft=1");
  await contact(page);
  await page.getByLabel("Город доставки").fill("Химки");
  await page.getByLabel("Мой адрес в Московской области").check();
  await page.getByLabel("Менеджер предложил доставку СДЭК").check();
  await chooseMethod(page, "СДЭК");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("majlis:delivery-draft:")) {
        Storage.prototype.setItem = set;
        throw new DOMException("Test quota", "QuotaExceededError");
      }
      return set.call(this, key, value);
    };
  });
  const save = page.getByRole("button", { name: "Сохранить черновик" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText(
    "Браузер не сохранил черновик",
  );
  await expect(page.getByLabel("ФИО получателя")).toHaveValue(
    "Тестовый Получатель",
  );
  await save.click();
  await page.reload();
  await expect(page.getByLabel("Мой адрес в Московской области")).toBeChecked();
  await expect(
    page.getByLabel("Менеджер предложил доставку СДЭК"),
  ).toBeChecked();
  await expect(methodPicker(page)).toContainText("СДЭК");
  await publicPage(page, entry);
  await expect(saveButton(page)).toBeDisabled();
  await expect(page.getByLabel("ФИО получателя")).toBeEmpty();
  expect(api.calls).toEqual([]);
  expect(telegramRequests).toEqual([]);
});

test("manager invitation on staging saves locally and hands the unchanged invitation to the matching Mini App order", async ({
  page,
  context,
}) => {
  await context.route("http://127.0.0.1:5395/open-order**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    expect(body).toContain("orderDraftHandoff:false");
    await route.fulfill({
      response,
      body: body.replace("orderDraftHandoff:false", "orderDraftHandoff:true"),
    });
  });
  await publicPage(page, "/open-order?from=manager");
  const managerLink = new URL("https://t.me/majlis_test_bot");
  managerLink.searchParams.set("startapp", token);
  await page.getByLabel("Ссылка от менеджера").fill(managerLink.href);
  await page.getByRole("button", { name: "Перейти к форме" }).click();
  await expect(saveButton(page)).toBeVisible();
  await saveButton(page).click();
  await expect(page.getByLabel("ФИО получателя")).toBeFocused();
  expect(telegramRequests).toHaveLength(0);
  await contact(page);
  await page.getByLabel("Город доставки").fill("Иваново");
  await chooseMethod(page, "Самовывоз");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("majlis:delivery-draft:")) {
        Storage.prototype.setItem = set;
        throw new DOMException("Test quota", "QuotaExceededError");
      }
      return set.call(this, key, value);
    };
  });
  await saveButton(page).click();
  await expect(page.getByRole("alert")).toContainText("Браузер не сохранил");
  expect(telegramRequests).toHaveLength(0);
  await saveButton(page).click();
  await expect.poll(() => telegramRequests.length).toBe(1);
  const sent = new URL(telegramRequests[0].url());
  expect(sent.origin + sent.pathname).toBe("https://t.me/majlis_test_bot");
  expect([...sent.searchParams]).toEqual([
    ["startapp", token],
    ["mode", "fullscreen"],
  ]);
  await expect(telegramLink(page)).toHaveAttribute("href", sent.href);
  expect(telegramRequests[0].headers().referer).toBeUndefined();
  await page.reload();
  await expect(page.getByLabel("Номер телефона")).toHaveValue("9000000000");
  await expect(methodPicker(page)).toContainText("Самовывоз");
  expect(telegramRequests).toHaveLength(1);
  expect(api.calls).toEqual([]);
  const raw = new URLSearchParams({
    start_param: sent.searchParams.get("startapp"),
    hash: "fixture-signature",
  }).toString();
  api.loginOrderId = api.order.id;
  await context.addInitScript((initData) => {
    window.Telegram = { WebApp: { initData, isVersionAtLeast: () => false } };
  }, raw);
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp("/orders/" + api.order.id + "$"));
  expect(api.loginBodies).toEqual([{ initData: raw }]);
});
