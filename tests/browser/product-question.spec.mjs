import { test, expect } from "@playwright/test";
import { catalogFixture } from "./catalog-fixture.mjs";

const headers = {
  "access-control-allow-origin": "http://127.0.0.1:5395",
  "access-control-allow-credentials": "true",
  "access-control-expose-headers": "X-Has-More",
  "X-Has-More": "false",
};
const field = (page) =>
  page.getByRole("textbox", { name: "Сообщение", exact: true });
const ask = (page) =>
  page.getByRole("button", { name: "Вопрос менеджеру об этом товаре" });
const dialog = (page) =>
  page.getByRole("dialog", { name: "Выберите чат заказа" });
const send = (page) =>
  page.getByRole("button", { name: "Отправить сообщение" });
const tab = (page, path) =>
  page.locator('nav.bottom-nav a[href="' + path + '"]');

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 900],
]) {
  test(
    "product question sends only in the selected order at " + width,
    async ({ page, context }, info) => {
      await page.setViewportSize({ width, height });
      const { state, products } = await catalogFixture(context);
      const item = products[0];
      item.options = {
        color: ["Синий", "Белый"],
        memory: [
          { value: "256 ГБ", unitPrice: "2000" },
          { value: "512 ГБ", unitPrice: "3000" },
        ],
      };
      const another = {
        ...state.order,
        id: "eb000000-0000-4000-8000-000000000009",
        number: "TEST-OTHER",
        previewName: "Другой заказ",
      };
      await context.route("**/api/client/orders?**", (r) =>
        new URL(r.request().url()).searchParams.get("scope") === "active"
          ? r.fulfill({ json: [another, state.order], headers })
          : r.fallback(),
      );
      const posts = [];
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().endsWith("/chat/messages"))
          posts.push({
            path: new URL(r.url()).pathname,
            body: r.postDataJSON(),
          });
      });
      await page.goto("/chats?order=" + state.order.id);
      await field(page).fill("Мой прежний черновик по заказу");
      await page.getByRole("button", { name: "‹ Назад", exact: true }).click();
      await tab(page, "/catalog").click();
      await page.locator(".commerce-card").first().click();
      await page.getByRole("button", { name: "Белый" }).click();
      await page.getByRole("button", { name: /512 ГБ/ }).click();
      await ask(page).focus();
      await page.keyboard.press("Enter");
      await expect(dialog(page)).toContainText(item.name);
      await expect(dialog(page)).toContainText("512 ГБ · Белый");
      await expect(
        dialog(page).getByText(another.number, { exact: false }),
      ).toBeVisible();
      await dialog(page).screenshot({
        path: info.outputPath("order-picker.png"),
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await dialog(page)
        .getByRole("button", { name: new RegExp(state.order.number) })
        .click();
      await expect(field(page)).toHaveValue(/Steam Machine.*512 ГБ · Белый/);
      expect(posts).toHaveLength(0);
      const question =
        (await field(page).inputValue()) + " Когда можно забрать?";
      await field(page).fill(question);
      await send(page).click();
      await expect(
        page.getByRole("log").getByText(question, { exact: true }),
      ).toBeVisible();
      await expect(field(page)).toHaveValue("");
      expect(posts).toEqual([
        {
          path: "/api/client/orders/" + state.order.id + "/chat/messages",
          body: { text: question },
        },
      ]);
      await page.reload();
      await expect(
        page.getByRole("log").getByText(question, { exact: true }),
      ).toBeVisible();
      // Use ordinary navigation to verify the product returns to its own card.
      await page.getByRole("button", { name: "‹ К товару" }).click();
      await expect(page.locator(".product-heading")).toHaveText(item.name);
    },
  );
}

