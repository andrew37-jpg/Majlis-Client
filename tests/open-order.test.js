import test from "node:test";
import assert from "node:assert/strict";
import {
  telegramOrderLink,
  redirectToTelegramOnce,
  isPublicOrderRoute,
} from "../app/services/open-order.ts";

const bot = "majlis_client_dev_bot";
test("order links preserve opaque tokens and encode query parameters exactly once", () => {
  for (const token of [
    "order_fixture-123_A",
    "order_a+b/c=&#?%25",
    "order_тест",
    "order_" + "a".repeat(1024),
  ]) {
    const result = telegramOrderLink(token, bot);
    assert.equal(result.kind, "ready");
    const url = new URL(result.href);
    assert.equal(url.origin, "https://t.me");
    assert.equal(url.pathname, "/" + bot);
    assert.deepEqual([...url.searchParams], [["startapp", token]]);
    assert.equal(url.hash, "");
  }
});
test("missing, empty, duplicate and wrong-prefix parameters cannot launch Telegram", () => {
  for (const input of [
    undefined,
    null,
    "",
    "order_",
    "checkout_x",
    "Order_x",
    "order",
    "https://evil.invalid",
    ["order_a", "order_b"],
    ["order_a"],
  ])
    assert.deepEqual(telegramOrderLink(input, bot), { kind: "invalid" });
});
test("missing or malformed bot configuration cannot produce a destination", () => {
  for (const username of [
    undefined,
    null,
    "",
    "@majlis_client_dev_bot",
    "https://t.me/majlis_client_dev_bot",
    "testbot/path",
    " bot ",
    "aaaa",
    "a".repeat(30) + "bot",
    "testbot?x=1",
    "testbot#x",
    "тестbot",
    "no_suffix",
  ])
    assert.deepEqual(telegramOrderLink("order_fixture", username), {
      kind: "unavailable",
    });
});
test("public route exception does not exempt other routes", () => {
  assert.ok(isPublicOrderRoute("/open-order"));
  assert.ok(isPublicOrderRoute("/open-order/"));
  for (const path of [
    "/",
    "/orders/1",
    "/catalog",
    "/open-order/anything",
    "/open-orders",
    "/OPEN-ORDER",
  ])
    assert.equal(isPublicOrderRoute(path), false);
});
test("automatic redirect is once per history entry, preserves router state and stores no token", () => {
  const history = {
    state: { position: 4, back: "/", current: "/open-order" },
    replaceState(state) {
      this.state = state;
    },
  };
  const attempts = [];
  const location = { assign: (url) => attempts.push(url) };
  const href = telegramOrderLink("order_fixture", bot).href;
  redirectToTelegramOnce(href, history, location);
  redirectToTelegramOnce(href, history, location);
  assert.deepEqual(attempts, [href]);
  assert.deepEqual(history.state, {
    position: 4,
    back: "/",
    current: "/open-order",
    majlisOrderRedirectAttempted: true,
  });
  history.state = { position: 5 };
  redirectToTelegramOnce(href, history, location);
  assert.equal(attempts.length, 2);
});
test("blocked automatic navigation does not throw or retry indefinitely", () => {
  const history = {
    state: null,
    replaceState(state) {
      this.state = state;
    },
  };
  let attempts = 0;
  const location = {
    assign() {
      attempts++;
      throw new Error("blocked");
    },
  };
  assert.doesNotThrow(() =>
    redirectToTelegramOnce(
      "https://t.me/testbot?startapp=order_fixture",
      history,
      location,
    ),
  );
  redirectToTelegramOnce(
    "https://t.me/testbot?startapp=order_fixture",
    history,
    location,
  );
  assert.equal(attempts, 1);
});
