// The scripts of tools/ and core/scripts/ started through a junction (Windows) or symlink to the repo: Node resolves the
// script to its real path, and a start check that compared it with the typed path ran nothing and exited 0.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR } from '../../tools/render.mjs';
import { SCRATCH_BASE } from '../support/rendered-clients.mjs';

const SCRIPT_TIMEOUT_MS = 60000;
const SCRATCH_DIR = fs.mkdtempSync(path.join(SCRATCH_BASE, 'linked-start-'));
const LINKED_REPO = path.join(SCRATCH_DIR, 'repo-link');
fs.symlinkSync(REPO_DIR, LINKED_REPO, 'junction');
// the link itself goes first, so no recursive delete ever looks into the repo
after(() => {
  fs.unlinkSync(LINKED_REPO);
  fs.rmSync(SCRATCH_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
});

const runLinked = (script, args) => spawnSync(process.execPath, [path.join(LINKED_REPO, ...script.split('/')), ...args],
  { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, cwd: SCRATCH_DIR });

test('render.mjs started through a link renders the tree', () => {
  const outputDir = path.join(SCRATCH_DIR, 'tree');
  const result = runLinked('tools/render.mjs', ['codex', outputDir]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^rendered codex: /);
  assert.ok(fs.existsSync(path.join(outputDir, '.rendered')));
});

test('parity-inventory.mjs started through a link checks the matrix', () => {
  const result = runLinked('tools/parity-inventory.mjs', []);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /parity matrix complete/);
});

test('toml-merge.mjs started through a link reads the file', () => {
  const file = path.join(SCRATCH_DIR, 'config.toml');
  fs.writeFileSync(file, 'a = 1\n');
  const result = runLinked('tools/toml-merge.mjs', ['check', file]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { valid: true });
});

test('tasks.mjs started through a link runs its command', () => {
  const result = runLinked('core/scripts/tasks.mjs', ['no-such-command']);
  assert.notEqual(result.status, 0, 'an unknown command fails');
  assert.match(result.stderr, /usage: tasks\.mjs/);
});

test('land.mjs started through a link answers with its JSON line', () => {
  const result = runLinked('core/scripts/land.mjs', []);
  assert.notEqual(result.status, 0, 'missing arguments fail');
  assert.ok(JSON.parse(result.stdout).failedStep, result.stdout);
});
