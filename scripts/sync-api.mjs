import { readFile, writeFile } from "node:fs/promises";
import { inspectContract } from "../app/services/api/feature-requirements.ts";
if (process.loadEnvFile)
  try {
    process.loadEnvFile();
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
const base = process.env.NUXT_PUBLIC_API_BASE_URL;
if (!base) throw Error("Укажите NUXT_PUBLIC_API_BASE_URL в локальном .env.");
const u = new URL(base);
if (
  u.protocol !== "https:" ||
  u.username ||
  u.password ||
  u.pathname !== "/" ||
  u.search ||
  u.hash
)
  throw Error("Нужен HTTPS origin API без реквизитов и /api.");
const r = await fetch(new URL("/openapi/client.json", u), {
  headers: { Accept: "application/json", "ngrok-skip-browser-warning": "1" },
  redirect: "error",
  signal: AbortSignal.timeout(15000),
});
if (!r.ok)
  throw Error(
    `OpenAPI недоступен: HTTP ${r.status}; ${r.headers.get("ngrok-error-code") || "проверьте endpoint"}. Сохранённый контракт не изменён.`,
  );
if (!r.headers.get("content-type")?.includes("json"))
  throw Error("Получен не JSON. Сохранённый контракт не изменён.");
const text = await r.text(),
  doc = JSON.parse(text),
  report = inspectContract(doc),
  old = JSON.parse(
    await readFile(new URL("../openapi.json", import.meta.url), "utf8"),
  );
console.log(
  "Документированных путей: " +
    Object.keys(doc.paths).length +
    "; ранее " +
    Object.keys(old.paths).length +
    ".",
);
console.log(JSON.stringify(report.features, null, 2));
if (process.argv.includes("--write")) {
  await writeFile(
    new URL("../openapi.json", import.meta.url),
    JSON.stringify(doc, null, 2) + "\n",
  );
  console.log(
    "openapi.json обновлён. Перегенерируйте типы и повторно проверьте неподключённые функции.",
  );
} else
  console.log(
    "Проверка без записи. Для принятия контракта: npm run api:sync -- --write",
  );
