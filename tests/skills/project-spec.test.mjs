// The spec templates of skill project-spec: every section is there once, numbered without gaps, with a size and a hint. Run:
// node --test "tests/skills/project-spec.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SKILL_DIR = path.join(import.meta.dirname, '..', '..', 'core', 'skills', 'project-spec');
const GENERAL = 'spec-template.md';
const GAME = 'spec-template-game.md';
// sections per part, in order
const GENERAL_PARTS = [6, 8, 6, 14, 12, 8, 10, 8, 7, 6, 6, 8, 9, 8];
const GAME_PARTS = [20];
const GAME_PART_NUMBER = 15;
const SIZES = ['prototype', 'mvp', 'full'];
const [MVP_LOWEST, MVP_HIGHEST] = [30, 40];
const KINDS = ['Web', 'Mobile', 'Desktop', 'Command line', 'Library', 'Service', 'Data pipeline', 'Embedded', 'AI'];

const readText = (...parts) => fs.readFileSync(path.join(SKILL_DIR, ...parts), 'utf8').replaceAll('\r\n', '\n');

// Every `### 4.2 Name (size)` heading with the line under it.
function sectionsOf(text) {
  const lines = text.split('\n');
  return lines.flatMap((line, index) => {
    const match = /^### (\d+)\.(\d+) (.+) \((\w+)\)$/.exec(line);
    if (!match) return [];
    const [, part, number, name, size] = match;
    return [{ id: `${part}.${number}`, name, size, hint: lines[index + 1] ?? '' }];
  });
}

function checkedSections(file, counts, firstPart) {
  const text = readText('references', file);
  const sections = sectionsOf(text);
  const expected = counts.flatMap((count, index) => Array.from({ length: count }, (_, position) => `${firstPart + index}.${position + 1}`));
  assert.deepEqual(sections.map(section => section.id), expected);
  assert.equal(text.split('\n').filter(line => line.startsWith('### ')).length, sections.length, 'a heading without number or size');
  for (const section of sections) {
    assert.ok(SIZES.includes(section.size), `${section.id}: size ${section.size}`);
    assert.match(section.hint, /^<.{20,}>$/, `${section.id} has no hint`);
  }
  const names = sections.map(section => section.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, 'a section name twice');
  return sections;
}

test('the general template has 116 sections in 14 parts, 30 to 40 of them for an MVP', () => {
  const sections = checkedSections(GENERAL, GENERAL_PARTS, 1);
  assert.equal(sections.length, 116);
  const upTo = size => sections.filter(section => SIZES.indexOf(section.size) <= SIZES.indexOf(size)).length;
  assert.ok(upTo('mvp') >= MVP_LOWEST && upTo('mvp') <= MVP_HIGHEST, `${upTo('mvp')} sections for an MVP`);
  assert.ok(upTo('prototype') < MVP_LOWEST);
});

test('the game template adds part 15 with 20 sections', () => {
  assert.equal(checkedSections(GAME, GAME_PARTS, GAME_PART_NUMBER).length, 20);
});

test('the skill names both templates with their counts, and the template covers every kind of software', () => {
  const skill = readText('SKILL.md');
  assert.match(skill, /116 sections/);
  assert.match(skill, /20 sections/);
  for (const file of [GENERAL, GAME]) assert.ok(skill.includes(`references/${file}`), file);
  const template = readText('references', GENERAL);
  for (const kind of KINDS) assert.match(template, new RegExp(`^\\| ${kind}`, 'm'), kind);
  assert.match(template, /^## Left out$/m);
});
