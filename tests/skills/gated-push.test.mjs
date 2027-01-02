// Checks gated-ship's gated-push.mjs on throwaway repos: a scratch bare remote and a work checkout, never a real remote.
// Covers the dry run, a failing check that stops before the push, the per-step timeout (whole process tree), the
// --from-log match on branch and commit, and the refusals of a wrong branch, uncommitted changes, a changed checkout,
// a log that is not a passed dry run, and a call without a check.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'skills', 'gated-ship', 'scripts', 'gated-push.mjs');
  const RUN_TIMEOUT_MS = 60000;
  const STEP_FAILED_EXIT_CODE = 1;
  // The sleeper step must start node twice and record its grandchild's pid before this limit; the script has no ready
  // signal, so the limit fits two cold node starts on a slow, loaded PC (the test always lasts the whole limit).
  const TINY_STEP_TIMEOUT_MINUTES = '0.3'; // 18 seconds
  const PASSING_STEP = 'node -e "process.exit(0)"';
  const FAILING_STEP = 'node -e "process.exit(3)"';

  let testDir;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-gated-push-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function git(cwd, ...args) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `git ${args.join(' ')} in ${cwd}: ${result.stderr}`);
    return result.stdout.trim();
  }

  // A bare origin that already has main, and a work checkout one commit ahead of it (so a push changes origin).
  function makeFixture() {
    const root = path.join(testDir, crypto.randomBytes(4).toString('hex'));
    const origin = path.join(root, 'origin.git');
    const work = path.join(root, 'work');
    fs.mkdirSync(origin, { recursive: true });
    fs.mkdirSync(work, { recursive: true });
    git(origin, 'init', '-q', '--bare', '-b', 'main');
    git(work, 'init', '-q', '-b', 'main');
    git(work, 'config', 'user.name', 'Test');
    git(work, 'config', 'user.email', 'test@example.com');
    git(work, 'config', 'core.autocrlf', 'false');
    git(work, 'remote', 'add', 'origin', origin);
    for (const name of ['first', 'second']) {
      fs.writeFileSync(path.join(work, `${name}.txt`), `${name}\n`);
      git(work, 'add', '.');
      git(work, 'commit', '-q', '-m', name);
      if (name === 'first') git(work, 'push', '-q', '-u', 'origin', 'main');
    }
    return { root, origin, work, logFile: path.join(root, 'gate.log') };
  }

  function gatedPush(fixture, args) {
    const run = spawnSync(process.execPath, [SCRIPT, '--repo', fixture.work, ...args], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    const summaryLine = (run.stdout || '').split(/\r?\n/).filter(line => line.startsWith('SUMMARY ')).pop();
    return { status: run.status, summary: summaryLine ? JSON.parse(summaryLine.slice('SUMMARY '.length)) : null, stderr: run.stderr, stdout: run.stdout };
  }

  function originHas(fixture, branch) {
    return spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: fixture.origin }).status === 0;
  }

  // a parent that has ended before the script runs (a shell shim) says nothing about who waits for the result
  test('a caller that does not answer at the start is not watched: the checks run to their end', async () => {
    const fixture = makeFixture();
    const inRoot = name => path.join(fixture.root, name);
    fs.writeFileSync(inRoot('wait-for-orphan.cjs'), [
      'const caller = process.ppid;',
      'const cell = new Int32Array(new SharedArrayBuffer(4));',
      'const isAlive = () => { try { process.kill(caller, 0); return true; } catch { return false; } };',
      'while (isAlive()) Atomics.wait(cell, 0, 0, 100);',
    ].join('\n'));
    const args = ['--require', inRoot('wait-for-orphan.cjs'), SCRIPT, '--repo', fixture.work, '--log', inRoot('out.txt'), '--step', PASSING_STEP, '--dry-run'];
    fs.writeFileSync(inRoot('launcher.mjs'), [
      'import { spawn } from "node:child_process";',
      `spawn(process.execPath, ${JSON.stringify(args)}, { detached: true, stdio: "ignore" }).unref();`,
    ].join('\n'));
    spawnSync(process.execPath, [inRoot('launcher.mjs')], { stdio: 'ignore', timeout: RUN_TIMEOUT_MS });
    const log = () => (fs.existsSync(inRoot('out.txt')) ? fs.readFileSync(inRoot('out.txt'), 'utf8') : '');
    const deadline = Date.now() + RUN_TIMEOUT_MS;
    while (!/^SUMMARY .*\}\r?\n/m.test(log())) {
      assert.ok(Date.now() < deadline, `waited too long for the SUMMARY: ${log()}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const summary = JSON.parse(/^SUMMARY (.*)$/m.exec(log())[1]);
    assert.match(summary.reason, /^dry run/, log());
    assert.equal(summary.stepsPassed, 1);
  });

  test('--dry-run runs the checks and pushes nothing', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const run = gatedPush(fixture, ['--chain', `${PASSING_STEP} && ${PASSING_STEP}`, '--dry-run']);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(run.summary.stepsPassed, 2);
    assert.equal(run.summary.pushed, false);
    assert.match(run.summary.reason, /^dry run/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // R4-SWRACE-06
  test('a dry run leaves the index alone, so another session can commit meanwhile (GIT_OPTIONAL_LOCKS=0)', () => {
    const fixture = makeFixture();
    const indexFile = path.join(fixture.work, '.git', 'index');
    const later = new Date(Date.now() + 5000);
    fs.utimesSync(path.join(fixture.work, 'first.txt'), later, later);
    const before = fs.readFileSync(indexFile);
    assert.equal(gatedPush(fixture, ['--chain', PASSING_STEP, '--dry-run']).status, 0);
    assert.deepEqual(fs.readFileSync(indexFile), before, 'the gate rewrote the index');
    git(fixture.work, 'status', '--porcelain');
    assert.notDeepEqual(fs.readFileSync(indexFile), before, 'sanity: a plain git status refreshes the index here');
  });

  test('a passing chain pushes exactly the tested commit', () => {
    const fixture = makeFixture();
    const run = gatedPush(fixture, ['--chain', PASSING_STEP]);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(run.summary.pushed, true);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.work, 'rev-parse', 'HEAD'));
  });

  test('a failing check stops before the push and later steps do not run', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const afterMarker = path.join(fixture.root, 'after.txt').replace(/\\/g, '/');
    const run = gatedPush(fixture, ['--chain', `${FAILING_STEP} && node -e "require('fs').writeFileSync('${afterMarker}','x')"`]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.pushed, false);
    assert.match(run.summary.reason, /^step failed/);
    assert.equal(fs.existsSync(afterMarker), false);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // R4-G1SCLAND-04
  test('a check with a pipe is refused before anything runs; ||, a quoted | and an escaped one are not', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    for (const checks of [
      ['--chain', `${PASSING_STEP} && ${FAILING_STEP} | tail -5`],
      ['--step', `${FAILING_STEP} 2>&1|tail -5`],
      ['--step', `${FAILING_STEP} || ${FAILING_STEP} | tail -5`],
      ['--chain', PASSING_STEP, '--e2e', `${FAILING_STEP} | tail -5`],
    ]) {
      const run = gatedPush(fixture, checks);
      assert.equal(run.status, 2, checks.join(' ') + run.stdout + run.stderr);
      assert.match(run.stderr, /a check with a pipe is refused/);
      assert.doesNotMatch(run.stdout, /^(PASS|FAIL)/m);
    }
    const escaped = process.platform === 'win32' ? 'echo a^|b' : 'node -e "console.log(\\"a|b\\")"';
    const accepted = gatedPush(fixture, ['--dry-run', '--step', `${FAILING_STEP} || ${PASSING_STEP}`, '--step', 'node -e "process.exit(1 | 1 ? 0 : 1)"', '--step', escaped]);
    assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
    assert.equal(accepted.summary.stepsPassed, 3);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('a check whose exit code can hide a failure is refused before anything runs, read as the step shell reads it', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const isCmd = process.platform === 'win32';
    const hidden = [`${FAILING_STEP} & ${PASSING_STEP}`, `${FAILING_STEP} || echo failed`, `${FAILING_STEP} ||exit 0`, `${FAILING_STEP} || (echo failed)`,
      `${FAILING_STEP} &> out.txt`, `${FAILING_STEP}\n${PASSING_STEP}`, ...(isCmd ? [`${FAILING_STEP} || rem`] : [`${FAILING_STEP}; ${PASSING_STEP}`,
        `${FAILING_STEP} || true`, `${FAILING_STEP} || :`, `${FAILING_STEP} || { echo failed; }`, `cd web; ${PASSING_STEP}`, `part=$(${FAILING_STEP}); ${PASSING_STEP}`, `if true; then ${PASSING_STEP}; fi; ${PASSING_STEP}`,
        // behind a command that cannot fail by itself stands one that can
        `export CI=1 && ${FAILING_STEP}; ${PASSING_STEP}`, `echo start && ${FAILING_STEP}; echo done`, `set -u && ${FAILING_STEP}\n${PASSING_STEP}`,
        `export part=$(exit 3); ${PASSING_STEP}`, `export part="$(exit 3)"; ${PASSING_STEP}`, `part=1&&false; ${PASSING_STEP}`, `${FAILING_STEP} || cat out.txt`])];
    for (const checks of [...hidden.map(step => ['--step', step]), ['--chain', `${PASSING_STEP} && ${hidden[0]}`], ['--chain', PASSING_STEP, '--e2e', hidden[1]]]) {
      const run = gatedPush(fixture, ['--dry-run', ...checks]);
      assert.equal(run.status, 2, checks.join(' ') + run.stdout + run.stderr);
      assert.match(run.stderr, /a check whose exit code can hide a failure is refused/, checks.join(' '));
      assert.doesNotMatch(run.stdout, /^(PASS|FAIL)/m);
    }
    const shown = [`${PASSING_STEP} && ${PASSING_STEP}`, `node -e "process.exit(0); //a;b&c||echo"`, `${PASSING_STEP} 2>&1`, `${PASSING_STEP} >&2`,
      `${PASSING_STEP} || exit 1`, `${FAILING_STEP} || ${PASSING_STEP}`, ...(isCmd ? ['echo a^&b', `${PASSING_STEP} &&^\n${PASSING_STEP}`] : [
        `node -e 'process.exit(0); //a;b'`, 'echo a\\;b', `${PASSING_STEP};`, `echo start; ${PASSING_STEP}`, `export CI=1; ${PASSING_STEP}`,
        `CI=1; ${PASSING_STEP}`, `if true; then ${PASSING_STEP}; fi`, `for part in a b; do ${PASSING_STEP}; done`, `${PASSING_STEP} || exit 1; ${PASSING_STEP}`,
        `${PASSING_STEP} || { echo failed; exit 1; }`, `${PASSING_STEP} &&\n${PASSING_STEP}`, `${PASSING_STEP} # old; new & more`,
        `echo '$(a)' "\\$(b)"; ${PASSING_STEP}`])];
    for (const step of shown) {
      const run = gatedPush(fixture, ['--dry-run', '--step', step]);
      assert.equal(run.status, 0, `${step}: ${run.stdout}${run.stderr}`);
    }
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  function isAlive(pid) {
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return error.code === 'EPERM';
    }
  }

  // On Windows below a timeout of Git Bash, where Windows has no link to the nested shell's programs (R4-SCHEAVY-04).
  function sleeperStep(sleeper) {
    if (process.platform !== 'win32') return `node "${sleeper}"`;
    const bash = path.resolve(git(testDir, '--exec-path'), '..', '..', '..', 'bin', 'bash.exe');
    return `"${bash}" -c "timeout 90 bash -c 'node ${sleeper.replaceAll('\\', '/')}; true'; true"`;
  }

  test('--step-timeout stops a hanging step, kills its whole process tree and does not push', async () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const pidFile = path.join(fixture.root, 'grandchild.pid');
    const sleeper = path.join(fixture.root, 'spawn-sleeper.mjs');
    fs.writeFileSync(sleeper, [
      'import { spawn } from "node:child_process";',
      'import fs from "node:fs";',
      'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 90000)"], { stdio: "ignore" });',
      `fs.writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));`,
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    let grandchildPid = null;
    try {
      const run = gatedPush(fixture, ['--chain', sleeperStep(sleeper), '--step-timeout', TINY_STEP_TIMEOUT_MINUTES]);
      assert.ok(fs.existsSync(pidFile), `the step never recorded its grandchild pid before the timeout: ${run.stdout}${run.stderr}`);
      grandchildPid = Number(fs.readFileSync(pidFile, 'utf8'));
      assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
      assert.match(run.summary.reason, /timed out/);
      assert.equal(run.summary.pushed, false);
      assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
      for (let attempt = 0; attempt < 20 && isAlive(grandchildPid); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      assert.equal(isAlive(grandchildPid), false, 'the step grandchild still runs after the timeout');
    } finally {
      if (grandchildPid && isAlive(grandchildPid)) process.kill(grandchildPid);
    }
  });

  // R4-SWRACE-01: a stopped task or a killed shell ends only the process it started
  for (const [title, callerReads] of [
    ['the caller ends while a step runs: the step is killed, the later steps do not start and nothing is pushed', false],
    ['the caller that read the output ends while a step prints: the step is killed and --log gets the SUMMARY', true],
  ]) test(title, async () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const inRoot = name => path.join(fixture.root, name);
    const file = name => JSON.stringify(inRoot(name));
    fs.writeFileSync(inRoot('sleeper.mjs'), `import fs from "node:fs";\nfs.writeFileSync(${file('step.pid')}, String(process.pid));\nprocess.stdout.on("error", () => {});\nsetInterval(() => console.log("tick"), 200);\nsetTimeout(() => process.exit(), 8000);\n`);
    fs.writeFileSync(inRoot('later.mjs'), `import fs from "node:fs";\nfs.writeFileSync(${file('later.txt')}, "x");\n`);
    // the launcher is the caller; detached: without it Windows ends the gate together with the launcher
    fs.writeFileSync(inRoot('launcher.mjs'), [
      'import { spawn } from "node:child_process";',
      'import fs from "node:fs";',
      `const out = ${callerReads ? '"pipe"' : `fs.openSync(${file('stdout.txt')}, "w")`};`,
      `const args = ${JSON.stringify([SCRIPT, '--repo', fixture.work, '--log', inRoot('out.txt'), '--step', `node "${inRoot('sleeper.mjs')}"`, '--step', `node "${inRoot('later.mjs')}"`])};`,
      'const gate = spawn(process.execPath, args, { detached: true, stdio: ["ignore", out, out] });',
      'for (const stream of [gate.stdout, gate.stderr]) stream?.resume();',
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    const read = name => (fs.existsSync(inRoot(name)) ? fs.readFileSync(inRoot(name), 'utf8') : '');
    const waitFor = async (condition, what) => {
      const deadline = Date.now() + RUN_TIMEOUT_MS;
      while (!condition()) {
        assert.ok(Date.now() < deadline, `waited too long for ${what}: ${read('out.txt')}`);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    };
    const launcher = spawn(process.execPath, [inRoot('launcher.mjs')], { stdio: 'ignore' });
    try {
      await waitFor(() => Number(read('step.pid')) > 0, 'the step to start');
      launcher.kill('SIGKILL');
      await waitFor(() => /^SUMMARY .*\}\r?\n/m.test(read('out.txt')), 'the SUMMARY');
    } finally {
      launcher.kill('SIGKILL');
    }
    const summary = JSON.parse(/^SUMMARY (.*)$/m.exec(read('out.txt'))[1]);
    assert.match(summary.reason, /^the program that started this gate has ended/);
    assert.equal(summary.stepsPassed, 0);
    assert.equal(summary.pushed, false);
    assert.match(read('out.txt'), /^STOPPED {2}caller ended/m);
    assert.equal(fs.existsSync(inRoot('later.txt')), false);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
    await waitFor(() => !isAlive(Number(read('step.pid'))), 'the end of the step');
  });

  // A background program that holds the step's output pipes must not make the step wait for --step-timeout.
  test('a step that leaves a background program holding its output ends with its shell, not at --step-timeout', () => {
    const fixture = makeFixture();
    const holder = path.join(fixture.root, 'leave-holder.mjs');
    fs.writeFileSync(holder, [
      'import { spawn } from "node:child_process";',
      'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit", detached: true });',
      'child.unref();',
    ].join('\n'));
    const started = Date.now();
    const run = gatedPush(fixture, ['--dry-run', '--chain', `node "${holder}"`, '--step-timeout', '0.3']);
    const seconds = (Date.now() - started) / 1000;
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.doesNotMatch(run.stdout, /TIMEOUT/);
    assert.ok(seconds < 15, `the step waited ${seconds}s for the pipes`);
  });

  // R4-SCLAND-02: every check has a shell of its own, so a cd or set in one does not reach the next.
  test('a check that only changes its own shell is refused with the --step form, which runs in that folder', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    fs.mkdirSync(path.join(fixture.work, 'web'));
    fs.writeFileSync(path.join(fixture.work, 'check.mjs'), 'process.exit(0);\n');
    fs.writeFileSync(path.join(fixture.work, 'web', 'check.mjs'), 'process.exit(5);\n');
    for (const lost of ['cd web', 'cd "a && b"', 'CD /d web', 'cd..', 'cd\\web', 'chdir web', 'pushd web', 'popd', 'set CI=1', 'set "CI=1"', 'export CI=1', 'CI=1', 'A=1 B="x y"', '. ./env.sh', 'source env.sh',
      'cd web 2>/dev/null', 'cd web >/dev/null 2>&1', 'CI=1 2>&1', 'cd web || exit 1', 'cd web >nul 2>&1 || exit /b 1', 'cd web||exit']) {
      const run = gatedPush(fixture, ['--chain', `${lost} && node check.mjs`]);
      assert.equal(run.status, 2, `${lost}: ${run.stdout}${run.stderr}`);
      // the form shown leaves "|| exit 1" out: in cmd.exe the command after it would never run
      assert.ok(run.stderr.includes(`--step "${lost.replace(/ ?\|\|.*/, '')} && <command>"`), run.stderr);
      assert.doesNotMatch(run.stdout, /^(PASS|FAIL)/m);
    }
    const inWeb = gatedPush(fixture, ['--step', 'cd web && node check.mjs']);
    assert.equal(inWeb.status, STEP_FAILED_EXIT_CODE, inWeb.stdout + inWeb.stderr);
    assert.match(inWeb.summary.reason, /^step failed: cd web && node check\.mjs/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('a check that starts like a shell change but runs a program is not refused', () => {
    const fixture = makeFixture();
    // ";" is a separator for /bin/sh, whose refusal of a hidden failure comes first there
    const semicolon = process.platform === 'win32' ? ['cd web; node check.mjs', 'cd web 2>&1; node check.mjs'] : [];
    for (const step of [...semicolon, 'cd web || node check.mjs', 'cd web || exit 1; node check.mjs', 'set-version.cmd', 'export-docs', './check.sh', 'source/build.sh', 'settings check', 'cdk synth', 'CI=1 node check.mjs']) {
      // the second check is never reached or fails: what counts is that the script went past its refusals (exit 1, not 2)
      const run = gatedPush(fixture, ['--dry-run', '--step', FAILING_STEP, '--step', step]);
      assert.equal(run.status, STEP_FAILED_EXIT_CODE, `${step}: ${run.stdout}${run.stderr}`);
    }
  });

  // R4-SCLAND-01
  test('an option the script does not know is refused before anything runs', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const marker = path.join(fixture.root, 'ran.txt').replace(/\\/g, '/');
    const chain = `node -e "require('fs').writeFileSync('${marker}','x')"`;
    for (const [option, ...value] of [['--steps', FAILING_STEP], ['--e2e-cmd', FAILING_STEP], ['--step=' + FAILING_STEP], ['--dryrun'], ['step', FAILING_STEP]]) {
      const run = gatedPush(fixture, ['--chain', chain, option, ...value]);
      assert.equal(run.status, 2, `${option}: ${run.stdout}${run.stderr}`);
      assert.ok(run.stderr.startsWith(`unknown option ${option};`), run.stderr);
    }
    assert.equal(fs.existsSync(marker), false);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('--step-timeout must be a positive number', () => {
    const fixture = makeFixture();
    const run = gatedPush(fixture, ['--chain', PASSING_STEP, '--step-timeout', '0']);
    assert.equal(run.status, 2, run.stdout + run.stderr);
  });

  test('--from-log pushes after a passed dry run of the same branch and commit', () => {
    const fixture = makeFixture();
    git(fixture.work, 'checkout', '-q', '--detach');
    const dryRun = gatedPush(fixture, ['--chain', PASSING_STEP, '--branch', 'main', '--dry-run', '--log', fixture.logFile]);
    assert.equal(dryRun.status, 0, dryRun.stdout + dryRun.stderr);
    const run = gatedPush(fixture, ['--from-log', fixture.logFile, '--branch', 'main', '--chain', PASSING_STEP]);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.work, 'rev-parse', 'HEAD'));
  });

  // R5-17
  test('--from-log refuses a dry-run log made for other checks or another remote, and pushes nothing', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const dryRun = gatedPush(fixture, ['--chain', PASSING_STEP, '--dry-run', '--log', fixture.logFile]);
    assert.equal(dryRun.status, 0, dryRun.stdout + dryRun.stderr);
    for (const otherArguments of [['--chain', `${PASSING_STEP} && ${PASSING_STEP}`], ['--chain', PASSING_STEP, '--e2e', PASSING_STEP], ['--chain', PASSING_STEP, '--remote', 'elsewhere'], []]) {
      const run = gatedPush(fixture, ['--from-log', fixture.logFile, ...otherArguments]);
      assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
      assert.match(run.summary.reason, /--from-log refused: .*other checks/);
    }
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // R5-01
  test('a failing e2e run ends the gate at once: one FAIL line, e2ePassed 0, a reason naming run 1', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const run = gatedPush(fixture, ['--chain', PASSING_STEP, '--e2e', FAILING_STEP, '--runs', '3']);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.stdout.split(/\r?\n/).filter(line => /^FAIL .*exit=3/.test(line)).length, 1, run.stdout);
    assert.equal(run.summary.e2ePassed, 0);
    assert.equal(run.summary.e2eTotal, 3);
    assert.match(run.summary.reason, /^e2e run 1\/3 failed/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // R5-02
  test('a failed step shows the end of its own output next to the FAIL line and in --log; a passing step adds nothing', () => {
    const fixture = makeFixture();
    const noisy = 'node -e "console.log(\'quiet line\'); console.error(\'BOOM happened\'); process.exit(3)"';
    const run = gatedPush(fixture, ['--chain', noisy, '--log', fixture.logFile]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.match(run.stdout, /last \d+ lines of the failed step[\s\S]*BOOM happened[\s\S]*FAIL {2}exit=3/);
    assert.match(fs.readFileSync(fixture.logFile, 'utf8'), /BOOM happened/);
    const passing = gatedPush(fixture, ['--chain', PASSING_STEP, '--dry-run']);
    assert.doesNotMatch(passing.stdout, /last \d+ lines/);
  });

  // R5-18
  test('a flag value that starts with -- is accepted unless it is exactly another flag', () => {
    const fixture = makeFixture();
    const accepted = gatedPush(fixture, ['--step', '--not-a-command']);
    assert.equal(accepted.status, STEP_FAILED_EXIT_CODE, 'the value was taken as a step, which then failed: not exit 2');
    assert.match(accepted.summary.reason, /^step failed: --not-a-command/);
    const refused = gatedPush(fixture, ['--chain', '--dry-run']);
    assert.equal(refused.status, 2, refused.stdout + refused.stderr);
  });

  // R5-03
  test('step 4 of SKILL.md names heavy.mjs for the gate call and gives the chain form with --cache', () => {
    const skill = fs.readFileSync(path.join(target.treeDir, 'skills', 'gated-ship', 'SKILL.md'), 'utf8');
    const step4 = skill.slice(skill.indexOf('4. **Run the gate**'), skill.indexOf('5. **On failure'));
    assert.match(step4, /through `heavy\.mjs`/);
    assert.match(step4, /heavy\.mjs --gate --cache -- <suite>/);
    assert.match(step4, /no `--cache` on this call/);
    assert.match(step4, /heavy\.mjs" --gate -- node "<…>\/gated-push\.mjs"/);
  });

  test('the full-suite rule and the e2e skill run their jobs through heavy.mjs --gate, and the e2e skill names PLAYWRIGHT_CORE', () => {
    // rules/tests.md is not in every client's render; the shared source is the one to check
    const rules = fs.readFileSync(new URL('../../core/rules/tests.md', import.meta.url), 'utf8');
    assert.match(rules, /through `heavy\.mjs --cache --gate`/);
    const e2e = fs.readFileSync(path.join(target.treeDir, 'skills', 'playwright-e2e', 'SKILL.md'), 'utf8');
    // the TEMP/TMP override sits inside the job (env), so heavy.mjs keeps its own locks and logs in the real temp folder
    assert.match(e2e, /heavy\.mjs" --gate -- env TEMP="<temp>\/browser-profiles" TMP="<temp>\/browser-profiles" npx playwright test/);
    assert.match(e2e, /`PLAYWRIGHT_CORE` \(or `PLAYWRIGHT_CORE_DIR`\)/);
  });

  test('--from-log refuses a dry-run log made for another branch', () => {
    const fixture = makeFixture();
    git(fixture.work, 'checkout', '-q', '--detach');
    const dryRun = gatedPush(fixture, ['--chain', PASSING_STEP, '--branch', 'main', '--dry-run', '--log', fixture.logFile]);
    assert.equal(dryRun.status, 0, dryRun.stdout + dryRun.stderr);
    const run = gatedPush(fixture, ['--from-log', fixture.logFile, '--branch', 'release', '--chain', PASSING_STEP]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.reason, '--from-log refused: the log tested branch main, this run pushes release');
    assert.equal(originHas(fixture, 'release'), false);
  });

  test('--from-log refuses a log of another commit', () => {
    const fixture = makeFixture();
    const dryRun = gatedPush(fixture, ['--chain', PASSING_STEP, '--dry-run', '--log', fixture.logFile]);
    assert.equal(dryRun.status, 0, dryRun.stdout + dryRun.stderr);
    const loggedSha = git(fixture.work, 'rev-parse', 'HEAD');
    fs.writeFileSync(path.join(fixture.work, 'third.txt'), 'third\n');
    git(fixture.work, 'add', '.');
    git(fixture.work, 'commit', '-q', '-m', 'third');
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const run = gatedPush(fixture, ['--from-log', fixture.logFile, '--chain', PASSING_STEP]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.reason, `--from-log refused: the log tested ${loggedSha}, HEAD is ${git(fixture.work, 'rev-parse', 'HEAD')}`);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // R4-SCLAND-05: the refusals below keep an untested commit from being pushed.
  test('a commit made while the checks run is not pushed: HEAD moved', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const testedSha = git(fixture.work, 'rev-parse', 'HEAD');
    const run = gatedPush(fixture, ['--chain', 'git commit -q --allow-empty -m moved']);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.stepsPassed, 1);
    assert.equal(run.summary.pushed, false);
    assert.equal(run.summary.reason, `HEAD moved from ${testedSha} to ${git(fixture.work, 'rev-parse', 'HEAD')} during the checks`);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('a check that changes a tracked file stops the push', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const run = gatedPush(fixture, ['--chain', `node -e "require('fs').writeFileSync('first.txt','changed')"`]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.stepsPassed, 1);
    assert.equal(run.summary.pushed, false);
    assert.match(run.summary.reason, /^tracked files changed during the checks:\n.*first\.txt/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('HEAD on another branch than --branch is refused before any check runs', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    git(fixture.work, 'checkout', '-q', '-b', 'feature');
    const run = gatedPush(fixture, ['--chain', PASSING_STEP, '--branch', 'main']);
    assert.equal(run.status, 2, run.stdout + run.stderr);
    assert.match(run.stderr, /HEAD is on feature, not main/);
    assert.doesNotMatch(run.stdout, /^PASS/m);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('uncommitted changes to a tracked file are refused before any check runs', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    fs.writeFileSync(path.join(fixture.work, 'first.txt'), 'changed\n');
    const run = gatedPush(fixture, ['--chain', PASSING_STEP]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.reason, 'uncommitted changes before the checks');
    assert.equal(run.summary.stepsPassed, 0);
    assert.equal(run.summary.pushed, false);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('--from-log refuses the log of a dry run whose check failed', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const dryRun = gatedPush(fixture, ['--chain', FAILING_STEP, '--dry-run', '--log', fixture.logFile]);
    assert.equal(dryRun.status, STEP_FAILED_EXIT_CODE, dryRun.stdout + dryRun.stderr);
    const run = gatedPush(fixture, ['--from-log', fixture.logFile, '--chain', FAILING_STEP]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary?.reason, '--from-log refused: the log is not a fully passed dry run');
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('--from-log refuses a log without a readable SUMMARY line of a dry run in which every step and e2e run passed', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const checks = ['--chain', PASSING_STEP, '--e2e', PASSING_STEP];
    const dryRun = gatedPush(fixture, [...checks, '--dry-run']);
    assert.equal(dryRun.status, 0, dryRun.stdout + dryRun.stderr);
    const changed = fields => `SUMMARY ${JSON.stringify({ ...dryRun.summary, ...fields })}\n`;
    const notPassed = 'the log is not a fully passed dry run';
    const cases = [
      ['PASS  exit=0  0s  a step\n', 'no SUMMARY line in the log'],
      ['SUMMARY {"testedSha":\n', 'unreadable SUMMARY line'],
      [changed({ stepsPassed: 0 }), notPassed],
      [changed({ stepsPassed: 0, stepsTotal: 0 }), notPassed],
      [changed({ e2ePassed: 0 }), notPassed],
      [changed({ reason: 'tracked files changed during the checks:\nM first.txt' }), notPassed],
      [changed({}) + changed({ stepsPassed: 0 }), notPassed], // the last SUMMARY counts
    ];
    for (const [logText, reason] of cases) {
      fs.writeFileSync(fixture.logFile, logText);
      const run = gatedPush(fixture, ['--from-log', fixture.logFile, ...checks]);
      assert.equal(run.status, STEP_FAILED_EXIT_CODE, logText + run.stdout + run.stderr);
      assert.equal(run.summary?.reason, `--from-log refused: ${reason}`, logText);
    }
    const missing = gatedPush(fixture, ['--from-log', `${fixture.logFile}.missing`, ...checks]);
    assert.equal(missing.summary?.reason, `--from-log refused: log not found: ${fixture.logFile}.missing`, missing.stderr);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('a call without any check, or with --runs below 1, is refused and pushes nothing', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    for (const [checks, message] of [
      [[], /no checks given/],
      [['--chain', ' && '], /no checks given/],
      [['--chain', PASSING_STEP, '--e2e', FAILING_STEP, '--runs', '0'], /--runs must be an integer >= 1/],
    ]) {
      const run = gatedPush(fixture, checks);
      assert.equal(run.status, 2, run.stdout + run.stderr);
      assert.match(run.stderr, message);
    }
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  // A commit that another clone pushed to origin's main, unknown to the work checkout.
  function advanceOrigin(fixture) {
    const other = path.join(fixture.root, 'other');
    git(fixture.root, 'clone', '-q', fixture.origin, other);
    git(other, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '--allow-empty', '-m', 'elsewhere');
    git(other, 'push', '-q', 'origin', 'main');
  }

  test('a step that breaks git status stops the push', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    const run = gatedPush(fixture, ['--chain', `node -e "require('fs').writeFileSync('.git/index', 'broken')"`]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.pushed, false);
    assert.match(run.summary.reason, /git status failed: /);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore);
  });

  test('a --from-log push reports the steps and e2e runs its dry run passed', () => {
    const fixture = makeFixture();
    const checks = ['--chain', PASSING_STEP, '--e2e', PASSING_STEP, '--runs', '2'];
    assert.equal(gatedPush(fixture, [...checks, '--dry-run', '--log', fixture.logFile]).status, 0);
    const run = gatedPush(fixture, [...checks, '--from-log', fixture.logFile]);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(run.summary.stepsPassed, 1);
    assert.equal(run.summary.e2ePassed, 2);
    assert.equal(run.summary.fromLog, fixture.logFile);
  });

  test('an origin that moved stops the gate before any step, naming the branch; a new branch passes', () => {
    const fixture = makeFixture();
    git(fixture.work, 'checkout', '-q', '-b', 'fresh');
    const fresh = gatedPush(fixture, ['--chain', PASSING_STEP]);
    assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
    git(fixture.work, 'checkout', '-q', 'main');
    advanceOrigin(fixture);
    const run = gatedPush(fixture, ['--chain', FAILING_STEP]);
    assert.equal(run.status, STEP_FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(run.summary.stepsPassed, 0);
    assert.match(run.summary.reason, /^origin\/main has commits that HEAD lacks/);
    assert.doesNotMatch(run.stdout, /exit=3/);
  });

  for (const [hook, expected] of [['pre-receive', 'unknown'], ['post-receive', true]]) {
    test(`a push that times out with a slow ${hook} hook is reported as ${expected}, never as not pushed`, async () => {
      const fixture = makeFixture();
      const hookFile = path.join(fixture.origin, 'hooks', hook);
      fs.writeFileSync(hookFile, '#!/bin/sh\nsleep 6\n', { mode: 0o755 });
      const run = spawnSync(process.execPath, [SCRIPT, '--repo', fixture.work, '--chain', PASSING_STEP], {
        encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, GATED_PUSH_TIMEOUT_MS: '3000' },
      });
      const summary = JSON.parse(run.stdout.split(/\r?\n/).filter(line => line.startsWith('SUMMARY ')).pop().slice('SUMMARY '.length));
      assert.equal(summary.pushed, expected, run.stdout + run.stderr);
      assert.match(summary.reason, /timed out/);
      // the hook still runs: let it end before the folder is removed
      await new Promise(resolve => setTimeout(resolve, 5000));
    });
  }

  // R234-03
  test('the landing gate example in SKILL.md is written with heavy.mjs --gate (30 minutes of waiting, first in line)', () => {
    const skill = fs.readFileSync(path.join(target.treeDir, 'skills', 'gated-ship', 'SKILL.md'), 'utf8');
    assert.match(skill, /heavy\.mjs" --gate --cache -- <suite>/);
    assert.doesNotMatch(skill, /heavy\.mjs" --cache -- <suite>/);
  });
});
