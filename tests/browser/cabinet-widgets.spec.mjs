import { test, expect } from "@playwright/test";
import { mockApi } from "./api.mjs";

test("ordinary Telegram launch syncs the cabinet after consent; refusal can be retried from profile", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  const requests = [];
  await page.route("**/client-widgets/sync", async (route) => {
    requests.push(route.request());
    return route.fulfill({
      json: { sent: 2, updated: 0, unchanged: 0, failed: 0 },
    });
  });
  await context.addInitScript(() => {
    let prompts = 0;
    window.Telegram = {
      WebApp: {
        initData: "user=%7B%22id%22%3A123%7D&hash=fixture",
        isVersionAtLeast: () => true,
        requestWriteAccess: (callback) => callback(++prompts > 1),
      },
    };
  });
  await page.goto("/profile");
  await expect(page.getByText(/Чтобы получить карточки/)).toBeVisible();
  expect(requests).toHaveLength(0);
  await page
    .getByRole("button", { name: "Обновить карточки в Telegram" })
    .click();
  await expect(
    page.getByText("Карточки заказов в чате бота актуальны."),
  ).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].method()).toBe("POST");
  expect(requests[0].postData()).toBeNull();
  expect(requests[0].headers().authorization).toMatch(/^Bearer /);
  expect(api.loginOrderId).toBeUndefined();
});
