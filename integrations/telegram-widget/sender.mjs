import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { orderCardData, orderWidgetMessage } from "./order-card.ts";

export class WidgetError extends Error {
  constructor(code, message, status = undefined) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const html = readFileSync(new URL("./order.html", import.meta.url), "utf8");

// One trusted server process submits one authoritative snapshot at a time.
// A reservation survives restarts, including a lost answer to sendWidget.
/**
 * @param {{
 *   token: string,
 *   origin: string,
 *   database: string,
 *   transport?: (url: string, init: RequestInit & {body: string}) => Promise<Pick<Response, "ok" | "status" | "json">>
 * }} options
 */
export function createSender({ token, origin, database, transport = fetch }) {
  const botId = /^(\d+):[\w-]+$/.exec(token)?.[1];
  if (!botId || !database)
    throw new WidgetError(
      "CONFIG",
      "Configure bot token and private database path",
    );
  const db = new DatabaseSync(database);
  db.exec("PRAGMA busy_timeout=5000");
  db.exec(schema);
  async function publish({ privateChatId, order, revision, fulfillment }, beforeSend = () => {}) {
    if (
      !Number.isSafeInteger(privateChatId) ||
      privateChatId <= 0 ||
      typeof order?.id !== "string"
    ) {
      throw new WidgetError(
        "INPUT",
        "A verified private chat and order are required",
      );
    }
    let data, send;
    try {
      data = orderCardData(order, revision, fulfillment);
      send = orderWidgetMessage(privateChatId, origin, order.id, html, data);
    } catch {
      throw new WidgetError("INPUT", "Invalid order widget input");
    }
    const key = [botId, privateChatId, order.id];
    db.exec("BEGIN IMMEDIATE");
    let row;
    try {
      db.prepare(
        "INSERT OR IGNORE INTO order_widgets(bot,chat,order_id) VALUES(?,?,?)",
      ).run(...key);
      row = db
        .prepare(
          "SELECT * FROM order_widgets WHERE bot=? AND chat=? AND order_id=?",
        )
        .get(...key);
      if (revision > row.revision && row.pending === null) {
        db.prepare(
          "UPDATE order_widgets SET pending=? WHERE bot=? AND chat=? AND order_id=?",
        ).run(revision, ...key);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    if (revision <= row.revision) return "unchanged";
    if (row.pending !== null)
      throw new WidgetError(
        "PENDING",
        "Previous delivery pending; reconcile before retry",
      );

    const method = row.message ? "editMessageWidgetData" : "sendWidget";
    const payload = row.message
      ? { chat_id: privateChatId, message_id: row.message, chat_data: data }
      : send;
    // Never retry an ambiguous delivery automatically. Telegram has no client send id.
    let response, result;
    try {
      await beforeSend();
      response = await transport(
        "https://api.telegram.org/bot" + token + "/" + method,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15000),
          redirect: "error",
        },
      );
      result = await response.json();
    } catch {
      throw new WidgetError(
        "UNKNOWN",
        "Unknown delivery result; reconcile before retry",
      );
    }
    if (!response.ok || result?.ok !== true) {
      if (
        result?.ok === false &&
        response.status >= 400 &&
        response.status < 500
      ) {
        db.prepare(
          "UPDATE order_widgets SET pending=NULL WHERE bot=? AND chat=? AND order_id=?",
        ).run(...key);
        throw new WidgetError(
          "REJECTED",
          "Telegram rejected " + method + " (HTTP " + response.status + ")",
          response.status,
        );
      }
      throw new WidgetError(
        "UNKNOWN",
        "Unknown Telegram response; reconcile before retry",
      );
    }
    const message = row.message ?? result.result?.message_id;
    if (!Number.isSafeInteger(message) || message <= 0)
      throw new WidgetError("UNKNOWN", "Missing Telegram message id");
    db.prepare(
      "UPDATE order_widgets SET pending=NULL, revision=?, message=? WHERE bot=? AND chat=? AND order_id=?",
    ).run(revision, message, ...key);
    return row.message ? "updated" : "sent";
  }
  return { publish, close: () => db.close() };
}
