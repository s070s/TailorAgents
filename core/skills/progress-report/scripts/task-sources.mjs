// The tasks of a project for progress.mjs, from task files or from a ledger with its plan, and the project's git
// history. Read-only. A task here is { id, title, group, status, allPassed, doneAt, doneDate, doneCommit } with status
// done, dropped, open, owner or blocked; doneAt is a time in milliseconds or null.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const GIT_TIMEOUT_MS = 15000;
const GIT_MAX_OUTPUT_BYTES = 256 * 1024 * 1024;
const MAX_COMMITS = 20000;
const FIELD_MARK = '\x1f';
const COMMIT_MARK = '\x1e';
const SHORT_HASH_LENGTH = 7;
const GENERATED_FILE = 'index.json';
const PROJECT_TASKS = path.join('.agents', 'project', 'tasks');
// APP-SHOP-12 belongs to the group SHOP; APP-12 has no group
const MIN_PARTS_WITH_GROUP = 3;
// a time of exactly midnight UTC was made from a date alone
const DATE_AS_TIME = /T00:00:00(?:\.0+)?Z$/;
const PLAN_ITEM = /^####\s+([A-Za-z][\w.]*(?:-[\w.]+)+)\s*(.*)$/gm;
// A state is a word after an ID or a list of IDs ("P-1, P-2 and P-3 merged"), "merged P-1", or a "Done:" line.
// "| P-3 | ... |" does not match: a table row is work in flight
const ITEM_ID = String.raw`[A-Za-z][\w.]*(?:-[\w.]*\w)+`;
const ID_LIST = String.raw`${ITEM_ID}(?:\s*(?:,(?:\s*and\b)?|&|\+|\band\b)\s*${ITEM_ID})*`;
const STATE_WORD = 'merged->|merged|done|dropped|stale|wrong|blocked|todo|in-progress|in-review';
const STATE_AFTER_IDS = new RegExp(String.raw`\b(${ID_LIST}):?\s+(${STATE_WORD})`, 'gi');
// "merged P-1" states a fact only where a sentence part begins, not in "not yet merged: P-1" or "to be merged P-1";
// "merged P-3 blocked" names the state of P-3 after it
const MERGED_BEFORE_IDS = new RegExp(String.raw`(?:^|[.;,(])[ \t]*(?:[-*+][ \t]+)?\**merged:?\s+(${ID_LIST})(?![\w-]|\.\w)(?!:?\s+(?:${STATE_WORD}))`, 'gim');
// at a line start, a lowercase "merged" goes on with the sentence of the line above
const WRAPPED_MERGED = /^[ \t]*\**m/;
const DONE_LINE = /(?:\bDone:|^[ \t]*(?:[-*+][ \t]+)?Done\b)\**(.*)$/gm;
// on a Done line: the IDs it begins with, and each ID followed by a commit
const DONE_IDS = new RegExp(String.raw`^[ \t:]*(${ID_LIST})|\b(${ITEM_ID})(?=[ \t]+[0-9a-f]{7,40}\b)`, 'g');
const STATED_AFTER = new RegExp(String.raw`^:?\s+(?:${STATE_WORD})`, 'i');
// what is still to happen, not what is: "once P-1 merged", "until both P-1 and P-2 merged", "waits on P-1 merged"
const CONDITION_BEFORE = /\b(?:not|once|after|when|as soon as|until|unless|if|before|needs|wait(?:s|ing)? (?:for|on))(?:\s+(?:both|all(?:\s+of)?))?\s+$/i;
const CONDITION_MAX_CHARS = 30;
// the RESUME line says what comes next; its indented lines belong to it
const RESUME_PART = /\bRESUME:.*(?:\n[ \t]+(?!OWNER|Done\b)\S.*)*/g;
const LEDGER_STATUS = { merged: 'done', done: 'done', 'merged->': 'dropped', dropped: 'dropped', stale: 'dropped', wrong: 'dropped', blocked: 'owner' };

// ---------- git ----------

function runGit(folder, args) {
  const result = spawnSync('git', ['-C', folder, ...args], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_OUTPUT_BYTES });
  return result.status === 0 ? result.stdout.trim() : null;
}

// The project's checkouts, main one first, as git writes them; empty outside a git repo.
export function gitFolders(folder) {
  const topLevel = runGit(folder, ['rev-parse', '--show-toplevel']);
  if (!topLevel) return [];
  const listing = runGit(folder, ['worktree', 'list', '--porcelain']) ?? '';
  const worktrees = [...listing.matchAll(/^worktree (.+)$/gm)].map(match => match[1].trim());
  return [...new Set([...worktrees, topLevel])];
}

function parseCommit(text) {
  const [hash, seconds, email, parents, subject, body] = text.trim().split(FIELD_MARK);
  return { hash: hash.slice(0, SHORT_HASH_LENGTH), time: Number(seconds) * 1000, email, isMerge: parents.includes(' '), subject, body };
}

// The commits of every local branch, newest first, each with `own`: made under the name this repo commits with.
export function readCommits(folder) {
  const format = ['%H', '%ct', '%ce', '%P', '%s', '%b'].join('%x1f');
  const log = runGit(folder, ['log', '--branches', 'HEAD', `--max-count=${MAX_COMMITS}`, `--format=${format}%x1e`]);
  if (!log) return [];
  const ownEmail = runGit(folder, ['config', 'user.email']);
  return log.split(COMMIT_MARK).filter(text => text.trim() !== '').map(parseCommit)
    .map(commit => ({ ...commit, own: !ownEmail || commit.email === ownEmail }));
}

