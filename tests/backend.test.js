import { clientSession } from "./fixtures/session.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readInitData } from "../app/integrations/messenger.ts";
import { createHttp } from "../app/services/api/http.ts";
import { createApi } from "../app/services/api/client.ts";
for (const provider of ["telegram", "max"]) {
  test(`${provider}: raw SDK data -> login -> bearer profile`, async () => {
    const raw = "user=%7B%22id%22%3A123%7D&hash=a%2Bb%3D";
    const scope = {
      Telegram: { WebApp: { initData: raw } },
      WebApp: { initData: raw },
    };
    const calls = [];
    const http = createHttp({
      baseUrl: "https://api.example.test",
      fetcher: async (url, options) => {
        calls.push({ url, options });
        return new Response(
          JSON.stringify(
            url.includes("/auth/")
              ? {
                  ...clientSession(provider),
                  accessToken: "synthetic-token",
                  expiresAt: "2099-01-01T00:00:00Z",
                }
              : { user: { ...clientSession(provider).user, audience: "client", botKey: null }, accounts: [] },
          ),
        );
      },
    });
    const api = createApi(http, provider);
    await api.login(readInitData(provider, scope));
    await api.profile();
    assert.equal(
      calls[0].url,
      `https://api.example.test/api/auth/client/${provider}`,
    );
    assert.deepEqual(JSON.parse(calls[0].options.body), { initData: raw });
    assert.equal(calls[0].options.headers.Authorization, undefined);
    assert.equal(
      calls[1].options.headers.Authorization,
      "Bearer synthetic-token",
    );
  });
}
test("no SDK or unsafe-only data cannot authenticate; provider cannot be injected", () => {
  assert.throws(() =>
    readInitData("telegram", {
      Telegram: { WebApp: { initDataUnsafe: { id: 1 } } },
    }),
  );
  assert.throws(() =>
    readInitData("max", {
      Telegram: { WebApp: { initData: "other-provider" } },
    }),
  );
  assert.throws(() => createApi({}, "../manager"));
});
test("malformed login sessions are rejected and cleared", async () => {
  for (const s of [
    { ...clientSession(), user: null },
    { ...clientSession(), audience: "manager" },
    { accessToken: "x" },
    { expiresAt: "2099-01-01" },
    { accessToken: "x", expiresAt: "2000-01-01" },
    null,
  ]) {
    let calls = 0;
    const http = createHttp({
      baseUrl: "https://api.example.test",
      fetcher: async () => {
        calls++;
        return new Response(JSON.stringify(s));
      },
    });
    const api = createApi(http);
    await assert.rejects(api.login("raw=signed"));
    await assert.rejects(api.profile(), (e) => e.status === 401);
    assert.equal(calls, 1);
  }
});
test("failed logout clears local bearer session", async () => {
  let calls = 0;
  const http = createHttp({
    baseUrl: "https://api.example.test",
    fetcher: async () => {
      calls++;
      return new Response("{}", { status: 503 });
    },
  });
  http.setSession({ accessToken: "x", expiresAt: "2099-01-01" });
  const api = createApi(http);
  await assert.rejects(api.logout());
  await assert.rejects(api.profile(), (e) => e.status === 401);
  assert.equal(calls, 1);
});
