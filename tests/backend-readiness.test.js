import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  checkBackend,
  preflightCases,
  corsPreflightOk,
} from "../scripts/lib/backend-readiness.mjs";
import { createHttp } from "../app/services/api/http.ts";
const base = "https://api.example.test",
  origin = "http://localhost:3001";
const contract = JSON.parse(
  fs.readFileSync(new URL("../openapi.json", import.meta.url)),
);
test("explicit ngrok opt-in works in production; default production sends no extra header", async () => {
  for (const enabled of [true, false]) {
    const http = createHttp({
      baseUrl: base,
      development: false,
      ngrokWarning: enabled,
      fetcher: async (u, o) => {
        assert.equal(
          o.headers["ngrok-skip-browser-warning"],
          enabled ? "1" : undefined,
        );
        return Response.json({});
      },
    });
    await http.request("/api/auth/me", { auth: false });
  }
});
test("preflights cover mutations/idempotency and use only published paths", () => {
  const cases = preflightCases("max", true);
  assert.ok(cases.some((c) => c.path === "/api/auth/client/max"));
  for (const path of ["/requests", "/chat/messages"]) {
    assert.ok(
      cases
        .find((c) => c.method === "POST" && c.path.endsWith(path))
        .headers.includes("idempotency-key"),
    );
  }
  assert.ok(
    cases.some((c) => c.method === "PUT" && c.path.endsWith("/delivery")),
  );
  assert.ok(
    cases.some((c) => c.method === "PUT" && c.path.endsWith("/chat/read")),
  );
  assert.equal(
    cases
      .find((c) => c.path === "/api/auth/logout")
      .headers.includes("content-type"),
    false,
  );
  assert.equal(
    cases.length,
    Object.entries(contract.paths).filter(([path]) => path !== "/api/client/order-statuses").map(([, operations]) => operations).reduce(
      (n, p) =>
        n +
        Object.keys(p).filter((m) =>
          ["get", "put", "post", "patch", "delete"].includes(m),
        ).length,
      0,
    ),
  );
});
test("readiness executes only GET/OPTIONS; passing preflight never claims live payment", async () => {
  const calls = [];
  const report = await checkBackend({
    base,
    origin,
    fetcher: async (url, o) => {
      calls.push(o.method || "GET");
      if (o.method === "OPTIONS")
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods":
              o.headers["Access-Control-Request-Method"],
            "Access-Control-Allow-Headers":
              o.headers["Access-Control-Request-Headers"],
          },
        });
      return new URL(url).pathname === "/openapi/client.json"
        ? Response.json(contract)
        : new Response(null, { status: 401 });
    },
  });
  assert.ok(calls.every((m) => ["GET", "OPTIONS"].includes(m)));
  assert.equal(report.knownOperationsPreflightReady, true);
  assert.equal(report.endToEndTested, false);
  assert.equal(report.paymentTested, false);
  assert.equal(report.authenticatedResponseHeadersTested, false);
});
test("wildcard headers cannot authorize Authorization; failed mutation CORS blocks readiness", async () => {
  const response = new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "PUT",
      "Access-Control-Allow-Headers": "*",
    },
  });
  assert.equal(
    corsPreflightOk(response, origin, "PUT", ["authorization"]),
    false,
  );
  const report = await checkBackend({
    base,
    origin,
    fetcher: async (url, o) => {
      if (o.method !== "OPTIONS")
        return new URL(url).pathname === "/openapi/client.json"
          ? Response.json(contract)
          : new Response(null, { status: 401 });
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods":
            o.headers["Access-Control-Request-Method"],
          "Access-Control-Allow-Headers": o.headers[
            "Access-Control-Request-Headers"
          ].replace("idempotency-key", ""),
        },
      });
    },
  });
  assert.equal(report.knownOperationsPreflightReady, false);
  assert.ok(
    report.preflights.some(
      (c) => c.headers.includes("idempotency-key") && !c.ok,
    ),
  );
});
test("offline tunnel is never reported as a passing CORS/contract check", async () => {
  const report = await checkBackend({
    base,
    origin,
    fetcher: async () =>
      new Response("offline", {
        status: 404,
        headers: { "ngrok-error-code": "ERR_NGROK_3200" },
      }),
  });
  assert.equal(report.apiReachable, false);
  assert.equal(report.publishedKnownContract, false);
  assert.equal(report.knownOperationsPreflightReady, false);
});

test("wildcard origin is compatible with credentialless fetch, but not cookie credentials", () => {
  const r = new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT",
      "Access-Control-Allow-Headers":
        "authorization,content-type,idempotency-key",
    },
  });
  assert.equal(
    corsPreflightOk(r, origin, "POST", ["authorization", "content-type"]),
    true,
  );
  assert.equal(
    corsPreflightOk(r, origin, "POST", ["authorization"], {
      credentials: "include",
    }),
    false,
  );
  const wrong = new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "https://another.example.test",
      "Access-Control-Allow-Methods": "GET",
      "Access-Control-Allow-Headers": "authorization",
    },
  });
  assert.equal(corsPreflightOk(wrong, origin, "GET", ["authorization"]), false);
});

test("shipping checks cover the public SDK bridge without disclosing buyer bearer", () => {
  const cases = preflightCases("telegram", true);
  const widget = cases.filter((c) => c.path === "/api/shipping/cdek/widget");
  assert.equal(widget.length, 2);
  assert.ok(widget.every((c) => !c.headers.includes("authorization")));
  assert.ok(
    widget.every((c) => !c.headers.includes("ngrok-skip-browser-warning")),
  );
  assert.ok(
    widget.find((c) => c.method === "POST").headers.includes("content-type"),
  );
  const point = cases.find(
    (c) => c.path === "/api/shipping/cdek/pickup-points/PREFLIGHT",
  );
  assert.ok(point.headers.includes("authorization"));
});

test("working wildcard preflights expose policy warning without claiming live E2E", async () => {
  const result = await checkBackend({
    base,
    origin,
    fetcher: async (url, o) => {
      if (o.method !== "OPTIONS")
        return new URL(url).pathname === "/openapi/client.json"
          ? Response.json(contract)
          : new Response(null, { status: 401 });
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods":
            o.headers["Access-Control-Request-Method"],
          "Access-Control-Allow-Headers":
            o.headers["Access-Control-Request-Headers"],
        },
      });
    },
  });
  assert.equal(result.knownOperationsPreflightReady, true);
  assert.equal(result.corsPolicyWarnings.length, 1);
  assert.equal(result.shippingIntegrationTested, false);
  assert.equal(result.endToEndTested, false);
});
