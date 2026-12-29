// tools/run-tests.mjs: the file concurrency it picks from the cores and the free RAM, and its override.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEST_GLOB, expandTestFiles, pickConcurrency, pickRunTimeout, pickTestTimeout, removeDeadScratchParents } from '../../tools/run-tests.mjs';
import { SCRATCH_BASE } from '../support/rendered-clients.mjs';

const GB = 1024 ** 3;

test('a PC with plenty of RAM runs one file per core less one', () => {
  assert.equal(pickConcurrency(6, 32 * GB, undefined), 5);
});

test('little free RAM lowers the number below the cores', () => {
  assert.equal(pickConcurrency(8, 2.3 * GB, undefined), 2);
});

test('almost no free RAM or a single core still runs one file', () => {
  assert.equal(pickConcurrency(8, 0.1 * GB, undefined), 1);
  assert.equal(pickConcurrency(8, 0, undefined), 1);
  assert.equal(pickConcurrency(1, 32 * GB, undefined), 1);
});

test('an empty override is no override', () => {
  assert.equal(pickConcurrency(6, 32 * GB, ''), 5);
});

test('a positive integer override wins over the PC, as text', () => {
  assert.equal(pickConcurrency(6, 0.1 * GB, '4'), 4);
  assert.equal(pickConcurrency(2, 32 * GB, ' 12 '), 12);
});

test('a bad override throws instead of falling back', () => {
  for (const bad of ['0', '-1', '1.5', 'abc', '2x', '0x4', '1e2']) {
    assert.throws(() => pickConcurrency(6, 32 * GB, bad), /AGENTS_TEST_CONCURRENCY must be a positive integer/, bad);
  }
});

test('the test timeout is ten minutes unless a positive integer override says otherwise', () => {
  assert.equal(pickTestTimeout(undefined), 600000);
  assert.equal(pickTestTimeout(''), 600000);
  assert.equal(pickTestTimeout(' 2000 '), 2000);
  for (const bad of ['0', '-1', '1.5', 'abc']) {
    assert.throws(() => pickTestTimeout(bad), /AGENTS_TEST_TIMEOUT_MS must be a positive integer/, bad);
  }
});

test('the run timeout is three hours unless a positive integer override says otherwise, and never too long for a timer', () => {
  assert.equal(pickRunTimeout(undefined), 3 * 60 * 60 * 1000);
  assert.equal(pickRunTimeout(' 2000 '), 2000);
  assert.equal(pickRunTimeout('99999999999'), 2 ** 31 - 1);
  assert.throws(() => pickRunTimeout('0'), /AGENTS_TEST_RUN_TIMEOUT_MS must be a positive integer/);
});

const RUNNER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'run-tests.mjs');
const RUN_TIMEOUT_MS = 120000;
const USAGE_EXIT_CODE = 2;
const scratch = fs.mkdtempSync(path.join(SCRATCH_BASE, 'run-tests-'));
after(() => fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }));

function runRunner(args, env = {}) {
  // a runner started inside `node --test` must not think it is a child of that run
  const { NODE_TEST_CONTEXT, ...cleanEnv } = process.env;
  return spawnSync(process.execPath, [RUNNER, ...args], { cwd: scratch, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...cleanEnv, ...env } });
}

