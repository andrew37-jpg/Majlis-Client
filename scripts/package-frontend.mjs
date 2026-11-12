// Includes untracked source files deliberately. Never reads .env or git object data.
import {
  mkdtemp,
  readdir,
  lstat,
  mkdir,
  copyFile,
  writeFile,
  rm,
  access,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("..", import.meta.url));
const output = process.argv[2];
if (!output || !output.endsWith(".zip"))
  throw Error(
    "Укажите полный путь нового ZIP: npm run package:frontend -- /absolute/path/majlis-frontend.zip",
  );
const dest = resolve(output);
try {
  await access(dest);
  throw Error("Выходной файл уже существует. Выберите новое имя.");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const temp = await mkdtemp(join(tmpdir(), "majlis-source-"));
const target = join(temp, "majlis-client");
const files = [];
const roots = [
  "app",
  "server",
  "deploy",
  "public",
  "scripts",
  "tests",
  "docs",
  "integrations",
  ".github",
];
const rootFiles = [
  "README.md",
  "WEBSTORM_START.md",
  "INTEGRATION_STATUS.md",
  "BACKEND_CONNECT.md",
  "BACKEND_HANDOFF.md",
  "API_GAPS.md",
  "VERIFICATION.md",
  "package.json",
  "package-lock.json",
  "nuxt.config.ts",
  "tsconfig.json",
  "tsconfig.server.json",
  "tsconfig.contracts.json",
  "openapi.json",
  "Dockerfile",
  ".dockerignore",
  ".gitignore",
  ".npmrc",
  ".nvmrc",
  ".prettierrc.json",
  "eslint.config.mjs",
  "playwright.config.ts",
  ".env.example",
  ".env.api.example",
];
const hasGit = await stat(join(root, ".git")).then(
  () => true,
  () => false,
);
const candidates = hasGit
  ? new Set(
      execFileSync(
        "git",
        ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        { cwd: root, encoding: "utf8" },
      ).split("\0"),
    )
  : new Set(
      JSON.parse(
        await readFile(join(root, "SOURCE_MANIFEST.json"), "utf8"),
      ).files.map((file) => file.path),
    );
function allowed(path) {
  if (!candidates.has(path)) return false;
  if (rootFiles.includes(path)) return true;

  const parts = path.split("/");
  return (
    roots.includes(parts[0]) &&
    parts.every(
      (part, i) => (i === 0 && part === ".github") || !part.startsWith("."),
    ) &&
    !parts.some((part) =>
      /^(?:node_modules|output|outputs|dist|build|cache|coverage|__pycache__|test-results|playwright-report)$/i.test(
        part,
      ),
    ) &&
    !/(?:^|[./_-])(?:env|credentials?|secrets?|private[-_]?key|id_rsa|id_ed25519)(?:[./_-]|$)/i.test(
      path,
    ) &&
    !/\.(?:db|sqlite3?|pem|key|pfx|p12|pyc)(?:[.-]|$)/i.test(path) &&
    /\.(?:vue|[cm]?[jt]s|json|css|scss|html|md|txt|sh|py|ya?ml|svg|webp|png|woff2)$/i.test(
      path,
    )
  );
}

async function copy(path) {
  const source = join(root, path);
  let stat;
  try {
    stat = await lstat(source);
  } catch (e) {
    if (e.code === "ENOENT") return;
    throw e;
  }
  if (stat.isSymbolicLink())
    throw Error("Symlink запрещён в пакете исходников: " + path);
  if (stat.isDirectory()) {
    for (const entry of await readdir(source)) {
      if (
        entry.startsWith(".") ||
        ["node_modules", ".output", ".nuxt", "output", "outputs"].includes(
          entry,
        )
      )
        continue;
      await copy(join(path, entry));
    }
  } else if (stat.isFile()) {
    if (!allowed(path)) return;
    if (
      path === ".npmrc" &&
      (await readFile(source, "utf8")).trim() !== "engine-strict=true"
    )
      throw Error(
        "Перед экспортом проверьте .npmrc: допускается только engine-strict=true.",
      );
    await mkdir(dirname(join(target, path)), { recursive: true });
    await copyFile(source, join(target, path));
    files.push({
      path: path.replaceAll("\\", "/"),
      sha256: createHash("sha256")
        .update(await readFile(source))
        .digest("hex"),
    });
  }
}
try {
  for (const path of [...roots, ...rootFiles]) await copy(path);
  for (const required of [
    "server/routes/api/[...path].ts",
    "server/routes/health/ready.get.ts",
    "deploy/deploy.py",
    "integrations/telegram-widget/publish.mjs",
    "integrations/telegram-widget/order-card.ts",
    ".prettierrc.json",
    ".npmrc",
    "playwright.config.ts",
    "eslint.config.mjs",
    "deploy/client.json",
    ".nvmrc",
    ".github/workflows/ci.yml",
  ]) {
    if (!files.some((file) => file.path === required))
      throw Error("В пакете отсутствует обязательный файл: " + required);
  }
  await writeFile(
    join(target, "SOURCE_MANIFEST.json"),
    JSON.stringify(
      {
        includesUntrackedSources: true,
        excludes: [
          ".env",
          ".git",
          "node_modules",
          "local databases, private keys and caches",
          "output",
          "outputs",
        ],
        files,
      },
      null,
      2,
    ) + "\n",
  );
  await mkdir(dirname(dest), { recursive: true });
  execFileSync("/usr/bin/zip", ["-qr", dest, "majlis-client"], { cwd: temp });
  console.log(dest);
  console.log(
    `Исходных файлов: ${files.length}; секреты окружения не включены. Это пакет рабочей папки, не Git commit.`,
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