// ---------- task files ----------

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

function statusOf(tracking) {
  if (tracking.status === 'done' || tracking.status === 'dropped') return tracking.status;
  if (tracking.status === 'blocked_owner' || tracking.owner_required) return 'owner';
  return tracking.status === 'blocked' ? 'blocked' : 'open';
}

function groupOf(id) {
  const parts = id.split('-');
  return parts.length >= MIN_PARTS_WITH_GROUP ? parts[1] : null;
}

function taskFromFile(file) {
  const tracking = file.tracking;
  const completedAt = tracking.timestamps?.completed_at;
  const hasTime = Boolean(completedAt) && !DATE_AS_TIME.test(completedAt);
  const criteria = file.acceptance_criteria ?? [];
  return {
    id: file.task_id,
    title: file.task?.title ?? '',
    // a subtask belongs to the group of the task it was split from
    group: groupOf(tracking.parent_id ?? file.task_id),
    status: statusOf(tracking),
    allPassed: criteria.length > 0 && criteria.every(criterion => criterion.result?.status === 'pass'),
    doneAt: hasTime ? Date.parse(completedAt) : null,
    doneDate: tracking.done_date ?? completedAt?.slice(0, 'YYYY-MM-DD'.length) ?? null,
    doneCommit: tracking.done_commit ?? tracking.git?.completion_commit ?? null,
  };
}

// The task files of a folder and of its done/ folder, each task once: { files: [{ file, filePath }], unreadable }.
export function readTaskFiles(folder) {
  const byId = new Map();
  let unreadable = 0;
  for (const part of [folder, path.join(folder, 'done')]) {
    const names = fs.existsSync(part) ? fs.readdirSync(part).filter(name => name.endsWith('.json') && name !== GENERATED_FILE) : [];
    for (const name of names) {
      const filePath = path.join(part, name);
      const file = readJson(filePath);
      if (file?.task_id && file.tracking) byId.set(file.task_id, { file, filePath });
      else unreadable += 1;
    }
  }
  return { files: [...byId.values()], unreadable };
}

export function readTaskFolder(folder) {
  const { files, unreadable } = readTaskFiles(folder);
  return { tasks: files.map(({ file }) => taskFromFile(file)), unreadable };
}

// The project's own tasks folder, in the first of its checkouts that has one; null when none has.
export function findTaskFolder(folders) {
  return folders.map(folder => path.join(folder, PROJECT_TASKS)).find(folder => fs.existsSync(folder)) ?? null;
}

// ---------- ledger ----------

const idsIn = list => list.match(new RegExp(ITEM_ID, 'g'));

function doneLineIds(rest) {
  return [...rest.matchAll(DONE_IDS)]
    // "Done: P-9 stale" states its own word
    .filter(match => !STATED_AFTER.test(rest.slice(match.index + match[0].length)))
    .flatMap(match => idsIn(match[1] ?? match[2]));
}

// A ledger is written newest entry first, so the first state named for an item is its newest one.
function ledgerStates(text) {
  const told = text.replace(/\r\n/g, '\n').replace(RESUME_PART, '');
  const claims = [
    ...[...told.matchAll(STATE_AFTER_IDS)].map(match => ({ at: match.index, ids: idsIn(match[1]), word: match[2] })),
    ...[...told.matchAll(MERGED_BEFORE_IDS)].filter(match => !WRAPPED_MERGED.test(match[0]))
      .map(match => ({ at: match.index, ids: idsIn(match[1]), word: 'merged' })),
    ...[...told.matchAll(DONE_LINE)].map(match => ({ at: match.index, ids: doneLineIds(match[1]), word: 'done' })),
  ];
  const states = new Map();
  for (const { at, ids, word } of claims.sort((left, right) => left.at - right.at)) {
    if (CONDITION_BEFORE.test(told.slice(Math.max(0, at - CONDITION_MAX_CHARS), at))) continue;
    for (const id of ids) {
      if (!states.has(id)) states.set(id, LEDGER_STATUS[word.toLowerCase()] ?? 'open');
    }
  }
  return states;
}

// The items of the plan beside a ledger (x.ledger.md -> x.md) with their states from the ledger, as { tasks, unstated },
// unstated counting the items the ledger states nothing about; null without a plan that lists items, since the total is
// then not known.
export function readLedger(ledgerPath) {
  const planPath = ledgerPath.replace(/\.ledger\.md$/i, '.md');
  if (planPath === ledgerPath || !fs.existsSync(planPath)) return null;
  const states = ledgerStates(fs.readFileSync(ledgerPath, 'utf8'));
  const items = new Map([...fs.readFileSync(planPath, 'utf8').matchAll(PLAN_ITEM)].map(match => [match[1], match[2].trim()]));
  if (items.size === 0) return null;
  const tasks = [...items].map(([id, title]) => ({
    id, title, group: groupOf(id), status: states.get(id) ?? 'open', allPassed: false, doneAt: null, doneDate: null, doneCommit: null,
  }));
  return { tasks, unstated: tasks.filter(task => !states.has(task.id)).length };
}
