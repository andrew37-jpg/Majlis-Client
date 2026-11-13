import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { effectScope } from "vue";
import { createHttp } from "../app/services/api/http.ts";
import { createApi } from "../app/services/api/client.ts";
import { configurationError } from "../app/services/api/config.ts";
import { useResource } from "../app/composables/useResource.ts";
import {
  money,
  eventDate,
  dateRange,
  adaptOrder,
} from "../app/services/adapters/order.ts";
const session = { accessToken: "isolated-test-token", expiresAt: "2099-01-01" };
const id = "a1000000-0000-4000-8000-000000000001";
const client = (fetcher) => {
  const h = createHttp({ baseUrl: "https://api.example.test", fetcher });
  h.setSession(session);
  return { h, api: createApi(h) };
};
test("missing and invalid API configuration fail before network, without mock", async () => {
  for (const baseUrl of [
    "",
    "http://api.example.test",
    "https://user:pass@example.test",
    "https://api.example.test/api",
  ]) {
    let calls = 0;
    const h = createHttp({
      baseUrl,
      fetcher: async () => {
        calls++;
      },
    });
    await assert.rejects(
      h.request("/api/auth/client/telegram", { auth: false }),
      (e) => e.status === "configuration",
    );
    assert.equal(calls, 0);
  }
  assert.equal(configurationError("https://api.example.test", "max"), "");
});
test("successful empty orders are distinct from network/HTTP failures", async () => {
  const { api } = client(
    async () =>
      new Response("[]", {
        headers: { "X-Total-Count": "0", "X-Has-More": "false" },
      }),
  );
  assert.deepEqual(await api.orders({ limit: 20 }), {
    items: [],
    total: 0,
    hasMore: false,
  });
  for (const status of [401, 403, 404, 500, 503]) {
    const { api } = client(async () => new Response("{}", { status }));
    await assert.rejects(api.orders({ limit: 20 }), (e) => e.status === status);
  }
  await assert.rejects(
    client(async () => {
      throw new TypeError("network");
    }).api.orders({ limit: 20 }),
    (e) => e.status === 0,
  );
});
test("no pagination metadata means unknown, never guessed count or next page", async () => {
  const { api } = client(async () => new Response(JSON.stringify([{ id }])));
  const result = await api.orders({ limit: 1 });
  assert.equal(result.total, null);
  assert.equal(result.hasMore, null);
});
test("invalid payloads and empty successful mutation responses cannot report success", async () => {
  for (const body of ["null", "[]", "{}", "invalid"]) {
    const { api } = client(async () => new Response(body));
    await assert.rejects(api.profile());
    await assert.rejects(
      api.createRequest(id, { type: "contact_manager" }, id),
    );
    await assert.rejects(api.createLink());
  }
  const { api } = client(async () => new Response(null, { status: 204 }));
  await assert.rejects(api.createRequest(id, {}, id));
});
test("session reset discards pending old response even if transport ignores abort", async () => {
  let resolve;
  const { h, api } = client(() => new Promise((r) => (resolve = r)));
  const pending = api.orders({ limit: 20 });
  h.setSession(null);
  resolve(new Response(JSON.stringify([{ id }])));
  await assert.rejects(pending, (e) => e.name === "AbortError");
});
test("resource handles out-of-order completion, errors, and disposal", async () => {
  const scope = effectScope();
  let pending = [];
  const r = scope.run(() =>
    useResource(
      (signal) =>
        new Promise((resolve, reject) =>
          pending.push({ signal, resolve, reject }),
        ),
    ),
  );
  const a = r.load(),
    b = r.load();
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve(["new"]);
  await b;
  pending[0].resolve(["old"]);
  await a;
  assert.deepEqual(r.data.value, ["new"]);
  assert.equal(r.status.value, "success");
  const c = r.load();
  assert.equal(r.data.value, null);
  pending[2].reject(Object.assign(new Error("Нет доступа"), { status: 403 }));
  await c;
  assert.equal(r.status.value, 403);
  assert.equal(r.data.value, null);
  assert.equal(r.error.value, "Нет доступа");
  const d = r.load();
  scope.stop();
  assert.equal(pending[3].signal.aborted, true);
  pending[3].resolve(["late"]);
  await d;
  assert.equal(r.data.value, null);
});
test("unknown and malformed numeric/date fields do not produce fake values", () => {
  for (const v of [null, undefined, "", " ", "invalid", true, false, [], {}])
    assert.equal(money(v, "RUB"), "—");
  assert.equal(eventDate("invalid"), "—");
  assert.equal(dateRange("2026-02-30", null), "Срок уточняется");
  assert.equal(adaptOrder({ id }).items, undefined);
  assert.equal(adaptOrder({ id }).statusHistory, null);
  assert.throws(() => adaptOrder({ id, items: {} }));
});
test("production sources cannot import fixtures or contain legacy demo identity/product data", async () => {
  async function scan(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const url = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
      if (entry.isDirectory()) await scan(url);
      else if (/\.(vue|[cm]?js|ts)$/.test(entry.name)) {
        const s = await readFile(url, "utf8");
        assert.doesNotMatch(
          s,
          /services\/mock|tests\/(?:fixtures|browser)|(?:avito|catalog|chat|order|payment)-review\.html|unified-session|unified-commerce|demoStatus|fixture-phone|app\.isMock|_demo|DEMO0|Алексей|PlayStation|alexey_demo|Math\.random|localStorage\.clear|sessionStorage\.clear/,
          url.pathname,
        );
      }
    }
  }
  await scan(new URL("../app/", import.meta.url));
});

test("logout 204 remains acknowledged after immediate local clearing", async () => {
  let resolve; const {h, api} = client(() => new Promise(r => {resolve = r}));
  const pending = api.logout(); h.setSession(null);
  resolve(new Response(null, {status:204})); await pending;
  await assert.rejects(api.profile(), e => e.status === 401);
});
