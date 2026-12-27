#!/usr/bin/env node
// Splits the staged changes of a git repo into several commits without git add -p / -i.
//   node split-staged.mjs plan [--cwd <repo>]
//     makes the backup branch backup/<date>-split, writes the staged diff as one patch file per hunk
//     (binary files, renames-as-delete+add and mode changes are one unit each) and lists them.
//   node split-staged.mjs commit --ids 1,3-4 --message "<text>" [--cwd <repo>]
//     stages exactly those hunks (git apply --cached) and commits them; the rest stay in the working tree, unstaged.
//     After the last hunk it compares the planned files with the staged change of the plan.
//     A commit that fails (a hook, no user.name) leaves the index as it was before the call, so the call can be repeated.
// It only adds commits: it never rewrites, resets or pushes anything. Exit 0 = done, 1 = refused, or all
// committed but not as planned (the message says why).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const STATE_FOLDER = 'git-history-ops';
const GIT_TIMEOUT_MS = 60000;
// git commit runs the project's hooks, which may build and test.
const COMMIT_TIMEOUT_MS = 30 * 60000;
const MAX_BUFFER = 1024 * 1024 * 1024;
const HUNK_START = /^@@ /m;
const HUNK_RANGES = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

class Refusal extends Error {}

function fail(message) {
  throw new Refusal(message);
}

function parseArguments(argv) {
  const [command, ...rest] = argv;
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    const name = rest[index];
    if (!name.startsWith('--') || rest[index + 1] === undefined) fail(`bad argument ${name}`);
    options[name.slice(2)] = rest[index + 1];
  }
  return { command, options };
}

// Runs git and returns its output as a latin1 string, so patch bytes survive a round trip unchanged.
function git(cwd, args, input, timeout = GIT_TIMEOUT_MS) {
  const result = spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd, input, encoding: 'latin1', timeout, maxBuffer: MAX_BUFFER,
  });
  if (result.error) fail(`git did not run: ${result.error.message}`);
  return { status: result.status, out: result.stdout, err: result.stderr.trim() };
}

function gitOrFail(cwd, args, input) {
  const result = git(cwd, args, input);
  if (result.status !== 0) fail(`git ${args[0]} failed: ${result.err.split('\n')[0]}`);
  return result.out;
}

function readableName(latin1Text) {
  return Buffer.from(latin1Text, 'latin1').toString('utf8');
}

// One unit per hunk: the file's header lines plus that hunk. A file without a hunk is one unit.
function splitIntoUnits(patchText) {
  const units = [];
  const fileSections = patchText.split(/^(?=diff --git )/m).filter(section => section.length > 0);
  for (const section of fileSections) {
    const firstHunk = section.search(HUNK_START);
    const fileName = readableName(section.split('\n')[0].replace(/^diff --git a\/.* b\//, ''));
    if (firstHunk === -1) {
      units.push({ file: fileName, summary: 'whole file (binary, mode or empty)', patch: section });
      continue;
    }
    const header = section.slice(0, firstHunk);
    const hunks = section.slice(firstHunk).split(/^(?=@@ )/m);
    for (const hunk of hunks) {
      units.push({ file: fileName, summary: hunk.split('\n')[0], patch: header + hunk });
    }
  }
  return units;
}

function parseIds(text, count) {
  const ids = new Set();
  for (const part of text.split(',')) {
    const range = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!range) fail(`bad id list "${text}"`);
    const from = Number(range[1]);
    const to = Number(range[2] ?? range[1]);
    for (let id = from; id <= to; id += 1) {
      if (id < 1 || id > count) fail(`no hunk ${id} (1-${count})`);
      ids.add(id);
    }
  }
  return [...ids];
}

// The path a git rev-parse call prints, as a path the file system knows (git prints UTF-8).
function gitPath(cwd, ...args) {
  return path.resolve(cwd, readableName(gitOrFail(cwd, ['rev-parse', ...args]).replace(/\r?\n$/, '')));
}

// git diff --cached covers the whole repo, git apply only the folder it runs in: every git call runs at the top.
function workTreeTop(cwd) {
  return gitPath(cwd, '--show-toplevel');
}

function stateFolder(cwd) {
  return path.join(gitPath(cwd, '--absolute-git-dir'), STATE_FOLDER);
}

function refuseUnsafeRepoState(cwd) {
  const inside = git(cwd, ['rev-parse', '--is-inside-work-tree']);
  if (inside.status !== 0 || inside.out.trim() !== 'true') fail('not inside a git work tree');
  for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']) {
    if (fs.existsSync(gitPath(cwd, '--git-path', marker))) fail(`a ${marker} is in progress: finish or abort it first`);
  }
  if (git(cwd, ['rev-parse', '--verify', '-q', 'HEAD']).status !== 0) fail('the repo has no commit yet');
  if (git(cwd, ['symbolic-ref', '-q', 'HEAD']).status !== 0) fail('HEAD is detached: check out a branch first');
}

