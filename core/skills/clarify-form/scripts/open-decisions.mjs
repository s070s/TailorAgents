#!/usr/bin/env node
// Gathers the decisions a project still waits for, from what is marked in its files. Read-only; Node 24, no
// dependencies.
//
//   node open-decisions.mjs [--repo <folder>] [--tasks <folder>] [--file <file>]... [--json]
//   node open-decisions.mjs ... --since <earlier --json output>     also: what is answered since, and what that unblocks
//
// Read are the task files (.agents/project/tasks, or --tasks) and the Markdown files of .agents/project, docs and the
// project folder itself; --file adds one more, such as a ledger or wip.md. An entry counts as open when it is
//   - a task with the status blocked_owner,
//   - an item or table row under a heading "Open questions" or "Open decisions" (also a line of only those words in bold),
//   - a line with OPEN:, DECISION NEEDED: or TBD,
//   - an item "blocked (owner)" of a ledger entry or written into a table cell, each read on its own; in a ledger the
//     newest entry that names its ID with a status decides,
//   - a table row whose cell says "owner decision", "owner" in a Status or Route column (an audit registry), or
//     "blocked (owner)" or "blocked_owner" there (a ledger's table of what is running),
// and it is answered when it is struck through, ticked [x], holds an answer in an Answer column (or a Decision column
// beside a Question, Topic or Title column), or says "Answered <date>: ..." (also decided, resolved, dropped; without a
// date only where a sentence or cell starts and not in a question). Under an open heading or with an open mark an
// assumption (A-###) is none. The same ID in two places is one decision, answered in one of them is answered; one Q-###
// over two different questions stays two.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { findTaskFolder, gitFolders, readTaskFiles } from '../../progress-report/scripts/task-sources.mjs';

const EXIT_USAGE = 2;
const MAX_TEXT_CHARS = 300;
const PROJECT_FOLDER = path.join('.agents', 'project');
// tasks: read as task files; archive: closed work
const SKIPPED_FOLDERS = new Set(['tasks', 'archive', 'node_modules', '.git']);
// generated from the task files
const SKIPPED_FILES = new Set(['TASKS.md']);
const CLOSED_STATUSES = new Set(['done', 'dropped']);
const OPTIONS = {
  repo: { type: 'string' }, tasks: { type: 'string' }, file: { type: 'string', multiple: true },
  since: { type: 'string' }, json: { type: 'boolean' },
};

