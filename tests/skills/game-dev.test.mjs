// Checks the text of the game-dev skill in every client's render: its table and its references folder name the same
// files, every skill it hands over to exists, and no topic file names a client-only tool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

const SKILL_WORD = /`([a-z]+(?:-[a-z]+)*)`/g;
const SKILL_REFERENCE = /\bskills? `?([a-z]+(?:-[a-z]+)+)/g;
const CLIENT_ONLY_WORDS = /AskUserQuestion|mcp__|\.claude\/|\bGlob\b|\bGrep\b/;

describeEachClient(ALL_CLIENTS, target => {
  const skillsDir = path.join(target.treeDir, 'skills');
  const skillFolder = path.join(skillsDir, 'game-dev');
  const body = fs.readFileSync(path.join(skillFolder, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const topicFiles = fs.readdirSync(path.join(skillFolder, 'references')).sort();
  const skillExists = name => fs.existsSync(path.join(skillsDir, name, 'SKILL.md'));

  test('the topic table names every reference file once and no other', () => {
    const named = [...body.matchAll(/`references\/([a-z-]+\.md)`/g)].map(match => match[1]).sort();
    assert.deepEqual(named, topicFiles);
  });

  test('every skill of the "Not here" table exists', () => {
    const rows = body.split('\n## Not here\n')[1].split('\n## ')[0].split('\n').filter(line => line.startsWith('| ')).slice(1);
    assert.ok(rows.length > 0);
    const names = rows.flatMap(row => [...row.split('|')[2].matchAll(SKILL_WORD)].map(match => match[1])).filter(name => name !== 'games');
    assert.deepEqual(names.filter(name => !skillExists(name)), []);
  });

  test('no topic file keeps engine rules under an engine heading: they are in the engine guides of tech-guides', () => {
    const engineHeadings = topicFiles.flatMap(fileName => fs.readFileSync(path.join(skillFolder, 'references', fileName), 'utf8')
      .split(/\r?\n/).filter(line => /^#+ .*\b(Godot|Unity|Unreal)\b/.test(line)).map(line => `${fileName}: ${line}`));
    assert.deepEqual(engineHeadings, []);
  });

  test('skill audit points its game areas at topic files that this skill has', () => {
    const areas = fs.readFileSync(path.join(skillsDir, 'audit', 'references', 'areas.md'), 'utf8').replace(/\r\n/g, '\n');
    const line = areas.split('\n## 2. Game Development\n')[1].split('\n## ')[0].split('\n').find(text => text.startsWith('Method per area: skill game-dev'));
    assert.ok(line, 'section 2 names the topic files');
    const named = [...line.matchAll(/\b([a-z-]+\.md)\b/g)].map(match => match[1]);
    assert.ok(named.length > 0);
    assert.deepEqual(named.filter(name => !topicFiles.includes(name)), []);
  });

  test('the start rules stand in SKILL.md only: no topic file repeats the "not assessed" sentence', () => {
    assert.match(body, /"not assessed: <what is missing>"/);
    const repeating = topicFiles.filter(fileName => /not assessed: <what/.test(fs.readFileSync(path.join(skillFolder, 'references', fileName), 'utf8')));
    assert.deepEqual(repeating, []);
  });

  test('an open blocker or a check left unrun is never hidden by the order of a verdict', () => {
    const topic = fileName => fs.readFileSync(path.join(skillFolder, 'references', fileName), 'utf8').replace(/\r\n/g, '\n');
    const signOff = topic('playtest-and-qa.md').split('\n').find(line => line.startsWith('Sign-off, first match:'));
    assert.ok(signOff.indexOf('not approved') > 0 && signOff.indexOf('not approved') < signOff.indexOf('not assessed'), signOff);
    assert.match(topic('stages-and-release.md'), /`\[\?\]`[^\n]*never READY/);
  });

  for (const fileName of topicFiles) {
    test(`${fileName}: has a title and gotchas, names only skills that exist and no client-only tool`, () => {
      const text = fs.readFileSync(path.join(skillFolder, 'references', fileName), 'utf8').replace(/\r\n/g, '\n');
      assert.match(text, /^# \S/);
      assert.match(text, /\n## Gotchas\n/);
      assert.doesNotMatch(text, CLIENT_ONLY_WORDS);
      const missing = [...text.matchAll(SKILL_REFERENCE)].map(match => match[1]).filter(name => !skillExists(name));
      assert.deepEqual(missing, []);
    });
  }
});
