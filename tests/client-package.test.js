import test from "node:test";
import assert from "node:assert/strict";
import {
  decimal,
  compareDecimal,
  decimalMoney,
} from "../app/services/decimal.ts";
import { paymentState } from "../app/services/payments.ts";
import { checkoutDecision } from "../app/services/checkout.ts";
import { createApi } from "../app/services/api/client.ts";
import { createHttp } from "../app/services/api/http.ts";
import { calendarOrders, makeCalendar } from "../app/utils/calendar.ts";
import {
  dateParts,
  orderProgress,
} from "../app/services/order-presentation.ts";
import {
  rememberPosition,
  rememberedPosition,
  clearPositions,
} from "../app/services/navigation-context.ts";
const waiting = {
  id: "a1000000-0000-4000-8000-000000000001",
  statusCode: "awaiting_payment",
  clientConfirmedAt: "2026-10-25",
  items: [{}],
  total: "9007199254740993.01",
  currency: "RUB",
  delivery: { recipientName: "Recipient", phone: "+79000000000" },
};
test("decimal comparisons and formatting never round a server string through float", () => {
  assert.equal(
    compareDecimal("9007199254740993.01", "9007199254740993.02"),
    -1,
  );
  assert.equal(compareDecimal("0.100", "0.1"), 0);
  assert.equal(compareDecimal("-0.01", "0"), -1);
  assert.equal(decimal("0.0001000"), "0.0001");
  assert.equal(decimal(1e-7), "0.0000001");
  assert.match(
    decimalMoney("9007199254740993.01", "RUB"),
    /9.007.199.254.740.993,01/,
  );
  assert.match(decimalMoney("12.123456", "KWD"), /12,123456/);
  assert.equal(decimal(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(checkoutDecision(waiting, waiting, true), "payment");
});
test("expired URL pending at bank cannot start a new attempt; server terminal attempt can", () => {
  const order = {
    ...waiting,
    payment: {
      status: "pending",
      checkoutUrl: "https://bank.example.test/pay",
      expiresAt: "2000-01-01",
    },
  };
  const s = paymentState(order);
  assert.equal(s.checkoutUrl, null);
  assert.equal(s.canPrepare, false);
  assert.equal(s.checking, true);
  assert.equal(checkoutDecision(order, order, true), "checking");
  for (const status of ["failed", "cancelled", "expired"])
    assert.equal(
      paymentState({ ...order, payment: { status } }).canPrepare,
      true,
    );
});
test("creation_unknown prevents retry even if status is unexpected; no speculative payment", () => {
  const order = {
    ...waiting,
    payment: { status: "creating", failureCode: "creation_unknown" },
  };
  assert.equal(paymentState(order).canPrepare, false);
  assert.equal(checkoutDecision(order, order, true), "checking");
});
test("documented paymentStatus paid and refunded are independent of order stage", () => {
  assert.equal(paymentState({ ...waiting, paymentStatus: "paid" }).paid, true);
  const refund = paymentState({
    ...waiting,
    paymentStatus: "refunded",
    payment: { confirmedAt: "2026-10-25", status: "refunded" },
  });
  assert.equal(refund.paid, false);
  assert.equal(refund.refunded, true);
  assert.equal(refund.canPrepare, false);
});
test("late login cannot restore credentials after session clear or a newer login", async () => {
  const resolves = [];
  const sessions = [];
  const api = createApi({
    request: () => new Promise((resolve) => resolves.push(resolve)),
    setSession: (s) => sessions.push(s),
  });
  const first = api.login("signed=test-only");
  api.clearSession();
  resolves[0]({ data: { accessToken: "test-only", expiresAt: "2099-01-01" } });
  await assert.rejects(first, { name: "AbortError" });
  assert.deepEqual(sessions, [null]);
});
test("private HTTP requests are actually aborted at identity change", async () => {
  let signal;
  const h = createHttp({
    baseUrl: "https://api.example.test",
    fetcher: (_url, o) =>
      new Promise((_resolve, reject) => {
        signal = o.signal;
        o.signal.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      }),
  });
  h.setSession({ accessToken: "test-only", expiresAt: "2099-01-01" });
  const pending = h.request("/api/client/profile");
  h.setSession(null);
  assert.equal(signal.aborted, true);
  await assert.rejects(pending, { name: "AbortError" });
});
test("image loading attaches auth only to configured API origin and accepts images only", async () => {
  let calls = 0;
  const h = createHttp({
    baseUrl: "https://api.example.test",
    fetcher: async (_url, o) => {
      calls++;
      assert.equal(o.headers.Authorization, "Bearer test-only");
      return new Response(new Uint8Array([1, 2]), {
        headers: { "Content-Type": "image/png" },
      });
    },
  });
  h.setSession({ accessToken: "test-only", expiresAt: "2099-01-01" });
  const blob = await h.image("/api/media/images/example/content");
  assert.equal(blob.type, "image/png");
  await assert.rejects(h.image("https://other.example.test/picture"));
  assert.equal(calls, 1);
});
test("calendar export rejects invalid/reversed/received dates and folds UTF-8 lines", () => {
  const valid = {
    id: "x",
    previewName: "Длинное название товара ".repeat(10),
    expectedFrom: "2026-10-30",
    expectedTo: "2026-11-01",
  };
  assert.equal(
    calendarOrders([
      valid,
      { ...valid, id: "bad", expectedTo: "2026-10-01" },
      { ...valid, id: "done", isCompleted: true },
      { ...valid, id: "date", expectedFrom: "2026-02-30" },
    ]).length,
    1,
  );
  const ics = makeCalendar([valid]);
  assert.match(ics, /DTEND;VALUE=DATE:20261102/);
  for (const line of ics.split("\r\n"))
    assert.ok(new TextEncoder().encode(line).length <= 75);
});
test("supply progress uses the approved stages and only observed transitions", () => {
  assert.deepEqual(orderProgress({ id: waiting.id }).steps, []);
  const p = orderProgress({
    id: waiting.id,
    statusCode: "received_us",
    statusHistory: [
      { statusCode: "purchased_us", changedAt: "2026-10-23T10:00:00Z" },
      { statusCode: "received_us", changedAt: "2026-10-24T10:00:00Z" },
    ],
  });
  assert.equal(p.total, 10);
  assert.equal(p.done, 1);
  assert.equal(p.current, 1);
  assert.equal(p.next.name, "Проверка и подготовка к отправке");
  assert.equal(p.next.description, "Рабочий день 4");
  assert.equal(dateParts("2026-11-12", "2026-11-18").unit, "ноя");
});
test("scroll contexts are separate per order/query and cleared at identity change", () => {
  rememberPosition("/orders/a", { top: 120 });
  rememberPosition("/orders/b", { top: 400 });
  assert.equal(rememberedPosition("/orders/a").top, 120);
  clearPositions();
  assert.equal(rememberedPosition("/orders/a"), undefined);
});

test("429 preserves Retry-After so polling can back off instead of hammering the API", async () => {
  const h = createHttp({
    baseUrl: "https://api.example.test",
    fetcher: async () =>
      new Response("{}", { status: 429, headers: { "Retry-After": "37" } }),
  });
  h.setSession({ accessToken: "test-only", expiresAt: "2099-01-01" });
  await assert.rejects(
    h.request("/api/client/profile"),
    (e) => e.status === 429 && e.retryAfterMs === 37000,
  );
});

test("server review and refund prohibit both confirmation and new payment creation", () => {
  for (const payment of [
    {
      status: "pending",
      requiresReview: true,
      checkoutUrl: "https://bank.example.test/pay",
    },
    { status: "refunded", confirmedAt: "2026-10-25T09:00:00Z" },
  ]) {
    const state = paymentState({ ...waiting, payment });
    assert.equal(state.canPrepare, false);
    assert.equal(state.canConfirm, false);
    assert.equal(state.checkoutUrl, null);
    assert.throws(() =>
      checkoutDecision({ ...waiting, payment }, { ...waiting, payment }, true),
    );
  }
});

import { canChangeDelivery } from "../app/services/delivery.ts";
test("stale awaiting_confirmation does not unlock delivery after confirmed payment facts", () => {
  const editable = {
    id: waiting.id,
    statusCode: "awaiting_confirmation",
    clientConfirmedAt: null,
    isCompleted: false,
  };
  assert.equal(canChangeDelivery(editable), true);
  for (const patch of [
    { paymentStatus: "paid" },
    { payment: { status: "pending" } },
    { payment: { status: "succeeded" } },
    { payment: { status: "refunded" } },
    { payment: { requiresReview: true } },
    { clientConfirmedAt: "2026-10-25T09:00:00Z" },
  ])
    assert.equal(canChangeDelivery({ ...editable, ...patch }), false);
});

import { createRequestSender } from "../app/services/requests.ts";
test("question request preserves UUID/payload across remount and uncertain response; chat is not used", async () => {
  const state = {},
    calls = [];
  let keys = 0;
  const api = async (...args) => {
    calls.push(args);
    if (calls.length === 1) throw new Error("unknown result");
    if (calls.length === 2) return {};
    return { id: "request-id", orderId: waiting.id, message: "Question" };
  };
  const first = createRequestSender(api, () => String(++keys), state);
  await assert.rejects(first(waiting.id, "contact_manager", " Question "));
  const next = createRequestSender(api, () => String(++keys), state);
  await assert.rejects(next(waiting.id, "contact_manager", "Question"));
  await next(waiting.id, "contact_manager", "Question");
  assert.deepEqual(calls[0], calls[1]);
  assert.deepEqual(calls[1], calls[2]);
  assert.equal(keys, 1);
  assert.equal(state.busy, false);
  assert.equal(state.previous, null);
});
