import { orderCardData } from "../integrations/telegram-widget/order-card.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { createCabinetSync } from "../integrations/telegram-widget/cabinet.mjs";
import { createSender } from "../integrations/telegram-widget/sender.mjs";

const ids = [1, 2, 3].map(
  (i) => `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
);
const me = {
  id: ids[0],
  provider: "telegram",
  audience: "client",
  botKey: "telegram_client",
  providerUserId: "12345",
};
const bearer = "Bearer synthetic";
function setup({
  profile = me,
  pages = [
    [ids[0], ids[1]],
    [ids[1], ids[2]],
  ],
  missing,
  revisions = [1, 2, 3],
} = {}) {
  const calls = [],
    telegram = [];
  const sender = createSender({
    token: "1:fake",
    origin: "https://client.example",
    database: ":memory:",
    transport: async (url, request) => {
      telegram.push({
        method: url.split("/").at(-1),
        ...JSON.parse(request.body),
      });
      return Response.json({
        ok: true,
        result: { message_id: telegram.length },
      });
    },
  });
  const api = async (url, opts) => {
    assert.equal(opts.headers.Authorization, bearer);
    assert.equal(opts.redirect, "error");
    assert.equal(url.origin, "https://api.example");
    calls.push(url.pathname + url.search);
    if (url.pathname === "/api/auth/me") return Response.json(profile);
    if (url.pathname === "/api/client/orders") {
      assert.equal(url.searchParams.get("scope"), "all");
      const idx = url.searchParams.get("offset") === "0" ? 0 : 1;
      return Response.json(
        (pages[idx] ?? []).map((id) => ({ id })),
        { headers: { "X-Has-More": String(idx + 1 < pages.length) } },
      );
    }
    const id = url.pathname.split("/").at(-1);
    if (id === missing) return new Response(null, { status: 404 });
    return Response.json({
      id,
      number: "MJL-" + ids.indexOf(id),
      previewName: "Товар",
      revision: revisions[ids.indexOf(id)],
      statusCode: id === ids[2] ? "completed" : "confirmed",
    });
  };
  const make = () =>
    createCabinetSync({
      apiOrigin: "https://api.example",
      transport: api,
      openSender: () => sender,
      delay: async () => {},
    });
  return { sync: make(), make, calls, telegram, close: () => sender.close() };
}

test("cabinet pages produce one card per order in the verified private chat and revise existing cards", async () => {
  const revisions = [1, 2, 3];
  const x = setup({ revisions });
  try {
    const [a, b] = await Promise.all([x.sync(bearer), x.sync(bearer)]);
    assert.deepEqual(a, b);
    assert.equal(a.sent, 3);
    assert.equal(x.telegram.length, 3);
    assert.ok(x.calls.some((path) => path.endsWith("offset=2")));
    for (const [index, card] of x.telegram.entries()) {
      assert.equal(card.method, "sendWidget");
      assert.equal(card.chat_id, 12345);
      assert.equal(
        card.reply_markup.inline_keyboard[0][0].web_app.url,
        "https://client.example/orders/" + ids[index],
      );
      assert.equal(JSON.parse(card.chat_data).title, "Товар");
    }
    assert.equal(JSON.parse(x.telegram[2].chat_data).status, "Заказ получен");
    revisions[0]++;
    assert.deepEqual(await x.make()(bearer), {
      sent: 0,
      updated: 1,
      unchanged: 2,
      failed: 0,
    });
    assert.equal(x.telegram[3].method, "editMessageWidgetData");
    assert.equal(x.telegram[3].message_id, 1);
  } finally {
    x.close();
  }
});

test("non-client identities and a missing session cannot choose a chat or enumerate orders", async () => {
  for (const delta of [
    { audience: "manager" },
    { provider: "max" },
    { providerUserId: null },
    { providerUserId: -10 },
    { botKey: null },
  ]) {
    const x = setup({ profile: { ...me, ...delta } });
    try {
      await assert.rejects(x.sync(bearer), { status: 403 });
      await assert.rejects(x.sync(""), { status: 401 });
      assert.deepEqual(x.calls, ["/api/auth/me"]);
      assert.equal(x.telegram.length, 0);
    } finally {
      x.close();
    }
  }
});
test("empty cabinet and revoked detail produce no card for the missing order", async () => {
  for (const [pages, missing, count] of [
    [[], undefined, 0],
    [[[ids[0], ids[1]]], ids[1], 1],
  ]) {
    const x = setup({ pages, missing });
    try {
      assert.equal((await x.sync(bearer)).sent, count);
      assert.equal(x.telegram.length, count);
    } finally {
      x.close();
    }
  }
});

test("long pickup details and Unicode titles fit the Telegram widget data budget", () => {
  const data = orderCardData(
    {
      id: ids[0],
      number: "MJL-42",
      previewName: "🛍".repeat(80),
      statusCode: "confirmed",
      delivery: { carrier: "cdek", pickupName: "Иваново ".repeat(300) },
    },
    7,
  );
  assert.ok(Buffer.byteLength(data) <= 1024);
  const card = JSON.parse(data);
  assert.equal(card.number, "MJL-42");
  assert.equal(card.revision, 7);
  assert.equal(card.status, "Заказ подтверждён");
});
