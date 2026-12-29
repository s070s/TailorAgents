// Checks the references into docs/OPENCODE-FACTS.md (audit3 K1-01, Z3-06): docs/CLIENT-FACTS.md names a section and a
// row of it (`OPENCODE-FACTS §<n> (<row>)`), never a line number, which an edit above the row moves; every such section
// exists and holds the row's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLIENT_FACTS = fs.readFileSync(path.join(REPO_DIR, 'docs', 'CLIENT-FACTS.md'), 'utf8');
// the other files that cite the OpenCode facts
const CITING_FILES = ['docs/CLIENT-FACTS.md', '.agents/project/DESIGN.md', 'README.md', 'AGENTS.md'];
const OPENCODE_FACTS = fs.readFileSync(path.join(REPO_DIR, 'docs', 'OPENCODE-FACTS.md'), 'utf8');
// `docs/OPENCODE-FACTS.md:56` or `DESIGN.md:24`: a reference by line number
const LINE_REFERENCE = /(?:OPENCODE-FACTS|DESIGN)\.md:\d/g;
// `OPENCODE-FACTS §4 (Skills)`: a section number and the row's words
const SECTION_REFERENCE = /OPENCODE-FACTS §(\d+) \(([^)]+)\)/g;

// The text of each numbered section (`## 4. Agents, commands, skills` up to the next `## `), by its number.
function sectionsByNumber(markdown) {
  const sections = new Map();
  for (const part of markdown.split(/^## /m).slice(1)) {
    const number = /^(\d+)\./.exec(part);
    if (number) sections.set(number[1], part);
  }
  return sections;
}

test('no doc names a line of OPENCODE-FACTS.md or DESIGN.md', () => {
  for (const file of CITING_FILES) {
    const text = fs.readFileSync(path.join(REPO_DIR, file), 'utf8');
    assert.deepEqual(text.match(LINE_REFERENCE) || [], [], file);
  }
});

test('every OPENCODE-FACTS section reference names a section that holds the row', () => {
  const sections = sectionsByNumber(OPENCODE_FACTS);
  const references = [...CLIENT_FACTS.matchAll(SECTION_REFERENCE)];
  assert.ok(references.length > 0, 'the OpenCode rows of CLIENT-FACTS cite OPENCODE-FACTS by section');
  for (const [reference, number, row] of references) {
    assert.ok(sections.has(number), `${reference}: OPENCODE-FACTS.md has no section ${number}`);
    assert.ok(sections.get(number).toLowerCase().includes(row.toLowerCase()), `${reference}: section ${number} does not hold "${row}"`);
  }
});

// PARITY.md names CLIENT-FACTS rows as `Codex "Plan tool"` (also `Codex and Copilot "Plugins"` and lists of these in one
// bracket), as `row "..."` and as `Copilot gaps`, and OPENCODE-FACTS sections as `§5, §8`.
const PARITY = fs.readFileSync(path.join(REPO_DIR, 'docs', 'PARITY.md'), 'utf8');
const CLIENT_SECTIONS = { 'Claude Code': 'Claude Code', OpenCode: 'OpenCode 2', Copilot: 'GitHub Copilot CLI', Codex: 'OpenAI Codex CLI' };
const CLIENT = '(Claude Code|OpenCode|Copilot|Codex)';
const ROW_REFERENCE = new RegExp(`\\b${CLIENT}(?: and ${CLIENT})? "([^"]+)"`, 'g');
const BARE_ROW_REFERENCE = /\brow "([^"]+)"/g;
const GAPS_REFERENCE = new RegExp(`CLIENT-FACTS ${CLIENT} gaps`, 'g');
const SECTION_LIST_REFERENCE = /OPENCODE-FACTS §\d+(?:, §\d+)*/g;
// fewer matches mean a pattern above has stopped seeing a form PARITY.md uses
const MINIMUM_ROW_REFERENCES = 30;

// The text of one client's part of CLIENT-FACTS.md, from its `## ` heading to the next one.
function clientSection(client) {
  const part = CLIENT_FACTS.split(/^## /m).find(text => text.startsWith(CLIENT_SECTIONS[client]));
  assert.ok(part, `CLIENT-FACTS.md has no section for ${client}`);
  return part;
}

// The first cells of a part's table rows.
const rowNames = text => [...text.matchAll(/^\| (.*?) \|/gm)].map(match => match[1].toLowerCase());
const holdsRow = (text, row) => rowNames(text).some(name => name.includes(row.toLowerCase()));

test('every CLIENT-FACTS row and gaps reference of PARITY.md names a row that is there', () => {
  const missing = [];
  const rows = [...PARITY.matchAll(ROW_REFERENCE)];
  for (const [reference, first, second, row] of rows) {
    for (const client of [first, second].filter(Boolean)) {
      if (!holdsRow(clientSection(client), row)) missing.push(`${reference} (${client})`);
    }
  }
  for (const [reference, row] of PARITY.matchAll(BARE_ROW_REFERENCE)) {
    if (!holdsRow(CLIENT_FACTS, row)) missing.push(reference);
  }
  for (const [reference, client] of PARITY.matchAll(GAPS_REFERENCE)) {
    if (!clientSection(client).includes('### Gaps and workarounds')) missing.push(reference);
  }
  assert.deepEqual([...new Set(missing)], []);
  assert.ok(rows.length >= MINIMUM_ROW_REFERENCES, `only ${rows.length} row references found`);
});

test('every OPENCODE-FACTS section number in PARITY.md exists', () => {
  const sections = sectionsByNumber(OPENCODE_FACTS);
  const numbers = [...PARITY.matchAll(SECTION_LIST_REFERENCE)].flatMap(([list]) => [...list.matchAll(/§(\d+)/g)].map(match => match[1]));
  assert.ok(numbers.length > 0, 'PARITY.md cites OPENCODE-FACTS by section');
  assert.deepEqual(numbers.filter(number => !sections.has(number)), []);
});
