// core/skills/audit/scripts/rounds.mjs: the table of the audit rounds and whether another round runs; and the texts that
// keep the rounds, the personas and the owner's OK in one place. The script holds no slots, so it runs from core/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_DIR, SCRATCH_BASE } from '../support/rendered-clients.mjs';
import { readFrontmatter, readJson, skillFiles } from '../support/tree-files.mjs';

const SKILLS_DIR = path.join(REPO_DIR, 'core', 'skills');
const SCRIPT_PATH = path.join(SKILLS_DIR, 'audit', 'scripts', 'rounds.mjs');

function runRounds(state) {
  const folder = fs.mkdtempSync(path.join(SCRATCH_BASE, 'audit rounds-'));
  const stateFile = path.join(folder, 'rounds.json');
  try {
    fs.writeFileSync(stateFile, typeof state === 'string' ? state : JSON.stringify(state));
    return spawnSync(process.execPath, [SCRIPT_PATH, stateFile], { encoding: 'utf8' });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  }
}

// The last line: "next: ..." or "stop: ...".
function verdict(state) {
  const result = runRounds(state);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trimEnd().split('\n').at(-1);
}

const round = (changes = {}) => ({ full: true, tested: 'areas 1 and 3', found: 4, confirmed: 2, new: {}, fixed: 2, open: {}, ...changes });
const untilClean = (done, changes = {}) => ({ rounds: 'until-clean', limit: 5, severity: 'medium', fixing: true, done, ...changes });

test('a number of rounds runs that many, also when a round finds nothing', () => {
  assert.equal(verdict({ rounds: 3, fixing: false, done: [] }), 'next: round 1 of 3');
  assert.equal(verdict({ rounds: 3, fixing: false, done: [round(), round()] }), 'next: round 3 of 3');
  assert.equal(verdict({ rounds: 3, fixing: false, done: [round(), round(), round()] }), 'stop: all 3 rounds are done');
  assert.equal(verdict({ rounds: 1, fixing: false, done: [round()] }), 'stop: the 1 round is done');
});

test('until-clean ends when a full round finds nothing new at or above the severity and nothing such is open', () => {
  assert.equal(verdict(untilClean([])), 'next: round 1, until clean, at most 5');
  assert.equal(verdict(untilClean([round({ new: { high: 1 } })])), 'next: round 2, until clean, at most 5');
  assert.equal(verdict(untilClean([round({ new: { high: 1 } }), round({ new: { low: 2 }, open: { low: 2 } })])),
    'stop: clean. Round 2, a full round, found nothing new at or above medium. This does not prove that there are no faults.');
});

test('until-clean: a round that was not full never counts as clean', () => {
  const state = untilClean([round({ full: false, why: 'one auditor died' })]);
  assert.equal(verdict(state), 'next: round 2, until clean, at most 5');
  assert.match(runRounds(state).stdout, /\| 1 \(not full: one auditor died\) \|/);
});

test('until-clean with a fault that cannot be fixed ends at the limit and says that it is not clean', () => {
  const withOpenFault = round({ open: { high: 1 } });
  assert.equal(verdict(untilClean([withOpenFault, withOpenFault], { limit: 3 })), 'next: round 3, until clean, at most 3');
  assert.equal(verdict(untilClean([withOpenFault, withOpenFault, withOpenFault], { limit: 3 })),
    'stop: the limit of 3 rounds is reached, not clean: the last round found 0 new at or above medium, 1 still open');
});

test('until-clean without fixing ends when nothing new is found, and names what is open', () => {
  assert.equal(verdict(untilClean([round({ open: { high: 2 } })], { fixing: false })),
    'stop: clean. Round 1, a full round, found nothing new at or above medium. This does not prove that there are no faults. 2 found earlier still open.');
});

