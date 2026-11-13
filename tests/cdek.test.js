import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../app/services/api/client.ts";
import { createHttp } from "../app/services/api/http.ts";
import {
  canChangeDelivery,
  cdekWidgetOptions,
} from "../app/services/delivery.ts";
const id = "10000000-0000-4000-8000-000000000001";
test("delivery editing depends on confirmation state, not source or required-selection flag", () => {
  const order = {
    id,
    statusCode: "awaiting_confirmation",
    clientConfirmedAt: null,
    isCompleted: false,
  };
  for (const source of ["avito", "manual", null])
    for (const flag of [true, false])
      assert.equal(
        canChangeDelivery({
          ...order,
          source,
          requiresDeliverySelection: flag,
        }),
        true,
      );
  assert.equal(
    canChangeDelivery({ ...order, clientConfirmedAt: "2026-10-23" }),
    false,
  );
  assert.equal(canChangeDelivery({ ...order, isCompleted: true }), false);
  assert.equal(
    canChangeDelivery({ ...order, statusCode: "awaiting_payment" }),
    false,
  );
  assert.equal(canChangeDelivery(null), false);
});
test("widget uses public backend bridge, PVZ only, and forwards only office point code", () => {
  const config = {
    apiBaseUrl: "https://api.example.test",
    yandexMapsKey: "public-test-key",
  };
  const codes = [];
  const options = cdekWidgetOptions(
    config,
    "map-root",
    (code) => codes.push(code),
    () => {},
    "Казань",
  );
  assert.equal(
    options.servicePath,
    "https://api.example.test/api/shipping/cdek/widget",
  );
  assert.equal(options.from, "Москва");
  assert.equal(options.defaultLocation, "Казань");
  assert.equal(options.root, "map-root");
  assert.deepEqual(options.hideDeliveryOptions, { door: true });
  assert.deepEqual(options.forceFilters, { type: "PVZ" });
  assert.equal(options.headers, undefined);
  options.onChoose("door", {}, { code: "ignored" });
  options.onChoose(
    "office",
    { delivery_sum: 999 },
    { code: " MSK93 ", address: "untrusted" },
  );
  assert.deepEqual(codes, ["MSK93"]);
  assert.throws(() =>
    cdekWidgetOptions({ ...config, yandexMapsKey: "" }, "a", () => {}),
  );
  assert.throws(() =>
    cdekWidgetOptions(
      { ...config, apiBaseUrl: "http://api.test" },
      "a",
      () => {},
    ),
  );
});
test("pickup PUT sends bearer, exact revision and only pickupCode; GET independently resolves address", async () => {
  const calls = [];
  const http = createHttp({
    baseUrl: "https://api.example.test",
    fetcher: async (url, options) => {
      calls.push({ url, ...options });
      return new Response(
        JSON.stringify(
          options.method === "PUT"
            ? {
                id,
                revision: "9007199254740994",
                requiresDeliverySelection: false,
              }
            : {
                code: "MSK93",
                city: "Москва",
                address: "ул. Тестовая, 1",
                addressFull: "Москва, ул. Тестовая, 1",
                workTime: "10:00–20:00",
              },
        ),
      );
    },
  });
  http.setSession({ accessToken: "test-only", expiresAt: "2099-01-01" });
  const api = createApi(http);
  const result = await api.selectDelivery(id, {
    revision: "9007199254740993",
    method: "cdek_pickup",
    pickupCode: " MSK93 ",
    city: "ignore",
    address: "ignore",
    pickupName: "ignore",
  });
  assert.equal(result.revision, "9007199254740994");
  assert.deepEqual(JSON.parse(calls[0].body), {
    revision: "9007199254740993",
    method: "cdek_pickup",
    pickupCode: "MSK93",
  });
  const point = await api.pickupPoint("MSK93");
  assert.equal(point.city, "Москва");
  assert.equal(
    calls[1].url,
    "https://api.example.test/api/shipping/cdek/pickup-points/MSK93",
  );
  assert.equal(calls[1].method, "GET");
  for (const call of calls)
    assert.equal(call.headers.Authorization, "Bearer test-only");
  await assert.rejects(
    api.selectDelivery(id, {
      revision: 1,
      method: "cdek_pickup",
      pickupCode: "",
    }),
  );
});
test("CDEK errors propagate without retry or fake saved result; stale pickup response rejected", async () => {
  for (const status of [400, 404, 409, 429, 503]) {
    let calls = 0;
    const http = createHttp({
      baseUrl: "https://api.example.test",
      fetcher: async () => {
        calls++;
        return new Response(
          JSON.stringify({ errors: { pickupCode: ["unavailable"] } }),
          { status },
        );
      },
    });
    http.setSession({ accessToken: "test-only", expiresAt: "2099-01-01" });
    const api = createApi(http);
    await assert.rejects(
      api.selectDelivery(id, {
        revision: 3,
        method: "cdek_pickup",
        pickupCode: "MSK93",
      }),
      (e) => e.status === status && e.errors.pickupCode[0] === "unavailable",
    );
    assert.equal(calls, 1);
    await assert.rejects(api.pickupPoint("MSK93"), (e) => e.status === status);
  }
  const api = createApi({
    request: async () => ({
      data: { code: "OTHER", city: "Москва", address: "a", addressFull: "a" },
    }),
  });
  await assert.rejects(api.pickupPoint("MSK93"), (e) => e.status === 502);
});

test("mandatory delivery selection is independent from edit availability", async () => {
  const { requiresDeliveryChoice } = await import(
    "../app/services/delivery.ts"
  );
  assert.equal(
    requiresDeliveryChoice({ id, requiresDeliverySelection: false }),
    false,
  );
  assert.equal(
    requiresDeliveryChoice({
      id,
      requiresDeliverySelection: true,
      delivery: { pickupCode: "MSK1", address: "Адрес" },
    }),
    false,
  );
  for (const value of ["", "   ", null, 12])
    assert.equal(
      requiresDeliveryChoice({
        id,
        delivery: { pickupCode: value, address: value },
      }),
      true,
    );
  assert.equal(
    requiresDeliveryChoice({ id, clientConfirmedAt: "2026-10-27T08:00:00Z" }),
    false,
  );
});