// The user's git config and attributes must not decide what this patch holds: git apply must be able to read it, no
// staged file may be missing from it, and separate changes stay separate hunks.
function stagedPatch(cwd) {
  return gitOrFail(cwd, ['diff', '--cached', '--binary', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames',
    '--no-relative', '--src-prefix=a/', '--dst-prefix=b/', '--unified=3', '--inter-hunk-context=0',
    '--submodule=short', '--ignore-submodules=none']);
}

function makeBackupBranch(cwd) {
  const date = new Date().toISOString().slice(0, 10);
  let name = `backup/${date}-split`;
  for (let attempt = 2; git(cwd, ['rev-parse', '--verify', '-q', `refs/heads/${name}`]).status === 0; attempt += 1) {
    name = `backup/${date}-split-${attempt}`;
  }
  gitOrFail(cwd, ['branch', name, 'HEAD']);
  return name;
}

// The folder of an unfinished split can hold the only copy of text that was staged and is not in the work tree: it is
// moved aside, never deleted. Returns its new path, or null when there was nothing to keep.
function setAsideOldPlan(folder, patchText) {
  const statePath = path.join(folder, 'state.json');
  if (fs.existsSync(statePath)) {
    const old = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    const isDone = old.committed.length === old.unitCount;
    const isSamePlan = fs.readFileSync(path.join(folder, 'all.patch'), 'latin1') === patchText;
    if (!isDone && !isSamePlan) {
      let number = 2;
      while (fs.existsSync(`${folder}-${number}`)) number += 1;
      fs.renameSync(folder, `${folder}-${number}`);
      return `${folder}-${number}`;
    }
  }
  fs.rmSync(folder, { recursive: true, force: true });
  return null;
}

// The saved patch of one unit, in its two parts; hunk is empty for a whole-file unit.
function readUnit(folder, id) {
  const patch = fs.readFileSync(path.join(folder, `hunk-${id}.patch`), 'latin1');
  const hunkStart = patch.search(HUNK_START);
  if (hunkStart === -1) return { header: patch, hunk: '' };
  return { header: patch.slice(0, hunkStart), hunk: patch.slice(hunkStart) };
}

function addedMinusRemoved(hunk) {
  const [, , oldCount = '1', , newCount = '1'] = hunk.match(HUNK_RANGES);
  return Number(newCount) - Number(oldCount);
}

// git apply looks for a hunk from its new-side line on, a number that counts every earlier hunk of the file as applied.
// Between equal blocks it would take the wrong one, so the number is corrected for the hunks that are not in the index.
function patchToApply(folder, id, idsInIndex) {
  const { header, hunk } = readUnit(folder, id);
  if (hunk === '') return header;
  let missingLines = 0;
  for (let earlierId = id - 1; earlierId >= 1; earlierId -= 1) {
    const earlier = readUnit(folder, earlierId);
    if (earlier.header !== header) break;
    if (!idsInIndex.includes(earlierId)) missingLines += addedMinusRemoved(earlier.hunk);
  }
  const moved = hunk.replace(/^(@@ -\S+ \+)(\d+)/, (_, before, newStart) => `${before}${Number(newStart) - missingLines}`);
  return header + moved;
}

function changedFiles(cwd, from, to) {
  return gitOrFail(cwd, ['diff', '--name-only', '--no-renames', '-z', from, to, '--']).split('\0').filter(name => name.length > 0);
}

// Other files may have been committed between the groups; only the files of the plan must be as they were staged.
function checkPlannedFiles(cwd, state) {
  if (!state.plannedTree) return;
  const planned = new Set(changedFiles(cwd, state.head, state.plannedTree));
  const different = changedFiles(cwd, state.plannedTree, 'HEAD').filter(name => planned.has(name));
  if (different.length === 0) return;
  fail(`all hunks are committed, but not as planned: ${different.map(readableName).join(', ')} (compare: git diff ${state.plannedTree} HEAD); a commit hook or another commit may have changed them`);
}

