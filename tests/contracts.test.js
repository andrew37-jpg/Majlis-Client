import { clientSession } from "./fixtures/session.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createHttp, ApiError } from "../app/services/api/http.ts";
import { createApi, query, idPath } from "../app/services/api/client.ts";
import {
  adaptOrder,
  dateRange,
  calendarDate,
  money,
} from "../app/services/adapters/order.ts";
import { createRequestSender } from "../app/services/requests.ts";
import { makeCalendar } from "../app/utils/calendar.ts";
const session = clientSession();
const id = "a1000000-0000-4000-8000-000000000001";
test("authorization forwards original initData; token only goes in header; logout 204", async () => {
  const calls = [];
  const http = createHttp({
    baseUrl: "https://example.test",
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return url.endsWith("telegram")
        ? new Response(JSON.stringify(session))
        : new Response(null, { status: 204 });
    },
  });
  const api = createApi(http);
  await api.login("signed=a%2Bb&hash=raw");
  await api.logout();
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    initData: "signed=a%2Bb&hash=raw",
  });
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-only");
  assert.equal(calls[0].options.headers.Authorization, undefined);
  await assert.rejects(api.me(), (e) => e.status === 401);
});
test("401 clears session and prevents subsequent protected fetch", async () => {
  let calls = 0,
    expired = 0;
  const h = createHttp({
    baseUrl: "https://example.test",
    onUnauthorized: () => expired++,
    fetcher: async () => {
      calls++;
      return new Response("{}", { status: 401 });
    },
  });
  h.setSession(session);
  await assert.rejects(h.request("/a"), (e) => e.status === 401);
  await assert.rejects(h.request("/b"), (e) => e.status === 401);
  assert.equal(calls, 1);
  assert.equal(expired, 2);
});
test("expired token blocks before network", async () => {
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher: () => {
      throw Error("must not fetch");
    },
  });
  h.setSession({ ...session, expiresAt: "2020-01-01" });
  await assert.rejects(h.request("/a"), (e) => e.status === 401);
});
test("array and pagination headers, UUID and exact bodyless linking", async () => {
  const calls = [];
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher: async (url, opts) => {
      calls.push({ url, opts });
      return new Response(
        JSON.stringify(
          url.includes("/orders?")
            ? [{ id }]
            : {
                id,
                status: "pending",
                expiresAt: "2099-01-01",
                source: {}, candidate: null,
          request: { id, status: "pending", expiresAt: "2099-01-01", source: {}, candidate: null },
                linkToken: "test-only",
              },
        ),
        { headers: { "X-Total-Count": "45", "X-Has-More": "true" } },
      );
    },
  });
  h.setSession(session);
  const a = createApi(h);
  const p = await a.orders({
    scope: "completed",
    q: "Sony",
    limit: 20,
    offset: 20,
  });
  assert.equal(p.total, 45);
  assert.equal(p.hasMore, true);
  assert.equal(p.items[0].id, id);
  await a.createLink();
  assert.equal(calls[1].opts.body, undefined);
  await a.confirmLink(id, id);
  assert.deepEqual(JSON.parse(calls[2].opts.body), { candidateIdentityId: id });
  assert.throws(() => idPath("MJL-001045"));
  assert.throws(() => query({ q: "x".repeat(101) }));
  assert.throws(() => query({ limit: 101 }));
  assert.throws(() => query({ offset: -1 }));
});
test("problem details, non-JSON errors and safe messages", async () => {
  for (const status of [400, 403, 404, 409, 410, 429, 503]) {
    const h = createHttp({
      baseUrl: "https://example.test",
      fetcher: async () =>
        new Response(
          JSON.stringify({
            detail: "secret stack",
            errors: { message: ["Invalid"] },
          }),
          { status, headers: { "content-type": "application/problem+json" } },
        ),
    });
    h.setSession(session);
    await assert.rejects(
      h.request("/a"),
      (e) =>
        e.status === status &&
        !e.message.includes("secret") &&
        e.errors.message[0] === "Invalid",
    );
  }
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher: async () => new Response("bad gateway", { status: 502 }),
  });
  h.setSession(session);
  await assert.rejects(h.request("/a"), (e) => e.status === 502);
});
test("network retry preserves key/body; changed message gets new key", async () => {
  let calls = [],
    i = 0;
  const send = createRequestSender(
    async (...args) => {
      calls.push(args);
      if (calls.length < 3) throw new ApiError(0, "network");
      return { id };
    },
    () => `key-${++i}`,
  );
  await assert.rejects(send(id, "data_correction", " Phone "));
  await assert.rejects(send(id, "data_correction", " Phone "));
  assert.deepEqual(calls[0], calls[1]);
  await send(id, "data_correction", "Address");
  assert.notEqual(calls[0][2], calls[2][2]);
  await assert.rejects(send(id, "data_correction", " "));
  await assert.rejects(send(id, "contact_manager", "x".repeat(2001)));
});
test("duplicate press is blocked while submitting", async () => {
  let resolve,
    count = 0;
  const send = createRequestSender(
    () => {
      count++;
      return new Promise((r) => (resolve = r));
    },
    () => id,
  );
  const first = send(id, "contact_manager", "hello");
  await assert.rejects(send(id, "contact_manager", "hello"));
  resolve({ id });
  await first;
  assert.equal(count, 1);
});
test("numeric strings, nulls, unknown statuses and independent payment status", () => {
  const o = adaptOrder({
    id,
    total: "120000.50",
    itemCount: "2",
    quantityCount: "4",
    isCompleted: true,
    statusCode: "unknown",
    paymentStatus: "awaiting_review",
    items: [{ quantity: "2", lineAmount: "400" }],
    delivery: null,
  });
  assert.equal(o.total, "120000.5");
  assert.equal(o.itemCount, 2);
  assert.equal(o.quantityCount, 4);
  assert.equal(o.paymentLabel, "Статус оплаты уточняется");
  assert.equal(o.paymentStatus, "awaiting_review");
  assert.equal(o.delivery, null);
  assert.equal(o.statusName, "Статус уточняется");
  assert.equal(adaptOrder({ id, total: null }).total, null);
  assert.equal(money(null), "—");
});
test("calendar dates retain day and ICS end is exclusive", () => {
  assert.equal(calendarDate("2026-10-18").getUTCDate(), 18);
  assert.equal(calendarDate("2026-02-30"), null);
  assert.match(dateRange("2026-10-18", "2026-10-21"), /18–21/);
  const ics = makeCalendar([
    {
      id,
      previewName: "A, B",
      expectedFrom: "2026-10-18",
      expectedTo: "2026-10-21",
    },
  ]);
  assert.match(ics, /DTEND;VALUE=DATE:20261022/);
  assert.match(ics, /SUMMARY:A\\, B/);
  assert.ok(ics.includes("\r\n"));
});
test("tracking number without URL is passed through without invented URL", async () => {
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher: async () =>
      new Response(
        JSON.stringify({ available: true, number: "1234", url: null }),
      ),
  });
  h.setSession(session);
  assert.deepEqual(await createApi(h).tracking(id), {
    available: true,
    number: "1234",
    url: null,
  });
});
test("timeout and caller cancellation remain distinct", async () => {
  const fetcher = (_, o) =>
    new Promise((resolve, reject) =>
      o.signal.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      ),
    );
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher,
    timeout: 5,
  });
  h.setSession(session);
  await assert.rejects(
    h.request("/a"),
    (e) => e.status === 0 && e.message.includes("вовремя"),
  );
  const c = new AbortController();
  const p = h.request("/a", { signal: c.signal });
  c.abort();
  await assert.rejects(p, (e) => e.name === "AbortError");
});
test("every API service operation resolves to a method and path present in supplied OpenAPI", async () => {
  const { readFile } = await import("node:fs/promises");
  const spec = JSON.parse(
    await readFile(new URL("../openapi.json", import.meta.url), "utf8"),
  );
  const calls = [];
  const h = createHttp({
    baseUrl: "https://example.test",
    fetcher: async (url, o) => {
      calls.push({
        path: new URL(url).pathname,
        method: o.method,
        body: o.body,
        headers: o.headers,
      });
      if (url.endsWith("telegram"))
        return new Response(JSON.stringify(session));
      if (
        url.includes("/orders?") ||
        url.endsWith("/accounts") ||
        url.includes("/requests?")
      )
        return new Response("[]");
      if (url.endsWith("/logout")) return new Response(null, { status: 204 });
      return new Response(
        JSON.stringify({
          id,
          user: { id, displayName: null },
          accounts: [],
          available: false,
          status: "pending",
          expiresAt: "2099-01-01",
          source: {}, candidate: null,
          request: { id, status: "pending", expiresAt: "2099-01-01", source: {}, candidate: null },
          linkToken: "test-only",
        }),
      );
    },
  });
  const a = createApi(h);
  await a.login("original");
  await a.me();
  await a.profile();
  await a.accounts();
  await a.summary();
  await a.orders({ limit: 20, offset: 0 });
  await a.order(id);
  await a.tracking(id);
  await a.requests(id, { limit: 20, offset: 0 });
  await a.createRequest(id, { type: "contact_manager", message: "test" }, id);
  await a.createLink();
  await a.acceptLink("test-link");
  await a.link(id);
  await a.confirmLink(id, id);
  await a.cancelLink(id);
  await a.logout();
  assert.equal(calls.length, 16);
  for (const call of calls) {
    const template = Object.keys(spec.paths).find((p) =>
      new RegExp("^" + p.replace(/\{[^}]+\}/g, "[^/]+") + "$").test(call.path),
    );
    assert.ok(template, call.path);
    assert.ok(
      spec.paths[template][call.method.toLowerCase()],
      call.method + " " + call.path,
    );
  }
  const request = calls.find(
    (c) => c.path.endsWith("/requests") && c.method === "POST",
  );
  assert.equal(request.headers["Idempotency-Key"], id);
  assert.deepEqual(JSON.parse(request.body), {
    type: "contact_manager",
    message: "test",
  });
  assert.deepEqual(
    JSON.parse(calls.find((c) => c.path.endsWith("/accept")).body),
    { linkToken: "test-link" },
  );
});
test("demo order totals, counts and net paid are internally consistent", async () => {
  const { fixtures } = await import("./fixtures/orders.js");
  for (const o of fixtures) {
    assert.equal(
      o.items.reduce((s, i) => s + Number(i.lineAmount), 0) +
        Number(o.deliveryAmount),
      Number(o.total),
      o.number,
    );
    assert.equal(o.itemCount, o.items.length);
    assert.equal(
      o.quantityCount,
      o.items.reduce((s, i) => s + Number(i.quantity), 0),
    );
    assert.equal(o.netPaid, o.paid - o.refunded);
  }
});

