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
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, relative, dirname } from "node:path";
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
  for (const path of [
    "app",
    "server",
    "deploy",
    "public",
    "scripts",
    "tests",
    "docs",
    "package.json",
    "package-lock.json",
    "nuxt.config.ts",
    "tsconfig.json",
    "tsconfig.server.json",
    "tsconfig.contracts.json",
    "openapi.json",
    "README.md",
    "WEBSTORM_START.md",
    "INTEGRATION_STATUS.md",
    "Dockerfile",
    ".dockerignore",
    ".gitignore",
    ".github",
    ".env.example",
    ".nvmrc",
  ])
    await copy(path);
  for (const required of [
    "server/routes/api/[...path].ts",
    "server/routes/health/ready.get.ts",
    "deploy/deploy.py",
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
          "design",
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
