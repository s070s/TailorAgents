// Checks the overall deadline of the two CI watchers: gated-ship's ci-check.mjs and gate-and-ci-verdict's ci_watch.sh,
// ci-check's single rerun of a known flake and ci_watch's verdict on finished runs.
// A fake gh stands in for the real one (a Node script named by GH_BIN for ci-check, a shell script first on PATH for
// ci_watch), so no network or sign-in is used.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const CI_CHECK = path.join(target.treeDir, 'skills', 'gated-ship', 'scripts', 'ci-check.mjs');
  const CI_WATCH = path.join(target.treeDir, 'skills', 'gate-and-ci-verdict', 'scripts', 'ci_watch.sh');
  const TIMED_OUT_EXIT_CODE = 3;
  const TINY_TIMEOUT_MINUTES = '0.04'; // 2.4 seconds
  const FULL_SHA = 'abc1234def'.repeat(4); // ci_watch.sh asks the API, which takes only the full SHA
  const TEST_LIMIT_MS = 30000; // a watcher without a deadline would run into this and fail the test

  let scratchDir;
  let bash;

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
    scratchDir = path.join(SCRATCH_BASE, `ci-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(scratchDir, { recursive: true });
  });

  after(() => {
    fs.rmSync(scratchDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  const forwardSlashes = (text) => text.replace(/\\/g, '/');

  // Answers "run list" with one run and hangs forever on "run watch" (a queued run that never starts).
  const HANGING_GH = `
const args = process.argv.slice(2);
if (args[0] === 'run' && args[1] === 'list') {
  console.log(JSON.stringify([{ databaseId: 1, workflowName: 'ci', status: 'queued', conclusion: '' }]));
} else if (args[0] === 'run' && args[1] === 'watch') {
  setInterval(() => {}, 1000);
} else {
  console.log('{}');
}
`;

  test('ci-check.mjs ends with "CI unchecked: timed out" and exit 3 when gh run watch never finishes', () => {
    const fakeGh = path.join(scratchDir, 'hanging-gh.mjs');
    fs.writeFileSync(fakeGh, HANGING_GH);
    const result = spawnSync(process.execPath, [CI_CHECK, '--repo', 'o/r', '--sha', 'abc', '--timeout', TINY_TIMEOUT_MINUTES], {
      encoding: 'utf8', timeout: TEST_LIMIT_MS, env: { ...process.env, GH_BIN: fakeGh, CI_CHECK_WAIT_MS: '50' },
    });
    assert.equal(result.status, TIMED_OUT_EXIT_CODE, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /CI unchecked: timed out/);
  });

  // A fake gh for one finished run. <script> picks the answers: the options below are plain data written into the stub.
  // "run rerun" starts the next attempt, which ends with settings.rerunConclusion (default: the same conclusion).
  // settings.lists gives the run list of each "run list" call instead (the last one stays); a run's own conclusion then counts.
  function writeFakeGh(name, settings) {
    const file = path.join(scratchDir, `${name}.mjs`);
    const counterFile = path.join(scratchDir, `${name}.count.json`);
    fs.writeFileSync(file, `
import fs from 'node:fs';
const settings = ${JSON.stringify(settings)};
const counterFile = ${JSON.stringify(counterFile)};
const counts = fs.existsSync(counterFile) ? JSON.parse(fs.readFileSync(counterFile, 'utf8')) : {};
const args = process.argv.slice(2);
const key = args.slice(0, 2).join(' ');
counts[key] = (counts[key] ?? 0) + 1;
fs.writeFileSync(counterFile, JSON.stringify(counts));
const listed = settings.lists?.[Math.min(counts['run list'] ?? 0, settings.lists.length) - 1] ?? [];
if (key === 'run list' && settings.lists) {
  const branch = args.includes('--branch') ? args[args.indexOf('--branch') + 1] : null;
  console.log(JSON.stringify(listed.filter((run) => !branch || run.headBranch === branch)));
} else if (key === 'run list') {
  console.log(JSON.stringify([{ databaseId: 1, workflowName: 'ci', status: 'completed', conclusion: settings.conclusion, createdAt: '2020-01-01T00:00:00Z' }]));
} else if (key === 'run watch') {
  process.exit(settings.watchExit ?? 0);
} else if (key === 'run view' && args.includes('--log-failed')) {
  console.log(settings.failedLog ?? '');
} else if (key === 'run view' && args.includes('--log')) {
  console.log(settings.fullLog ?? '');
} else if (key === 'run view') {
  const unfinished = counts[key] <= (settings.unfinishedViews ?? 0);
  const reruns = counts['run rerun'] ?? 0;
  const conclusion = listed.find((run) => String(run.databaseId) === args[2])?.conclusion
    ?? (reruns ? settings.rerunConclusion ?? settings.conclusion : settings.conclusion);
  console.log(JSON.stringify({ conclusion: unfinished ? '' : conclusion, status: unfinished ? 'in_progress' : 'completed', attempt: (settings.attempt ?? 1) + reruns, jobs: settings.jobs ?? [] }));
} else {
  console.log('{}');
}
`);
    return file;
  }

  test('ci-check.mjs finds a workflow that appears only after the first run was watched', () => {
    const lint = { databaseId: 1, workflowName: 'lint', status: 'completed', conclusion: 'success', createdAt: new Date().toISOString() };
    const tests = { ...lint, databaseId: 2, workflowName: 'tests', conclusion: 'failure' };
    const lists = [[lint], [lint], [lint, tests]];
    const result = runCiCheck(writeFakeGh('late-workflow', { conclusion: 'success', lists }), [], { CI_CHECK_WAIT_MS: '10' });
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stdout, /FAIL {2}tests {2}run 2/);
  });

  // abandoning a failed gate's merge must not reset to the remote branch, which drops more than the merge
  test('step 5 of gated-ship resets to the commit before the merge, found with the log command', () => {
    const skill = fs.readFileSync(path.join(target.treeDir, 'skills', 'gated-ship', 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    assert.match(skill, /git reset --keep <merge sha>\^1/);
    assert.match(skill, /git log --merges -1/);
    assert.doesNotMatch(skill, /git reset --keep origin/);
  });

  function runCiCheck(fakeGh, extraArguments = [], extraEnvironment = {}) {
    const started = Date.now();
    const result = spawnSync(process.execPath, [CI_CHECK, '--repo', 'o/r', '--sha', 'abc', ...extraArguments], {
      encoding: 'utf8', timeout: TEST_LIMIT_MS, env: { ...process.env, GH_BIN: fakeGh, ...extraEnvironment },
    });
    const jsonStart = result.stdout.indexOf('{\n');
    return { ...result, elapsedMs: Date.now() - started, summary: jsonStart >= 0 ? JSON.parse(result.stdout.slice(jsonStart)) : null };
  }

  const rerunCount = (fakeGh) => JSON.parse(fs.readFileSync(fakeGh.replace(/\.mjs$/, '.count.json'), 'utf8'))['run rerun'] ?? 0;

  const TWO_JOBS = [
    { name: 'build', conclusion: 'success', startedAt: '2026-01-01T10:00:00Z', completedAt: '2026-01-01T10:01:30Z' },
    { name: 'smoke', conclusion: 'failure', startedAt: '2026-01-01T10:00:00Z', completedAt: '2026-01-01T10:47:00Z' },
  ];

  // R5-04 and R5-07
  test('ci-check.mjs prints each job with its seconds, takes the last summary lines, and does not wait to settle on old completed runs', () => {
    const fakeGh = writeFakeGh('durations', { conclusion: 'success', jobs: TWO_JOBS, fullLog: 'job\tstep\t2026-01-01T10:00:00.1Z suite(s): 3 passed\nnoise\njob\tstep\t2026-01-01T10:00:01.1Z suite(s): 5 passed, 0 failed' });
    const result = runCiCheck(fakeGh, ['--summary-re', 'suite\\(s\\):']);
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /job build: success 90s/);
    assert.match(result.stdout, /job smoke: failure 2820s/);
    assert.deepEqual(result.summary.results[0].jobs[0], { name: 'build', conclusion: 'success', seconds: 90 });
    assert.deepEqual(result.summary.results[0].summary, ['job\tstep\tsuite(s): 3 passed', 'job\tstep\tsuite(s): 5 passed, 0 failed']);
    assert.ok(result.elapsedMs < 8000, `the settle wait (10 s before) was skipped: ${result.elapsedMs} ms`);
  });

  // R4-G1SCLAND-05: the same commit pushed to staging first, then to main.
  const STAGING_RUN = { databaseId: 1, workflowName: 'ci', status: 'completed', conclusion: 'success', createdAt: '2020-01-01T00:00:00Z', headBranch: 'staging', event: 'push' };
  const MAIN_RUN = { ...STAGING_RUN, databaseId: 2, conclusion: 'failure', headBranch: 'main' };

  test('ci-check.mjs --branch waits for the run of that branch instead of taking an older run of the commit on another one', () => {
    const lists = [[STAGING_RUN], [STAGING_RUN, MAIN_RUN]];
    const onMain = runCiCheck(writeFakeGh('branch-main', { lists }), ['--branch', 'main'], { CI_CHECK_WAIT_MS: '20' });
    assert.equal(onMain.status, 1, `${onMain.stdout}${onMain.stderr}`);
    assert.match(onMain.stdout, /^FAIL {2}ci {2}run 2 {2}main \(push\)$/m);
    assert.deepEqual(onMain.summary.results.map((result) => [result.runId, result.branch]), [[2, 'main']]);

    const missing = runCiCheck(writeFakeGh('branch-missing', { lists: [[STAGING_RUN]] }), ['--branch', 'main'], { CI_CHECK_WAIT_MS: '20' });
    assert.equal(missing.status, 1, `${missing.stdout}${missing.stderr}`);
    assert.match(missing.stdout, /CI unchecked: no CI run found for this commit on branch main/);

    const anyBranch = runCiCheck(writeFakeGh('branch-any', { lists }), [], { CI_CHECK_WAIT_MS: '20' });
    assert.equal(anyBranch.status, 0, `${anyBranch.stdout}${anyBranch.stderr}`);
    assert.match(anyBranch.stdout, /^PASS {2}ci {2}run 1 {2}staging \(push\)$/m);
  });

  test('ci-check.mjs refuses an empty --branch, and step 6 of SKILL.md passes the pushed branch', () => {
    assert.equal(runCiCheck(writeFakeGh('branch-empty', { conclusion: 'success' }), ['--branch', '']).status, 2);
    const skill = fs.readFileSync(path.join(target.treeDir, 'skills', 'gated-ship', 'SKILL.md'), 'utf8');
    assert.match(skill, /ci-check\.mjs" --repo <owner\/name> --sha <testedSha> --branch <branch> /);
  });

  // R4-SKGATE-14: a workflow whose jobs are all left out by an "if:" ends as skipped; that is no failure, and no proof either.
  test('ci-check.mjs names a skipped or neutral run without failing the commit, but does not pass on such runs alone', () => {
    const others = [{ ...STAGING_RUN, databaseId: 2, workflowName: 'docs', conclusion: 'skipped' }, { ...STAGING_RUN, databaseId: 3, workflowName: 'scan', conclusion: 'neutral' }];
    const green = runCiCheck(writeFakeGh('skipped-green', { lists: [[STAGING_RUN, ...others]] }));
    assert.equal(green.status, 0, `${green.stdout}${green.stderr}`);
    assert.match(green.stdout, /^SKIPPED {2}docs {2}run 2 .*\nSKIPPED {2}scan {2}run 3 /m);
    assert.deepEqual([green.summary.passed, green.summary.total, green.summary.skipped], [1, 1, ['docs', 'scan']]);
    assert.equal(green.summary.results[1].logTail, undefined, 'no failure log of a skipped run');

    const only = runCiCheck(writeFakeGh('skipped-only', { lists: [others] }));
    assert.equal(only.status, 1, `${only.stdout}${only.stderr}`);
    assert.match(only.summary.note, /^CI unchecked: every run was skipped/);

    const red = runCiCheck(writeFakeGh('skipped-red', { lists: [[...others, { ...MAIN_RUN, databaseId: 4 }]] }));
    assert.equal(red.status, 1, `${red.stdout}${red.stderr}`);
    assert.match(red.stdout, /^FAIL {2}ci {2}run 4 /m);
  });

  // R4-G1SCLAND-07: GitHub finds the runs of a commit by its full id only
  test('ci-check.mjs asks for the full commit id when it finds no run for a short one, and step 6 of SKILL.md names land.mjs\'s field with it', () => {
    const noRuns = (name, sha) => {
      const result = spawnSync(process.execPath, [CI_CHECK, '--repo', 'o/r', '--sha', sha], {
        encoding: 'utf8', timeout: TEST_LIMIT_MS, env: { ...process.env, GH_BIN: writeFakeGh(name, { lists: [[]] }), CI_CHECK_WAIT_MS: '20' },
      });
      assert.equal(result.status, 1, `${result.stdout}${result.stderr}`);
      return JSON.parse(result.stdout).note;
    };
    assert.match(noRuns('short-id', 'abc1234'), /^CI unchecked: no CI run found for this commit; give the full commit id/);
    assert.equal(noRuns('full-id', 'a'.repeat(40)), 'CI unchecked: no CI run found for this commit');
    assert.match(fs.readFileSync(path.join(target.treeDir, 'skills', 'gated-ship', 'SKILL.md'), 'utf8'), /mergeShaFull/);
  });

  // R5-06
  test('ci-check.mjs watches again when gh run watch returns while the run is still going', () => {
    const fakeGh = writeFakeGh('early-watch', { conclusion: 'success', watchExit: 1, unfinishedViews: 1 });
    const result = runCiCheck(fakeGh, [], { CI_CHECK_WAIT_MS: '20' });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /^PASS /m);
  });

  // R5-05
  test('ci-check.mjs keeps the LAST error lines of a failed run, without timestamps and cut at 300 characters', () => {
    const noise = Array.from({ length: 40 }, (_, index) => `job\tstep\t2026-01-01T10:00:${String(index).padStart(2, '0')}.0Z error: noise ${index} ${'x'.repeat(400)}`);
    const failedLog = [...noise, 'job\tstep\t2026-01-01T10:59:59.0Z AssertionError: expected 1 to equal 2'].join('\n');
    const fakeGh = writeFakeGh('tail', { conclusion: 'failure', failedLog, jobs: TWO_JOBS });
    const result = runCiCheck(fakeGh);
    assert.equal(result.status, 1, `${result.stdout}${result.stderr}`);
    const tail = result.summary.results[0].logTail;
    assert.equal(tail.length, 25);
    assert.match(tail.at(-1), /AssertionError: expected 1 to equal 2$/);
    assert.ok(tail.every((line) => line.length <= 300 && !/\d{4}-\d\d-\d\dT/.test(line)), 'every line is short and has no timestamp');
    assert.deepEqual(result.summary.results[0].failedJobs, ['smoke']);
  });

  // R4-SCLAND-05: a known flake gets one rerun, and only on the first attempt.
  const FLAKY_FAILURE = { conclusion: 'failure', failedLog: 'job\tstep\tError: socket hang up' };
  const FLAKY_ARGUMENTS = ['--flaky', 'socket hang up'];

  test('ci-check.mjs reruns a run that failed with a known flake once and takes the result of the rerun', () => {
    const passing = writeFakeGh('flake-then-pass', { ...FLAKY_FAILURE, rerunConclusion: 'success' });
    const passed = runCiCheck(passing, FLAKY_ARGUMENTS, { CI_CHECK_WAIT_MS: '20' });
    assert.equal(passed.status, 0, `${passed.stdout}${passed.stderr}`);
    assert.match(passed.stdout, /^PASS .*retried once: known flake/m);
    const [result] = passed.summary.results;
    assert.deepEqual([result.retried, result.attempt, result.conclusion, result.flakyMatch], [true, 2, 'success', 'socket hang up']);
    assert.equal(rerunCount(passing), 1);

    const failing = writeFakeGh('flake-twice', FLAKY_FAILURE);
    const failed = runCiCheck(failing, FLAKY_ARGUMENTS, { CI_CHECK_WAIT_MS: '20' });
    assert.equal(failed.status, 1, `${failed.stdout}${failed.stderr}`);
    assert.deepEqual([failed.summary.results[0].retried, failed.summary.results[0].conclusion], [true, 'failure']);
    assert.equal(rerunCount(failing), 1, 'the same flake again gets no second rerun');
  });

  test('ci-check.mjs starts no rerun on attempt 2 or later, with --no-rerun, or for a failure no --flaky pattern matches', () => {
    for (const [name, settings, extraArguments, note] of [
      ['flake-attempt-2', { ...FLAKY_FAILURE, attempt: 2 }, FLAKY_ARGUMENTS, /attempt 2 is already a retry/],
      ['flake-no-rerun', FLAKY_FAILURE, [...FLAKY_ARGUMENTS, '--no-rerun'], null],
      ['no-flake', FLAKY_FAILURE, ['--flaky', 'another error'], null],
    ]) {
      const fakeGh = writeFakeGh(name, { ...settings, rerunConclusion: 'success' });
      const run = runCiCheck(fakeGh, extraArguments, { CI_CHECK_WAIT_MS: '20' });
      assert.equal(run.status, 1, `${name}: ${run.stdout}${run.stderr}`);
      assert.equal(rerunCount(fakeGh), 0, name);
      const [result] = run.summary.results;
      assert.deepEqual([result.retried, result.conclusion], [false, 'failure'], name);
      if (note) assert.match(result.note, note);
    }
  });

  // R5-18
  test('ci-check.mjs accepts a flag value that starts with -- and refuses a value that is another flag', () => {
    const fakeGh = writeFakeGh('flag-values', { conclusion: 'success' });
    assert.equal(runCiCheck(fakeGh, ['--flaky', '--foo']).status, 0);
    assert.equal(runCiCheck(fakeGh, ['--flaky', '--no-rerun']).status, 2);
  });

  // R4-SCLAND-01
  test('ci-check.mjs refuses an option it does not know before it asks gh anything', () => {
    for (const [option, ...value] of [['--no_rerun'], ['--no_rerun', 'x'], ['--flakey', 'x'], ['--branch=main'], ['no-rerun']]) {
      const fakeGh = writeFakeGh(`unknown-${crypto.randomBytes(4).toString('hex')}`, { conclusion: 'success' });
      const run = runCiCheck(fakeGh, [option, ...value]);
      assert.equal(run.status, 2, `${option}: ${run.stdout}${run.stderr}`);
      assert.ok(run.stderr.startsWith(`unknown option ${option};`), run.stderr);
      assert.equal(fs.existsSync(fakeGh.replace(/\.mjs$/, '.count.json')), false, `${option}: gh was asked`);
    }
  });

  test('ci-check.mjs rejects a --timeout that is not a positive number', () => {
    const result = spawnSync(process.execPath, [CI_CHECK, '--repo', 'o/r', '--sha', 'abc', '--timeout', 'soon'], { encoding: 'utf8', timeout: TEST_LIMIT_MS });
    assert.equal(result.status, 2);
  });

  test('ci_watch.sh ends with "CI UNCHECKED: timed out" and exit 3 when the run stays queued', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const shimDir = path.join(scratchDir, 'shim');
    fs.mkdirSync(shimDir, { recursive: true });
    // "gh auth status" succeeds; "gh api" lists one queued run as tab-separated id, name, status, conclusion, created_at.
    const fakeGh = '#!/usr/bin/env bash\nif [ "$1" = api ]; then printf \'1\\tci\\tqueued\\t-\\t2026-01-01\\n\'; fi\nexit 0\n';
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    const result = spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', '600', '2'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
    assert.equal(result.status, TIMED_OUT_EXIT_CODE, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /CI UNCHECKED: timed out/);
  });

  test('ci_watch.sh reports a failed gh api call as GH_API_FAILED (exit 2), not as "no run", and asks for 100 runs', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const shimDir = path.join(scratchDir, 'shim-api-fail');
    fs.mkdirSync(shimDir, { recursive: true });
    const argumentLog = forwardSlashes(path.join(scratchDir, 'api-args.txt'));
    const fakeGh = `#!/usr/bin/env bash\nif [ "$1" = api ]; then echo "$2" >> "${argumentLog}"; echo "HTTP 502 bad gateway" >&2; exit 1; fi\nexit 0\n`;
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    const result = spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', '600', '60'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
    assert.equal(result.status, 2, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /GH_API_FAILED/);
    assert.match(result.stdout, /502/);
    assert.doesNotMatch(result.stdout, /no run for/);
    assert.match(fs.readFileSync(path.join(scratchDir, 'api-args.txt'), 'utf8'), /per_page=100/);
  });

  // Fake gh that lists the named runs as completed; a run is [workflow name, conclusion].
  function runWatchWithRuns(name, runs, appearSeconds = '600') {
    const shimDir = path.join(scratchDir, name);
    fs.mkdirSync(shimDir, { recursive: true });
    const rows = runs.map(([workflow, conclusion], index) => `printf '${index + 1}\\t${workflow}\\tcompleted\\t${conclusion}\\t2026-01-01\\n'`);
    const fakeGh = ['#!/usr/bin/env bash', 'case "$1 $2" in "api "*actions/runs?head_sha*)', ...rows, '  ;;', 'esac', 'exit 0', ''].join('\n');
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    return spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', appearSeconds, '60'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
  }

  test('ci_watch.sh exits 0 when every run succeeded, 1 when any run failed or was cancelled, 2 when no run appears', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    for (const [name, runs, code] of [
      ['shim-runs-green', [['ci', 'success'], ['lint', 'success']], 0],
      ['shim-runs-failed-first', [['ci', 'failure'], ['lint', 'success']], 1],
      ['shim-runs-failed-last', [['ci', 'success'], ['lint', 'failure']], 1],
      ['shim-runs-cancelled', [['ci', 'cancelled']], 1],
      // R4-SKGATE-14: a skipped or neutral run is no failure, and no proof either.
      ['shim-runs-skipped', [['ci', 'success'], ['docs', 'skipped'], ['scan', 'neutral']], 0],
      ['shim-runs-skipped-red', [['docs', 'skipped'], ['ci', 'failure']], 1],
      ['shim-runs-only-skipped', [['docs', 'skipped']], 2],
    ]) {
      const result = runWatchWithRuns(name, runs);
      assert.equal(result.status, code, `${name}: ${result.stdout}${result.stderr}`);
      for (const [workflow, conclusion] of runs) assert.ok(result.stdout.includes(`'${workflow}' conclusion=${conclusion}`), `${name}: ${result.stdout}`);
      const lastLine = result.stdout.trimEnd().split('\n').at(-1);
      for (const [workflow, conclusion] of runs) assert.equal(lastLine.includes(`'${workflow}' (${conclusion})`), ['skipped', 'neutral'].includes(conclusion), `${name}: ${lastLine}`);
    }
    const none = runWatchWithRuns('shim-runs-none', [], '0');
    assert.equal(none.status, 2, `${none.stdout}${none.stderr}`);
    assert.match(none.stdout, /^no run for abc1234/m);
  });

  // R4-SKGATE-12: git rev-parse prints an unknown name back, so the id stood twice in the request, with a line break.
  test('ci_watch.sh asks for the full SHA when the folder does not know a short one, and takes a full one as given', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const shimDir = path.join(scratchDir, 'shim-sha');
    const repo = path.join(scratchDir, 'sha-repo');
    fs.mkdirSync(shimDir);
    const argumentLog = path.join(shimDir, 'args.txt');
    const fakeGh = `#!/usr/bin/env bash\nif [ "$1" = api ]; then echo "$2" >> "${forwardSlashes(argumentLog)}"; case "$2" in *head_sha*) printf '1\\tci\\tcompleted\\tsuccess\\t2026-01-01\\n';; esac; fi\nexit 0\n`;
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    const git = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'init.defaultBranch=main', ...args], { encoding: 'utf8' }).stdout.trim();
    git('init', '-q', repo);
    git('-C', repo, 'commit', '-q', '--allow-empty', '-m', 'one');
    const head = git('-C', repo, 'rev-parse', 'HEAD');
    assert.match(head, /^[0-9a-f]{40}$/);
    const watch = (sha) => {
      fs.rmSync(argumentLog, { force: true });
      const result = spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', sha, '1', '5', '10'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: repo });
      return { ...result, requests: fs.existsSync(argumentLog) ? fs.readFileSync(argumentLog, 'utf8') : '' };
    };
    const unknown = watch('abc1234');
    assert.equal(unknown.status, 2, `${unknown.stdout}${unknown.stderr}`);
    assert.match(unknown.stdout, /^.*abc1234.*full SHA.*CI UNCHECKED\n$/);
    assert.equal(unknown.requests, '');
    for (const [given, asked] of [[head.slice(0, 7), head], [FULL_SHA, FULL_SHA]]) {
      const known = watch(given);
      assert.equal(known.status, 0, `${given}: ${known.stdout}${known.stderr}`);
      assert.ok(known.requests.startsWith(`repos/o/r/actions/runs?head_sha=${asked}&per_page=100\n`), known.requests);
    }
  });

  // R4-SKGATE-13: several workflows on one push appear one by one.
  test('ci_watch.sh looks at the run list again while the newest finished run is young, and judges a workflow that appears late', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const watchLists = (name, createdAt, laterRows) => {
      const shimDir = path.join(scratchDir, name);
      fs.mkdirSync(shimDir);
      const counter = forwardSlashes(path.join(shimDir, 'count.txt'));
      const fakeGh = [
        '#!/usr/bin/env bash',
        'case "$1 $2" in "api "*actions/runs?head_sha*)',
        `  n=$(cat "${counter}" 2>/dev/null || echo 0); echo $((n+1)) > "${counter}"`,
        `  printf '1\\tlint\\tcompleted\\tsuccess\\t${createdAt}\\n'`,
        ...laterRows.map((row, index) => `  [ "$n" -gt ${index} ] && printf '%s\\t${createdAt}\\n' $'${row}'`),
        '  ;;', 'esac', 'exit 0', ''].join('\n');
      fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
      const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
      const result = spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', '600', '60'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
      return { ...result, looks: Number(fs.readFileSync(path.join(shimDir, 'count.txt'), 'utf8')) };
    };
    // An hour ahead: a slow PC does not make the run old during the test.
    const justNow = new Date(Date.now() + 3600_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const late = watchLists('shim-late', justNow, ['2\\ttest\\tcompleted\\tfailure', '3\\tdeploy\\tcompleted\\tsuccess']);
    assert.equal(late.status, 1, `${late.stdout}${late.stderr}`);
    assert.match(late.stdout, /RUN 2 'test' conclusion=failure\nRUN 3 'deploy'/);
    assert.equal(late.looks, 4, 'until the list stops growing');
    const alone = watchLists('shim-alone', justNow, []);
    assert.deepEqual([alone.status, alone.looks], [0, 2], `${alone.stdout}${alone.stderr}`);
    const old = watchLists('shim-old', '2026-01-01T00:00:00Z', ['2\\ttest\\tcompleted\\tfailure']);
    assert.deepEqual([old.status, old.looks], [0, 1], `${old.stdout}${old.stderr}`);
  });

  // Fake gh whose api call fails the first <failures> times (counted in a file), then lists one completed run.
  function runWatchWithFailingApi(name, failures) {
    const shimDir = path.join(scratchDir, name);
    fs.mkdirSync(shimDir, { recursive: true });
    const counter = forwardSlashes(path.join(shimDir, 'count.txt'));
    const fakeGh = `#!/usr/bin/env bash\nif [ "$1" = api ]; then\n  case "$2" in\n    *actions/runs?head_sha*)\n      n=$(cat "${counter}" 2>/dev/null || echo 0); echo $((n+1)) > "${counter}"\n      if [ "$n" -lt ${failures} ]; then echo "HTTP 502" >&2; exit 1; fi\n      printf '1\\tci\\tcompleted\\tsuccess\\t2026-01-01\\n';;\n  esac\nfi\nexit 0\n`;
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    return spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', '600', '60'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
  }

  test('ci_watch.sh gives up with GH_API_FAILED after 3 failed gh api calls in a row', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const result = runWatchWithFailingApi('shim-fail-3', 3);
    assert.equal(result.status, 2, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /GH_API_FAILED/);
  });

  // R5-10: one progress line per status change, and a log that cannot be fetched is said, not hidden.
  test('ci_watch.sh prints a progress line only when a status changes and says when a job log was not fetched', { skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const shimDir = path.join(scratchDir, 'shim-quiet');
    fs.mkdirSync(shimDir, { recursive: true });
    const counter = forwardSlashes(path.join(shimDir, 'count.txt'));
    const fakeGh = [
      '#!/usr/bin/env bash',
      'if [ "$1" = api ]; then',
      '  case "$2" in',
      '    *actions/runs?head_sha*)',
      `      n=$(cat "${counter}" 2>/dev/null || echo 0); echo $((n+1)) > "${counter}"`,
      '      if [ "$n" -lt 3 ]; then printf \'1\\tci\\tqueued\\t-\\t2026-01-01\\n\'; else printf \'1\\tci\\tcompleted\\tsuccess\\t2026-01-01\\n\'; fi;;',
      '    */jobs) case "$*" in *select*) echo 7;; *) echo "  JOB b: success";; esac;;',
      '  esac',
      '  exit 0',
      'fi',
      'if [ "$1" = run ]; then exit 1; fi',
      'exit 0',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(shimDir, 'gh'), fakeGh, { mode: 0o755 });
    const environment = { ...process.env, PATH: `${shimDir}${path.delimiter}${process.env.PATH}`, CI_SUMMARY_RE: 'suite' };
    const result = spawnSync(bash, [forwardSlashes(CI_WATCH), 'o/r', FULL_SHA, '1', '600', '60'], { encoding: 'utf8', timeout: TEST_LIMIT_MS, env: environment, cwd: scratchDir });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
    assert.equal(result.stdout.split('\n').filter((line) => /ci=queued/.test(line)).length, 1, result.stdout);
    assert.match(result.stdout, /LOG summary log not fetched for job 7/);
  });

  test('ci_watch.sh keeps going after one failed gh api call',{ skip: bash ? false : 'Git Bash was not found next to git' }, () => {
    const result = runWatchWithFailingApi('shim-fail-1', 1);
    assert.doesNotMatch(result.stdout, /GH_API_FAILED/);
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });
});
