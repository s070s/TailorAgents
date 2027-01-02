// The model-fit skill: model-fit.mjs picks the start pair from the task's signals and this PC's record,
// steps up after a failure, and keeps a short record that names no project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, SCRATCH_BASE, describeEachClient } from '../support/rendered-clients.mjs';

const OUTCOME_LIMIT = 200;

describeEachClient(ALL_CLIENTS, (target) => {
  const SKILL_DIR = path.join(target.treeDir, 'skills', 'model-fit');
  const SCRIPT = path.join(SKILL_DIR, 'scripts', 'model-fit.mjs');
  // Codex keeps its config dir read-only but for projects/, so its record lies there
  const RECORD_DIR = target.id === 'codex' ? 'projects' : '';

  function withRecord(body) {
    return () => {
      const configDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'fit-'));
      const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args, '--config-dir', configDir], { encoding: 'utf8' });
      const ok = (...args) => {
        const result = run(...args);
        assert.equal(result.status, 0, result.stderr);
        return result.stdout;
      };
      const pick = (...args) => ok('pick', ...args).match(/^pick: (\S+)/)[1];
      body({ run, ok, pick, configDir, recordFile: path.join(configDir, RECORD_DIR, 'model-fit.json') });
    };
  }
  const SMALL = ['--kind', 'implement', '--size', 's', '--spec', 'clear', '--check', 'auto', '--risk', 'low'];

  test('without --config-dir the record lies in the config dir the skill is installed for', () => {
    const home = fs.mkdtempSync(path.join(SCRATCH_BASE, 'fit-home-'));
    const configDir = path.join(home, 'config');
    // Codex keeps its skills outside the config dir
    const skillsDir = path.join(target.id === 'codex' ? path.join(home, 'agents') : configDir, 'skills');
    const script = path.join(skillsDir, 'model-fit', 'scripts', 'model-fit.mjs');
    for (const [from, to] of [[SCRIPT, script], [path.join(target.treeDir, 'scripts', 'workflow.mjs'), path.join(configDir, 'scripts', 'workflow.mjs')]]) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
    const env = { ...process.env, CODEX_HOME: configDir };
    delete env.AGENTS_CONFIG_DIR;
    const result = spawnSync(process.execPath, [script, 'record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'first'], { encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(path.join(configDir, RECORD_DIR, 'model-fit.json')));
    // the shell guard refuses a command that names the config folder
    assert.doesNotMatch(fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8'), /--config-dir/);
  });

  test('pick: the start pair follows kind, size, spec, check and risk', withRecord(({ pick }) => {
    assert.equal(pick('--kind', 'search', '--risk', 'low'), 'haiku/low');
    assert.equal(pick('--kind', 'mechanical', '--risk', 'low'), 'haiku/low');
    assert.equal(pick('--kind', 'docs', '--risk', 'low'), 'haiku/medium');
    assert.equal(pick(...SMALL), 'haiku/medium');
    assert.equal(pick('--kind', 'implement', '--size', 's', '--spec', 'clear', '--check', 'manual', '--risk', 'low'), 'haiku/high');
    assert.equal(pick('--kind', 'implement', '--size', 'm', '--spec', 'clear', '--check', 'auto', '--risk', 'low'), 'sonnet/medium');
    assert.equal(pick('--kind', 'implement', '--size', 'l', '--spec', 'clear', '--check', 'auto', '--risk', 'low'), 'sonnet/high');
    assert.equal(pick('--kind', 'implement', '--size', 's', '--spec', 'open', '--check', 'auto', '--risk', 'low'), 'opus/medium');
    assert.equal(pick('--kind', 'debug', '--check', 'auto', '--risk', 'low'), 'sonnet/high');
    assert.equal(pick('--kind', 'design'), 'opus/high');
    for (const kind of ['review', 'security', 'release']) assert.equal(pick('--kind', kind), 'opus/high', kind);
    assert.equal(pick(...SMALL, '--risk', 'high'), 'opus/high');
  }));

  test('pick: signals left out count as the harder case', withRecord(({ pick }) => {
    assert.equal(pick('--kind', 'implement', '--risk', 'low'), pick('--kind', 'implement', '--size', 'm', '--spec', 'open', '--check', 'manual', '--risk', 'low'));
    assert.equal(pick('--kind', 'design'), pick('--kind', 'design', '--risk', 'high'));
  }));

  test('pick and record: --risk is asked for where it changes the floor, never taken as low', withRecord(({ run, ok }) => {
    for (const kind of ['search', 'mechanical', 'docs', 'implement', 'debug']) {
      for (const args of [['pick', '--kind', kind], ['record', '--kind', kind, '--pair', 'haiku/medium', '--outcome', 'first']]) {
        const result = run(...args);
        assert.equal(result.status, 2, args.join(' '));
        assert.match(result.stderr, /--risk must be low\|high/, args.join(' '));
      }
    }
    for (const kind of ['review', 'security', 'release', 'design']) ok('pick', '--kind', kind);
  }));

  test('record: a design whose risk was left out never falls below opus/high', withRecord(({ ok, pick }) => {
    for (let index = 0; index < 3; index += 1) ok('record', '--kind', 'design', '--pair', 'opus/high', '--outcome', 'first');
    assert.equal(pick('--kind', 'design'), 'opus/high');
  }));

  test('pick: ultracode only for many independent parts that must all be covered', withRecord(({ ok }) => {
    assert.match(ok('pick', ...SMALL), /ultracode=off/);
    assert.match(ok('pick', ...SMALL, '--parts', '12'), /ultracode=off/);
    assert.match(ok('pick', ...SMALL, '--parts', '5', '--exhaustive'), /ultracode=off/);
    assert.match(ok('pick', ...SMALL, '--parts', '6', '--exhaustive'), /ultracode=on/);
  }));

  test('next: one step up the ladder, to opus/high at least after the second failed pair, and an end', withRecord(({ ok, run }) => {
    const next = (...args) => ok('next', ...args).trim().split('\n')[0];
    assert.equal(next('--from', 'haiku/low'), 'next: haiku/medium');
    assert.equal(next('--from', 'haiku/high'), 'next: sonnet/medium');
    assert.equal(next('--from', 'sonnet/high'), 'next: opus/medium');
    assert.equal(next('--from', 'haiku/medium', '--failed-pairs', '2'), 'next: opus/high');
    assert.equal(next('--from', 'opus/high', '--failed-pairs', '3'), 'next: opus/xhigh');
    assert.equal(next('--from', 'opus/xhigh'), 'next: fable/high');
    // a pair off the ladder steps to the first rung above it
    assert.equal(next('--from', 'sonnet/low'), 'next: sonnet/medium');
    assert.equal(next('--from', 'opus/low'), 'next: opus/medium');
    assert.equal(next('--from', 'sonnet/max'), 'next: opus/medium');
    const top = run('next', '--from', 'fable/xhigh');
    assert.equal(top.status, 3);
    assert.match(top.stdout, /no stronger pair/);
  }));

  test('record: two failures in the last five start that kind of task one rung higher', withRecord(({ ok, pick }) => {
    const record = (outcome) => ok('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', outcome);
    record('failed');
    assert.equal(pick(...SMALL), 'haiku/medium');
    record('failed');
    assert.equal(pick(...SMALL), 'haiku/high');
    // another kind of task keeps its own record
    assert.equal(pick('--kind', 'docs', '--risk', 'low'), 'haiku/medium');
    for (let index = 0; index < 4; index += 1) record('first');
    assert.equal(pick(...SMALL), 'haiku/medium');
  }));

  test('record: three clean first tries in a row try one rung lower, unless that rung failed or a floor holds', withRecord(({ ok, pick }) => {
    const MEDIUM = ['--kind', 'implement', '--size', 'm', '--spec', 'clear', '--check', 'auto', '--risk', 'low'];
    const record = (signals, pair, outcome) => ok('record', ...signals, '--pair', pair, '--outcome', outcome);
    for (let index = 0; index < 3; index += 1) record(MEDIUM, 'sonnet/medium', 'first');
    assert.equal(pick(...MEDIUM), 'haiku/high');
    record(MEDIUM, 'haiku/high', 'failed');
    assert.equal(pick(...MEDIUM), 'sonnet/medium');
    for (let index = 0; index < 3; index += 1) record(['--kind', 'security'], 'opus/high', 'first');
    assert.equal(pick('--kind', 'security'), 'opus/high');
  }));

  test('record: fixed is no clean first try and no failure', withRecord(({ ok, pick }) => {
    for (let index = 0; index < 4; index += 1) ok('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'fixed');
    assert.equal(pick(...SMALL), 'haiku/medium');
  }));

  test('record: writes only where the client may write, and pick reads it back', withRecord(({ ok, pick, configDir, recordFile }) => {
    for (let index = 0; index < 2; index += 1) ok('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'failed');
    assert.deepEqual(fs.readdirSync(configDir), [RECORD_DIR || 'model-fit.json']);
    assert.ok(fs.existsSync(recordFile));
    assert.equal(pick(...SMALL), 'haiku/high');
  }));

  test('stats names the record file, also before the first task, and the skill points there', withRecord(({ ok, recordFile }) => {
    assert.equal(ok('stats'), `record: ${recordFile}\nno tasks recorded yet\n`);
    assert.match(fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8'), /`stats` prints its path/);
  }));

  test('the record holds signals, pair, outcome and day only, and stays short; stats sums it up', withRecord(({ ok, recordFile }) => {
    ok('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'first');
    const entries = JSON.parse(fs.readFileSync(recordFile, 'utf8')).outcomes;
    assert.deepEqual(Object.keys(entries[0]), ['task', 'pair', 'outcome', 'day']);
    assert.equal(entries[0].task, 'implement s clear auto low');
    fs.writeFileSync(recordFile, JSON.stringify({ outcomes: Array.from({ length: OUTCOME_LIMIT + 20 }, () => entries[0]) }));
    ok('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'failed');
    const kept = JSON.parse(fs.readFileSync(recordFile, 'utf8')).outcomes;
    assert.equal(kept.length, OUTCOME_LIMIT);
    assert.equal(kept.at(-1).outcome, 'failed');
    assert.match(ok('stats'), /implement s clear auto low\s+haiku\/medium\s+first 199\s+fixed 0\s+failed 1/);
  }));

  test('a damaged record is named, not overwritten, and pick goes on without it', withRecord(({ run, recordFile }) => {
    fs.mkdirSync(path.dirname(recordFile), { recursive: true });
    fs.writeFileSync(recordFile, '{ broken');
    const pick = run('pick', ...SMALL);
    assert.equal(pick.status, 0);
    assert.match(pick.stdout, /^pick: haiku\/medium/);
    assert.match(pick.stderr, /record not read/);
    assert.equal(run('record', ...SMALL, '--pair', 'haiku/medium', '--outcome', 'first').status, 1);
    assert.equal(fs.readFileSync(recordFile, 'utf8'), '{ broken');
  }));

  test('bad input exits 2 and names what is allowed', withRecord(({ run, recordFile }) => {
    const bad = [[], ['guess'], ['pick'], ['pick', '--kind', 'magic'], ['pick', '--kind', 'docs', '--size', 'xl'], ['pick', '--kind', 'docs', '--risk', 'low', '--parts', '0'],
      ['pick', '--kind', 'docs', '--colour', 'red'], ['next'], ['next', '--from', 'gpt/high'], ['next', '--from', 'opus/high', '--failed-pairs', 'x'],
      ['record', '--kind', 'docs', '--risk', 'low', '--pair', 'opus/high'], ['record', '--kind', 'docs', '--risk', 'low', '--pair', 'opus', '--outcome', 'first'], ['pick', '--kind']];
    for (const args of bad) assert.equal(run(...args).status, 2, args.join(' '));
    assert.match(run('pick', '--kind', 'magic').stderr, /search\|mechanical\|docs\|implement\|debug\|design\|review\|security\|release/);
    assert.equal(fs.existsSync(recordFile), false);
  }));

  test('the skill text: one fix or one fresh try per pair, then step up, and what counts as done', () => {
    const skill = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
    assert.match(skill, /one fix round or one fresh try, never both/);
    assert.match(skill, /every acceptance criterion/);
    assert.match(skill, /no pair can promise/);
    assert.match(skill, /prompt cache/);
    assert.match(skill, /only a hint/);
  });
});
