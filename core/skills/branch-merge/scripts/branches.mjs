// Read-only overview of a repo's local and remote branches for skill branch-merge. Usage:
//   node branches.mjs [--repo <path>] [--target <branch>] [--evidence <file.json>] [--tasks <folder>] [--match <text>]
//     [--author <text>] [--days 30] [--stale-days 90] [--select auto|<criteria>] [--limit <n>] [--pick <branch>]... [--json]
// Default output: a short table. --json: every fact (commits and files capped at LIST_LIMIT per branch).
// Target: --target, else the default branch of the remote, else main, master or develop.
// --select: complete, approved (one of them must hold), clean (no predicted conflict), relevant, joined by commas;
//   auto = complete,approved,clean. --limit alone means auto. An incomplete branch is taken only by --pick <name>.
// --match (name, commit message or file) and --author (name or email) narrow what counts as relevant.
// --tasks: a folder with the index.json of tasks.mjs. Default: .agents/project/tasks as committed on the branch, else as
//   it is in the repo folder.
// --evidence: what the caller checked, per branch as listed; it counts only while the branch is still at that commit:
//   { "feat/x": { "commit": "<sha>", "task": "done|open", "build": "pass|fail|none", "tests": "...", "review": "...",
//                 "openDependencies": ["..."], "approved": "<who, when, the words>" } }      none = the project has none
// Nothing in the repo changes: no fetch, no index refresh, and the objects of the trial merges go to a scratch folder (git
//   only renews the time of an object file that already holds the same content).
// "Merged" and the remote facts are as of the last fetch. Exit: 0 done, 1 git or the repo is not usable, 2 wrong input.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const FAILED_EXIT_CODE = 1;
const USAGE_EXIT_CODE = 2;
const DAY_MS = 86400000;
const GIT_TIMEOUT_MS = 120000;
const GIT_MAX_OUTPUT_BYTES = 256 * 1024 * 1024;
const MINIMUM_GIT = [2, 38]; // merge-tree --write-tree is new there
const COMMITS_READ = 2000; // per branch: enough to find the branches it is built on
const LIST_LIMIT = 100;
const TABLE_ROWS = 40;
const TABLE_CONFLICT_FILES = 3;
const FIELD = '\x1f';
const TARGET_NAMES = ['main', 'master', 'develop'];
const TASK_INDEX = '.agents/project/tasks/index.json';
const CHECKS = ['build', 'tests', 'review'];
const CHECK_VALUES = ['pass', 'fail', 'none'];
const EVIDENCE_VALUES = { task: ['done', 'open'], build: CHECK_VALUES, tests: CHECK_VALUES, review: CHECK_VALUES };
const FINISHED_TASK_STATUSES = ['done', 'dropped'];
const IN_TARGET_RELATIONS = ['merged', 'squash-merged'];
const SELECT_CATEGORIES = { complete: 'complete', approved: 'explicitly approved' };
const SELECT_FILTERS = ['clean', 'relevant'];
const AUTO_CRITERIA = ['complete', 'approved', 'clean'];
const UNFINISHED_WORDS = /(^|[^a-z])wip([^a-z]|$)|^(fixup|squash)!/i;
const CONTROL_CHARACTERS = /[\x00-\x1f\x7f-\x9f]/g;

class ScriptError extends Error {
  constructor(message, exitCode = FAILED_EXIT_CODE) {
    super(message);
    this.exitCode = exitCode;
  }
}
const usageError = message => new ScriptError(message, USAGE_EXIT_CODE);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const shortId = commit => commit.slice(0, 9);
const daysSince = date => Math.floor((Date.now() - Date.parse(date)) / DAY_MS);
const oldestFirst = (a, b) => Date.parse(a.lastCommitDate) - Date.parse(b.lastCommitDate);

// ---------- git ----------

// No optional locks: a status must not refresh the index. No lazy fetch: a partial clone must not download objects.
const GIT_ENVIRONMENT = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1' };
// core.fsmonitor: a status would start git's file watcher where the user's config asks for one.
const GIT_SETTINGS = ['-c', 'core.quotePath=false', '-c', 'core.fsmonitor=false', '-c', 'color.ui=false'];

