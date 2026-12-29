// Checks hooks/cc/re-artifacts.js through pre-bash.js in real git repos with .agents/project/re/: what git add, mv and
// commit may take. It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const HOOK = path.join(target.treeDir, 'hooks', 'cc', 'pre-bash.js');
  const TEMP_ROOT = makeScratchTemp('re-artifacts-temp');
  const HOOK_TIMEOUT_MS = 30000;
  const TARGET_BYTES = 'the bytes of the target\n';
  const TARGETS = {
    targets: [{ name: 'game', patterns: ['dumps/'], size: TARGET_BYTES.length, sha256: crypto.createHash('sha256').update(TARGET_BYTES).digest('hex') }],
  };

  function git(repo, ...args) {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.test', '-c', 'core.autocrlf=false', ...args], { cwd: repo, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }

  function write(repo, name, text = `${name}\n`) {
    fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
    fs.writeFileSync(path.join(repo, name), text);
  }

  // A repo with .agents/project/re/ whose first commit holds `committed`.
  function makeRepo(name, committed = ['src/a.ts', 'src/b.ts', 'b.txt']) {
    const repo = path.join(TEMP_ROOT, name);
    write(repo, '.agents/project/re/targets.json', JSON.stringify(TARGETS));
    for (const file of committed) write(repo, file);
    git(repo, 'init', '-q');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-qm', 'start');
    return repo;
  }

  // The hook's answer for one shell command run in the repo: exit status and stderr.
  function guard(repo, command, changes = {}) {
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: repo });
    return spawnSync(process.execPath, [HOOK], { input, cwd: repo, encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, env: hookEnvironment(TEMP_ROOT, changes) });
  }

  function assertAllowed(repo, command, changes) {
    const result = guard(repo, command, changes);
    assert.equal(result.status, 0, `${command}: ${result.stderr}`);
  }

  function assertRefused(repo, command, reason, changes) {
    const result = guard(repo, command, changes);
    assert.equal(result.status, 2, `${command}: ${result.stderr}`);
    assert.match(result.stderr, reason, command);
  }

  // /c/x, the way Git Bash writes C:\x
  const bashPath = file => (process.platform === 'win32' ? file.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (match, drive) => `/${drive.toLowerCase()}`) : file);

  test('git add of a file named by its Git Bash path is checked like any other', () => {
    const repo = makeRepo('bash-path');
    write(repo, 'notes.md');
    write(repo, 'game.iso');
    assertAllowed(repo, `git add "${bashPath(path.join(repo, 'notes.md'))}"`);
    assertRefused(repo, `git add "${bashPath(path.join(repo, 'game.iso'))}"`, /would stage game\.iso/);
  });

  test('git add of "$PWD/x" and $HOME/x is checked as the file the shell names; another variable is not', () => {
    const repo = makeRepo('own-folder');
    write(repo, 'notes.md');
    write(repo, 'game.iso');
    const home = { HOME: TEMP_ROOT, USERPROFILE: TEMP_ROOT };
    for (const start of ['$PWD', '${PWD}', '$HOME/own-folder']) {
      assertAllowed(repo, `git add "${start}/notes.md"`, home);
      assertRefused(repo, `git add "${start}/game.iso"`, /would stage game\.iso/, home);
    }
    for (const command of ['git add "$file"', 'cd "$somewhere" && git add "$PWD/notes.md"']) assertRefused(repo, command, /could not be checked/, home);
  });

  test('a commit whose path word the shell still expands is checked against the whole index', () => {
    const repo = makeRepo('computed-commit');
    write(repo, 'notes.md');
    git(repo, 'add', 'notes.md');
    assertAllowed(repo, 'git commit -m "$msg"');
    assertAllowed(repo, 'git commit -m x $files');
    write(repo, 'game.iso');
    git(repo, 'add', 'game.iso');
    const home = { HOME: TEMP_ROOT, USERPROFILE: TEMP_ROOT };
    for (const command of ['git commit -m x $f', 'git commit -m x "$f"', 'git commit -m x ~/computed-commit/game.iso']) {
      assertRefused(repo, command, /would stage game\.iso/, home);
    }
  });

  test('git mv and add of source files that are not there yet pass; an artefact as their destination does not', () => {
    const repo = makeRepo('move-ahead');
    const commands = destination => [
      `git mv src/*.ts ${destination}`,
      `mkdir -p made && git mv src/a.ts ${destination}`,
      `git mv b.txt c.txt && git mv c.txt ${destination}`,
    ];
    for (const command of commands('lib2/')) assertAllowed(repo, command);
    assertAllowed(repo, 'mkdir -p newd && cd newd && touch f.txt && git add f.txt');
    for (const command of [...commands('a.iso'), ...commands('dumps/')]) assertRefused(repo, command, /would stage (a\.iso|dumps)/);
    assertRefused(repo, 'mkdir -p newd && cd newd && touch f.iso && git add f.iso', /would stage newd\/f\.iso/);
    write(repo, '.git/index.lock', '');
    assertRefused(repo, 'git mv src/a.ts moved.ts', /could not be checked/);
  });

  test('git mv away from a matching name passes; the destination name and the moved bytes are still checked', () => {
    const repo = makeRepo('move-away', ['old.bin', 'a.txt']);
    write(repo, 'copy.dat', TARGET_BYTES);
    git(repo, 'add', '-f', 'copy.dat');
    assertAllowed(repo, 'git mv old.bin old.txt');
    assertRefused(repo, 'git mv a.txt a.iso', /would stage a\.iso/);
    assertRefused(repo, 'git mv copy.dat b.txt', /a copy of target "game"/);
  });

  test('a file that cannot be hashed in time is refused', () => {
    const repo = makeRepo('slow-hash');
    write(repo, 'same-size.dat', 'x'.repeat(TARGET_BYTES.length));
    assertAllowed(repo, 'git add same-size.dat');
    // every read of the file takes a long time, as for a file of many gigabytes
    const preload = path.join(TEMP_ROOT, 'slow-read.cjs');
    fs.writeFileSync(preload, `const fs = require('fs'); const realRead = fs.readSync; const realNow = Date.now; let later = 0;
      Date.now = () => realNow() + later;
      fs.readSync = (handle, buffer, ...rest) => { if (buffer.length === 1 << 20) later += 60000; return realRead(handle, buffer, ...rest); };`);
    const changes = { NODE_OPTIONS: `--require "${preload.replace(/\\/g, '/')}"` };
    assertRefused(repo, 'git add same-size.dat', /too large to compare .* in time/, changes);
  });

  test('hashing also ends when the checks before it used up most of the hook\'s time', () => {
    const repo = makeRepo('late-hash');
    write(repo, 'same-size.dat', 'x'.repeat(TARGET_BYTES.length));
    // the first program the hook runs takes 5.5 s, the read of the file 1.5 s
    const preload = path.join(TEMP_ROOT, 'late-read.cjs');
    fs.writeFileSync(preload, `const fs = require('fs'); const child = require('child_process'); const realNow = Date.now; let later = 0;
      const realRead = fs.readSync; const realSpawn = child.spawnSync; Date.now = () => realNow() + later;
      child.spawnSync = (...args) => { later = Math.max(later, 5500); return realSpawn(...args); };
      fs.readSync = (handle, buffer, ...rest) => { if (buffer.length === 1 << 20) later += 1500; return realRead(handle, buffer, ...rest); };`);
    assertRefused(repo, 'git add same-size.dat', /too large to compare .* in time/, { NODE_OPTIONS: `--require "${preload.replace(/\\/g, '/')}"` });
  });

  test('a staged copy and a tracked file staged with the bytes of a target are refused, a staged change of a source is not', () => {
    const repo = makeRepo('staged-set', ['src/a.ts', 'b.txt', 'old.bin']);
    git(repo, 'config', 'diff.renames', 'copies');
    write(repo, 'src/a.ts', 'changed\n');
    write(repo, 'old.bin', 'changed\n');
    git(repo, 'add', 'src/a.ts', 'old.bin');
    assertAllowed(repo, 'git commit -m x');
    write(repo, 'c.iso', 'changed\n');
    git(repo, 'add', 'c.iso');
    assertRefused(repo, 'git commit -m x', /would stage c\.iso/);
    git(repo, 'rm', '-q', '-f', '--cached', 'c.iso');
    write(repo, 'b.txt', TARGET_BYTES);
    git(repo, 'add', 'b.txt');
    for (const command of ['git commit -m x', 'git commit -m x b.txt']) assertRefused(repo, command, /a copy of target "game"/);
  });

  test('a commit of the index that GIT_INDEX_FILE names is checked against that index', () => {
    const repo = makeRepo('other-index');
    write(repo, 'game.iso');
    const environment = { ...process.env, GIT_INDEX_FILE: '.git/tmp-index' };
    for (const args of [['read-tree', 'HEAD'], ['add', 'game.iso']]) assert.equal(spawnSync('git', args, { cwd: repo, env: environment }).status, 0);
    assertAllowed(repo, 'git commit -m x');
    assertRefused(repo, 'GIT_INDEX_FILE=.git/tmp-index git commit -m x', /would stage game\.iso/);
    assertRefused(repo, 'export GIT_INDEX_FILE=.git/tmp-index; git commit -m x', /would stage game\.iso/);
    assertRefused(repo, 'export GIT_INDEX_FILE="$index"; git commit -m x', /could not be checked/);
    const inPowershell = { tool_name: 'PowerShell', tool_input: { command: "$env:GIT_INDEX_FILE = '.git/tmp-index'; git commit -m x" }, cwd: repo };
    const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(inPowershell), cwd: repo, encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, env: hookEnvironment(TEMP_ROOT) });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /would stage game\.iso/);
  });

  test('a library name with a version counts as a library', () => {
    const repo = makeRepo('versioned-library');
    for (const name of ['libfoo.so.1', 'libssl.so.1.1', 'notes.so.md']) write(repo, name);
    for (const name of ['libfoo.so.1', 'libssl.so.1.1']) assertRefused(repo, `git add ${name}`, /would stage lib/);
    assertAllowed(repo, 'git add notes.so.md');
  });
});
