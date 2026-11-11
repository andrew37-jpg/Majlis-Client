import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSender } from "../integrations/telegram-widget/sender.mjs";

test("pickup readiness edits the original chat card across process restarts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "majlis-widget-"));
  const calls = [];
  const config = {
    token: "1:test", origin: "https://example.test", database: join(dir, "orders.db"),
    transport: async (url, options) => {
      calls.push({ method: url.split("/").pop(), ...JSON.parse(options.body) });
      return Response.json({ ok: true, result: { message_id: calls.length + 40 } });
    },
  };
  const event = { privateChatId: 12, revision: 1, order: { id: "first", number: "TEST-1",
    statusCode: "confirmed", delivery: { carrier: "office", address: "Тестовый пункт", phone: "SECRET" } } };
  let sender = createSender(config);
  try {
    assert.equal(await sender.publish(event), "sent");
    sender.close();
    sender = createSender(config);
    assert.equal(await sender.publish(event), "unchanged");
    assert.equal(await sender.publish({ ...event, order: { ...event.order, id: "second" } }), "sent");
    assert.equal(await sender.publish({ ...event, revision: 2, fulfillment: { pickupReady: true } }), "updated");
    assert.equal(await sender.publish(event), "unchanged");
    assert.deepEqual(calls.map(c => c.method), ["sendWidget", "sendWidget", "editMessageWidgetData"]);
    assert.equal(calls[2].message_id, 41);
    assert.equal(JSON.parse(calls[2].chat_data).status, "Готов к выдаче");
    assert.match(calls[2].chat_data, /Тестовый пункт/);
    assert.doesNotMatch(calls[2].chat_data, /SECRET/);
    assert.equal(calls[0].reply_markup.inline_keyboard[0][0].web_app.url, "https://example.test/orders/first");
  } finally {
    sender.close();
    rmSync(dir, { recursive: true });
  }
});

test("lost first response cannot create a duplicate on replay", async () => {
  let attempts = 0;
  const sender = createSender({ token: "1:test", origin: "https://example.test", database: ":memory:",
    transport: async () => { attempts++; throw new Error("timeout"); } });
  const event = { privateChatId: 12, order: { id: "first" }, revision: 1 };
  try {
    await assert.rejects(sender.publish(event), /timeout/);
    await assert.rejects(sender.publish(event), /reconcile/);
    assert.equal(attempts, 1);
  } finally { sender.close(); }
});

test("permission prompt only for a bound invitation; refusal leaves the order usable", async () => {
  const { requestOrderChatAccess } = await import("../app/integrations/widget-write-access.ts");
  let prompts = 0;
  const sdk = { isVersionAtLeast: () => true, requestWriteAccess: cb => { prompts++; cb(false); } };
  requestOrderChatAccess("", "a", sdk);
  requestOrderChatAccess("start_param=order_", "a", sdk);
  const raw = "start_param=order_fixture";
  requestOrderChatAccess(raw + "&user=" + encodeURIComponent('{"allows_write_to_pm":true}'), "a", sdk);
  assert.equal(prompts, 0);
  requestOrderChatAccess(raw, "a", sdk);
  requestOrderChatAccess(raw, "a", sdk);
  assert.equal(prompts, 1);
  requestOrderChatAccess(raw, "b", sdk);
  assert.equal(prompts, 2);
});
