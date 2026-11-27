import {
  createError,
  defineEventHandler,
  getRequestHeader,
  setResponseHeader,
} from "h3";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { useRuntimeConfig } from "#imports";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (String(useRuntimeConfig(event).public.orderWidgetEnabled) !== "true")
    throw createError({ statusCode: 404 });
  const bearer = getRequestHeader(event, "authorization");
  if (!bearer || !/^Bearer [^\s,]+$/i.test(bearer))
    throw createError({ statusCode: 401 });
  if (
    getRequestHeader(event, "transfer-encoding") ||
    Number(getRequestHeader(event, "content-length") || 0) !== 0
  )
    throw createError({ statusCode: 400 });
  try {
    // Keep SQLite, the HTML template and the sender together in the runtime image.
    const moduleUrl = pathToFileURL(
      resolve("integrations/telegram-widget/cabinet.mjs"),
    ).href;
    const { syncCabinet } = await import(/* @vite-ignore */ moduleUrl);
    return await syncCabinet(bearer);
  } catch (e) {
    const status =
      e && typeof e === "object" && "status" in e ? Number(e.status) : 503;
    throw createError({
      statusCode: [401, 403, 429, 502, 503].includes(status) ? status : 503,
      statusMessage: "Widget synchronization unavailable",
    });
  }
});
