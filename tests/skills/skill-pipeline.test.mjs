// Checks skills/parallel-helpers/scripts/worktree.mjs (add, list, remove and its refusals) and the exit codes
// of skills/worktree-item-pipeline/scripts/merge_item.sh. Every repo, worktree and lock lives in a scratch folder;
// git reads an empty global config there, so the user's git config and repos play no part.
// Static checks keep the pipeline and helper templates free of AI-attribution trailers and recursive grep.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs). The client-only agent-call checks: tests/claude/config.test.mjs, tests/opencode/config.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, hookEnvironment } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SKILLS_DIR = path.join(target.treeDir, 'skills');
  const WORKTREE = path.join(SKILLS_DIR, 'parallel-helpers', 'scripts', 'worktree.mjs');
  const PIPELINE_DIR = path.join(SKILLS_DIR, 'worktree-item-pipeline');
  const MERGE_ITEM = path.join(PIPELINE_DIR, 'scripts', 'merge_item.sh');
  const PAR_RUN = path.join(PIPELINE_DIR, 'scripts', 'par_run.sh');
  const RUN_TIMEOUT_MS = 60000;
  const REFUSED_EXIT_CODE = 1;
  const MERGE_FAILED_EXIT_CODE = 10;
  const MISSING_REF_EXIT_CODE = 11;
  const MAIN_MOVED_EXIT_CODE = 12;

  let testDir;
  let gitEnvironment;
  let bash;

  // Git Bash, never the WSL bash.exe that PATH may find first on Windows.
  function findBash() {
    if (process.platform !== 'win32') return 'bash';
    const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
    if (!execPath) return null;
    const candidate = path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe');
    return fs.existsSync(candidate) ? candidate : null;
  }

  // Found while the tests are defined, not in before(): each test's skip option reads it then.
  bash = findBash();

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
    const globalConfig = path.join(testDir, 'gitconfig');
    fs.writeFileSync(globalConfig, '');
    gitEnvironment = {
      ...process.env,
      GIT_CONFIG_GLOBAL: globalConfig,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com',
    };
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function git(directory, ...args) {
    const result = spawnSync('git', ['-C', directory, ...args], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
    return result.stdout.trim();
  }

  function commitFile(repo, file, text) {
    fs.writeFileSync(path.join(repo, file), text);
    git(repo, 'add', file);
    git(repo, 'commit', '-q', '-m', `add ${file}`);
  }

  // A fresh repo on main with one commit; node_modules is ignored as in a real project.
  function makeRepo(name) {
    const repo = path.join(testDir, name);
    fs.mkdirSync(repo, { recursive: true });
    git(repo, 'init', '-q', '-b', 'main');
    commitFile(repo, '.gitignore', 'node_modules/\n');
    return repo;
  }

  const runWorktree = (...args) => runWorktreeFrom(testDir, ...args);

  function runWorktreeFrom(cwd, ...args) {
    const result = spawnSync(process.execPath, [WORKTREE, ...args], { encoding: 'utf8', env: gitEnvironment, cwd, timeout: RUN_TIMEOUT_MS });
    const lines = result.stdout.trim().split('\n');
    let json = null;
    try { json = JSON.parse(lines[lines.length - 1]); } catch { /* list prints tab-separated lines */ }
    return { code: result.status, stdout: result.stdout, json };
  }

  function addWorktree(repo, name, branch) {
    const added = runWorktree('add', '--repo', repo, '--name', name, '--branch', branch);
    assert.equal(added.code, 0, added.stdout);
    return added.json.added;
  }

  function assertRefused(result, folder, reasonPattern) {
    assert.equal(result.code, REFUSED_EXIT_CODE, result.stdout);
    assert.equal(result.json.removed, false, result.stdout);
    assert.match(result.json.reason, reasonPattern);
    assert.ok(fs.existsSync(folder), `${folder} was deleted`);
  }

  test('worktree add creates a linked worktree and list shows its branch and lock state', () => {
    const repo = makeRepo('list-repo');
    const worktree = addWorktree(repo, 'list-wt', 'feat/list');
    assert.ok(fs.existsSync(path.join(worktree, '.gitignore')));
    git(repo, 'worktree', 'lock', worktree);
    const listed = runWorktree('list', '--repo', repo);
    assert.equal(listed.code, 0, listed.stdout);
    assert.match(listed.stdout, /\tfeat\/list\tahead=0\tmerged=true\tchanged-files=0\tnode_modules=none\tlocked=true/);
    assert.match(listed.stdout, /\tmain\t.*\tlocked=false/);
  });

  test('worktree remove deletes a clean listed worktree and its merged branch', () => {
    const repo = makeRepo('clean-repo');
    const worktree = addWorktree(repo, 'clean-wt', 'feat/clean');
    const removed = runWorktree('remove', '--repo', repo, '--name', 'clean-wt', '--branch', 'feat/clean');
    assert.equal(removed.code, 0, removed.stdout);
    assert.equal(removed.json.stillThere, false);
    assert.equal(removed.json.branchDeleted, true);
    assert.ok(!fs.existsSync(worktree));
    assert.doesNotMatch(git(repo, 'worktree', 'list'), /clean-wt/);
  });

  test('worktree remove refuses a sibling repo that is not a worktree of --repo', () => {
    const repo = makeRepo('owner-repo');
    const sibling = makeRepo('sibling-repo');
    const result = runWorktree('remove', '--repo', repo, '--name', 'sibling-repo');
    assertRefused(result, sibling, /not a linked worktree/);
    assert.ok(fs.existsSync(path.join(sibling, '.git')));
  });

  test('worktree remove refuses the main working tree', () => {
    const repo = makeRepo('main-tree-repo');
    addWorktree(repo, 'main-tree-wt', 'feat/main-tree');
    assertRefused(runWorktree('remove', '--repo', repo, '--name', repo), repo, /main working tree/);
    assertRefused(runWorktree('remove', '--repo', path.join(testDir, 'main-tree-wt'), '--name', repo), repo, /main working tree/);
    assert.ok(fs.existsSync(path.join(repo, '.git')));
  });

  test('worktree remove refuses a folder that is not in git at all', () => {
    const repo = makeRepo('plain-owner');
    const plain = path.join(testDir, 'plain-folder');
    fs.mkdirSync(plain);
    fs.writeFileSync(path.join(plain, 'notes.txt'), 'keep me\n');
    assertRefused(runWorktree('remove', '--repo', repo, '--name', 'plain-folder'), plain, /not a linked worktree/);
    assertRefused(runWorktree('remove', '--repo', plain, '--name', 'plain-folder'), plain, /cannot list the worktrees/);
  });

  test('worktree remove refuses a locked worktree, also with --force', () => {
    const repo = makeRepo('locked-repo');
    const worktree = addWorktree(repo, 'locked-wt', 'feat/locked');
    git(repo, 'worktree', 'lock', worktree);
    assertRefused(runWorktree('remove', '--repo', repo, '--name', 'locked-wt'), worktree, /locked/);
    assertRefused(runWorktree('remove', '--repo', repo, '--name', 'locked-wt', '--force'), worktree, /locked/);
  });

  test('worktree remove refuses a dirty worktree without --force and removes it with --force', () => {
    const repo = makeRepo('dirty-repo');
    const worktree = addWorktree(repo, 'dirty-wt', 'feat/dirty');
    fs.writeFileSync(path.join(worktree, 'draft.txt'), 'unsaved work\n');
    const refused = runWorktree('remove', '--repo', repo, '--name', 'dirty-wt');
    assertRefused(refused, worktree, /uncommitted or untracked/);
    assert.deepEqual(refused.json.dirty, ['?? draft.txt']);
    const forced = runWorktree('remove', '--repo', repo, '--name', 'dirty-wt', '--force');
    assert.equal(forced.code, 0, forced.stdout);
    assert.ok(!fs.existsSync(worktree));
  });

  // Ignored files never show in a plain git status, so they went with the folder without a word.
  function makeIgnoringRepo(name) {
    const repo = makeRepo(name);
    commitFile(repo, '.gitignore', 'node_modules/\n.env.local\nplans/\ndist/\n.claude/\n');
    return repo;
  }

  function writeIn(folder, file, text) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }

  test('worktree remove refuses ignored files that exist nowhere else, names them, and removes them with --force', () => {
    const repo = makeIgnoringRepo('ignored-repo');
    const worktree = addWorktree(repo, 'ignored-wt', 'feat/ignored');
    writeIn(repo, '.env.local', 'KEY=main\n');
    writeIn(worktree, '.env.local', 'KEY=else\n');
    writeIn(worktree, 'plans/dist/notes.md', 'only copy\n');
    writeIn(worktree, 'node_modules/pkg/index.js', 'rebuildable\n');
    const refused = runWorktree('remove', '--repo', repo, '--name', 'ignored-wt');
    assertRefused(refused, worktree, /^git-ignored files/);
    assert.deepEqual(refused.json.ignored, ['.env.local', 'plans/dist/notes.md']);
    assert.equal(refused.json.dirty, undefined);
    writeIn(worktree, 'draft.txt', 'unsaved work\n');
    const both = runWorktree('remove', '--repo', repo, '--name', 'ignored-wt');
    assertRefused(both, worktree, /uncommitted or untracked files, and git-ignored files/);
    assert.deepEqual([both.json.dirty, both.json.ignored], [['?? draft.txt'], refused.json.ignored]);
    const forced = runWorktree('remove', '--repo', repo, '--name', 'ignored-wt', '--force');
    assert.equal(forced.code, 0, forced.stdout);
    assert.ok(!fs.existsSync(worktree));
  });

  test('worktree remove takes a worktree whose ignored files can be rebuilt or are the same in the main checkout', () => {
    const repo = makeIgnoringRepo('rebuildable-repo');
    const worktree = addWorktree(repo, 'rebuildable-wt', 'feat/rebuildable');
    for (const folder of [repo, worktree]) writeIn(folder, '.env.local', 'KEY=same\n');
    writeIn(worktree, 'node_modules/pkg/index.js', 'x\n');
    writeIn(worktree, 'packages/app/dist/app.js', 'x\n');
    writeIn(worktree, '.claude/tool/node_modules/pkg/index.js', 'x\n');
    // Tool folders that ignore themselves: git status then names what is in them, not the folder.
    for (const [folder, file] of [['.pytest_cache', 'v/cache/lastfailed'], ['api/.venv', 'lib/site.py']]) {
      writeIn(worktree, `${folder}/.gitignore`, '*\n');
      writeIn(worktree, `${folder}/${file}`, 'x\n');
    }
    fs.mkdirSync(path.join(worktree, 'plans'));
    const removed = runWorktree('remove', '--repo', repo, '--name', 'rebuildable-wt');
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(!fs.existsSync(worktree));
  });

  test('worktree remove counts untracked files also where status.showUntrackedFiles=no hides them', () => {
    const repo = makeRepo('hidden-untracked-repo');
    const worktree = addWorktree(repo, 'hidden-untracked-wt', 'feat/hidden-untracked');
    git(repo, 'config', 'status.showUntrackedFiles', 'no');
    fs.writeFileSync(path.join(worktree, 'draft.txt'), 'unsaved work\n');
    const refused = runWorktree('remove', '--repo', repo, '--name', 'hidden-untracked-wt');
    assertRefused(refused, worktree, /uncommitted or untracked/);
    assert.deepEqual(refused.json.dirty, ['?? draft.txt']);
  });

  test('worktree remove refuses, also with --force, while another worktree of the repo lies inside the folder', () => {
    const repo = makeIgnoringRepo('nested-repo');
    const outer = addWorktree(repo, 'nested-outer', 'feat/outer');
    const inner = addWorktree(repo, path.join(outer, '.claude', 'worktrees', 'inner'), 'feat/inner');
    fs.writeFileSync(path.join(inner, 'draft.txt'), 'unsaved work\n');
    const stale = addWorktree(repo, path.join(outer, '.claude', 'worktrees', 'stale'), 'feat/stale');
    fs.rmSync(stale, { recursive: true, force: true });
    git(repo, 'worktree', 'lock', inner);
    for (const extra of [[], ['--force']]) {
      const refused = runWorktree('remove', '--repo', repo, '--name', 'nested-outer', ...extra);
      assertRefused(refused, inner, /other worktrees of the repo lie inside/);
      assert.equal(refused.json.worktreesInside.length, 1, refused.stdout);
      assert.match(refused.json.worktreesInside[0], /inner \(locked\)$/);
    }
    git(repo, 'worktree', 'unlock', inner);
    fs.rmSync(path.join(inner, 'draft.txt'));
    assert.equal(runWorktree('remove', '--repo', repo, '--name', inner).code, 0);
    const removed = runWorktree('remove', '--repo', repo, '--name', 'nested-outer');
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(!fs.existsSync(outer));
  });

  // A status git cannot produce (the .git link is gone) must never count as clean.
  test('worktree remove refuses a listed worktree whose .git link is missing', () => {
    const repo = makeRepo('broken-repo');
    const worktree = addWorktree(repo, 'broken-wt', 'feat/broken');
    fs.rmSync(path.join(worktree, '.git'));
    fs.writeFileSync(path.join(worktree, 'only-copy.txt'), 'exists nowhere else\n');
    assertRefused(runWorktree('remove', '--repo', repo, '--name', 'broken-wt'), worktree, /no worktree at this folder/);
    assert.ok(fs.existsSync(path.join(worktree, 'only-copy.txt')));
  });

  test('worktree remove refuses the worktree that --repo itself names', () => {
    const repo = makeRepo('self-repo');
    const worktree = addWorktree(repo, 'self-wt', 'feat/self');
    assertRefused(runWorktree('remove', '--repo', worktree, '--name', worktree), worktree, /the --repo checkout itself/);
  });

  test('worktree remove refuses a worktree whose git status fails, also with --force', () => {
    const repo = makeRepo('unreadable-repo');
    const worktree = addWorktree(repo, 'unreadable-wt', 'feat/unreadable');
    fs.writeFileSync(path.join(worktree, 'only-copy.txt'), 'exists nowhere else\n');
    fs.writeFileSync(path.resolve(worktree, git(worktree, 'rev-parse', '--git-path', 'index')), 'not an index');
    for (const force of [[], ['--force']]) {
      const refused = runWorktree('remove', '--repo', repo, '--name', 'unreadable-wt', ...force);
      assertRefused(refused, worktree, /git status failed/);
      assert.match(refused.json.gitSaid, /index/);
    }
    assert.ok(fs.existsSync(path.join(worktree, 'only-copy.txt')));
  });

  test('worktree remove refuses while the current folder is the worktree or a folder in it, also with --force', () => {
    const repo = makeRepo('inside-repo');
    const worktree = addWorktree(repo, 'inside-wt', 'feat/inside');
    const nested = path.join(worktree, 'node_modules', 'pkg'); // ignored, so the worktree stays clean
    fs.mkdirSync(nested, { recursive: true });
    for (const cwd of [worktree, nested]) {
      for (const force of [[], ['--force']]) {
        const refused = runWorktreeFrom(cwd, 'remove', '--repo', repo, '--name', worktree, ...force);
        assert.equal(refused.code, REFUSED_EXIT_CODE, refused.stdout);
        assert.match(refused.json.error, /cwd is inside the worktree/);
        assert.ok(fs.existsSync(nested), 'the worktree lost its files');
      }
    }
  });

  // The main checkout stands on a branch that holds the commits, so git branch -d alone would let the branch go.
  test('worktree remove keeps a branch that is not merged into the base', () => {
    const repo = makeRepo('unmerged-repo');
    const worktree = addWorktree(repo, 'unmerged-wt', 'feat/unmerged');
    commitFile(worktree, 'feature.txt', 'feature\n');
    git(repo, 'switch', '-q', '-c', 'integration', 'feat/unmerged');
    const removed = runWorktree('remove', '--repo', repo, '--name', 'unmerged-wt', '--branch', 'feat/unmerged');
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(!fs.existsSync(worktree));
    assert.equal(removed.json.branchDeleted, false, removed.stdout);
    assert.equal(removed.json.branchKept, 'not merged into main');
    git(repo, 'rev-parse', '--verify', 'refs/heads/feat/unmerged');
  });

  test('worktree remove unlinks node_modules junctions at any depth before deleting', t => {
    const repo = makeRepo('junction-repo');
    // no slash: off Windows the junction is a symbolic link, which `node_modules/` (folders only) does not ignore
    commitFile(repo, '.gitignore', 'node_modules\n');
    const worktree = addWorktree(repo, 'junction-wt', 'feat/junction');
    const shared = path.join(testDir, 'shared-modules');
    fs.mkdirSync(shared);
    fs.writeFileSync(path.join(shared, 'keep.txt'), 'real package\n');
    const nested = path.join(worktree, 'packages', 'app');
    fs.mkdirSync(nested, { recursive: true });
    try {
      fs.symlinkSync(shared, path.join(worktree, 'node_modules'), 'junction');
      fs.symlinkSync(shared, path.join(nested, 'node_modules'), 'junction');
    } catch (error) {
      t.skip(`no junctions or links here (${error.code})`);
      return;
    }
    const removed = runWorktree('remove', '--repo', repo, '--name', 'junction-wt');
    assert.equal(removed.code, 0, removed.stdout);
    assert.equal(removed.json.linksUnlinked, 2);
    assert.ok(!fs.existsSync(worktree));
    assert.ok(fs.existsSync(path.join(shared, 'keep.txt')), 'the junction target was emptied');
  });

  // A repo with npm workspaces: node_modules/@x/shared links to packages/shared (an absolute junction on Windows), and the
  // branch changed packages/shared. Returns null where links cannot be made.
  function makeWorkspaceRepo(name) {
    const repo = makeRepo(name);
    writeIn(repo, 'packages/shared/index.js', "module.exports = 'main version';\n");
    writeIn(repo, 'packages/extra/index.js', "module.exports = 'extra';\n");
    git(repo, 'add', 'packages');
    git(repo, 'commit', '-q', '-m', 'add packages');
    writeIn(repo, 'node_modules/plain/index.js', "module.exports = 'plain';\n");
    writeIn(repo, 'node_modules/.pnpm/plain@1/node_modules/plain/index.js', "module.exports = 'plain';\n");
    fs.mkdirSync(path.join(repo, 'node_modules', '@x'));
    const link = (target, ...place) => fs.symlinkSync(path.join(repo, target), path.join(repo, 'node_modules', ...place), 'junction');
    try {
      link('packages/shared', '@x', 'shared');
      link('packages/shared', '.pnpm', 'plain@1', 'node_modules', 'shared');
      link('packages/extra', 'extra');
      link('node_modules/plain', 'alias');
    } catch (error) {
      return { skipReason: `no junctions or links here (${error.code})` };
    }
    git(repo, 'checkout', '-q', '-b', 'feat/shared');
    writeIn(repo, 'packages/shared/index.js', "module.exports = 'branch version';\n");
    git(repo, 'rm', '-q', '-r', '--cached', 'packages/extra');
    git(repo, 'commit', '-q', '-am', 'change shared, drop extra');
    git(repo, 'checkout', '-q', '-f', 'main');
    return { repo };
  }

  const loadedFrom = (folder, name) => spawnSync(process.execPath, ['-p', `require(${JSON.stringify(name)})`], { encoding: 'utf8', cwd: folder }).stdout.trim();

  test('worktree add --node-modules copy points workspace packages at the worktree, and names one that the branch does not have', t => {
    const { repo, skipReason } = makeWorkspaceRepo('workspace-copy-repo');
    if (skipReason) { t.skip(skipReason); return; }
    const added = runWorktree('add', '--repo', repo, '--name', 'workspace-copy-wt', '--branch', 'feat/shared', '--node-modules', 'copy');
    assert.equal(added.code, 0, added.stdout);
    const worktree = added.json.added;
    assert.equal(loadedFrom(worktree, '@x/shared'), 'branch version');
    assert.equal(loadedFrom(path.join(worktree, 'node_modules', '.pnpm', 'plain@1', 'node_modules', 'plain'), 'shared'), 'branch version');
    assert.equal(loadedFrom(worktree, 'plain'), 'plain');
    assert.equal(loadedFrom(worktree, 'alias'), 'plain');
    assert.deepEqual(added.json.notThisWorktree, ['extra']);
    assert.match(added.json.warning, /do not load this worktree's code/);
    assert.equal(loadedFrom(repo, '@x/shared'), 'main version', 'the node_modules of the main checkout changed');
    const removed = runWorktree('remove', '--repo', repo, '--name', 'workspace-copy-wt');
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(fs.existsSync(path.join(repo, 'packages', 'shared', 'index.js')));
  });

  // robocopy follows junctions, so on Windows the copy holds real folders in their place; cp -rL does the same here.
  test('worktree add --node-modules copy replaces a workspace package that was copied as a real folder', t => {
    const { repo, skipReason } = makeWorkspaceRepo('workspace-frozen-repo');
    if (skipReason) { t.skip(skipReason); return; }
    const preload = path.join(testDir, 'frozen-preload.mjs');
    fs.writeFileSync(preload, `import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const { execFileSync } = childProcess;
childProcess.execFileSync = (command, args, options) => execFileSync(command, command === 'cp' ? ['-rL', ...args.slice(1)] : args, options);
syncBuiltinESMExports();
`);
    const added = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, WORKTREE, 'add', '--repo', repo, '--name', 'workspace-frozen-wt',
      '--branch', 'feat/shared', '--node-modules', 'copy'], { encoding: 'utf8', env: gitEnvironment, cwd: testDir, timeout: RUN_TIMEOUT_MS });
    assert.equal(added.status, 0, added.stdout + added.stderr);
    const nodeModules = path.join(testDir, 'workspace-frozen-wt', 'node_modules');
    assert.ok(!fs.lstatSync(path.join(nodeModules, 'extra')).isSymbolicLink(), 'sanity: the copy follows links');
    assert.ok(fs.lstatSync(path.join(nodeModules, '@x', 'shared')).isSymbolicLink());
    assert.equal(loadedFrom(path.dirname(nodeModules), '@x/shared'), 'branch version');
    assert.equal(loadedFrom(repo, '@x/shared'), 'main version', 'the node_modules of the main checkout changed');
  });

  test('worktree add --node-modules junction warns and names the workspace packages that load the main checkout', t => {
    const { repo, skipReason } = makeWorkspaceRepo('workspace-junction-repo');
    if (skipReason) { t.skip(skipReason); return; }
    const added = runWorktree('add', '--repo', repo, '--name', 'workspace-junction-wt', '--branch', 'feat/shared', '--node-modules', 'junction');
    assert.equal(added.code, 0, added.stdout);
    assert.deepEqual(added.json.notThisWorktree, ['.pnpm/plain@1/node_modules/shared', '@x/shared', 'extra']);
    assert.match(added.json.warning, /do not load this worktree's code.*--node-modules copy/);
  });

  test('worktree add --node-modules copy from a checkout whose node_modules is a junction makes a real copy and leaves the source alone', t => {
    const { repo, skipReason } = makeWorkspaceRepo('workspace-chain-repo');
    if (skipReason) { t.skip(skipReason); return; }
    const first = runWorktree('add', '--repo', repo, '--name', 'workspace-chain-1', '--branch', 'feat/one', '--node-modules', 'junction');
    assert.equal(first.code, 0, first.stdout);
    const second = runWorktree('add', '--repo', first.json.added, '--name', 'workspace-chain-2', '--branch', 'feat/shared', '--node-modules', 'copy');
    assert.equal(second.code, 0, second.stdout);
    assert.ok(!fs.lstatSync(path.join(second.json.added, 'node_modules')).isSymbolicLink());
    assert.equal(loadedFrom(second.json.added, '@x/shared'), 'branch version');
    assert.equal(loadedFrom(repo, '@x/shared'), 'main version', 'the node_modules of the main checkout changed');
  });

  test('worktree add without workspace packages prints no warning', () => {
    const repo = makeRepo('no-workspace-repo');
    writeIn(repo, 'node_modules/plain/index.js', "module.exports = 'plain';\n");
    const added = runWorktree('add', '--repo', repo, '--name', 'no-workspace-wt', '--branch', 'feat/none', '--node-modules', 'copy');
    assert.equal(added.code, 0, added.stdout);
    assert.deepEqual([added.json.warning, added.json.notThisWorktree], [undefined, undefined]);
    assert.equal(loadedFrom(added.json.added, 'plain'), 'plain');
  });

  // Runs remove with a preload that acts at the moment git gets "worktree remove", so the test decides what happens
  // between the script's own check and git's.
  function removeWithPreload(repo, name, action) {
    const preload = path.join(testDir, `${name}-preload.mjs`);
    fs.writeFileSync(preload, `import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const { spawnSync } = childProcess;
childProcess.spawnSync = (command, args, options) => {
  if (command === 'git' && args.includes('worktree') && args.includes('remove')) {
    const worktree = args.at(-1);
    ${action}
  }
  return spawnSync(command, args, options);
};
syncBuiltinESMExports();
`);
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, WORKTREE, 'remove', '--repo', repo, '--name', name],
      { encoding: 'utf8', env: gitEnvironment, cwd: testDir, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, stdout: result.stdout, json: JSON.parse(result.stdout.trim()) };
  }

  test('worktree remove keeps a file that was written after its check, and names it', () => {
    const repo = makeRepo('late-repo');
    const worktree = addWorktree(repo, 'late-wt', 'feat/late');
    const result = removeWithPreload(repo, 'late-wt', "fs.writeFileSync(worktree + '/late.txt', 'written by a helper');");
    assertRefused(result, worktree, /changed after the first check/);
    assert.deepEqual(result.json.dirty, ['?? late.txt']);
    assert.equal(fs.readFileSync(path.join(worktree, 'late.txt'), 'utf8'), 'written by a helper');
    assert.deepEqual([result.json.linksUnlinked, result.json.unlinked, result.json.restore], [0, undefined, undefined]);
  });

  // git unregisters the worktree once it has started to delete it; what it could not delete then has no status any more.
  test('worktree remove finishes what git began to delete and could not', () => {
    const repo = makeRepo('partial-repo');
    const worktree = addWorktree(repo, 'partial-wt', 'feat/partial');
    const removed = removeWithPreload(repo, 'partial-wt', `fs.rmSync(worktree + '/.git');
    spawnSync('git', ['-C', args[1], 'worktree', 'prune'], options);
    return { status: 1, stdout: '', stderr: 'failed to delete: Filename too long' };`);
    assert.equal(removed.code, 0, removed.stdout);
    assert.match(removed.json.gitSaid, /Filename too long/);
    assert.ok(!fs.existsSync(worktree));
  });

  test('worktree remove takes a clean worktree with a tracked symbolic link, and refuses one with a late file beside it', t => {
    const repo = makeRepo('tracked-link-repo');
    try {
      fs.symlinkSync('.gitignore', path.join(repo, 'a link'));
    } catch (error) {
      t.skip(`no symbolic links here (${error.code})`);
      return;
    }
    git(repo, '-c', 'core.symlinks=true', 'add', 'a link');
    git(repo, 'commit', '-q', '-m', 'add a link');
    const late = addWorktree(repo, 'late-link-wt', 'feat/late-link');
    const refused = removeWithPreload(repo, 'late-link-wt', "fs.writeFileSync(worktree + '/late.txt', 'written by a helper');");
    assertRefused(refused, late, /changed after the first check/);
    assert.deepEqual(refused.json.dirty, ['?? late.txt']);
    // The link is gone by then: without its name the next refusal ("D a link") looks like the helper's work.
    assert.deepEqual([refused.json.linksUnlinked, refused.json.unlinked], [1, ['a link']]);
    assert.match(refused.json.restore, /git restore/);
    const worktree = addWorktree(repo, 'tracked-link-wt', 'feat/tracked-link');
    const removed = runWorktree('remove', '--repo', repo, '--name', 'tracked-link-wt');
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(!fs.existsSync(worktree));
  });

  test('worktree list, add and remove find the base branch themselves in a repo on master', () => {
    const repo = makeRepo('master-repo');
    git(repo, 'branch', '-m', 'main', 'master');
    const added = runWorktree('add', '--repo', repo, '--name', 'master-wt', '--branch', 'feat/master');
    assert.equal(added.code, 0, added.stdout);
    const listed = runWorktree('list', '--repo', repo);
    assert.match(listed.stdout, /\tmaster\tahead=0\tmerged=true\t/);
    assert.match(listed.stdout, /\tfeat\/master\tahead=0\tmerged=true\t/);
    const removed = runWorktree('remove', '--repo', repo, '--name', 'master-wt', '--branch', 'feat/master');
    assert.equal(removed.json.branchDeleted, true, removed.stdout);
  });

  test('worktree list, add and remove exit 1 for a base that does not exist, before anything changes', () => {
    const repo = makeRepo('no-base-repo');
    const worktree = addWorktree(repo, 'no-base-wt', 'feat/no-base');
    const calls = [['list'], ['add', '--name', 'no-base-new', '--branch', 'feat/new'], ['remove', '--name', 'no-base-wt', '--branch', 'feat/no-base']];
    for (const [command, ...rest] of calls) {
      const result = runWorktree(command, '--repo', repo, '--base', 'nosuch', ...rest);
      assert.equal(result.code, 1, `${command}: ${result.stdout}`);
      assert.match(result.json.error, /base branch nosuch does not exist .*--base/, command);
    }
    assert.ok(fs.existsSync(worktree));
    assert.ok(!fs.existsSync(path.join(testDir, 'no-base-new')));
    // a --repo that git cannot read is no missing base branch
    const none = runWorktree('add', '--repo', path.join(testDir, 'no-such-repo'), '--name', 'no-repo-new', '--branch', 'feat/new');
    assert.equal(none.code, 1, none.stdout);
    assert.doesNotMatch(none.json.error, /base branch/);
    assert.match(none.json.error, /git .*failed: /);
  });

  // Runs worktree.mjs with a preload module: code that replaces what the script takes from Node.
  function runWithPreload(name, code, ...args) {
    const preload = path.join(testDir, `${name}-preload.mjs`);
    fs.writeFileSync(preload, `${code}\nsyncBuiltinESMExports();\n`);
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, WORKTREE, ...args], { encoding: 'utf8', env: gitEnvironment, cwd: testDir, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, stdout: result.stdout, json: JSON.parse(result.stdout.trim().split('\n').pop()) };
  }

  test('worktree add whose node_modules copy fails names the worktree it made, and the steps it gives make a second try work', () => {
    const repo = makeRepo('copy-fails-repo');
    git(repo, 'branch', '-m', 'main', 'trunk'); // a base that the script cannot find itself
    writeIn(repo, 'node_modules/plain/index.js', "module.exports = 'plain';\n");
    const add = ['add', '--repo', repo, '--name', 'copy-fails-wt', '--branch', 'feat/copy-fails', '--base', 'trunk', '--node-modules', 'copy'];
    const failed = runWithPreload('copy-fails', `import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const { spawnSync } = childProcess;
childProcess.execFileSync = () => { throw new Error('cp failed'); };
childProcess.spawnSync = (command, ...rest) => (command === 'robocopy' ? { status: 8 } : spawnSync(command, ...rest));`, ...add);
    assert.equal(failed.code, 1, failed.stdout);
    assert.match(failed.json.error, /(cp|robocopy) failed/);
    assert.ok(fs.existsSync(failed.json.added), failed.stdout);
    assert.deepEqual([failed.json.branch, failed.json.reusedBranch], ['feat/copy-fails', false]);
    const printed = /worktree was created.*; run (remove .*), then add again$/.exec(failed.json.next);
    assert.ok(printed, failed.stdout);
    const removed = runWorktree(...[...printed[1].matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, plain]) => quoted ?? plain));
    assert.equal(removed.json.branchDeleted, true, removed.stdout);
    const again = runWorktree(...add);
    assert.equal(again.code, 0, again.stdout);
  });

  // Node lists a cloud placeholder folder as a link on Windows; lstat knows better. The preload lists a real folder that way.
  const LISTED_AS_LINK = `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const { readdirSync, lstatSync } = fs;
fs.readdirSync = (folder, options) => readdirSync(folder, options).map(entry => (entry.name === 'placeholder'
  ? { name: entry.name, isSymbolicLink: () => true, isDirectory: () => false } : entry));`;

  test('worktree remove takes a folder that the listing calls a link, but lstat does not, as a folder', () => {
    const repo = makeRepo('placeholder-repo');
    fs.mkdirSync(path.join(repo, 'placeholder'));
    commitFile(repo, 'placeholder/doc.txt', 'committed\n');
    const worktree = addWorktree(repo, 'placeholder-wt', 'feat/placeholder');
    const args = ['remove', '--repo', repo, '--name', 'placeholder-wt'];
    const unreadable = runWithPreload('unreadable', `${LISTED_AS_LINK}
fs.lstatSync = (file, ...rest) => { if (String(file).endsWith('placeholder')) throw Object.assign(new Error('EACCES: placeholder'), { code: 'EACCES' }); return lstatSync(file, ...rest); };`, ...args);
    assert.equal(unreadable.code, 1, unreadable.stdout);
    assert.match(unreadable.json.error, /EACCES/);
    assert.ok(fs.existsSync(path.join(worktree, 'placeholder', 'doc.txt')));
    const removed = runWithPreload('placeholder', LISTED_AS_LINK, ...args);
    assert.equal(removed.code, 0, removed.stdout);
    assert.equal(removed.json.linksUnlinked, 0);
    assert.ok(!fs.existsSync(worktree));
  });

  function filesUnder(directory) {
    const found = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) found.push(...filesUnder(fullPath));
      else if (entry.isFile()) found.push(fullPath);
    }
    return found;
  }

  // The CLAUDE.md Git rule forbids AI attribution; a template that asks for a trailer puts one on every agent commit.
  test('no skill tells agents to add a Co-Authored-By trailer', () => {
    for (const filePath of filesUnder(SKILLS_DIR)) {
      const text = fs.readFileSync(filePath, 'utf8');
      assert.doesNotMatch(text, /Co-Authored-By:/i, `${path.relative(target.treeDir, filePath)} asks for an attribution trailer`);
    }
  });

  // pre-bash blocks recursive grep; agents told to use it stall. rg -uu also searches gitignored folders.
  test('the pipeline and helper skills prescribe rg -uu, never recursive grep', () => {
    const ownedSkills = ['parallel-helpers', 'worktree-item-pipeline', 'session-closeout', 'windows-agent-traps'];
    for (const skill of ownedSkills) {
      for (const filePath of filesUnder(path.join(SKILLS_DIR, skill))) {
        const text = fs.readFileSync(filePath, 'utf8');
        assert.doesNotMatch(text, /\bgrep\s+-[a-zA-Z]*[rR]|Bash grep/, `${path.relative(target.treeDir, filePath)} tells agents to grep recursively`);
      }
    }
  });

  // A forced worktree removal, a folder delete or git branch -D loses agent work that exists nowhere else.
  test('every destructive recovery step asks the user first and checks for unmerged work', () => {
    const recovery = fs.readFileSync(path.join(PIPELINE_DIR, 'references', 'recovery.md'), 'utf8');
    const rows = recovery.split('\n').filter(line => line.startsWith('| ') && !/^\| (Symptom|---)/.test(line));
    assert.ok(rows.length > 0);
    for (const row of rows) {
      const cells = row.split(' | ');
      const steps = cells[cells.length - 1];
      if (!/--force|rm -rf|branch -D|remove/.test(steps)) continue;
      assert.match(steps, /ask the user/i, `recovery step removes without asking: ${steps.slice(0, 80)}`);
    }
    assert.match(recovery, /log --oneline main\.\.<br>/);
  });

  // After a merge in a detached worktree beside a busy main checkout, the local main lacks it until it is fast-forwarded.
  test('the clean-up of parallel-helpers after a merge in the temp worktree leaves neither that worktree nor the branch', () => {
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'SKILL.md'), 'utf8');
    const cleanUp = /^## 5\. Clean up\n[\s\S]*?(?=^## )/m.exec(skill)[0].replace(/\s+/g, ' ');
    assert.match(cleanUp, /Remove `<tmp>` first: the command below with `--name <tmp>` and no `--branch`/);
    assert.match(cleanUp, /`not merged into main`: fast-forward it first/);

    const repo = makeRepo('busy-repo');
    const origin = path.join(testDir, 'busy-origin.git');
    git(testDir, 'init', '-q', '--bare', origin);
    git(repo, 'remote', 'add', 'origin', origin);
    const helper = addWorktree(repo, 'busy-wt', 'feat/busy');
    commitFile(helper, 'feature.txt', 'feature\n');
    const temporary = path.join(testDir, 'busy-tmp');
    git(repo, 'worktree', 'add', '-q', '--detach', temporary, 'main');
    git(temporary, 'merge', '-q', '--no-ff', 'feat/busy');
    git(temporary, 'push', '-q', 'origin', 'HEAD:refs/heads/main');

    assert.equal(runWorktree('remove', '--repo', repo, '--name', temporary).code, 0);
    git(repo, 'fetch', '-q', 'origin');
    git(repo, 'merge', '-q', '--ff-only', 'origin/main');
    const removed = runWorktree('remove', '--repo', repo, '--name', helper, '--branch', 'feat/busy');
    assert.equal(removed.json.branchDeleted, true, removed.stdout);
    assert.equal(git(repo, 'worktree', 'list').split('\n').length, 1);
  });

  // The arguments of the first `worktree.mjs" add …` command of a text, its placeholders filled.
  function worktreeAddArguments(text, values) {
    const command = /\/parallel-helpers\/scripts\/worktree\.mjs" (add [^`]+)`/.exec(text)?.[1];
    assert.ok(command, `no worktree.mjs add command in: ${text}`);
    return command.split(' ').map(word => word.replace(/^"|"$/g, '')).map(word => values[word] ?? word);
  }

  // A repo whose gate needs a package from node_modules.
  function makeRepoWithPackage(name) {
    const repo = makeRepo(name);
    fs.mkdirSync(path.join(repo, 'node_modules', 'dep'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'node_modules', 'dep', 'index.js'), 'module.exports = 1;\n');
    return repo;
  }

  const loadsPackage = folder => spawnSync(process.execPath, ['-e', "require('dep')"], { cwd: folder, timeout: RUN_TIMEOUT_MS }).status === 0;

  // The gate runs in the temp worktree: without the repo's packages every check there fails on a good branch.
  test('the temp worktree command of parallel-helpers step 4.2 makes a detached worktree in which the gate runs', () => {
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'SKILL.md'), 'utf8');
    const merge = /^## 4\. Review and merge[\s\S]*?(?=^## )/m.exec(skill)[0].replace(/\s+/g, ' ');
    const busy = /- busy → .*?merge --ff-only origin\/main/.exec(merge)?.[0] ?? '';
    assert.match(busy, /`--node-modules copy` when `<repo>\/node_modules` exists/);
    assert.doesNotMatch(merge, /git -C <repo> worktree add/);

    const repo = makeRepoWithPackage('gate-repo');
    const temporary = path.join(testDir, 'gate-tmp');
    const added = runWorktree(...worktreeAddArguments(busy, { '<repo>': repo, '<tmp>': temporary }), '--node-modules', 'copy');
    assert.equal(added.code, 0, added.stdout);
    assert.ok(loadsPackage(temporary), 'the packages of the repo do not load in the temp worktree');
    assert.equal(git(temporary, 'rev-parse', '--abbrev-ref', 'HEAD'), 'HEAD', 'detached');
    assert.equal(git(temporary, 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'main'));
    assert.equal(git(repo, 'branch', '--list', '--format=%(refname:short)'), 'main', 'no branch is made');
    const removed = runWorktree('remove', '--repo', repo, '--name', temporary);
    assert.equal(removed.code, 0, removed.stdout);
    assert.ok(loadsPackage(repo), 'the packages of the repo are left');
  });

  test('worktree add --detach with a branch or a value exits 2 and makes nothing', () => {
    const repo = makeRepo('detach-repo');
    const folder = path.join(testDir, 'detach-wt');
    for (const extra of [['--detach', '--branch', 'feat/x'], ['--detach', 'main']]) {
      const result = runWorktree('add', '--repo', repo, '--name', folder, ...extra);
      assert.equal(result.code, 2, result.stdout);
      assert.ok(!fs.existsSync(folder), extra.join(' '));
    }
  });

  // A helper's worktree lies beside the project, where the file-type rules of the client may not load by themselves.
  test('the helper rules tell a helper to take the rules for tests and PowerShell before it edits such a file', () => {
    const reference = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'reference.md'), 'utf8');
    const rulesFile = /^## Rules file \(template\)\n[\s\S]*?(?=^## )/m.exec(reference)[0].replace(/\s+/g, ' ');
    const step = /- File-type rules, [^:]*: (.+?) - /.exec(rulesFile)?.[1] ?? '';
    const folder = { claude: '/rules/', copilot: '/instructions/' }[target.id];
    const names = folder ? ['tests', 'powershell', 'csharp', 'justfile'] : ['rules-tests', 'rules-powershell'];
    for (const name of names) {
      assert.ok(step.includes(name), `${name} is missing: ${step}`);
      const file = folder ? path.join(folder, `${name}${target.id === 'copilot' ? '.instructions' : ''}.md`) : path.join('skills', name, 'SKILL.md');
      assert.ok(fs.existsSync(path.join(target.treeDir, file)), `${file} is not installed`);
    }
    if (folder) assert.ok(step.includes(folder), step);
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'SKILL.md'), 'utf8');
    assert.match(skill, /- \[ \] the file-type rules line/);
  });

  // A helper reads only the rules file: what the lead checks it for has to stand there.
  test('the rules file template of parallel-helpers makes the worktree with worktree.mjs and asks for the evidence table', () => {
    const reference = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'reference.md'), 'utf8');
    const rulesFile = /^## Rules file \(template\)\n[\s\S]*?(?=^## )/m.exec(reference)[0].replace(/\s+/g, ' ');
    assert.match(rulesFile, /only when the lead has not made it/);
    assert.doesNotMatch(rulesFile, /worktree add "/);
    assert.match(rulesFile, /evidence table \(one row per requirement: claim \| evidence \| measured or predicted\)/);
    assert.match(rulesFile, /"Not verified" list/);

    const repo = makeRepoWithPackage('rules-repo');
    const added = runWorktree(...worktreeAddArguments(rulesFile, {
      '<repo>': repo, '<workspace>\\<Repo>-wt-p<n>-<id>': path.join(testDir, 'rules-wt'), '<branch>': 'feat/rules', '<copy|junction|none>': 'copy',
    }));
    assert.equal(added.code, 0, added.stdout);
    assert.ok(loadsPackage(added.json.added), 'the packages of the repo do not load in the worktree');
  });

  // An agent never sees the `workflow:` line, and takes a test key its brief does not name at its default.
  test('every brief of the parallel and pipeline skills passes on the test keys of the workflow line', () => {
    const keys = 'the `tests` and `test_*` keys of the `workflow:` line with their values';
    const section = (file, pattern) => pattern.exec(fs.readFileSync(path.join(SKILLS_DIR, ...file), 'utf8'))[0].replace(/\\`/g, '`').replace(/\s+/g, ' ');
    const briefs = {
      'parallel-helpers checklist': section(['parallel-helpers', 'SKILL.md'], /^## 2\. Write the rules file\n[\s\S]*?(?=^## )/m),
      'parallel-helpers rules file': section(['parallel-helpers', 'reference.md'], /^## Rules file \(template\)\n[\s\S]*?(?=^## )/m),
      'pipeline item brief': section(['worktree-item-pipeline', 'SKILL.md'], /^## Item brief[^\n]*\n[\s\S]*?(?=^## )/m),
    };
    if (target.id === 'claude') briefs['item-pipeline.js RULES'] = section(['worktree-item-pipeline', 'scripts', 'item-pipeline.js'], /^const RULES = [\s\S]*?\n\n/m);
    for (const [name, text] of Object.entries(briefs)) assert.ok(text.includes(keys), `${name}: ${text}`);
    const merge = section(['parallel-helpers', 'SKILL.md'], /^## 4\. Review and merge[\s\S]*?(?=^## )/m);
    // review-kind names the kind of a review, not its moment: flow=batch and review_at=end want one over all parts, review_at=push one before the push
    assert.match(merge, /Before the merge \(`review_at=end`, or `flow=batch` with `review_at` unset or `auto`: instead once over all parts,[^)]*after the last merge[^)]*; `review_at=push`: [^)]*gated-ship[^)]*\), give it the review the `workflow:` line asks for: `node "[^"]+\/workflow\.mjs" review-kind --base <base sha> /);
  });

  // Most subagent tools start in the coordinator's folder: without this step every implementer edits the main checkout.
  test('the Implement stage says how the item worktree is made where the subagent tool makes none', () => {
    const skill = fs.readFileSync(path.join(PIPELINE_DIR, 'SKILL.md'), 'utf8');
    const stage = skill.split('\n').find(line => line.startsWith('**Implement**'));
    assert.match(stage, /\/parallel-helpers\/scripts\/worktree\.mjs" add --repo <MAIN> --name <wt> --branch <br>/);
    assert.match(stage, /git rev-parse --git-dir/);
  });

  // What this client's shell guard answers to a command: '' = it runs without a question.
  function guardAnswer(command) {
    const adapterName = { copilot: 'copilot-adapter.mjs', codex: 'codex-adapter.mjs' }[target.id];
    const guard = adapterName ? [path.join('hooks', adapterName), 'pre-tool'] : [path.join('hooks', 'cc', 'pre-bash.js')];
    const input = {
      hook_event_name: 'PreToolUse', session_id: 'test', cwd: testDir, permission_mode: 'default',
      tool_name: target.id === 'copilot' ? 'powershell' : 'Bash', tool_input: { command },
    };
    const result = spawnSync(process.execPath, [path.join(target.treeDir, guard[0]), ...guard.slice(1)],
      { input: JSON.stringify(input), encoding: 'utf8', env: hookEnvironment(testDir), cwd: testDir, timeout: RUN_TIMEOUT_MS });
    return result.status === 0 ? result.stdout.trim() : `exit ${result.status}: ${result.stderr}`;
  }

  // It is not proven that plain git worktree remove leaves the target of a node_modules junction alone, and git branch -d
  // is a question, which a subagent cannot answer and Copilot and Codex refuse.
  test('the integrator cleans up with worktree.mjs remove, and no command of its steps is asked about or refused', () => {
    const texts = [['references', 'integrator-protocol.md'], ['SKILL.md']];
    if (target.id === 'claude') texts.push(['scripts', 'item-pipeline.js']);
    const commands = new Set();
    for (const file of texts) {
      const text = fs.readFileSync(path.join(PIPELINE_DIR, ...file), 'utf8');
      assert.match(text, /worktree\.mjs"? remove --repo /, file.join('/'));
      assert.doesNotMatch(text, /worktree remove (<wt>|\$\{wt\})|branch -d (<br>|\$\{br\})/, file.join('/'));
      for (const [, command] of text.matchAll(/[`']((?:cd|git|node) [^`'\n]+)[`']/g)) {
        if (command.includes('heavy.mjs')) continue; // its template holds a placeholder for a whole test command
        commands.add(command.replace(/<MAIN>|\$\{A\.MAIN\}/g, 'C:/x/repo').replace(/<wt>|\$\{wt\}/g, 'C:/x/repo-wt')
          .replace(/<br>|\$\{br\}/g, 'feat/a').replace(/<[^<>]+>|\$\{[^}]+\}/g, 'x'));
      }
    }
    assert.notEqual(guardAnswer('git -C C:/x/repo branch -d feat/a'), '', 'this check sees a question');
    const cleanUps = [...commands].filter(command => command.includes('worktree.mjs'));
    assert.ok(cleanUps.length > 0, [...commands].join('\n'));
    for (const command of commands) assert.equal(guardAnswer(command), '', command);
  });

  // merge_item.sh with MAIN at a scratch repo; its lock folder goes to TMPDIR in the scratch folder.
  function runMergeItem(repo, branch, extraEnvironment = {}) {
    const forwardSlashes = text => text.replace(/\\/g, '/');
    const environment = { ...gitEnvironment, MAIN: forwardSlashes(repo), TMPDIR: forwardSlashes(testDir), ...extraEnvironment };
    const result = spawnSync(bash, [forwardSlashes(MERGE_ITEM), branch], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  function noBash() {
    return bash ? false : 'Git Bash was not found next to git';
  }

  test('merge_item.sh fast-forwards main to a branch that contains it', { skip: noBash() }, () => {
    const repo = makeRepo('merge-ok');
    git(repo, 'switch', '-q', '-c', 'feat/ok');
    commitFile(repo, 'feature.txt', 'feature\n');
    git(repo, 'switch', '-q', 'main');
    const result = runMergeItem(repo, 'feat/ok');
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /^MERGED [0-9a-f]+/m);
    assert.equal(git(repo, 'rev-parse', 'main'), git(repo, 'rev-parse', 'feat/ok'));
  });

  test('merge_item.sh exits 12 MAIN_MOVED when main has commits the branch lacks', { skip: noBash() }, () => {
    const repo = makeRepo('merge-moved');
    git(repo, 'switch', '-q', '-c', 'feat/behind');
    commitFile(repo, 'feature.txt', 'feature\n');
    git(repo, 'switch', '-q', 'main');
    commitFile(repo, 'other.txt', 'someone else merged\n');
    const result = runMergeItem(repo, 'feat/behind');
    assert.equal(result.code, MAIN_MOVED_EXIT_CODE, result.output);
    assert.match(result.output, /MAIN_MOVED/);
  });

  // A missing ref is no reason to rebase and retry: it must not look like MAIN_MOVED.
  test('merge_item.sh exits 11 MISSING_REF for a branch or base that does not exist', { skip: noBash() }, () => {
    const repo = makeRepo('merge-missing');
    const missingBranch = runMergeItem(repo, 'feat/never-created');
    assert.equal(missingBranch.code, MISSING_REF_EXIT_CODE, missingBranch.output);
    assert.match(missingBranch.output, /MISSING_REF feat\/never-created/);
    assert.doesNotMatch(missingBranch.output, /MAIN_MOVED/);
    const missingBase = runMergeItem(repo, 'main', { BASE: 'trunk' });
    assert.equal(missingBase.code, MISSING_REF_EXIT_CODE, missingBase.output);
    assert.match(missingBase.output, /MISSING_REF trunk/);
  });

  test('merge_item.sh exits 10 when the main checkout is on another branch', { skip: noBash() }, () => {
    const repo = makeRepo('merge-wrong-head');
    git(repo, 'switch', '-q', '-c', 'feat/elsewhere');
    const result = runMergeItem(repo, 'feat/elsewhere');
    assert.equal(result.code, MERGE_FAILED_EXIT_CODE, result.output);
    assert.match(result.output, /not on main/);
  });

  test('merge_item.sh restores a LOCAL_FILES entry whose name has spaces, and keeps the local edit', { skip: noBash() }, () => {
    const repo = makeRepo('merge-local-space');
    commitFile(repo, 'my file.txt', 'one\n');
    git(repo, 'switch', '-q', '-c', 'feat/space');
    commitFile(repo, 'my file.txt', 'one\ntwo\n');
    git(repo, 'switch', '-q', 'main');
    fs.writeFileSync(path.join(repo, 'my file.txt'), 'local\none\n'); // uncommitted machine-local edit
    const result = runMergeItem(repo, 'feat/space', { LOCAL_FILES: 'my file.txt' });
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(path.join(repo, 'my file.txt'), 'utf8').replace(/\r\n/g, '\n'), 'local\none\ntwo\n');
  });

  // par_run.sh with TMPDIR in the scratch folder; the template writes its argument to a file so the key can be checked.
  function runParRun(worktree, outFile, template, keys, extraEnvironment = {}, parallel = '2') {
    const toBash = text => text.replace(/\\/g, '/');
    const environment = { ...process.env, TMPDIR: toBash(testDir), ...extraEnvironment };
    const result = spawnSync(bash, [toBash(PAR_RUN), toBash(worktree), parallel, toBash(outFile), template, ...keys], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  test('par_run.sh passes a key with spaces and shell metacharacters as one plain argument', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-key');
    fs.mkdirSync(worktree, { recursive: true });
    const outFile = path.join(testDir, 'par-key.txt');
    const hostileKey = 'a b; touch pwned #';
    const result = runParRun(worktree, outFile, 'printf "[%s]" {} > seen.txt', [hostileKey]);
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(path.join(worktree, 'seen.txt'), 'utf8'), `[${hostileKey}]`);
    assert.ok(!fs.existsSync(path.join(worktree, 'pwned')), 'the key ran as code');
    assert.match(fs.readFileSync(outFile, 'utf8'), /rc=0 err=0/);
  });

  test('par_run.sh gives keys that sanitize to the same text their own log files', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-collide');
    fs.mkdirSync(worktree, { recursive: true });
    const outFile = path.join(testDir, 'par-collide.txt');
    const result = runParRun(worktree, outFile, 'echo {}', ['a b', 'a_b']);
    assert.equal(result.code, 0, result.output);
    const logs = [...fs.readFileSync(outFile, 'utf8').matchAll(/log=(\S+\.log)/g)].map(match => match[1]);
    assert.equal(new Set(logs).size, 2, `log files collided: ${logs}`);
  });

  test('par_run.sh refuses the main checkout without MAIN set, and runs in a linked worktree and in a folder outside git', { skip: noBash() }, () => {
    const repo = makeRepo('par-main');
    const worktree = addWorktree(repo, 'par-main-wt', 'feat/par');
    const plain = path.join(testDir, 'par-plain');
    fs.mkdirSync(plain);
    const outFile = path.join(testDir, 'par-main.txt');
    const runIn = (folder, extraEnvironment) => {
      fs.rmSync(path.join(folder, 'hit.txt'), { force: true });
      const result = runParRun(folder, outFile, 'echo {} > hit.txt', ['key'], { MAIN: '', ...extraEnvironment });
      return { ...result, ran: fs.existsSync(path.join(folder, 'hit.txt')) };
    };
    const refused = runIn(repo);
    assert.deepEqual([refused.code, refused.ran], [2, false], refused.output);
    assert.match(refused.output, /main checkout.*PAR_ALLOW_MAIN=1/i);
    for (const [folder, extraEnvironment] of [[worktree], [plain], [repo, { PAR_ALLOW_MAIN: '1' }]]) {
      const result = runIn(folder, extraEnvironment);
      assert.deepEqual([result.code, result.ran], [0, true], `${folder}: ${result.output}`);
    }
    const named = runIn(plain, { MAIN: plain.replace(/\\/g, '/') });
    assert.deepEqual([named.code, named.ran], [2, false], named.output);
  });

  test('par_run.sh exits 1 when a key is red, by its exit code or its error lines, and DONE counts the green ones', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-red');
    fs.mkdirSync(worktree);
    const outFile = path.join(testDir, 'par-red.txt');
    const red = runParRun(worktree, outFile, '[ {} != bad ]', ['good', 'bad']);
    assert.equal(red.code, 1, red.output);
    assert.match(red.output, /DONE 1\/2 green/);
    assert.match(fs.readFileSync(outFile, 'utf8'), /^bad rc=1 err=0 [\s\S]*^DONE 1\/2 green\n$/m);
    const marker = runParRun(worktree, outFile, 'echo {}', ['good', 'ERROR'], { VERDICT_ERROR_RE: 'ERROR' });
    assert.equal(marker.code, 1, marker.output);
    assert.match(fs.readFileSync(outFile, 'utf8'), /^ERROR rc=0 err=1 /m);
    const green = runParRun(worktree, outFile, '[ {} != bad ]', ['good', 'fine']);
    assert.equal(green.code, 0, green.output);
    assert.match(fs.readFileSync(outFile, 'utf8'), /^DONE 2\/2 green\n$/m);
  });

  // xargs hands out no further key once one of its shells was killed.
  test('par_run.sh writes rc=missing for every key without a result, a key given twice included, and exits 1', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-killed');
    fs.mkdirSync(worktree);
    const outFile = path.join(testDir, 'par-killed.txt');
    // The lock of a key records the pid of the shell that runs it.
    const template = 'if [ {} = "kill me" ]; then kill -9 "$(cut -d" " -f1 "$TMPDIR"/par_run_locks/kill_me-*/owner)"; fi';
    const result = runParRun(worktree, outFile, template, ['a [1]', 'kill me', 'a [1]', 'after'], {}, '1');
    assert.equal(result.code, 1, result.output);
    const lines = fs.readFileSync(outFile, 'utf8').trim().split('\n').map(line => line.replace(/ err=.*/, ''));
    assert.deepEqual(lines, ['a [1] rc=0', 'kill me rc=missing', 'a [1] rc=missing', 'after rc=missing', 'DONE 1/4 green']);
  });

  // The script reads the outfile back: /dev/stdout would wait for its own output for ever.
  test('par_run.sh exits 2 before any test runs when the outfile is no regular file', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-outfile');
    fs.mkdirSync(worktree);
    for (const outFile of ['/dev/stdout', '/dev/null', worktree, path.join(worktree, 'none', 'out.txt')]) {
      const result = runParRun(worktree, outFile, 'echo {} > hit.txt', ['key']);
      assert.equal(result.code, 2, `${outFile}: ${result.output}`);
      assert.match(result.output, /<outfile> must be a regular file/, outFile);
      assert.ok(!fs.existsSync(path.join(worktree, 'hit.txt')), `${outFile}: a test ran`);
    }
  });

  test('merge_item.sh restores a LOCAL_FILES entry with a non-ASCII name, and writes MERGE_MESSAGE on a no-ff merge', { skip: noBash() }, () => {
    const repo = makeRepo('merge-local-unicode');
    commitFile(repo, 'café.txt', 'one\n');
    git(repo, 'switch', '-q', '-c', 'feat/unicode');
    commitFile(repo, 'café.txt', 'one\ntwo\n');
    git(repo, 'switch', '-q', 'main');
    fs.writeFileSync(path.join(repo, 'café.txt'), 'local\none\n');
    const result = runMergeItem(repo, 'feat/unicode', { LOCAL_FILES: 'café.txt', MERGE_STYLE: 'no-ff', MERGE_MESSAGE: 'Land the café item' });
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(path.join(repo, 'café.txt'), 'utf8').replace(/\r\n/g, '\n'), 'local\none\ntwo\n');
    assert.equal(git(repo, 'log', '-1', '--format=%s'), 'Land the café item');
  });

  // R5-HOOK-01: a plain git diff is display output, which the user's settings and attributes change
  test('merge_item.sh keeps a local edit whatever the diff settings of the user say', { skip: noBash() }, () => {
    const repo = makeRepo('merge-local-settings');
    commitFile(repo, '.gitattributes', '*.txt diff=shout\n');
    commitFile(repo, 'local.txt', 'one\n');
    git(repo, 'switch', '-q', '-c', 'feat/settings');
    commitFile(repo, 'local.txt', 'one\ntwo\n');
    git(repo, 'switch', '-q', 'main');
    for (const [name, value] of [['diff.external', 'echo'], ['diff.shout.textconv', 'echo shouted'], ['color.ui', 'always'], ['diff.noprefix', 'true']]) {
      git(repo, 'config', name, value);
    }
    fs.writeFileSync(path.join(repo, 'local.txt'), 'local\none\n');
    const result = runMergeItem(repo, 'feat/settings', { LOCAL_FILES: 'local.txt' });
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(path.join(repo, 'local.txt'), 'utf8').replace(/\r\n/g, '\n'), 'local\none\ntwo\n');
  });

  test('merge_item.sh names a copy that holds the local edit when it cannot re-apply it, also after another run', { skip: noBash() }, () => {
    const repo = makeRepo('merge-local-binary');
    const contents = version => Buffer.from([0, 1, 2, 0, 255, version]);
    commitFile(repo, 'settings.bin', contents(1));
    const copies = [];
    for (const [branch, version, local] of [['feat/binary-1', 2, 101], ['feat/binary-2', 3, 102]]) {
      git(repo, 'switch', '-q', '-c', branch);
      commitFile(repo, 'settings.bin', contents(version));
      git(repo, 'switch', '-q', 'main');
      fs.writeFileSync(path.join(repo, 'settings.bin'), contents(local));
      const result = runMergeItem(repo, branch, { LOCAL_FILES: 'settings.bin' });
      assert.equal(result.code, 13, result.output);
      assert.deepEqual(fs.readFileSync(path.join(repo, 'settings.bin')), contents(version), 'the committed version');
      const copy = /LOCAL_HUNK_REAPPLY_FAILED settings\.bin: .* your version of the file is (.+)$/m.exec(result.output);
      assert.ok(copy, result.output);
      // Git Bash prints its own spelling of the temp folder
      copies.push([path.join(testDir, path.posix.basename(copy[1].trim())), local]);
    }
    for (const [copy, local] of copies) assert.deepEqual(fs.readFileSync(copy), contents(local), copy);
  });

  test('par_run.sh with no keys exits 2 and runs nothing', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'par-no-keys');
    fs.mkdirSync(worktree, { recursive: true });
    const result = runParRun(worktree, path.join(testDir, 'par-no-keys.txt'), 'echo {} > ran.txt', []);
    assert.equal(result.code, 2, result.output);
    assert.match(result.output, /no keys given/);
    assert.ok(!fs.existsSync(path.join(worktree, 'ran.txt')));
  });
});