function tryGit(folder, args, extraEnvironment = {}, input = '') {
  const result = spawnSync('git', [...GIT_SETTINGS, '-C', folder, ...args], {
    input, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_OUTPUT_BYTES, windowsHide: true,
    env: { ...GIT_ENVIRONMENT, ...extraEnvironment },
  });
  if (result.error?.code === 'ENOENT') throw new ScriptError('git is not installed or not on PATH');
  return { status: result.status, output: result.stdout ?? '', error: (result.stderr || result.error?.message || '').trim() };
}

function git(folder, ...args) {
  const result = tryGit(folder, args);
  if (result.status !== 0) throw new ScriptError(`git ${args[0]} failed: ${result.error.split('\n')[0]}`);
  return result.output.trim();
}

const cleanText = text => text.replace(CONTROL_CHARACTERS, ' ');
const nonEmptyLines = text => text.split('\n').filter(Boolean);
const zeroSeparated = text => text.split('\0').filter(Boolean);

function countBothSides(repo, left, right) {
  const [leftOnly, rightOnly] = git(repo, 'rev-list', '--left-right', '--count', `${left}...${right}`).split(/\s+/).map(Number);
  return { leftOnly, rightOnly };
}

function checkGitVersion(repo) {
  const [, major, minor] = /(\d+)\.(\d+)/.exec(git(repo, 'version')).map(Number);
  const isNewEnough = major > MINIMUM_GIT[0] || (major === MINIMUM_GIT[0] && minor >= MINIMUM_GIT[1]);
  if (!isNewEnough) throw new ScriptError(`needs git ${MINIMUM_GIT.join('.')} or later, found ${major}.${minor}`);
}

// ---------- input ----------

function parseOptions(argv) {
  const text = { type: 'string' };
  const known = {
    repo: text, target: text, evidence: text, tasks: text, match: text, author: text, days: text, 'stale-days': text,
    select: text, limit: text, pick: { type: 'string', multiple: true }, json: { type: 'boolean' },
  };
  try {
    return { ...parseArgs({ args: argv, options: known }).values };
  } catch (error) {
    throw usageError(error.message);
  }
}

function readOptions(argv) {
  const options = parseOptions(argv);
  if (options.pick && (options.select || options.limit)) throw usageError('--pick names the branches: leave out --select and --limit');
  options.repo ??= process.cwd();
  options.days = readPositiveNumber(options.days ?? '30', '--days');
  options.staleDays = readPositiveNumber(options['stale-days'] ?? '90', '--stale-days');
  if (options.limit !== undefined) options.limit = readPositiveNumber(options.limit, '--limit');
  options.criteria = readCriteria(options);
  return options;
}

function readPositiveNumber(text, name) {
  if (!/^[1-9]\d*$/.test(text)) throw usageError(`${name} needs a whole number above 0, not "${text}"`);
  return Number(text);
}

function readCriteria(options) {
  if (options.select === undefined && options.limit === undefined) return null;
  const words = (options.select ?? 'auto').split(',').map(word => word.trim()).filter(Boolean);
  const criteria = words.flatMap(word => (word === 'auto' ? AUTO_CRITERIA : [word]));
  const allowed = [...Object.keys(SELECT_CATEGORIES), ...SELECT_FILTERS];
  const unknown = criteria.find(word => !allowed.includes(word));
  if (unknown) throw usageError(`--select knows auto, ${allowed.join(', ')}, not "${unknown}"; any other branch is taken by --pick <name>`);
  return criteria;
}

function readJsonFile(file, option) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw usageError(`${option} ${file}: ${error.message}`);
  }
}

function readEvidence(file) {
  if (file === undefined) return {};
  const evidence = readJsonFile(file, '--evidence') ?? {};
  for (const [branch, entry] of Object.entries(evidence)) checkEvidenceEntry(branch, entry);
  return evidence;
}

function checkEvidenceEntry(branch, entry) {
  const refuse = text => { throw usageError(`--evidence: ${branch}: ${text}`); };
  if (!/^[0-9a-f]{7,64}$/i.test(entry?.commit ?? '')) refuse('"commit" is missing: the id the checks ran on');
  for (const [field, allowed] of Object.entries(EVIDENCE_VALUES)) {
    if (entry[field] !== undefined && !allowed.includes(entry[field])) refuse(`"${field}" is one of ${allowed.join(', ')}`);
  }
  if (entry.openDependencies !== undefined && !Array.isArray(entry.openDependencies)) refuse('"openDependencies" is a list');
  const hasBadApproval = entry.approved !== undefined && (typeof entry.approved !== 'string' || !entry.approved.trim());
  if (hasBadApproval) refuse('"approved" says who approved it, when and in which words');
}