test("account-link operations reject a response for a different link", async () => {
  const other = "a1000000-0000-4000-8000-000000000002";
  const api = createApi({ request: async () => ({ data: { id: other, status: "pending",
    expiresAt: "2099-01-01", source: {}, candidate: null }, status: 200 }) });
  for (const read of [() => api.link(id), () => api.confirmLink(id, id), () => api.cancelLink(id)])
    await assert.rejects(read, { status: 502 });
});

test("native logout requires the documented 204", async () => {
 const http = createHttp({baseUrl: "https://example.test", fetcher: async () => new Response("{}")});
 http.setSession(session);
 await assert.rejects(createApi(http).logout(), {status: 502});
});

test("orders use the total if only X-Total-Count is exposed", async () => {
 const api = createApi({request: async () => ({data: [{id}], headers: new Headers({"X-Total-Count":"3"})})});
 assert.equal((await api.orders({offset:1,limit:1})).hasMore,true);
 assert.equal((await api.orders({offset:2,limit:1})).hasMore,false);
});

test("malformed profile cannot unlock the session gate, and a request list cannot mix orders", async () => {
 const api = createApi({request: async path => ({
   data: path.endsWith("/profile") ? {user: "not-a-user", accounts: []}
     : [{id, orderId: "a1000000-0000-4000-8000-000000000002", message:"wrong order"}]
 })});
 await assert.rejects(api.profile(), {status:502});
 await assert.rejects(api.requests(id,{}), {status:502});
});

test("optional order counts accept int64 strings and reject malformed counts", async () => {
  let data = { completed: "9007199254740993" };
  const api = createApi({ request: async () => ({ data }) });
  assert.deepEqual(await api.summary(), data);
  data = { completed: "unavailable" };
  await assert.rejects(api.summary(), (error) => error.status === 502);
  data = {};
  assert.deepEqual(await api.summary(), data);
});
