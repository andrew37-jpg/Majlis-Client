import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";
import { orderWidgetMessage } from "../../integrations/telegram-widget/order-card.ts";

for (const path of ["/result/saved", "/unknown-refactor-url"])
  test("protected fallback " + path, async ({ page, context }) => {
    const api = await mockApi(context);
    await page.goto(path);
    await expect(page.locator(".order-outcome")).toBeVisible();
    api.expired = true;
    await context.addInitScript(() =>
      sessionStorage.setItem("majlis:oidc-redirect-pending", "1"),
    );
    await page.reload();
    await expect(page.locator(".auth-screen")).toBeVisible();
    await expect(page.locator(".order-outcome")).toHaveCount(0);
  });

test("Telegram widget URL opens the server order selected by id", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  api.order.paymentStatus = "paid";
  api.order.payment.status = "succeeded";
  const { url } = orderWidgetMessage(
    12,
    "https://example.test",
    api.order.id,
    "html",
    "{}",
  ).reply_markup.inline_keyboard[0][0].web_app;
  // Only the entry read succeeds. A later 503 must leave the order on screen.
  let reads = 0;
  await context.route("**/api/client/orders/" + api.order.id, (route) => {
    reads++;
    return reads === 1 ? route.fallback() : route.fulfill({ status: 503, headers, json: {} });
  });
  await page.clock.install();
  await page.goto(new URL(url).pathname);
  const number = page.locator(".detail-number");
  await expect(number).toContainText(api.order.number);
  expect(reads).toBe(1);

  await page.clock.fastForward(31_000);
  await expect(page.getByText("Не удалось обновить заказ.", { exact: false })).toBeVisible();
  expect(reads).toBe(2);
  await expect(number).toContainText(api.order.number);
});

const headers = {
  "access-control-allow-origin": "http://127.0.0.1:5395",
  "access-control-allow-credentials": "true",
};
for (const source of ["direct", "avito"])
  for (const outcome of [
    "saved",
    "conflict",
    "savedWithoutRefresh",
    "closed",
  ]) {
    test(source + " checkout " + outcome, async ({ page, context }) => {
      const api = await mockApi(context);
      Object.assign(api.order, {
        source,
        statusCode: "awaiting_confirmation",
        payment: null,
        paymentStatus: "unpaid",
        clientConfirmedAt: null,
        delivery: { city: "Иваново" },
        requiresDeliverySelection: true,
      });
      let puts = 0;
      const gate = Promise.withResolvers();
      await context.route("**/orders/*/delivery", async (r) => {
        if (r.request().method() !== "PUT") return r.fallback();
        puts++;
        if (outcome === "closed") await gate.promise;
        expect(r.request().postDataJSON()).toEqual({
          revision: 1,
          method: "ivanovo_office",
        });
        if (outcome === "conflict")
          return r.fulfill({ status: 409, headers, json: {} });
        Object.assign(api.order, {
          revision: 2,
          requiresDeliverySelection: false,
          delivery: { city: "Иваново", deliveryType: "ivanovo_office" },
        });
        if (outcome === "savedWithoutRefresh") api.orderError = 503;
        return r.fulfill({ headers, json: api.order });
      });
      await page.goto("/orders/" + api.order.id + "?checkout=1");
      await page
        .getByRole("button", { name: /Способ получения не указан/ })
        .first()
        .click();
      await expect(page.getByText(/Самовывоз из офиса MAJLIS/)).toContainText("Зверева, д. 8");
      const reads = api.reads;
      const save = page.getByRole("button", {
        name: "Получить в офисе Иваново",
      });
      if (outcome === "closed") {
        await save.evaluate((el) => {
          el.click();
          el.click();
        });
        await expect.poll(() => puts).toBe(1);
        await page.evaluate(() =>
          document
            .querySelector("#__nuxt")
            .__vue_app__.config.globalProperties.$router.push("/profile"),
        );
        await expect(page.locator(".profile-about")).toBeVisible();
        gate.resolve();
        await expect(page.locator(".toast")).toHaveCount(0);
        expect(puts).toBe(1);
        return;
      }
      await save.click();
      if (outcome === "conflict")
        await expect(page.getByRole("alert").first()).toBeVisible();
      else {
        await expect(
          page.getByRole("button", { name: /Самовывоз/ }).first(),
        ).toBeVisible();
        if (outcome === "savedWithoutRefresh")
          await expect(
            page.getByRole("status").filter({ hasText: "Не удалось обновить" }),
          ).toBeVisible();
      }
      expect(puts).toBe(1);
      expect(api.reads).toBeGreaterThan(reads);
    });
  }

