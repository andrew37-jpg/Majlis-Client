import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
const tests = readdirSync("tests")
  .filter((s) => s.endsWith(".test.js"))
  .map((s) => "tests/" + s);
for (const args of [
  ["scripts/generate-api-types.mjs"],
  ["scripts/check-contract.mjs"],
  ["node_modules/typescript/bin/tsc", "--project", "tsconfig.contracts.json"],
  ["--test", ...tests],
  ["scripts/nuxt.mjs", "build"],
]) {
  const r = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: process.env,
  });
  if (r.status !== 0) process.exit(r.status || 1);
}
console.log(
  "Локальные проверки прошли. Для live-приёмки: npm run check:backend и вход через Telegram с реальным тестовым заказом.",
);