// ---------- refs, target, worktrees ----------

function readRefs(repo) {
  const format = ['%(refname)', '%(objectname)', '%(committerdate:iso-strict)', '%(upstream)', '%(upstream:track)', '%(symref)', '%(authorname)', '%(contents:subject)'].join('%1f');
  const lines = nonEmptyLines(git(repo, 'for-each-ref', `--format=${format}`, 'refs/heads', 'refs/remotes'));
  const remotes = nonEmptyLines(git(repo, 'remote'));
  return lines.map(line => {
    const [ref, commit, date, upstream, track, aliasOf, author, subject] = line.split(FIELD);
    return { ref, commit, date, upstream, upstreamGone: track === '[gone]', aliasOf, author, subject: cleanText(subject), ...splitRefName(ref, remotes) };
  }).filter(entry => !entry.aliasOf); // origin/HEAD is not a branch of its own
}

// { name: as `git branch -a` shows it, remote: "" for a local branch, branch: the name without the remote }
function splitRefName(ref, remotes) {
  if (ref.startsWith('refs/heads/')) {
    const branch = ref.slice('refs/heads/'.length);
    return { name: branch, remote: '', branch };
  }
  const name = ref.slice('refs/remotes/'.length);
  // a remote's own name may hold a slash: the longest one that fits
  const fitting = remotes.filter(remote => name.startsWith(`${remote}/`)).sort((a, b) => b.length - a.length);
  const remote = fitting[0] ?? name.split('/')[0];
  return { name, remote, branch: name.slice(remote.length + 1) };
}

function findTarget(repo, refs, wanted) {
  // a local branch first, then the same name on a remote
  const find = name => refs.find(entry => entry.name === name) ?? refs.find(entry => entry.branch === name);
  if (wanted) {
    const entry = find(wanted);
    if (!entry) throw new ScriptError(`no branch "${wanted}" to use as the target`);
    return { ...entry, found: 'as asked' };
  }
  const remotes = [...new Set(refs.map(entry => entry.remote).filter(Boolean))].sort((a, b) => (b === 'origin') - (a === 'origin'));
  for (const remote of remotes) {
    const defaultBranch = tryGit(repo, ['symbolic-ref', '--short', `refs/remotes/${remote}/HEAD`]).output.trim();
    const entry = defaultBranch && find(defaultBranch.slice(remote.length + 1));
    if (entry) return { ...entry, found: `default branch of ${remote}` };
  }
  const entry = TARGET_NAMES.map(find).find(Boolean);
  if (!entry) throw new ScriptError(`no ${TARGET_NAMES.join(', ')} and no default branch of a remote: pass --target <branch>`);
  return { ...entry, found: 'by its name' };
}

function readWorktrees(repo) {
  const blocks = git(repo, 'worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean);
  return blocks.map(block => {
    const lines = zeroSeparated(block);
    const valueOf = key => lines.find(line => line.startsWith(`${key} `))?.slice(key.length + 1);
    const folder = valueOf('worktree');
    const isBare = lines.includes('bare');
    return { path: folder, commit: valueOf('HEAD'), branch: valueOf('branch')?.replace('refs/heads/', '') ?? null, isBare,
      uncommittedFiles: isBare ? 0 : countUncommittedFiles(folder) };
  });
}

// null = the folder is missing or git could not read it: never "clean".
function countUncommittedFiles(folder) {
  if (!fs.existsSync(folder)) return null;
  const status = tryGit(folder, ['status', '--porcelain', '--untracked-files=normal']);
  return status.status === 0 ? nonEmptyLines(status.output).length : null;
}

// One entry per branch: a local branch with its remote copies, or a remote branch no local one stands for.
function groupBranches(refs, target) {
  const candidates = refs.filter(entry => entry.name !== target.name && entry.branch !== target.branch);
  const locals = candidates.filter(entry => !entry.remote);
  const remotes = candidates.filter(entry => entry.remote);
  const localNames = new Set(locals.map(entry => entry.branch));
  const covered = new Set();
  const groups = locals.map(local => {
    // the upstream counts under another name too, unless that name has a local branch of its own
    const copies = remotes.filter(entry => entry.branch === local.branch || (entry.ref === local.upstream && !localNames.has(entry.branch)));
    copies.forEach(entry => covered.add(entry.ref));
    return { ...local, copies };
  });
  const remoteOnly = remotes.filter(entry => !covered.has(entry.ref)).map(entry => ({ ...entry, copies: [] }));
  return [...groups, ...remoteOnly];
}

// ---------- facts of one branch ----------

// merge-tree writes the merged files as objects: they go to a scratch folder that reads the repo's objects as its alternate.
function openTrialMerges(repo) {
  const parent = path.join(os.tmpdir(), '{{agents:temp-name}}');
  fs.mkdirSync(parent, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(parent, 'branches-'));
  const objects = git(repo, 'rev-parse', '--path-format=absolute', '--git-path', 'objects');
  // git splits this variable at the path separator, and reads a quoted entry as one path
  const alternate = objects.includes(path.delimiter) ? JSON.stringify(objects) : objects;
  const environment = { GIT_OBJECT_DIRECTORY: scratch, GIT_ALTERNATE_OBJECT_DIRECTORIES: alternate };
  return {
    // { tree, files: the conflicted ones }, or null when git cannot merge the two (no common history)
    merge(ours, theirs) {
      const result = tryGit(repo, ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ours, theirs], environment);
      if (result.status !== 0 && result.status !== 1) return null;
      const [tree, ...files] = zeroSeparated(result.output);
      return { tree, files };
    },
    close: () => fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }),
  };
}