test("failed send retains edits and repeats the same key; order draft stays separate", async ({
  page,
  context,
}) => {
  const { state, products } = await catalogFixture(context);
  await page.goto("/chats?order=" + state.order.id);
  const ordinary = "Не забудьте про доставку";
  await field(page).fill(ordinary);
  await page.getByRole("button", { name: "‹ Назад", exact: true }).click();
  await tab(page, "/catalog").click();
  await page.locator(".commerce-card").first().click();
  await ask(page).click();
  await dialog(page)
    .getByRole("button", { name: new RegExp(state.order.number) })
    .click();
  await expect(field(page)).toHaveValue(new RegExp(products[0].name));
  const text = (await field(page).inputValue()) + " Можно забронировать?";
  await field(page).fill(text);
  const keys = [];
  let release;
  const gate = new Promise((done) => {
    release = done;
  });
  await context.route("**/chat/messages", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    keys.push(r.request().headers()["idempotency-key"]);
    if (keys.length === 1) {
      await gate;
      return r.fulfill({ status: 503, json: {}, headers });
    }
    return r.fallback();
  });
  try {
    await send(page).click();
    await expect(send(page)).toBeDisabled();
    await page.keyboard.press("Enter");
  } finally {
    release();
  }
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(field(page)).toHaveValue(text);
  expect(keys).toHaveLength(1);
  await page.getByRole("button", { name: "Повторить отправку" }).click();
  await expect(
    page.getByRole("log").getByText(text, { exact: true }),
  ).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  await page.getByRole("button", { name: "‹ К товару" }).click();
  await page.locator(".commerce-back").first().click();
  await tab(page, "/chats").click();
  await page
    .locator(".chat-list")
    .getByRole("button", { name: new RegExp(state.order.number) })
    .click();
  await expect(field(page)).toHaveValue(ordinary);
});

test("empty order picker can retry an error and return to the same card", async ({
  page,
  context,
}) => {
  const { products } = await catalogFixture(context);
  let fail = true;
  await context.route("**/api/client/orders?**", (r) =>
    new URL(r.request().url()).searchParams.get("scope") === "active"
      ? r.fulfill({ status: fail ? 503 : 200, json: fail ? {} : [], headers })
      : r.fallback(),
  );
  await page.goto("/catalog?product=" + products[0].id);
  await ask(page).click();
  await expect(dialog(page).getByRole("alert")).toBeVisible();
  fail = false;
  await dialog(page).getByRole("button", { name: "Попробовать снова" }).click();
  await expect(dialog(page)).toContainText("У вас пока нет активных заказов");
  await expect(dialog(page)).toContainText(products[0].name);
  await dialog(page)
    .getByRole("button", { name: "Вернуться к товару" })
    .click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(ask(page)).toBeFocused();
});

test("server can disallow sending in the chosen order", async ({
  page,
  context,
}) => {
  const { state, products } = await catalogFixture(context);
  await context.route("**/chat/messages?**", (r) =>
    r.fulfill({
      json: {
        items: [],
        nextAfter: "0",
        hasMore: false,
        lastReadSequence: "0",
        unreadCount: "0",
        canSend: false,
      },
      headers,
    }),
  );
  await page.goto("/catalog?product=" + products[0].id);
  await ask(page).click();
  await dialog(page)
    .getByRole("button", { name: new RegExp(state.order.number) })
    .click();
  await expect(field(page)).toHaveValue(new RegExp(products[0].name));
  await expect(
    page.getByText(/В этом чате нельзя отправить сообщение/),
  ).toBeVisible();
  await expect(send(page)).toBeDisabled();
});

test("reopening the same variant restores edits without mixing product drafts", async ({
  page,
  context,
}) => {
  const { state, products } = await catalogFixture(context);
  products[0].options.color = ["Белый", "Синий"];
  await page.goto("/catalog?product=" + products[0].id);
  const open = async (color) => {
    await page.getByRole("button", { name: color, exact: true }).click();
    await ask(page).click();
    await dialog(page)
      .getByRole("button", { name: new RegExp(state.order.number) })
      .click();
    await expect(field(page)).toBeEditable();
  };
  await open("Белый");
  const saved = (await field(page).inputValue()) + " Есть фото?";
  await field(page).fill(saved);
  await page.getByRole("button", { name: "‹ К товару" }).click();
  await open("Синий");
  await expect(field(page)).toHaveValue(/Steam Machine.*Синий/);
  await expect(field(page)).not.toHaveValue(saved);
  await page.getByRole("button", { name: "‹ К товару" }).click();
  await open("Белый");
  await expect(field(page)).toHaveValue(saved);
  expect(
    state.calls.filter(
      (x) => x.method === "POST" && x.path.endsWith("/chat/messages"),
    ),
  ).toHaveLength(0);
});
