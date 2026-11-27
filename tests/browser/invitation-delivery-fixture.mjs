// Test-only adapter. It models confirmed persistence per invitation; there is no public HTTP contract yet.
export async function invitationFixture(page, orders) {
  const saves = [];
  const fixture = {
    saves,
    failRead: false,
    failSave: false,
    waitForSave: null,
    wrongReceipt: false,
  };
  await page.exposeFunction("fixtureInvitationResolve", (token) => {
    if (fixture.failRead) throw Error("simulated connection failure");
    const order = orders.get(token);
    return order
      ? { orderId: order.id, city: order.city, deliverySaved: !!order.delivery }
      : null;
  });
  await page.exposeFunction("fixtureInvitationSave", async (request) => {
    saves.push(request);
    await fixture.waitForSave;
    const order = orders.get(request.startapp);
    if (!order || order.id !== request.orderId) return { kind: "invalid" };
    const { city, method } = request.delivery;
    if (
      (order.city && order.city !== city) ||
      (method === "moscowCourier" && city !== "Москва")
    )
      return { kind: "orderChanged" };
    order.delivery = request.delivery;
    if (fixture.failSave) throw Error("simulated lost response");
    return {
      kind: "saved",
      orderId: fixture.wrongReceipt ? "invalid" : order.id,
    };
  });
  // Enter via the built anonymous page. Install the adapter only in this test's Vue
  // application before routing to a valid invitation, without a production test switch.
  await page.goto("/open-order");
  await page.getByText("Некорректная ссылка", { exact: true }).waitFor();
  await page.evaluate(() => {
    const globals =
      document.querySelector("#__nuxt").__vue_app__.config.globalProperties;
    globals.$client.invitationDelivery = {
      resolve: (token) => window.fixtureInvitationResolve(token),
      save: (request) => window.fixtureInvitationSave(request),
    };
  });
  return fixture;
}

export async function visitInvitation(page, url) {
  await page.evaluate(
    (url) =>
      document
        .querySelector("#__nuxt")
        .__vue_app__.config.globalProperties.$router.push(url),
    url,
  );
}
