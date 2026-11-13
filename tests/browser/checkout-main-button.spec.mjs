import { expect, test } from "@playwright/test";
import { mockApi } from "./api.mjs";

test("Telegram checkout owns one main button until the customer opens the paid order", async ({
  page,
  context,
}) => {
  const api = await mockApi(context);
  await page.addInitScript(() => {
    const handlers = new Set();
    const button = {
      visible: false,
      text: "",
      show() {
        this.visible = true;
      },
      hide() {
        this.visible = false;
      },
      setText(text) {
        this.text = text;
      },
      onClick(handler) {
        handlers.add(handler);
      },
      offClick(handler) {
        handlers.delete(handler);
      },
    };
    window.Telegram = {
      WebApp: {
        initData: "fixture-only",
        isVersionAtLeast: () => false,
        MainButton: button,
        openLink(url) {
          window.checkoutHost.links.push(url);
        },
      },
    };
    window.checkoutHost = {
      links: [],
      button: () => ({ visible: button.visible, handlers: handlers.size }),
      click: () => handlers.forEach((handler) => handler()),
    };
  });

  await page.goto(`/orders/${api.order.id}?checkout=1&from=home`);
  const nativeButton = () => page.evaluate(() => window.checkoutHost.button());
  await expect.poll(nativeButton).toEqual({ visible: true, handlers: 1 });
  expect(
    await page.evaluate(() => window.Telegram.WebApp.MainButton.text),
  ).toMatch(/^Оплатить /);
  await expect(page.locator(".buyer-actions .buyer-primary")).toHaveCount(0);

  await page.evaluate(() => window.checkoutHost.click());
  const method = page.getByRole("dialog", { name: "Способ оплаты" });
  await expect(method).toBeVisible();
  await expect.poll(nativeButton).toEqual({ visible: false, handlers: 1 });
  await page.keyboard.press("Escape");
  await expect.poll(nativeButton).toEqual({ visible: true, handlers: 1 });

  await page.evaluate(() => window.checkoutHost.click());
  await method.getByRole("checkbox").check();
  await method.getByRole("button", { name: "Продолжить к оплате" }).click();
  await expect(
    page.getByRole("heading", { name: "Оплата пока не подтверждена" }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.checkoutHost.links)).toEqual([
    api.order.payment.checkoutUrl,
  ]);

  api.order.payment.status = "succeeded";
  api.order.paymentStatus = "paid";
  await page.getByRole("button", { name: "Проверить ещё раз" }).click();
  await page.getByRole("button", { name: "Открыть заказ" }).click();
  await expect(page.locator(".detail-number")).toContainText(api.order.number);
  await expect(page).toHaveURL(/details=1&from=home/);
  await expect.poll(nativeButton).toEqual({ visible: false, handlers: 0 });
});
