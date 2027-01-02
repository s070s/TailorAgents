// core/skills/test-suite: scripts/plan-check.mjs (is every requirement tested, does every named test exist, was each seen
// to fail), and the texts that keep the skill apart from its neighbours. The script holds no slots, so it runs from core/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_DIR, SCRATCH_BASE } from '../support/rendered-clients.mjs';
import { readFrontmatter, readJson, skillFiles } from '../support/tree-files.mjs';

const SKILLS_DIR = path.join(REPO_DIR, 'core', 'skills');
const SKILL_DIR = path.join(SKILLS_DIR, 'test-suite');
const SCRIPT_PATH = path.join(SKILL_DIR, 'scripts', 'plan-check.mjs');
const MAX_DESCRIPTION_CHARS = 115;
const HEADER = '| Requirement | Behaviour | Level | Test | Seen failing | Result |\n|---|---|---|---|---|---|\n';
const REQUIREMENTS = '| ID | Requirement | Source | Verification |\n|---|---|---|---|\n| FR-001 | adds | owner | unit_test |\n'
  + '| FR-002 | saves | owner | integration_test |\n| BR-001 | old rule | owner | dropped: not wanted |\n';
const UNIT_ROW = '| FR-001 | adds two prices | unit | `tests/total.test.js` :: adds two prices | plus made minus: got -1 | pass |\n';
const MANUAL_ROW = '| FR-002 | the list is there after a restart | none | - | - | not tested: needs a second PC |\n';

