import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSender } from "../integrations/telegram-widget/sender.mjs";

test("pickup readiness edits the original chat card across process restarts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "majlis-widget-"));
  const calls = [];
  const openSender = () => createSender({
    token: "1:test", origin: "https://example.test", database: join(dir, "orders.db"),
    transport: async (url, options) => {
      calls.push({ method: url.split("/").pop(), ...JSON.parse(options.body) });
      return Response.json({ ok: true, result: { message_id: calls.length + 40 } });
    },
  });
  const event = { privateChatId: 12, revision: 1, order: { id: "11111111-1111-4111-8111-111111111111", number: "TEST-1",
    statusCode: "confirmed", delivery: { carrier: "office", address: "Тестовый пункт", phone: "SECRET" } } };
  let sender = openSender();
  try {
    assert.equal(await sender.publish(event), "sent");
    sender.close();
    sender = openSender();
    assert.equal(await sender.publish(event), "unchanged");
    assert.equal(await sender.publish({ ...event, order: { ...event.order, id: "22222222-2222-4222-8222-222222222222" } }), "sent");
    assert.equal(await sender.publish({ ...event, revision: 2, fulfillment: { pickupReady: true } }), "updated");
    assert.equal(await sender.publish(event), "unchanged");
    assert.deepEqual(calls.map(c => c.method), ["sendWidget", "sendWidget", "editMessageWidgetData"]);
    assert.equal(calls[2].message_id, 41);
    assert.equal(JSON.parse(calls[2].chat_data).status, "Готов к выдаче");
    assert.match(calls[2].chat_data, /Тестовый пункт/);
    assert.doesNotMatch(calls[2].chat_data, /SECRET/);
    assert.equal(calls[0].reply_markup.inline_keyboard[0][0].web_app.url, "https://example.test/orders/11111111-1111-4111-8111-111111111111");
  } finally {
    sender.close();
    rmSync(dir, { recursive: true });
  }
});

test("lost first response cannot create a duplicate on replay", async () => {
  let attempts = 0;
  const sender = createSender({ token: "1:test", origin: "https://example.test", database: ":memory:",
    transport: async () => { attempts++; throw new Error("timeout"); } });
  const event = { privateChatId: 12, order: { id: "11111111-1111-4111-8111-111111111111" }, revision: 1 };
  try {
    await assert.rejects(sender.publish(event), { code: "UNKNOWN" });
    await assert.rejects(sender.publish(event), /reconcile/);
    assert.equal(attempts, 1);
  } finally { sender.close(); }
});

test("permission prompt only for a bound invitation; refusal leaves the order usable", async (t) => {
  const { requestOrderChatAccess } = await import("../app/integrations/widget-write-access.ts");
  const sdk = {
    isVersionAtLeast: () => true,
    requestWriteAccess: t.mock.fn(callback => callback(false)),
  };
  requestOrderChatAccess("", "a", sdk);
  requestOrderChatAccess("start_param=order_", "a", sdk);
  const raw = "start_param=order_fixture";
  requestOrderChatAccess(raw + "&user=" + encodeURIComponent('{"allows_write_to_pm":true}'), "a", sdk);
  assert.equal(sdk.requestWriteAccess.mock.callCount(), 0);
  requestOrderChatAccess(raw, "a", sdk);
  requestOrderChatAccess(raw, "a", sdk);
  assert.equal(sdk.requestWriteAccess.mock.callCount(), 1);
  requestOrderChatAccess(raw, "b", sdk);
  assert.equal(sdk.requestWriteAccess.mock.callCount(), 2);
});

test("invalid order ID does not reserve a row; definite refusal permits a retry", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(join(tmpdir(),"widget-id-"));
  const database = join(dir,"db");
  let calls = 0;
  const sender = createSender({ token:"1:test",origin:"https://example.test",database,
    transport: async () => ++calls === 1 ? Response.json({ok:false},{status:403}) : Response.json({ok:true,result:{message_id:5}}) });
  const event = {privateChatId:12, revision:1, order:{id:"first"}};
  try {
    await assert.rejects(sender.publish(event),{code:"INPUT"});
    const db = new DatabaseSync(database);
    try { assert.equal(db.prepare("SELECT COUNT(*) AS n FROM order_widgets").get().n,0); } finally { db.close(); }
    assert.equal(calls,0);
    event.order.id="11111111-1111-4111-8111-111111111111";
    await assert.rejects(sender.publish(event),{code:"REJECTED"});
    assert.equal(await sender.publish(event),"sent");
  } finally { sender.close();rmSync(dir,{recursive:true,force:true}); }
});

test("lost edit keeps the known message id and pending revision after restart", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(join(tmpdir(), "widget-edit-"));
  const database = join(dir, "state.db");
  const calls = [];
  const openSender = () => createSender({
    token: "1:test",
    origin: "https://example.test",
    database,
    transport: async (url) => {
      calls.push(new URL(url).pathname.split("/").pop());
      if (calls.length === 2) throw new Error("lost edit response");
      return Response.json({ ok: true, result: { message_id: 51 } });
    },
  });
  const event = {
    privateChatId: 12,
    order: { id: "11111111-1111-4111-8111-111111111111" },
    revision: 1,
  };
  let sender = openSender();
  try {
    assert.equal(await sender.publish(event), "sent");
    await assert.rejects(sender.publish({ ...event, revision: 2 }), { code: "UNKNOWN" });
    sender.close();
    sender = openSender();
    await assert.rejects(sender.publish({ ...event, revision: 3 }), { code: "PENDING" });
    assert.deepEqual(calls, ["sendWidget", "editMessageWidgetData"]);
    const db = new DatabaseSync(database);
    try {
      const row = db.prepare("SELECT message, revision, pending FROM order_widgets").get();
      assert.deepEqual({ ...row }, { message: 51, revision: 1, pending: 2 });
    } finally {
      db.close();
    }
  } finally {
    sender.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
