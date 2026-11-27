import test from "node:test";
import assert from "node:assert/strict";
import {
  telegramOrderLink,
  copiedOrderInvitation,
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
    assert.deepEqual(
      [...url.searchParams],
      [
        ["startapp", token],
        ["mode", "fullscreen"],
      ],
    );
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

test("only a personal manager link from this site or the configured bot can start the form", () => {
  const origin = "https://client.example.test";
  const suffix = "?startapp=order_a%2Bb%26c";
  for (const base of [origin + "/open-order", "https://t.me/" + bot])
    assert.equal(
      copiedOrderInvitation(base + suffix, origin, bot),
      "order_a+b&c",
    );
  for (const link of [
    "invalid",
    "https://outside.example/open-order" + suffix,
    "https://t.me/another_bot" + suffix,
    "https://t.me/" + bot + "?startapp=order_a&startapp=order_b",
    origin + "/open-order?draft=1",
    origin + "/orders/44" + suffix,
  ])
    assert.equal(copiedOrderInvitation(link, origin, bot), null);
});