const HEADING = /^(#{1,6})\s+(.*)$/;
const OPEN_HEADING = /\bopen (?:questions?|decisions?)\b/i;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const OPEN_MARK = /\b(?:OPEN(?: QUESTION| DECISION)?|DECISION NEEDED)\s*:|\bTBD\b/;
const BOLD_LINE = /^\s*(\*\*|__)\s*(.+?)\s*:?\s*\1\s*:?\s*$/;
const OPEN_TITLE = /^open (?:questions?|decisions?)$/i;
// the level of a bold line that heads a section: every # heading ends it
const BOLD_LEVEL = 7;
const LEDGER_MARK = /\b([A-Za-z][\w.]*(?:-[\w.]+)+):?\s+(?:blocked \(owner\)|blocked_owner)/i;
// an item of a ledger entry with its status
const ITEM_STATE = /\b([A-Za-z][\w.]*(?:-[\w.]+)+):?\s+(blocked \(owner\)|blocked_owner|(?:todo|in-progress|in-review|done|merged|dropped|stale|wrong|blocked)\b)/gi;
// where the text of an item ends, and from where an entry quotes or plans instead of telling a state
const ENTRY_LABEL = /\bDecisions:|\bOWNER\s*[(:]|\bIn flight:|\bRESUME:/g;
const QUOTE_OR_PLAN = /\bOWNER\s*[(:]|\bRESUME:/;
const LEDGER_NAME = /ledger/i;
const RESUME_LINE = /(?:^|\n)RESUME:/;
const BLOCKED_BY_OWNER = /^[*_~\s]*blocked(?: \(owner\)|_owner)/i;
const DECISION_CELL = /^(?:owner decision|open decision|open question|decision needed)$/i;
const OWNER_CELL = /^owner$/i;
const STATE_COLUMN = /^(?:route|status|state)$/i;
const ANSWER_COLUMN = /^answer$/i;
const DECISION_COLUMN = /^decision$/i;
const QUESTION_COLUMN = /^(?:question|topic|title)$/i;
const NO_ANSWER = /^(?:|[-\u2013\u2014?]|tbd|open|none yet)$/i;
const TABLE_RULE = /^\s*\|[\s|:-]+\|?\s*$/;
const CLOSED_MARK = /~~|\[x\]/i;
const TICKED_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+\[x\]/i;
const DATED_ANSWER = /\b(?:answered|answer|decided|resolved|dropped)\b\s*\(?\d{4}-\d{2}-\d{2}\)?\s*:\s*\S|\b(?:answered|decided|resolved|dropped)\s+\(?(?:\d{4}-\d{2}-\d{2}|D-?\d+)/i;
// without a date: only where a sentence, a cell or a bracket starts, bold marks or a dash before the word included
const PLAIN_ANSWER = /(?:^|[.!?;]\s|\):\s|[|([]|\s(?:[-\u2013\u2014]|->|\u2192)\s)[\s*_]*(?:answered|answer|decided|resolved|dropped)\b[*_]*\s*:[*_]*\s*\S/gim;
const SENTENCE_END = /[.!?](?=\s|\||$)|\|/;
const ID_PREFIX = /^[\s*_]*[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-\d+\b[\s*_]*:?\s*/;
const QUESTION_ID = /^Q-\d+$/;
const ASSUMPTION_ID = /^A-\d+$/;
const SMALL_WORDS = new Set(('a an and are as at be been by can could do does for from how if in into is it its may might must of on or our per shall '
  + 'should than that the their them then there these they this those to was we were what when where which who whom why will with would you your').split(' '));
// one Q-### in two places is one question when this share of the shorter one's words is in the other
const SAME_QUESTION_SHARE = 0.6;
const LEADING_ID = /^[\s*~`[\]x]*([A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-\d+)\b/;
const ID_IN_TEXT = /\b[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-\d+\b/g;

class UsageError extends Error {}

function withoutInlineCode(text) {
  return text.replace(/`[^`]*`/g, '');
}

function oneLine(text) {
  const joined = text.replace(/\s+/g, ' ').trim();
  return joined.length <= MAX_TEXT_CHARS ? joined : `${joined.slice(0, MAX_TEXT_CHARS)}...`;
}

// ---------- Markdown files ----------

// The blocks of a Markdown text: a list item or paragraph with its following lines, or one table row. Each is
// { line, text, cells, columns, isInOpenSection }; code blocks are left out.
function blocksOf(markdown) {
  const blocks = [];
  let openLevel = 0;
  let columns = null;
  let isInCode = false;
  let current = null;
  markdown.split(/\r?\n/).forEach((text, index) => {
    if (/^\s*(?:```|~~~)/.test(text)) isInCode = !isInCode;
    const heading = isInCode ? null : HEADING.exec(text);
    if (heading) {
      const level = heading[1].length;
      if (OPEN_HEADING.test(heading[2])) openLevel = level;
      else if (level <= openLevel) openLevel = 0;
    }
    const bold = isInCode || heading ? null : BOLD_LINE.exec(text);
    const isBoldHeading = bold !== null && OPEN_TITLE.test(bold[2]);
    if (isBoldHeading && openLevel === 0) openLevel = BOLD_LEVEL;
    if (bold && !isBoldHeading && openLevel === BOLD_LEVEL) openLevel = 0;
    const isTable = text.trimStart().startsWith('|');
    if (!isTable) columns = null;
    if (isInCode || heading || isBoldHeading || text.trim() === '' || TABLE_RULE.test(text)) {
      current = null;
      return;
    }
    const block = { line: index + 1, text: text.trim(), cells: null, columns, isInOpenSection: openLevel > 0 };
    if (isTable) {
      block.cells = text.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
      if (columns) blocks.push(block);
      else columns = block.cells;
      current = null;
      return;
    }
    if (current && !LIST_ITEM.test(text)) {
      current.text += `\n${block.text}`;
      return;
    }
    current = block;
    blocks.push(block);
  });
  return blocks;
}

function isOpenRow(block) {
  return block.cells.some((cell, index) => DECISION_CELL.test(cell)
    || (STATE_COLUMN.test(block.columns[index] ?? '') && (OWNER_CELL.test(cell) || BLOCKED_BY_OWNER.test(cell))));
}

function isMarkedOpen(block) {
  if (block.cells && isOpenRow(block)) return true;
  // in an open section every item and row counts, a sentence around them does not
  if (block.isInOpenSection && (block.cells || LIST_ITEM.test(block.text))) return true;
  return OPEN_MARK.test(withoutInlineCode(block.text));
}

// Where the first answer written into the text starts, or Infinity. "Resolved: refund or voucher?" is a question.
function answerAt(text) {
  const dated = DATED_ANSWER.exec(text)?.index ?? Infinity;
  const plain = [...text.matchAll(PLAIN_ANSWER)].find(match => SENTENCE_END.exec(text.slice(match.index + match[0].length - 1))?.[0] !== '?');
  return Math.min(dated, plain?.index ?? Infinity);
}

// Whether the cell of the column answers the row: an Answer column, or a Decision column beside one that asks.
function isAnswerColumn(block, index) {
  const column = block.columns[index] ?? '';
  return ANSWER_COLUMN.test(column) || (DECISION_COLUMN.test(column) && block.columns.some(other => QUESTION_COLUMN.test(other)));
}

function hasAnswerCell(block) {
  return block.cells.some((cell, index) => isAnswerColumn(block, index) && !NO_ANSWER.test(cell.replace(/^[\s*_]+|[\s*_.]+$/g, '')));
}

function isAnswered(text, block) {
  // an item or a row starts like a sentence, behind its ID too
  const body = text.replace(LIST_ITEM, '').replace(ID_PREFIX, '');
  if (CLOSED_MARK.test(text) || answerAt(body) < Infinity) return true;
  return Boolean(block.cells) && hasAnswerCell(block);
}

function contentWords(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter(word => !SMALL_WORDS.has(word)).map(word => (word.length > 3 ? word.replace(/s$/, '') : word));
}

// The words that tell two questions with one ID apart: those up to the question mark, since why it matters and who
// answers are alike for many questions. Without an answer; all of them when the question holds none.
function askedWords(text) {
  const plain = text.replace(/~~|\[x\]/gi, '').replace(LIST_ITEM, '').replace(ID_PREFIX, '');
  const unanswered = plain.slice(0, answerAt(plain));
  const inQuestion = contentWords(unanswered.split('?', 1)[0]);
  return new Set(inQuestion.length > 0 ? inQuestion : contentWords(unanswered));
}

function isSameQuestion(first, second) {
  const [fewer, more] = first.size <= second.size ? [first, second] : [second, first];
  return fewer.size === 0 || [...fewer].filter(word => more.has(word)).length / fewer.size >= SAME_QUESTION_SHARE;
}

// One marked block as { id, text, asked, source, isAnswered }.
function decisionFromBlock(block, source) {
  const text = block.cells ? block.cells.filter(Boolean).join(' | ') : block.text.replace(LIST_ITEM, '');
  const id = LEADING_ID.exec(text)?.[1] ?? null;
  // a row asks in its question cell, else in every cell that is no answer
  const question = block.cells?.find((cell, index) => cell !== '' && QUESTION_COLUMN.test(block.columns[index] ?? ''));
  const asked = block.cells ? question ?? block.cells.filter((cell, index) => cell !== '' && !isAnswerColumn(block, index)).join(' | ') : text;
  return { id, text: oneLine(text), asked: askedWords(asked), source: `${source}:${block.line}`, isAnswered: isAnswered(block.text, block) };
}

// ---------- ledger entries ----------

// One ledger entry or table cell: `states`, for each item it names with a status whether the owner blocks it, and `items`, the blocked
// ones with their own text. An entry can name several items, so each is read up to the next one or the next label.
function ledgerEntry(block, source) {
  // inline code is blanked at the same length, so the places stay those of the text
  const masked = block.text.replace(/`[^`]*`/g, code => ' '.repeat(code.length));
  // a "blocked" that does not say by whom is no status of the ledger list: it tells nothing new about the item
  const found = [...masked.matchAll(ITEM_STATE)].map(match => ({
    id: match[1], at: match.index, isBlocked: BLOCKED_BY_OWNER.test(match[2]), isBare: match[2].toLowerCase() === 'blocked',
  }));
  // "is the re-run done?" names no item
  const named = found.filter(item => item.isBlocked || /\d/.test(item.id));
  const told = QUOTE_OR_PLAN.exec(masked)?.index ?? Infinity;
  const states = new Map(named.filter(item => item.at < told && !item.isBare).map(item => [item.id, item.isBlocked]));
  // from a quote or the resume line on, only a block by the owner counts
  for (const item of named) if (item.isBlocked && !states.has(item.id)) states.set(item.id, true);
  const ends = [...named.map(item => item.at), ...[...masked.matchAll(ENTRY_LABEL)].map(match => match.index)];
  const items = named.filter(item => item.isBlocked && states.get(item.id)).map(item => {
    const text = block.text.slice(item.at, Math.min(block.text.length, ...ends.filter(end => end > item.at))).replace(/[\s;,]+$/, '');
    // a tick before the whole entry, or a strike that opened before this item, closes it too
    const isClosed = TICKED_ITEM.test(block.text) || block.text.slice(0, item.at).split('~~').length % 2 === 0;
    return { id: item.id, text: oneLine(text), asked: askedWords(text), source: `${source}:${block.line}`, isAnswered: isClosed || isAnswered(text, block) };
  });
  return { states, items };
}

function markdownBelow(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : markdownBelow(fullPath);
    return entry.name.endsWith('.md') && !SKIPPED_FILES.has(entry.name) ? [fullPath] : [];
  });
}

function markdownFiles(repo, extraFiles) {
  const inRoot = fs.readdirSync(repo).filter(name => name.endsWith('.md')).map(name => path.join(repo, name));
  return [...new Set([...markdownBelow(path.join(repo, PROJECT_FOLDER)), ...markdownBelow(path.join(repo, 'docs')), ...inRoot, ...extraFiles])];
}

// The path from the project folder, or the full one for a file outside it.
function shortPath(repo, filePath) {
  const relative = path.relative(repo, filePath);
  return (relative.startsWith('..') || path.isAbsolute(relative) ? filePath : relative).split(path.sep).join('/');
}

function decisionsInFile(repo, filePath) {
  const blocks = blocksOf(fs.readFileSync(filePath, 'utf8'));
  const source = shortPath(repo, filePath);
  // newest entry first: what an entry says about an item replaces what the entries below it say
  const isLedger = LEDGER_NAME.test(path.basename(filePath)) || blocks.some(block => RESUME_LINE.test(block.text));
  const told = new Set();
  const isNewest = item => !(isLedger && told.has(item.id));
  return blocks.flatMap(block => {
    const asOne = () => {
      if (!isMarkedOpen(block)) return [];
      const decision = decisionFromBlock(block, source);
      // A-<n> can number a task or an audit finding too: a row sent to the owner stays, like a blocked item
      const isAssumption = ASSUMPTION_ID.test(decision.id ?? '') && !(block.cells && isOpenRow(block));
      return isAssumption ? [] : [decision];
    };
    if (block.cells) {
      // a marked row, and beside it each item that a cell says the owner blocks
      const row = asOne();
      const inCells = block.cells.flatMap(cell => ledgerEntry({ ...block, text: cell, cells: null }, source).items)
        .filter(item => isNewest(item) && !row.some(decision => decision.id === item.id));
      const isRowAnswered = hasAnswerCell(block);
      return [...row, ...inCells.map(item => ({ ...item, isAnswered: item.isAnswered || isRowAnswered }))];
    }
    const { states, items } = ledgerEntry(block, source);
    const current = items.filter(isNewest);
    for (const id of states.keys()) told.add(id);
    return LEDGER_MARK.test(withoutInlineCode(block.text)) ? current : asOne();
  });
}

// ---------- task files ----------

function decisionFromTask(repo, { file, filePath }) {
  const { reason, action_required: action } = file.tracking.human_intervention ?? {};
  const text = [file.task?.title, reason, action].filter(Boolean).join(' | ');
  return { id: file.task_id, text: oneLine(text), asked: askedWords(text), source: shortPath(repo, filePath), isAnswered: false };
}

// ---------- one list ----------

// Entries with the same ID, or the same words, are one decision; it is answered when one of them is. Each document numbers
// its Q-### by itself, so one such ID over different words is another question and keeps `otherWords`.
function mergeEntries(entries) {
  const byKey = new Map();
  for (const entry of entries) {
    const key = entry.id ?? entry.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
    const sameKey = byKey.get(key) ?? [];
    byKey.set(key, sameKey);
    let merged = sameKey.find(({ asked }) => !QUESTION_ID.test(key) || asked.some(words => isSameQuestion(words, entry.asked)));
    if (!merged) sameKey.push(merged = { id: entry.id, text: entry.text, asked: [], sources: [], isAnswered: false });
    merged.asked.push(entry.asked);
    if (!merged.sources.includes(entry.source)) merged.sources.push(entry.source);
    merged.isAnswered ||= entry.isAnswered;
  }
  return [...byKey.values()].flatMap(sameKey => sameKey.filter(decision => !decision.isAnswered)
    .map(decision => ({ ...decision, otherWords: sameKey.length > 1 })));
}

// The open tasks that name one of the IDs in their text.
function tasksNaming(openTasks, id) {
  return openTasks.filter(({ words }) => words.has(id)).map(({ file }) => file.task_id);
}

// The tasks that wait for these ones, directly or behind another.
function withDependents(openTasks, ids) {
  const waiting = new Set(ids);
  for (const id of waiting) {
    for (const { file } of openTasks) if ((file.tracking.depends_on ?? []).includes(id)) waiting.add(file.task_id);
  }
  return [...waiting];
}

// The open decisions, each { id, text, sources, waits }: documents first, then the tasks that wait for the owner. A task
// that names a listed decision waits for that one and is no decision of its own.
function gatherDecisions(options) {
  const files = markdownFiles(options.repo, options.files);
  const inDocuments = mergeEntries(files.flatMap(file => decisionsInFile(options.repo, file)));
  const openTasks = options.taskFolder ? readTaskFiles(options.taskFolder).files.filter(({ file }) => !CLOSED_STATUSES.has(file.tracking.status))
    .map(entry => ({ ...entry, words: new Set(JSON.stringify(entry.file).match(ID_IN_TEXT) ?? []) })) : [];
  const documentIds = inDocuments.map(decision => decision.id).filter(Boolean);
  const ownerTasks = openTasks.filter(({ file, words }) => file.tracking.status === 'blocked_owner' && !documentIds.some(id => words.has(id)));
  const inTasks = mergeEntries(ownerTasks.map(entry => decisionFromTask(options.repo, entry)));
  const decisions = [...inDocuments, ...inTasks].map(({ id, text, sources, otherWords }) => {
    const named = id === null ? [] : tasksNaming(openTasks, id).filter(taskId => documentIds.includes(id) || taskId === id);
    return { id, text, sources, waits: withDependents(openTasks, named), ...(otherWords && { otherWords }) };
  });
  const dependencies = Object.fromEntries(openTasks.map(({ file }) => [file.task_id, file.tracking.depends_on ?? []]));
  return { decisions, dependencies, documents: files.length, tasks: openTasks.length };
}

// ---------- after the answers ----------

const nameOf = decision => decision.id ?? decision.text;

function readEarlier(filePath) {
  try {
    const earlier = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
    if (Array.isArray(earlier.decisions)) return earlier;
  } catch {
    // not JSON: the message below says what is needed
  }
  throw new UsageError(`--since ${filePath} is not the saved --json output of an earlier run`);
}

// What is answered since the earlier run and which tasks no longer wait for a decision, each with the open tasks it
// still comes after.
function changesSince(earlier, current) {
  const isSame = (first, second) => nameOf(first) === nameOf(second)
    && (!QUESTION_ID.test(first.id ?? '') || isSameQuestion(askedWords(first.text), askedWords(second.text)));
  const answered = earlier.decisions.filter(decision => !current.decisions.some(open => isSame(decision, open)));
  // an ID that is still open elsewhere needs the place to say which one is answered
  const answeredName = decision => (current.decisions.some(open => nameOf(open) === nameOf(decision)) ? `${nameOf(decision)} (${decision.sources[0]})` : nameOf(decision));
  const stillWaiting = new Set(current.decisions.flatMap(decision => decision.waits));
  const unblocked = [...new Set(answered.flatMap(decision => decision.waits))].filter(id => id in current.dependencies && !stillWaiting.has(id));
  return {
    answered: answered.map(answeredName),
    unblocked: unblocked.map(id => ({ id, after: current.dependencies[id].filter(dependency => dependency in current.dependencies) })),
  };
}

// ---------- output ----------

function decisionLines(decision, index) {
  const text = decision.id && !decision.text.startsWith(decision.id) ? `${decision.id} ${decision.text}` : decision.text;
  const waits = decision.waits.length > 0 ? decision.waits.join(', ') : 'nothing marked';
  const hint = decision.otherWords ? ['   same ID, other words: one question or two?'] : [];
  return [`${index + 1}. ${text}`, `   source: ${decision.sources.join(', ')}; waits: ${waits}`, ...hint];
}

function changeLines({ answered, unblocked }) {
  const names = unblocked.map(({ id, after }) => (after.length > 0 ? `${id} (after ${after.join(', ')})` : id));
  return [`answered now: ${answered.join(', ') || 'none'}`, `unblocked now: ${names.join(', ') || 'none'}`];
}

function reportText(report, changes) {
  const count = report.decisions.length === 0 ? 'no open decisions' : `${report.decisions.length} open decisions`;
  return [
    ...(changes ? changeLines(changes) : []),
    `${count} (${report.documents} documents and ${report.tasks} open tasks read)`,
    ...report.decisions.flatMap(decisionLines),
  ].join('\n');
}

// ---------- options ----------

function existingPath(name, value) {
  const fullPath = path.resolve(value);
  if (!fs.existsSync(fullPath)) throw new UsageError(`--${name} ${fullPath} does not exist`);
  return fullPath;
}

function readOptions(args) {
  let values;
  try {
    values = parseArgs({ args, options: OPTIONS }).values;
  } catch (error) {
    throw new UsageError(error.message.split('\n')[0]);
  }
  const repo = existingPath('repo', values.repo ?? '.');
  const checkouts = gitFolders(repo);
  return {
    repo,
    taskFolder: values.tasks ? existingPath('tasks', values.tasks) : findTaskFolder([repo, ...checkouts]),
    files: (values.file ?? []).map(file => existingPath('file', file)),
    earlier: values.since ? readEarlier(existingPath('since', values.since)) : null,
    json: Boolean(values.json),
  };
}

function main() {
  try {
    const options = readOptions(process.argv.slice(2));
    const report = gatherDecisions(options);
    const changes = options.earlier && changesSince(options.earlier, report);
    console.log(options.json ? JSON.stringify({ ...report, changes }) : reportText(report, changes));
  } catch (error) {
    console.error(`open-decisions: ${error.message.split('\n')[0]}`);
    process.exitCode = error instanceof UsageError ? EXIT_USAGE : 1;
  }
}

main();
