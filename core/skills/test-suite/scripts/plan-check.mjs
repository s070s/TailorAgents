// Checks a test plan (assets/test-plan-template.md): every requirement has a row, every named test exists, every test was
// seen to fail once and passes now, and what is not tested says why. Read-only; it runs no tests. Usage:
//   node plan-check.mjs <plan.md> [--requirements <REQUIREMENTS.md>] [--root <project folder>]
// Exit: 0 complete, 1 gaps (one line each) or a missing file, 2 bad arguments.
import fs from 'node:fs';
import path from 'node:path';

const FAILED_EXIT_CODE = 1;
const USAGE_EXIT_CODE = 2;
const USAGE_TEXT = 'usage: node plan-check.mjs <plan.md> [--requirements <REQUIREMENTS.md>] [--root <project folder>]';
const LEVELS = ['unit', 'integration', 'contract', 'smoke', 'e2e', 'headless', 'live', 'uat', 'none'];
const COLUMN_COUNT = 6;
const REQUIREMENT_ID = /\b(?:FR|NFR|BR|EC)-L?\d+\b/g;
const NOT_TESTED = 'not tested:';
const EMPTY_CELL = /^-?$/;

class UsageError extends Error {}
class FailedError extends Error {}

function parseArguments(argv) {
  const parsed = { plan: null, requirements: null, root: '.' };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--requirements' || argument === '--root') {
      if (argv[index + 1] === undefined) throw new UsageError(`${argument} needs a value`);
      parsed[argument.slice(2)] = argv[index + 1];
      index += 1;
    } else if (argument.startsWith('--') || parsed.plan !== null) throw new UsageError(USAGE_TEXT);
    else parsed.plan = argument;
  }
  if (parsed.plan === null) throw new UsageError(USAGE_TEXT);
  return parsed;
}

function readText(filePath) {
  if (!fs.existsSync(filePath)) throw new FailedError(`no such file: ${filePath}`);
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

// Every table row but the header and the line below it, each with its table's header. "\|" is a "|" inside a cell.
function tableRows(text) {
  const lines = text.split('\n').filter((line) => line.trim().startsWith('|'))
    .map((line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|')));
  const isDivider = (cells) => (cells ?? []).length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
  const rows = [];
  let header = [];
  lines.forEach((cells, index) => {
    if (isDivider(cells)) return;
    if (isDivider(lines[index + 1])) header = cells;
    else rows.push({ header, cells });
  });
  return rows;
}

// The rows of the tables headed "Requirement | Behaviour | Level | ...". A row with another number of cells stays in:
// skipped, its test would never be checked.
function planRows(text) {
  const rows = tableRows(text).filter(({ header }) => /^requirement/i.test(header[0]) && /^level$/i.test(header[2]));
  if (rows.length === 0) throw new FailedError('no rows under a "| Requirement | Behaviour | Level | Test | Seen failing | Result |" header in the plan');
  return rows.map(({ cells }) => {
    const [requirement, behaviour, level = '', testName, seenFailing, result] = cells;
    return { cellCount: cells.length, ids: requirement.match(REQUIREMENT_ID) ?? [], behaviour, level: level.toLowerCase(), testName, seenFailing, result };
  });
}

// The ids of REQUIREMENTS.md that still count: a row whose last cell starts with "dropped:" does not.
function liveRequirements(text) {
  return tableRows(text).map(({ cells }) => cells).filter((cells) => !cells.at(-1).startsWith('dropped:'))
    .map((cells) => cells[0].match(REQUIREMENT_ID)?.[0]).filter(Boolean);
}

// "`path` :: name": the file must exist and hold the name.
function testProblem(testName, root) {
  const [filePart, ...nameParts] = testName.replace(/`/g, '').split('::').map((part) => part.trim());
  const name = nameParts.join('::');
  if (filePart === '' || name === '') return 'the test needs the form `path` :: name';
  const filePath = path.join(root, filePart);
  if (!fs.existsSync(filePath)) return `no such file: ${filePart}`;
  return fs.readFileSync(filePath, 'utf8').includes(name) ? null : `"${name}" is not in ${filePart}`;
}

function rowProblem(row, root) {
  if (row.cellCount !== COLUMN_COUNT) {
    const hint = row.cellCount > COLUMN_COUNT ? '; write | inside a cell as \\|' : '';
    return `${row.cellCount} cells instead of ${COLUMN_COUNT}${hint}`;
  }
  if (!LEVELS.includes(row.level)) return `unknown level "${row.level}"; known: ${LEVELS.join(', ')}`;
  if (row.result.startsWith(NOT_TESTED)) return row.result === NOT_TESTED ? 'say why it is not tested' : null;
  if (row.level === 'none') return `level none needs the result "${NOT_TESTED} <why>"`;
  const problem = testProblem(row.testName, root);
  if (problem !== null) return problem;
  if (row.result === 'fail') return 'the test fails';
  if (row.result !== 'pass') return `result "${row.result}" is none of pass, fail, ${NOT_TESTED} <why>`;
  return EMPTY_CELL.test(row.seenFailing) ? 'the test was never seen to fail' : null;
}

function requirementProblems(rows, requirements) {
  const planned = new Set(rows.flatMap((row) => row.ids));
  const missing = requirements.filter((id) => !planned.has(id)).map((id) => `${id}: no row in the plan`);
  const unknown = rows.flatMap((row, index) => row.ids.filter((id) => !requirements.includes(id))
    .map((id) => `row ${index + 1}: ${id} is not in the requirements`));
  return [...missing, ...unknown];
}

function summaryLines(allRows) {
  const rows = allRows.filter((row) => row.cellCount === COLUMN_COUNT);
  const isTested = (row) => !row.result.startsWith(NOT_TESTED);
  const counts = LEVELS.map((level) => [level, rows.filter((row) => row.level === level && isTested(row)).length]);
  const levelText = counts.filter(([, count]) => count > 0).map(([level, count]) => `${level} ${count}`).join(', ');
  const untested = rows.filter((row) => !isTested(row))
    .map((row) => `${NOT_TESTED} ${[...row.ids, row.behaviour].join(' ')} (${row.result.slice(NOT_TESTED.length).trim()})`);
  return [`levels: ${levelText || 'no tests'}`, ...untested];
}

function main() {
  const parsed = parseArguments(process.argv.slice(2));
  const rows = planRows(readText(parsed.plan));
  const requirements = parsed.requirements === null ? null : liveRequirements(readText(parsed.requirements));
  const problems = rows.map((row, index) => [index + 1, rowProblem(row, parsed.root)])
    .filter(([, problem]) => problem !== null).map(([number, problem]) => `row ${number}: ${problem}`);
  if (requirements !== null) problems.push(...requirementProblems(rows, requirements));
  const requirementText = requirements === null ? '' : `, ${requirements.length} requirements`;
  const lastLine = problems.length > 0 ? `${problems.length} ${problems.length === 1 ? 'gap' : 'gaps'}` : `OK: ${rows.length} rows${requirementText}`;
  process.stdout.write(`${[...summaryLines(rows), ...problems, lastLine].join('\n')}\n`);
  if (problems.length > 0) process.exitCode = FAILED_EXIT_CODE;
}

try {
  main();
} catch (error) {
  process.stderr.write(`plan-check: ${String(error.message).split('\n')[0]}\n`);
  process.exitCode = error instanceof UsageError ? USAGE_EXIT_CODE : FAILED_EXIT_CODE;
}
