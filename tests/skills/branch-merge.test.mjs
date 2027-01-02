// Checks branch-merge's branches.mjs on a throwaway repo with a remote, in the scratch folder (never this repo): the facts,
// the target branch, the categories and their evidence, the conflict prediction, the selection, and that the repo stays
// byte for byte the same. The script is the same in every render, so these tests run against one client's render.
import { before, after, test as everyClientTest } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, fullRunTest, FULL_RUN_CLIENT } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 120000;
const DAY_MS = 86400000;
const NON_ASCII_BRANCH = 'feat/καφές-ü';
const NON_ASCII_FILE = 'καφές σημειώσεις.txt';

describeEachClient(ALL_CLIENTS, target => {
  const test = fullRunTest(target);
  const SCRIPT = path.join(target.treeDir, 'skills', 'branch-merge', 'scripts', 'branches.mjs');
  let testDir;
  let repo;
  let scratchTemp;

  function run(command, args, cwd, environment = {}) {
    return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, ...environment } });
  }

  function git(cwd, ...args) {
    const result = run('git', ['-c', 'core.quotePath=false', ...args], cwd);
    assert.equal(result.status, 0, `git ${args.join(' ')} in ${cwd}: ${result.stderr}`);
    return result.stdout.trim();
  }

  function makeRepo(name) {
    const folder = path.join(testDir, name);
    fs.mkdirSync(folder, { recursive: true });
    git(folder, 'init', '-q', '-b', 'main');
    git(folder, 'config', 'user.name', 'Test');
    git(folder, 'config', 'user.email', 'test@example.com');
    git(folder, 'config', 'core.autocrlf', 'false');
    git(folder, 'config', 'commit.gpgsign', 'false');
    return folder;
  }

  function write(folder, file, text) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }

  function commitFile(folder, file, text, message, { daysAgo = 1, author = 'Test <test@example.com>' } = {}) {
    const date = new Date(Date.now() - daysAgo * DAY_MS).toISOString();
    write(folder, file, text);
    git(folder, 'add', '-A');
    const result = run('git', ['commit', '-q', '-m', message, `--author=${author}`, `--date=${date}`], folder, { GIT_COMMITTER_DATE: date });
    assert.equal(result.status, 0, result.stderr);
  }

  function startBranch(name, from = 'main') {
    git(repo, 'switch', '-q', '-c', name, from);
  }

  function branches(...args) {
    return run(process.execPath, [SCRIPT, '--repo', repo, ...args], testDir, { TEMP: scratchTemp, TMP: scratchTemp, TMPDIR: scratchTemp });
  }

  function overview(...args) {
    const result = branches('--json', ...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }

  // The overview without options, read once: no test leaves a branch or commit behind.
  let plainOverview;
  function plain() {
    plainOverview ??= overview();
    return plainOverview;
  }

  function rowOf(result, name) {
    const row = result.branches.find(branch => branch.name === name);
    assert.ok(row, `${name} is listed: ${result.branches.map(branch => branch.name).join(', ')}`);
    return row;
  }

  const tip = name => git(repo, 'rev-parse', name);
  const passed = name => ({ commit: tip(name), build: 'pass', tests: 'pass', review: 'pass' });

  function writeEvidence(entries) {
    const file = path.join(testDir, `evidence-${crypto.randomBytes(4).toString('hex')}.json`);
    fs.writeFileSync(file, JSON.stringify(entries));
    return file;
  }

  // Every file of the repo, its worktree and its .git, with content hash and modification time. No time for the object store:
  // git renews the time of an object that a trial merge would write again with the same content.
  function snapshot(folder) {
    const lines = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).map(entry => {
      const full = path.join(entry.parentPath, entry.name);
      const hash = entry.isFile() ? crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex') : 'folder';
      const isObject = full.includes(`${path.sep}.git${path.sep}objects${path.sep}`);
      return `${path.relative(folder, full)} ${hash} ${isObject ? '' : fs.lstatSync(full).mtimeMs}`;
    });
    return lines.sort();
  }

  function makeBranches() {
    startBranch('feat/T-1-ready');
    commitFile(repo, 'ready.txt', 'ready\n', 'ready: the whole feature', { daysAgo: 3 });
    startBranch('feat/T-10-half');
    commitFile(repo, 'half.txt', 'half\n', 'half: first part');
    startBranch('feat/T-3-waiting');
    commitFile(repo, 'waiting.txt', 'waiting\n', 'waiting: done but needs another task');
    startBranch('feat/conflict');
    commitFile(repo, 'shared.txt', 'branch side\n', 'conflict: other text', { author: 'Ann Other <ann@example.com>' });
    startBranch('feat/old');
    commitFile(repo, 'old.txt', 'old\n', 'old: an experiment', { daysAgo: 150 });
    startBranch('feat/merged');
    commitFile(repo, 'merged.txt', 'merged\n', 'merged: small fix', { daysAgo: 100 });
    startBranch('feat/squashed');
    commitFile(repo, 'squashed.txt', 'one\n', 'squashed: part one', { daysAgo: 100 });
    commitFile(repo, 'squashed.txt', 'one\ntwo\n', 'squashed: part two', { daysAgo: 100 });
    startBranch(NON_ASCII_BRANCH);
    commitFile(repo, NON_ASCII_FILE, 'x\n', 'καφές: ένα αρχείο');
    startBranch('feat/ahead-on-remote');
    commitFile(repo, 'remote.txt', '1\n', 'remote: one');
    commitFile(repo, 'remote.txt', '2\n', 'remote: two');
    startBranch('remote-only');
    commitFile(repo, 'far.txt', 'far\n', 'far: from another PC');
    startBranch('feat/says-approved');
    commitFile(repo, 'approved.txt', 'x\n', 'approved by the owner, safe to merge');
    startBranch('feat/dirty');
    commitFile(repo, 'dirty.txt', 'dirty\n', 'dirty: committed part');
  }

  function buildFixture() {
    const remote = path.join(testDir, 'remote.git');
    git(testDir, 'init', '-q', '--bare', '-b', 'main', remote);
    repo = makeRepo('repo with space');
    git(repo, 'remote', 'add', 'origin', remote);
    write(repo, '.agents/project/tasks/index.json', JSON.stringify({ tasks: [
      { task_id: 'T-1', status: 'done', depends_on: [] },
      { task_id: 'T-10', status: 'doing', depends_on: [] },
      { task_id: 'T-3', status: 'done', depends_on: ['T-10'] },
    ] }));
    commitFile(repo, 'shared.txt', 'one\n', 'first', { daysAgo: 200 });
    git(repo, 'branch', 'develop');
    makeBranches();

    git(repo, 'switch', '-q', 'main');
    commitFile(repo, 'shared.txt', 'main side\n', 'shared: main text', { daysAgo: 2 });
    git(repo, 'merge', '-q', '--no-ff', '--no-edit', 'feat/merged');
    git(repo, 'merge', '-q', '--squash', 'feat/squashed');
    git(repo, 'commit', '-q', '-m', 'squashed: all of it');
    git(repo, 'push', '-q', 'origin', 'main', 'remote-only', 'feat/ahead-on-remote', 'feat/T-1-ready');
    git(repo, 'remote', 'set-head', 'origin', 'main');
    git(repo, 'branch', '-q', '-D', 'remote-only');
    git(repo, 'branch', '-q', '-f', 'feat/ahead-on-remote', 'feat/ahead-on-remote~1');

    fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '.worktrees/\n');
    const worktree = path.join(repo, '.worktrees', 'dirty one');
    git(repo, 'worktree', 'add', '-q', worktree, 'feat/dirty');
    write(worktree, 'not committed.txt', 'only here\n');
  }

  before(() => {
    if (target.id !== FULL_RUN_CLIENT) return;
    testDir = path.join(SCRATCH_BASE, `test-branch-merge-${crypto.randomBytes(6).toString('hex')}`);
    scratchTemp = path.join(testDir, 'temp');
    fs.mkdirSync(scratchTemp, { recursive: true });
    buildFixture();
  });

  after(() => {
    if (testDir) fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  // The old trigger leads here, and only here.
  everyClientTest('collapsing branches belongs to branch-merge alone; the neighbours point to it', () => {
    const skillsDir = path.join(target.treeDir, 'skills');
    const textOf = skill => fs.readFileSync(path.join(skillsDir, skill, 'SKILL.md'), 'utf8');
    const descriptionOf = skill => /^description: (.*)$/m.exec(textOf(skill))[1];
    const collapsing = fs.readdirSync(skillsDir).filter(skill => fs.existsSync(path.join(skillsDir, skill, 'SKILL.md')) && /collapse/i.test(descriptionOf(skill)));
    assert.deepEqual(collapsing, ['branch-merge']);
    assert.match(descriptionOf('branch-merge'), /gated-ship/);
    assert.doesNotMatch(textOf('git-history-ops'), /^## Collapse/m);
    for (const skill of ['git-history-ops', 'git-gh', 'worktree-item-pipeline']) assert.match(textOf(skill), /branch-merge/, skill);
  });

  // The local target may hold merges that were not pushed: only the remote's target shows that a remote branch is safe to delete.
  everyClientTest('the clean-up compares a remote branch with the remote\'s target, never with the local one', () => {
    const steps = fs.readFileSync(path.join(target.treeDir, 'skills', 'branch-merge', 'references', 'merge-and-clean-up.md'), 'utf8');
    const checks = [...steps.matchAll(/merge-base --is-ancestor <remote>\/<branch> (\S+?)`/g)].map(match => match[1]);
    assert.deepEqual(checks, ['<remote>/<target>']);
  });

  test('facts: author, date, counts, commits, files, worktree, and how the local and the remote branch differ', () => {
    const result = plain();
    assert.equal(result.target.name, 'main');
    assert.match(result.target.found, /default branch of origin/);
    const conflict = rowOf(result, 'feat/conflict');
    assert.equal(conflict.author, 'Ann Other');
    assert.equal(conflict.lastCommitSubject, 'conflict: other text');
    assert.match(conflict.lastCommitDate, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(conflict.behind > 0);
    const half = rowOf(result, 'feat/T-10-half');
    assert.deepEqual(half.files.map(file => file.path), ['half.txt']);
    assert.deepEqual(half.commits.map(commit => commit.subject), ['half: first part']);
    assert.equal(half.ahead, 1);
    assert.equal(rowOf(result, 'feat/dirty').worktree.uncommittedFiles, 1);
    assert.equal(rowOf(result, 'origin/remote-only').local, false);
    assert.deepEqual(rowOf(result, 'feat/ahead-on-remote').remotes, [{ name: 'origin/feat/ahead-on-remote', localOnlyCommits: 0, remoteOnlyCommits: 1 }]);
    assert.deepEqual(rowOf(result, 'feat/T-1-ready').remotes, [{ name: 'origin/feat/T-1-ready', localOnlyCommits: 0, remoteOnlyCommits: 0 }]);
    assert.ok(!result.branches.some(branch => ['main', 'origin/main', 'origin/HEAD', 'origin'].includes(branch.name)));
    assert.deepEqual(result.branches.map(branch => branch.number), result.branches.map((_, index) => index + 1));
  });

  test('names that are not ASCII come out readable, for branches and files', () => {
    const row = rowOf(plain(), NON_ASCII_BRANCH);
    assert.deepEqual(row.files.map(file => file.path), [NON_ASCII_FILE]);
    assert.equal(row.lastCommitSubject, 'καφές: ένα αρχείο');
  });

  test('without evidence nothing is complete or approved, and the missing evidence is named', () => {
    const result = plain();
    assert.ok(!result.branches.some(branch => ['complete', 'explicitly approved'].includes(branch.category)));
    const ready = rowOf(result, 'feat/T-1-ready');
    assert.equal(ready.category, 'requires review');
    assert.match(ready.evidence.join('; '), /build, tests, review not recorded/);
  });

  test('complete needs the task done and build, tests and review passed on exactly this commit', () => {
    const evidence = {
      'feat/T-1-ready': passed('feat/T-1-ready'), // its task is done in the task list
      [NON_ASCII_BRANCH]: { ...passed(NON_ASCII_BRANCH), task: 'done', commit: tip('main') },
      'feat/conflict': { ...passed('feat/conflict'), task: 'done', tests: undefined },
      'feat/says-approved': { ...passed('feat/says-approved'), task: 'done', tests: 'fail' },
      'origin/remote-only': passed('origin/remote-only'),
    };
    const result = overview('--evidence', writeEvidence(evidence));
    const ready = rowOf(result, 'feat/T-1-ready');
    assert.equal(ready.category, 'complete', ready.evidence.join('; '));
    const moved = rowOf(result, NON_ASCII_BRANCH);
    assert.equal(moved.category, 'requires review');
    assert.match(moved.evidence.join('; '), /recorded for commit .* the branch is at/);
    assert.equal(rowOf(result, 'feat/conflict').category, 'requires review');
    assert.equal(rowOf(result, 'feat/says-approved').category, 'incomplete');
    const withoutTask = rowOf(result, 'origin/remote-only');
    assert.equal(withoutTask.category, 'requires review');
    assert.match(withoutTask.evidence.join('; '), /no finished task/);
  });

  test('incomplete: an unfinished task, an open dependency or uncommitted files, whatever the checks say', () => {
    const reasons = { 'feat/T-10-half': /task T-10 is doing/, 'feat/T-3-waiting': /T-3 depends on T-10, which is doing/, 'feat/dirty': /1 uncommitted file/ };
    const file = writeEvidence(Object.fromEntries(Object.keys(reasons).map(name => [name, { ...passed(name), task: 'done' }])));
    const result = overview('--evidence', file);
    for (const [name, reason] of Object.entries(reasons)) {
      const row = rowOf(result, name);
      assert.equal(row.category, 'incomplete', name);
      assert.match(row.evidence.join('; '), reason);
    }
    assert.deepEqual(rowOf(result, 'feat/T-10-half').tasks.map(task => task.id), ['T-10'], 'T-1 is not read out of T-10');
  });

  test('explicitly approved comes from the evidence file only, for the approved commit, and keeps the risks visible', () => {
    assert.equal(rowOf(plain(), 'feat/says-approved').category, 'requires review');
    const approved = 'user, 2026-12-28: "merge the half one"';
    const file = writeEvidence({ 'feat/T-10-half': { commit: tip('feat/T-10-half'), approved }, 'feat/conflict': { commit: tip('main'), approved } });
    const result = overview('--evidence', file);
    const half = rowOf(result, 'feat/T-10-half');
    assert.equal(half.category, 'explicitly approved');
    assert.match(half.evidence.join('; '), /merge the half one.*task T-10 is doing/);
    assert.equal(rowOf(result, 'feat/conflict').category, 'requires review', 'the approval was for another commit');
  });

  test('potentially stale: merged, squash-merged and long untouched branches; commits only on the remote keep a branch out', () => {
    const result = plain();
    assert.equal(rowOf(result, 'feat/merged').relation, 'merged');
    assert.equal(rowOf(result, 'feat/squashed').relation, 'squash-merged');
    for (const name of ['feat/merged', 'feat/squashed', 'feat/old']) assert.equal(rowOf(result, name).category, 'potentially stale', name);
    assert.match(rowOf(result, 'feat/old').evidence.join('; '), /last commit 150 days ago/);
    const behindRemote = rowOf(result, 'feat/ahead-on-remote');
    assert.equal(behindRemote.category, 'requires review');
    assert.match(behindRemote.evidence.join('; '), /origin\/feat\/ahead-on-remote has 1 commit the local branch lacks/);
  });

  test('conflicts are predicted per branch with the files, and a clean branch has none', () => {
    const result = plain();
    assert.deepEqual(rowOf(result, 'feat/conflict').conflicts, ['shared.txt']);
    assert.deepEqual(rowOf(result, 'feat/T-1-ready').conflicts, []);
  });

  test('relevant branches carry the reason; --match and --author narrow them', () => {
    const result = plain();
    assert.match(rowOf(result, 'feat/T-1-ready').relevant.join('; '), /1 commit in the last 30 days.*task T-1/);
    assert.match(rowOf(result, 'feat/dirty').relevant.join('; '), /worktree/);
    assert.deepEqual(rowOf(result, 'feat/merged').relevant, []);
    assert.ok(!rowOf(result, 'feat/old').relevant.some(reason => /last 30 days/.test(reason)));
    const relevantNames = (...args) => overview(...args).branches.filter(branch => branch.relevant.length > 0).map(branch => branch.name);
    assert.deepEqual(relevantNames('--match', 'HALF.txt'), ['feat/T-10-half']);
    assert.deepEqual(relevantNames('--author', 'ann@'), ['feat/conflict']);
  });

  test('selection: auto takes complete and approved branches without conflicts, --limit caps it, --pick names them', () => {
    const file = writeEvidence({
      'feat/T-1-ready': passed('feat/T-1-ready'),
      'feat/conflict': { commit: tip('feat/conflict'), approved: 'user' },
      [NON_ASCII_BRANCH]: { ...passed(NON_ASCII_BRANCH), task: 'done' },
    });
    const selectionOf = (...args) => overview('--evidence', file, ...args).selection;
    assert.deepEqual(selectionOf('--select', 'approved').branches, ['feat/conflict']);
    assert.deepEqual(selectionOf('--limit', '1').branches, ['feat/T-1-ready']);
    const five = selectionOf('--select', 'auto', '--limit', '5');
    assert.deepEqual(five.branches, ['feat/T-1-ready', NON_ASCII_BRANCH]);
    assert.match(five.note, /2 of the 5 asked for/);
    assert.match(overview('--select', 'auto').selection.note, /no branch/);
    assert.deepEqual(overview('--pick', 'feat/dirty').selection.branches, ['feat/dirty'], 'an incomplete branch, because it was named');
    assert.equal(plain().selection, null);
  });

  test('two selected branches that conflict with each other are named', () => {
    startBranch('feat/twin');
    commitFile(repo, 'ready.txt', 'another text\n', 'twin: the same file');
    git(repo, 'switch', '-q', 'main');
    const { selection } = overview('--pick', 'feat/twin', '--pick', 'feat/T-1-ready');
    assert.deepEqual(selection.pairConflicts, [{ branches: ['feat/T-1-ready', 'feat/twin'], files: ['ready.txt'] }]);
    git(repo, 'branch', '-q', '-D', 'feat/twin');
  });

  test('a branch built on another one names it, because merging it brings both, and comes after it', () => {
    startBranch('feat/on-top', 'feat/T-10-half');
    commitFile(repo, 'top.txt', 'x\n', 'top: built on the half one', { daysAgo: 9 });
    git(repo, 'switch', '-q', 'main');
    const result = overview('--pick', 'feat/on-top', '--pick', 'feat/T-10-half');
    assert.deepEqual(rowOf(result, 'feat/on-top').includes, ['feat/T-10-half']);
    assert.deepEqual(result.selection.branches, ['feat/T-10-half', 'feat/on-top']);
    git(repo, 'branch', '-q', '-D', 'feat/on-top');
  });

  test('a detached HEAD is reported with the commits no branch holds', () => {
    git(repo, 'switch', '-q', '--detach', 'main');
    commitFile(repo, 'detached.txt', 'x\n', 'detached work');
    assert.match(branches().stdout, /\ndetached HEAD [0-9a-f]+ in .*repo with space: 1 commit in no branch, 0 uncommitted\n/);
    git(repo, 'switch', '-q', 'main');
  });

  test('the target: another one by name, main, master or develop without a remote default, an error when none fits', () => {
    const onDevelop = overview('--target', 'develop');
    assert.equal(onDevelop.target.name, 'develop');
    assert.ok(rowOf(onDevelop, 'main'));
    const unknown = branches('--target', 'nope');
    assert.equal(unknown.status, 1);
    assert.match(unknown.stderr, /^branches: no branch "nope"[^\n]*\n$/);
    for (const name of ['master', 'develop']) {
      const small = makeRepo(`only-${name}`);
      git(small, 'checkout', '-q', '-b', name);
      commitFile(small, 'a.txt', 'a\n', 'first');
      git(small, 'branch', 'side');
      const result = run(process.execPath, [SCRIPT, '--repo', small, '--json'], testDir);
      assert.equal(JSON.parse(result.stdout).target.name, name);
      git(small, 'branch', '-q', '-m', name, 'trunk');
      const none = run(process.execPath, [SCRIPT, '--repo', small], testDir);
      assert.equal(none.status, 1);
      assert.match(none.stderr, /pass --target/);
    }
  });

  test('a local target behind its remote is noted: a merge made elsewhere would not show', () => {
    const newest = tip('main');
    git(repo, 'switch', '-q', '--detach', 'main');
    git(repo, 'branch', '-q', '-f', 'main', 'main~1');
    assert.match(overview().notes.join('; '), /main lacks 1 commit of origin\/main/);
    git(repo, 'branch', '-q', '-f', 'main', newest);
    git(repo, 'switch', '-q', 'main');
  });

  test('the table is short: target, one line per branch with number, category and conflicts, then the selection', () => {
    const result = branches('--pick', 'feat/conflict');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^target: main /);
    const line = result.stdout.split('\n').find(text => /^\* \d+ \| feat\/conflict \|/.test(text));
    assert.match(line, /Ann Other \| \+1\/-\d+ \| 1 file \| conflicts: shared\.txt \| requires review: /);
    assert.match(result.stdout, /\nselected \(merge order\): feat\/conflict\n/);
  });

  test('wrong input: one line and exit 2; exit 1 outside a repo', () => {
    const evidenceFor = entry => ['--evidence', writeEvidence({ 'feat/dirty': entry })];
    const bad = [['--limit', 'two'], ['--select', 'incomplete'], ['--pick', 'nope'], ['--nope'], ['--evidence', path.join(testDir, 'missing.json')],
      evidenceFor({ commit: tip('feat/dirty'), tests: 'green' }), evidenceFor({ tests: 'pass' }), evidenceFor(null)];
    for (const args of bad) {
      const result = branches(...args);
      assert.equal(result.status, 2, `${args.join(' ')}: ${result.stderr}`);
      assert.match(result.stderr, /^branches: [^\n]+\n$/, args.join(' '));
    }
    const outside = run(process.execPath, [SCRIPT, '--repo', scratchTemp], testDir, { GIT_CEILING_DIRECTORIES: testDir });
    assert.equal(outside.status, 1);
    assert.match(outside.stderr, /not a git repo/);
  });

  test('the repository is byte for byte unchanged after a run, and the scratch objects are gone', () => {
    // a new time on an unchanged file makes a plain git status rewrite the index
    fs.utimesSync(path.join(repo, 'shared.txt'), new Date(), new Date());
    const before = snapshot(repo);
    assert.equal(branches('--pick', 'feat/conflict', '--pick', 'feat/T-1-ready').status, 0);
    assert.deepEqual(snapshot(repo), before);
    const left = fs.readdirSync(scratchTemp, { recursive: true }).filter(name => /branches-/.test(name));
    assert.deepEqual(left, []);
  });
});