test('expandTestFiles gives absolute paths for a path and a glob, and names an argument that matches nothing', () => {
  fs.mkdirSync(path.join(scratch, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(scratch, 'sub', 'a.test.mjs'), '');
  fs.writeFileSync(path.join(scratch, 'sub', 'b.test.mjs'), '');
  const { files, unmatched } = expandTestFiles(['sub/a.test.mjs', 'sub/*.test.mjs', 'sub/typo/*.test.mjs'], scratch);
  assert.deepEqual(files, [path.join(scratch, 'sub', 'a.test.mjs'), path.join(scratch, 'sub', 'b.test.mjs')]);
  assert.deepEqual(unmatched, ['sub/typo/*.test.mjs']);
});

test('an argument that matches no test file exits 2 instead of a green "tests 0"', () => {
  const run = runRunner(['tests/hook/*.test.mjs']);
  assert.equal(run.status, USAGE_EXIT_CODE, run.stdout + run.stderr);
  assert.match(run.stderr, /run-tests: no test files match tests\/hook\/\*\.test\.mjs/);
});

test('a node --test option passes through instead of being read as a file', () => {
  const named = path.join(scratch, 'named.test.mjs');
  fs.writeFileSync(named, "import { test } from 'node:test';\ntest('wanted one', () => {});\ntest('other one', () => { throw new Error('must be filtered out'); });\n");
  const run = runRunner(['--test-name-pattern=wanted', named]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('a test that never ends fails with its name after AGENTS_TEST_TIMEOUT_MS instead of hanging the run', () => {
  const hanging = path.join(scratch, 'hang.test.mjs');
  fs.writeFileSync(hanging, "import { test } from 'node:test';\ntest('hang', () => new Promise(() => {}));\n");
  const run = runRunner([hanging], { AGENTS_TEST_TIMEOUT_MS: '2000' });
  assert.notEqual(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout + run.stderr, /timed out after 2000ms/);
});

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// AGENTS_TEST_TIMEOUT_MS ends single tests only: no test here fails, but two of the files never end. node starts the files
// in alphabetical order, so the last one waits for a place.
test('a test file that never ends stops the run at AGENTS_TEST_RUN_TIMEOUT_MS, names the file and leaves no process of the run', async () => {
  const pidFile = path.join(scratch, 'timer.pid');
  const files = {
    'timer.test.mjs': `import fs from 'node:fs';\nimport { test } from 'node:test';\nfs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\ntest('passes', () => {});\nsetInterval(() => {}, 1000);\n`,
    'top-level.test.mjs': 'setInterval(() => {}, 1000);\nawait new Promise(() => {});\n',
    'fine.test.mjs': "import { test } from 'node:test';\ntest('fine', () => {});\n",
    'zz-late.test.mjs': "import { test } from 'node:test';\ntest('late', () => {});\n",
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(scratch, name), text);
  const run = runRunner(['fine.test.mjs', 'timer.test.mjs', 'top-level.test.mjs', 'zz-late.test.mjs'],
    { AGENTS_TEST_CONCURRENCY: '2', AGENTS_TEST_TIMEOUT_MS: '2000', AGENTS_TEST_RUN_TIMEOUT_MS: '15000' });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /run-tests: stopped, the run took longer than 15000 ms \(AGENTS_TEST_RUN_TIMEOUT_MS\); files still running: timer\.test\.mjs, top-level\.test\.mjs; files not started: 1\n/);
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  // the system may need a moment to drop a process that was killed
  for (let tries = 0; tries < 50 && isRunning(pid); tries++) await delay(200);
  assert.ok(!isRunning(pid), 'the hanging file is stopped');
});

test('the results reach the caller through its own reporter too, with and without a destination', () => {
  const passing = path.join(scratch, 'passing.test.mjs');
  fs.writeFileSync(passing, "import { test } from 'node:test';\ntest('shown', () => {});\n");
  const tap = runRunner(['--test-reporter=tap', passing]);
  assert.equal(tap.status, 0, tap.stderr);
  assert.match(tap.stdout, /^TAP version 13\n[\s\S]*\nok 1 - shown\n/);
  const output = path.join(scratch, 'result.tap');
  const both = runRunner(['--test-reporter=tap', `--test-reporter-destination=${output}`, '--test-reporter=spec', '--test-reporter-destination=stdout', passing]);
  assert.equal(both.status, 0, both.stderr);
  assert.match(both.stdout, /shown/);
  assert.equal(fs.readFileSync(output, 'utf8').split('\nok 1 - shown\n').length, 2);
});

// a reporter of NODE_OPTIONS counts for node like one on the command line
test('a reporter named in NODE_OPTIONS still runs, beside the runner\'s own', () => {
  const passing = path.join(scratch, 'passing-options.test.mjs');
  fs.writeFileSync(passing, "import { test } from 'node:test';\ntest('shown', () => {});\n");
  const tap = runRunner([passing], { NODE_OPTIONS: '--test-reporter=tap' });
  assert.equal(tap.status, 0, tap.stdout + tap.stderr);
  assert.match(tap.stdout, /^TAP version 13\n[\s\S]*\nok 1 - shown\n/);
});

const TEST_FILE_EXTENSIONS = /\.(?:[cm]?js|ts)$/;
const TEST_LOOKING_NAME = /\.(?:test|spec)\.[cm]?[jt]s$/;
const REPO_ROOT = path.join(path.dirname(RUNNER), '..');

// FEEDBACK.md item 4: a test file the default glob misses is never run, and nothing shows it.
test('every tracked test file under tests/ is matched by the runner\'s default glob', () => {
  const listing = spawnSync('git', ['-C', REPO_ROOT, 'ls-files', '-z', 'tests'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  assert.equal(listing.status, 0, listing.stderr);
  const tracked = listing.stdout.split('\0').filter(file => TEST_FILE_EXTENSIONS.test(file));
  const matched = new Set(expandTestFiles([DEFAULT_TEST_GLOB], REPO_ROOT).files.map(file => path.relative(REPO_ROOT, file).split(path.sep).join('/')));
  const texts = new Map(tracked.map(file => [file, fs.readFileSync(path.join(REPO_ROOT, file), 'utf8')]));
  const missed = tracked.filter(file => {
    if (matched.has(file)) return false;
    if (TEST_LOOKING_NAME.test(file)) return true;
    // a file that imports node:test but is no test file must be a helper some other file loads
    if (!texts.get(file).includes('node:test')) return false;
    const importedName = `/${path.posix.basename(file)}'`;
    return ![...texts].some(([other, text]) => other !== file && text.includes(importedName));
  });
  assert.deepEqual(missed, [], 'these files use the test names or node:test but the runner never runs them: rename to *.test.mjs');
});

// audit3 LIVE-11: a killed test run leaves one parent folder, test-run-<pid>-XXXXXX, which the next run removes
test('the start of a run removes the scratch parents of dead processes, and only those', () => {
  const base = path.join(scratch, 'parents');
  const dead = 2 ** 22 - 1; // above any pid this PC hands out
  const names = { dead: `test-run-${dead}-Ab12Cd`, alive: `test-run-${process.pid}-Ab12Cd`, other: 'test-run-notapid-Ab12Cd', foreign: 'hook-lib-temp-Ab12Cd' };
  for (const name of Object.values(names)) {
    fs.mkdirSync(path.join(base, name, 'inner'), { recursive: true });
    fs.writeFileSync(path.join(base, name, 'inner', 'file.txt'), 'x');
  }
  assert.deepEqual(removeDeadScratchParents(base), [names.dead]);
  assert.deepEqual(fs.readdirSync(base).sort(), [names.alive, names.foreign, names.other].sort());
  assert.deepEqual(removeDeadScratchParents(path.join(scratch, 'missing')), []);
});