test("account sheet owns requests, blocks Back while busy and isolates late replies", async ({
  context,
  page,
}) => {
  await mockApi(context);
  const view = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    source: {},
    candidate: null,
    status: "pending",
    expiresAt: "2099-12-01T00:00:00Z",
  };
  let release,
    delayed = false;
  await context.route("**/api/client/account-links**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fallback();
    if (delayed)
      await new Promise((resolve) => {
        release = resolve;
      });
    const create = r.request().url().endsWith("account-links");
    return r.fulfill({
      headers,
      json: create ? { request: view, linkToken: "test-code" } : view,
    });
  });
  await page.goto("/profile");
  await expect(page.locator(".profile-about")).toBeVisible();
  // The production app has no public trigger for accounts yet. Open the real sheet via its store.
  async function open(type) {
    await page.evaluate(
      (type) =>
        document
          .querySelector("#__nuxt")
          .__vue_app__.config.globalProperties.$pinia._s.get("app")
          .open(type),
      type,
    );
  }
  await open("accounts");
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: "Создать код" }).click();
  await expect(dlg).toContainText("test-code");
  await dlg.getByRole("button", { name: "Отменить заявку" }).click();
  await expect(dlg).toContainText("Заявка отменена");
  await dlg.getByRole("textbox").fill("fixture");
  await dlg.getByRole("button", { name: "Принять код" }).click();
  await expect(dlg).toContainText("Код принят сервером");
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await open("accounts");
  await dlg.getByRole("textbox").fill("draft");
  await page.keyboard.press("Escape");
  await expect(
    dlg.getByRole("button", { name: "Продолжить заполнение" }),
  ).toBeFocused();
  await dlg.getByRole("button", { name: "Продолжить заполнение" }).click();
  await expect(dlg.getByRole("textbox")).toHaveValue("draft");
  delayed = true;
  await dlg.getByRole("button", { name: "Создать код" }).click();
  await expect.poll(() => !!release).toBe(true);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("majlis:close-sheet")),
  );
  await expect(
    dlg.getByRole("button", { name: "Закрыть", exact: true }),
  ).toBeDisabled();
  await open("about");
  const reply = page.waitForResponse((r) => r.url().endsWith("account-links"));
  release();
  await reply;
  await expect(dlg).toContainText("Как мы работаем");
  await expect(dlg).not.toContainText("test-code");
});

for (const late of ["success", "forbidden"])
  test(
    "sheet result survives old order GET " + late,
    async ({ page, context }) => {
      const api = await mockApi(context);
      Object.assign(api.order, {
        payment: null,
        clientConfirmedAt: null,
        statusCode: "awaiting_confirmation",
        requiresDeliverySelection: true,
        revision: 1,
        delivery: { city: "Иваново" },
      });
      const path = "/orders/" + api.order.id;
      let started = false;
      const { promise, resolve } = Promise.withResolvers();
      await page.clock.install();
      await page.goto(path + "?details=1");
      const trigger = page
        .locator(".detail-row")
        .filter({ hasText: "Доставка" });
      await expect(trigger).toBeVisible();
      await context.route("**/api/client" + path, async (r) => {
        if (r.request().method() !== "GET") return r.fallback();
        started = true;
        await promise;
        return r
          .fulfill({
            headers,
            status: late === "success" ? 200 : 403,
            json: api.order,
          })
          .catch(() => {});
      });
      await page.clock.fastForward(31000);
      await expect.poll(() => started).toBe(true);
      await context.route("**/api/client" + path + "/delivery", (r) => {
        if (r.request().method() !== "PUT") return r.fallback();
        return r.fulfill({
          headers,
          json: {
            ...api.order,
            revision: 2,
            delivery: { city: "Иваново", deliveryType: "ivanovo_office" },
          },
        });
      });
      await trigger.click();
      const dlg = page.getByRole("dialog");
      await expect(dlg.getByText(/Самовывоз из офиса MAJLIS/)).toBeVisible();
      await dlg
        .getByRole("button", { name: "Получить в офисе Иваново" })
        .click();
      await expect(page.locator(".toast")).toHaveText(
        "Место получения сохранено",
      );
      resolve();
      await expect(dlg).toContainText("Самовывоз");
      await expect(trigger).toContainText("Иваново");
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    },
  );

