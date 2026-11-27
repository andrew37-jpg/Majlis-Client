import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const sha = 'a'.repeat(40);
const image = `ghcr.io/korytovaf/majlis.client@sha256:${'b'.repeat(64)}`;

// These are offline command doubles. No SSH connection or Portainer write is made.
function runDeployment(overrides = {}) {
  const temporary = mkdtempSync(join(tmpdir(), 'majlis-actions-test-'));
  const bin = join(temporary, 'bin');
  const scratch = join(temporary, 'scratch');
  const log = join(temporary, 'calls.jsonl');
  mkdirSync(bin);
  mkdirSync(scratch);
  writeFileSync(join(bin, 'git'), `#!/usr/bin/env bash
set -euo pipefail
[[ "$*" == 'ls-remote origin refs/heads/dev' ]]
printf '%s\\trefs/heads/dev\\n' "$FAKE_HEAD"
`, { mode: 0o755 });
  writeFileSync(join(bin, 'ssh'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const key = args[args.indexOf('-i') + 1];
const hosts = args.find(x => x.startsWith('UserKnownHostsFile=')).slice('UserKnownHostsFile='.length);
const command = args.at(-1);
const record = {
  command, key,
  protectedFiles: [key, hosts].every(p => (fs.statSync(p).mode & 0o777) === 0o600),
  keyMatches: fs.readFileSync(key, 'utf8') === 'dummy-private-key\\nsecond-line\\n',
  hostsMatch: fs.readFileSync(hosts, 'utf8') === 'dummy-known-host\\n',
  strictHostCheck: args.includes('StrictHostKeyChecking=yes'),
  inheritedKey: Object.hasOwn(process.env, 'SSH_PRIVATE_KEY'),
};
if (process.env.FAIL_SSH === 'true') {
  fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify(record) + '\\n');
  process.exit(7);
}
let input = '';
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
  if (command.startsWith('python3 ')) record.tokenMatches = input === 'dummy-portainer-token';
  fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify(record) + '\\n');
});
`, { mode: 0o755 });
  try {
    const result = spawnSync('bash', ['scripts/ci-deploy-staging.sh'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 15000,
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        TMPDIR: scratch,
        MOCK_LOG: log,
        FAKE_HEAD: sha,
        GITHUB_REF: 'refs/heads/dev',
        GITHUB_EVENT_NAME: 'push',
        GITHUB_SHA: sha,
        GITHUB_RUN_ID: '1234',
        GITHUB_RUN_NUMBER: '12',
        GITHUB_RUN_ATTEMPT: '2',
        STAGING_HOST: 'staging.example.test',
        STAGING_USER: 'deploy',
        STAGING_ROOT: '/opt/majlis',
        STAGING_SSH_PORT: '22',
        SSH_PRIVATE_KEY: 'dummy-private-key\r\nsecond-line',
        SSH_KNOWN_HOSTS: 'dummy-known-host',
        PORTAINER_API_KEY: 'dummy-portainer-token',
        CLIENT_IMAGE: image,
        ...overrides,
      },
    });
    const calls = existsSync(log)
      ? readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line))
      : [];
    return { ...result, calls, credentialsRemoved: calls.every(call => !existsSync(call.key)) };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

test('staging rejects pull requests and branches other than dev before SSH', () => {
  for (const overrides of [
    { GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_EVENT_NAME: 'pull_request_target' },
  ]) {
    const result = runDeployment(overrides);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.calls.length, 0);
  }
});

test('staging skips an outdated dev commit without connecting to the server', () => {
  const result = runDeployment({ FAKE_HEAD: 'c'.repeat(40) });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Skipping deployment/);
  assert.equal(result.calls.length, 0);
});

test('staging converts Actions secrets to protected files and deploys the exact digest', () => {
  const result = runDeployment({ GITHUB_EVENT_NAME: 'workflow_dispatch' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.calls.length, 3);
  for (const call of result.calls) {
    assert.equal(call.protectedFiles, true);
    assert.equal(call.keyMatches, true);
    assert.equal(call.hostsMatch, true);
    assert.equal(call.strictHostCheck, true);
    assert.equal(call.inheritedKey, false);
    assert.ok(call.command.includes(`client-gh-1234-2-${sha}`));
  }
  assert.ok(result.calls[2].command.includes(`'${image}' '12' '/opt/majlis'`));
  assert.equal(result.calls[2].tokenMatches, true);
  assert.equal(result.credentialsRemoved, true);
  assert.ok(!`${result.stdout}${result.stderr}`.includes('dummy-private-key'));
});

test('staging removes temporary credentials after SSH failure', () => {
  const result = runDeployment({ FAIL_SSH: 'true' });
  assert.equal(result.status, 7);
  assert.equal(result.calls.length, 1);
  assert.equal(result.credentialsRemoved, true);
});

test('staging rejects shell metacharacters, invalid run identifiers and mutable image tags', () => {
  for (const overrides of [
    { STAGING_HOST: 'host;echo injected' },
    { STAGING_ROOT: "/opt/majlis';echo injected" },
    { GITHUB_RUN_ATTEMPT: '../1' },
    { GITHUB_RUN_NUMBER: '0' },
    { CLIENT_IMAGE: 'ghcr.io/korytovaf/majlis.client:latest' },
  ]) {
    const result = runDeployment(overrides);
    assert.notEqual(result.status, 0, JSON.stringify(overrides));
    assert.equal(result.calls.length, 0);
  }
});

test('server deployment ordering uses the Actions counter independently of the previous CI counter', () => {
  const result = spawnSync('python3', ['-c', `
import importlib.util
import tempfile
from pathlib import Path
spec = importlib.util.spec_from_file_location('client_deploy', 'deploy/deploy.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
def reached_portainer(key):
    raise RuntimeError('reached Portainer boundary')
module.Portainer = reached_portainer
with tempfile.TemporaryDirectory() as temporary:
    root = Path(temporary)
    (root / '.last-client-pipeline').write_text('999999999')
    try:
        module.deploy('${image}', '12', root, 'dummy-token')
    except RuntimeError as error:
        assert str(error) == 'reached Portainer boundary'
    else:
        raise AssertionError('Previous CI counter incorrectly blocked Actions deployment')
    (root / '.last-client-github-run').write_text('13')
    module.deploy('${image}', '12', root, 'dummy-token')
`], { cwd: root, encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
});
