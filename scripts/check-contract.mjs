import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { inspectContract } from "../app/services/api/feature-requirements.js";
const raw = await readFile(new URL("../openapi.json", import.meta.url), "utf8");
const doc = JSON.parse(raw),
  report = {
    source: "openapi.json",
    sha256: createHash("sha256").update(raw).digest("hex"),
    ...inspectContract(doc),
  };
await mkdir(new URL("../docs/generated/", import.meta.url), {
  recursive: true,
});
await writeFile(
  new URL("../docs/generated/api-coverage.json", import.meta.url),
  JSON.stringify(report, null, 2) + "\n",
);
for (const [k, v] of Object.entries(report.features))
  console.log(
    `${v.supported ? "OK" : "MISSING"} ${k}${v.missing.length ? ": " + v.missing.join(", ") : ""}`,
  );
console.log(
  "Отсутствующие контракты полного сценария: " +
    Object.keys(report.requiresPublishedContract).join(", "),
);
console.log(
  "Это проверка локального контракта, не доступности сервера и не всей схемы backend.",
);
if (Object.values(report.features).some((v) => !v.supported))
  process.exitCode = 1;