function readCommits(repo, target, commit) {
  const output = git(repo, 'log', '--no-show-signature', `--max-count=${COMMITS_READ}`, '--format=%H%x1f%an%x1f%ae%x1f%cI%x1f%s', `${target}..${commit}`);
  return nonEmptyLines(output).map(line => {
    const [id, author, email, date, subject] = line.split(FIELD);
    return { id, author, email, date, subject: cleanText(subject) };
  });
}

// The files the branch itself changed since it left the target; null when the two share no history.
function readFiles(repo, target, commit) {
  const diff = tryGit(repo, ['diff', '--numstat', '--no-renames', '--no-ext-diff', '--no-textconv', '-z', `${target}...${commit}`]);
  if (diff.status !== 0) return null;
  return zeroSeparated(diff.output).map(line => {
    const [added, deleted, ...name] = line.split('\t');
    return { path: name.join('\t'), added: Number(added) || 0, deleted: Number(deleted) || 0 }; // a binary file has "-"
  });
}

function relationOf(sides, trial, targetTree) {
  if (sides.rightOnly === 0) return 'merged';
  if (!trial) return 'no common history';
  // merging it would change nothing: its content came in another way (squash, rebase, cherry-pick)
  if (trial.files.length === 0 && trial.tree === targetTree) return 'squash-merged';
  return sides.leftOnly === 0 ? 'ahead' : 'diverged';
}

function describeBranch(group, context) {
  const { repo, target, trialMerges, targetTree, worktrees } = context;
  const sides = countBothSides(repo, target.commit, group.commit);
  const hasOwnCommits = sides.rightOnly > 0;
  const trial = hasOwnCommits ? trialMerges.merge(target.commit, group.commit) : { files: [] };
  const worktree = group.remote ? undefined : worktrees.find(entry => entry.branch === group.name);
  return {
    name: group.name, local: !group.remote, commit: group.commit, lastCommitDate: group.date, author: group.author, lastCommitSubject: group.subject,
    relation: relationOf(sides, trial, targetTree), ahead: sides.rightOnly, behind: sides.leftOnly,
    commits: hasOwnCommits ? readCommits(repo, target.commit, group.commit) : [],
    files: hasOwnCommits ? readFiles(repo, target.commit, group.commit) : [],
    conflicts: trial?.files ?? null,
    worktree: worktree ? { path: worktree.path, uncommittedFiles: worktree.uncommittedFiles } : null,
    remotes: group.copies.map(copy => compareWithRemote(repo, group, copy)),
    remoteBranchGone: group.upstreamGone,
  };
}

function compareWithRemote(repo, local, copy) {
  if (local.commit === copy.commit) return { name: copy.name, localOnlyCommits: 0, remoteOnlyCommits: 0 };
  const { leftOnly, rightOnly } = countBothSides(repo, local.commit, copy.commit);
  return { name: copy.name, localOnlyCommits: leftOnly, remoteOnlyCommits: rightOnly };
}