function plan(cwd) {
  const patchText = stagedPatch(cwd);
  if (patchText.length === 0) fail('nothing is staged');
  const plannedTree = gitOrFail(cwd, ['write-tree']).trim();
  const head = gitOrFail(cwd, ['rev-parse', 'HEAD']).trim();
  const units = splitIntoUnits(patchText);
  const folder = stateFolder(cwd);
  const keptFolder = setAsideOldPlan(folder, patchText);
  fs.mkdirSync(folder, { recursive: true });
  const backup = makeBackupBranch(cwd);
  fs.writeFileSync(path.join(folder, 'all.patch'), patchText, 'latin1');
  units.forEach((unit, index) => {
    fs.writeFileSync(path.join(folder, `hunk-${index + 1}.patch`), unit.patch, 'latin1');
  });
  const state = {
    unitCount: units.length, committed: [], phase: 'planned', head, plannedTree,
    unitSummaries: units.map(unit => `${unit.file}  ${unit.summary}`),
  };
  fs.writeFileSync(path.join(folder, 'state.json'), JSON.stringify(state, null, 1));
  console.log(`backup branch ${backup} (way back, only after asking: git reset --soft ${backup} undoes the split's commits and stages their changes again, no file changes; staged diff saved in ${folder})`);
  if (keptFolder) console.log(`the saved diff of an earlier, unfinished split is kept in ${keptFolder}`);
  state.unitSummaries.forEach((line, index) => console.log(`${index + 1}\t${line}`));
}

// Stages the hunks and commits them. Whatever fails, the index file is put back, so the same call can be repeated.
function stageAndCommit(cwd, folder, state, ids, message) {
  const indexPath = gitPath(cwd, '--git-path', 'index');
  const indexBefore = fs.readFileSync(indexPath);
  try {
    if (state.phase === 'planned') {
      // Unstage everything; the working tree keeps every change, so nothing is lost.
      gitOrFail(cwd, ['apply', '--cached', '-R', path.join(folder, 'all.patch')]);
      if (stagedPatch(cwd).length > 0) fail('the staged changes could not all be unstaged');
    }
    const idsInIndex = [...state.committed];
    for (const id of ids) {
      const applied = git(cwd, ['apply', '--cached'], patchToApply(folder, id, idsInIndex));
      if (applied.status !== 0) fail(`hunk ${id} does not apply: ${applied.err.split('\n')[0]}`);
      idsInIndex.push(id);
    }
    const committed = git(cwd, ['commit', '-q', '-m', message], undefined, COMMIT_TIMEOUT_MS);
    if (committed.status !== 0) {
      const output = readableName(`${committed.out}${committed.err}`).trim();
      fail(`git commit failed; the staging is back as it was: fix the cause, then repeat this call. Its output:\n${output}`);
    }
  } catch (error) {
    fs.writeFileSync(indexPath, indexBefore);
    throw error;
  }
}

function commit(cwd, options) {
  if (!options.ids || !options.message) fail('commit needs --ids and --message');
  const folder = stateFolder(cwd);
  const statePath = path.join(folder, 'state.json');
  if (!fs.existsSync(statePath)) fail('no plan: run plan first');
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const ids = parseIds(options.ids, state.unitCount).sort((left, right) => left - right);
  const already = ids.filter(id => state.committed.includes(id));
  if (already.length > 0) fail(`hunk ${already.join(',')} is already committed`);

  const stagedNow = stagedPatch(cwd);
  if (state.phase === 'planned') {
    const planned = fs.readFileSync(path.join(folder, 'all.patch'), 'latin1');
    const wayBack = state.plannedTree ? ` (or, after a commit call that was cut off and with no git process left, git read-tree ${state.plannedTree} stages the plan again)` : '';
    if (stagedNow !== planned) fail(`the staged changes differ from the plan: run plan again${wayBack}`);
  } else if (stagedNow.length > 0) {
    fail('something is staged that this split did not stage: commit or unstage it first');
  }

  stageAndCommit(cwd, folder, state, ids, options.message);
  state.phase = 'splitting';
  state.committed.push(...ids);
  fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
  const remaining = state.unitSummaries
    .map((line, index) => ({ id: index + 1, line }))
    .filter(item => !state.committed.includes(item.id));
  const head = gitOrFail(cwd, ['rev-parse', '--short', 'HEAD']).trim();
  console.log(`committed ${ids.join(',')} as ${head}; ${remaining.length === 0 ? 'all hunks committed' : `left: ${remaining.map(item => item.id).join(',')}`}`);
  if (remaining.length === 0) checkPlannedFiles(cwd, state);
}

function main() {
  const { command, options } = parseArguments(process.argv.slice(2));
  const startFolder = path.resolve(options.cwd ?? process.cwd());
  if (!['plan', 'commit'].includes(command)) fail('usage: split-staged.mjs plan | commit --ids <list> --message <text> [--cwd <repo>]');
  if (!fs.existsSync(startFolder)) fail(`no folder ${startFolder}`);
  refuseUnsafeRepoState(startFolder);
  const topFolder = workTreeTop(startFolder);
  if (command === 'plan') plan(topFolder);
  else commit(topFolder, options);
}

try {
  main();
} catch (error) {
  if (!(error instanceof Refusal)) throw error;
  console.error(`split-staged: ${error.message}`);
  process.exitCode = 1;
}
