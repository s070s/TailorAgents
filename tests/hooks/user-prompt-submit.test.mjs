// hooks/cc/user-prompt-submit.js: the "now <time> | elapsed <hh:mm:ss>" line the estimate-deadline skill reads, and
// the session start file behind it (hooks/cc/timefmt.js). It runs against the scratch render of every client
// (tests/support/rendered-clients.mjs) with TEMP in a scratch folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 30000;
const SECONDS_PER_HOUR = 3600;
const LINE_PATTERN = /^now (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}) \| elapsed (\d+):(\d{2}):(\d{2})$/m;

describeEachClient(ALL_CLIENTS, target => {
  const HOOK = path.join(target.treeDir, 'hooks', 'cc', 'user-prompt-submit.js');
  const HOOK_TEMP = makeScratchTemp('user-prompt-submit-temp');
  const startFile = sessionId => path.join(HOOK_TEMP, target.tempName, `session-${sessionId}.start`);
  const nowSeconds = () => Math.floor(Date.now() / 1000);

  function runPrompt(sessionId) {
    const input = JSON.stringify({ session_id: sessionId, permission_mode: 'default' });
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: hookEnvironment(HOOK_TEMP), timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }

  // the elapsed time of a printed line, in seconds
  function elapsedSeconds(output) {
    const match = LINE_PATTERN.exec(output);
    assert.ok(match, `no "now ... | elapsed ..." line in: ${output}`);
    return Number(match[2]) * SECONDS_PER_HOUR + Number(match[3]) * 60 + Number(match[4]);
  }

  function writeStart(sessionId, content) {
    fs.mkdirSync(path.dirname(startFile(sessionId)), { recursive: true });
    fs.writeFileSync(startFile(sessionId), content);
  }

  test('the first prompt of a session shows elapsed 00:00:00 and writes the start file; the second reads it', () => {
    const first = runPrompt('first');
    assert.match(first, /\| elapsed 00:00:0\d$/m);
    const stored = Number(fs.readFileSync(startFile('first'), 'utf8').trim());
    assert.ok(Math.abs(stored - nowSeconds()) < 30, `start file holds epoch seconds, got ${stored}`);
    writeStart('first', String(nowSeconds() - 3725));
    const second = elapsedSeconds(runPrompt('first'));
    assert.ok(second >= 3725 && second < 3760, `1 h 2 min 5 s elapsed, got ${second} s`);
  });

  test('hours past 99 keep their digits', () => {
    writeStart('long', String(nowSeconds() - 100 * SECONDS_PER_HOUR - 61));
    assert.match(runPrompt('long'), /\| elapsed 100:01:(?:0[1-9]|[1-5]\d)$/m);
  });

  // The prompt or session-start hook with a preload that changes what fs does.
  function runWithPreload(hook, preload, sessionId) {
    const file = path.join(HOOK_TEMP, 'preload.cjs');
    fs.writeFileSync(file, `const fs = require('fs');\n${preload}\n`);
    const input = JSON.stringify({ session_id: sessionId, permission_mode: 'default', source: 'startup', cwd: HOOK_TEMP });
    const script = path.join(target.treeDir, 'hooks', 'cc', hook);
    const result = spawnSync(process.execPath, ['--require', file, script], { input, encoding: 'utf8', env: hookEnvironment(HOOK_TEMP, { [target.configDirEnv]: target.treeDir }), timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }

  test('a start file that holds no time is written anew; one that cannot be read is left', () => {
    writeStart('damaged', '');
    runPrompt('damaged');
    const stored = Number(fs.readFileSync(startFile('damaged'), 'utf8'));
    assert.ok(Math.abs(stored - nowSeconds()) < 30, `epoch seconds, got ${stored}`);
    writeStart('damaged', String(stored - 100));
    assert.ok(elapsedSeconds(runPrompt('damaged')) >= 100);
    const locked = `const real = fs.readFileSync; fs.readFileSync = (path, ...rest) => { if (String(path).endsWith('.start')) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return real(path, ...rest); };`;
    assert.match(runWithPreload('user-prompt-submit.js', locked, 'damaged'), LINE_PATTERN);
    assert.equal(fs.readFileSync(startFile('damaged'), 'utf8'), String(stored - 100));
  });

  test('a start file that cannot be written loses neither the prompt line nor the session-start lines', () => {
    const full = `const real = fs.writeFileSync; fs.writeFileSync = (path, ...rest) => { if (String(path).includes('.start')) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); return real(path, ...rest); };`;
    assert.match(runWithPreload('user-prompt-submit.js', full, 'full-disk'), LINE_PATTERN);
    assert.match(runWithPreload('session-start.js', full, 'full-disk-start'), /^now \d{4}-/);
    assert.match(fs.readFileSync(path.join(HOOK_TEMP, target.tempName, 'hooks.log'), 'utf8'), /session-start: could not write .*ENOSPC/);
  });

  test('a queue of busy-process reports that cannot be deleted or read loses no report', () => {
    const queue = path.join(HOOK_TEMP, target.tempName, 'busy-orphans.json');
    const seen = path.join(HOOK_TEMP, target.tempName, 'busy-orphans.seen');
    fs.writeFileSync(queue, JSON.stringify(['77 game.exe 90 % of a core']));
    const undeletable = `const real = fs.rmSync; fs.rmSync = (path, ...rest) => { if (String(path).includes('busy-orphans.json.')) throw Object.assign(new Error('locked'), { code: 'EBUSY' }); return real(path, ...rest); };`;
    assert.match(runWithPreload('user-prompt-submit.js', undeletable, 'undeletable'), /77 game\.exe/);
    fs.writeFileSync(queue, '[broken');
    fs.writeFileSync(seen, '77:1');
    runPrompt('broken-queue');
    assert.ok(!fs.existsSync(seen), 'the processes are reported again');
  });

  test('a corrupt start file counts from now instead of failing', () => {
    writeStart('corrupt', 'not a time');
    assert.ok(elapsedSeconds(runPrompt('corrupt')) < 30);
  });

  test('a start file of an older run, holding a date text, is parsed', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * SECONDS_PER_HOUR * 1000).toISOString();
    writeStart('dated', twoHoursAgo);
    const elapsed = elapsedSeconds(runPrompt('dated'));
    assert.ok(elapsed >= 2 * SECONDS_PER_HOUR && elapsed < 2 * SECONDS_PER_HOUR + 60, `two hours, got ${elapsed} s`);
  });

  test('a start time in the future never shows a negative elapsed time', () => {
    writeStart('future', String(nowSeconds() + SECONDS_PER_HOUR));
    assert.ok(elapsedSeconds(runPrompt('future')) < 30);
  });
});
