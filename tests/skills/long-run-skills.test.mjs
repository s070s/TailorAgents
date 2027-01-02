// Checks the helper scripts of the multi-agent and long-run skills (audit batch_plan.py, wired-one-end pair_scan.py,
// usage-pacing stop_math.py, session-closeout leftovers.mjs, parallel-helpers worktree.mjs, the lock of merge_item.sh and
// par_run.sh) and the texts of those skills, against the scratch render of every client. Tests that need python or a
// POSIX bash skip with a reason when it is missing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SKILLS_DIR = path.join(target.treeDir, 'skills');
  const BATCH_PLAN = path.join(SKILLS_DIR, 'audit', 'scripts', 'batch_plan.py');
  const PAIR_SCAN = path.join(SKILLS_DIR, 'wired-one-end-hunter', 'scripts', 'pair_scan.py');
  const STOP_MATH = path.join(SKILLS_DIR, 'usage-pacing-and-stable-stop', 'scripts', 'stop_math.py');
  const LEFTOVERS = path.join(SKILLS_DIR, 'session-closeout', 'scripts', 'leftovers.mjs');
  const WORKTREE = path.join(SKILLS_DIR, 'parallel-helpers', 'scripts', 'worktree.mjs');
  const MERGE_ITEM = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'merge_item.sh');
  const PAR_RUN = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'par_run.sh');
  const RUN_TIMEOUT_MS = 180000; // git and Git Bash starts take tens of seconds on a PC loaded by other jobs
  const SHORT_RUN_TIMEOUT_SECONDS = 15;
  // only ends a hang: lock.sh starts some 40 small programs, which took over 30 s on a loaded PC
  const LOCK_RUN_TIMEOUT_MS = 120000;
  const DEAD_PID = '2000000'; // above the pid range of Git Bash and of Windows in practice

  let testDir;
  let gitEnvironment;
  const forwardSlashes = text => text.replace(/\\/g, '/');

  function findBash() {
    if (process.platform !== 'win32') return 'bash';
    const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
    if (!execPath) return null;
    const candidate = path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe');
    return fs.existsSync(candidate) ? candidate : null;
  }
  const findPython = () => ['python', 'python3'].find(candidate => spawnSync(candidate, ['-I', '-B', '-c', 'pass'], { timeout: RUN_TIMEOUT_MS }).status === 0);
  const bash = findBash();
  const python = findPython();
  const noBash = () => (bash ? false : 'Git Bash was not found next to git');
  const noPython = () => (python ? false : 'python was not found');

  before(() => {
    testDir = path.join(SCRATCH_BASE, `long-run-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
    const globalConfig = path.join(testDir, 'gitconfig');
    fs.writeFileSync(globalConfig, '');
    gitEnvironment = {
      ...process.env, GIT_CONFIG_GLOBAL: globalConfig, GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com',
    };
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function writeFile(relative, text) {
    const file = path.join(testDir, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  }

  function runPython(script, args, cwd) {
    const result = spawnSync(python, ['-I', '-B', '-X', 'utf8', script, ...args], { encoding: 'utf8', cwd, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, out: result.stdout, err: result.stderr };
  }

  function git(directory, ...args) {
    const result = spawnSync('git', ['-C', directory, ...args], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
    return result.stdout.trim();
  }

  function makeRepo(name, branch = 'main') {
    const repo = path.join(testDir, name);
    fs.mkdirSync(repo, { recursive: true });
    git(repo, 'init', '-q', '-b', branch);
    fs.writeFileSync(path.join(repo, 'base.txt'), 'base\n');
    git(repo, 'add', 'base.txt');
    git(repo, 'commit', '-q', '-m', 'base');
    return repo;
  }

  // ---- batch_plan.py ----

  const BAD_PLANS = [
    ['a duplicate id', [{ id: 'A', sev: 'H' }, { id: 'A', sev: 'M' }], /duplicate id A/],
    ['an unknown severity', [{ id: 'A', sev: 'X' }], /A has sev 'X'/],
    ['an item without an id', [{ sev: 'H' }], /no id/],
    ['an id that is a list', [{ id: ['A'], sev: 'H' }], /id must be a string/],
    ['waits given as a string', [{ id: 'A', sev: 'H', waits: 'B' }], /A has waits 'B'; use a list of strings/],
    ['files that are not a list', [{ id: 'A', sev: 'H', files: { a: 1 } }], /A has files .*; use a list of strings/],
    ['a wait on an unknown item', [{ id: 'A', sev: 'H', waits: ['Z'] }], /unknown item Z/],
    ['an ordinary item that waits on a last item', [{ id: 'N', sev: 'H', waits: ['L'] }, { id: 'L', sev: 'L', last: true }], /N waits on L, which is a 'last' item/],
  ];
  for (const [name, items, message] of BAD_PLANS) {
    test(`batch_plan.py exits 2 with one line for ${name}`, { skip: noPython() }, () => {
      const result = runPython(BATCH_PLAN, [writeFile(`plan-${crypto.randomBytes(3).toString('hex')}.json`, JSON.stringify(items))]);
      assert.equal(result.code, 2, result.err);
      assert.match(result.err, message);
      assert.equal(result.err.trim().split('\n').length, 1, 'more than one line');
    });
  }

  test('batch_plan.py exits 2 with one line for a missing file and for invalid JSON', { skip: noPython() }, () => {
    const missing = runPython(BATCH_PLAN, [path.join(testDir, 'no-such-items.json')]);
    assert.equal(missing.code, 2, missing.err);
    assert.match(missing.err, /cannot read .* as JSON/);
    assert.doesNotMatch(missing.err, /Traceback/);
    const broken = runPython(BATCH_PLAN, [writeFile('broken-items.json', '[{')]);
    assert.equal(broken.code, 2, broken.err);
    assert.doesNotMatch(broken.err, /Traceback/);
  });

  test('batch_plan.py still puts items that share a file into successive batches', { skip: noPython() }, () => {
    const items = [{ id: 'A', sev: 'H', files: ['x'] }, { id: 'B', sev: 'M', files: ['x'] }, { id: 'C', sev: 'L', files: ['y'] }];
    const result = runPython(BATCH_PLAN, [writeFile('good-items.json', JSON.stringify(items))]);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /B1: A\(H\), C\(L\)/);
    assert.match(result.out, /B2: B\(M\)/);
  });

  // R4-SKAUDIT-13: a size below 1 never let an item into a batch, so new batches were added for ever.
  test('batch_plan.py exits 2 with one line for a --size below 1', { skip: noPython() }, () => {
    const file = writeFile('size-items.json', JSON.stringify([{ id: 'A', sev: 'H' }]));
    for (const size of ['0', '-1']) {
      const result = spawnSync(python, ['-I', '-B', '-X', 'utf8', BATCH_PLAN, file, '--size', size], { encoding: 'utf8', timeout: SHORT_RUN_TIMEOUT_SECONDS * 1000 });
      assert.equal(result.status, 2, `--size ${size}: ${result.stderr || 'no exit in time'}`);
      assert.match(result.stderr, new RegExp(`^batch_plan: --size ${size}[^\\n]*\\n$`));
    }
  });

  // R4-SKAUDIT-14: raw strings were compared, so two helpers could get the same file.
  test('batch_plan.py takes src/a.ts, src\\a.ts and ./src/A.ts as one file, in the batches and in the hot-file chain', { skip: noPython() }, () => {
    const items = [{ id: 'A', sev: 'H', files: ['src/a.ts'] }, { id: 'B', sev: 'H', files: ['src\\a.ts', 'src/a.ts'] }, { id: 'C', sev: 'H', files: ['./src/A.ts'] }, { id: 'D', sev: 'H', files: ['src/b.ts'] }];
    const result = runPython(BATCH_PLAN, [writeFile('spelling-items.json', JSON.stringify(items))]);
    assert.equal(result.code, 0, result.err);
    assert.deepEqual(result.out.trim().split(/\r?\n/), ['B1: A(H), D(H)', 'B2: B(H)', 'B3: C(H)', '', 'Serialized hot-file chains:', '  src/a.ts: A > B > C']);
  });

  test('batch_plan.py starts an item after the one it waits on, the last items after every ordinary batch, and stops at a cycle', { skip: noPython() }, () => {
    const items = [{ id: 'L', sev: 'C', last: true }, { id: 'B', sev: 'C', waits: ['A'] }, { id: 'A', sev: 'L' }, { id: 'D', sev: 'H' }];
    const result = runPython(BATCH_PLAN, [writeFile('order-items.json', JSON.stringify(items))]);
    assert.equal(result.code, 0, result.err);
    assert.deepEqual(result.out.trim().split(/\r?\n/), ['B1: D(H), A(L)', 'B2: B(C)', 'B3: L(C)']);
    const cycle = runPython(BATCH_PLAN, [writeFile('cycle-items.json', JSON.stringify([{ id: 'X', sev: 'H', waits: ['Y'] }, { id: 'Y', sev: 'H', waits: ['X'] }]))]);
    assert.equal(cycle.code, 1, cycle.out);
    assert.match(cycle.err, /cycle in waits: X, Y/);
  });

  // ---- pair_scan.py ----

  function scanTree(name, files) {
    const root = path.join(testDir, name);
    for (const [relative, text] of Object.entries(files)) writeFile(path.join(name, relative), text);
    return root;
  }

  test('pair_scan.py: --src "src/**/*.ts" scans only src (a file of another folder is not reported)', { skip: noPython() }, () => {
    const root = scanTree('scan-scope', { 'src/x.ts': 'bus.emit("inside")\n', 'other/y.ts': 'bus.emit("outside")\n' });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--src', 'src/**/*.ts']);
    assert.match(result.out, /PRODUCED-NOT-CONSUMED\s+inside\s+src\/x\.ts:1/);
    assert.doesNotMatch(result.out, /outside/);
  });

  test('pair_scan.py: a bare "**/*.ts" glob still reaches files at the root and in any folder', { skip: noPython() }, () => {
    const root = scanTree('scan-bare', { 'top.ts': 'bus.emit("top")\n', 'a/b/deep.ts': 'bus.emit("deep")\n' });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events']);
    assert.match(result.out, /top\s+top\.ts:1/);
    assert.match(result.out, /deep\s+a\/b\/deep\.ts:1/);
  });

  test('pair_scan.py: a glob class such as "**/*.[jt]s" matches, and "[!j]" excludes', { skip: noPython() }, () => {
    const root = scanTree('scan-class', { 'a.js': 'bus.emit("from-js")\n', 'b.ts': 'bus.emit("from-ts")\n', 'c.py': 'bus.emit("from-py")\n' });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--src', '**/*.[jt]s']);
    assert.match(result.out, /from-js/);
    assert.match(result.out, /from-ts/);
    assert.doesNotMatch(result.out, /from-py/);
    const negated = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--src', '**/*.[!j]s']);
    assert.match(negated.out, /from-ts/);
    assert.doesNotMatch(negated.out, /from-js/);
  });

  test('pair_scan.py: a tests folder at any depth counts as tests, with "tests", "tests/" or by default', { skip: noPython() }, () => {
    const root = scanTree('scan-tests', { 'pkg/tests/t.ts': 'bus.on("k")\n', 'pkg/main.ts': 'bus.emit("k")\n' });
    for (const extra of [[], ['--tests', 'tests'], ['--tests', 'tests/']]) {
      const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', ...extra]);
      assert.match(result.out, /TEST-ONLY-CONSUMER\s+k /, `${extra.join(' ')}: ${result.out}`);
    }
  });

  test('pair_scan.py reads "./" and the --root folder in front of a --tests value, names the test files and warns for a value without a match', { skip: noPython() }, () => {
    const root = scanTree('scan-tests-forms', { 'pkg/tests/t.ts': 'bus.on("k")\n', 'pkg/main.ts': 'bus.emit("k")\n' });
    const scan = (...extra) => runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', ...extra]);
    for (const value of ['./tests', './pkg/tests/', path.join(root, 'pkg', 'tests'), './pkg/tests/*.ts', path.join(root, 'pkg', 'tests', '*.ts')]) {
      const result = scan('--tests', value);
      assert.match(result.out, /TEST-ONLY-CONSUMER\s+k /, `${value}: ${result.out}`);
      assert.match(result.out, /\(2 files scanned\); 1 test file$/m, value);
      assert.equal(result.err, '', value);
    }
    const typo = scan('--tests', 'tets', '--tests', 'tests');
    assert.match(typo.out, /TEST-ONLY-CONSUMER\s+k /, typo.out);
    assert.equal(typo.err.trim(), 'pair_scan.py: warning: --tests tets matches no scanned file');
    const nothing = scan('--tests', 'tets', '--json');
    assert.equal(nothing.code, 0, nothing.err);
    assert.deepEqual(JSON.parse(nothing.out), []);
    assert.match(nothing.err, /--tests tets matches no scanned file/);
    assert.match(scan('--tests', 'tets').out, /; 0 test files$/m);
    const defaults = runPython(PAIR_SCAN, ['--root', scanTree('scan-no-tests', { 'a.ts': 'bus.emit("k"); bus.on("k")\n' }), '--preset', 'js-events']);
    assert.equal(defaults.err, '');
  });

  test('pair_scan.py drops a relative --root given in front of a --tests value, unless the root holds a folder of that name', { skip: noPython() }, () => {
    const root = scanTree('scan-tests-relative', { 'pkg/tests/t.ts': 'bus.on("k")\n', 'pkg/main.ts': 'bus.emit("k")\n' });
    scanTree('scan-own-name', { 'scan-own-name/tests/t.ts': 'bus.on("k")\n', 'main.ts': 'bus.emit("k")\n' });
    const name = path.basename(root);
    for (const [cwd, folder, value] of [
      [testDir, name, `${name}/pkg/tests`],
      [testDir, `./${name}`, `./${name}/pkg/tests/*.ts`],
      [path.join(root, 'pkg'), '..', '../pkg/tests'],
      [testDir, 'scan-own-name', 'scan-own-name/tests/t.ts'],
    ]) {
      const result = runPython(PAIR_SCAN, ['--root', folder, '--preset', 'js-events', '--tests', value], cwd);
      assert.match(result.out, /TEST-ONLY-CONSUMER\s+k /, `${folder} ${value}: ${result.out}`);
      assert.equal(result.err, '', value);
    }
  });

  test('pair_scan.py reports the right line for matches late in a file', { skip: noPython() }, () => {
    const root = scanTree('scan-lines', { 'a.ts': `${'// filler\n'.repeat(41)}bus.emit("late")\r\nbus.emit("later")\n` });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events']);
    assert.match(result.out, /late\s+a\.ts:42/);
    assert.match(result.out, /later\s+a\.ts:43/);
  });

  test('pair_scan.py: --skip-dir skips a folder, --include-dir scans a default-skipped one, binary files are never read', { skip: noPython() }, () => {
    const root = scanTree('scan-dirs', { 'gen/g.ts': 'bus.emit("gen")\n', 'addons/p.ts': 'bus.emit("addon")\n', 'pic.png': 'bus.emit("pixels")\n' });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--skip-dir', 'gen', '--include-dir', 'addons', '--src', '**/*']);
    assert.match(result.out, /addon\s+addons\/p\.ts:1/);
    assert.doesNotMatch(result.out, /gen\s/);
    assert.doesNotMatch(result.out, /pixels/);
  });

  test('pair_scan.py exits 2 with one line when it can scan nothing: missing root, a --src without a file, a missing allow file', { skip: noPython() }, () => {
    const root = scanTree('scan-nothing', { 'src/x.ts': 'bus.emit("dead")\n' });
    const allow = writeFile('scan-allow.txt', 'dead # known\n');
    const NOTHING = [
      [['--root', path.join(root, 'nowhere')], /--root .*nowhere is not a folder/],
      [['--root', path.join(root, 'src', 'x.ts')], /--root .*x\.ts is not a folder/],
      [['--root', root, '--src', 'source/**/*.ts'], /no file .* matches source\/\*\*\/\*\.ts/],
      [['--root', root, '--skip-dir', 'src'], /no file .* matches /],
      [['--root', root, '--allow', path.join(root, 'no-list.txt')], /--allow .*no-list\.txt is not a file/],
    ];
    for (const [args, message] of NOTHING) for (const mode of [[], ['--gate'], ['--json']]) {
      const result = runPython(PAIR_SCAN, ['--preset', 'js-events', ...args, ...mode]);
      assert.equal(result.code, 2, `${args.join(' ')} ${mode}: ${result.out}`);
      assert.match(result.err, message);
      assert.equal(result.err.trim().split('\n').length, 1, result.err);
      assert.equal(result.out, '');
    }
    const allowed = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--allow', allow, '--gate']);
    assert.equal(allowed.code, 0, allowed.err);
    assert.match(allowed.out, /summary: ALLOWED 1 \(1 file scanned\)/);
  });

  test('pair_scan.py reads backslashes in --src and --tests globs as folders, and the summary names the number of files', { skip: noPython() }, () => {
    const root = scanTree('scan-backslash', { 'src/a/x.ts': 'bus.emit("dead")\n', 'src/checks/t.ts': 'bus.on("dead")\n' });
    const result = runPython(PAIR_SCAN, ['--root', root, '--preset', 'js-events', '--src', 'src\\**\\*.ts', '--tests', 'src\\checks\\*.ts', '--gate']);
    assert.equal(result.code, 1, result.err);
    assert.match(result.out, /TEST-ONLY-CONSUMER\s+dead\s+src\/a\/x\.ts:1/);
    assert.match(result.out, /summary: TEST-ONLY-CONSUMER 1 \(2 files scanned\)/);
    const clean = scanTree('scan-clean', { 'x.ts': 'bus.emit("k"); bus.on("k")\n' });
    assert.match(runPython(PAIR_SCAN, ['--root', clean, '--preset', 'js-events']).out, /summary: nothing one-ended found \(1 file scanned\)/);
  });

  // ---- stop_math.py ----

  test('stop_math.py reads 5pm and 5:30am, and needs --ci', { skip: noPython() }, () => {
    const pm = runPython(STOP_MATH, ['--stop', '5pm', '--now', '09:00', '--ci', '30m', '--item', 'M=1h']);
    assert.equal(pm.code, 0, pm.err);
    assert.match(pm.out, /hard stop\s+\w+ 17:00/);
    assert.match(pm.out, /wrap-up block 0:42:00: CI 30m/);
    const am = runPython(STOP_MATH, ['--stop', '5:30am', '--now', '01:00', '--ci', '0m', '--item', 'M=1h']);
    assert.match(am.out, /hard stop\s+\w+ 05:30/);
    const noCi = runPython(STOP_MATH, ['--stop', '05:00']);
    assert.equal(noCi.code, 2);
    assert.match(noCi.err, /--ci/);
  });

  test('stop_math.py: a bad time exits 2 with one line, and a stop far past tomorrow gets a warning', { skip: noPython() }, () => {
    const bad = runPython(STOP_MATH, ['--stop', '25:99', '--ci', '0m']);
    assert.equal(bad.code, 2);
    assert.equal(bad.err.trim().split('\n').length, 1);
    assert.doesNotMatch(bad.err, /Traceback/);
    const rolled = runPython(STOP_MATH, ['--stop', '05:00', '--now', '06:00', '--ci', '0m', '--item', 'M=1h']);
    assert.match(rolled.out, /WARNING .*tomorrow/);
    const overnight = runPython(STOP_MATH, ['--stop', '05:00', '--now', '22:00', '--ci', '0m', '--item', 'M=1h']);
    assert.doesNotMatch(overnight.out, /WARNING/);
  });

  test('stop_math.py names the owner defaults when no --item is given', { skip: noPython() }, () => {
    const result = runPython(STOP_MATH, ['--stop', '05:00', '--now', '22:00', '--ci', '10m']);
    assert.match(result.out, /owner's 2026-10-07 numbers/);
    assert.match(result.out, /last new M/);
  });

  test('stop_math.py counts back from the stop: merge-by time, last start per size, and PAST for a size that no longer fits', { skip: noPython() }, () => {
    const defaults = runPython(STOP_MATH, ['--stop', '05:00', '--now', '23:10', '--ci', '48m']);
    assert.equal(defaults.code, 0, defaults.err);
    assert.match(defaults.out, /^merged by  \w+ 04:00 {2}\(wrap-up block 1:00:00: /m);
    assert.match(defaults.out, /^last new M +\w+ 00:48 {2}\(1:38:00 left\)/m);
    assert.match(defaults.out, /^last new S +\w+ 01:45 {2}\(2:35:00 left\)/m);
    const own = runPython(STOP_MATH, ['--stop', '05:00', '--now', '01:00', '--ci', '48m', '--fix', '30m', '--cleanup', '20m', '--item', 'L=2.5h', '--item', 'XS=45m']);
    assert.equal(own.code, 0, own.err);
    assert.match(own.out, /^merged by  \w+ 03:22 {2}\(wrap-up block 1:38:00: /m);
    assert.match(own.out, /^last new L +\w+ 00:52 {2}\(PAST - do not start\)/m);
    assert.match(own.out, /^last new XS +\w+ 02:37 {2}\(1:37:00 left\)/m);
  });

  // ---- leftovers.mjs and worktree.mjs ----

  const runLeftovers = (...args) => spawnSync(process.execPath, [LEFTOVERS, ...args], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });

  test('leftovers.mjs says PRUNABLE (git worktree prune) for a worktree whose folder is gone, not KEEP unmerged work', () => {
    const repo = makeRepo('lo2-missing');
    const worktree = path.join(testDir, 'lo2-missing-wt');
    git(repo, 'worktree', 'add', '-q', '-b', 'lo2/branch', worktree);
    fs.rmSync(worktree, { recursive: true, force: true });
    const result = runLeftovers('--repo', repo);
    assert.match(result.stdout, /changed-files=missing .*PRUNABLE \(folder is missing: git worktree prune\)/, result.stdout);
    assert.doesNotMatch(result.stdout, /KEEP/);
  });

  // Gates and e2e servers run in detached worktrees; without a branch name the merge check must use the commit.
  test('leftovers.mjs: a clean detached worktree on a merged commit is safe to remove, one with a commit of its own is kept', () => {
    const repo = makeRepo('lo2-detached');
    const addDetached = name => {
      const worktree = path.join(testDir, name);
      git(repo, 'worktree', 'add', '-q', '--detach', worktree, 'main');
      return worktree;
    };
    addDetached('lo2-gate-clean');
    addDetached('lo2-other-clean');
    git(addDetached('lo2-gate-ahead'), 'commit', '-q', '--allow-empty', '-m', 'own work');
    fs.writeFileSync(path.join(addDetached('lo2-gate-dirty'), 'draft.txt'), 'x');
    const result = runLeftovers('--repo', repo, '--mine', 'lo2-gate-*');
    const line = name => result.stdout.split('\n').find(text => text.startsWith('worktree') && text.includes(name));
    assert.match(line('lo2-gate-clean'), /branch=\(detached\)  ahead=0 .*SAFE-TO-REMOVE \(yours, merged, clean; no branch to delete\)/);
    assert.match(line('lo2-other-clean'), /MERGED-CLEAN \(not matched by --mine: ask before removing\)/);
    assert.match(line('lo2-gate-ahead'), /ahead=1 .*KEEP \(unmerged or uncommitted work\)/);
    assert.match(line('lo2-gate-dirty'), /ahead=0  changed-files=1 .*KEEP \(unmerged or uncommitted work\)/);
  });

  test('leftovers.mjs says SAFE-TO-REMOVE only for a merged, clean worktree that --mine names, MERGED-CLEAN for another one and KEEP for unmerged or changed work', () => {
    const repo = makeRepo('lo2-verdict');
    const addWorktree = name => {
      const worktree = path.join(testDir, `lo2-verdict-${name}`);
      git(repo, 'worktree', 'add', '-q', '-b', `verdict/${name}`, worktree);
      return worktree;
    };
    addWorktree('merged');
    const ahead = addWorktree('ahead');
    fs.writeFileSync(path.join(ahead, 'feature.txt'), 'feature\n');
    git(ahead, 'add', 'feature.txt');
    git(ahead, 'commit', '-q', '-m', 'feature');
    fs.writeFileSync(path.join(addWorktree('changed'), 'draft.txt'), 'unsaved work\n');
    const KEEP = 'KEEP (unmerged or uncommitted work)';
    const NOT_YOURS = 'MERGED-CLEAN (not matched by --mine: ask before removing)';
    for (const [mine, mergedVerdict] of [[[], NOT_YOURS], [['--mine', 'other-*'], NOT_YOURS], [['--mine', 'lo2-verdict-*'], 'SAFE-TO-REMOVE (yours, merged, clean)']]) {
      const result = runLeftovers('--repo', repo, ...mine);
      for (const [name, facts, verdict] of [['merged', 'ahead=0  changed-files=0', mergedVerdict], ['ahead', 'ahead=1  changed-files=0', KEEP], ['changed', 'ahead=0  changed-files=1', KEEP]]) {
        const line = result.stdout.split('\n').find(text => text.includes(`  branch=verdict/${name}  `));
        assert.ok(line?.includes(`  ${facts}  `) && line.trimEnd().endsWith(`  ${verdict}`), `${name} with [${mine}]: ${result.stdout}${result.stderr}`);
      }
    }
  });

  test('leftovers.mjs finds the base branch itself: master repo, no --base, no "cannot compare main" line', () => {
    const repo = makeRepo('lo2-master', 'master');
    git(repo, 'branch', 'side');
    const result = runLeftovers('--repo', repo);
    assert.match(result.stdout, /branch    side  merged=true/, result.stdout);
    assert.doesNotMatch(result.stdout, /cannot compare main/);
    assert.match(result.stdout, /cannot compare master with origin\/master/);
  });

  test('leftovers.mjs ignores an origin/HEAD that names a branch with no local copy and compares with main', () => {
    const repo = makeRepo('lo2-remote-only');
    git(repo, 'branch', 'side');
    git(repo, 'update-ref', 'refs/remotes/origin/develop', 'HEAD');
    git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');
    const result = runLeftovers('--repo', repo);
    assert.match(result.stdout, /branch    side  merged=true/, result.stdout);
    assert.match(result.stdout, /cannot compare main with origin\/main/);
    assert.doesNotMatch(result.stdout, /develop/);
  });

  // A canned netstat -ano text: a server on ::1 only (an IPv6 socket), a translated "LISTENING" word, and a connected socket that must not count.
  test('leftovers.mjs names the owner of a port listening on ::1 only, whatever language the state word is in', async t => {
    const server = net.createServer();
    const listening = await new Promise(resolve => { server.once('error', () => resolve(false)); server.listen(0, '::1', () => resolve(true)); });
    if (!listening) return t.skip('this PC has no IPv6 loopback');
    try {
      const port = server.address().port;
      const netstatFile = writeFile('netstat-canned.txt', [
        '  Proto  Local Address          Foreign Address        State           PID',
        '  TCP    0.0.0.0:135            0.0.0.0:0              ABHOEREN        1111',
        `  TCP    [::1]:${port}          [::]:0                 ABHOEREN        4242`,
        `  TCP    127.0.0.1:${port}      127.0.0.1:50000        ESTABLISHED     9999`,
      ].join('\r\n'));
      const repo = makeRepo('lo2-ipv6');
      const result = runLeftovers('--repo', repo, '--ports', String(port), '--netstat-file', netstatFile);
      assert.match(result.stdout, new RegExp(`port ${port} in use on ::1 \\(pid/name 4242\\)`), result.stdout);
    } finally {
      server.close();
    }
  });

  test('leftovers.mjs dates a worktree by a source file even when node_modules is huge and sorts first', () => {
    const repo = makeRepo('lo2-newest');
    const worktree = path.join(testDir, 'lo2-newest-wt');
    git(repo, 'worktree', 'add', '-q', '-b', 'lo2/newest', worktree);
    const NODE_MODULES_FILES = 2100; // more than the scan limit
    const heavy = path.join(worktree, 'node_modules', 'pkg');
    fs.mkdirSync(heavy, { recursive: true });
    for (let index = 0; index < NODE_MODULES_FILES; index++) fs.writeFileSync(path.join(heavy, `f${index}.js`), '');
    fs.mkdirSync(path.join(worktree, 'zz-src'));
    const future = new Date(Date.now() + 3600 * 1000);
    fs.writeFileSync(path.join(worktree, 'zz-src', 'new.js'), 'x');
    fs.utimesSync(path.join(worktree, 'zz-src', 'new.js'), future, future);
    const old = new Date(Date.now() - 72 * 3600 * 1000);
    for (let index = 0; index < NODE_MODULES_FILES; index++) fs.utimesSync(path.join(heavy, `f${index}.js`), old, old);
    const result = runLeftovers('--repo', repo);
    assert.match(result.stdout, /last-activity=\S+ \S+ age=-\d/, `the newest source file was not found: ${result.stdout}`);
  });

  // A stat-dirty tracked file makes a plain `git status` rewrite the worktree's index; with GIT_OPTIONAL_LOCKS=0 it does not.
  function indexOfWorktreeIsUntouchedBy(name, runIt) {
    const repo = makeRepo(name);
    const worktree = path.join(testDir, `${name}-wt`);
    git(repo, 'worktree', 'add', '-q', '-b', `${name}/branch`, worktree);
    const indexFile = path.join(git(worktree, 'rev-parse', '--absolute-git-dir'), 'index');
    const content = fs.readFileSync(path.join(worktree, 'base.txt'));
    const later = new Date(Date.now() + 5000);
    fs.writeFileSync(path.join(worktree, 'base.txt'), content);
    fs.utimesSync(path.join(worktree, 'base.txt'), later, later);
    const before = fs.readFileSync(indexFile);
    runIt(repo, worktree);
    assert.deepEqual(fs.readFileSync(indexFile), before, 'the read-only run rewrote the worktree index');
    spawnSync('git', ['-C', worktree, 'status', '--porcelain'], { env: { ...gitEnvironment, GIT_OPTIONAL_LOCKS: '1' } });
    assert.notDeepEqual(fs.readFileSync(indexFile), before, 'sanity: a plain git status should refresh the index in this setup');
  }

  test('leftovers.mjs runs git status without taking index.lock (GIT_OPTIONAL_LOCKS=0)', () => {
    indexOfWorktreeIsUntouchedBy('lo2-locks', repo => runLeftovers('--repo', repo));
  });

  test('worktree.mjs list runs git status without taking index.lock (GIT_OPTIONAL_LOCKS=0)', () => {
    indexOfWorktreeIsUntouchedBy('wt2-locks', repo => {
      const result = spawnSync(process.execPath, [WORKTREE, 'list', '--repo', repo], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 0, result.stdout + result.stderr);
    });
  });

  // ---- the lock of merge_item.sh and par_run.sh ----

  function runMergeItem(repo, branch, extraEnvironment = {}) {
    const environment = { ...gitEnvironment, MAIN: forwardSlashes(repo), TMPDIR: forwardSlashes(testDir), ...extraEnvironment };
    const result = spawnSync(bash, [forwardSlashes(MERGE_ITEM), branch], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  function makeFeatureBranch(repo, branch) {
    git(repo, 'switch', '-q', '-c', branch);
    fs.writeFileSync(path.join(repo, `${branch.replace('/', '-')}.txt`), 'feature\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', branch);
    git(repo, 'switch', '-q', 'main');
  }

  // A Git Bash process that stays alive until its stdin closes; resolves with its (Git Bash) pid.
  function startHolder() {
    const child = spawn(bash, ['-c', 'echo $$; read -r _'], { stdio: ['pipe', 'pipe', 'ignore'] });
    return new Promise(resolve => child.stdout.once('data', chunk => resolve({ child, pid: String(chunk).trim() })));
  }

  test('merge_item.sh takes over a lock whose holder pid is gone, at once, and merges', { skip: noBash() }, () => {
    const repo = makeRepo('mi2-dead');
    makeFeatureBranch(repo, 'feat/dead');
    const lock = path.join(repo, '.git', 'merge_item.lock');
    fs.mkdirSync(lock);
    fs.writeFileSync(path.join(lock, 'owner'), `${DEAD_PID} ${Math.floor(Date.now() / 1000)}\n`);
    const result = runMergeItem(repo, 'feat/dead');
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /MERGED/);
    assert.ok(!fs.existsSync(lock), 'the lock was left behind');
  });

  // Two waiters find the same dead-pid lock stale at once: only one may take it over, so the merges run one after the other.
  test('merge_item.sh: two runs competing for one dead-pid lock merge one after the other (one MERGED, one MAIN_MOVED, never two holders)', { skip: noBash() }, async () => {
    const repo = makeRepo('mi2-race');
    makeFeatureBranch(repo, 'feat/one');
    makeFeatureBranch(repo, 'feat/two');
    const lock = path.join(repo, '.git', 'merge_item.lock');
    fs.mkdirSync(lock);
    fs.writeFileSync(path.join(lock, 'owner'), `${DEAD_PID} ${Math.floor(Date.now() / 1000)}\n`);
    const runAsync = branch => new Promise(resolve => {
      const environment = { ...gitEnvironment, MAIN: forwardSlashes(repo), TMPDIR: forwardSlashes(testDir) };
      const child = spawn(bash, [forwardSlashes(MERGE_ITEM), branch], { env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.on('data', chunk => { output += chunk; });
      child.on('close', code => resolve({ code, output }));
    });
    const results = await Promise.all([runAsync('feat/one'), runAsync('feat/two')]);
    assert.deepEqual(results.map(result => result.code).sort(), [0, 12], JSON.stringify(results));
    assert.ok(results.some(result => /MAIN_MOVED/.test(result.output)), JSON.stringify(results));
    assert.ok(!fs.existsSync(lock), 'the lock was left behind');
    assert.ok(!fs.existsSync(`${lock}.steal`), 'the steal guard was left behind');
  });

  test('merge_item.sh gives up with exit 14 LOCK_TIMEOUT and names the live holder', { skip: noBash() }, async () => {
    const repo = makeRepo('mi2-held');
    makeFeatureBranch(repo, 'feat/held');
    const lock = path.join(repo, '.git', 'merge_item.lock');
    const holder = await startHolder();
    try {
      fs.mkdirSync(lock);
      fs.writeFileSync(path.join(lock, 'owner'), `${holder.pid} ${Math.floor(Date.now() / 1000)}\n`);
      const result = runMergeItem(repo, 'feat/held', { MERGE_LOCK_WAIT: '2' });
      assert.equal(result.code, 14, result.output);
      assert.match(result.output, /LOCK_TIMEOUT/);
      assert.match(result.output, new RegExp(`held by pid ${holder.pid}`));
      assert.ok(fs.existsSync(lock), 'the live holder lost its lock');
      assert.notEqual(git(repo, 'rev-parse', 'main'), git(repo, 'rev-parse', 'feat/held'));
    } finally {
      holder.child.stdin.end();
    }
  });

  // land.mjs merges into the same checkout under .git/land.lock
  test('merge_item.sh waits for a running land.mjs, not for one that ended, and writes a pid land.mjs can check', { skip: noBash() }, () => {
    const repo = makeRepo('mi2-land');
    makeFeatureBranch(repo, 'feat/land');
    const landLock = path.join(repo, '.git', 'land.lock');
    const writeOwner = pid => fs.writeFileSync(path.join(landLock, 'owner.json'), JSON.stringify({ pid, startedAt: new Date().toISOString(), processStartedAt: 1 }));
    fs.mkdirSync(landLock);
    writeOwner(process.pid);
    const held = runMergeItem(repo, 'feat/land', { MERGE_LOCK_WAIT: '2' });
    assert.equal(held.code, 14, held.output);
    assert.match(held.output, new RegExp(`LOCK_TIMEOUT: land\\.mjs \\(pid ${process.pid}\\) holds its lock`));
    assert.ok(!fs.existsSync(path.join(repo, '.git', 'merge_item.lock')), 'the own lock was left behind');
    assert.notEqual(git(repo, 'rev-parse', 'main'), git(repo, 'rev-parse', 'feat/land'));

    writeOwner(spawnSync(process.execPath, ['-e', '']).pid);
    const hook = path.join(repo, '.git', 'hooks', 'post-merge');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\ncat .git/merge_item.lock/owner > .git/owner-seen\n');
    fs.chmodSync(hook, 0o755);
    const merged = runMergeItem(repo, 'feat/land', { MERGE_LOCK_WAIT: '20' });
    assert.equal(merged.code, 0, merged.output);
    assert.ok(fs.existsSync(landLock), 'the lock of land.mjs is left alone');
    const [bashPid, , systemPid] = fs.readFileSync(path.join(repo, '.git', 'owner-seen'), 'utf8').trim().split(' ');
    assert.match(systemPid, /^\d+$/);
    if (process.platform !== 'win32') assert.equal(systemPid, bashPid);
  });

  test('par_run.sh takes over a lock whose holder pid is gone and runs the key', { skip: noBash() }, () => {
    const worktree = path.join(testDir, 'pr2-dead');
    fs.mkdirSync(worktree, { recursive: true });
    const key = 'dead-key';
    const checksum = spawnSync(bash, ['-c', `printf '%s' '${key}' | cksum | cut -d' ' -f1`], { encoding: 'utf8' }).stdout.trim();
    const lock = path.join(testDir, 'par_run_locks', `${key}-${checksum}`);
    fs.mkdirSync(lock, { recursive: true });
    fs.writeFileSync(path.join(lock, 'owner'), `${DEAD_PID} ${Math.floor(Date.now() / 1000)}\n`);
    const outFile = path.join(testDir, 'pr2-dead.txt');
    const environment = { ...process.env, TMPDIR: forwardSlashes(testDir), RUN_TIMEOUT: String(SHORT_RUN_TIMEOUT_SECONDS) };
    const result = spawnSync(bash, [forwardSlashes(PAR_RUN), forwardSlashes(worktree), '1', forwardSlashes(outFile), 'true {}', key], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
    assert.match(fs.readFileSync(outFile, 'utf8'), /dead-key rc=0/);
    assert.ok(!fs.existsSync(lock), 'the lock was left behind');
  });

  test('par_run.sh records rc=75 lock-timeout for a key whose lock stays held by a live holder', { skip: noBash() }, async () => {
    const worktree = path.join(testDir, 'pr2-held');
    fs.mkdirSync(worktree, { recursive: true });
    const key = 'held-key';
    const checksum = spawnSync(bash, ['-c', `printf '%s' '${key}' | cksum | cut -d' ' -f1`], { encoding: 'utf8' }).stdout.trim();
    const lock = path.join(testDir, 'par_run_locks', `${key}-${checksum}`);
    const holder = await startHolder();
    try {
      fs.mkdirSync(lock, { recursive: true });
      fs.writeFileSync(path.join(lock, 'owner'), `${holder.pid} ${Math.floor(Date.now() / 1000)}\n`);
      const outFile = path.join(testDir, 'pr2-held.txt');
      const environment = { ...process.env, TMPDIR: forwardSlashes(testDir), PAR_LOCK_WAIT: '3', RUN_TIMEOUT: String(SHORT_RUN_TIMEOUT_SECONDS) };
      const result = spawnSync(bash, [forwardSlashes(PAR_RUN), forwardSlashes(worktree), '1', forwardSlashes(outFile), 'true {}', key], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 1, `${result.stdout}${result.stderr}`); // a key that did not run is not green
      assert.match(fs.readFileSync(outFile, 'utf8'), /held-key rc=75 .*lock-timeout/);
      assert.match(result.stderr, /held by pid/);
      assert.ok(fs.existsSync(lock), 'the live holder lost its lock');
    } finally {
      holder.child.stdin.end();
    }
  });

  // ---- skill texts ----

  const skillText = (...parts) => fs.readFileSync(path.join(SKILLS_DIR, ...parts), 'utf8');
  const isClaude = target.id === 'claude';
  const usesPowerShell = target.id === 'codex' || target.id === 'copilot';

  test('the tier text of parallel-helpers names Claude models only in the claude render', () => {
    const files = [['parallel-helpers', 'SKILL.md'], ['parallel-helpers', 'reference.md']];
    for (const file of files) {
      const text = skillText(...file);
      if (isClaude) continue;
      assert.doesNotMatch(text, /Opus|Sonnet|Agent call/, file.join('/'));
    }
    const skill = skillText('parallel-helpers', 'SKILL.md');
    assert.match(skill, isClaude ? /\*\*Opus \+ high\*\*/ : /reviewer tier for design, refactors and unclear work/);
    assert.match(skill, /heavy-job slots/);
  });

  test('owner-report names SendUserFile and artifact pages only in the claude render', () => {
    const text = skillText('owner-report', 'SKILL.md');
    if (isClaude) { assert.match(text, /SendUserFile/); return; }
    assert.doesNotMatch(text, /SendUserFile|artifact/i);
    assert.match(text, /Markdown pack in the plan folder/);
  });

  test('worktree-item-pipeline names resume/pre (item-pipeline.js options) only where that script ships', () => {
    const text = skillText('worktree-item-pipeline', 'SKILL.md');
    assert.equal(/with `resume`/.test(text), isClaude);
    assert.match(text, /heavy-job slots/);
    assert.match(text, /scripts\/lock\.sh/);
    assert.doesNotMatch(skillText('worktree-item-pipeline', 'references', 'integrator-protocol.md'), /MAIN=<MAIN> bash/);
  });

  test('skills that name POSIX scripts give the PowerShell form where the shell is PowerShell', () => {
    for (const file of [['worktree-item-pipeline', 'SKILL.md'], ['flake-triage', 'SKILL.md'], ['worktree-item-pipeline', 'references', 'integrator-protocol.md']]) {
      const text = skillText(...file);
      assert.equal(/bash\.exe/.test(text), usesPowerShell, file.join('/'));
      assert.match(text, /`\$env:NAME='value';`|NAME=value bash/, file.join('/'));
    }
  });

  test('scripts are named with an interpreter and the skills folder: batch_plan, pair_scan, repeat_run, par_run', () => {
    assert.match(skillText('audit', 'SKILL.md'), /python -I -X utf8 "[^"]*\/audit\/scripts\/batch_plan\.py"/);
    assert.match(skillText('wired-one-end-hunter', 'SKILL.md'), /python -I -X utf8 "[^"]*\/wired-one-end-hunter\/scripts\/pair_scan\.py"/);
    assert.match(skillText('flake-triage', 'SKILL.md'), /bash "[^"]*\/flake-triage\/scripts\/repeat_run\.sh"/);
    assert.match(skillText('worktree-item-pipeline', 'SKILL.md'), /heavy\.mjs" -- bash "[^"]*\/worktree-item-pipeline\/scripts\/par_run\.sh"/);
  });

  // The red test is often a change to a tracked file: a patch of the whole diff does not apply again while that change is still there.
  test('wired-one-end-hunter saves only the fix files for the A/B proof', () => {
    const text = skillText('wired-one-end-hunter', 'SKILL.md');
    assert.match(text, /`git diff -- <fix files> > <temp>\/fix\.patch`/);
    assert.match(text, /`git apply <temp>\/fix\.patch`/);
    assert.doesNotMatch(text, /git diff >/);
  });

  test('the ledger template holds the in-flight table of program-ledger above its entries, and the set-up check names it', () => {
    const skill = skillText('program-ledger', 'SKILL.md');
    const header = /^\| Task \| Worktree \|.*$/m.exec(skill)[0];
    const template = skillText('program-ledger', 'assets', 'ledger-template.md');
    assert.ok(template.includes(`## In flight\n\n${header}\n|---|---|---|---|---|---|\n`), template);
    assert.ok(template.indexOf('## In flight') < template.indexOf('## Entries'));
    assert.match(skill, /finish with this check: .*ledger has the header \(statuses\), the in-flight table,/);
  });

  test('portable commands: no head or bare date in program-ledger, no list_sessions or fixed --ci 48m outside claude and stop_math', () => {
    const ledger = skillText('program-ledger', 'SKILL.md');
    assert.doesNotMatch(ledger, /\| head -1/);
    assert.match(ledger, /Get-Date -Format/);
    const pacing = skillText('usage-pacing-and-stable-stop', 'SKILL.md');
    assert.doesNotMatch(pacing, /--ci 48m/);
    assert.match(pacing, /--ci <measured>/);
    assert.equal(/list_sessions/.test(pacing), isClaude);
    // Codex users paste their status lines; Copilot shows a footer item, which they read out
    if (usesPowerShell) assert.match(pacing, /ask (them to paste|the user to read it)/);
  });

  test('the finish, upgrade and clean-up skills agree with the rules they rest on', () => {
    assert.match(skillText('finish-checklist', 'SKILL.md'), /text or docs only → formatter, and the tests that name or read the changed files;/);
    assert.match(skillText('dependency-upgrades', 'SKILL.md'), /--roles outdated,security,tests/);
    assert.match(skillText('maintainable-code', 'SKILL.md'), /`test_each_task=off`/);
    assert.doesNotMatch(skillText('find-and-search', 'SKILL.md'), /bulk: `fd/);
    for (const skill of ['visual-safe-deploy', 'playwright-e2e']) assert.doesNotMatch(skillText(skill, 'SKILL.md'), / \\$/m, `${skill}: PowerShell cannot continue a line with a backslash`);
  });

  test('the final reports of session-closeout and usage-pacing ask for no "next" part, which owner-report has not', () => {
    assert.match(skillText('owner-report', 'SKILL.md'), /there is no issues or follow-up section/);
    for (const skill of ['session-closeout', 'usage-pacing-and-stable-stop']) {
      const step = /^8\. (?:\*\*)?Report[\s\S]*?(?=\n\n)/m.exec(skillText(skill, 'SKILL.md'))[0].replace(/\s+/g, ' ');
      assert.doesNotMatch(step, /what is next|next step/, step);
      assert.match(step, /not (?:done|finished)/, step);
    }
  });

  test('a stop is described once: usage-pacing lands and stops, session-closeout cleans and notes, program-ledger points there', () => {
    const pacing = skillText('usage-pacing-and-stable-stop', 'SKILL.md');
    const order = ['**Save first**', '**Sort the branches**', '**Land**', '**Delete what landed', 'Then stop: start nothing new'].map(text => pacing.indexOf(text));
    assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0)), order.join(', '));
    assert.match(pacing, /branches of other people or sessions: list them, and ask/);
    assert.match(pacing, /`push=never`/);
    assert.match(pacing, /"Clean up" of `branch-merge`/);
    assert.match(skillText('program-ledger', 'SKILL.md'), /^\| stop for now .*usage-pacing-and-stable-stop/m);
    assert.doesNotMatch(/^description: (.*)$/m.exec(pacing)[1], /wrap up/);
  });

  // Every worktree of a session that just ended is recent, so recency must not stop the removal of an own, merged one.
  test('session-closeout removes its own merged worktrees also when recent, and only lists what is unfinished or not its own', () => {
    const text = skillText('session-closeout', 'SKILL.md').replace(/\s+/g, ' ');
    assert.match(text, /SAFE-TO-REMOVE worktrees(?:, recent ones too)?:/);
    assert.match(text, /anything not matched by `--mine` \(above all when recent\), and anything unmerged or uncommitted: list it, never touch it, ask/);
    assert.doesNotMatch(text, /`--mine`, recent,/);
  });

  // The session start names a pending cleanup or a ledger; a description that says "session start" loads the skill for nothing.
  test('no skill description asks to be loaded at every session start', () => {
    for (const skill of ['session-closeout', 'program-ledger', 'orient']) {
      const description = /^description: (.*)$/m.exec(skillText(skill, 'SKILL.md'))[1];
      assert.doesNotMatch(description, /at session start|session start when|before planning/i, skill);
    }
    assert.match(skillText('session-closeout', 'SKILL.md'), /^description: .*names a pending cleanup/m);
    assert.match(skillText('program-ledger', 'SKILL.md'), /^description: .*names a ledger/m);
  });

  test('the auditor brief points at rg -uu, never at Bash grep, and keeps the one kinds list', () => {
    const briefs = skillText('audit', 'references', 'briefs.md');
    assert.doesNotMatch(briefs, /Bash grep/);
    assert.match(briefs, /rg -uu/);
    const skill = skillText('audit', 'SKILL.md');
    assert.doesNotMatch(skill, /exploits \(repeatable rewards\), wired on one end/);
    assert.match(skill, /More than 6 agents need the user's opt-in/);
  });

  test('flake-triage proof standard repeats the one failing test, not the suite', () => {
    assert.match(skillText('flake-triage', 'SKILL.md'), /of the one failing test or file \(never the whole suite/);
  });

  test('the scripts of the pipeline and flake-triage default their scratch folder to this client temp folder', { skip: noBash() }, () => {
    for (const script of [MERGE_ITEM, PAR_RUN, path.join(SKILLS_DIR, 'flake-triage', 'scripts', 'repeat_run.sh')]) {
      const text = fs.readFileSync(script, 'utf8');
      assert.match(text, new RegExp(`TMPDIR:-/tmp/${target.tempName}\\}`), path.basename(script));
      assert.doesNotMatch(text, /TMPDIR:-\/tmp\}/, path.basename(script));
    }
  });

  // R4-SKAUDIT-01: `git diff --name-only` alone lists neither staged nor new files.
  test('the audit commands for uncommitted changes list modified, staged and new files', () => {
    const scope = skillText('audit', 'SKILL.md').match(/current changes: uncommitted \((.+?)\), staged/)[1];
    const commands = [...scope.matchAll(/`git ([^`]+)`/g)].map(match => match[1].split(' '));
    const repo = path.dirname(writeFile('audit-scope/.gitignore', 'ignored.js\n'));
    git(repo, 'init', '-q');
    for (const name of ['modified.js', 'unchanged.js']) writeFile(`audit-scope/${name}`, 'old\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    for (const name of ['modified.js', 'staged.js', 'ignored.js']) writeFile(`audit-scope/${name}`, 'new\n');
    git(repo, 'add', 'staged.js');
    writeFile('audit-scope/untracked.js', 'new\n');
    const listed = commands.flatMap(args => git(repo, ...args).split('\n')).filter(Boolean);
    assert.deepEqual(listed.sort(), ['modified.js', 'staged.js', 'untracked.js']);
  });

  // R4-SKAUDIT-10: PowerShell ends an argument after a leading $(...), so git got two arguments and printed its usage text.
  test('the audit command for a branch lists only the changes of the branch and needs no command substitution', () => {
    const command = skillText('audit', 'SKILL.md').match(/the branch against its base \(`git ([^`]+)`\)/)[1];
    assert.doesNotMatch(command, /\$\(/);
    const repo = makeRepo('audit-branch');
    git(repo, 'switch', '-q', '-c', 'work');
    writeFile('audit-branch/of-branch.js', 'new\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'branch');
    git(repo, 'switch', '-q', 'main');
    writeFile('audit-branch/of-main.js', 'new\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'main moved');
    git(repo, 'switch', '-q', 'work');
    assert.equal(git(repo, ...command.replace('<base>', 'main').split(' ')), 'of-branch.js');
  });

  // R4-SKAUDIT-17: the auto rule called a domain "owner data only" that has other evidence, and left four domains out unsaid.
  test('the auto rule of areas.md names every domain and never picks only those with owner data alone', () => {
    const areas = skillText('audit', 'references', 'areas.md');
    const rule = areas.match(/^`auto` picks .*$/m)[0];
    const never = rule.match(/never picks domain (\d+)/)[1];
    const evidence = new Map();
    for (const [, domain, cell] of areas.matchAll(/^\| (\d+)\.\d+ \| [^|]+ \| ([^|]+) \|/gm)) evidence.set(domain, [...(evidence.get(domain) || []), cell]);
    assert.equal(evidence.size, 14);
    for (const domain of evidence.keys()) assert.match(rule, new RegExp(`(?<![\\d.])${domain}(?![\\d.]\\d)`), `domain ${domain}`);
    for (const [domain, cells] of evidence) assert.equal(cells.every(cell => cell === 'owner data'), domain === never, `domain ${domain}`);
  });

  // R4-SKAUDIT-18: skill measure has tokei and hyperfine only.
  test('areas.md sends load runs to performance-engineering, whose plan script knows the load role', () => {
    const areas = skillText('audit', 'references', 'areas.md');
    for (const id of ['1.6', '8.8']) {
      const row = areas.split('\n').find(line => line.startsWith(`| ${id} |`));
      assert.match(row, /performance-engineering \(/, id);
      assert.doesNotMatch(row, /\bmeasure\b/, id);
    }
    assert.match(areas, /`plan\.mjs <project folder> --roles load`/);
    assert.doesNotMatch(areas, /measure \([^)]*(load|build)/);
    assert.ok(JSON.parse(skillText('performance-engineering', 'stacks.json')).roles.includes('load'));
  });

  // R4-SKAUDIT-15: the Markdown fix item says "Severity high", the script wants sev, files, waits and last.
  test('the JSON example of the fix items in briefs.md runs through batch_plan.py', { skip: noPython() }, () => {
    const example = skillText('audit', 'references', 'briefs.md').split('## Fix item block')[1].match(/```json\r?\n([\s\S]+?)```/)[1];
    const items = JSON.parse(example);
    for (const field of ['id', 'sev', 'files', 'waits', 'last']) assert.ok(items.some(item => field in item), field);
    const result = runPython(BATCH_PLAN, [writeFile('briefs-items.json', example)]);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /B1: F03\(C\)/);
  });

  // R4-SKAUDIT-16: the auditor was asked for seed verdicts and unchecked areas that its return format had no place for.
  test('the auditor return format has a field for every column the registry takes from it, for each seed and for areas not checked', () => {
    const briefs = skillText('audit', 'references', 'briefs.md');
    const format = briefs.split('## Auditor brief')[1].split('```')[1].match(/\{findings: \[\{([^}]+)\}\],\s*seeds: \[\{([^}]+)\}\],\s*not_checked: \[\{([^}]+)\}\]\}/);
    assert.ok(format, 'no {findings, seeds, not_checked} object');
    for (const field of ['id', 'title', 'area', 'severity', 'location', 'evidence', 'root_cause', 'fix', 'fix_skill']) assert.match(format[1], new RegExp(`\\b${field}\\b`), field);
    for (const field of ['seed', 'result', 'evidence']) assert.match(format[2], new RegExp(`\\b${field}\\b`), field);
    for (const field of ['area', 'why']) assert.match(format[3], new RegExp(`\\b${field}\\b`), field);
  });

  // R4-SKOPT-06: the pipeline texts reran a red test once, the gate rule three times, and a green rerun cleared the branch's own bug.
  test('every text about a red test asks for 3 reruns alone, and green ones clear only a branch that does not touch the test', () => {
    const texts = {
      'gate reference': skillText('gate-and-ci-verdict', 'reference.md').match(/^Rerun any red .*$/m)[0],
      'flake-triage pipeline': skillText('flake-triage', 'SKILL.md').split('## Inside a merge pipeline')[1].split('\n## ')[0],
      'pipeline skill': skillText('worktree-item-pipeline', 'SKILL.md').match(/^4\. A red test.*$/m)[0],
      'integrator protocol': skillText('worktree-item-pipeline', 'references', 'integrator-protocol.md').match(/^5\. Red test.*$/m)[0],
    };
    if (target.id === 'claude') texts['item-pipeline.js'] = skillText('worktree-item-pipeline', 'scripts', 'item-pipeline.js').match(/^4\. Red test.*$/m)[0];
    for (const [name, text] of Object.entries(texts)) {
      assert.match(text, /\balone 3 times/i, name);
      assert.doesNotMatch(text, /alone once/i, name);
      assert.match(text, /neither the test nor (the )?code it covers/, name);
    }
    // A test the branch added is missing on main, so a run there always fails; and a red run alone is no load flake, whatever later runs say.
    for (const [name, text] of Object.entries(texts).filter(([name]) => name !== 'gate reference')) {
      assert.match(text, /A test that main does not have is not run there\b[^;:]*: [^.]*\b10 (times|runs)\b[^.]*any red alone (=|->) regression, all green (=|->) load flake \(record\)\. Any other test\b/, name);
      assert.match(text, /red on main[^=(]*\(the test itself ran and failed there\) (=|->) pre-existing/i, name);
      assert.match(text, /red only [^.;,]*, a red rerun included (=|->) regression/i, name);
      assert.match(text, /green (in|on) both and in all 3 reruns (=|->) load flake/i, name);
    }
  });

  // R4-SKAUDIT-03: every finding needs a quote as evidence, so a found secret would land in the registry and the report.
  test('the audit skill, both briefs and the severity rules keep the value of a secret out of the evidence', () => {
    const briefs = skillText('audit', 'references', 'briefs.md');
    const brief = heading => briefs.split(`## ${heading}`)[1].split('```')[1].replace(/\s+/g, ' ');
    const texts = { 'SKILL.md': skillText('audit', 'SKILL.md'), 'auditor brief': brief('Auditor brief'), 'verifier brief': brief('Verifier brief'), 'severity.md': skillText('audit', 'references', 'severity.md') };
    for (const [name, text] of Object.entries(texts)) assert.match(text, /secret or personal data[^.]*path:line[^.]*never the value/, name);
    for (const name of ['SKILL.md', 'auditor brief']) assert.match(texts[name], /fix for a secret always includes rotating it/, name);
  });

  // ---- audit 4: pair_scan.py, leftovers.mjs, the pipeline texts and lock.sh ----

  function scanFixture(name, files, ...args) {
    for (const [file, text] of Object.entries(files)) writeFile(`${name}/${file}`, text);
    return runPython(PAIR_SCAN, ['--root', path.join(testDir, name), ...args]);
  }
  const rowsOf = result => Object.fromEntries(JSON.parse(result.out).map(row => [row.key, row.kind]));

  test('pair_scan.py does not count a commented-out line, js and gd', { skip: noPython() }, () => {
    const js = scanFixture('ps4-comment-js', { 'a.ts': 'bus.emit("saved");\n  // bus.on("saved", redraw);\nconst url = "http://x"; bus.on("kept", f); bus.emit("kept");\n' }, '--preset', 'js-events', '--json');
    assert.deepEqual(rowsOf(js), { saved: 'PRODUCED-NOT-CONSUMED' }, js.out + js.err);
    const gd = scanFixture('ps4-comment-gd', { 'a.gd': 'signal died\nfunc f():\n\tdied.emit()\n\t# died.connect(on_died)\n' }, '--preset', 'godot-signals', '--json');
    assert.deepEqual(rowsOf(gd), { died: 'PRODUCED-NOT-CONSUMED' }, gd.out + gd.err);
  });

  test('pair_scan.py keeps a whole key: slashes and hyphens do not pair unrelated channels', { skip: noPython() }, () => {
    const js = scanFixture('ps4-keys-js', { 'a.ts': 'bus.emit("user/created");\nbus.on("user/deleted", f);\nbus.emit(`row:${id}`);\nbus.emit("a,b"); bus.on("a,b", f);\n' }, '--preset', 'js-events', '--json');
    assert.deepEqual(rowsOf(js), { 'user/created': 'PRODUCED-NOT-CONSUMED', 'user/deleted': 'CONSUMED-NOT-PRODUCED' }, js.out + js.err);
    const gd = scanFixture('ps4-keys-gd', { 'a.tscn': '[node name="a" groups=["npc-enemy", "boss"]]\n', 'b.gd': 'get_tree().get_nodes_in_group(&"npc-enemy")\nis_in_group("boss")\n' }, '--preset', 'godot-groups', '--json');
    assert.deepEqual(rowsOf(gd), {}, gd.out + gd.err);
  });

  test('pair_scan.py godot-signals names a signal that is declared and neither emitted nor connected', { skip: noPython() }, () => {
    const result = scanFixture('ps4-declared', { 'a.gd': 'signal unused\n' }, '--preset', 'godot-signals', '--json');
    assert.deepEqual(rowsOf(result), { unused: 'DECLARED-ONLY' }, result.out + result.err);
  });

  test('pair_scan.py knows await, typed calls and .jsx, takes no disconnect for a listener and names undeclared signals', { skip: noPython() }, () => {
    const gd = scanFixture('ps4-forms-gd', { 'a.gd': [
      'signal waited', 'signal dropped', 'func f():', '\twaited.emit()', '\tawait waited', '\tdropped.emit()', '\tdisconnect("dropped", f)',
      '\tbutton.pressed.connect(f)', '\tawait load_all()', '',
    ].join('\n') }, '--preset', 'godot-signals', '--json');
    assert.deepEqual(rowsOf(gd), { dropped: 'PRODUCED-NOT-CONSUMED', pressed: 'CONSUMED-NOT-DECLARED' }, gd.out + gd.err);
    const js = scanFixture('ps4-forms-js', { 'a.jsx': 'bus.emit<Payload>("typed");\n', 'b.mts': 'bus.on<Payload>("typed", f);\nbus.emit("cjs");\n', 'c.cjs': 'bus.on("cjs", f);\n', 'd.cts': 'bus.on("lonely", f);\n' }, '--preset', 'js-events', '--json');
    assert.deepEqual(rowsOf(js), { lonely: 'CONSUMED-NOT-PRODUCED' }, js.out + js.err);
  });

  test('pair_scan.py on Windows: test folders and skipped folders match in any letter case', { skip: noPython() || (process.platform !== 'win32' && 'letter case matters here') }, () => {
    const result = scanFixture('ps4-case', { 'a.ts': 'bus.emit("x");\n', 'Tests/a.ts': 'bus.on("x", f);\n', 'Node_Modules/b.ts': 'bus.on("x", f);\n' }, '--preset', 'js-events', '--tests', 'tests', '--json');
    assert.deepEqual(rowsOf(result), { x: 'TEST-ONLY-CONSUMER' }, result.out + result.err);
  });

  test('pair_scan.py: the regex example of the header runs as written, --help keeps its lines, a bad regex exits 2 with one line', { skip: noPython() }, () => {
    const [, produce, consume] = /--produce '([^']+)' --consume '([^']+)'/.exec(fs.readFileSync(PAIR_SCAN, 'utf8'));
    const files = { 'src/a.ts': 'emit("out");\nx.on("in", f);\n' };
    const result = scanFixture('ps4-header', files, '--produce', produce, '--consume', consume, '--json');
    assert.deepEqual(rowsOf(result), { out: 'PRODUCED-NOT-CONSUMED', in: 'CONSUMED-NOT-PRODUCED' }, result.out + result.err);
    assert.match(runPython(PAIR_SCAN, ['--help']).out, /^usage:\r?\n {2}uv run/m);
    const bad = scanFixture('ps4-header', files, '--produce', '(', '--consume', consume);
    assert.equal(bad.code, 2, bad.err);
    assert.equal(bad.err.trim().split('\n').length, 1, bad.err);
  });

  test('leftovers.mjs says how far the base is behind origin, and both numbers when it also is ahead', () => {
    const repo = makeRepo('lo4-behind');
    git(repo, 'switch', '-q', '-c', 'later');
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'on origin');
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(repo, 'switch', '-q', 'main');
    const behind = runLeftovers('--repo', repo);
    assert.match(behind.stdout, /^behind +main is 1 commit\(s\) behind origin\/main/m, behind.stdout);
    assert.doesNotMatch(behind.stdout, /main = origin\/main/);
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'local');
    const both = runLeftovers('--repo', repo);
    assert.match(both.stdout, /^unpushed +main is 1 commit\(s\) ahead/m, both.stdout);
    assert.match(both.stdout, /^behind +main is 1 commit/m, both.stdout);
  });

  test('leftovers.mjs refuses an unknown option or a port range with one line, and names a pattern whose folder is missing', () => {
    for (const args of [['--prots', '3000'], ['--ports', '3000-3010'], ['--ports', '70000']]) {
      const result = runLeftovers(...args);
      assert.equal(result.status, 2, `${args}: ${result.stdout}${result.stderr}`);
      assert.equal(result.stderr.trim().split('\n').length, 1, result.stderr);
      assert.equal(result.stdout, '');
    }
    const pattern = path.join(testDir, 'lo4-no-folder', '*.log');
    const result = runLeftovers('--logs', pattern);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes(`unknown   ${pattern}: folder does not exist`), result.stdout);
  });

  test('the pipeline texts: the reviewer repeats no passed test, the integrator fixes review problems first, new files are committed', () => {
    const skill = skillText('worktree-item-pipeline', 'SKILL.md');
    assert.doesNotMatch(skill, /re-runs the tests itself/);
    assert.doesNotMatch(fs.readFileSync(path.join(path.join(import.meta.dirname, '..', '..', 'core', 'skills'), 'worktree-item-pipeline', 'evals', 'evals.json'), 'utf8'), /re-runs tests|git -C <wt> diff -- <files>`/);
    const protocol = skillText('worktree-item-pipeline', 'references', 'integrator-protocol.md');
    assert.match(protocol, /Inputs:[^\n]*review's problem list/);
    assert.ok(protocol.indexOf('\n0. ') > 0 && protocol.indexOf('\n0. ') < protocol.indexOf('git rebase main'), 'step 0 before the rebase');
    assert.match(/\*\*Integrate\*\*[\s\S]*?\n1\. [^\n]*/.exec(skill)[0], /review's problem/);
    const recovery = skillText('worktree-item-pipeline', 'references', 'recovery.md');
    const row = recovery.split('\n').find(line => line.startsWith('| Agent says done, branch has no commits'));
    assert.match(row, /git -C <wt> add <paths>/);
    assert.match(row, /git -C <wt> add -N.*git -C <wt> diff HEAD/);
  });

  // .claude/project-profile.md is the fallback every client reads
  test('the eval files of the long-run skills name no tool or file of one client outside it', { skip: isClaude && 'Claude Code\'s own names belong in its render' }, () => {
    for (const skill of ['usage-pacing-and-stable-stop', 'session-closeout', 'program-ledger']) {
      for (const file of fs.readdirSync(path.join(SKILLS_DIR, skill), { recursive: true })) {
        const full = path.join(SKILLS_DIR, skill, file);
        if (!fs.statSync(full).isFile()) continue;
        assert.doesNotMatch(fs.readFileSync(full, 'utf8'), /get_usage|list_sessions|isRunning|CLAUDE\.md|\.claude\/(?!project-profile)/, `${skill}/${file}`);
      }
    }
  });

  function runLockScript(name, script) {
    const lockScript = forwardSlashes(path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'lock.sh'));
    const lock = path.join(testDir, name);
    const result = spawnSync(bash, ['-c', `. "${lockScript}"\nlock="${forwardSlashes(lock)}"\n${script}`], { encoding: 'utf8', timeout: LOCK_RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}`, lock };
  }

  test('lock.sh gives up at its limit when a stale lock cannot be moved away', { skip: noBash() }, () => {
    const result = runLockScript('lk4-stuck', `mkdir "$lock"; echo "${DEAD_PID} $(date +%s)" > "$lock/owner"\nmv() { return 1; }\nacquire_lock "$lock" 600 2 1 test`);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /gave up after/);
  });

  test('lock.sh releases only its own lock', { skip: noBash() }, () => {
    const foreign = runLockScript('lk4-foreign', 'acquire_lock "$lock" 600 2 1 test; echo "1234567 1" > "$lock/owner"; release_lock "$lock"');
    assert.equal(foreign.code, 0, foreign.output);
    assert.ok(fs.existsSync(path.join(foreign.lock, 'owner')), 'the other holder lost its lock');
    const own = runLockScript('lk4-own', 'acquire_lock "$lock" 600 2 1 test; release_lock "$lock"');
    assert.ok(!fs.existsSync(own.lock), own.output);
  });
});