// The other branches not yet in the target whose commits are all in this one: merging it brings them too.
function findIncludedBranches(branch, openBranches) {
  const ownCommits = new Set(branch.commits.map(commit => commit.id));
  return openBranches.filter(other => other !== branch && ownCommits.has(other.commit)).map(other => other.name);
}

// ---------- tasks ----------

// Map of lower-case id to task; null when the text is no task index.
function parseTaskIndex(text) {
  try {
    return new Map(JSON.parse(text).tasks.map(task => [task.task_id.toLowerCase(), task]));
  } catch {
    return null;
  }
}

function readSharedTasks(repo, tasksFolder) {
  const file = tasksFolder ? path.join(tasksFolder, 'index.json') : path.join(readTopFolder(repo), TASK_INDEX);
  const tasks = fs.existsSync(file) ? parseTaskIndex(fs.readFileSync(file, 'utf8')) : null;
  if (tasksFolder && !tasks) throw usageError(`--tasks: no task list in ${file}`);
  return tasks;
}

const readTopFolder = repo => tryGit(repo, ['rev-parse', '--show-toplevel']).output.trim() || repo;

// A branch often marks its own task done in the same commits, so its own version of the list counts first.
// Returns a function from a branch's commit to its tasks; each version of the list is read once.
function openTaskLists(repo, refs, options) {
  const sharedTasks = readSharedTasks(repo, options.tasks);
  if (options.tasks) return () => sharedTasks;
  const commits = [...new Set(refs.map(entry => entry.commit))];
  const asked = commits.map(commit => `${commit}:${TASK_INDEX}\n`).join('');
  // one line per commit: "<object> blob <size>", or "... missing"
  const answers = nonEmptyLines(tryGit(repo, ['cat-file', '--batch-check'], {}, asked).output);
  const versionOf = new Map(answers.map((line, index) => [commits[index], / blob \d+$/.test(line) ? line.split(' ')[0] : null]));
  const read = new Map([[null, null]]);
  return commit => {
    const version = versionOf.get(commit) ?? null;
    if (!read.has(version)) read.set(version, parseTaskIndex(git(repo, 'cat-file', 'blob', version)));
    return read.get(version) ?? sharedTasks;
  };
}

