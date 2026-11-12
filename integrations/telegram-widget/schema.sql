CREATE TABLE IF NOT EXISTS order_widgets (
  bot TEXT NOT NULL,
  chat INTEGER NOT NULL,
  order_id TEXT NOT NULL,
  message INTEGER,
  revision INTEGER NOT NULL DEFAULT -1,
  pending INTEGER,
  PRIMARY KEY (bot, chat, order_id)
);