test('the added stop conditions: the first one met ends the run', () => {
  const withStop = (stop, done) => ({ rounds: 9, fixing: true, stop, done });
  assert.equal(verdict(withStop({ no_open_from: 'high' }, [round({ open: { high: 1 } })])), 'next: round 2 of 9');
  assert.equal(verdict(withStop({ no_open_from: 'high' }, [round({ open: { medium: 1 } })])), 'stop: nothing at or above high is open');
  assert.equal(verdict(withStop({ quiet_rounds: 2 }, [round({ new: { low: 1 } }), round()])), 'next: round 3 of 9');
  assert.equal(verdict(withStop({ quiet_rounds: 2 }, [round(), round()])), 'stop: 2 full rounds in a row without a new confirmed finding');
  assert.equal(verdict(withStop({ until: '2001-01-01T00:00:00Z' }, [round()])), 'stop: the time limit 2001-01-01T00:00:00Z is reached');
  assert.equal(verdict(withStop({ until: '2999-01-01T00:00:00Z' }, [round()])), 'next: round 2 of 9');
  assert.equal(verdict(withStop({ usage_reached: true }, [round()])), 'stop: the usage limit is reached');
});

test('the table has one line per round with what was tested, found, confirmed, fixed and open', () => {
  const { stdout } = runRounds({ rounds: 2, fixing: true, done: [round({ new: { critical: 1, low: 1 }, open: { low: 1 }, tested: 'cart | personas: 2' })] });
  const lines = stdout.split('\n');
  assert.equal(lines[0], '| Round | Tested | Found | Confirmed | New | Fixed | Open |');
  assert.equal(lines[2], '| 1 | cart / personas: 2 | 4 | 2 | 1 critical, 1 low | 2 | 1 low |');
});

test('a state file that is wrong ends with one line and exit 1, no file with exit 2', () => {
  const wrongStates = ['{', '[]', { rounds: 0, fixing: true, done: [] }, { rounds: 'until-clean', severity: 'medium', fixing: true, done: [] },
    { rounds: 'until-clean', limit: 5, severity: 'bad', fixing: true, done: [] }, { rounds: 2, done: [] }, { rounds: 2, fixing: true },
    { rounds: 2, fixing: true, done: [round({ new: { huge: 1 } })] }, { rounds: 2, fixing: true, done: [round({ found: -1 })] },
    { rounds: 2, fixing: true, done: [round({ full: false })] }, { rounds: 2, fixing: true, stop: { until: 'soon' }, done: [] },
    { rounds: 2, fixing: true, stop: { quiet: 2 }, done: [] }];
  for (const state of wrongStates) {
    const result = runRounds(state);
    assert.equal(result.status, 1, JSON.stringify(state));
    assert.match(result.stderr, /^rounds: [^\n]+\n$/);
  }
  assert.equal(spawnSync(process.execPath, [SCRIPT_PATH], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT_PATH, path.join(SCRATCH_BASE, 'none.json')], { encoding: 'utf8' }).status, 1);
});

test('the example state in rounds.md runs through the script', () => {
  const text = fs.readFileSync(path.join(SKILLS_DIR, 'audit', 'references', 'rounds.md'), 'utf8');
  const example = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(text)[1]);
  assert.match(verdict(example), /^(next|stop): /);
});

test('the audit skill: one audit without a number, one yes for fixing, personas from their two skills, and its own trigger', () => {
  const skill = fs.readFileSync(path.join(SKILLS_DIR, 'audit', 'SKILL.md'), 'utf8');
  assert.match(skill, /no number → one audit/i);
  assert.match(skill, /references\/rounds\.md/);
  const rounds = fs.readFileSync(path.join(SKILLS_DIR, 'audit', 'references', 'rounds.md'), 'utf8');
  for (const name of ['persona-users', 'persona-roles']) assert.ok(rounds.includes(`skill ${name}`), name);
  assert.match(rounds, /asked once, before round 1/);
  const auditTriggers = skillFiles(SKILLS_DIR).map((filePath) => readFrontmatter(filePath))
    .filter((fields) => /\baudit (a|the) (project|app)\b|\brounds\b/i.test(fields.description)).map((fields) => fields.name);
  assert.deepEqual(auditTriggers, ['audit']);
  const names = readJson(path.join(SKILLS_DIR, 'audit', 'evals', 'evals.json')).evals.map((entry) => entry.name);
  for (const name of ['three-rounds', 'until-clean-ends-clean', 'until-clean-ends-at-the-limit', 'automatic-audits-off']) assert.ok(names.includes(name), name);
});
