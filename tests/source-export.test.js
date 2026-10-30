import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

test('source ZIP includes runtime server/deploy files and omits local credentials', () => {
 const root = fileURLToPath(new URL('..', import.meta.url));
 const temp = mkdtempSync(join(tmpdir(), 'majlis-export-test-'));
 try {
  const archive = join(temp, 'source.zip');
  execFileSync(process.execPath, ['scripts/package-frontend.mjs', archive], {cwd:root});
  const manifest = JSON.parse(execFileSync('/usr/bin/unzip', ['-p', archive, 'majlis-client/SOURCE_MANIFEST.json'], {encoding:'utf8'}));
  const paths = new Map(manifest.files.map(file => [file.path, file.sha256]));
  const required = ['.nvmrc', '.github/workflows/ci.yml', 'nuxt.config.ts', 'package-lock.json'];
  for (const dir of ['server', 'deploy']) {
   for (const path of readdirSync(resolve(root, dir), {recursive:true,withFileTypes:true})) {
    if (path.isFile() && !String(path.parentPath || path.path).includes("__pycache__") && !/\.py[co]$/.test(path.name)) required.push(join(path.parentPath || path.path, path.name).slice(root.length));
   }
  }
  for (const path of required) {
   assert.ok(paths.has(path), `Missing ${path}`);
   const hash = createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
   assert.equal(paths.get(path), hash);
  }
  assert.equal(paths.has('.env'), false);
  assert.ok([...paths.keys()].every(path => !path.startsWith('node_modules/') && !path.startsWith('.git/')));
 } finally { rmSync(temp, {recursive:true,force:true}); }
});
