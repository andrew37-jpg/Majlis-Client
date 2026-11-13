// The API authenticates the bearer and applies the same order-access rules as the cabinet.
import { setTimeout as pause } from "node:timers/promises";
import { isId } from "../../app/services/api/params.ts";
import { createSender, WidgetError } from "./sender.mjs";

export class SyncError extends Error {
  constructor(status) {
    super("Cabinet widget sync unavailable");
    this.status = status;
  }
}

export function createCabinetSync({
  apiOrigin,
  openSender,
  transport = fetch,
  delay = pause,
}) {
  const active = new Map();
  const recent = new Map();
  let sender;
  async function read(bearer, path) {
    const response = await transport(new URL(path, apiOrigin), {
      headers: { Authorization: bearer, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok)
      throw new SyncError(
        [401, 403, 404].includes(response.status) ? response.status : 502,
      );
    return { data: await response.json(), headers: response.headers };
  }

  async function reconcile(chat, bearer) {
    const counts = { sent: 0, updated: 0, unchanged: 0, failed: 0 };
    const seen = new Set();
    let offset = 0;
    let lastWrite = 0;
    for (;;) {
      const { data, headers } = await read(
        bearer,
        "/api/client/orders?scope=all&limit=100&offset=" + offset,
      );
      if (!Array.isArray(data) || data.length > 100) throw new SyncError(502);
      const before = seen.size;
      for (const row of data) {
        if (!isId(row?.id)) throw new SyncError(502);
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        let order;
        try {
          ({ data: order } = await read(
            bearer,
            "/api/client/orders/" + row.id,
          ));
        } catch (e) {
          if (e instanceof SyncError && e.status === 404) continue;
          throw e;
        }
        const revision =
          typeof order?.revision === "string" && /^\d+$/.test(order.revision)
            ? Number(order.revision)
            : order?.revision;
        if (
          order?.id !== row.id ||
          !Number.isSafeInteger(revision) ||
          revision < 0
        )
          throw new SyncError(502);
        sender ??= openSender();
        // Pace only actual Telegram calls. Several unchanged orders incur no chat rate delay.
        try {
          const result = await sender.publish(
            { privateChatId: chat, order, revision },
            async () => {
              const wait = lastWrite + 1100 - Date.now();
              if (wait > 0) await delay(wait);
              lastWrite = Date.now();
            },
          );
          counts[result]++;
        } catch (e) {
          if (!(e instanceof WidgetError) || e.code === "CONFIG") throw e;
          if (e.status === 403) throw new SyncError(403);
          if (e.status === 429) throw new SyncError(429);
          counts.failed++;
        }
      }
      offset += data.length;
      const more = headers.get("x-has-more");
      if (more === "false" || (more !== "true" && data.length < 100)) break;
      if (seen.size === before) throw new SyncError(502);
    }
    return counts;
  }

  return async function sync(bearer) {
    if (
      typeof bearer !== "string" ||
      !/^Bearer [^\s,]+$/i.test(bearer) ||
      bearer.length > 16384
    )
      throw new SyncError(401);
    const { data: me } = await read(bearer, "/api/auth/me");
    const externalId = me?.providerUserId;
    const chat =
      typeof externalId === "number" ||
      (typeof externalId === "string" && /^[1-9]\d*$/.test(externalId))
        ? Number(externalId)
        : NaN;
    if (
      !isId(me?.id) ||
      me.audience !== "client" ||
      me.provider !== "telegram" ||
      me.botKey !== "telegram_client" ||
      !Number.isSafeInteger(chat) ||
      chat <= 0
    )
      throw new SyncError(403);
    const key = chat + ":" + me.id;
    const now = Date.now();
    const cached = recent.get(key);
    if (cached && cached.expires > now) return cached.result;
    if (active.has(key)) return active.get(key);
    if (active.size >= 32) throw new SyncError(429);
    const job = reconcile(chat, bearer)
      .then((result) => {
        if (!result.failed) {
          if (recent.size >= 2000) recent.delete(recent.keys().next().value);
          recent.set(key, { expires: Date.now() + 15000, result });
        }
        return result;
      })
      .finally(() => active.delete(key));
    active.set(key, job);
    return job;
  };
}

let runtime;
export function syncCabinet(bearer) {
  const {
    MAJLIS_WIDGET_API_ORIGIN: apiOrigin,
    MAJLIS_WIDGET_BOT_TOKEN: token,
    MAJLIS_CLIENT_ORIGIN: origin,
    MAJLIS_WIDGET_DB: database,
  } = process.env;
  if (!apiOrigin || !token || !database || !origin) throw new SyncError(503);
  runtime ??= createCabinetSync({
    apiOrigin,
    openSender: () => createSender({ token, origin, database }),
  });
  return runtime(bearer);
}
