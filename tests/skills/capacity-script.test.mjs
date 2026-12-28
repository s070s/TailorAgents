// Checks skills/system-design/scripts/capacity.mjs: the figures and their formulas, only the lines whose inputs were
// given, the marked assumption, and one-line errors with exit code 2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { REPO_DIR } from '../support/rendered-clients.mjs';

const SCRIPT = path.join(REPO_DIR, 'core', 'skills', 'system-design', 'scripts', 'capacity.mjs');
const RUN_TIMEOUT_MS = 30000;
const USAGE_EXIT_CODE = 2;

function run(...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  return { status: result.status, output: result.stdout, error: result.stderr.trim() };
}

test('capacity: every input given prints every figure with its formula', () => {
  const result = run('--requests-per-day', '864000', '--peak-factor', '5', '--response-ms', '200', '--response-kb', '25',
    '--writes-per-day', '10000', '--record-kb', '2', '--retention-days', '365');
  assert.equal(result.status, 0, result.error);
  assert.match(result.output, /^average load: 10 requests\/s \(864000 per day \/ 86400 s\)$/m);
  assert.match(result.output, /^peak load: 50 requests\/s \(average x 5\)$/m);
  assert.match(result.output, /^in progress at the peak: 10 requests \(peak x 200 ms\)$/m);
  assert.match(result.output, /^bandwidth at the peak: 10 Mbit\/s \(peak x 25 kB x 8\)$/m);
  assert.match(result.output, /^stored after 365 days: 7\.3 GB \(10000 per day x 2 kB x 365, without indexes and copies\)$/m);
  assert.doesNotMatch(result.output, /assumption/);
});

test('capacity: users times requests per user give the daily load, and an unnamed peak factor is marked as an assumption', () => {
  const result = run('--users-per-day', '2000', '--requests-per-user', '30');
  assert.equal(result.status, 0, result.error);
  assert.match(result.output, /^average load: 0\.694 requests\/s \(60000 per day \/ 86400 s\)$/m);
  assert.match(result.output, /^peak load: 3\.47 requests\/s \(average x 5, assumption: no --peak-factor given\)$/m);
  assert.doesNotMatch(result.output, /in progress|bandwidth|stored/);
});

test('capacity: storage alone needs no load', () => {
  const result = run('--writes-per-day=500', '--record-kb=4', '--retention-days=30');
  assert.equal(result.status, 0, result.error);
  assert.equal(result.output.trim(), 'stored after 30 days: 0.06 GB (500 per day x 4 kB x 30, without indexes and copies)');
});

test('capacity: wrong input is one line and exit code 2', () => {
  const cases = [
    [[], /nothing to calculate/],
    [['--requests-per-day', 'many'], /--requests-per-day needs a number above 0/],
    [['--requests-per-day', '-5'], /--requests-per-day needs a number above 0/],
    [['--requests-per-day'], /--requests-per-day needs a number above 0/],
    [['--rps', '5'], /unknown option --rps/],
    [['--users-per-day', '5'], /--users-per-day and --requests-per-user belong together/],
    [['--writes-per-day', '5', '--record-kb', '1'], /--writes-per-day, --record-kb and --retention-days belong together/],
    [['--response-ms', '5'], /--response-ms needs the daily load/],
  ];
  for (const [args, message] of cases) {
    const result = run(...args);
    assert.equal(result.status, USAGE_EXIT_CODE, args.join(' '));
    assert.match(result.error, message);
    assert.equal(result.error.split('\n').length, 1);
    assert.equal(result.output, '');
  }
});
