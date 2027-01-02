// Checks which processes skills/stop-stale-processes/scripts/stale-processes.mjs lists as STOP (sure leftovers) and ASK
// (the user decides), and what --stop and --stop-ids stop. It runs on a fixed Windows process list
// (AGENT_SWEEP_STATE_FILE), Git Bash table (AGENT_SWEEP_MSYS_FILE), second CPU sample (AGENT_SWEEP_SECOND_STATE_FILE)
// and netstat output (AGENT_SWEEP_NETSTAT_FILE) with TEMP in a scratch folder, dry (AGENT_SWEEP_DRY) except in the one
// test that stops throwaway processes of its own. It runs against the scratch render of every client.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, REPO_DIR, describeEachClient, fullRunTest } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'skills', 'stop-stale-processes', 'scripts', 'stale-processes.mjs');
  const RUN_TIMEOUT_MS = 30000;
  const MINUTE_MS = 60 * 1000;
  const HOUR_MS = 60 * MINUTE_MS;
  const MISSING_PARENT = 999991;
  const DEAD_LEADER = 50;
  const MSYS_INIT = 1;
  const WINDOWS_SERVICE = 999100;
  const STOP_WAIT_MS = 3000;
  const GIT_TOOLS = 'C:\\Program Files\\Git\\usr\\bin';
  const GIT_LAUNCHER = 'C:\\Program Files\\Git\\bin\\bash.exe';
  const NODE = 'C:\\Program Files\\nodejs\\node.exe';
  const CLAUDE_BASH = `"${GIT_LAUNCHER}" -c "(( BASH_VERSINFO[0] * 100 + BASH_VERSINFO[1] >= 404 )) && \\builtin printf . >> \\"$__CLAUDE_MARK_PATH\\" && eval npm test"`;
  const hasOpenSessionForms = Array.isArray(target.client.shellToolForms) && target.client.shellToolForms.length > 0;
  // the open-session part needs the client's recorded shell-tool forms (client.json shellToolForms)
  const testIf = condition => (name, body) => test(name, {
    skip: condition ? false : `${target.id} ${hasOpenSessionForms ? 'records' : 'records no'} shell-tool forms in client.json`,
  }, body);

  let testDir;
  let stateFile;
  let secondStateFile;
  let msysFile;
  let netstatFile;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(path.join(testDir, target.tempName), { recursive: true });
    stateFile = path.join(testDir, 'state.json');
    secondStateFile = path.join(testDir, 'state2.json');
    msysFile = path.join(testDir, 'msys.txt');
    netstatFile = path.join(testDir, 'netstat.txt');
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function testEnvironment(changes = {}) {
    return {
      ...process.env,
      TEMP: testDir,
      TMP: testDir,
      AGENT_SWEEP_DRY: '1',
      AGENT_SWEEP_STATE_FILE: stateFile,
      AGENT_SWEEP_SECOND_STATE_FILE: secondStateFile,
      AGENT_SWEEP_MSYS_FILE: msysFile,
      AGENT_SWEEP_NETSTAT_FILE: netstatFile,
      ...changes,
    };
  }

  function runScript(args, changes = {}) {
    return spawnSync(process.execPath, [SCRIPT, ...args], { env: testEnvironment(changes), encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  // procs: Windows processes; msysRows: [gitBashPid, windowsPid, parentPid, sessionPid, ignoredSignalsHex?];
  // secondProcs: the list 10 s later (default: the same); listening: [pid, port] pairs, next to Windows' own port 135,
  // which a real list always holds
  function writeState(procs, { msysRows = [], secondProcs = procs, listening = [] } = {}) {
    fs.writeFileSync(stateFile, JSON.stringify({ procs }));
    fs.writeFileSync(secondStateFile, JSON.stringify({ procs: secondProcs }));
    fs.writeFileSync(msysFile, msysRows.map(row => row.join(' ')).join('\n'));
    fs.writeFileSync(netstatFile, [[WINDOWS_SERVICE, 135], ...listening].map(([pid, port]) => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}`).join('\n'));
  }

  function processInfo(id, parentId, name, ageMs, extra = {}) {
    return { i: id, pp: parentId, n: name, p: `C:\\x\\${name}`, c: name, t: Date.now() - ageMs, k: 0, ...extra };
  }

  function linesOf(stdout, verdict) {
    return stdout.split('\n').filter(line => line.startsWith(`${verdict} `));
  }

  function listedIds(stdout, verdict) {
    return linesOf(stdout, verdict).map(line => Number(line.split(/\s+/)[1])).sort((left, right) => left - right);
  }

  function wouldStop(stdout) {
    return [...stdout.matchAll(/would stop (\d+)/g)].map(match => Number(match[1]));
  }

  // the client's own session process and old processes under it, for the open-session tests
  // (made-up IDs from 999000 on: a run leaves out its own parent chain, whose real IDs may be small)
  const CLIENT = 999300;
  const clientProcess = () => processInfo(CLIENT, 1, 'claude.exe', 5 * HOUR_MS);
  const shellJob = (id, ageMs, extra = {}) => processInfo(id, CLIENT, 'bash.exe', ageMs, { p: GIT_LAUNCHER, c: CLAUDE_BASH, ...extra });

  // The skill and the hooks as the client's manifest installs them below a home of their own: Codex keeps its skills
  // apart from its config dir.
  function installLayout() {
    const homeDir = fs.mkdtempSync(path.join(testDir, 'home-'));
    const { install } = JSON.parse(fs.readFileSync(path.join(REPO_DIR, 'clients', target.id, 'manifest.json'), 'utf8'));
    const belowHome = folder => path.join(homeDir, folder.replace(/^~\//, ''));
    const configDir = belowHome(install.configDir.default);
    const skillsRoot = install.roots?.find(root => root.prefix === 'skills/');
    const skillsDir = skillsRoot ? belowHome(skillsRoot.configDir.default) : path.join(configDir, 'skills');
    fs.cpSync(path.join(target.treeDir, 'skills', 'stop-stale-processes'), path.join(skillsDir, 'stop-stale-processes'), { recursive: true });
    fs.cpSync(path.join(target.treeDir, 'hooks'), path.join(configDir, 'hooks'), { recursive: true });
    return { homeDir, configDir, script: path.join(skillsDir, 'stop-stale-processes', 'scripts', 'stale-processes.mjs') };
  }

  function runInstalled({ homeDir, script }, configDirVariable = '') {
    writeState([]);
    const env = testEnvironment({ HOME: homeDir, USERPROFILE: homeDir, [target.configDirEnv]: configDirVariable });
    return spawnSync(process.execPath, [script], { env, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  test('installed as the manifest places it: the script finds the hooks in the default config dir', () => {
    const result = runInstalled(installLayout());
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^sure: 0 {2}unsure: 0$/m);
  });

  test('hooks that are not beside the skills are found in the config dir the client\'s variable names', () => {
    const layout = installLayout();
    const movedDir = path.join(layout.homeDir, 'moved');
    fs.cpSync(path.join(layout.configDir, 'hooks'), path.join(movedDir, 'hooks'), { recursive: true });
    fs.rmSync(path.join(layout.configDir, 'hooks'), { recursive: true });
    const result = runInstalled(layout, movedDir);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^sure: 0 {2}unsure: 0$/m);
  });

  test('without hooks anywhere the script says so in one line and exits 1', () => {
    const layout = installLayout();
    fs.rmSync(path.join(layout.configDir, 'hooks'), { recursive: true });
    const result = runInstalled(layout);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /^hooks\/cc\/lib\.js was not found [^\n]*: nothing was checked or stopped\n$/);
  });

  test('orphans: sure leftovers are STOP, other agent-kind orphans are ASK, the user\'s apps and Windows\' own are not listed', () => {
    writeState([
      // Git's find left by a killed shell (its session leader is gone)
      processInfo(101, MISSING_PARENT, 'find.exe', MINUTE_MS, { p: `${GIT_TOOLS}\\find.exe` }),
      // a node a killed Git Bash shell left behind, idle
      processInfo(102, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: 'node server.js' }),
      // a Git tool started with nohup by a shell that was then killed
      processInfo(103, MISSING_PARENT, 'tail.exe', HOUR_MS, { p: `${GIT_TOOLS}\\tail.exe`, c: 'tail -f log' }),
      // a parentless node with no Git Bash entry: no proof of who started it
      processInfo(104, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: 'node watch.js' }),
      // the user's tray apps and Windows' own programs
      processInfo(105, MISSING_PARENT, 'docfetcher-daemon-windows.exe', 27 * HOUR_MS, { p: 'C:\\Program Files (x86)\\DocFetcher\\docfetcher-daemon-windows.exe' }),
      processInfo(106, MISSING_PARENT, 'OneDrive.Sync.Service.exe', HOUR_MS, { p: 'C:\\Users\\u\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.Sync.Service.exe' }),
      processInfo(107, MISSING_PARENT, 'node.exe', HOUR_MS, { p: 'C:\\Windows\\System32\\node.exe' }),
      // a process whose parent is alive is no orphan
      processInfo(200, 1, 'explorer.exe', 9 * HOUR_MS, { p: 'C:\\Windows\\explorer.exe' }),
      processInfo(108, 200, 'node.exe', HOUR_MS, { p: NODE }),
    ], {
      msysRows: [[40, 101, DEAD_LEADER, DEAD_LEADER], [41, 102, DEAD_LEADER, DEAD_LEADER], [42, 103, DEAD_LEADER, DEAD_LEADER, '0000000000000001']],
    });
    const result = runScript([]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [101, 102]);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [103, 104]);
    assert.match(result.stdout, /nothing was stopped \(list only\)/);
    assert.deepEqual(wouldStop(result.stdout), []);
  });

  fullRunTest(target)('the line after a list names only the commands that have something to stop', () => {
    const sure = processInfo(101, MISSING_PARENT, 'find.exe', MINUTE_MS, { p: `${GIT_TOOLS}\\find.exe` });
    const unsure = processInfo(104, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: 'node watch.js' });
    const stopSure = '--stop 101 stops the STOP lines above';
    const stopApproved = '--stop-ids <pid,pid> stops the ASK lines the user approved';
    for (const [name, procs, expected] of [
      ['nothing found', [], 'nothing was stopped (list only)'],
      ['only STOP', [sure], `nothing was stopped (list only): ${stopSure}`],
      ['only ASK', [unsure], `nothing was stopped (list only): ${stopApproved}`],
      ['both', [sure, unsure], `nothing was stopped (list only): ${stopSure}, ${stopApproved}`],
    ]) {
      writeState([processInfo(200, 1, 'explorer.exe', 9 * HOUR_MS, { p: 'C:\\Windows\\explorer.exe' }), ...procs], { msysRows: [[40, 101, DEAD_LEADER, DEAD_LEADER]] });
      const result = runScript([]);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trimEnd().split('\n').at(-1), expected, name);
    }
  });

  // Seen live 2026-12-20: `bash -c "tools/run_suites.sh ..."` under heavy.mjs replaced itself with the script; the
  // script's bash leads its own Git Bash session with init as parent, and its Windows parent (a helper of that exec) is
  // gone, while the stub that ran `-c` lives on under the job's launcher. A running job, not a leftover.
  test('orphans: a script a live `bash -c` stub replaced itself with is no orphan; without the stub it is', () => {
    const MSYS_BASH = `${GIT_TOOLS}\\bash.exe`;
    const SCRIPT_ARGUMENTS = 'tools/run_suites.sh -j 2 smoke_a smoke_b';
    const runningJob = [
      clientProcess(),
      processInfo(400, CLIENT, 'node.exe', 20 * MINUTE_MS, { p: NODE, c: `node heavy.mjs -- ${SCRIPT_ARGUMENTS}` }),
      processInfo(401, 400, 'bash.exe', 20 * MINUTE_MS, { p: GIT_LAUNCHER, c: `"${GIT_LAUNCHER}" -c "${SCRIPT_ARGUMENTS}"` }),
      processInfo(402, 401, 'bash.exe', 20 * MINUTE_MS, { p: MSYS_BASH, c: `"${MSYS_BASH}" -c "${SCRIPT_ARGUMENTS}"` }),
    ];
    const script = processInfo(403, MISSING_PARENT, 'bash.exe', 20 * MINUTE_MS - 1, { p: MSYS_BASH, c: `"${MSYS_BASH}" ${SCRIPT_ARGUMENTS}` });
    const godot = processInfo(404, 403, 'Godot_v4.7.2-stable_win64.exe', MINUTE_MS, { p: 'C:\\Apps\\Godot\\Godot_v4.7.2-stable_win64.exe' });
    const msysRows = [[501, 403, MSYS_INIT, 501], [502, 404, 501, 501]];

    writeState([...runningJob, script, godot], { msysRows });
    const live = runScript([]);
    assert.equal(live.status, 0, live.stderr);
    assert.deepEqual([...listedIds(live.stdout, 'STOP'), ...listedIds(live.stdout, 'ASK')], [], live.stdout);

    const STUB = 402;
    writeState([...runningJob.filter(processEntry => processEntry.i !== STUB), script, godot], { msysRows });
    const killed = runScript([]);
    assert.equal(killed.status, 0, killed.stderr);
    assert.deepEqual(listedIds(killed.stdout, 'STOP'), [403, 404], 'the stub is gone: the script was left behind');
  });

  // bash takes out quotes and fills in ~, variables and globs, so the program's arguments are not the stub's text
  test('orphans: a program with quotes, ~ or a variable in its live `bash -c` text is not listed; one the text does not name is ASK', () => {
    const MSYS_BASH = `${GIT_TOOLS}\\bash.exe`;
    const listedWith = (stubText, program, programArguments) => {
      const name = path.win32.basename(program);
      writeState([
        clientProcess(),
        processInfo(401, CLIENT, 'bash.exe', 91 * MINUTE_MS, { p: GIT_LAUNCHER, c: `"${GIT_LAUNCHER}" -c job` }),
        ...(stubText === null ? [] : [processInfo(402, 401, 'bash.exe', 90 * MINUTE_MS, { p: MSYS_BASH, c: `"${MSYS_BASH}" -c "${stubText}"` })]),
        processInfo(403, MISSING_PARENT, name, 80 * MINUTE_MS, { p: program, c: `"${program}" ${programArguments}` }),
      ], { msysRows: [[501, 403, MSYS_INIT, 501]] });
      const result = runScript([]);
      assert.equal(result.status, 0, result.stderr);
      return { stop: listedIds(result.stdout, 'STOP'), ask: listedIds(result.stdout, 'ASK') };
    };
    for (const [stubText, program, programArguments] of [
      ["grep -rE 'foo|bar' src docs", `${GIT_TOOLS}\\grep.exe`, '-rE foo|bar src docs'],
      ["tests/run.sh 'my case' all", MSYS_BASH, 'tests/run.sh "my case" all'],
      ['tests/run.sh $HOME/work/app all', MSYS_BASH, 'tests/run.sh /c/Users/me/work/app all'],
      ['node ~/.cfg/scripts/heavy.mjs -- npm test', NODE, 'C:/Users/me/.cfg/scripts/heavy.mjs -- npm test'],
      ['./t.sh', MSYS_BASH, './t.sh'],
    ]) {
      assert.deepEqual(listedWith(stubText, program, programArguments), { stop: [], ask: [] }, stubText);
      assert.deepEqual(listedWith(null, program, programArguments), { stop: [403], ask: [] }, `without the stub: ${stubText}`);
    }
    assert.deepEqual(listedWith('$RUNNER src docs', `${GIT_TOOLS}\\grep.exe`, 'src docs -r'), { stop: [], ask: [403] });
  });

  test('orphans: a STOP line takes the processes below it along, children first, and a console host stays', () => {
    writeState([
      // a heavy.mjs run whose caller is gone, with its job shell, the test run under it and a console host
      processInfo(400, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: `"${NODE}" C:\\Users\\u\\.cfg\\scripts\\heavy.mjs -- node tools/run-tests.mjs` }),
      processInfo(401, 400, 'node.exe', HOUR_MS - 1000, { p: NODE, c: 'node tools/run-tests.mjs' }),
      processInfo(402, 401, 'node.exe', HOUR_MS - 2000, { p: NODE, c: 'node --test a.test.mjs' }),
      processInfo(403, 400, 'conhost.exe', HOUR_MS - 1000, { p: 'C:\\Windows\\System32\\conhost.exe' }),
    ]);
    const result = runScript(['--stop', '402,401,400']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [400, 401, 402]);
    assert.deepEqual(wouldStop(result.stdout), [402, 401, 400]);
  });

  test('a program of the user below a sure leftover makes it ASK, names the program and is not stopped; key agents stay out', () => {
    const CODE = { p: 'C:\\Users\\me\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe' };
    const heavyRun = { p: NODE, c: `"${NODE}" C:\\Users\\me\\.cfg\\scripts\\heavy.mjs -- node tools/run.mjs` };
    const chrome = extra => ({ p: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', c: `chrome.exe ${extra}` });
    writeState([
      // an editor opened by a run whose caller is gone
      processInfo(999410, MISSING_PARENT, 'node.exe', HOUR_MS, heavyRun),
      processInfo(999411, 999410, 'cmd.exe', HOUR_MS - 1000, { p: 'C:\\Windows\\System32\\cmd.exe', c: 'cmd.exe /c code notes.md' }),
      processInfo(999412, 999411, 'Code.exe', HOUR_MS - 2000, CODE),
      // the user's own browser window below a run, and a test browser with a helper process of its own
      processInfo(999420, MISSING_PARENT, 'node.exe', HOUR_MS, heavyRun),
      processInfo(999421, 999420, 'chrome.exe', HOUR_MS - 1000, chrome('https://a.test')),
      processInfo(999430, MISSING_PARENT, 'node.exe', HOUR_MS, heavyRun),
      processInfo(999431, 999430, 'chrome.exe', HOUR_MS - 1000, chrome('--headless')),
      processInfo(999432, 999431, 'chrome.exe', HOUR_MS - 2000, chrome('--type=renderer')),
      processInfo(999433, 999430, 'git.exe', HOUR_MS - 1000, { p: 'C:\\Program Files\\Git\\cmd\\git.exe' }),
      processInfo(999434, 999430, 'ssh-agent.exe', HOUR_MS - 1000, { p: `${GIT_TOOLS}\\ssh-agent.exe` }),
    ]);
    const result = runScript(['--stop', '999430,999431,999432,999433']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [999410, 999420], result.stdout);
    const askLines = linesOf(result.stdout, 'ASK');
    assert.match(askLines[0], /Code\.exe below it may be the user's own/);
    assert.match(askLines[1], /chrome\.exe below it may be the user's own/);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [999430, 999431, 999432, 999433]);
    assert.deepEqual(wouldStop(result.stdout).sort(), [999430, 999431, 999432, 999433]);
  });

  test('Git Bash\'s table unreadable: nothing is a sure leftover, what looks parentless is ASK, and a note says so', () => {
    // a heavy.mjs run of a live Git Bash: Windows lists it with a parent that has exited
    const procs = [
      processInfo(999701, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: `"${NODE}" C:\\Users\\me\\.cfg\\scripts\\heavy.mjs -- npm test` }),
      processInfo(999702, 999701, 'sh.exe', HOUR_MS - 1000, { p: `${GIT_TOOLS}\\sh.exe`, c: 'sh -c "npm test"' }),
      processInfo(999703, 999701, 'node.exe', HOUR_MS - 1000, { p: NODE, c: 'node run.js' }),
    ];
    writeState(procs);
    fs.rmSync(msysFile);
    const result = runScript(['--stop', '999701,999703']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [], result.stdout);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [999701]);
    assert.match(linesOf(result.stdout, 'ASK')[0], /process table could not be read/);
    assert.match(result.stdout, /^note: Git Bash's process table could not be read/m);
    assert.deepEqual(wouldStop(result.stdout), []);
    // a Git program below may be a nohup job, which only the table shows
    assert.deepEqual(wouldStop(runScript(['--stop-ids', '999701']).stdout), [999703, 999701]);
    // a PC without Git Bash has no table to miss (on a PC with one, its real table does not hold these PIDs)
    const without = runScript([], { AGENT_SWEEP_MSYS_FILE: '', AGENT_GIT_BASH_PATH: '' });
    assert.deepEqual(listedIds(without.stdout, 'STOP'), [999701, 999702, 999703], without.stdout);
    assert.doesNotMatch(without.stdout, /^note:/m);
  });

  testIf(hasOpenSessionForms)('open sessions: with Git Bash\'s table unreadable an idle job is ASK, since not all that runs below it is known', () => {
    writeState([clientProcess(), shellJob(999551, 3 * HOUR_MS)]);
    fs.rmSync(msysFile);
    const result = runScript(['--stop', '999551']);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [999551], result.stdout);
    assert.match(linesOf(result.stdout, 'ASK')[0], /process table could not be read/);
    assert.deepEqual(wouldStop(result.stdout), []);
  });

  testIf(hasOpenSessionForms)('open sessions: an old idle job with a program of the user below it is ASK', () => {
    writeState([
      clientProcess(),
      shellJob(999541, 3 * HOUR_MS),
      processInfo(999542, 999541, 'notepad.exe', 3 * HOUR_MS - 1000, { p: 'C:\\Windows\\System32\\notepad.exe', c: 'notepad.exe notes.txt' }),
    ]);
    const result = runScript(['--stop', '999541']);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [999541], result.stdout);
    assert.match(result.stdout, /notepad\.exe below it may be the user's own/);
    assert.deepEqual(wouldStop(result.stdout), []);
  });

  testIf(hasOpenSessionForms)('open sessions: an old idle shell-tool job is STOP; busy, listening, looping, new or young ones are not', () => {
    const procs = [
      clientProcess(),
      // idle for 10 s, 3 h old, with an idle node under it
      shellJob(501, 3 * HOUR_MS),
      processInfo(502, 501, 'node.exe', 3 * HOUR_MS - 1000, { p: NODE, c: 'node server.js' }),
      // busy during the sample
      shellJob(503, 3 * HOUR_MS),
      // a dev server under it listens on a port
      shellJob(504, 3 * HOUR_MS),
      processInfo(505, 504, 'node.exe', 3 * HOUR_MS - 1000, { p: NODE, c: 'node dev.js' }),
      // a wait loop
      shellJob(506, 3 * HOUR_MS, { c: `${CLAUDE_BASH.slice(0, -1)} && until grep -q done log; do sleep 5; done"` }),
      // starts a new process during the sample
      shellJob(507, 3 * HOUR_MS),
      // too young
      shellJob(508, 30 * MINUTE_MS),
      // an MCP server of the session: not a shell-tool job
      processInfo(509, CLIENT, 'cmd.exe', 5 * HOUR_MS, { p: 'C:\\Windows\\System32\\cmd.exe', c: 'cmd.exe /d /s /c "npx @playwright/mcp@latest"' }),
      // the PowerShell tool's form, idle and old
      processInfo(510, CLIENT, 'cmd.exe', 3 * HOUR_MS, { p: 'C:\\Windows\\System32\\cmd.exe',
        c: 'cmd.exe /q /d /s /c ""chcp.com" 65001 >nul & "pwsh.exe" -NoProfile -NonInteractive -Command "$__claudeCodeScript = 1""' }),
      processInfo(511, 510, 'pwsh.exe', 3 * HOUR_MS - 1000, { p: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', c: 'pwsh.exe -NoProfile -NonInteractive -Command "$__claudeCodeScript = 1"' }),
      // a heavy.mjs job waiting in line for a slot: idle, still useful
      shellJob(513, 3 * HOUR_MS),
      processInfo(514, 513, 'node.exe', 3 * HOUR_MS - 1000, { p: NODE, c: `"${NODE}" C:/Users/u/.cfg/scripts/heavy.mjs -- npm test` }),
      // a monitor that follows a log
      shellJob(515, 3 * HOUR_MS),
      processInfo(516, 515, 'tail.exe', 3 * HOUR_MS - 1000, { p: `${GIT_TOOLS}\\tail.exe`, c: `"${GIT_TOOLS}\\tail.exe" -n 0 -f build.log` }),
    ];
    const later = procs.map(entry => (entry.i === 503 ? { ...entry, k: entry.k + 5000 } : entry));
    later.push(processInfo(512, 507, 'git.exe', 0, { p: 'C:\\Program Files\\Git\\cmd\\git.exe' }));
    writeState(procs, { secondProcs: later, listening: [[505, 3000]] });
    const result = runScript(['--stop', '501,502,510,511']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [501, 502, 510, 511]);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), [503, 504, 506, 507, 513, 515]);
    const askLine = id => linesOf(result.stdout, 'ASK').find(line => line.includes(` ${id} `));
    assert.match(askLine(504), /listens on port 3000/);
    assert.match(askLine(506), /wait or monitor loop/);
    assert.match(askLine(513), /heavy\.mjs job/);
    assert.match(askLine(515), /wait or monitor loop/);
    assert.deepEqual(wouldStop(result.stdout), [502, 501, 511, 510]);
  });

  testIf(hasOpenSessionForms)('open sessions: without a list of the ports in use an idle job is ASK, since it may be a dev server', () => {
    writeState([clientProcess(), shellJob(999571, 3 * HOUR_MS), processInfo(999572, 999571, 'node.exe', 3 * HOUR_MS - 1000, { p: NODE, c: 'node dev.js' })]);
    assert.deepEqual(listedIds(runScript([]).stdout, 'STOP'), [999571, 999572], 'with a list that does not name it');
    for (const unusable of ['', '\nActive Connections\n\n  Proto  Local Address  Foreign Address  State  PID\n', 'The requested operation requires elevation.\n']) {
      fs.writeFileSync(netstatFile, unusable);
      const result = runScript(['--stop', '999571,999572']);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(listedIds(result.stdout, 'ASK'), [999571], JSON.stringify(unusable));
      assert.match(linesOf(result.stdout, 'ASK')[0], /ports unknown/);
      assert.deepEqual(wouldStop(result.stdout), []);
    }
  });

  testIf(hasOpenSessionForms)('open sessions: a job that waits inside a script, follows a file or holds a nested session is ASK, though idle', () => {
    const age = 3 * HOUR_MS;
    const PWSH = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
    // what runs below each idle job shell: [PID, program, its command line]
    const waiting = [
      [999521, 'sleep.exe', { p: `${GIT_TOOLS}\\sleep.exe`, c: 'sleep 60' }],
      [999523, 'tail.exe', { p: `${GIT_TOOLS}\\tail.exe`, c: 'tail -fn 100 build.log' }],
      [999525, 'tail.exe', { p: `${GIT_TOOLS}\\tail.exe`, c: 'tail -200f build.log' }],
      [999527, 'pwsh.exe', { p: PWSH, c: 'pwsh -NoProfile -Command "gc build.log -Wait"' }],
      [999529, 'pwsh.exe', { p: PWSH, c: 'pwsh -NoProfile -Command "cat build.log -Tail 5 -Wait"' }],
      [999531, target.client.clientProcessNames[0], { c: 'client -p "review the diff"' }],
    ];
    const finished = [
      [999533, 'tail.exe', { p: `${GIT_TOOLS}\\tail.exe`, c: 'tail -n 5 build-final.log' }],
      [999535, 'pwsh.exe', { p: PWSH, c: 'pwsh -NoProfile -Command "gc build.log -Tail 5"' }],
    ];
    writeState([
      clientProcess(),
      ...[...waiting, ...finished].flatMap(([id, name, extra]) => [shellJob(id - 1, age), processInfo(id, id - 1, name, age - 1000, extra)]),
    ]);
    const result = runScript([]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(listedIds(result.stdout, 'ASK'), waiting.map(([id]) => id - 1), result.stdout);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), finished.flatMap(([id]) => [id - 1, id]));
    const askLine = id => linesOf(result.stdout, 'ASK').find(line => line.includes(` ${id} `));
    assert.match(askLine(999520), /waits in a sleep/);
    assert.match(askLine(999530), /a session of this client below it/);
  });

  testIf(hasOpenSessionForms)('--stop stops only the named STOP lines: a job listed as ASK stays, though its next sample is quiet', () => {
    const jobs = [clientProcess(), shellJob(999561, 3 * HOUR_MS), shellJob(999562, 3 * HOUR_MS), shellJob(999563, 3 * HOUR_MS)];
    const busyIn = (...ids) => jobs.map(entry => (ids.includes(entry.i) ? { ...entry, k: 900 } : entry));
    writeState(jobs, { secondProcs: busyIn(999561) });
    const listed = runScript([]);
    assert.deepEqual(listedIds(listed.stdout, 'ASK'), [999561], listed.stdout);
    assert.deepEqual(listedIds(listed.stdout, 'STOP'), [999562, 999563]);
    assert.match(listed.stdout, /--stop 999562,999563 stops the STOP lines/);
    // the next sample falls into a pause of 999561, while 999563 works again; 999564 ended by itself
    writeState(jobs, { secondProcs: busyIn(999563) });
    const result = runScript(['--stop', '999562,999563,999564']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(wouldStop(result.stdout), [999562], result.stdout);
    assert.match(result.stdout, /^left running 999563 bash\.exe \(now an ASK line/m);
    assert.match(result.stdout, /^left running 999561 bash\.exe \(a STOP line of this list that was not named/m);
    assert.match(result.stdout, /^gone 999564 /m);
  });

  test('--stop leaves a process it was not given running, also one below a named line, and names one that is no leftover any more', () => {
    const heavyRun = processInfo(999405, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: `"${NODE}" C:\\Users\\me\\.cfg\\scripts\\heavy.mjs -- npm test` });
    writeState([
      heavyRun,
      processInfo(999406, 999405, 'node.exe', HOUR_MS - 1000, { p: NODE, c: 'node run.js' }),
      processInfo(999407, 999405, 'node.exe', 1000, { p: NODE, c: 'node started-after-the-list.js' }),
      processInfo(999200, 1, 'explorer.exe', 9 * HOUR_MS, { p: 'C:\\Windows\\explorer.exe' }),
      processInfo(999408, 999200, 'node.exe', HOUR_MS, { p: NODE }),
    ]);
    const result = runScript(['--stop', '999405,999406,999408']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(wouldStop(result.stdout), [999406, 999405], result.stdout);
    assert.match(result.stdout, /^left running 999407 node\.exe /m);
    assert.match(result.stdout, /^left running 999408 node\.exe \(no STOP line any more\)/m);
  });

  testIf(hasOpenSessionForms)('open sessions: --min-age-minutes lowers the age a job must reach', () => {
    writeState([clientProcess(), shellJob(601, 30 * MINUTE_MS)]);
    assert.deepEqual(listedIds(runScript([]).stdout, 'STOP'), []);
    assert.deepEqual(listedIds(runScript(['--min-age-minutes', '20']).stdout, 'STOP'), [601]);
    // the printed stop command keeps the age: without it 601 is no line at all
    assert.match(runScript(['--min-age-minutes', '20']).stdout, /--stop 601 --min-age-minutes 20 stops the STOP lines/);
  });

  testIf(!hasOpenSessionForms)('open sessions: a client without shellToolForms judges only orphans', () => {
    writeState([clientProcess(), shellJob(701, 5 * HOUR_MS), processInfo(702, CLIENT, 'node.exe', 5 * HOUR_MS, { p: NODE })]);
    const result = runScript([]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual([...listedIds(result.stdout, 'STOP'), ...listedIds(result.stdout, 'ASK')], []);
    assert.match(result.stdout, /^open sessions not checked: /m);
  });

  testIf(hasOpenSessionForms)('open sessions: a client with shellToolForms does not say that they were not checked', () => {
    writeState([clientProcess()]);
    assert.doesNotMatch(runScript([]).stdout, /not checked/);
  });

  testIf(hasOpenSessionForms)('orphans: a shell-tool job whose session process is gone is STOP with its children', () => {
    writeState([
      processInfo(801, MISSING_PARENT, 'bash.exe', HOUR_MS, { p: GIT_LAUNCHER, c: CLAUDE_BASH }),
      processInfo(802, 801, 'node.exe', HOUR_MS - 1000, { p: NODE, c: 'node server.js' }),
    ]);
    const result = runScript(['--stop', '801,802']);
    assert.deepEqual(listedIds(result.stdout, 'STOP'), [801, 802]);
    assert.deepEqual(wouldStop(result.stdout), [802, 801]);
  });

  fullRunTest(target)('--stop-ids stops an approved ASK line with what is below it, and refuses a PID that starts no line', () => {
    writeState([
      processInfo(901, MISSING_PARENT, 'python.exe', HOUR_MS, { p: 'C:\\Python\\python.exe', c: 'python serve.py' }),
      processInfo(902, 901, 'blender.exe', HOUR_MS - 1000, { p: 'C:\\Blender\\blender.exe', c: 'blender --background --api-key=abcdef' }),
      processInfo(904, 902, 'python.exe', HOUR_MS - 2000, { p: 'C:\\Python\\python.exe', c: 'python worker.py' }),
      processInfo(903, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: 'node other.js' }),
    ]);
    const listed = runScript([]);
    assert.deepEqual(listedIds(listed.stdout, 'ASK'), [901, 903]);
    assert.match(linesOf(listed.stdout, 'ASK')[0], /\(\+2 below\)/);
    // each program that stops with it is named, on lines that are no ASK line of their own
    assert.match(listed.stdout, /^ +below 901: 902 {2}blender\.exe .*\| blender --background --api-key=\*\*\*$/m);
    assert.match(listed.stdout, /^ +below 901: 904 {2}python\.exe .*\| python worker\.py$/m);
    const approved = runScript(['--stop-ids', '901']);
    assert.equal(approved.status, 0, approved.stderr);
    assert.deepEqual(wouldStop(approved.stdout), [904, 902, 901]);
    // 902 is listed only below 901: approving it alone, or an unknown PID, stops nothing
    for (const id of ['902', '903,123456']) {
      const refused = runScript(['--stop-ids', id]);
      assert.equal(refused.status, 2);
      assert.match(refused.stdout, /refused: \d+ starts no STOP or ASK line/);
      assert.deepEqual(wouldStop(refused.stdout), []);
    }
  });

  fullRunTest(target)('the listing masks secrets in command lines', () => {
    writeState([processInfo(950, MISSING_PARENT, 'node.exe', HOUR_MS, { p: NODE, c: 'node deploy.js --token s3cr3tvalue123 --api-key=abcdef' })]);
    const result = runScript([]);
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /s3cr3tvalue123|abcdef/);
    assert.match(result.stdout, /--token \*\*\*/);
  });

  fullRunTest(target)('bad arguments exit 2 and stop nothing', () => {
    writeState([processInfo(960, MISSING_PARENT, 'find.exe', MINUTE_MS, { p: `${GIT_TOOLS}\\find.exe` })], { msysRows: [[43, 960, DEAD_LEADER, DEAD_LEADER]] });
    for (const args of [['--stop'], ['--stop', '--min-age-minutes', '20'], ['--stop', '960,x'], ['--stop-ids'], ['--stop-ids', '1,x'], ['--min-age-minutes', '0'], ['--force']]) {
      const result = runScript(args);
      assert.equal(result.status, 2, `${args.join(' ')}: ${result.stdout}`);
      assert.deepEqual(wouldStop(result.stdout), []);
    }
  });

  function startTime(pid) {
    const script = `([DateTimeOffset](Get-Process -Id ${pid}).StartTime).ToUnixTimeMilliseconds()`;
    return Number(spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }).stdout.trim());
  }

  fullRunTest(target)('--stop stops a real process by its PID, and leaves one whose start time no longer matches (exit 1)', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
    const kept = spawn('ping', ['-n', '30', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
    const stopped = spawn('ping', ['-n', '30', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
    const keptDone = new Promise(resolve => kept.on('close', resolve));
    const stoppedDone = new Promise(resolve => stopped.on('close', resolve));
    try {
      // listed as orphaned Playwright MCP servers; the first with a start time that no longer matches, as after PID reuse
      const mcpServer = { p: NODE, c: 'node C:\\x\\npx\\node_modules\\@playwright/mcp\\cli.js' };
      writeState([
        processInfo(kept.pid, MISSING_PARENT, 'node.exe', 0, { ...mcpServer, t: startTime(kept.pid) - 5000 }),
        processInfo(stopped.pid, MISSING_PARENT, 'node.exe', 0, { ...mcpServer, t: startTime(stopped.pid) }),
      ]);
      const result = runScript(['--stop', `${kept.pid},${stopped.pid}`], { AGENT_SWEEP_DRY: '0' });
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.match(result.stdout, new RegExp(`^stopped ${stopped.pid} `, 'm'));
      assert.match(result.stdout, new RegExp(`^not stopped ${kept.pid} `, 'm'));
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
});
