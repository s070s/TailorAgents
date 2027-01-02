// Checks which processes hooks/cc/sweep.js stops or reports, the prompt notice of user-prompt-submit.js,
// and the throttle of the sweep's --quick mode. It runs dry (AGENT_SWEEP_DRY) on a fixed Windows process list
// (AGENT_SWEEP_STATE_FILE) and Git Bash process table (AGENT_SWEEP_MSYS_FILE) with TEMP in a scratch folder, so no
// real process is stopped and no real temp folder is touched. It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SWEEP = path.join(target.treeDir, 'hooks', 'cc', 'sweep.js');
  const USER_PROMPT_SUBMIT = path.join(target.treeDir, 'hooks', 'cc', 'user-prompt-submit.js');
  const RUN_TIMEOUT_MS = 30000;
  const MINUTE_MS = 60 * 1000;
  const MISSING_PARENT = 999991;
  const GIT_TOOLS = 'C:\\Program Files\\Git\\usr\\bin';
  const MSYS_INIT = 1;
  const DEAD_LEADER = 50;
  const STOP_WAIT_MS = 3000;
  // as the npm shim on Windows starts the Playwright MCP server: backslashes all the way
  const MCP_SHIM_LINE = '"node" "C:\\Users\\me\\AppData\\Local\\npm-cache\\_npx\\x\\node_modules\\.bin\\\\..\\@playwright\\mcp\\cli.js"';

  let testDir;
  let stateFile;
  let msysFile;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(path.join(testDir, target.tempName), { recursive: true });
    stateFile = path.join(testDir, 'state.json');
    msysFile = path.join(testDir, 'msys.txt');
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function clientTempFile(name) {
    return path.join(testDir, target.tempName, name);
  }

  function testEnvironment() {
    return {
      ...process.env,
      TEMP: testDir,
      TMP: testDir,
      AGENT_SWEEP_DRY: '1',
      AGENT_SWEEP_NO_CHILD: '1',
      AGENT_SWEEP_STATE_FILE: stateFile,
      AGENT_SWEEP_MSYS_FILE: msysFile,
    };
  }

  function runHook(script, args, input = {}) {
    return spawnSync(process.execPath, [script, ...args], { input: JSON.stringify(input), env: testEnvironment(), encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  // procs: Windows processes; msysRows: [gitBashPid, windowsPid, parentPid, sessionPid, ignoredSignalsHex?] of Git
  // Bash's table (an ignored-signals mask ending in 1 = started with nohup)
  function writeState(procs, msysRows = []) {
    fs.writeFileSync(stateFile, JSON.stringify({ procs, cpu: 5, freeKB: 1 }));
    fs.writeFileSync(msysFile, msysRows.map(row => row.join(' ')).join('\n'));
  }

  function processInfo(id, parentId, name, ageMs, extra = {}) {
    return { i: id, pp: parentId, n: name, p: `C:\\x\\${name}`, c: name, t: Date.now() - ageMs, k: 0, ...extra };
  }

  function gitTool(id, name, ageMs, extra = {}) {
    return processInfo(id, MISSING_PARENT, name, ageMs, { p: `${GIT_TOOLS}\\${name}`, ...extra });
  }

  const busyFor = ageMs => ({ k: Math.round(ageMs * 0.9) });

  function stoppedIds(stdout) {
    return [...stdout.matchAll(/would stop (\d+)/g)].map(match => Number(match[1])).sort((left, right) => left - right);
  }

  function resetReports() {
    fs.rmSync(clientTempFile('busy-orphans.json'), { force: true });
    fs.rmSync(clientTempFile('busy-orphans.seen'), { force: true });
  }

  test('sweep: stops an orphaned Git find.exe, never Windows\' own or another find, nor one with a live parent', () => {
    resetReports();
    const systemFind = { p: 'C:\\Windows\\System32\\find.exe' };
    writeState([
      processInfo(200, MISSING_PARENT, 'bash.exe', 120 * MINUTE_MS),
      processInfo(101, MISSING_PARENT, 'find.exe', MINUTE_MS, systemFind),
      processInfo(102, 200, 'find.exe', 90 * MINUTE_MS, systemFind),
      processInfo(103, MISSING_PARENT, 'find.exe', MINUTE_MS),
      processInfo(104, MISSING_PARENT, 'notepad.exe', 90 * MINUTE_MS),
      // its launcher 201 started after it: the PID was reused, so this Git find is an orphan
      processInfo(201, MISSING_PARENT, 'bash.exe', 0),
      gitTool(105, 'find.exe', MINUTE_MS, { pp: 201 }),
      // Windows' own find started from a killed Git Bash shell: it has a Git Bash process entry but is not Git's
      processInfo(106, MISSING_PARENT, 'find.exe', MINUTE_MS, systemFind),
    ], [[40, 105, MSYS_INIT, 40], [41, 106, MSYS_INIT, 41]]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [105]);
  });

  test('sweep: stops an orphaned lighthouse of this client (its own browser-profiles), only reports any other', () => {
    resetReports();
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe' };
    const lighthouse = 'node C:\\x\\node_modules\\lighthouse\\cli\\index.js https://a.test';
    const ownProfiles = clientTempFile('browser-profiles');
    writeState([
      processInfo(601, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: lighthouse }),
      processInfo(602, 601, 'chrome.exe', MINUTE_MS, { c: `chrome.exe --user-data-dir=${ownProfiles}\\lighthouse.1 --remote-debugging-port=9222` }),
      processInfo(603, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: `${lighthouse} --chrome-flags=--user-data-dir=${ownProfiles.replace(/\\/g, '/')}/lh` }),
      processInfo(604, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: lighthouse }),
      // another agent client's lighthouse, run in that client's own browser-profiles
      processInfo(605, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: `${lighthouse} --chrome-flags=--user-data-dir=${path.join(testDir, 'other-client', 'browser-profiles', 'lh')}` }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [601, 603]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [604, 605]);
  });

  test('sweep: a client stops only its own browsers; another client\'s, or one with its profile in %TEMP% itself, is reported', () => {
    resetReports();
    const chrome = { p: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' };
    const ownProfile = clientTempFile(path.join('browser-profiles', 'pw-1'));
    const otherClientProfile = path.join(testDir, 'other-client', 'browser-profiles', 'pw-2');
    // a sibling folder whose name only starts like this client's temp folder
    const lookAlikeProfile = path.join(testDir, `${target.tempName}-x`, 'pw-3');
    const tempRootProfile = path.join(testDir, 'playwright_chromiumdev_profile-abc');
    writeState([
      processInfo(701, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: `chrome.exe --headless --user-data-dir="${ownProfile}" --remote-debugging-pipe` }),
      processInfo(702, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: `chrome.exe --user-data-dir=${ownProfile.replace(/\\/g, '/')}/../pw-4 --no-first-run` }),
      processInfo(703, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: `chrome.exe --headless --user-data-dir="${otherClientProfile}"` }),
      processInfo(704, MISSING_PARENT, 'msedge.exe', MINUTE_MS, { ...chrome, c: `msedge.exe --user-data-dir=${tempRootProfile}` }),
      processInfo(705, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: `chrome.exe --headless --user-data-dir=${lookAlikeProfile}` }),
      processInfo(706, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: 'chrome.exe --headless' }),
      // the user's own browser, started by a launcher that has exited: neither stopped nor reported
      processInfo(707, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { ...chrome, c: 'chrome.exe --profile-directory=Default' }),
      // this client's browser whose parent still runs
      processInfo(300, 1, 'node.exe', 2 * MINUTE_MS),
      processInfo(708, 300, 'chrome.exe', MINUTE_MS, { ...chrome, c: `chrome.exe --headless --user-data-dir="${ownProfile}"` }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [701, 702]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [703, 704, 705, 706]);
    for (const entry of queued) assert.match(entry, /test browser not of this agent client/);
  });

  test('sweep: deletes only this client\'s stale profile folders and counts the ones in %TEMP% itself', () => {
    resetReports();
    const twoHoursAgo = new Date(Date.now() - 120 * MINUTE_MS);
    const ownStale = clientTempFile(path.join('browser-profiles', 'lighthouse.stale-1'));
    const ownPersistent = clientTempFile(path.join('browser-profiles', 'persistent'));
    const tempRootStale = path.join(testDir, 'playwright_chromiumdev_profile-old');
    for (const folder of [ownStale, ownPersistent, tempRootStale]) {
      fs.mkdirSync(folder, { recursive: true });
      fs.utimesSync(folder, twoHoursAgo, twoHoursAgo);
    }
    writeState([]);
    const result = runHook(SWEEP, ['--report']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /profiles deleted 1, 1 old in %TEMP% itself left alone \(no known owner\)/);
    assert.doesNotMatch(result.stdout, /still locked/, 'a zero count is not shown');
    assert.deepEqual([ownStale, ownPersistent, tempRootStale].map(folder => fs.existsSync(folder)), [false, true, true]);
    fs.rmSync(tempRootStale, { recursive: true, force: true });
  });

  test('sweep: keeps the profile of a running browser whose command line spells the temp folder differently', () => {
    const realTemp = path.join(testDir, 'real-temp');
    const linkedTemp = path.join(testDir, 'linked-temp');
    const profile = path.join(realTemp, target.tempName, 'browser-profiles', 'playwright_chromiumdev_profile-live');
    fs.mkdirSync(profile, { recursive: true });
    fs.symlinkSync(realTemp, linkedTemp, 'junction');
    const twoHoursAgo = new Date(Date.now() - 120 * MINUTE_MS);
    fs.utimesSync(profile, twoHoursAgo, twoHoursAgo);
    writeState([
      processInfo(940, 1, 'claude.exe', 90 * MINUTE_MS),
      processInfo(941, 940, 'chrome.exe', MINUTE_MS, { c: `chrome.exe --headless --user-data-dir="${profile}" about:blank` }),
    ]);
    const result = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), TEMP: linkedTemp, TMP: linkedTemp }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(profile), result.stdout);
  });

  test('sweep: a folder that is no browser profile goes after a day without a change, a profile after an hour', () => {
    const inProfiles = name => clientTempFile(path.join('browser-profiles', name));
    const artifacts = inProfiles('playwright-artifacts-B');
    const written = inProfiles('playwright_chromiumdev_profile-written');
    const named = inProfiles('playwright_chromiumdev_profile-A');
    // every entry, then the folder itself, last changed that long ago
    const age = (folder, hours) => {
      const time = new Date(Date.now() - hours * 60 * MINUTE_MS);
      for (const name of fs.readdirSync(folder)) fs.utimesSync(path.join(folder, name), time, time);
      fs.utimesSync(folder, time, time);
    };
    for (const folder of [artifacts, written, named]) {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'video.webm'), 'x');
      age(folder, 2);
    }
    // a file still written into leaves its folder's time alone
    fs.utimesSync(path.join(written, 'video.webm'), new Date(), new Date());
    writeState([
      processInfo(950, 1, 'claude.exe', 90 * MINUTE_MS),
      processInfo(951, 950, 'chrome.exe', MINUTE_MS, { c: `chrome.exe --headless --user-data-dir=${named}` }),
    ]);
    assert.equal(runHook(SWEEP, ['--report']).status, 0);
    assert.deepEqual([artifacts, written, named].map(folder => fs.existsSync(folder)), [true, true, true]);
    age(artifacts, 25);
    age(named, 25);
    writeState([]);
    assert.equal(runHook(SWEEP, ['--report']).status, 0);
    assert.deepEqual([artifacts, written, named].map(folder => fs.existsSync(folder)), [false, true, false]);
    fs.rmSync(written, { recursive: true, force: true });
  });

  // A preload for the sweep in which every profile folder is locked and time is a clock of its own: reading the process
  // list takes queryMs, and a rmSync of a profile folder fails after the waits Node makes (retryDelay x the attempt's
  // number, after the last attempt too). At the end it writes the ms the run took and the folders it tried to delete.
  function lockedProfilesPreload(queryMs, resultFile) {
    const preload = path.join(testDir, 'locked-profiles.cjs');
    fs.writeFileSync(preload, `
      const fs = require('fs');
      const realNow = Date.now;
      const start = realNow() - process.uptime() * 1000;
      let passedMs = 0;
      let tried = 0;
      Date.now = () => realNow() + passedMs;
      const realRead = fs.readFileSync;
      fs.readFileSync = (file, ...rest) => {
        if (file === process.env.AGENT_SWEEP_STATE_FILE) passedMs += ${queryMs};
        return realRead(file, ...rest);
      };
      const realRemove = fs.rmSync;
      fs.rmSync = (target, options = {}) => {
        if (!String(target).includes('browser-profiles')) return realRemove(target, options);
        tried++;
        const { maxRetries = 0, retryDelay = 100 } = options;
        for (let attempt = 1; maxRetries > 0 && attempt <= maxRetries + 1; attempt++) passedMs += attempt * retryDelay;
        throw Object.assign(new Error('EPERM: locked'), { code: 'EPERM' });
      };
      process.on('exit', () => fs.writeFileSync(${JSON.stringify(resultFile)}, JSON.stringify({ tookMs: Date.now() - start, tried })));
    `);
    return preload;
  }

  test('sweep: locked profile folders never hold a run beyond its hook\'s time limit, and the session start only briefly', () => {
    resetReports();
    const twoHoursAgo = new Date(Date.now() - 120 * MINUTE_MS);
    const folders = [1, 2, 3, 4].map(number => clientTempFile(path.join('browser-profiles', `lighthouse.locked-${number}`)));
    for (const folder of folders) {
      fs.mkdirSync(folder, { recursive: true });
      fs.utimesSync(folder, twoHoursAgo, twoHoursAgo);
    }
    writeState([]);
    const resultFile = path.join(testDir, 'locked-result.json');
    const runLocked = (args, queryMs) => {
      fs.rmSync(resultFile, { force: true });
      const result = runHook('-r', [lockedProfilesPreload(queryMs, resultFile), SWEEP, ...args]);
      assert.equal(result.status, 0, result.stderr);
      return { stdout: result.stdout, ...JSON.parse(fs.readFileSync(resultFile, 'utf8')) };
    };
    // --report: a time limit of 30 s, folders until 15 s after its start
    for (const queryMs of [0, 14000]) {
      const start = runLocked(['--report'], queryMs);
      assert.ok(start.tried >= 1, `query ${queryMs} ms: a folder is tried`);
      assert.ok(start.stdout.startsWith('load: ') && start.stdout.includes(`still locked ${start.tried} `), start.stdout);
      assert.ok(start.tookMs < queryMs + 5000, `query ${queryMs} ms: the session start took ${start.tookMs} ms`);
    }
    // the plain run: a time limit of 60 s
    for (const queryMs of [0, 5000, 9000, 15000, 30000]) {
      const end = runLocked([], queryMs);
      assert.ok(end.tried >= 1, `query ${queryMs} ms: a folder is tried`);
      assert.ok(end.tookMs < 60000, `query ${queryMs} ms: the session end took ${end.tookMs} ms`);
    }
    for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
  });

  test('sweep: judges Git Bash programs by Git Bash\'s table, not by their exited Windows parent', () => {
    resetReports();
    const stub = (id, parentId) => processInfo(id, parentId, 'bash.exe', 10 * MINUTE_MS, { p: `${GIT_TOOLS}\\bash.exe` });
    writeState([
      processInfo(300, 1, 'claude.exe', 60 * MINUTE_MS),
      processInfo(400, 300, 'bash.exe', 10 * MINUTE_MS, { p: 'C:\\Program Files\\Git\\bin\\..\\usr\\bin\\bash.exe' }),
      gitTool(401, 'find.exe', MINUTE_MS),
      gitTool(402, 'find.exe', MINUTE_MS, { pp: 300 }),
      gitTool(403, 'find.exe', MINUTE_MS),
      gitTool(404, 'find.exe', MINUTE_MS),
      gitTool(405, 'find.exe', MINUTE_MS),
      gitTool(406, 'find.exe', MINUTE_MS),
      gitTool(407, 'find.exe', MINUTE_MS),
      gitTool(408, 'timeout.exe', MINUTE_MS),
      gitTool(409, 'find.exe', MINUTE_MS),
      gitTool(410, 'find.exe', MINUTE_MS, { pp: 411 }),
      stub(411, MISSING_PARENT),
      gitTool(412, 'find.exe', MINUTE_MS, { pp: 413 }),
      stub(413, 300),
      gitTool(414, 'find.exe', 5 * MINUTE_MS, busyFor(5 * MINUTE_MS)),
    ], [
      [9, 400, MSYS_INIT, 9],
      // child of the live shell 9
      [10, 401, 9, 9],
      // started by a live Windows program (claude.exe 300): its own session leader
      [11, 402, MSYS_INIT, 11],
      // its shell was force-killed: the parent stays the dead shell, not init (seen on this PC)
      [12, 403, DEAD_LEADER, DEAD_LEADER],
      // detached on purpose from the live shell 9
      [13, 404, MSYS_INIT, 9],
      // 405 is missing from the table (another Git install): left alone
      [16, 406, DEAD_LEADER, DEAD_LEADER],
      // under a surviving middle program (timeout 408, idle, so not stopped) of a dead shell
      [18, 408, DEAD_LEADER, DEAD_LEADER],
      [17, 407, 18, DEAD_LEADER],
      // started by a Windows program that has exited (a crashed agent)
      [19, 409, MSYS_INIT, 19],
      // same, behind a Git Bash stub (411, not in the table) whose launcher has exited
      [20, 410, MSYS_INIT, 20],
      // behind a stub whose launcher (claude.exe 300) is alive
      [24, 412, MSYS_INIT, 24],
      // started with a trailing & by a shell that then exited normally: handed to init, so only reported
      [25, 414, MSYS_INIT, DEAD_LEADER],
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [403, 406, 407, 409, 410]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [414]);
  });

  test('sweep: stops a wait-loop shell whose launcher has exited, with the shells and Git tools below it; never a live one, nohup or a normal exit', () => {
    resetReports();
    const age = 30 * MINUTE_MS;
    const gitLauncher = { p: 'C:\\Program Files\\Git\\bin\\bash.exe' };
    const gitShell = { p: 'C:\\Program Files\\Git\\bin\\..\\usr\\bin\\bash.exe' };
    const loop = 'bash -c "source snapshot.sh && eval \'until grep -q done tests1.txt 2>/dev/null; do sleep 5; done; tail -n 25 tests1.txt\'"';
    const powershellLoop = 'pwsh -NoProfile -NonInteractive -Command "while (-not (Test-Path done.txt)) { Start-Sleep -Seconds 5 }"';
    const pwshPath = { p: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' };
    writeState([
      // other agent forms: Git's sh, Windows PowerShell, a PowerShell do { } until ( ) loop
      processInfo(512, MISSING_PARENT, 'sh.exe', age, { p: 'C:\\Program Files\\Git\\usr\\bin\\sh.exe', c: 'sh -c "while ! test -f done.txt; do sleep 2; done"' }),
      processInfo(513, MISSING_PARENT, 'powershell.exe', age, { p: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        c: 'powershell.exe -NonInteractive -Command "do { Start-Sleep 5 } until (Test-Path done.txt)"' }),
      // the user's own: WSL's bash, a detached PowerShell loop (reported only), a search for the words
      processInfo(514, MISSING_PARENT, 'bash.exe', age, { p: 'C:\\Windows\\System32\\bash.exe', c: 'bash -c "while true; do sync; sleep 600; done"' }),
      processInfo(515, MISSING_PARENT, 'pwsh.exe', age, { ...pwshPath, c: 'pwsh -WindowStyle Hidden -Command "while ($true) { Sync; Start-Sleep 300 }"' }),
      processInfo(516, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "rg -n \'while.*sleep\' src"' }),
      // the forms pre-bash knows too: the wait as a loop condition, behind a path, command, a parenthesis, a .NET sleep
      processInfo(520, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "while sleep 5; do grep -q done log && break; done"' }),
      processInfo(521, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "until grep -q done log; do /usr/bin/sleep 5; done"' }),
      processInfo(522, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "until grep -q done log; do command sleep 5; done"' }),
      processInfo(523, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "until grep -q done log; do (sleep 5); done"' }),
      processInfo(524, MISSING_PARENT, 'pwsh.exe', age, { ...pwshPath,
        c: 'pwsh -NoProfile -NonInteractive -Command "while (-not (Test-Path done.txt)) { [Threading.Thread]::Sleep(5000) }"' }),
      processInfo(300, 1, 'claude.exe', 90 * MINUTE_MS),
      // the agent client exited: its Bash tool's launcher, the shell under it and that shell's sleep (seen 2026-11-18)
      processInfo(500, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: loop }),
      processInfo(501, 500, 'bash.exe', age, { ...gitShell, c: loop }),
      gitTool(502, 'sleep.exe', 1000, { pp: 501, c: 'sleep 5' }),
      processInfo(503, MISSING_PARENT, 'pwsh.exe', age, { ...pwshPath, c: powershellLoop }),
      // the client is alive: its calls are its own
      processInfo(504, 300, 'pwsh.exe', age, { ...pwshPath, c: powershellLoop }),
      processInfo(505, 300, 'bash.exe', age, { ...gitLauncher, c: loop }),
      // an orphaned launcher that runs no wait loop
      processInfo(506, MISSING_PARENT, 'bash.exe', age, { ...gitLauncher, c: 'bash -c "npm test"' }),
      // a Git Bash wait loop started with nohup, by a shell that was then killed
      processInfo(507, MISSING_PARENT, 'bash.exe', age, { ...gitShell, c: loop }),
      // a Git Bash wait loop whose shell was killed
      processInfo(508, MISSING_PARENT, 'bash.exe', age, { ...gitShell, c: loop }),
      // started with a trailing & by a shell that then exited normally: handed to init, the caller's on purpose
      processInfo(509, MISSING_PARENT, 'bash.exe', age, { ...gitShell, c: loop }),
      // started with nohup under the exited launcher 500
      processInfo(510, 500, 'bash.exe', age, { ...gitShell, c: loop }),
      // a PID reused after the launcher 500 started
      gitTool(511, 'sleep.exe', 2 * age, { pp: 500, c: 'sleep 5' }),
    ], [
      [60, 501, MSYS_INIT, 60],
      [61, 502, 60, 60],
      [62, 507, DEAD_LEADER, DEAD_LEADER, '0000000000000001'],
      [63, 508, DEAD_LEADER, DEAD_LEADER],
      [64, 509, MSYS_INIT, DEAD_LEADER],
      [65, 510, MSYS_INIT, 65, '0000000000000001'],
      [66, 511, MSYS_INIT, 66],
      [67, 512, DEAD_LEADER, DEAD_LEADER],
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [500, 501, 502, 503, 508, 512, 513, 520, 521, 522, 523, 524]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [515]);
  });

  test('sweep: with Git Bash\'s table unreadable, a stopped wait-loop launcher leaves the Git Bash programs below it', () => {
    resetReports();
    const loop = 'bash -c "until grep -q done tests1.txt; do sleep 5; done"';
    writeState([
      processInfo(530, MISSING_PARENT, 'bash.exe', 30 * MINUTE_MS, { p: 'C:\\Program Files\\Git\\bin\\bash.exe', c: loop }),
      processInfo(531, 530, 'bash.exe', 30 * MINUTE_MS, { p: 'C:\\Program Files\\Git\\bin\\..\\usr\\bin\\bash.exe', c: loop }),
    ]);
    fs.rmSync(msysFile, { force: true });
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [530]);
  });

  test('sweep: with Git Bash\'s table unreadable, a node or PowerShell that looks parentless is not stopped: a live Git Bash may have started it', () => {
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe' };
    const age = 30 * MINUTE_MS;
    const looksParentless = [
      processInfo(540, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node C:\\Users\\me\\.cfg\\scripts\\heavy.mjs -- npm test', ...busyFor(age) }),
      processInfo(541, 540, 'node.exe', age - 1000, { ...node, c: 'node run.js' }),
      processInfo(542, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node C:\\x\\npx\\node_modules\\@playwright/mcp\\cli.js' }),
      processInfo(543, MISSING_PARENT, 'pwsh.exe', age, { p: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
        c: 'pwsh -NoProfile -NonInteractive -Command "while (-not (Test-Path done.txt)) { Start-Sleep -Seconds 5 }"' }),
    ];
    for (const [readable, expected] of [[true, [540, 541, 542, 543]], [false, []]]) {
      resetReports();
      writeState(looksParentless);
      if (!readable) fs.rmSync(msysFile);
      const result = runHook(SWEEP, ['--orphans']);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(stoppedIds(result.stdout), expected, `table readable: ${readable}`);
      // a running job is not reported as an orphan either
      assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')), `table readable: ${readable}`);
    }
  });

  test('sweep: stops busy Git tools a killed shell left behind, reports other busy orphans once, and the next prompt shows them once', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    writeState([
      processInfo(300, 1, 'explorer.exe', 90 * MINUTE_MS),
      gitTool(201, 'grep.exe', age, busyFor(age)),
      gitTool(202, 'mintty.exe', age, busyFor(age)),
      gitTool(203, 'ssh-agent.exe', age, busyFor(age)),
      gitTool(209, 'sed.exe', age),
      processInfo(204, MISSING_PARENT, 'game.exe', age, { p: 'C:\\Games\\game.exe', ...busyFor(age) }),
      processInfo(205, MISSING_PARENT, 'node.exe', age, { p: 'C:\\Users\\x\\AppData\\Local\\mise\\installs\\node\\24\\node.exe', ...busyFor(age) }),
      processInfo(206, MISSING_PARENT, 'svc.exe', age, { p: `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\svc.exe`, ...busyFor(age) }),
      processInfo(207, 300, 'busy-child.exe', age, { p: 'C:\\Games\\busy-child.exe', ...busyFor(age) }),
      processInfo(208, MISSING_PARENT, 'brief.exe', 30 * 1000, { p: 'C:\\Games\\brief.exe', ...busyFor(30 * 1000) }),
      gitTool(210, 'grep.exe', age, busyFor(age)),
      gitTool(211, 'sort.exe', age, busyFor(age)),
      gitTool(212, 'gzip.exe', age, busyFor(age)),
      gitTool(213, 'timeout.exe', age),
      gitTool(214, 'tar.exe', age, busyFor(age)),
      gitTool(215, 'timeout.exe', age),
      // a busy subshell; Windows lists shells forked under Git's launcher with this path
      gitTool(216, 'bash.exe', age, { p: 'C:\\Program Files\\Git\\bin\\..\\usr\\bin\\bash.exe', ...busyFor(age) }),
    ], [
      [36, 216, DEAD_LEADER, DEAD_LEADER],
      // shells killed under them: the parent stays the dead shell
      [21, 201, DEAD_LEADER, DEAD_LEADER],
      [22, 202, DEAD_LEADER, DEAD_LEADER],
      [23, 203, DEAD_LEADER, DEAD_LEADER],
      [29, 209, DEAD_LEADER, DEAD_LEADER],
      // started with a trailing & by a shell that then exited normally: handed to init
      [30, 210, MSYS_INIT, DEAD_LEADER],
      // started with nohup by a shell that was then killed
      [31, 211, DEAD_LEADER, DEAD_LEADER, '0000000000000001'],
      // under a middle program of a killed shell
      [33, 213, DEAD_LEADER, DEAD_LEADER],
      [32, 212, 33, DEAD_LEADER],
      // under a middle program started with nohup
      [35, 215, DEAD_LEADER, DEAD_LEADER, '0000000000000001'],
      [34, 214, 35, DEAD_LEADER],
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [201, 212, 216]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [202, 203, 204, 205, 210, 211, 214]);

    runHook(SWEEP, ['--orphans']);
    assert.equal(JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8')).length, 7, 'a second run queues nothing new');

    const prompt = runHook(USER_PROMPT_SUBMIT, []);
    assert.equal(prompt.status, 0, prompt.stderr);
    assert.match(prompt.stdout, /orphaned processes left running .*204 game\.exe \d+ % of a core/);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')), 'the prompt hook shows the queue once');
  });

  test('sweep: the session-start line names busy orphans instead of queueing them', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    writeState([processInfo(204, MISSING_PARENT, 'game.exe', age, { p: 'C:\\Games\\game.exe', ...busyFor(age) })]);
    const result = runHook(SWEEP, ['--report']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^load: .*\| orphaned processes left running .*204 game\.exe/);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')));
  });

  test('sweep: hooks.log names a busy orphan by its path with secrets in its command line masked', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    const token = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
    const commandLine = `tool.exe --token tk-one --password=pw-two -H "Authorization: Bearer bearer-three" ${token} --name visible`;
    // a second line, as the log keeps only the first 200 characters of each
    const moreSecrets = 'other.exe --access-token at-four --client-secret=cs-five -psix-pw https://user:url-seven@db.example/x -p 3000 -p kept-dir '
      + '--secret-key sk-eight -pass ps-nine -Path C:\\kept';
    writeState([
      processInfo(204, MISSING_PARENT, 'tool.exe', age, { p: 'C:\\Tools\\tool.exe', c: commandLine, ...busyFor(age) }),
      processInfo(205, MISSING_PARENT, 'other.exe', age, { p: 'C:\\Tools\\other.exe', c: moreSecrets, ...busyFor(age) }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    const logLines = fs.readFileSync(clientTempFile('hooks.log'), 'utf8').split('\n');
    const logLine = logLines.filter(line => line.includes('204 tool.exe')).pop();
    const otherLine = logLines.filter(line => line.includes('205 other.exe')).pop();
    assert.match(logLine, /C:\\Tools\\tool\.exe/);
    assert.match(logLine, /--name visible/);
    // -p with a space before its value is a port or mkdir's flag, not mysql's attached password
    assert.match(otherLine, /-p 3000 -p kept-dir/);
    assert.match(otherLine, /-Path C:\\kept/);
    for (const secret of ['tk-one', 'pw-two', 'bearer-three', token]) assert.ok(!logLine.includes(secret), `${secret} in: ${logLine}`);
    for (const secret of ['at-four', 'cs-five', 'six-pw', 'url-seven', 'sk-eight', 'ps-nine']) assert.ok(!otherLine.includes(secret), `${secret} in: ${otherLine}`);
  });

  test('sweep: replaces the busy-orphan files instead of rewriting them in place, so a reader never sees half a file', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    fs.writeFileSync(clientTempFile('busy-orphans.seen'), 'old');
    fs.writeFileSync(clientTempFile('busy-orphans.json'), '["old"]');
    // a hard link keeps the old file's content once the name points at a new file; an in-place write changes both
    const seenLink = clientTempFile('seen.link');
    const queueLink = clientTempFile('queue.link');
    for (const link of [seenLink, queueLink]) fs.rmSync(link, { force: true });
    fs.linkSync(clientTempFile('busy-orphans.seen'), seenLink);
    fs.linkSync(clientTempFile('busy-orphans.json'), queueLink);
    writeState([processInfo(204, MISSING_PARENT, 'game.exe', age, { p: 'C:\\Games\\game.exe', ...busyFor(age) })]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(clientTempFile('busy-orphans.seen'), 'utf8'), /^204:/);
    assert.equal(fs.readFileSync(seenLink, 'utf8'), 'old');
    assert.equal(JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8')).length, 2);
    assert.equal(fs.readFileSync(queueLink, 'utf8'), '["old"]');
    assert.deepEqual(fs.readdirSync(path.join(testDir, target.tempName)).filter(name => name.endsWith('.tmp')), []);
  });

  test('sweep: the 7-day cleanup keeps the files of a session that is still in use', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS);
    // the live session's per-repo snapshot is kept by a prompt too (L123-05); another session whose id starts with
    // 'live-' is not this session's
    const names = ['session-live.start', 'session-gone.start', 'session-live-0123456789ab.snapshot', 'session-gone-0123456789ab.snapshot',
      'session-live-other-0123456789ab.snapshot'];
    for (const name of names) {
      fs.writeFileSync(clientTempFile(name), name.endsWith('.start') ? '1700000000' : '{}');
      fs.utimesSync(clientTempFile(name), eightDaysAgo, eightDaysAgo);
    }
    writeState([]);
    const prompt = runHook(USER_PROMPT_SUBMIT, [], { session_id: 'live' });
    assert.equal(prompt.status, 0, prompt.stderr);
    const end = runHook(SWEEP, []);
    assert.equal(end.status, 0, end.stderr);
    assert.deepEqual(names.map(name => fs.existsSync(clientTempFile(name))), [true, false, true, false, false]);
    assert.equal(fs.readFileSync(clientTempFile('session-live.start'), 'utf8'), '1700000000', 'the start time itself is kept');
  });

  test('sweep: the 7-day cleanup deletes the hooks.log.<pid>.rotating a killed rotation left, not the log', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS);
    for (const name of ['hooks.log.123.rotating', 'hooks.log.456.rotating']) fs.writeFileSync(clientTempFile(name), 'x');
    fs.utimesSync(clientTempFile('hooks.log.123.rotating'), eightDaysAgo, eightDaysAgo);
    writeState([]);
    const end = runHook(SWEEP, []);
    assert.equal(end.status, 0, end.stderr);
    assert.equal(fs.existsSync(clientTempFile('hooks.log.123.rotating')), false, 'the old one is deleted');
    assert.equal(fs.existsSync(clientTempFile('hooks.log.456.rotating')), true, 'a fresh one (a rotation in progress) stays');
  });

  test('sweep: the 7-day cleanup deletes the temp files a killed save of the busy-orphan files left, not those files', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS);
    const leftovers = ['busy-orphans.json.123.tmp', 'busy-orphans.seen.456.tmp'];
    for (const name of [...leftovers, 'busy-orphans.json']) {
      fs.writeFileSync(clientTempFile(name), '[]');
      fs.utimesSync(clientTempFile(name), eightDaysAgo, eightDaysAgo);
    }
    writeState([]);
    const end = runHook(SWEEP, []);
    assert.equal(end.status, 0, end.stderr);
    assert.deepEqual(leftovers.map(name => fs.existsSync(clientTempFile(name))), [false, false]);
    assert.ok(fs.existsSync(clientTempFile('busy-orphans.json')));
  });

  test('prompt: a queue too old to show is dropped, and its processes can be reported again', () => {
    fs.writeFileSync(clientTempFile('busy-orphans.json'), JSON.stringify(['204 game.exe 90 % of a core (C:\\Games\\game.exe)']));
    fs.writeFileSync(clientTempFile('busy-orphans.seen'), '204:1');
    const twoHoursAgo = new Date(Date.now() - 120 * MINUTE_MS);
    fs.utimesSync(clientTempFile('busy-orphans.json'), twoHoursAgo, twoHoursAgo);
    const prompt = runHook(USER_PROMPT_SUBMIT, []);
    assert.equal(prompt.status, 0, prompt.stderr);
    assert.doesNotMatch(prompt.stdout, /orphaned processes/);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')));
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.seen')));
  });

  test('prompt: shows the first three queued reports and counts the rest, and leaves no file of its own behind', () => {
    const reports = Array.from({ length: 20 }, (unused, index) => `${900 + index} busy.exe 90 % of a core (C:\\Games\\busy.exe)`);
    fs.writeFileSync(clientTempFile('busy-orphans.json'), JSON.stringify(reports));
    const prompt = runHook(USER_PROMPT_SUBMIT, []);
    assert.equal(prompt.status, 0, prompt.stderr);
    assert.match(prompt.stdout, /900 busy\.exe.*; 901 busy\.exe.*; 902 busy\.exe[^;]*; 17 more in hooks\.log/);
    assert.doesNotMatch(prompt.stdout, /903 busy\.exe/);
    assert.ok(prompt.stdout.length < 700, `${prompt.stdout.length} characters`);
    assert.deepEqual(fs.readdirSync(path.join(testDir, target.tempName)).filter(name => name.startsWith('busy-orphans')), []);
    assert.equal(runHook(USER_PROMPT_SUBMIT, []).stdout.includes('orphaned processes'), false, 'shown once');
  });

  test('sweep: a busy orphan is marked as reported only after its report is queued', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    writeState([processInfo(204, MISSING_PARENT, 'game.exe', age, { p: 'C:\\Games\\game.exe', ...busyFor(age) })]);
    // a folder in the queue file's place makes saving the queue fail
    fs.mkdirSync(clientTempFile('busy-orphans.json'));
    const failed = runHook(SWEEP, ['--orphans']);
    assert.equal(failed.status, 0, failed.stderr);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.seen')), 'the failed run marked nothing as reported');
    fs.rmdirSync(clientTempFile('busy-orphans.json'));
    const retry = runHook(SWEEP, ['--orphans']);
    assert.equal(retry.status, 0, retry.stderr);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [204]);
    assert.match(fs.readFileSync(clientTempFile('busy-orphans.seen'), 'utf8'), /^204:/);
  });

  test('sweep: the load line holds load and free RAM, and a count, the restart hint or the heavy slots only when they matter', () => {
    const configDir = path.join(testDir, 'config');
    fs.mkdirSync(configDir, { recursive: true });
    fs.rmSync(path.join(configDir, 'pc-profile.json'), { force: true });
    const withEnvironment = { ...testEnvironment(), [target.configDirEnv]: configDir };
    writeState([]);
    const withoutProfile = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: withEnvironment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(withoutProfile.status, 0, withoutProfile.stderr);
    assert.match(withoutProfile.stdout, /^load: cpu (\d+|\?) % \| free RAM \d+\.\d GB \| heavy slots 1 \(no pc-profile\.json: run install\.ps1\)\n$/);
    fs.writeFileSync(path.join(configDir, 'pc-profile.json'), JSON.stringify({ heavySlots: 2 }));
    const withProfile = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: withEnvironment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(withProfile.status, 0, withProfile.stderr);
    assert.match(withProfile.stdout, /^load: cpu (\d+|\?) % \| free RAM \d+\.\d GB\n$/);
  });

  // the real effect is the next test; this one pins the query's text, so the WMI queries a bare run never reads stay out
  test('sweep: the process query sets UTF-8 output first and asks WMI for processes only', () => {
    const source = fs.readFileSync(path.join(path.dirname(SWEEP), 'procscan.js'), 'utf8');
    assert.ok(/const PROCESS_QUERY = \[\s*UTF8_OUTPUT,/.test(source), 'the query starts with the encoding line');
    assert.ok(source.includes("const UTF8_OUTPUT = '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)'"));
    assert.doesNotMatch(source, /Win32_Processor|Win32_OperatingSystem/);
  });

  test('sweep: an own test run is found and stopped when this PC\'s user folder holds non-ASCII letters', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
    resetReports();
    const greekTemp = path.join(testDir, 'Ελένη');
    const ownTestFile = path.join(greekTemp, target.tempName, 'test-abc', 'x.test.mjs');
    fs.mkdirSync(path.join(greekTemp, target.tempName), { recursive: true });
    // the parent exits at once, so the child is an orphan of a test folder of this client
    // (waited for by its exit event: spawnSync would wait for the child's handles too)
    const spawner = spawn(process.execPath, ['-e', `
      const { spawn } = require('child_process');
      const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)', process.argv[1]], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
      console.log(child.pid);
    `, ownTestFile], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    let spawnerOutput = '';
    spawner.stdout.on('data', chunk => { spawnerOutput += chunk; });
    await new Promise(resolve => spawner.on('exit', resolve));
    const childPid = Number(spawnerOutput.trim());
    try {
      const environment = { ...testEnvironment(), TEMP: greekTemp, TMP: greekTemp };
      delete environment.AGENT_SWEEP_STATE_FILE;
      const result = spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: environment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 0, result.stderr);
      assert.ok(stoppedIds(result.stdout).includes(childPid), `${childPid} not in: ${result.stdout}`);
    } finally {
      try {
        process.kill(childPid);
      } catch {
        // already gone
      }
    }
  });

  test('sweep: Git installs outside Program Files (Scoop, PortableGit) count: their wait-loop shells and busy tools are stopped', () => {
    resetReports();
    const age = 30 * MINUTE_MS;
    const scoopBin = path.join(testDir, 'scoop', 'apps', 'git', 'current', 'usr', 'bin');
    fs.mkdirSync(scoopBin, { recursive: true });
    fs.writeFileSync(path.join(scoopBin, 'bash.exe'), '');
    const loop = 'bash -c "until grep -q done log; do sleep 5; done"';
    writeState([
      processInfo(540, MISSING_PARENT, 'bash.exe', age, { p: path.join(scoopBin, 'bash.exe'), c: loop }),
      processInfo(541, MISSING_PARENT, 'grep.exe', age, { p: path.join(scoopBin, 'grep.exe'), c: 'grep -r x', ...busyFor(age) }),
      // another folder that merely ends alike is the user's
      processInfo(542, MISSING_PARENT, 'bash.exe', age, { p: 'C:\\Elsewhere\\bin\\bash.exe', c: loop }),
    ], [
      [70, 540, DEAD_LEADER, DEAD_LEADER],
      [71, 541, DEAD_LEADER, DEAD_LEADER],
    ]);
    // the PC profile names the Git Bash install (a profile wins over the environment)
    const configDir = path.join(testDir, 'config-scoop');
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(path.join(configDir, 'pc-profile.json'), JSON.stringify({ gitBash: path.join(scoopBin, 'bash.exe') }));
    const result = spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: { ...testEnvironment(), [target.configDirEnv]: configDir }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [540, 541]);
  });

  test('sweep: the 7-day cleanup deletes old compaction markers and transcript stand-ins of any client, and keeps fresh ones', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS);
    const old = ['copilot-compacted-abc-1', 'copilot-transcript-abc-1.jsonl', 'codex-transcript-abc-1-4242.jsonl', 'opencode-transcript-abc_1.jsonl',
      'session-abc.post-edit.json', 'copilot-allowed-abc-1.json'];
    const fresh = ['copilot-compacted-new', 'codex-transcript-new-1.jsonl', 'notes-transcript.txt', 'session-new.post-edit.json'];
    for (const name of [...old, ...fresh]) {
      fs.writeFileSync(clientTempFile(name), 'x');
      if (old.includes(name) || name === 'notes-transcript.txt') fs.utimesSync(clientTempFile(name), eightDaysAgo, eightDaysAgo);
    }
    writeState([]);
    const end = runHook(SWEEP, []);
    assert.equal(end.status, 0, end.stderr);
    assert.deepEqual(old.map(name => fs.existsSync(clientTempFile(name))), old.map(() => false));
    assert.deepEqual(fresh.map(name => fs.existsSync(clientTempFile(name))), fresh.map(() => true), 'fresh files and other names stay');
    for (const name of fresh) fs.rmSync(clientTempFile(name), { force: true });
  });

  function startTime(pid) {
    const script = `([DateTimeOffset](Get-Process -Id ${pid}).StartTime).ToUnixTimeMilliseconds()`;
    return Number(spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }).stdout.trim());
  }

  test('sweep: stops a real target only while its start time still matches (a reused PID is left alone)', async () => {
    const kept = spawn('ping', ['-n', '30', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
    const stopped = spawn('ping', ['-n', '30', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
    const keptDone = new Promise(resolve => kept.on('close', resolve));
    const stoppedDone = new Promise(resolve => stopped.on('close', resolve));
    try {
      // listed as orphaned Playwright MCP helpers; the first with a start time that no longer matches, as after PID reuse
      const mcpHelper = { c: MCP_SHIM_LINE };
      writeState([
        processInfo(kept.pid, MISSING_PARENT, 'node.exe', 0, { ...mcpHelper, t: startTime(kept.pid) - 5000 }),
        processInfo(stopped.pid, MISSING_PARENT, 'node.exe', 0, { ...mcpHelper, t: startTime(stopped.pid) }),
      ]);
      const result = spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_DRY: '0' }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 0, result.stderr);
      // ping would end by itself only after about 30 s
      const ended = await Promise.race([stoppedDone.then(() => true), new Promise(resolve => setTimeout(() => resolve(false), STOP_WAIT_MS))]);
      assert.ok(ended, 'the matching process is stopped');
      assert.equal(kept.exitCode, null, 'the process with a different start time keeps running');
    } finally {
      kept.kill();
      stopped.kill();
      await Promise.all([keptDone, stoppedDone]);
    }
  });

  test('sweep: masks the secret forms of a command line a plain flag pattern misses, and leaves a normal command alone', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    // [command line, the secret in it, a part behind it that stays readable]
    const secretForms = [
      ['PGPASSWORD=hunter2 psql -h db', 'hunter2'],
      ['cmd /c set API_KEY=sk-short1 && run', 'sk-short1'],
      ['curl -H "X-Api-Key: abcdefSECRET" https://a.test', 'abcdefSECRET'],
      ['curl -H "X-Auth-Token: tokvalue9" https://a.test', 'tokvalue9'],
      ['msbuild /p:Password=hunter3 /p:Configuration=Release', 'hunter3'],
      ['az login -p hunter4', 'hunter4'],
      ['docker login --password hunter5 reg.test', 'hunter5'],
      ['curl -u user:hunter6 https://a.test', 'hunter6'],
      ['curl --user user:hunter7 https://a.test', 'hunter7'],
      ['curl -uuser:hunter8 https://a.test', 'hunter8'],
      ['sqlcmd -S h -U sa -P hunter9', 'hunter9'],
      ['curl "https://a.test?api_key=hunter15&x=1"', 'hunter15'],
      ['curl --header=X-Api-Key:hunter16 https://a.test', 'hunter16'],
      ['curl -H "Cookie: session=hunter17" https://a.test', 'hunter17'],
      ['curl -u "user:hunter18 x" https://a.test', 'hunter18'],
      ['curl -u "user:pass hunter20" https://a.test', 'hunter20'],
      ['curl --user \'user:pass hunter21\' https://a.test', 'hunter21'],
      ['curl -H "Cookie: a=1; session=hunter19" https://a.test', 'hunter19'],
      ['curl -d {"password":"hunter22"} https://a.test', 'hunter22'],
      ['curl -d {\\"api_key\\":\\"hunter23\\"} https://a.test', 'hunter23'],
      ['pwsh -Command $env:PGPASSWORD = "hunter24"; psql', 'hunter24'],
      ['pwsh -Command ConvertTo-SecureString "Hunter25!" -AsPlainText -Force', 'Hunter25!'],
      // passphrase and pwd flags, a colon as separator, a slash as flag start
      ['ssh-keygen --passphrase hunter26 -f k', 'hunter26'],
      ['gpg --passphrase=hunter27 -d f', 'hunter27'],
      ['tool --private-key-passphrase hunter28 run', 'hunter28'],
      ['tool --pwd hunter29 run', 'hunter29'],
      ['tool /pass:hunter30 run', 'hunter30'],
      ['tool /password:hunter31 run', 'hunter31'],
      ['tool --password:hunter32 run', 'hunter32'],
      ['tool "/password:hunter33 x" run', 'hunter33'],
      ['SSH_PASSPHRASE=hunter34 ssh-add', 'hunter34'],
      ['curl -d {"passphrase":"hunter35"} https://a.test', 'hunter35'],
      ['npm config set //registry.test/:_authToken hunter36', 'hunter36'],
      ['npm config set //registry.test/:_password=hunter37', 'hunter37'],
      ['openssl rsa -in k -passin pass:hunter38 -out o', 'hunter38'],
      // an Authorization header of any scheme, quoted, unquoted or in JSON
      ['curl -H "Authorization: ApiKey hunter39" https://a.test', 'hunter39'],
      ['curl -H \'Authorization: Digest username="u", response="hunter40"\' https://a.test', 'hunter40'],
      ['curl -H Authorization:hunter41 https://a.test', 'hunter41'],
      ['curl --header "Proxy-Authorization: AWS4-HMAC Credential=u, Signature=hunter42" https://a.test', 'hunter42'],
      ['curl -d "{\\"Authorization\\":\\"ApiKey hunter43\\"}" https://a.test', 'hunter43'],
      ['pwsh -Command irm https://a.test -Headers @{Authorization = "Splunk hunter44"}', 'hunter44'],
      ['wget Authorization: SSWS hunter45 -q', 'hunter45'],
      ['curl -H "X-Api-Secret: hunter46" https://a.test', 'hunter46'],
      // the token glued to the header's closing quote, or quoted, or with a dash in front, after a known scheme
      ['curl -H "Authorization: Bearer "hunter49 https://a.test', 'hunter49', 'https://a.test'],
      ['curl -H "Authorization: "Basic hunter62 https://a.test', 'hunter62', 'https://a.test'],
      ['curl -H "Authorization:" -u user:hunter63 https://a.test', 'hunter63', 'https://a.test'],
      ['curl -H Authorization:Bearer "hunter50" https://a.test', 'hunter50', 'https://a.test'],
      ["curl -H Authorization: Bearer 'hunter51' https://a.test", 'hunter51', 'https://a.test'],
      ['curl -H Authorization=Bearer "hunter52" https://a.test', 'hunter52', 'https://a.test'],
      ['curl -H Authorization: Bearer -hunter53 https://a.test', 'hunter53', 'https://a.test'],
      ['curl -H Authorization: Basic -hunter54 https://a.test', 'hunter54', 'https://a.test'],
      ['curl -d \'{"a":1}\' -H {"Authorization":"Bearer hunter55","name":"visible"}', 'hunter55', '"name":"visible"'],
      // the quote stands around the whole argument: a password of several words goes up to it
      ['tool "/password:two words hunter56" run', 'hunter56', '" run'],
      ["tool '--passphrase=two words hunter57' run", 'hunter57', "' run"],
      ['openssl rsa -in k -passin "pass:two words hunter58" -out o', 'hunter58', '" -out o'],
      ['openssl rsa -in k -passin pass:"two words hunter59" -out o', 'hunter59', ' -out o'],
      ['bash -c "tool \\"/password:two words hunter60\\" run"', 'hunter60', '\\" run"'],
      ['msbuild "/p:Password=two words hunter61" /v:q', 'hunter61', '" /v:q'],
      // a URL password with an @, and one without a user name
      ['git clone https://u:p@hunter47@h.test/r', 'hunter47'],
      ['redis-cli -u redis://:hunter48@h.test:6379', 'hunter48'],
      ['aws configure set aws_secret_access_key wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'],
    ];
    // none of these has a secret: they must stay as they are
    const normals = [
      'dotnet build /p:Configuration=Release --verbosity quiet -u root',
      'docker run -e MONKEY=1 img',
      'ssh -o StrictHostKeyChecking=no host',
      'set KEY_PATH=C:/x',
      'echo monkey: banana',
      'node login.js -p 3000',
      'playwright test --login -p 8080',
      // long paths and URLs hold slashes and digits but are no key
      'node /usr/local/lib/node_modules/some-package-with-a-long-name2/bin/run.js',
      'node C:/Users/someone/projects/application-number-1/src/index.js',
      'curl https://example.test/downloads/release-2026-11-24/archive.zip',
      'curl http://host:8080/a@b',
      'robocopy C:/a D:/b /MIR /LOG:C:/x.log',
      'ls /secrets /mnt/x',
      'curl -H "Authorization: ***" https://a.test --name visible',
      'tool "/password:***" --name visible',
    ];
    writeState([
      ...secretForms.map(([commandLine], index) => processInfo(710 + index, MISSING_PARENT, 'form.exe', age, { p: 'C:\Tools\form.exe', c: commandLine, ...busyFor(age) })),
      ...normals.map((commandLine, index) => processInfo(790 + index, MISSING_PARENT, 'plain.exe', age, { p: 'C:\Tools\plain.exe', c: commandLine, ...busyFor(age) })),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    const logLines = fs.readFileSync(clientTempFile('hooks.log'), 'utf8').split('\n');
    secretForms.forEach(([commandLine, secret, readable = ''], index) => {
      const line = logLines.filter(entry => entry.includes(`${710 + index} form.exe`)).pop();
      assert.ok(line, commandLine);
      assert.ok(!line.includes(secret), `${secret} in: ${line}`);
      assert.match(line, /\*\*\*/);
      assert.ok(line.includes(readable), `${readable} is gone from: ${line}`);
    });
    normals.forEach((commandLine, index) => {
      const plainLine = logLines.filter(entry => entry.includes(`${790 + index} plain.exe`)).pop();
      assert.ok(plainLine && plainLine.endsWith(commandLine), plainLine);
    });
  });

  test('sweep: masks a very long command line quickly, from its first 1000 characters', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    writeState([processInfo(750, MISSING_PARENT, 'long.exe', age, { p: 'C:\Tools\long.exe', c: `long.exe --password hunter19 ${'a1'.repeat(16000)}`, ...busyFor(age) })]);
    const started = Date.now();
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(Date.now() - started < RUN_TIMEOUT_MS);
    const line = fs.readFileSync(clientTempFile('hooks.log'), 'utf8').split('\n').filter(entry => entry.includes('750 long.exe')).pop();
    assert.ok(line && !line.includes('hunter19') && line.length < 400, line);
  });

  test('sweep: a process list with a raw control character still parses; an unreadable one skips only the process part', () => {
    resetReports();
    const orphan = JSON.stringify({ procs: [gitTool(105, 'find.exe', MINUTE_MS, { c: 'find.exe MARK' })], cpu: 5, freeKB: 1 });
    fs.writeFileSync(stateFile, orphan.replace('MARK', 'a\u0001b'));
    fs.writeFileSync(msysFile, '40 105 1 40');
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [105]);
    const sessionFile = clientTempFile('session-parse.start');
    fs.writeFileSync(sessionFile, '1');
    const old = new Date(Date.now() - 10 * 24 * 60 * MINUTE_MS);
    fs.utimesSync(sessionFile, old, old);
    fs.writeFileSync(stateFile, '{"procs": [oops');
    const broken = runHook(SWEEP, ['--report']);
    assert.equal(broken.status, 0, broken.stderr);
    assert.ok(!fs.existsSync(sessionFile), 'the file part of the sweep still ran');
    assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: .*process list.*unreadable/);
  });

  function agedFolder(folder, days) {
    fs.mkdirSync(folder, { recursive: true });
    const old = new Date(Date.now() - days * 24 * 60 * MINUTE_MS);
    fs.utimesSync(folder, old, old);
  }

  test('sweep: AGENT_SWEEP_ROOT and AGENT_SWEEP_SESSION_DIR count only inside this client\'s own temp folder', () => {
    writeState([]);
    const outsideRoot = path.join(testDir, 'shared-root');
    const insideRoot = clientTempFile('custom-root');
    const outsideSessions = path.join(testDir, 'shared-sessions');
    agedFolder(path.join(outsideRoot, 'stale'), 1);
    agedFolder(path.join(insideRoot, 'stale'), 1);
    fs.mkdirSync(outsideSessions, { recursive: true });
    const outsideFile = path.join(outsideSessions, 'session-x.start');
    fs.writeFileSync(outsideFile, '1');
    const old = new Date(Date.now() - 10 * 24 * 60 * MINUTE_MS);
    fs.utimesSync(outsideFile, old, old);
    const ignored = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_ROOT: outsideRoot, AGENT_SWEEP_SESSION_DIR: outsideSessions }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(ignored.status, 0, ignored.stderr);
    assert.ok(fs.existsSync(path.join(outsideRoot, 'stale')), 'a folder outside is kept');
    assert.ok(fs.existsSync(outsideFile), 'a session file outside is kept');
    assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: AGENT_SWEEP_ROOT ignored/);
    const honoured = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_ROOT: insideRoot }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(honoured.status, 0, honoured.stderr);
    assert.ok(!fs.existsSync(path.join(insideRoot, 'stale')), 'a stale folder inside is deleted');
  });

  test('sweep: AGENT_SWEEP_ROOT equal to this client\'s own temp folder is ignored; a different-case spelling of a folder below it counts', () => {
    writeState([]);
    const ownTemp = path.join(testDir, target.tempName);
    agedFolder(path.join(ownTemp, 'stale-direct'), 1);
    const same = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_ROOT: ownTemp }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(same.status, 0, same.stderr);
    assert.ok(fs.existsSync(path.join(ownTemp, 'stale-direct')), 'a folder directly in the temp folder is kept');
    assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: AGENT_SWEEP_ROOT ignored/);
    const spelled = path.join(testDir, target.tempName.toUpperCase(), 'Case-Root');
    agedFolder(path.join(clientTempFile('case-root'), 'stale'), 1);
    const honoured = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_ROOT: spelled }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(honoured.status, 0, honoured.stderr);
    assert.ok(!fs.existsSync(path.join(clientTempFile('case-root'), 'stale')), 'a stale folder below a different-case spelling is deleted');
  });

  test('sweep: deletes old session-<id>.attributed files (and their temp files) like the start and snapshot files', () => {
    writeState([]);
    const old = new Date(Date.now() - 10 * 24 * 60 * MINUTE_MS);
    const names = ['session-att.attributed', 'session-att.attributed.123.tmp'];
    for (const name of names) {
      fs.writeFileSync(clientTempFile(name), '1');
      fs.utimesSync(clientTempFile(name), old, old);
    }
    fs.writeFileSync(clientTempFile('session-new.attributed'), '1');
    const result = runHook(SWEEP, ['--report']);
    assert.equal(result.status, 0, result.stderr);
    for (const name of names) assert.ok(!fs.existsSync(clientTempFile(name)), name);
    assert.ok(fs.existsSync(clientTempFile('session-new.attributed')));
  });

  // The Copilot and Codex adapters and the OpenCode plugin claim in their own process and start the run themselves.
  test('sweep: quickRunDue() is true for one call per interval, and false under AGENT_SWEEP_NO_CHILD', () => {
    const quickSweep = path.join(target.treeDir, 'hooks', 'cc', 'quick-sweep.js');
    const marker = clientTempFile('sweep.last');
    const due = changes => spawnSync(process.execPath, ['-e', 'process.stdout.write(String(require(process.argv[1]).quickRunDue()))', quickSweep],
      { env: { ...testEnvironment(), ...changes }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS }).stdout;
    fs.rmSync(marker, { force: true });
    assert.equal(due({ AGENT_SWEEP_NO_CHILD: '' }), 'true');
    assert.equal(due({ AGENT_SWEEP_NO_CHILD: '' }), 'false', 'a second call within the interval');
    fs.rmSync(marker, { force: true });
    assert.equal(due({}), 'false', 'tests start no detached run');
    assert.ok(fs.existsSync(marker), 'the claim is recorded all the same');
  });

  test('sweep: a call that renames away the marker another call has just made claims nothing', () => {
    const quickSweep = path.join(target.treeDir, 'hooks', 'cc', 'quick-sweep.js');
    const marker = clientTempFile('sweep.last');
    fs.writeFileSync(marker, '');
    const longAgo = new Date(Date.now() - 60 * MINUTE_MS);
    fs.utimesSync(marker, longAgo, longAgo);
    const preload = path.join(testDir, 'other-claim.cjs');
    // between this call's age check and its rename, another call claims: it leaves a new marker
    fs.writeFileSync(preload, `const fs = require('fs');
      const real = fs.statSync;
      let claimed = false;
      fs.statSync = (file, ...rest) => {
        const stats = real(file, ...rest);
        if (!claimed && String(file).endsWith('sweep.last')) { claimed = true; fs.rmSync(file); fs.writeFileSync(file, ''); }
        return stats;
      };`);
    const result = spawnSync(process.execPath, ['--require', preload, '-e', 'process.stdout.write(String(require(process.argv[1]).quickRunDue()))', quickSweep],
      { env: { ...testEnvironment(), AGENT_SWEEP_NO_CHILD: '' }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.stdout, 'false', result.stderr);
    assert.ok(Date.now() - fs.statSync(marker).mtimeMs < MINUTE_MS, 'the marker keeps the other claim time');
  });

  test('sweep: the detached run does not hold the project folder as its working folder', () => {
    const tree = path.join(testDir, 'stub-sweep-tree');
    fs.cpSync(path.join(target.treeDir, 'hooks', 'cc'), tree, { recursive: true });
    const logFile = path.join(testDir, 'stub-sweep-cwd.log');
    fs.writeFileSync(path.join(tree, 'sweep.js'), 'require(\'fs\').writeFileSync(process.env.STUB_SWEEP_LOG, process.cwd());\n');
    fs.rmSync(clientTempFile('sweep.last'), { force: true });
    const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1]).startOrphansRunIfDue()', path.join(tree, 'quick-sweep.js')],
      { cwd: testDir, env: { ...testEnvironment(), AGENT_SWEEP_NO_CHILD: '', STUB_SWEEP_LOG: logFile }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    const deadline = Date.now() + RUN_TIMEOUT_MS;
    while (!(fs.existsSync(logFile) && fs.readFileSync(logFile, 'utf8')) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    assert.equal(fs.readFileSync(logFile, 'utf8'), os.homedir());
  });

  // audit3 K1-05: only the forms a client's client.json names are stopped. Codex's own tool shell form is not recorded
  // (docs/CLIENT-FACTS.md, Codex "Shell on Windows"), so `pwsh.exe -Command '<script>'` is reported there too.
  test('sweep: an orphaned PowerShell wait loop is stopped only in a form its client.json names', () => {
    resetReports();
    const age = 30 * MINUTE_MS;
    const pwsh = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
    const loop = 'while (-not (Test-Path done.txt)) { Start-Sleep -Seconds 5 }';
    writeState([
      processInfo(601, MISSING_PARENT, 'pwsh.exe', age, { p: pwsh, c: `"${pwsh}" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "${loop}"` }),
      processInfo(602, MISSING_PARENT, 'pwsh.exe', age, { p: pwsh, c: `"${pwsh}" -Command '${loop}'` }),
      // the user's own forms: typed in PowerShell (double quotes), in cmd (bare pwsh), with -NoProfile first
      processInfo(603, MISSING_PARENT, 'pwsh.exe', age, { p: pwsh, c: `"${pwsh}" -Command "${loop}"` }),
      processInfo(604, MISSING_PARENT, 'pwsh.exe', age, { p: pwsh, c: `pwsh -Command '${loop}'` }),
      processInfo(605, MISSING_PARENT, 'pwsh.exe', age, { p: pwsh, c: `pwsh.exe -NoProfile -Command '${loop}'` }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    const stopped = [601];
    assert.deepEqual(stoppedIds(result.stdout), stopped);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8')).map(entry => Number(entry.split(' ')[0]));
    assert.deepEqual(queued.sort(), [602, 603, 604, 605].filter(id => !stopped.includes(id)), 'the others are reported');
  });

  // audit3 LIVE-11: the tests keep their scratch folders in one parent that tools/run-tests.mjs cleans (tests/tools/run-tests.test.mjs),
  // so the production sweep deletes no folder by a test's name.
  test('sweep: the 7-day cleanup deletes no folder, whatever its name', () => {
    writeState([]);
    const old = new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS);
    const folders = ['hook-lib-temp-Ab12Cd', 'pre-bash-temp-N6nv7v', 'test-run-1234-Ab12Cd'];
    for (const name of folders) {
      fs.mkdirSync(clientTempFile(name), { recursive: true });
      fs.utimesSync(clientTempFile(name), old, old);
    }
    const end = runHook(SWEEP, []);
    assert.equal(end.status, 0, end.stderr);
    assert.deepEqual(folders.filter(name => !fs.existsSync(clientTempFile(name))), []);
  });

  // audit3 L4-08: the switches the tests set still work (a test file run without --test must stay dry), but a run that
  // sees one says so, so one left set in a client's environment is not silent.
  test('sweep: a run with test switches set names them in hooks.log', () => {
    writeState([]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    const lines = fs.readFileSync(clientTempFile('hooks.log'), 'utf8').split('\n').filter(line => line.includes('test switches set'));
    assert.match(lines.at(-1), /sweep: test switches set: AGENT_SWEEP_STATE_FILE, AGENT_SWEEP_MSYS_FILE, AGENT_SWEEP_DRY, AGENT_SWEEP_NO_CHILD /);
  });

  // The process query (pwsh, then powershell.exe) can fail or run out of time on a loaded PC: the sweep then does nothing,
  // and the hook log says why.
  function runSweepWithShells(shellFolder, extra = {}) {
    const environment = { ...testEnvironment(), PATH: shellFolder, AGENT_SWEEP_QUERY_TIMEOUT_MS: '1000', ...extra };
    delete environment.AGENT_SWEEP_STATE_FILE;
    return spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: environment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  test('sweep: a process query that cannot start is logged as an error, not silently skipped', () => {
    const emptyFolder = path.join(testDir, 'no-shells');
    fs.mkdirSync(emptyFolder, { recursive: true });
    const result = runSweepWithShells(emptyFolder);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: process query failed \(pwsh: error \w+; powershell\.exe: error \w+\), no process list/);
  });

  // Runs sweep.js with pwsh and powershell.exe answered by `fakeShells`, the body of function(command, script).
  function runWithFakeShells(fakeShells, args, extra = {}) {
    const preload = path.join(testDir, 'fake-shells.cjs');
    fs.writeFileSync(preload, `const childProcess = require('child_process');
      const real = childProcess.spawnSync;
      const fake = function (command, script) { ${fakeShells} };
      childProcess.spawnSync = (command, commandArgs, options) => (/^(pwsh|powershell\\.exe)$/.test(command)
        ? fake(command, commandArgs.at(-1)) : real(command, commandArgs, options));`);
    const environment = { ...testEnvironment(), ...extra };
    if (!environment.AGENT_SWEEP_STATE_FILE) delete environment.AGENT_SWEEP_STATE_FILE;
    return spawnSync(process.execPath, ['--require', preload, SWEEP, ...args], { input: '{}', env: environment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  test('sweep: an orphaned Playwright MCP server started by the npm shim is stopped with what runs below it, not under a live parent', () => {
    resetReports();
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe' };
    writeState([
      processInfo(830, 1, 'claude.exe', 90 * MINUTE_MS),
      processInfo(831, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: MCP_SHIM_LINE }),
      processInfo(832, 830, 'node.exe', MINUTE_MS, { ...node, c: MCP_SHIM_LINE }),
      processInfo(833, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: 'node npx-cli.js @playwright/mcp@latest' }),
      processInfo(834, 833, 'node.exe', MINUTE_MS / 2, { ...node, c: 'node server.js' }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [831, 833, 834]);
  });

  test('sweep: a stopped heavy.mjs run takes along programs below a Git Bash program whose Windows parent is gone, not a nohup job', () => {
    resetReports();
    const node = { p: 'C:/Program Files/nodejs/node.exe' };
    const bash = { p: `${GIT_TOOLS}\\bash.exe`, c: 'bash -c job' };
    const sh = { p: `${GIT_TOOLS}\\sh.exe`, c: 'sh run' };
    writeState([
      processInfo(840, MISSING_PARENT, 'node.exe', 5 * MINUTE_MS, { ...node, c: 'node C:/Users/me/.cfg/scripts/heavy.mjs -- env X=1 npx playwright test' }),
      processInfo(841, 840, 'bash.exe', 4 * MINUTE_MS, bash),
      processInfo(842, 841, 'bash.exe', 3 * MINUTE_MS, bash),
      processInfo(843, MISSING_PARENT, 'sh.exe', 2 * MINUTE_MS, sh),
      processInfo(844, 843, 'node.exe', MINUTE_MS, { ...node, c: 'node playwright test' }),
      processInfo(845, MISSING_PARENT, 'sh.exe', MINUTE_MS, sh),
    ], [
      [61, 841, MSYS_INIT, 61],
      [62, 842, 61, 61],
      [63, 843, 62, 61],
      [64, 845, 62, 61, '0000000000000001'],
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual([...result.stdout.matchAll(/would stop (\d+)/g)].map(match => Number(match[1])), [844, 843, 842, 841, 840]);
  });

  test('sweep: what a timed-out stop script had stopped counts, and only the rest goes to the second shell', () => {
    resetReports();
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe', c: MCP_SHIM_LINE };
    writeState([processInfo(851, MISSING_PARENT, 'node.exe', MINUTE_MS, node), processInfo(852, MISSING_PARENT, 'node.exe', MINUTE_MS, node)]);
    const fakeShells = `if (command === 'pwsh') return { status: null, stdout: 'stopped 851\\n', stderr: '', error: { code: 'ETIMEDOUT' } };
      return { status: 0, stdout: script.includes("'851:") ? '' : 'stopped 852\\n', stderr: '' };`;
    const result = runWithFakeShells(fakeShells, ['--orphans'], { AGENT_SWEEP_STATE_FILE: stateFile, AGENT_SWEEP_DRY: '0' });
    assert.equal(result.status, 0, result.stderr);
    const log = fs.readFileSync(clientTempFile('hooks.log'), 'utf8');
    assert.match(log, /sweep: stopped 851 node\.exe/);
    assert.match(log, /sweep: stopped 852 node\.exe/);
  });

  test('sweep: a process list without the sweep itself is unusable: nothing is stopped and old profiles stay', () => {
    const profile = clientTempFile(path.join('browser-profiles', 'pw-unusable'));
    const twoHoursAgo = new Date(Date.now() - 25 * 60 * MINUTE_MS);
    const orphan = JSON.stringify(processInfo(860, MISSING_PARENT, 'node.exe', MINUTE_MS, { c: MCP_SHIM_LINE }));
    for (const procs of ['[]', `[${orphan}]`]) {
      resetReports();
      fs.mkdirSync(profile, { recursive: true });
      fs.utimesSync(profile, twoHoursAgo, twoHoursAgo);
      fs.rmSync(clientTempFile('hooks.log'), { force: true });
      const fakeShells = `return { status: 0, stdout: JSON.stringify({ procs: ${procs} }), stderr: '' };`;
      const result = runWithFakeShells(fakeShells, [], { AGENT_SWEEP_STATE_FILE: '' });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, '', procs);
      assert.ok(fs.existsSync(profile), procs);
      assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: process list unusable/);
    }
    // a failing query must end PowerShell, not print what it got so far
    const source = fs.readFileSync(path.join(path.dirname(SWEEP), 'procscan.js'), 'utf8');
    assert.match(source, /const PROCESS_QUERY = \[\s*UTF8_OUTPUT,\s*(?:\/\/.*\s*)*"\$ErrorActionPreference = 'Stop'",/);
    fs.rmSync(profile, { recursive: true, force: true });
  });

  test('sweep: an idle program with lighthouse in its path is no lighthouse run, and an idle test browser is not called busy', () => {
    resetReports();
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe' };
    const ownProfiles = clientTempFile('browser-profiles').replace(/\\/g, '/');
    const flags = `https://a.test --chrome-flags=--user-data-dir=${ownProfiles}/lh`;
    writeState([
      processInfo(870, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: 'node C:\\dev\\lighthouse-ui\\server.js' }),
      processInfo(871, MISSING_PARENT, 'chrome.exe', MINUTE_MS, { c: 'chrome.exe --headless' }),
      processInfo(872, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: `"node" "C:\\x\\node_modules\\.bin\\\\..\\lighthouse\\cli\\index.js" ${flags}` }),
      processInfo(873, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: `"node" "C:\\x\\npm\\bin\\npx-cli.js" lighthouse ${flags}` }),
    ]);
    const result = runHook(SWEEP, ['--report']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [872, 873]);
    assert.match(result.stdout, /orphaned processes left running .*871 chrome\.exe idle, test browser/);
    assert.doesNotMatch(result.stdout, /busy|870 node\.exe/);
  });

  test('sweep: after the clock was set back a parent that looks younger than its child still counts as live', () => {
    resetReports();
    const setBackMs = 120 * MINUTE_MS;
    const bootTime = Date.now() - os.uptime() * 1000;
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe', c: MCP_SHIM_LINE };
    writeState([
      // the System process keeps the start time the clock showed at boot
      { i: 4, pp: 0, n: 'System', p: '', c: '', t: Math.round(bootTime + setBackMs), k: 0 },
      processInfo(910, 4, 'claude.exe', 5 * MINUTE_MS - setBackMs),
      processInfo(911, 910, 'node.exe', MINUTE_MS, node),
      // later than its child by more than the clock went back: a reused PID
      processInfo(912, 4, 'claude.exe', -2 * setBackMs),
      processInfo(913, 912, 'node.exe', MINUTE_MS, node),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [913]);
    assert.match(fs.readFileSync(clientTempFile('hooks.log'), 'utf8'), /sweep: the clock was set back about 120 min/);
  });

  test('sweep: what runs below a waiting cmd /c whose starter is gone is orphaned, for the kinds it stops only', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    const cmdPath = 'C:\\Windows\\System32\\cmd.exe';
    const cmd = switches => ({ p: cmdPath, c: `"${cmdPath}" ${switches} "npx @playwright/mcp@latest"` });
    const node = { p: 'C:\\Program Files\\nodejs\\node.exe', c: 'node npx-cli.js @playwright/mcp@latest' };
    const pwshPath = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
    const loop = { p: pwshPath, c: `"${pwshPath}" -NoProfile -NonInteractive -Command "while (-not (Test-Path done)) { Start-Sleep 5 }"` };
    writeState([
      processInfo(40, MISSING_PARENT, 'cmd.exe', age, cmd('/d /s /c')),
      processInfo(41, 40, 'node.exe', age, node),
      processInfo(42, 1, 'claude.exe', 90 * MINUTE_MS),
      processInfo(43, 42, 'cmd.exe', age, cmd('/d /s /c')),
      processInfo(44, 43, 'node.exe', age, node),
      // an interactive cmd: what it runs is the user's
      processInfo(45, MISSING_PARENT, 'cmd.exe', age, { p: cmdPath, c: 'cmd.exe /k cd work' }),
      processInfo(46, 45, 'node.exe', age, node),
      processInfo(47, MISSING_PARENT, 'cmd.exe', age, cmd('/q /d /s /c')),
      processInfo(48, 47, 'pwsh.exe', age, loop),
      processInfo(49, 42, 'cmd.exe', age, cmd('/q /d /s /c')),
      processInfo(50, 49, 'pwsh.exe', age, loop),
      // a busy program of the user's started from a .cmd file is not newly reported
      processInfo(51, MISSING_PARENT, 'cmd.exe', age, cmd('/c')),
      processInfo(52, 51, 'game.exe', age, busyFor(age)),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [41, 48]);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')), 'nothing reported');
  });

  test('sweep: Playwright Firefox and WebKit are test browsers; a Firefox of the user and another playwright.exe are not', () => {
    resetReports();
    const ownProfiles = clientTempFile('browser-profiles');
    const firefoxPath = 'C:\\ms-playwright\\firefox-1\\firefox\\firefox.exe';
    const webkitPath = 'C:\\ms-playwright\\webkit-2\\Playwright.exe';
    writeState([
      processInfo(930, MISSING_PARENT, 'firefox.exe', MINUTE_MS, { p: firefoxPath, c: `firefox.exe -no-remote -headless -profile ${ownProfiles}\\pw-ff -juggler-pipe -silent` }),
      processInfo(931, MISSING_PARENT, 'Playwright.exe', MINUTE_MS, { p: webkitPath, c: `Playwright.exe --inspector-pipe --headless --user-data-dir=${ownProfiles}\\pw-wk --no-startup-window` }),
      processInfo(932, MISSING_PARENT, 'firefox.exe', MINUTE_MS, { c: 'firefox.exe -profile C:\\Users\\me\\profiles\\my-headless-notes' }),
      processInfo(933, MISSING_PARENT, 'playwright.exe', MINUTE_MS, { p: 'C:\\Python\\Scripts\\playwright.exe', c: `playwright.exe codegen --headless --user-data-dir=${ownProfiles}\\py` }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [930, 931]);
    assert.ok(!fs.existsSync(clientTempFile('busy-orphans.json')), 'nothing reported');

    const sharedTemp = path.join(testDir, 'temp-with-webkit');
    const twoHoursAgo = new Date(Date.now() - 120 * MINUTE_MS);
    for (const name of ['playwright_firefoxdev_profile-a', 'playwright_webkitdev_profile-b']) {
      fs.mkdirSync(path.join(sharedTemp, name), { recursive: true });
      fs.utimesSync(path.join(sharedTemp, name), twoHoursAgo, twoHoursAgo);
    }
    fs.mkdirSync(path.join(sharedTemp, target.tempName), { recursive: true });
    writeState([]);
    const report = spawnSync(process.execPath, [SWEEP, '--report'], { input: '{}', env: { ...testEnvironment(), TEMP: sharedTemp, TMP: sharedTemp }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, /2 old in %TEMP% itself left alone/);
  });

  test('sweep: a report that joins the queue drops the queued ones of processes that are gone', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    const game = id => processInfo(id, MISSING_PARENT, 'game.exe', age, { p: 'C:\\Games\\game.exe', ...busyFor(age) });
    fs.writeFileSync(clientTempFile('busy-orphans.json'), JSON.stringify(['200 gone.exe 90 % of a core', 'a note without a process id']));
    writeState([game(300)]);
    assert.equal(runHook(SWEEP, ['--orphans']).status, 0);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => entry.split(' ')[0]), ['a', '300']);
    resetReports();
  });

  // dry run: the verdicts on a fixed list
  test('sweep: stops orphaned CPU burners, heavy.mjs runs and test runs in this client\'s test folders, children first; nothing else', () => {
    resetReports();
    const node = { p: 'C:/Program Files/nodejs/node.exe' };
    const ownTestFolder = `${clientTempFile('test-abc')}/x.test.mjs`;
    writeState([
      processInfo(801, MISSING_PARENT, 'node.exe', 5 * MINUTE_MS, { ...node, c: 'node -e "for(;;){}"', ...busyFor(5 * MINUTE_MS) }),
      processInfo(802, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: '"C:/Program Files/nodejs/node.exe" C:/Users/x/.claude/scripts/heavy.mjs --gate -- npm test' }),
      processInfo(803, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: `node --test ${ownTestFolder}` }),
      processInfo(804, 803, 'node.exe', MINUTE_MS, { ...node, c: `node ${ownTestFolder}` }),
      // a burner whose parent lives, a plain orphaned node, a test run in another folder, a mention of heavy.mjs as text
      processInfo(805, 803, 'node.exe', MINUTE_MS, { ...node, c: 'node -e "for(;;){}"' }),
      processInfo(806, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: 'node -e "setInterval(()=>{},1000)"' }),
      processInfo(807, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: 'node --test C:/other/a.test.mjs' }),
      processInfo(808, MISSING_PARENT, 'node.exe', MINUTE_MS, { ...node, c: 'node -e "console.log(1)" heavy.mjs' }),
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual([...result.stdout.matchAll(/would stop (\d+)/g)].map(match => Number(match[1])), [805, 804, 801, 802, 803]);
  });

  test('sweep: an endless node loop that sleeps or was started with nohup, and another program named heavy.mjs, are not stopped', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    const node = { p: 'C:/Program Files/nodejs/node.exe' };
    const poller = { ...node, c: 'node -e "(async()=>{while(true){await backup();await new Promise(r=>setTimeout(r,60000))}})()"' };
    writeState([
      processInfo(811, MISSING_PARENT, 'node.exe', age, poller),
      processInfo(812, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node C:\\Users\\me\\projects\\load-lab\\heavy.mjs --serve' }),
      processInfo(813, MISSING_PARENT, 'node.exe', age, { ...node, c: '"C:/Program Files/nodejs/node.exe" "C:/my projects/heavy.mjs"' }),
      // in Git Bash's table: idle and started with nohup, busy and started with nohup, busy and left by a killed shell
      processInfo(814, MISSING_PARENT, 'node.exe', age, poller),
      processInfo(815, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node -e "for(;;){}"', ...busyFor(age) }),
      processInfo(816, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node -e "for(;;){}"', ...busyFor(age) }),
      // under a minute of CPU time
      processInfo(817, MISSING_PARENT, 'node.exe', MINUTE_MS / 2, { ...node, c: 'node -e "for(;;){}"', ...busyFor(MINUTE_MS / 2) }),
      // heavy.mjs in a client's scripts folder, quoted and relative
      processInfo(818, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node "C:\\Users\\Test User\\.cfg\\scripts\\heavy.mjs" -- npm test' }),
      processInfo(819, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node scripts/heavy.mjs -- npm test' }),
      // R5-HOOK-06: a project's own scripts/heavy.mjs, and a relative one without the -- this set-up's needs
      processInfo(820, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node D:/work/app/scripts/heavy.mjs --port 3000' }),
      processInfo(821, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node "D:\\my work\\app\\scripts\\heavy.mjs" -- --port 3000' }),
      processInfo(822, MISSING_PARENT, 'node.exe', age, { ...node, c: 'node scripts/heavy.mjs --port 3000' }),
      processInfo(823, 820, 'node.exe', age - 1000, { ...node, c: 'node worker.js' }),
    ], [
      [44, 814, MSYS_INIT, DEAD_LEADER, '0000000000000001'],
      [45, 815, MSYS_INIT, DEAD_LEADER, '0000000000000001'],
      [46, 816, DEAD_LEADER, DEAD_LEADER],
    ]);
    const result = runHook(SWEEP, ['--orphans']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [816, 818, 819]);
    const queued = JSON.parse(fs.readFileSync(clientTempFile('busy-orphans.json'), 'utf8'));
    assert.deepEqual(queued.map(entry => Number(entry.split(' ')[0])), [815]);
  });

  // R5-HOOK-06: config dirs whose own name does not show what they are
  test('sweep: an orphaned heavy.mjs in this client\'s moved config dir, or in another installed client\'s, is stopped', () => {
    resetReports();
    const age = 5 * MINUTE_MS;
    const node = { p: 'C:/Program Files/nodejs/node.exe' };
    const [ownDir, otherDir, projectDir] = ['own-config', 'other-config', 'project'].map(name => `C:/moved/${name}`);
    const clientsFile = path.join(testDir, 'clients.json');
    fs.writeFileSync(clientsFile, JSON.stringify({ clients: { [ALL_CLIENTS.find(id => id !== target.id)]: { configDir: otherDir } } }));
    writeState([ownDir, otherDir, projectDir].map((folder, index) => processInfo(830 + index, MISSING_PARENT, 'node.exe', age,
      { ...node, c: `node ${folder}/scripts/heavy.mjs --cache -- npm test` })));
    const environment = { ...testEnvironment(), [target.configDirEnv]: ownDir, AGENT_CLIENTS_FILE: clientsFile };
    const result = spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: environment, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(stoppedIds(result.stdout), [830, 831]);
  });

  // A bash -c shell that replaced itself with its last command stays as a stub while the program's own Windows parent is
  // gone. Bash has taken out the quotes and filled in ~, variables and globs, so the program's arguments are not the
  // stub's text. [stub's -c text, program, its arguments]
  const MSYS_BASH = `${GIT_TOOLS}\\bash.exe`;
  const NODE = 'C:\\Program Files\\nodejs\\node.exe';
  const EXEC_JOBS = [
    ['find src -name core.log -mtime +3', `${GIT_TOOLS}\\find.exe`, 'src -name core.log -mtime +3'],
    ["find src -name '*.log' -mtime +3", `${GIT_TOOLS}\\find.exe`, 'src -name *.log -mtime +3'],
    ['find $HOME/work/app -name x', `${GIT_TOOLS}\\find.exe`, 'C:/Users/me/work/app -name x'],
    ["grep -rE 'foo|bar' ~/src docs", `${GIT_TOOLS}\\grep.exe`, '-rE foo|bar /c/Users/me/src docs'],
    ['cat a*.txt', `${GIT_TOOLS}\\cat.exe`, 'a1.txt a2.txt'],
    ['node ~/.cfg/scripts/heavy.mjs -- npm test', NODE, 'C:/Users/me/.cfg/scripts/heavy.mjs -- npm test'],
    ["npm run build && ./t.sh 'a b'", MSYS_BASH, './t.sh "a b"'],
    ['./t.sh', MSYS_BASH, './t.sh'],
    ['set -e; tests/run.sh $HOME/work/app all', MSYS_BASH, '-e -o pipefail tests/run.sh /c/Users/me/work/app all'],
    // the program came from a variable: no name to match, so it is not stopped either
    ['"$RUNNER" src docs', `${GIT_TOOLS}\\find.exe`, 'src docs'],
  ];

  // The client's job shell and its stub (left out for `stubText` null) with the program; the stub is 20 minutes older.
  // `launcher` false: the job shell that started the stub is gone.
  function writeExecJob(stubText, program, programArguments, launcher = true) {
    const age = 30 * MINUTE_MS;
    const name = path.win32.basename(program);
    const stub = stubText === null ? [] : [processInfo(402, 401, 'bash.exe', age, { p: MSYS_BASH, c: `"${MSYS_BASH}" -c "${stubText.replace(/"/g, '\\"')}"` })];
    writeState([
      processInfo(300, 1, 'claude.exe', 90 * MINUTE_MS),
      ...(launcher ? [processInfo(401, 300, 'bash.exe', age + 1000, { p: 'C:\\Program Files\\Git\\bin\\bash.exe', c: 'bash.exe -c job' })] : []),
      ...stub,
      processInfo(403, MISSING_PARENT, name, 10 * MINUTE_MS, { p: program, c: `"${program}" ${programArguments}`, ...busyFor(10 * MINUTE_MS) }),
    ], [[501, 403, MSYS_INIT, 501]]);
  }

  test('sweep: a busy program that replaced its live bash -c shell is not stopped, however bash changed its arguments; without the shell it is', () => {
    for (const [stubText, program, programArguments] of EXEC_JOBS) {
      resetReports();
      writeExecJob(stubText, program, programArguments);
      const live = runHook(SWEEP, ['--orphans']);
      assert.equal(live.status, 0, live.stderr);
      assert.deepEqual(stoppedIds(live.stdout), [], stubText);
      assert.equal(fs.existsSync(clientTempFile('busy-orphans.json')), false, `not reported: ${stubText}`);
      writeExecJob(null, program, programArguments);
      assert.deepEqual(stoppedIds(runHook(SWEEP, ['--orphans']).stdout), [403], `without the stub: ${stubText}`);
    }
    // the stub still runs, but the program that started it is gone
    const [stubText, program, programArguments] = EXEC_JOBS[1];
    writeExecJob(stubText, program, programArguments, false);
    assert.deepEqual(stoppedIds(runHook(SWEEP, ['--orphans']).stdout), [403]);
  });

  // real processes: a parent node starts a burner and a harmless sleeper and exits; the sweep stops only the burner
  test('sweep: ends a real orphaned CPU burner by PID and leaves a non-matching orphan running', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
    resetReports();
    const spawner = spawnSync(process.execPath, ['-e', `
      const { spawn } = require('child_process');
      const start = code => spawn(process.execPath, ['-e', code], { detached: true, stdio: 'ignore', windowsHide: true }).pid;
      console.log(JSON.stringify([start('for(;;){}'), start('setInterval(()=>{},1000)')]));
    `], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    const [burnerPid, sleeperPid] = JSON.parse(spawner.stdout);
    const isAlive = pid => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    try {
      // the list holds only these two, so the sweep touches nothing else on this PC; their parent is not in it
      const query = `Get-CimInstance Win32_Process -Filter "ProcessId=${burnerPid} or ProcessId=${sleeperPid}" | ForEach-Object { [pscustomobject]@{ i = $_.ProcessId; pp = $_.ParentProcessId; n = $_.Name; p = $_.ExecutablePath; c = $_.CommandLine; k = 0; t = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } } | ConvertTo-Json -Compress`;
      const listed = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', query], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(listed.status, 0, listed.stderr);
      // a burner counts once it has used a minute of CPU time: given here instead of waiting for it
      const procs = [JSON.parse(listed.stdout)].flat().map(entry => (entry.i === burnerPid ? { ...entry, k: MINUTE_MS } : entry));
      fs.writeFileSync(stateFile, JSON.stringify({ procs, cpu: 5, freeKB: 1 }));
      const result = spawnSync(process.execPath, [SWEEP, '--orphans'], { input: '{}', env: { ...testEnvironment(), AGENT_SWEEP_DRY: '0' }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 0, result.stderr);
      for (let waited = 0; isAlive(burnerPid) && waited < STOP_WAIT_MS; waited += 100) await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal(isAlive(burnerPid), false, 'the burner was stopped');
      assert.equal(isAlive(sleeperPid), true, 'the other orphan was left');
    } finally {
      for (const pid of [burnerPid, sleeperPid]) if (isAlive(pid)) process.kill(pid);
    }
  });
});
