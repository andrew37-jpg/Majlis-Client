// Private one-shot job. Input must come from the trusted order service, never a Mini App request.
import { createSender, WidgetError } from "./sender.mjs";

process.umask(0o077);
let sender;
try {
  sender = createSender({
    token: process.env.MAJLIS_WIDGET_BOT_TOKEN,
    origin: process.env.MAJLIS_CLIENT_ORIGIN,
    database: process.env.MAJLIS_WIDGET_DB,
  });
  process.stdin.setEncoding("utf8");
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  console.log(await sender.publish(JSON.parse(input)));
} catch (error) {
  const code =
    error instanceof WidgetError
      ? error.code
      : error instanceof SyntaxError
        ? "INPUT"
        : "LOCAL";
  console.error("Widget delivery:", code);
  process.exitCode = {
    CONFIG: 2,
    INPUT: 3,
    REJECTED: 4,
    UNKNOWN: 5,
    PENDING: 6,
    LOCAL: 1,
  }[code];
} finally {
  sender?.close();
}
