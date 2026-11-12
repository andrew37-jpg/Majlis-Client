import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

test("source ZIP includes runtime server/deploy files and omits local credentials", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const temp = mkdtempSync(join(tmpdir(), "majlis-export-test-"));
  try {
    const archive = join(temp, "source.zip");
    execFileSync(process.execPath, ["scripts/package-frontend.mjs", archive], {
      cwd: root,
    });
    const manifest = JSON.parse(
      execFileSync(
        "/usr/bin/unzip",
        ["-p", archive, "majlis-client/SOURCE_MANIFEST.json"],
        { encoding: "utf8" },
      ),
    );
    const paths = new Map(
      manifest.files.map((file) => [file.path, file.sha256]),
    );
    const required = [
      ".nvmrc",
      ".github/workflows/ci.yml",
      "nuxt.config.ts",
      "package-lock.json",
      "server/routes/api/[...path].ts",
      "server/routes/health/ready.get.ts",
      "deploy/client.json",
      "deploy/deploy.py",
      "integrations/telegram-widget/publish.mjs",
      "integrations/telegram-widget/order.html",
      "integrations/telegram-widget/order-card.ts",
    ];
    for (const path of required) {
      assert.ok(paths.has(path), `Missing ${path}`);
      const hash = createHash("sha256")
        .update(readFileSync(resolve(root, path)))
        .digest("hex");
      assert.equal(paths.get(path), hash);
    }
    assert.equal(paths.has(".env"), false);
    assert.ok(
      [...paths.keys()].every(
        (path) =>
          !path.startsWith("node_modules/") && !path.startsWith(".git/"),
      ),
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("export filters nested private files and includes allowed untracked source", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const temp = mkdtempSync(join(tmpdir(), "majlis-export-policy-"));
  try {
    const seed = join(temp, "seed.zip"),
      archive = join(temp, "checked.zip");
    execFileSync(process.execPath, ["scripts/package-frontend.mjs", seed], {
      cwd: root,
    });
    execFileSync("unzip", ["-q", seed, "-d", temp]);
    const cwd = join(temp, "majlis-client");
    execFileSync("git", ["init", "-q"], { cwd });
    for (const name of [
      "deploy/deployment.env",
      "deploy/local.db",
      "deploy/cache.pyc",
      "app/local.pem",
      "app/new-source.ts",
    ])
      writeFileSync(join(cwd, name), "");
    // A private file may have been staged by mistake. It must still stay out of the archive.
    execFileSync(
      "git",
      ["add", "-f", "--", "deploy/deployment.env", "app/local.pem"],
      { cwd },
    );
    execFileSync(process.execPath, ["scripts/package-frontend.mjs", archive], {
      cwd,
    });
    const paths = execFileSync("unzip", ["-Z1", archive], {
      encoding: "utf8",
    }).split("\n");
    for (const name of [
      "deploy/deployment.env",
      "deploy/local.db",
      "deploy/cache.pyc",
      "app/local.pem",
    ])
      assert.ok(!paths.includes("majlis-client/" + name));
    for (const name of [
      "app/new-source.ts",
      ".npmrc",
      ".prettierrc.json",
      "eslint.config.mjs",
      "playwright.config.ts",
      "integrations/telegram-widget/sender.mjs",
    ])
      assert.ok(paths.includes("majlis-client/" + name));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
