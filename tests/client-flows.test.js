import { clientSession } from "./fixtures/session.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../app/services/api/client.ts";
import { createChatSender, mergeMessages } from "../app/services/chat.ts";
import { paymentState } from "../app/services/payments.ts";
const id = "a1000000-0000-4000-8000-000000000001";
const message = {
  id,
  orderId: id,
  sequence: "9007199254740993",
  text: "Ответ",
  authorRole: "manager",
  authorName: "Менеджер",
};
test("signed login forwards original data and returns only server-validated orderId", async () => {
  let body, session;
  const api = createApi({
    request: async (p, o) => {
      body = o.body;
      return {
        data: { ...clientSession(), orderId: id },
      };
    },
    setSession: (v) => (session = v),
  });
  const result = await api.login(
    "signed=start_param%3Dorder_secret&hash=signed",
  );
  assert.equal(result.orderId, id);
  assert.equal(session.orderId, id);
  assert.deepEqual(body, {
    initData: "signed=start_param%3Dorder_secret&hash=signed",
  });
  const invalid = createApi({
    request: async () => ({
      data: {
        ...clientSession(),
        orderId: "../../outside",
      },
    }),
    setSession: () => assert.fail("invalid orderId accepted"),
  });
  await assert.rejects(invalid.login("signed"));
});
test("delivery sends PUT with current revision, strips pickup fields for office and gates confirmation", async () => {
  let call;
  const api = createApi({
    request: async (p, o) => {
      call = { p, ...o };
      return { data: { id, revision: "2", requiresDeliverySelection: false } };
    },
  });
  await api.selectDelivery(id, {
    revision: "1",
    method: "ivanovo_office",
    pickupCode: "stale",
  });
  assert.equal(call.method, "PUT");
  assert.equal(call.p, `/api/client/orders/${id}/delivery`);
  assert.deepEqual(call.body, { revision: "1", method: "ivanovo_office" });
  await assert.rejects(
    api.selectDelivery(id, {
      revision: "1",
      method: "cdek_pickup",
      city: "Москва",
    }),
  );
  await api.selectDelivery(id, {
    revision: "2",
    method: "cdek_pickup",
    city: " Москва ",
    address: " адрес ",
    pickupCode: " код ",
    pickupName: " ПВЗ ",
  });
  assert.deepEqual(call.body, {
    revision: "2",
    method: "cdek_pickup",
    pickupCode: "код",
  });
  assert.equal(call.body.revision, "2");
  assert.equal(
    paymentState({
      id,
      statusCode: "awaiting_confirmation",
      requiresDeliverySelection: true,
    }).canConfirm,
    false,
  );
});
test("chat preserves int64 cursor, validates order ownership in response and marks exact read cursor", async () => {
  const calls = [];
  const api = createApi({
    request: async (p, o = {}) => {
      calls.push({ p, ...o });
      if (p.endsWith("/read"))
        return {
          data: { lastReadSequence: o.body.throughSequence, unreadCount: 0 },
        };
      if (o.method === "POST") return { data: message };
      return {
        data: {
          items: [message],
          nextAfter: message.sequence,
          hasMore: false,
          unreadCount: 1,
          lastReadSequence: "0",
          canSend: true,
        },
      };
    },
  });
  await api.chatMessages(id, "9007199254740992");
  assert.ok(calls[0].p.includes("after=9007199254740992"));
  await api.sendMessage(id, " Привет ", id);
  assert.deepEqual(calls[1].body, { text: "Привет" });
  assert.equal(calls[1].headers["Idempotency-Key"], id);
  await api.markChatRead(id, message.sequence);
  assert.equal(calls[2].method, "PUT");
  assert.equal(calls[2].body.throughSequence, message.sequence);
  const wrong = createApi({
    request: async () => ({ data: { ...message, orderId: "other" } }),
  });
  await assert.rejects(wrong.sendMessage(id, "test", id));
  await assert.rejects(api.chatMessages(id, Number.MAX_SAFE_INTEGER + 1));
});
test("ambiguous chat send retries same key; changed draft gets a new key; duplicate submit blocked", async () => {
  let fail = true,
    keys = [],
    n = 0,
    resolve;
  const send = createChatSender(
    async (id, text, key) => {
      keys.push(key);
      if (fail) throw new Error("timeout");
      return message;
    },
    () => String(++n),
  );
  await assert.rejects(send(id, "Текст"));
  fail = false;
  await send(id, "Текст");
  assert.deepEqual(keys, ["1", "1"]);
  await send(id, "Новый текст");
  assert.equal(keys[2], "2");
  const busy = createChatSender(() => new Promise((r) => (resolve = r)));
  const first = busy(id, "a");
  await assert.rejects(busy(id, "a"));
  resolve(message);
  await first;
});
test("chat merges overlapping pages without duplicates and sorts exact int64 sequences", () => {
  const old = { ...message, id: "old", sequence: "9007199254740992" };
  assert.deepEqual(
    mergeMessages([message], [old, message]).map((m) => m.id),
    ["old", id],
  );
});

test("chat retry state survives component remount and blocks simultaneous senders", async () => {
  const state = {};
  let received;
  const first = createChatSender(
    async () => {
      throw new Error("network");
    },
    () => "retained-key",
    state,
  );
  await assert.rejects(first(id, "Черновик"));
  const remounted = createChatSender(
    async (id, text, key) => {
      received = key;
      return message;
    },
    () => assert.fail("key regenerated"),
    state,
  );
  await remounted(id, "Черновик");
  assert.equal(received, "retained-key");
  assert.equal(state.pending, null);
});