function findTaskIds(branch, tasks) {
  // the longest id first, so T-1 is not read out of T-10-B when both exist
  const ids = [...tasks.keys()].sort((a, b) => b.length - a.length).map(id => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(?<![a-z0-9])(?:${ids.join('|')})(?![a-z0-9])`, 'g');
  const idsIn = text => [...new Set(text.toLowerCase().match(pattern) ?? [])];
  const inName = idsIn(branch.name);
  // a message may mention another branch's task: it counts only when the name holds none
  return inName.length > 0 ? inName : idsIn(branch.commits.map(commit => commit.subject).join('\n'));
}

function findTasks(branch, tasks) {
  if (!tasks?.size) {
    const issueKeys = branch.name.match(/(?<![A-Za-z])[A-Z][A-Z0-9]+-\d+/g) ?? [];
    return issueKeys.map(id => ({ id, status: null, openDependencies: [] }));
  }
  return findTaskIds(branch, tasks).map(id => {
    const task = tasks.get(id);
    const dependencies = (task.depends_on ?? []).map(other => ({ id: other, status: tasks.get(other.toLowerCase())?.status ?? 'not in the task list' }));
    return { id: task.task_id, status: task.status, openDependencies: dependencies.filter(other => !FINISHED_TASK_STATUSES.includes(other.status)) };
  });
}

// ---------- category ----------

// What shows that work is left.
function findUnfinishedWork(branch, evidence) {
  const found = [];
  if (branch.worktree?.uncommittedFiles > 0) found.push(`${plural(branch.worktree.uncommittedFiles, 'uncommitted file')} in its worktree`);
  for (const task of branch.tasks) {
    if (task.status && !FINISHED_TASK_STATUSES.includes(task.status)) found.push(`task ${task.id} is ${task.status}`);
    found.push(...task.openDependencies.map(other => `${task.id} depends on ${other.id}, which is ${other.status}`));
  }
  if (evidence?.task === 'open') found.push('its task is open');
  found.push(...CHECKS.filter(check => evidence?.[check] === 'fail').map(check => `${check} failed`));
  found.push(...(evidence?.openDependencies ?? []).map(dependency => `open dependency: ${dependency}`));
  if (UNFINISHED_WORDS.test(branch.name) || UNFINISHED_WORDS.test(branch.lastCommitSubject)) found.push('named as work in progress');
  return found;
}

// What is not known, so the branch cannot count as complete.
function findMissingEvidence(branch, evidence) {
  const missing = [];
  const taskIsDone = evidence?.task === 'done' || branch.tasks.some(task => task.status === 'done');
  if (!taskIsDone) missing.push('no finished task found for it');
  const unchecked = CHECKS.filter(check => evidence?.[check] === undefined);
  if (unchecked.length > 0) missing.push(`${unchecked.join(', ')} not recorded`);
  return [...missing, ...findUnseenWork(branch)];
}

// Work the facts of the local branch do not show.
function findUnseenWork(branch) {
  const unseen = branch.remotes.filter(copy => copy.remoteOnlyCommits > 0)
    .map(copy => `${copy.name} has ${plural(copy.remoteOnlyCommits, 'commit')} the local branch lacks`);
  if (branch.worktree?.uncommittedFiles === null) unseen.push('its worktree cannot be read');
  return unseen;
}

function categorize(branch, recorded, staleDays) {
  const isInTarget = IN_TARGET_RELATIONS.includes(branch.relation);
  const hasMoreWork = findUnseenWork(branch).length > 0 || branch.worktree?.uncommittedFiles > 0;
  if (isInTarget && !hasMoreWork) return { category: 'potentially stale', evidence: [`${branch.relation}: the target already holds all of it`] };

  const isCurrent = recorded && branch.commit.startsWith(recorded.commit.toLowerCase());
  const evidence = isCurrent ? recorded : null;
  const unfinished = findUnfinishedWork(branch, evidence);
  const missing = findMissingEvidence(branch, evidence);
  if (recorded && !isCurrent) missing.unshift(`evidence recorded for commit ${shortId(recorded.commit)}, the branch is at ${shortId(branch.commit)}`);

  if (evidence?.approved) return { category: 'explicitly approved', evidence: [`approved: ${evidence.approved}`, ...unfinished, ...missing] };
  if (unfinished.length > 0) return { category: 'incomplete', evidence: [...unfinished, ...missing] };
  if (missing.length === 0) return { category: 'complete', evidence: [`task done; build, tests and review recorded for ${shortId(branch.commit)}`] };
  const age = daysSince(branch.lastCommitDate);
  if (age > staleDays) return { category: 'potentially stale', evidence: [`last commit ${age} days ago`, ...missing] };
  return { category: 'requires review', evidence: missing };
}

// ---------- relevance and selection ----------

function findRelevance(branch, { options, userEmail }) {
  const asked = findAskedMatches(branch, options);
  const isFinished = IN_TARGET_RELATIONS.includes(branch.relation) && branch.category === 'potentially stale';
  if (isFinished || asked.includes(null)) return [];
  const reasons = [...asked];
  const recent = branch.commits.filter(commit => daysSince(commit.date) <= options.days).length;
  if (recent > 0) reasons.push(`${plural(recent, 'commit')} in the last ${options.days} days`);
  if (userEmail && branch.commits.some(commit => commit.email === userEmail)) reasons.push('has your commits');
  reasons.push(...branch.tasks.map(task => `task ${task.id}${task.status ? ` (${task.status})` : ''}`));
  if (branch.worktree) reasons.push('open in a worktree');
  return reasons;
}

// One reason per --match and --author; null where the branch does not fit.
function findAskedMatches(branch, options) {
  const holds = (texts, wanted) => texts.some(text => text.toLowerCase().includes(wanted.toLowerCase()));
  const matches = [];
  if (options.match) {
    const texts = [branch.name, ...branch.commits.map(commit => commit.subject), ...(branch.files ?? []).map(file => file.path)];
    matches.push(holds(texts, options.match) ? `matches "${options.match}"` : null);
  }
  if (options.author) {
    const people = branch.commits.map(commit => `${commit.author} <${commit.email}>`);
    matches.push(holds(people, options.author) ? `commits by "${options.author}"` : null);
  }
  return matches;
}

function selectBranches(branches, options, trialMerges) {
  if (!options.pick && !options.criteria) return null;
  const chosen = options.pick ? pickByName(branches, options.pick) : pickByCriteria(branches, options.criteria);
  const isApproved = branch => branch.category === SELECT_CATEGORIES.approved;
  const kept = chosen.sort((a, b) => isApproved(b) - isApproved(a) || oldestFirst(a, b)).slice(0, options.limit);
  // merge order: a branch comes after the ones it is built on, which include fewer branches than it does
  const ordered = kept.sort((a, b) => a.includes.length - b.includes.length || oldestFirst(a, b));
  return {
    branches: ordered.map(branch => branch.name),
    note: describeSelection(ordered.length, options),
    pairConflicts: findPairConflicts(ordered, trialMerges),
  };
}

function pickByName(branches, names) {
  return [...new Set(names)].map(name => {
    const branch = branches.find(candidate => candidate.name === name);
    if (!branch) throw usageError(`--pick: no branch "${name}" in the list (names, not numbers)`);
    return branch;
  });
}

function pickByCriteria(branches, criteria) {
  const categories = criteria.filter(word => word in SELECT_CATEGORIES).map(word => SELECT_CATEGORIES[word]);
  const allowed = categories.length > 0 ? categories : Object.values(SELECT_CATEGORIES);
  return branches.filter(branch => allowed.includes(branch.category)
    && (!criteria.includes('clean') || branch.conflicts?.length === 0)
    && (!criteria.includes('relevant') || branch.relevant.length > 0));
}

function describeSelection(count, options) {
  if (options.pick) return 'picked by name';
  const criteria = options.criteria.join(', ');
  if (count === 0) return `no branch has the evidence for ${criteria}`;
  if (options.limit > count) return `${count} of the ${options.limit} asked for: no other branch has the evidence for ${criteria}`;
  return `by ${criteria}`;
}

// Two branches may each merge cleanly into the target and still conflict with each other.
function findPairConflicts(selected, trialMerges) {
  const pairs = selected.flatMap((first, index) => selected.slice(index + 1).map(second => [first, second]));
  return pairs.map(([first, second]) => ({
    branches: [first.name, second.name],
    files: trialMerges.merge(first.commit, second.commit)?.files ?? [],
  })).filter(pair => pair.files.length > 0);
}

// ---------- the whole overview ----------

function describeDetached(repo, worktrees) {
  return worktrees.filter(entry => !entry.branch && !entry.isBare).map(entry => ({
    path: entry.path, commit: entry.commit, uncommittedFiles: entry.uncommittedFiles,
    commitsInNoBranch: Number(git(repo, 'rev-list', '--count', entry.commit, '--not', '--branches', '--remotes')),
  }));
}

function readNotes(repo, refs, target, evidence, branches) {
  const notes = [];
  for (const other of refs.filter(entry => entry.branch === target.branch && entry.name !== target.name)) {
    const { leftOnly, rightOnly } = countBothSides(repo, target.commit, other.commit);
    if (rightOnly > 0) notes.push(`${target.name} lacks ${plural(rightOnly, 'commit')} of ${other.name}: what was merged there does not show as merged here`);
    if (leftOnly > 0) notes.push(`${target.name} has ${plural(leftOnly, 'commit')} that ${other.name} lacks`);
  }
  if (git(repo, 'rev-parse', '--is-shallow-repository') === 'true') notes.push('shallow clone: the counts and "merged" can be wrong');
  const unknown = Object.keys(evidence).filter(name => !branches.some(branch => branch.name === name));
  if (unknown.length > 0) notes.push(`evidence for branches that are not in the list: ${unknown.join(', ')}`);
  return notes;
}

function evaluateBranch(group, evidence, context) {
  const branch = describeBranch(group, context);
  branch.tasks = findTasks(branch, context.tasksAt(branch.commit));
  Object.assign(branch, categorize(branch, evidence[branch.name], context.options.staleDays));
  branch.relevant = findRelevance(branch, context);
  return branch;
}

function readBranches(refs, evidence, context) {
  const branches = groupBranches(refs, context.target).map(group => evaluateBranch(group, evidence, context));
  const openBranches = branches.filter(branch => !IN_TARGET_RELATIONS.includes(branch.relation));
  for (const branch of branches) branch.includes = findIncludedBranches(branch, openBranches);
  return branches.sort((a, b) => (b.relevant.length > 0) - (a.relevant.length > 0) || oldestFirst(b, a));
}

function shortenLists(branch, index) {
  const { commits, files } = branch;
  return { number: index + 1, ...branch, commits: commits.slice(0, LIST_LIMIT), fileCount: files?.length ?? null, files: files?.slice(0, LIST_LIMIT) ?? null };
}

function buildOverview(options) {
  const repo = options.repo;
  if (!fs.existsSync(repo) || tryGit(repo, ['rev-parse', '--git-dir']).status !== 0) throw new ScriptError(`${repo} is not a git repo`);
  checkGitVersion(repo);
  const evidence = readEvidence(options.evidence);
  const refs = readRefs(repo);
  const tasksAt = openTaskLists(repo, refs, options);
  const target = findTarget(repo, refs, options.target);
  const targetTree = git(repo, 'rev-parse', `${target.commit}^{tree}`);
  const userEmail = tryGit(repo, ['config', 'user.email']).output.trim();
  const worktrees = readWorktrees(repo);
  const trialMerges = openTrialMerges(repo);
  try {
    const branches = readBranches(refs, evidence, { repo, options, target, targetTree, userEmail, worktrees, tasksAt, trialMerges });
    return {
      target: { name: target.name, commit: target.commit, found: target.found },
      notes: readNotes(repo, refs, target, evidence, branches),
      detached: describeDetached(repo, worktrees),
      branches: branches.map(shortenLists),
      selection: selectBranches([...branches], options, trialMerges),
    };
  } finally {
    trialMerges.close();
  }
}

// ---------- table ----------

function describePlace(branch) {
  if (!branch.local) return 'remote only';
  if (branch.remotes.length === 0) return branch.remoteBranchGone ? 'local, remote branch gone' : 'local only';
  return branch.remotes.map(copy => {
    const isSame = copy.localOnlyCommits + copy.remoteOnlyCommits === 0;
    return isSame ? `local = ${copy.name}` : `local +${copy.localOnlyCommits}/-${copy.remoteOnlyCommits} against ${copy.name}`;
  }).join(', ');
}

function describeConflicts(files) {
  if (files === null) return 'conflicts: unknown';
  if (files.length === 0) return 'no conflicts';
  const more = files.length > TABLE_CONFLICT_FILES ? ` and ${files.length - TABLE_CONFLICT_FILES} more` : '';
  return `conflicts: ${files.slice(0, TABLE_CONFLICT_FILES).join(', ')}${more}`;
}

function describeRow(branch) {
  const columns = [
    `${branch.relevant.length > 0 ? '*' : ' '} ${branch.number}`, branch.name, describePlace(branch), branch.lastCommitDate.slice(0, 10), branch.author,
    `+${branch.ahead}/-${branch.behind}`, branch.fileCount === null ? 'files unknown' : plural(branch.fileCount, 'file'),
    describeConflicts(branch.conflicts), `${branch.category}: ${branch.evidence.join('; ')}`,
  ];
  if (branch.includes.length > 0) columns.push(`brings ${branch.includes.join(', ')} too`);
  return columns.join(' | ');
}

function describeSelectionLines(selection) {
  if (!selection) return [];
  return [
    `selected (merge order): ${selection.branches.join(', ') || 'none'}`,
    `selection: ${selection.note}`,
    ...selection.pairConflicts.map(pair => `conflict between ${pair.branches.join(' and ')}: ${pair.files.join(', ')}`),
  ];
}

function describeTable({ target, notes, detached, branches, selection }) {
  const lines = [`target: ${target.name} ${shortId(target.commit)} (${target.found})`, ...notes.map(note => `note: ${note}`)];
  for (const entry of detached) {
    lines.push(`detached HEAD ${shortId(entry.commit)} in ${entry.path}: ${plural(entry.commitsInNoBranch, 'commit')} in no branch, ${entry.uncommittedFiles ?? 'unknown'} uncommitted`);
  }
  if (branches.length === 0) return [...lines, 'no branch besides the target'].join('\n');
  lines.push('* seems relevant, number | branch | where | last commit | author | ahead/behind | changes | conflicts | category: evidence');
  lines.push(...branches.slice(0, TABLE_ROWS).map(describeRow));
  if (branches.length > TABLE_ROWS) lines.push(`${branches.length - TABLE_ROWS} more: --json lists all`);
  return [...lines, ...describeSelectionLines(selection)].join('\n');
}

try {
  const options = readOptions(process.argv.slice(2));
  const result = buildOverview(options);
  console.log(options.json ? JSON.stringify(result, null, 1) : describeTable(result));
} catch (error) {
  console.error(`branches: ${error.message.replace(/\s+/g, ' ')}`);
  process.exitCode = error.exitCode ?? FAILED_EXIT_CODE;
}
