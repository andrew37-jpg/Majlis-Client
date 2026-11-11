import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { orderCardData, orderWidgetMessage } from "./order-card.ts";

const html = readFileSync(new URL("./order.html", import.meta.url), "utf8");

// One trusted server process submits one authoritative snapshot at a time.
// A reservation survives restarts, including a lost answer to sendWidget.
export function createSender({ token, origin, database, transport = fetch }) {
  const botId = /^(\d+):[\w-]+$/.exec(token)?.[1];
  if (!botId || !database) throw new Error("Configure bot token and private database path");
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS order_widgets (
      bot TEXT NOT NULL, chat INTEGER NOT NULL, order_id TEXT NOT NULL,
      message INTEGER, revision INTEGER NOT NULL DEFAULT -1, pending INTEGER,
      PRIMARY KEY (bot, chat, order_id)
    )`);
  async function publish({ privateChatId, order, revision, fulfillment }) {
    if (!Number.isSafeInteger(privateChatId) || privateChatId <= 0 || typeof order?.id !== "string") {
      throw new Error("A verified private chat and order are required");
    }
    const data = orderCardData(order, revision, fulfillment);
    const send = orderWidgetMessage(privateChatId, origin, order.id, html, data);
    const key = [botId, privateChatId, order.id];
    db.exec("BEGIN IMMEDIATE");
    let row;
    try {
      db.prepare("INSERT OR IGNORE INTO order_widgets(bot,chat,order_id) VALUES(?,?,?)").run(...key);
      row = db.prepare("SELECT * FROM order_widgets WHERE bot=? AND chat=? AND order_id=?").get(...key);
      if (revision <= row.revision) {
        db.exec("COMMIT");
        return "unchanged";
      }
      if (row.pending !== null) throw new Error("Previous delivery pending; reconcile before retry");
      db.prepare("UPDATE order_widgets SET pending=? WHERE bot=? AND chat=? AND order_id=?").run(revision, ...key);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    const method = row.message ? "editMessageWidgetData" : "sendWidget";
    const payload = row.message ? { chat_id: privateChatId, message_id: row.message, chat_data: data } : send;
    // Never retry an ambiguous delivery automatically. Telegram has no client send id.
    const response = await transport("https://api.telegram.org/bot" + token + "/" + method, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(15000), redirect: "error",
    });
    const result = await response.json();
    if (!response.ok || result?.ok !== true) {
      if (result?.ok === false && response.status >= 400 && response.status < 500) {
        db.prepare("UPDATE order_widgets SET pending=NULL WHERE bot=? AND chat=? AND order_id=?").run(...key);
      }
      throw new Error("Telegram rejected " + method + " (HTTP " + response.status + ")");
    }
    const message = row.message ?? result.result?.message_id;
    if (!Number.isSafeInteger(message) || message <= 0) throw new Error("Missing Telegram message id");
    db.prepare("UPDATE order_widgets SET pending=NULL, revision=?, message=? WHERE bot=? AND chat=? AND order_id=?")
      .run(revision, message, ...key);
    return row.message ? "updated" : "sent";
  }
  return { publish, close: () => db.close() };
}
