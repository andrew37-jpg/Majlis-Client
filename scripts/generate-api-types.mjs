import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const raw = await readFile(new URL("../openapi.json", import.meta.url), "utf8");
const doc = JSON.parse(raw);
const schemas = doc.components?.schemas;
if (!schemas || !doc.paths)
  throw Error("OpenAPI: отсутствуют paths/components.schemas");
const name = (s) => s.replace(/[^A-Za-z0-9_$]/g, "_");
function type(s = {}) {
  if (s.$ref) return name(s.$ref.split("/").at(-1));
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ");
  for (const k of ["oneOf", "anyOf"])
    if (s[k]) return s[k].map(type).join(" | ");
  if (s.allOf) return s.allOf.map((x) => "(" + type(x) + ")").join(" & ");
  if (Array.isArray(s.type))
    return s.type.map((t) => type({ ...s, type: t })).join(" | ");
  if (s.type === "null") return "null";
  if (s.type === "string") return "string";
  if (s.type === "integer" || s.type === "number") return "number";
  if (s.type === "boolean") return "boolean";
  if (s.type === "array") return "(" + type(s.items) + ")[]";
  if (s.type === "object" || s.properties) {
    const fields = Object.entries(s.properties || {}).map(
      ([k, v]) =>
        JSON.stringify(k) +
        (s.required?.includes(k) ? "" : "?") +
        ": " +
        type(v) +
        ";",
    );
    if (s.additionalProperties)
      fields.push(
        "[key: string]: " +
          (s.additionalProperties === true
            ? "unknown"
            : type(s.additionalProperties)) +
          ";",
      );
    return fields.length
      ? "{ " + fields.join(" ") + " }"
      : "Record<string, unknown>";
  }
  return "unknown";
}
let out =
  "// Generated from openapi.json. Do not edit by hand.\n// Contract SHA-256: " +
  createHash("sha256").update(raw).digest("hex") +
  "\n\n";
for (const [k, s] of Object.entries(schemas))
  out += "export type " + name(k) + " = " + type(s) + ";\n";
out +=
  "\nexport type DocumentedApiPath = " +
  Object.keys(doc.paths).map(JSON.stringify).join(" | ") +
  ";\n";
await mkdir(new URL("../app/types/", import.meta.url), { recursive: true });
await writeFile(new URL("../app/types/api.d.ts", import.meta.url), out);
console.log(
  "Generated " + Object.keys(schemas).length + " DTO types from saved OpenAPI.",
);
