// Checks skills/performance-engineering/scripts/compare.mjs: the verdict per metric from two result files (hyperfine
// exports or plain lists of numbers), the exit codes, --higher and --max-worse, and one-line errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, makeScratchTemp } from '../support/rendered-clients.mjs';

const SCRIPT = path.join(REPO_DIR, 'core', 'skills', 'performance-engineering', 'scripts', 'compare.mjs');
const RUN_TIMEOUT_MS = 30000;
const WORSE_EXIT_CODE = 1;
const USAGE_EXIT_CODE = 2;
const AROUND = center => Array.from({ length: 11 }, (_, index) => center - 5 + index);

const folder = path.join(makeScratchTemp('compare'), 'with space');
fs.mkdirSync(folder);

function resultFile(name, content) {
  const file = path.join(folder, name);
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
}

function compare(oldContent, newContent, ...flags) {
  const result = spawnSync(process.execPath, [SCRIPT, resultFile('old.json', oldContent), resultFile('new.json', newContent), ...flags], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  return { status: result.status, output: result.stdout.trim(), error: result.stderr.trim() };
}

test('compare: ranges that do not overlap give better or worse, others no clear difference', () => {
  const better = compare({ startup: AROUND(100) }, { startup: AROUND(80) });
  assert.equal(better.status, 0, better.error);
  assert.equal(better.output, 'startup: better, median 100 -> 80 (-20 %), range 95..105 -> 75..85');
  const worse = compare({ startup: AROUND(100) }, { startup: AROUND(120) });
  assert.equal(worse.status, WORSE_EXIT_CODE);
  assert.match(worse.output, /^startup: worse, median 100 -> 120 \(\+20 %\)/);
  const same = compare({ startup: AROUND(100) }, { startup: AROUND(96) });
  assert.equal(same.status, 0);
  assert.match(same.output, /^startup: no clear difference/);
});

test('compare: --higher turns the direction for a metric such as requests per second', () => {
  const result = compare({ rate: AROUND(100), time: AROUND(100) }, { rate: AROUND(150), time: AROUND(50) }, '--higher', 'rate');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^rate: better/m);
  assert.match(result.output, /^time: better/m);
});

test('compare: --max-worse also fails a median that is worse by more than the limit while the ranges overlap', () => {
  const [before, after] = [{ time: AROUND(20) }, { time: AROUND(23) }];
  assert.equal(compare(before, after).status, 0);
  assert.equal(compare(before, after, '--max-worse', '10').status, WORSE_EXIT_CODE);
  assert.equal(compare(before, after, '--max-worse', '20').status, 0);
  assert.equal(compare(after, before, '--max-worse', '10').status, 0, 'a gain never fails');
});

test('compare: reads hyperfine exports; one command each is compared although its text changed', () => {
  const result = compare({ results: [{ command: 'old/app', times: AROUND(100) }] }, { results: [{ command: 'new/app', times: AROUND(80) }] });
  assert.equal(result.status, 0, result.error);
  assert.match(result.output, /^new\/app: better/);
});

test('compare: few runs and metrics of one file only are named', () => {
  const result = compare({ time: [10, 11], gone: AROUND(5) }, { time: [5, 6], added: AROUND(5) });
  assert.match(result.output, /^time: better.*, only 2 runs: 10 or more needed$/m);
  assert.match(result.output, /^gone: only in the old file$/m);
  assert.match(result.output, /^added: only in the new file$/m);
});

test('compare: wrong input is one line and exit code 2', () => {
  const good = { time: AROUND(10) };
  const cases = [
    [compare('{', good), /old\.json: not JSON/],
    [compare({ time: [] }, good), /old\.json: "time" needs a list of numbers/],
    [compare({ time: ['fast'] }, good), /old\.json: "time" needs a list of numbers/],
    [compare({ other: AROUND(3) }, { ...good, more: AROUND(3) }), /no metric is in both files/],
    [compare(good, good, '--max-worse', 'much'), /--max-worse needs a number/],
    [compare(good, good, '--higher', 'rate'), /--higher rate: no such metric/],
    [compare(good, good, '--fast'), /unknown option --fast/],
  ];
  for (const [result, message] of cases) {
    assert.equal(result.status, USAGE_EXIT_CODE, String(message));
    assert.match(result.error, message);
    assert.equal(result.error.split('\n').length, 1);
  }
  const missing = spawnSync(process.execPath, [SCRIPT, path.join(folder, 'none.json'), path.join(folder, 'none.json')], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  assert.equal(missing.status, USAGE_EXIT_CODE);
  assert.match(missing.stderr, /none\.json: cannot be read/);
});
