import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectContract } from "../app/services/api/feature-requirements.js";
import { createHttp } from "../app/services/api/http.js";
const contract = JSON.parse(
  readFileSync(new URL("../openapi.json", import.meta.url)),
);
test("published contract covers configured client operations", () => {
  const report = inspectContract(contract);
  assert.ok(Object.values(report.features).every((f) => f.supported));
  assert.equal(report.fullySpecified, false);
  assert.equal(report.features.catalog.supported, true);
  assert.ok(report.requiresPublishedContract.cart);
});
test("contract drift identifies missing payment operation", () => {
  const changed = structuredClone(contract);
  delete changed.paths["/api/client/orders/{id}/payment"].post;
  const report = inspectContract(changed);
  assert.equal(report.features.payment.supported, false);
  assert.deepEqual(report.features.payment.missing, [
    "POST /api/client/orders/{id}/payment",
  ]);
});
test("offline tunnel is reported as unavailable and does not clear session", async () => {
  let invalidated = false;
  const http = createHttp({
    baseUrl: "https://api.example.test",
    onUnauthorized: () => {
      invalidated = true;
    },
    fetcher: async () =>
      new Response("endpoint offline", {
        status: 404,
        headers: { "ngrok-error-code": "ERR_NGROK_3200" },
      }),
  });
  http.setSession({
    accessToken: "synthetic-token",
    expiresAt: "2099-01-01T00:00:00Z",
  });
  await assert.rejects(
    http.request("/api/client/orders"),
    (e) => e.status === 503 && e.code === "backend_unavailable",
  );
  assert.equal(invalidated, false);
});

test("shipping contract drift is not hidden by a passing orders contract", () => {
  const changed = structuredClone(contract);
  delete changed.paths["/api/shipping/cdek/widget"].post;
  const report = inspectContract(changed);
  assert.equal(report.features.shipping.supported, false);
  assert.equal(report.features.orders.supported, true);
});
