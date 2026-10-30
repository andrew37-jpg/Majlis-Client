import {
  configurationError,
  shouldSkipNgrokWarning,
} from "../../app/services/api/config.ts";
import {
  featureRequirements,
  inspectContract,
} from "../../app/services/api/feature-requirements.ts";

export function preflightCases(provider = "telegram", skipWarning = false) {
  if (!["telegram", "max"].includes(provider))
    throw Error("Неизвестный мессенджер.");
  return Object.values(featureRequirements)
    .flat()
    .map(([method, template]) => {
      const path = template
        .replace("{audience}", "client")
        .replace("{provider}", provider)
        .replaceAll("{id}", "00000000-0000-4000-8000-000000000001")
        .replaceAll("{code}", "PREFLIGHT");
      const headers = [];
      // SDK widget calls use the public bridge. Never send the buyer token to it.
      // Live GET validation confirms this route is reachable without bearer;
      // OpenAPI security currently contradicts its own description.
      const publicWidget = template === "/api/shipping/cdek/widget";
      if (!template.includes("{audience}") && !publicWidget)
        headers.push("authorization");
      // Match bodies actually sent by createApi, not HTTP method alone.
      if (
        ["put", "post"].includes(method) &&
        ![
          "/api/auth/logout",
          "/api/client/account-links",
          "/api/client/account-links/{id}/cancel",
        ].includes(template)
      )
        headers.push("content-type");
      if (method === "post" && /\/(requests|chat\/messages)$/.test(template))
        headers.push("idempotency-key");
      if (skipWarning && !publicWidget)
        headers.push("ngrok-skip-browser-warning");
      return { path, method: method.toUpperCase(), headers };
    });
}
export function corsPreflightOk(
  response,
  origin,
  method,
  headers,
  { credentials = "omit" } = {},
) {
  const credentialed = credentials === "include";
  const allowedOrigin = response.headers.get("access-control-allow-origin");
  const values = (name) =>
    (response.headers.get(name) || "").toLowerCase().split(/[,\s]+/);
  const methods = values("access-control-allow-methods");
  const allowed = values("access-control-allow-headers");
  return (
    response.ok &&
    !response.headers.get("ngrok-error-code") &&
    (allowedOrigin === origin || (!credentialed && allowedOrigin === "*")) &&
    (!credentialed ||
      response.headers.get("access-control-allow-credentials") === "true") &&
    (methods.includes(method.toLowerCase()) ||
      (!credentialed && methods.includes("*"))) &&
    headers.every(
      (h) =>
        allowed.includes(h) ||
        (!credentialed &&
          h.toLowerCase() !== "authorization" &&
          allowed.includes("*")),
    )
  );
}
export async function checkBackend({
  base,
  origin,
  provider = "telegram",
  skipWarning = false,
  fetcher = fetch,
  onProbe = () => {},
}) {
  const error = configurationError(base, provider);
  if (error) throw Error(error);
  const frontend = new URL(origin);
  if (
    !["http:", "https:"].includes(frontend.protocol) ||
    frontend.origin !== origin ||
    frontend.username ||
    frontend.password
  )
    throw Error("Нужен HTTP(S) frontend origin без пути и реквизитов.");
  async function probe(path, options = {}) {
    try {
      const response = await fetcher(new URL(path, base), {
        ...options,
        headers: {
          Accept: "application/json",
          ...(skipWarning ? { "ngrok-skip-browser-warning": "1" } : {}),
          Origin: origin,
          ...options.headers,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
      onProbe({
        path,
        method: options.method || "GET",
        status: response.status,
        tunnel: response.headers.get("ngrok-error-code"),
      });
      return response;
    } catch {
      onProbe({
        path,
        method: options.method || "GET",
        connectionFailed: true,
      });
      return null;
    }
  }
  const [docs, status, ...preflights] = await Promise.all([
    probe("/openapi/client.json"),
    probe("/api/client/orders/summary"),
    ...preflightCases(provider, skipWarning).map(async (c) => {
      const r = await probe(c.path, {
        method: "OPTIONS",
        headers: {
          "Access-Control-Request-Method": c.method,
          "Access-Control-Request-Headers": c.headers.join(", "),
        },
      });
      return {
        ...c,
        status: r?.status ?? null,
        allowOrigin: r?.headers.get("access-control-allow-origin") ?? null,
        explicitOriginPolicy:
          r?.headers.get("access-control-allow-origin") === origin,
        ok: !!r && corsPreflightOk(r, origin, c.method, c.headers),
      };
    }),
  ]);
  let contract = null;
  if (
    docs?.ok &&
    !docs.headers.get("ngrok-error-code") &&
    docs.headers.get("content-type")?.includes("json")
  ) {
    try {
      contract = inspectContract(await docs.json());
    } catch {
      /* Invalid published schema is not success. */
    }
  }
  const apiReachable =
    !!status &&
    !status.headers.get("ngrok-error-code") &&
    [200, 401, 403].includes(status.status);
  const publishedKnownContract =
    !!contract && Object.values(contract.features).every((f) => f.supported);
  return {
    frontendOrigin: origin,
    apiReachable,
    publishedKnownContract,
    preflights,
    knownOperationsPreflightReady:
      apiReachable && publishedKnownContract && preflights.every((c) => c.ok),
    // Browser compatibility and the documentation's stricter policy are separate.
    corsPolicyWarnings: preflights.some((c) => c.allowOrigin === "*")
      ? [
          "Сервер возвращает wildcard origin; OpenAPI требует явные FRONTEND_ALLOWED_ORIGINS. Согласуйте политику с backend.",
        ]
      : [],
    requiresPublishedContract: contract?.requiresPublishedContract || null,
    authenticatedResponseHeadersTested: false,
    shippingIntegrationTested: false,
    telegramLoginTested: false,
    paymentTested: false,
    endToEndTested: false,
  };
}
export { shouldSkipNgrokWarning };