function check(rows, { requirements = REQUIREMENTS, extraArguments = [] } = {}) {
  const folder = fs.mkdtempSync(path.join(SCRATCH_BASE, 'test plan-'));
  try {
    fs.mkdirSync(path.join(folder, 'tests'));
    fs.writeFileSync(path.join(folder, 'tests', 'total.test.js'), "test('adds two prices', () => {});\n");
    fs.writeFileSync(path.join(folder, 'plan.md'), `# Test plan\n\n${HEADER}${rows}`);
    fs.writeFileSync(path.join(folder, 'requirements.md'), requirements);
    const result = spawnSync(process.execPath, [SCRIPT_PATH, path.join(folder, 'plan.md'), '--root', folder,
      '--requirements', path.join(folder, 'requirements.md'), ...extraArguments], { encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  }
}

test('a complete plan passes and prints the tests per level', () => {
  const { status, output } = check(UNIT_ROW + MANUAL_ROW);
  assert.equal(status, 0, output);
  assert.equal(output, 'levels: unit 1\nnot tested: FR-002 the list is there after a restart (needs a second PC)\nOK: 2 rows, 2 requirements\n');
});

test('each gap in a plan is named and exits 1', () => {
  const cases = [
    [UNIT_ROW, /^FR-002: no row in the plan$/m],
    [UNIT_ROW + MANUAL_ROW.replace('FR-002', 'FR-009'), /^row 2: FR-009 is not in the requirements$/m],
    [UNIT_ROW.replace('total.test.js', 'gone.test.js') + MANUAL_ROW, /^row 1: no such file: tests\/gone\.test\.js$/m],
    [UNIT_ROW.replace(':: adds two prices', ':: adds three prices') + MANUAL_ROW, /^row 1: "adds three prices" is not in tests\/total\.test\.js$/m],
    [UNIT_ROW.replace('plus made minus: got -1', '-') + MANUAL_ROW, /^row 1: the test was never seen to fail$/m],
    [UNIT_ROW.replace('| pass |', '| fail |') + MANUAL_ROW, /^row 1: the test fails$/m],
    [UNIT_ROW.replace('| pass |', '| maybe |') + MANUAL_ROW, /^row 1: result "maybe" is none of pass, fail, not tested: <why>$/m],
    [UNIT_ROW.replace('| unit |', '| magic |') + MANUAL_ROW, /^row 1: unknown level "magic"/m],
    [UNIT_ROW + MANUAL_ROW.replace('not tested: needs a second PC', 'pass'), /^row 2: level none needs the result "not tested: <why>"$/m],
    [UNIT_ROW + MANUAL_ROW.replace('not tested: needs a second PC', 'not tested:'), /^row 2: say why it is not tested$/m],
  ];
  for (const [rows, message] of cases) {
    const { status, output } = check(rows);
    assert.equal(status, 1, output);
    assert.match(output, message);
  }
});

test('a plan row with another number of cells is named instead of skipped, and other tables stay ignored', () => {
  const split = MANUAL_ROW.replace('the list is there after a restart', 'a || b is refused');
  const broken = check(UNIT_ROW + split);
  assert.equal(broken.status, 1, broken.output);
  assert.match(broken.output, /^row 2: 8 cells instead of 6; write \| inside a cell as \\\|$/m);
  assert.doesNotMatch(broken.output, /no row in the plan/);
  assert.match(check(UNIT_ROW + MANUAL_ROW + '\n| FR-001 | short | unit |\n').output, /^row 3: 3 cells instead of 6$/m);
  assert.equal(check(UNIT_ROW + split.replace('a || b', 'a \\|\\| b')).status, 0);
  const other = '\n## Levels\n\n| Level | Command |\n|---|---|\n| unit | npm test || exit |\n';
  assert.equal(check(UNIT_ROW + MANUAL_ROW + other).status, 0);
});

test('several requirements in one row, and a plan without a requirements file', () => {
  assert.equal(check(UNIT_ROW.replace('FR-001', 'FR-001, FR-002')).status, 0);
  const alone = spawnSync(process.execPath, [SCRIPT_PATH, path.join(SCRATCH_BASE, 'no.md')], { encoding: 'utf8' });
  assert.equal(alone.status, 1);
  assert.match(alone.stderr, /^plan-check: no such file: [^\n]+\n$/);
});

test('no table, bad options and a missing plan argument end with one line', () => {
  assert.match(check('', { extraArguments: [] }).output, /no rows/);
  assert.equal(check(UNIT_ROW, { extraArguments: ['--nope'] }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT_PATH], { encoding: 'utf8' }).status, 2);
});

test('test-suite, tdd, test-coverage and playwright-e2e each keep their own trigger', () => {
  const descriptions = new Map(skillFiles(SKILLS_DIR).map((filePath) => readFrontmatter(filePath)).map((fields) => [fields.name, fields.description]));
  const own = descriptions.get('test-suite');
  assert.ok(own.length <= MAX_DESCRIPTION_CHARS, `${own.length} characters`);
  assert.match(own, /Not for .*\(tdd\)/);
  const namesWith = (pattern) => [...descriptions].filter(([, text]) => pattern.test(text.replace(/Not for .*/, ''))).map(([name]) => name);
  assert.deepEqual(namesWith(/\b(integration|smoke|UAT)\b/i), ['test-suite']);
  assert.deepEqual(namesWith(/\bTDD\b|test-first/), ['tdd']);
  assert.deepEqual(namesWith(/\bcoverage\b/i), ['test-coverage']);
  assert.deepEqual(namesWith(/\bE2E\b/), ['playwright-e2e']);
});

test('every level has its section in levels.md, foreign levels name their skill, and every skill named exists', () => {
  const levels = fs.readFileSync(path.join(SKILL_DIR, 'references', 'levels.md'), 'utf8');
  for (const name of ['unit', 'integration', 'contract', 'smoke', 'e2e', 'headless', 'live', 'uat']) assert.match(levels, new RegExp(`^\\| ${name} \\|`, 'm'), name);
  const text = levels + fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  for (const [, name] of text.matchAll(/\bskill ([a-z]+(?:-[a-z0-9]+)+|tdd|audit)\b/g)) assert.ok(fs.existsSync(path.join(SKILLS_DIR, name, 'SKILL.md')), name);
  for (const name of ['security-audit', 'web-quality-audit', 'performance-engineering', 'playwright-e2e', 'terminator-desktop', 'flake-triage', 'tdd', 'test-coverage']) {
    assert.ok(text.includes(`skill ${name}`), name);
  }
  assert.ok(readJson(path.join(SKILL_DIR, 'evals', 'evals.json')).evals.length >= 3);
});
