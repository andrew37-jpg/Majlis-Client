// Private one-shot job. Input must come from the trusted order service, never a Mini App request.
import { createSender } from "./sender.mjs";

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
} catch {
  console.error("Widget delivery did not complete. Check configuration, input and reservation before retry.");
  process.exitCode = 1;
} finally {
  sender?.close();
}
