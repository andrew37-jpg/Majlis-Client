import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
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
      ".run/MAJLIS Nuxt.run.xml",
      ".run/MAJLIS API.run.xml",
      ".run/MAJLIS Verify.run.xml",
      "BROWSER_AUTH.md",
      "docs/archive/README.md",
      "nuxt.config.ts",
      "package-lock.json",
      "server/routes/api/[...path].ts",
      "server/routes/health/ready.get.ts",
      "deploy/client.json",
      "deploy/deploy.py",
      "integrations/telegram-widget/publish.mjs",
      "integrations/telegram-widget/order.html",
      "integrations/telegram-widget/order-card.ts",
      "integrations/telegram-widget/schema.sql",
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

test("a folder without .git exports current sources and can be repackaged", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const temp = mkdtempSync(join(tmpdir(), "majlis-no-git-"));
  const pack = (cwd, name) => {
    const zip = join(temp, name + ".zip");
    execFileSync(process.execPath, ["scripts/package-frontend.mjs", zip], {
      cwd,
    });
    const files = JSON.parse(
      execFileSync("unzip", ["-p", zip, "majlis-client/SOURCE_MANIFEST.json"], {
        encoding: "utf8",
      }),
    ).files;
    return { zip, files };
  };
  try {
    const seed = pack(root, "seed");
    execFileSync("unzip", ["-q", seed.zip, "-d", temp]);
    const cwd = join(temp, "majlis-client");
    const manifest = join(cwd, "SOURCE_MANIFEST.json");
    rmSync(manifest);
    assert.deepEqual(pack(cwd, "without-manifest").files, seed.files);

    writeFileSync(
      manifest,
      JSON.stringify({ files: [{ path: "obsolete.ts" }] }),
    );
    writeFileSync(join(cwd, "app/new-source.ts"), "export const value = 1;\n");
    writeFileSync(join(cwd, "app/.gitignore"), "scratch.json\n");
    writeFileSync(join(cwd, "app/scratch.json"), "{}");
    writeFileSync(join(cwd, ".env"), "EXAMPLE=fixture\n");
    const updated = pack(cwd, "updated");
    assert.deepEqual(
      updated.files.filter((f) => f.path !== "app/new-source.ts"),
      seed.files,
    );
    assert.equal(
      updated.files.find((f) => f.path === "app/new-source.ts")?.sha256,
      createHash("sha256").update("export const value = 1;\n").digest("hex"),
    );
    const entries = execFileSync("unzip", ["-Z1", updated.zip], {
      encoding: "utf8",
    }).split("\n");
    for (const path of [".env", "app/scratch.json", "obsolete.ts"])
      assert.ok(!entries.includes("majlis-client/" + path));
    assert.equal(existsSync(join(cwd, ".git")), false);
    const unpacked = join(temp, "unpacked");
    execFileSync("unzip", ["-q", updated.zip, "-d", unpacked]);
    assert.deepEqual(
      pack(join(unpacked, "majlis-client"), "repacked").files,
      updated.files,
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
