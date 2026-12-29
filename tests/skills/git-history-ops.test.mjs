// Checks git-history-ops' split-staged.mjs on throwaway repos in the scratch folder (never this repo): plan and commit by
// hunk (text, non-ASCII name, binary; in a folder with such a name; with the user's own diff settings), its refusals, and the plain-git recipes of SKILL.md (trial merge with
// merge-tree, merging an unrelated repo under a subfolder) with the backup branch left in place.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'skills', 'git-history-ops', 'scripts', 'split-staged.mjs');
  const SKILL_TEXT = fs.readFileSync(path.join(target.treeDir, 'skills', 'git-history-ops', 'SKILL.md'), 'utf8');
  const RUN_TIMEOUT_MS = 60000;
  const LINES_IN_FILE = 40;
  const NON_ASCII_NAME = 'café notes.txt';

  let testDir;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-git-history-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function run(command, args, cwd) {
    return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  function git(cwd, ...args) {
    const result = run('git', ['-c', 'core.quotePath=false', ...args], cwd);
    assert.equal(result.status, 0, `git ${args.join(' ')} in ${cwd}: ${result.stderr}`);
    return result.stdout.trim();
  }

  function split(cwd, ...args) {
    return run(process.execPath, [SCRIPT, ...args], cwd);
  }

  function initRepo(folder) {
    git(folder, 'init', '-q', '-b', 'main');
    git(folder, 'config', 'user.name', 'Test');
    git(folder, 'config', 'user.email', 'test@example.com');
    git(folder, 'config', 'core.autocrlf', 'false');
  }

  function makeRepo(name) {
    const repo = path.join(testDir, `${name}-${crypto.randomBytes(3).toString('hex')}`);
    fs.mkdirSync(repo, { recursive: true });
    initRepo(repo);
    return repo;
  }

  function write(repo, file, text) {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), text);
  }

  function numberedLines(prefix = 'line') {
    return Array.from({ length: LINES_IN_FILE }, (_, index) => `${prefix} ${index + 1}\n`).join('');
  }

  function commitAll(repo, message) {
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', message);
  }

  // A repo whose staged change has two far-apart hunks in one file, a changed non-ASCII file and a new binary file.
  function makeMixedStagedRepo() {
    const repo = makeRepo('split');
    write(repo, 'app.txt', numberedLines());
    write(repo, NON_ASCII_NAME, 'one\n');
    commitAll(repo, 'start');
    const lines = numberedLines().split('\n');
    lines[1] = 'login fixed';
    lines[LINES_IN_FILE - 2] = 'export added';
    write(repo, 'app.txt', lines.join('\n'));
    write(repo, NON_ASCII_NAME, 'one\ntwo\n');
    fs.writeFileSync(path.join(repo, 'logo.bin'), Buffer.from([0, 1, 2, 255, 0, 7]));
    git(repo, 'add', '-A');
    return repo;
  }

  test('plan lists one numbered line per hunk and makes the backup branch', () => {
    const repo = makeMixedStagedRepo();
    const result = split(repo, 'plan');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /backup branch backup\/\d{4}-\d{2}-\d{2}-split/);
    const hunkLines = result.stdout.split('\n').filter(line => /^\d+\t/.test(line));
    assert.equal(hunkLines.length, 4, result.stdout);
    assert.ok(result.stdout.includes(NON_ASCII_NAME), 'the non-ASCII name is shown readably');
    assert.match(git(repo, 'branch', '--list', 'backup/*'), /backup\//);
  });

  test('commit takes the chosen hunks only, in order, and ends with the whole change committed', () => {
    const repo = makeMixedStagedRepo();
    const stagedBefore = git(repo, 'diff', '--cached', '--binary');
    const hunkLines = split(repo, 'plan').stdout.split('\n').filter(line => /^\d+\t/.test(line));
    const idOf = text => hunkLines.find(line => line.includes(text)).split('\t')[0];
    const appHunks = hunkLines.filter(line => line.includes('app.txt')).map(line => line.split('\t')[0]);
    assert.equal(appHunks.length, 2);

    const first = split(repo, 'commit', '--ids', appHunks[0], '--message', 'fix the login line');
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /left: /);
    assert.equal(git(repo, 'show', '--stat', '--format=', 'HEAD').split('\n').length, 2, 'one file, one hunk');
    assert.match(git(repo, 'show', 'HEAD:app.txt'), /login fixed/);
    assert.doesNotMatch(git(repo, 'show', 'HEAD:app.txt'), /export added/);

    const rest = [appHunks[1], idOf(NON_ASCII_NAME), idOf('logo.bin')].join(',');
    const second = split(repo, 'commit', '--ids', rest, '--message', 'add export and assets');
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /all hunks committed/);
    assert.equal(git(repo, 'status', '--porcelain'), '', 'nothing left over');
    const backup = git(repo, 'branch', '--list', 'backup/*').replace('*', '').trim();
    assert.ok(git(repo, 'diff', '--binary', backup, 'HEAD').length > 0);
    assert.equal(git(repo, 'rev-list', '--count', `${backup}..HEAD`), '2');
    assert.ok(stagedBefore.length > 0);
  });

  test('the printed way back undoes the split commits and leaves every file in the work tree as it was', () => {
    const repo = makeMixedStagedRepo();
    const stagedBefore = git(repo, 'diff', '--cached', '--binary');
    fs.appendFileSync(path.join(repo, 'app.txt'), 'never staged\n');
    const appText = fs.readFileSync(path.join(repo, 'app.txt'), 'utf8');
    const planned = split(repo, 'plan').stdout;
    const wayBack = planned.match(/git (reset --\w+ backup\/[\w-]+)/);
    assert.ok(wayBack, planned);
    assert.equal(split(repo, 'commit', '--ids', '1-4', '--message', 'everything').status, 0);

    git(repo, ...wayBack[1].split(' '));
    assert.equal(fs.readFileSync(path.join(repo, 'app.txt'), 'utf8'), appText);
    assert.equal(git(repo, 'diff', '--cached', '--binary'), stagedBefore, 'the whole change is staged again');
    assert.doesNotMatch(SKILL_TEXT, /reset --hard/);
  });

  test('in a folder with a non-ASCII name the plan is stored inside .git, and a merge in progress in a linked worktree is seen', () => {
    const parent = path.join(testDir, `accent-${crypto.randomBytes(3).toString('hex')}`);
    const repo = path.join(parent, 'josé');
    fs.mkdirSync(repo, { recursive: true });
    initRepo(repo);
    write(repo, 'a.txt', 'a\n');
    commitAll(repo, 'start');
    git(repo, 'branch', 'feature');
    const worktree = `${parent}-worktree`;
    git(repo, 'worktree', 'add', '-q', worktree, 'feature');
    write(repo, 'a.txt', 'a\nb\n');
    git(repo, 'add', 'a.txt');
    assert.equal(split(repo, 'plan').status, 0);
    assert.deepEqual(fs.readdirSync(parent), ['josé'], 'no second folder beside the repo');
    assert.ok(fs.existsSync(path.join(repo, '.git', 'git-history-ops', 'state.json')));
    assert.equal(split(repo, 'commit', '--ids', '1', '--message', 'second line').status, 0);

    write(worktree, 'side.txt', 'side\n');
    commitAll(worktree, 'side');
    git(worktree, 'merge', '-q', '--no-commit', '--no-ff', 'main');
    const refused = split(worktree, 'plan');
    assert.equal(refused.status, 1, refused.stdout);
    assert.match(refused.stderr, /a MERGE_HEAD is in progress/);
  });

  test('the user\'s own diff settings change neither the listed names nor the patches', () => {
    const settings = {
      'diff.noprefix': 'true', 'diff.mnemonicPrefix': 'true', 'diff.context': '0', 'diff.interHunkContext': '20',
      'diff.submodule': 'log', 'diff.ignoreSubmodules': 'all', 'diff.upper.textconv': 'tr a-z A-Z <',
    };
    const repo = makeRepo('settings');
    for (const [name, value] of Object.entries(settings)) git(repo, 'config', name, value);
    write(repo, '.gitattributes', '*.doc diff=upper\n');
    write(repo, 'app.txt', numberedLines());
    fs.writeFileSync(path.join(repo, 'f.doc'), Buffer.from([0, 97, 98, 10]));
    commitAll(repo, 'start');
    const start = git(repo, 'rev-parse', 'HEAD');
    write(repo, 'app.txt', numberedLines().replace('line 5\n', 'line five\n').replace('line 20\n', 'line twenty\n'));
    fs.writeFileSync(path.join(repo, 'f.doc'), Buffer.from([0, 97, 99, 10]));
    git(repo, 'add', '-A');
    git(repo, 'update-index', '--add', '--cacheinfo', `160000,${start},module`);
    const plannedTree = git(repo, 'write-tree');

    const planned = split(repo, 'plan');
    assert.equal(planned.status, 0, planned.stderr);
    const names = planned.stdout.split('\n').filter(line => /^\d+\t/.test(line)).map(line => line.split('  ')[0]);
    assert.deepEqual(names, ['1\tapp.txt', '2\tapp.txt', '3\tf.doc', '4\tmodule']);
    const first = split(repo, 'commit', '--ids', '1', '--message', 'text');
    assert.equal(first.status, 0, first.stderr);
    assert.equal(git(repo, 'diff-tree', '-r', '--name-only', start, 'HEAD'), 'app.txt', 'only the chosen file is committed');
    assert.equal(git(repo, 'show', 'HEAD:app.txt'), numberedLines().replace('line 5\n', 'line five\n').trim(), 'only the chosen hunk is committed');
    const rest = split(repo, 'commit', '--ids', '2-4', '--message', 'the rest');
    assert.equal(rest.status, 0, rest.stderr);
    assert.equal(git(repo, 'rev-parse', 'HEAD^{tree}'), plannedTree);
  });

  test('run from a subfolder, commit takes only the chosen file and leaves the other for later', () => {
    const repo = makeRepo('subfolder');
    write(repo, 'root.txt', 'one\n');
    write(repo, 'sub/s.txt', 'one\n');
    commitAll(repo, 'start');
    write(repo, 'root.txt', 'one\ntwo\n');
    write(repo, 'sub/s.txt', 'one\ntwo\n');
    git(repo, 'add', '-A');
    const subfolder = path.join(repo, 'sub');
    const hunkLines = split(subfolder, 'plan').stdout.split('\n').filter(line => /^\d+\t/.test(line));
    const idOf = text => hunkLines.find(line => line.includes(text)).split('\t')[0];
    const committedFiles = () => git(repo, 'show', '--name-only', '--format=', 'HEAD');

    const first = split(subfolder, 'commit', '--ids', idOf('sub/s.txt'), '--message', 'the file in sub');
    assert.equal(first.status, 0, first.stderr);
    assert.equal(committedFiles(), 'sub/s.txt');
    const second = split(subfolder, 'commit', '--ids', idOf('root.txt'), '--message', 'the file in the root');
    assert.equal(second.status, 0, second.stderr);
    assert.equal(committedFiles(), 'root.txt');
    assert.equal(git(repo, 'status', '--porcelain'), '');
  });

  // Equal blocks: git apply finds a hunk's context in several places and takes the one next to the line it starts at.
  // Staged: hunk 1 adds a block near the top, hunk 2 removes lines further down, hunk 3 changes line 60.
  function makeEqualBlocksRepo() {
    const BLOCK = ['- item:', '  a: 1', '  b: 2', '  c: 3', '  d: 4', '  e: 5', '  f: 6', '  g: 7'];
    const repo = makeRepo('blocks');
    const lines = Array.from({ length: 12 }, () => BLOCK).flat();
    write(repo, 'f.yml', `${lines.join('\n')}\n`);
    commitAll(repo, 'start');
    lines[59] = '  c: CHANGED';
    lines.splice(32, 3);
    lines.splice(8, 0, ...BLOCK.map(line => `${line} new`));
    write(repo, 'f.yml', `${lines.join('\n')}\n`);
    git(repo, 'add', '-A');
    return repo;
  }

  for (const groups of [['3', '2', '1'], ['2', '1,3'], ['3,1', '2'], ['3,2,1']]) {
    test(`hunks of a file with equal blocks land on their own lines, committed as ${groups.join(' then ')}`, () => {
      const repo = makeEqualBlocksRepo();
      const plannedTree = git(repo, 'write-tree');
      const plan = split(repo, 'plan').stdout;
      assert.equal(plan.split('\n').filter(line => /^\d+\t/.test(line)).length, 3, plan);
      let last;
      for (const ids of groups) {
        last = split(repo, 'commit', '--ids', ids, '--message', `group ${ids}`);
        assert.equal(last.status, 0, last.stderr);
        if (ids === '3') assert.equal(git(repo, 'show', 'HEAD:f.yml').split('\n')[59], '  c: CHANGED');
      }
      assert.match(last.stdout, /all hunks committed/);
      assert.equal(git(repo, 'rev-parse', 'HEAD^{tree}'), plannedTree);
    });
  }

  test('the last commit fails loudly when a planned file is not what was planned, another file does not matter', () => {
    const repo = makeMixedStagedRepo();
    split(repo, 'plan');
    assert.equal(split(repo, 'commit', '--ids', '1-2', '--message', 'one').status, 0);
    write(repo, 'other.txt', 'unrelated\n');
    git(repo, 'add', 'other.txt');
    git(repo, 'commit', '-q', '-m', 'unrelated');
    writePreCommitHook(repo, 'echo extra >> app.txt', 'git add app.txt');
    const last = split(repo, 'commit', '--ids', '3-4', '--message', 'two');
    assert.equal(last.status, 1, last.stdout);
    assert.match(last.stdout, /all hunks committed/);
    assert.match(last.stderr, /not as planned: app\.txt \(compare: git diff [0-9a-f]{40} HEAD\)/);
  });

  function writePreCommitHook(repo, ...lines) {
    const hook = path.join(repo, '.git', 'hooks', 'pre-commit');
    fs.writeFileSync(hook, ['#!/bin/sh', ...lines, ''].join('\n'), { mode: 0o755 });
    return hook;
  }

  test('a commit a hook refuses puts the staging back, prints the hook\'s output, and the same call works afterwards', () => {
    const repo = makeMixedStagedRepo();
    // staged text the work tree no longer has: only the index holds it
    write(repo, NON_ASCII_NAME, 'one\nother text\n');
    const stagedBefore = git(repo, 'diff', '--cached', '--binary');
    split(repo, 'plan');
    const hook = writePreCommitHook(repo, 'echo first hook line', 'echo naïve second line >&2', 'exit 1');
    const firstCall = ['commit', '--ids', '1,3', '--message', 'one'];
    const refused = split(repo, ...firstCall);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /first hook line/);
    assert.match(refused.stderr, /naïve second line/);
    assert.match(refused.stderr, /staging is back as it was/);
    assert.equal(git(repo, 'diff', '--cached', '--binary'), stagedBefore);
    fs.rmSync(hook);
    const repeated = split(repo, ...firstCall);
    assert.equal(repeated.status, 0, repeated.stderr);

    // the same between two groups: nothing is staged there, and nothing stays staged
    writePreCommitHook(repo, 'exit 1');
    assert.equal(split(repo, 'commit', '--ids', '2,4', '--message', 'two').status, 1);
    assert.equal(git(repo, 'diff', '--cached', '--name-only'), '');
    fs.rmSync(hook);
    const last = split(repo, 'commit', '--ids', '2,4', '--message', 'two');
    assert.equal(last.status, 0, last.stderr);
    assert.equal(git(repo, 'show', `HEAD:${NON_ASCII_NAME}`), 'one\ntwo');
  });

  test('a new plan keeps the saved diff of an unfinished split and drops it when the split is done or the same', () => {
    const repo = makeMixedStagedRepo();
    const savedPlans = () => fs.readdirSync(path.join(repo, '.git')).filter(name => name.startsWith('git-history-ops'));
    split(repo, 'plan');
    const savedDiff = fs.readFileSync(path.join(repo, '.git', 'git-history-ops', 'all.patch'));
    split(repo, 'plan');
    assert.deepEqual(savedPlans(), ['git-history-ops'], 'the same staged change: nothing to keep');

    write(repo, 'app.txt', 'something else\n');
    git(repo, 'add', 'app.txt');
    const replanned = split(repo, 'plan');
    assert.match(replanned.stdout, /unfinished split .*git-history-ops-2/);
    assert.deepEqual(fs.readFileSync(path.join(repo, '.git', 'git-history-ops-2', 'all.patch')), savedDiff);

    const count = replanned.stdout.split('\n').filter(line => /^\d+\t/.test(line)).length;
    assert.equal(split(repo, 'commit', '--ids', `1-${count}`, '--message', 'all').status, 0);
    write(repo, 'app.txt', 'third text\n');
    git(repo, 'add', 'app.txt');
    assert.equal(split(repo, 'plan').status, 0);
    assert.deepEqual(savedPlans(), ['git-history-ops', 'git-history-ops-2'], 'a finished split is not kept');
  });

  test('refuses outside a repo, with nothing staged, on a changed index and on a repeated hunk', () => {
    const outside = path.join(testDir, 'not-a-repo');
    fs.mkdirSync(outside, { recursive: true });
    const noRepo = split(outside, 'plan');
    assert.equal(noRepo.status, 1);
    assert.match(noRepo.stderr, /not inside a git work tree/);

    const repo = makeRepo('refuse');
    write(repo, 'a.txt', 'a\n');
    commitAll(repo, 'start');
    assert.match(split(repo, 'plan').stderr, /nothing is staged/);

    write(repo, 'a.txt', 'a\nb\n');
    git(repo, 'add', 'a.txt');
    assert.equal(split(repo, 'plan').status, 0);
    write(repo, 'a.txt', 'a\nb\nc\n');
    git(repo, 'add', 'a.txt');
    const changed = split(repo, 'commit', '--ids', '1', '--message', 'x').stderr;
    assert.match(changed, /differ from the plan/);
    // the printed way out of a run that was cut off brings the planned staging back
    git(repo, ...changed.match(/git (read-tree [0-9a-f]{40})/)[1].split(' '));
    assert.equal(git(repo, 'show', ':a.txt'), 'a\nb');
  });

  test('refuses a repeated hunk and a hunk number that does not exist', () => {
    const repo = makeMixedStagedRepo();
    split(repo, 'plan');
    assert.equal(split(repo, 'commit', '--ids', '1', '--message', 'one').status, 0);
    assert.match(split(repo, 'commit', '--ids', '1', '--message', 'again').stderr, /already committed/);
    assert.match(split(repo, 'commit', '--ids', '99', '--message', 'x').stderr, /no hunk 99/);
  });

  // read-tree stops only on a path both sides have, so SKILL.md has the folder checked before it
  test('a repo merged under a folder that exists is mixed into it, and the documented check names the folder', () => {
    const repo = makeRepo('occupied');
    write(repo, 'docs/mine.txt', 'mine\n');
    commitAll(repo, 'start');
    const other = makeRepo('incoming');
    write(other, 'one.txt', 'one\n');
    commitAll(other, 'other start');
    git(repo, 'fetch', '-q', '--no-tags', other, 'main');
    assert.match(git(repo, 'ls-tree', '-d', 'HEAD', 'docs'), /docs$/);
    assert.equal(git(repo, 'ls-tree', '-d', 'HEAD', 'elsewhere'), '');
    git(repo, 'read-tree', '--prefix=docs/', '-u', 'FETCH_HEAD');
    assert.deepEqual(fs.readdirSync(path.join(repo, 'docs')).sort(), ['mine.txt', 'one.txt']);
    assert.match(SKILL_TEXT, /`<folder>` must be new: `git ls-tree -d HEAD <folder>` prints nothing/);
  });

  test('a trial merge lists the conflicting file and leaves the work tree and index alone; a repo merges under a subfolder', () => {
    const repo = makeRepo('merge');
    write(repo, 'shared.txt', 'base\n');
    commitAll(repo, 'start');
    git(repo, 'switch', '-q', '-c', 'feature');
    write(repo, 'shared.txt', 'feature side\n');
    commitAll(repo, 'feature change');
    git(repo, 'switch', '-q', 'main');
    write(repo, 'shared.txt', 'main side\n');
    commitAll(repo, 'main change');

    const trial = run('git', ['merge-tree', '--write-tree', '--name-only', 'main', 'feature'], repo);
    assert.equal(trial.status, 1, 'exit 1 means conflicts');
    assert.ok(trial.stdout.split('\n').includes('shared.txt'));
    assert.equal(git(repo, 'status', '--porcelain'), '');

    const other = makeRepo('other');
    write(other, 'readme.txt', 'other repo\n');
    commitAll(other, 'other start');
    git(repo, 'branch', 'backup/2026-01-01-merge', 'HEAD');
    git(repo, 'remote', 'add', 'other', other);
    git(repo, 'fetch', '-q', '--no-tags', 'other');
    const unrelatedTrial = run('git', ['merge-tree', '--write-tree', '--name-only', '--allow-unrelated-histories', 'HEAD', 'other/main'], repo);
    assert.equal(unrelatedTrial.status, 0, unrelatedTrial.stderr);

    git(repo, 'merge', '-q', '-s', 'ours', '--no-commit', '--allow-unrelated-histories', 'other/main');
    git(repo, 'read-tree', '--prefix=other-repo/', '-u', 'other/main');
    git(repo, 'commit', '-q', '-m', 'merge the other repo under other-repo');
    assert.equal(fs.readFileSync(path.join(repo, 'other-repo', 'readme.txt'), 'utf8'), 'other repo\n');
    assert.ok(git(repo, 'rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length === 3, 'a merge commit with two parents');
    assert.match(git(repo, 'branch', '--list', 'backup/*'), /backup\/2026-01-01-merge/);
    git(repo, 'remote', 'remove', 'other');
  });
});
