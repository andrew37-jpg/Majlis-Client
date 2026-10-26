// Read-only: GET public documentation/status and OPTIONS only. Never login or mutate data.
import { existsSync } from "node:fs";
import {
  checkBackend,
  shouldSkipNgrokWarning,
} from "./lib/backend-readiness.mjs";
if (existsSync(".env")) process.loadEnvFile(".env");
try {
  const base = process.env.NUXT_PUBLIC_API_BASE_URL;
  const result = await checkBackend({
    base,
    origin: process.argv[2] || "http://localhost:3001",
    provider: process.env.NUXT_PUBLIC_MESSENGER || "telegram",
    skipWarning: shouldSkipNgrokWarning(base, {
      development: process.env.NODE_ENV !== "production",
      ngrokWarning: process.env.NUXT_PUBLIC_NGROK_SKIP_WARNING === "true",
    }),
    onProbe: (r) =>
      console.log(
        `${r.method} ${r.path}: ${r.connectionFailed ? "соединение не установлено" : "HTTP " + r.status + (r.tunnel ? " · " + r.tunnel : "")}`,
      ),
  });
  console.log(JSON.stringify(result, null, 2));
  console.log(
    "Только доступность и preflight известных операций, включая shipping. Это не проверка авторизации, ответов СДЭК, сохранения, платежа или E2E. corsPolicyWarnings отдельно отражает расхождение с документацией. См. docs/LIVE_ACCEPTANCE.md.",
  );
  process.exitCode = result.knownOperationsPreflightReady ? 0 : 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