for (const [delivery, label, checkoutLabel] of [
  [{ carrier: "office", city: "Иваново" }, "Самовывоз", "Самовывоз · Иваново"],
  [{ carrier: "office", city: "Москва" }, "Самовывоз", "Самовывоз · Москва"],
  [
    { city: "Москва", deliveryType: "cdek_pickup", pickupCode: "FIXTURE" },
    "Пункт выдачи СДЭК",
    "Пункт выдачи СДЭК",
  ],
  [{ city: "Москва" }, "Получение", "Способ получения не указан"],
  [{ city: "Другой город" }, "Получение", "Способ получения не указан"],
  [
    { city: "Москва", carrier: "office", method: "cdek_pickup" },
    "Способ уточняется",
    "Способ уточняется",
  ],
])
  test(
    "delivery presentation on home, detail sheet and checkout " +
      JSON.stringify(delivery),
    async ({ page, context }) => {
      const api = await mockApi(context);
      Object.assign(api.order, {
        statusCode: "awaiting_confirmation",
        paymentStatus: "unpaid",
        payment: null,
        clientConfirmedAt: null,
        delivery,
      });
      await page.goto("/");
      await expect(
        page.locator(".home-order-rows .order-row-destination").first(),
      ).toContainText(label === "Получение" ? (delivery.city === "Москва" ? "курьером по Москве" : "доставка СДЭК") : label);
      await page.goto("/orders/" + api.order.id + "?details=1");
      await page.locator(".detail-row").filter({ hasText: "Доставка" }).click();
      await expect(
        page
          .getByRole("dialog")
          .locator(".row")
          .filter({ has: page.getByText("Способ", { exact: true }) }),
      ).toContainText(label);
      await page.goto("/orders/" + api.order.id + "?checkout=1");
      await expect(
        page.locator(".buyer-row").filter({ hasText: checkoutLabel }).first(),
      ).toBeVisible();
    },
  );

test("a Moscow region address goes to the current order chat without saving a courier", async ({ page, context }) => {
  const api = await mockApi(context);
  Object.assign(api.order, {
    source: "direct", statusCode: "awaiting_confirmation", payment: null,
    paymentStatus: "unpaid", clientConfirmedAt: null,
    delivery: { city: "Химки" }, requiresDeliverySelection: true,
  });
  const writes = [];
  page.on("request", request => {
    if (request.method() === "PUT" && request.url().endsWith("/delivery")) writes.push(request);
  });
  await page.goto("/orders/" + api.order.id + "?checkout=1");
  await page.getByRole("button", { name: /Способ получения не указан/ }).first().click();
  await expect(page.getByRole("button", { name: "Открыть карту СДЭК" })).toBeVisible();
  await page.getByLabel("Мой адрес в Московской области").check();
  await expect(page.getByText(/до 30 км от МКАД/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Открыть карту СДЭК" })).toHaveCount(0);
  await page.getByLabel("Менеджер предложил доставку СДЭК").check();
  await expect(page.getByRole("button", { name: "Открыть карту СДЭК" })).toBeVisible();
  await page.getByRole("button", { name: "Согласовать адрес с менеджером" }).click();
  await expect(page).toHaveURL(url => url.pathname === "/chats" && url.searchParams.get("order") === api.order.id);
  expect(writes).toEqual([]);
});
