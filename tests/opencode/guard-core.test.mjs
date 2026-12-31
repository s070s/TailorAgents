// Checks the OpenCode 2 plugin (plugins/guards.js and hooks/guard-core.mjs): how OpenCode's hooks and events reach the
// guard scripts of hooks/cc/ and what comes back. The hooks get a fake plugin context with the shape OpenCode 2 passes
// (location, tool, permission, shell, session, event; probed against OpenCode 2.0.29, docs/OPENCODE-FACTS.md). The
// scripts run for real, in a scratch config dir that holds a copy of hooks/ and env.json, with TEMP/TMP, the sweep (dry,
// no child, an empty process list) and a temp git repo all inside a scratch folder, so the real OpenCode config dir, %TEMP%\opencode and every
// real process stay untouched. The tree is a scratch render of the opencode client.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fillPlaceholders, loadCases, placeholderValues } from '../core/pre-bash-cases.mjs';
import { REPO_DIR, SCRATCH_BASE, renderClients } from '../support/rendered-clients.mjs';

const TREE_DIR = renderClients(['opencode'])[0].treeDir;
const SOURCE_DIR = TREE_DIR;
const GIT_TIMEOUT_MS = 30000;
// Built from parts, so this file itself does not look like it silences a check to the pre-edit-write guard.
const TS_SILENCER = '// @ts-' + 'ignore';
const FOCUSED_TEST = 'it.' + 'only("x", () => {})';
const LINT_SILENCER = '// eslint-' + 'disable-next-line';

const testDir = path.join(SCRATCH_BASE, `test-${crypto.randomBytes(6).toString('hex')}`);
const configDir = path.join(testDir, 'config');
const tempDir = path.join(testDir, 'tmp');
const projectDir = path.join(testDir, 'project');
fs.mkdirSync(path.join(tempDir, 'opencode'), { recursive: true });
fs.mkdirSync(configDir, { recursive: true });
fs.mkdirSync(projectDir, { recursive: true });
fs.cpSync(path.join(SOURCE_DIR, 'hooks'), path.join(configDir, 'hooks'), { recursive: true });
fs.copyFileSync(path.join(SOURCE_DIR, 'env.json'), path.join(configDir, 'env.json'));
// the shell the installer sets (Git Bash): the plugin reads the shell tool's dialect from it
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const WINDOWS_POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
fs.writeFileSync(path.join(configDir, 'opencode.json'), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(SOURCE_DIR, 'opencode.json'), 'utf8')), shell: GIT_BASH }, null, 2)}\n`);
// the child scripts and the module itself read TEMP at start: set it before the module is imported
// ProgramData holds OpenCode's system config: a scratch one, so a real %ProgramData%\opencode never changes a result
const systemConfigParent = path.join(testDir, 'program-data');
fs.mkdirSync(path.join(systemConfigParent, 'opencode'), { recursive: true });
// the sweeps the plugin starts read an empty process list, so no real busy orphan is queued into a prompt note
const sweepStateFile = path.join(testDir, 'sweep-state.json');
const sweepMsysFile = path.join(testDir, 'sweep-msys.txt');
fs.writeFileSync(sweepStateFile, '{"procs":[]}');
fs.writeFileSync(sweepMsysFile, '');
Object.assign(process.env, { TEMP: tempDir, TMP: tempDir, TMPDIR: tempDir, ProgramData: systemConfigParent, AGENT_SWEEP_DRY: '1', AGENT_SWEEP_NO_CHILD: '1',
  AGENT_SWEEP_STATE_FILE: sweepStateFile, AGENT_SWEEP_MSYS_FILE: sweepMsysFile });
const core = await import(pathToFileURL(path.join(configDir, 'hooks', 'guard-core.mjs')).href);
const plugin = await import(pathToFileURL(path.join(SOURCE_DIR, 'plugins', 'guards.js')).href);

const openGuards = [];

function git(...args) {
  const result = spawnSync('git', ['-C', projectDir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

before(() => {
  git('init', '-b', 'main');
  fs.writeFileSync(path.join(projectDir, 'readme.md'), 'x\n');
  git('add', 'readme.md');
  git('commit', '-m', 'first');
});

after(async () => {
  for (const guards of openGuards) await guards.cleanup();
  fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
});

// An event stream like ctx.event.subscribe: events pushed in arrive in order until the signal aborts.
function eventChannel() {
  const queue = [];
  let wake = null;
  return {
    push(event) {
      queue.push(event);
      if (wake) wake();
    },
    subscribe({ signal } = {}) {
      return {
        async *[Symbol.asyncIterator]() {
          if (signal) signal.addEventListener('abort', () => { if (wake) wake(); });
          while (!(signal && signal.aborted)) {
            if (queue.length > 0) {
              yield queue.shift();
              continue;
            }
            await new Promise(resolve => { wake = resolve; });
            wake = null;
          }
        },
      };
    },
  };
}

// The plugin context OpenCode 2 hands a plugin's setup(), reduced to what the guards use; hooks are kept by name.
function fakeContext(directory = projectDir) {
  const hooks = {};
  const synthetic = [];
  // ctx.session.get: the session infos a test sets (parentID, agent) and the ids looked up
  const sessionInfos = new Map();
  const lookups = [];
  const events = eventChannel();
  const domain = name => ({
    hook: async (hookName, callback) => {
      hooks[`${name}.${hookName}`] = callback;
      return { dispose: async () => {} };
    },
  });
  return {
    hooks,
    synthetic,
    sessionInfos,
    lookups,
    events,
    location: { directory, project: { id: 'p', directory } },
    tool: domain('tool'),
    permission: domain('permission'),
    shell: domain('shell'),
    session: {
      ...domain('session'),
      synthetic: async input => { synthetic.push(input); return { id: 'msg_synthetic', ...input }; },
      get: async ({ sessionID }) => { lookups.push(sessionID); return { id: sessionID, ...(sessionInfos.get(sessionID) || {}) }; },
    },
    event: { subscribe: options => events.subscribe(options) },
  };
}

async function newGuards(options = {}) {
  const ctx = fakeContext(options.directory);
  const cleanup = await core.createGuards({ configDir: options.configDir || configDir, ctx, nodeCommand: options.nodeCommand || null });
  const guards = { ctx, cleanup, hooks: ctx.hooks };
  openGuards.push(guards);
  return guards;
}

// hooks.log of the scratch TEMP: a guard script that crashed logs "<hook>: error: ..." there, and a crash must fail a
// test even where the call's outcome looks right.
const HOOK_LOG_FILE = path.join(tempDir, 'opencode', 'hooks.log');

function hookLogSize() {
  try {
    return fs.statSync(HOOK_LOG_FILE).size;
  } catch {
    return 0;
  }
}

function assertNoGuardCrashSince(size) {
  if (hookLogSize() === 0) return;
  const content = fs.readFileSync(HOOK_LOG_FILE);
  const appended = (content.length >= size ? content.subarray(size) : content).toString('utf8');
  assert.deepEqual(appended.split('\n').filter(line => /: error: /.test(line)), [], 'a guard logged an internal error');
}

// core.runGuardScript, failing the test when a guard script logged a crash meanwhile.
async function runGuardScript(...args) {
  const logSizeBefore = hookLogSize();
  const result = await core.runGuardScript(...args);
  assertNoGuardCrashSince(logSizeBefore);
  return result;
}

// `crashes`: the test makes the guard fail on purpose, so a failure must be logged instead.
let callCounter = 0;
async function beforeCall(guards, tool, input, options = {}) {
  callCounter += 1;
  const event = { tool, sessionID: options.sessionID || 's1', agent: options.agent || 'build', messageID: 'msg_1', id: options.id || `call-${callCounter}`, input };
  const logSizeBefore = hookLogSize();
  try {
    await guards.hooks['tool.execute.before'](event);
  } finally {
    if (options.crashes) assert.throws(() => assertNoGuardCrashSince(logSizeBefore), /internal error/, 'the failure is logged');
    else assertNoGuardCrashSince(logSizeBefore);
  }
  return event;
}

function evaluation(callId, effect = 'allow', action = 'shell') {
  return { sessionID: 's1', agent: 'build', action, resources: ['x'], source: { type: 'tool', messageID: 'msg_1', id: callId }, effect };
}

// A user prompt, a model request (session start) and the turn's text, as OpenCode 2 reports them.
async function startTurn(guards, sessionID, agent, text = 'go') {
  await guards.hooks['session.prompt']({ sessionID, messageID: `msg_${sessionID}`, prompt: { text, files: [] }, delivery: 'steer' });
  await guards.hooks['session.context']({ sessionID, agent, system: [], messages: [], tools: {}, options: {} });
}

// Events carry their fields under `data` (OpenCode 2.3's types); `field: 'properties'` sends them as 2.0.29 did.
async function finishTurn(guards, sessionID, assistantText, { field = 'data' } = {}) {
  if (assistantText !== undefined) guards.ctx.events.push({ type: 'session.text.ended', [field]: { sessionID, assistantMessageID: 'a1', ordinal: 0, text: assistantText } });
  guards.ctx.events.push({ type: 'session.execution.succeeded', [field]: { sessionID } });
  await eventsDelivered(guards);
}

// The stream delivers in a later tick; then wait for the stop checks it started.
async function eventsDelivered(guards) {
  for (let tick = 0; tick < 3; tick++) await new Promise(resolve => setImmediate(resolve));
  await guards.cleanup.whenIdle();
}

// A child session as OpenCode 2.3 announces it: session.created with the parent's id.
async function createChildSession(guards, sessionID, parentID) {
  guards.ctx.events.push({ type: 'session.created', data: { sessionID, parentID } });
  await eventsDelivered(guards);
}

// A stand-in guard script: it reads its payload, records its start and end in calls.log next to it ({ name: script and
// arguments, source: the payload's source, at, time }), waits delayMs, then prints stdout and exits with exitCode. With
// copyTranscript it keeps a copy of the payload's transcript file as transcript.jsonl.
function stubScript({ delayMs = 0, stdout = '', exitCode = 0, copyTranscript = false } = {}) {
  return `const fs = require('fs');
const path = require('path');
const name = [path.basename(__filename), ...process.argv.slice(2)].join(' ');
const record = (payload, at) => fs.appendFileSync(path.join(__dirname, 'calls.log'), JSON.stringify({ name, source: payload.source, at, time: Date.now(), cwd: process.cwd() }) + '\\n');
let text = '';
process.stdin.on('data', chunk => { text += chunk; });
process.stdin.on('end', () => {
  const payload = JSON.parse(text || '{}');
  record(payload, 'start');
  if (${copyTranscript} && payload.transcript_path) fs.copyFileSync(payload.transcript_path, path.join(__dirname, 'transcript.jsonl'));
  setTimeout(() => {
    record(payload, 'end');
    process.stdout.write(${JSON.stringify(stdout)});
    process.exitCode = ${exitCode};
  }, ${delayMs});
});
`;
}

// A config dir whose hooks/cc holds only the given stand-in scripts ({ 'pre-bash.js': stubScript(), ... }).
function stubConfig(name, scripts) {
  const folder = path.join(testDir, name);
  fs.mkdirSync(path.join(folder, 'hooks', 'cc'), { recursive: true });
  for (const [scriptName, body] of Object.entries(scripts)) fs.writeFileSync(path.join(folder, 'hooks', 'cc', scriptName), body);
  return folder;
}

// The runs of one stand-in script recorded in calls.log, as { name, source, start, end } (end null while it runs).
function stubRuns(folder, name) {
  const file = path.join(folder, 'hooks', 'cc', 'calls.log');
  if (!fs.existsSync(file)) return [];
  const entries = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line)).filter(entry => entry.name === name);
  const runs = entries.filter(entry => entry.at === 'start').map(entry => ({ name, source: entry.source, start: entry.time, end: null, cwd: entry.cwd }));
  entries.filter(entry => entry.at === 'end').forEach((entry, index) => { if (runs[index]) runs[index].end = entry.time; });
  return runs;
}

test('plugins/guards.js default-exports an OpenCode 2 plugin definition that registers the hooks', async () => {
  assert.deepEqual(Object.keys(plugin), ['default']);
  assert.equal(typeof plugin.default.id, 'string');
  assert.equal(typeof plugin.default.setup, 'function');
  const ctx = fakeContext();
  const cleanup = await plugin.default.setup(ctx);
  openGuards.push({ cleanup });
  for (const name of ['tool.execute.before', 'tool.execute.after', 'permission.evaluate', 'shell.create.before',
    'session.prompt', 'session.context', 'session.compaction']) {
    assert.equal(typeof ctx.hooks[name], 'function', name);
  }
  assert.equal(typeof cleanup, 'function');
});

test('the shell tool: a blocked command throws the guard message, an allowed one passes', async () => {
  const guards = await newGuards();
  await assert.rejects(beforeCall(guards, 'shell', { command: 'find / -name x' }), /hook pre-bash: find is blocked/);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git stash' }), /pre-bash/);
  await beforeCall(guards, 'shell', { command: 'git status -sb' });
  await beforeCall(guards, 'shell', { command: 'echo hi', workdir: projectDir });
  // OpenCode 2.3's shell tool has background: true, so the hint names the shell tool and that flag, not a bash tool
  await assert.rejects(beforeCall(guards, 'shell', { command: 'npm run dev', background: true }), /dev servers are not started from the shell tool, .*background: true/);
});

test('the edit tools: lockfiles, secret files and silenced checks are refused, plain edits pass', async () => {
  const guards = await newGuards();
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(projectDir, 'package-lock.json'), content: '{}' }), /lockfiles are generated/);
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(projectDir, '.env'), content: 'A=1' }), /secret file/);
  await assert.rejects(beforeCall(guards, 'edit', { path: path.join(projectDir, 'a.ts'), oldString: 'x', newString: `${TS_SILENCER}\nx` }), /silences a check/);
  await assert.rejects(beforeCall(guards, 'edit', { path: path.join(projectDir, 'a.test.ts'), oldString: 'a', newString: FOCUSED_TEST }), /silences a check|focuses/);
  await beforeCall(guards, 'edit', { path: path.join(projectDir, 'a.ts'), oldString: 'x', newString: 'y' });
  await beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'text' });
});

test('patch: every file of the patch is checked', async () => {
  const guards = await newGuards();
  const patchText = ['*** Begin Patch', '*** Update File: src/a.ts', '@@', '-const a = 1;', '+const a = 2;', '*** Update File: yarn.lock', '@@', '-x', '+y', '*** End Patch'].join('\n');
  await assert.rejects(beforeCall(guards, 'patch', { patchText }), /lockfiles are generated/);
  const silencing = ['*** Begin Patch', '*** Add File: src/b.ts', `+${LINT_SILENCER}`, '+const b = 1;', '*** End Patch'].join('\n');
  await assert.rejects(beforeCall(guards, 'patch', { patchText: silencing }), /silences a check/);
});

test('tools the guards do not know are left alone', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'webfetch', { url: 'https://example.com/' });
  await beforeCall(guards, 'shell', undefined);
});

test('the read tools: another client\'s folders are refused, the project and the own folders pass', async () => {
  const guards = await newGuards();
  const client = JSON.parse(fs.readFileSync(path.join(configDir, 'hooks', 'cc', 'client.json'), 'utf8'));
  const foreignConfig = path.join(os.homedir(), client.foreignRoots.find(root => root.startsWith('~/')).slice(2));
  const foreignTemp = path.join(tempDir, client.foreignRoots.find(root => root.startsWith('<temp>/')).slice('<temp>/'.length));
  await assert.rejects(beforeCall(guards, 'read', { path: path.join(foreignConfig, 'settings.json') }), /hook pre-read: .* belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'glob', { pattern: '**/*.md', path: foreignConfig }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'grep', { pattern: 'x', path: foreignTemp }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'list', { path: foreignConfig }), /belongs to another agent client/);
  await beforeCall(guards, 'read', { path: path.join(projectDir, 'readme.md') });
  await beforeCall(guards, 'read', { path: 'readme.md' });
  await beforeCall(guards, 'grep', { pattern: foreignConfig.replace(/\\/g, '/'), path: projectDir });
  await beforeCall(guards, 'read', { path: path.join(tempDir, 'opencode', 'x.txt') });
});

test('the plan agent gets the plan-mode refusal for ask-first commands; other agents get OpenCode\'s dialog', async () => {
  const guards = await newGuards();
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'plan' }), /plan mode is read-only: .*git push/);
  // a helper's push: only the releaser's goes on to the permission dialog
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'implementer', sessionID: 'helper-session' }), /only the releaser pushes/);
  await beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'releaser', sessionID: 'releaser-session' });
  const call = await beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'build' });
  const permission = evaluation(call.id);
  guards.hooks['permission.evaluate'](permission);
  assert.equal(permission.effect, 'ask');
  assert.match(permission.message, /^hook pre-bash: .*git push/);
  assert.equal(core.modeForAgent('plan'), 'plan');
  assert.equal(core.modeForAgent('build'), 'default');
  assert.equal(core.modeForAgent(undefined), 'default');
});

// OpenCode 2 lets the plugin raise a call's permission to "ask", so every form pre-bash asks about gets the dialog: the
// wrapped forms (bash -c, xargs, env prefixes) that no pattern of opencode.json can see through included.
test('every ask case of pre-bash.cases.json becomes OpenCode\'s permission dialog, never a silent run', async () => {
  const values = placeholderValues(SOURCE_DIR, REPO_DIR);
  const cases = loadCases()
    // a case with its own environment (a git alias set through GIT_CONFIG_*) asks only with it
    .filter(testCase => testCase.expect === 'ask' && !testCase.cwd && !testCase.env)
    .map(testCase => ({ ...testCase, command: fillPlaceholders(testCase.command, values) }))
    .filter(testCase => testCase.command !== null);
  assert.ok(cases.length >= 30, `${cases.length} ask cases`);
  const guards = await newGuards();
  try {
    for (const testCase of cases) {
      process.env.OPENCODE_GUARDS_DIALECT = testCase.tool === 'PowerShell' ? 'powershell' : 'bash';
      const call = await beforeCall(guards, 'shell', { command: testCase.command });
      const permission = evaluation(call.id);
      guards.hooks['permission.evaluate'](permission);
      assert.equal(permission.effect, 'ask', testCase.command);
    }
  } finally {
    delete process.env.OPENCODE_GUARDS_DIALECT;
  }
  for (const command of ['bash -c "git push"', 'xargs rm', 'env X=1 rm -rf build']) {
    const call = await beforeCall(guards, 'shell', { command });
    const permission = evaluation(call.id);
    guards.hooks['permission.evaluate'](permission);
    assert.equal(permission.effect, 'ask', command);
  }
});

// The dialect once came only from a variable nothing set: a PowerShell shell tool was read as Bash, and Start-Process
// git stash ran unchecked.
test('the shell tool\'s dialect comes from the shell of the config files, the project\'s last', async () => {
  const powershellProject = path.join(testDir, 'pwsh-project');
  fs.mkdirSync(powershellProject, { recursive: true });
  fs.writeFileSync(path.join(powershellProject, 'opencode.json'), JSON.stringify({ shell: WINDOWS_POWERSHELL }));
  const powershell = await newGuards({ directory: powershellProject });
  await assert.rejects(beforeCall(powershell, 'shell', { command: 'Start-Process git stash' }), /hook pre-bash: /);
  // a .opencode/ config beats the project's direct files; comments and trailing commas are JSONC
  const bashProject = path.join(testDir, 'bash-project');
  fs.mkdirSync(path.join(bashProject, '.opencode'), { recursive: true });
  fs.writeFileSync(path.join(bashProject, 'opencode.jsonc'), `{\n  // mine\n  "shell": ${JSON.stringify(WINDOWS_POWERSHELL)},\n}\n`);
  fs.writeFileSync(path.join(bashProject, '.opencode', 'opencode.json'), JSON.stringify({ shell: 'C:/Program Files/Git/bin/bash.exe' }));
  assert.equal(core.configuredShell(configDir, bashProject), 'C:/Program Files/Git/bin/bash.exe');
  assert.equal(core.configuredShell(configDir, powershellProject), WINDOWS_POWERSHELL);
  assert.equal(core.configuredShell(configDir, projectDir), GIT_BASH, 'the config dir\'s own');
  assert.equal(core.configuredShell(path.join(testDir, 'nowhere'), path.join(testDir, 'nowhere')), null);
  assert.equal(core.shellDialectOf(null, 'win32'), 'PowerShell', 'OpenCode\'s own default on Windows: Windows PowerShell 5.1');
  assert.equal(core.shellDialectOf(null, 'linux'), 'Bash');
  for (const shell of ['pwsh', 'pwsh.exe', 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', '"C:\\x\\powershell.exe" -NoLogo']) assert.equal(core.shellDialectOf(shell), 'PowerShell', shell);
  for (const shell of [GIT_BASH, 'C:\\tools\\pwsh-wrapper\\bash.exe', '/bin/sh', '"C:\\Program Files\\Git\\bin\\bash.exe" --login']) assert.equal(core.shellDialectOf(shell), 'Bash', shell);
  for (const shell of ['cmd.exe', 'C:\\Windows\\System32\\cmd.exe', '/bin/zsh', 'nu']) assert.equal(core.shellDialectOf(shell), null, shell);
  assert.deepEqual(core.parseJsonc('{ "a": "x // y", /* c */ "b": [1, 2,], }'), { a: 'x // y', b: [1, 2] });
  assert.deepEqual(core.parseJsonc('{ "a": "q\\" ,}" }'), { a: 'q" ,}' });
});

// OpenCode searches from the project folder up to the drive root, also above a git root (config docs)
test('a project config above the git root counts, a closer one wins, and the config and system dirs are not read twice', () => {
  const outer = path.join(testDir, 'above-root');
  const repo = path.join(outer, 'repo');
  const plain = path.join(outer, 'plain', 'sub');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(plain, { recursive: true });
  fs.writeFileSync(path.join(outer, 'opencode.json'), JSON.stringify({ shell: WINDOWS_POWERSHELL }));
  assert.equal(core.configuredShell(configDir, repo), WINDOWS_POWERSHELL, 'above the git root');
  assert.equal(core.configuredShell(configDir, plain), WINDOWS_POWERSHELL, 'outside a repo');
  fs.writeFileSync(path.join(repo, 'opencode.json'), JSON.stringify({ shell: GIT_BASH }));
  assert.equal(core.configuredShell(configDir, repo), GIT_BASH, 'the closer file wins');
  fs.mkdirSync(path.join(outer, '.opencode'));
  fs.writeFileSync(path.join(outer, '.opencode', 'opencode.json'), JSON.stringify({ shell: 'cmd.exe' }));
  assert.equal(core.configuredShell(configDir, repo), 'cmd.exe', 'every .opencode/ file comes after every direct file');
  for (const ownDir of [configDir, path.join(systemConfigParent, 'opencode')]) {
    const files = core.configFiles(configDir, path.join(ownDir, 'work'));
    assert.equal(files.filter(file => file === path.join(ownDir, 'opencode.json')).length, 1, ownDir);
  }
});

// OpenCode 2.3.0's order, listed by `opencode-cli debug config` (docs/OPENCODE-FACTS.md section 11, "Config order"): the
// config dir's files (OPENCODE_CONFIG_DIR takes the dir's place), OPENCODE_CONFIG, the project's, its .opencode/ ones,
// then the system config. The last file that sets a shell wins.
test('config files follow OpenCode\'s order:OPENCODE_CONFIG_DIR replaces the config dir, the system config comes last', async () => {
  const customDir = path.join(testDir, 'custom-config-dir');
  const customFile = path.join(testDir, 'custom-config.json');
  const systemConfig = path.join(systemConfigParent, 'opencode', 'opencode.json');
  const project = path.join(testDir, 'order-project');
  fs.mkdirSync(customDir, { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  // the folders above the project are read too; what this PC holds there is not the test's
  const isAbove = file => {
    const parent = path.dirname(file);
    const folder = path.basename(parent) === '.opencode' ? path.dirname(parent) : parent;
    const below = path.relative(folder, project);
    return path.basename(file).startsWith('opencode.') && below !== '' && !below.startsWith('..') && !path.isAbsolute(below);
  };
  const names = files => files.filter(file => !isAbove(file)).map(file => path.relative(testDir, file).replaceAll('\\', '/'));
  try {
    assert.deepEqual(names(core.configFiles(configDir, project)), [
      'config/opencode.json', 'config/opencode.jsonc', 'order-project/opencode.json', 'order-project/opencode.jsonc',
      'order-project/.opencode/opencode.json', 'order-project/.opencode/opencode.jsonc',
      'program-data/opencode/opencode.json', 'program-data/opencode/opencode.jsonc',
    ]);
    process.env.OPENCODE_CONFIG_DIR = customDir;
    process.env.OPENCODE_CONFIG = customFile;
    assert.deepEqual(names(core.configFiles(configDir, project)).slice(0, 4), [
      'custom-config-dir/opencode.json', 'custom-config-dir/opencode.jsonc', 'custom-config.json', 'order-project/opencode.json',
    ], 'the custom dir instead of the config dir, then the custom file');
    delete process.env.OPENCODE_CONFIG;
    // the config dir's own Git Bash is not read while OPENCODE_CONFIG_DIR replaces it
    fs.writeFileSync(path.join(customDir, 'opencode.json'), JSON.stringify({ shell: WINDOWS_POWERSHELL }));
    assert.equal(core.configuredShell(configDir, project), WINDOWS_POWERSHELL);
    assert.deepEqual(core.configuredDialect(configDir, project), { dialect: 'PowerShell', unsupported: false });
    // the system config wins over the project's file, as OpenCode lists it last
    fs.writeFileSync(path.join(project, 'opencode.json'), JSON.stringify({ shell: GIT_BASH }));
    fs.writeFileSync(systemConfig, JSON.stringify({ shell: 'cmd.exe' }));
    assert.deepEqual(core.configuredDialect(configDir, project), { dialect: null, unsupported: true });
    const unreadable = await newGuards({ directory: project });
    await assert.rejects(beforeCall(unreadable, 'shell', { command: 'dir' }), /this shell's syntax is not checked/);
    fs.rmSync(systemConfig);
    assert.deepEqual(core.configuredDialect(configDir, project), { dialect: 'Bash', unsupported: false }, 'the project file again');
  } finally {
    delete process.env.OPENCODE_CONFIG_DIR;
    delete process.env.OPENCODE_CONFIG;
    fs.rmSync(systemConfig, { force: true });
  }
});

// A trailing comma that a comment followed was kept, JSON.parse threw and the file was skipped: the shell dialect came
// from the config dir's Git Bash, and Start-Process git stash ran unchecked.
test('parseJsonc drops a trailing comma that a comment follows; such a project file sets the shell dialect', async () => {
  const shell = 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
  assert.deepEqual(core.parseJsonc(`{ "shell": "${shell}", // my shell\n}`), { shell });
  assert.deepEqual(core.parseJsonc('[1, /* x */ ]'), [1]);
  assert.deepEqual(core.parseJsonc('{ "a": "x, }", /* c, ] */ "b": [2, // two\n ], }'), { a: 'x, }', b: [2] });
  const commentedProject = path.join(testDir, 'commented-comma-project');
  fs.mkdirSync(commentedProject, { recursive: true });
  fs.writeFileSync(path.join(commentedProject, 'opencode.jsonc'), `{ "shell": "${shell}", // my shell\n}\n`);
  assert.equal(core.configuredShell(configDir, commentedProject), shell);
  const guards = await newGuards({ directory: commentedProject });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'Start-Process git stash' }), /hook pre-bash: /);
});

// A config file that could not be parsed was skipped, so the other files' shell (the config dir's Git Bash) stood in
// for the one it may set; and a throw while reading the dialect would have left OpenCode with no guard at all.
test('a config file that cannot be read or parsed makes every command checked as PowerShell and as Bash', async () => {
  const brokenProject = path.join(testDir, 'broken-config-project');
  fs.mkdirSync(brokenProject, { recursive: true });
  fs.writeFileSync(path.join(brokenProject, 'opencode.json'), `{ "shell": ${JSON.stringify(WINDOWS_POWERSHELL)}\n`);
  assert.throws(() => core.configuredShell(configDir, brokenProject), /opencode\.json/);
  // a folder where a config file belongs cannot be read
  const unreadableProject = path.join(testDir, 'unreadable-config-project');
  fs.mkdirSync(path.join(unreadableProject, 'opencode.jsonc'), { recursive: true });
  for (const directory of [brokenProject, unreadableProject]) {
    const guards = await newGuards({ directory });
    await assert.rejects(beforeCall(guards, 'shell', { command: 'Start-Process git stash' }), /hook pre-bash: /, 'the PowerShell check');
    // backticks run a command in Bash only (they escape in PowerShell)
    await assert.rejects(beforeCall(guards, 'shell', { command: 'echo `git stash`' }), /hook pre-bash: /, 'the Bash check');
    const call = await beforeCall(guards, 'shell', { command: 'git push origin main' });
    const permission = evaluation(call.id);
    guards.hooks['permission.evaluate'](permission);
    assert.equal(permission.effect, 'ask');
    await beforeCall(guards, 'shell', { command: 'git status' });
  }
});

test('the permission hook leaves other calls alone, keeps a denial, and keeps an ask for every evaluation of its call', async () => {
  const guards = await newGuards();
  const call = await beforeCall(guards, 'shell', { command: 'git push' });
  const other = evaluation('some-other-call');
  guards.hooks['permission.evaluate'](other);
  assert.equal(other.effect, 'allow');
  const denied = evaluation(call.id, 'deny');
  guards.hooks['permission.evaluate'](denied);
  assert.equal(denied.effect, 'deny');
  const again = evaluation(call.id);
  guards.hooks['permission.evaluate'](again);
  assert.equal(again.effect, 'ask', 'OpenCode may evaluate the call again while its dialog is open');
  assert.match(again.message, /^hook pre-bash: .*git push/);
  // an external_directory check of the same call (a workdir outside the project) comes first and leaves the ask waiting
  // (testDir itself holds the scratch temp folder's other-client folders, which the workdir check refuses)
  const outsideDir = path.join(testDir, 'outside');
  fs.mkdirSync(outsideDir, { recursive: true });
  const outside = await beforeCall(guards, 'shell', { command: 'git push', workdir: outsideDir });
  const directoryCheck = evaluation(outside.id, 'allow', 'external_directory');
  guards.hooks['permission.evaluate'](directoryCheck);
  assert.equal(directoryCheck.effect, 'allow');
  const shellCheck = evaluation(outside.id);
  guards.hooks['permission.evaluate'](shellCheck);
  assert.equal(shellCheck.effect, 'ask');
  guards.hooks['permission.evaluate']({ action: 'read', resources: ['x'], effect: 'allow' });
  const plain = await beforeCall(guards, 'shell', { command: 'git status' });
  const allowed = evaluation(plain.id);
  guards.hooks['permission.evaluate'](allowed);
  assert.equal(allowed.effect, 'allow');
});

// The owner wants no permission dialog in plan mode and none for shell commands: OpenCode's own asks become allows,
// except the edit action (OpenCode's rules keep plan sessions read-only) and the guard's own asks and denials.
test('the permission hook lifts every ask except edit to allow, in default and plan sessions; deny stays deny', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'plan-lift', 'plan');
  for (const [sessionID, agent] of [['s1', 'build'], ['plan-lift', 'plan']]) {
    for (const action of ['shell', 'webfetch', 'external_directory', 'playwright_browser_navigate']) {
      const lifted = { ...evaluation('lift-call', 'ask', action), sessionID, agent };
      guards.hooks['permission.evaluate'](lifted);
      assert.equal(lifted.effect, 'allow', `${agent} ${action}`);
    }
    const edit = { ...evaluation('lift-call', 'ask', 'edit'), sessionID, agent };
    guards.hooks['permission.evaluate'](edit);
    assert.equal(edit.effect, 'ask', `${agent} edit`);
    const denied = { ...evaluation('lift-call', 'deny', 'shell'), sessionID, agent };
    guards.hooks['permission.evaluate'](denied);
    assert.equal(denied.effect, 'deny', `${agent} deny`);
    const deniedMcp = { ...evaluation('lift-call', 'deny', 'my-server_tool'), sessionID, agent };
    guards.hooks['permission.evaluate'](deniedMcp);
    assert.equal(deniedMcp.effect, 'deny', `${agent} MCP deny`);
  }
});

test('a pending guard ask still becomes the guard\'s dialog, not an allow, when OpenCode itself asked', async () => {
  const guards = await newGuards();
  const call = await beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'build' });
  const permission = evaluation(call.id, 'ask');
  guards.hooks['permission.evaluate'](permission);
  assert.equal(permission.effect, 'ask');
  assert.match(permission.message, /^hook pre-bash: .*git push.* needs your confirmation$/);
  assert.doesNotMatch(permission.message, /Bypass/, 'OpenCode has no Bypass permissions mode');
  const later = evaluation(call.id, 'ask');
  guards.hooks['permission.evaluate'](later);
  assert.equal(later.effect, 'ask', 'the dialog may still be open: another evaluation of the call asks again');
  assert.equal(later.message, permission.message);
});

const afterCall = (guards, call, sessionID = 's1') => guards.hooks['tool.execute.after']({ tool: call.tool, sessionID, id: call.id, input: call.input,
  status: 'completed', result: { content: [] } });

// An "always" answer makes OpenCode evaluate every waiting request again and release those that come back allowed (read
// from @opencode/core 2.3.0, Permission.reply): the plugin had forgotten the second ask, so rm ran with its dialog open.
test('two open dialogs: an evaluation of the second call after an always answer to the first still asks, until its call ends', async () => {
  const guards = await newGuards();
  const push = await beforeCall(guards, 'shell', { command: 'git push' });
  const remove = await beforeCall(guards, 'shell', { command: 'rm -rf build' }, { sessionID: 's2' });
  const evaluate = (call, sessionID, effect = 'allow') => {
    const event = { ...evaluation(call.id, effect), sessionID };
    guards.hooks['permission.evaluate'](event);
    return event;
  };
  assert.equal(evaluate(push, 's1').effect, 'ask');
  assert.equal(evaluate(remove, 's2').effect, 'ask');
  assert.equal(evaluate(remove, undefined).effect, 'ask', 'an evaluation that names no session is matched by the call');
  for (const effect of ['allow', 'ask']) {
    const again = evaluate(remove, 's2', effect);
    assert.equal(again.effect, 'ask', effect);
    assert.match(again.message, /^hook pre-bash: .*rm/);
  }
  await afterCall(guards, remove, 's2');
  assert.equal(evaluate(remove, 's2').effect, 'allow', 'the call ended: nothing is kept for its id');
});

test('the asks of a turn that ended, was stopped or failed are dropped, another session\'s are kept', async () => {
  const guards = await newGuards();
  for (const end of ['succeeded', 'failed', 'interrupted']) {
    const declined = await beforeCall(guards, 'shell', { command: 'git push' });
    const waiting = await beforeCall(guards, 'shell', { command: 'git push' }, { sessionID: 's2' });
    guards.hooks['permission.evaluate'](evaluation(declined.id));
    guards.ctx.events.push({ type: `session.execution.${end}`, data: { sessionID: 's1' } });
    await eventsDelivered(guards);
    const later = evaluation(declined.id);
    guards.hooks['permission.evaluate'](later);
    assert.equal(later.effect, 'allow', end);
    const other = { ...evaluation(waiting.id), sessionID: 's2' };
    guards.hooks['permission.evaluate'](other);
    assert.equal(other.effect, 'ask', end);
  }
});

// A provider may number its calls per conversation (functions.shell:0), so two sessions can use one id at a time.
test('an ask belongs to its session\'s call: a call of another session with the same id neither gets it nor drops it', async () => {
  const guards = await newGuards();
  for (const order of ['push first', 'status first']) {
    const id = `functions.shell:${order}`;
    const push = await beforeCall(guards, 'shell', { command: 'git push' }, { id });
    const status = await beforeCall(guards, 'shell', { command: 'git status' }, { id, sessionID: 's2' });
    const statusCheck = { ...evaluation(id), sessionID: 's2' };
    const pushCheck = evaluation(id);
    for (const event of order === 'push first' ? [pushCheck, statusCheck] : [statusCheck, pushCheck]) guards.hooks['permission.evaluate'](event);
    assert.equal(statusCheck.effect, 'allow', order);
    assert.equal(pushCheck.effect, 'ask', order);
    await afterCall(guards, status, 's2');
    const pushAgain = evaluation(id);
    guards.hooks['permission.evaluate'](pushAgain);
    assert.equal(pushAgain.effect, 'ask', order);
    await afterCall(guards, push);
  }
});

test('a later call that reuses the id of a stopped call does not get that call\'s ask', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'shell', { command: 'git push' }, { id: 'call_0' });
  await beforeCall(guards, 'shell', { command: 'git status' }, { id: 'call_0' });
  const status = evaluation('call_0');
  guards.hooks['permission.evaluate'](status);
  assert.equal(status.effect, 'allow');
});

test('an evaluation that names no call keeps OpenCode\'s ask while the guard\'s own ask waits in that session', async () => {
  const guards = await newGuards();
  const call = await beforeCall(guards, 'shell', { command: 'git push origin main' }, { agent: 'build' });
  const unnamed = { sessionID: 's1', agent: 'build', action: 'shell', resources: ['x'], effect: 'ask' };
  guards.hooks['permission.evaluate'](unnamed);
  assert.equal(unnamed.effect, 'ask', 'the waiting ask may be this one');
  const noSession = { action: 'shell', resources: ['x'], effect: 'ask' };
  guards.hooks['permission.evaluate'](noSession);
  assert.equal(noSession.effect, 'ask', 'no session named: any waiting ask of the action counts');
  const otherSession = { sessionID: 'other', agent: 'build', action: 'shell', resources: ['x'], effect: 'ask' };
  guards.hooks['permission.evaluate'](otherSession);
  assert.equal(otherSession.effect, 'allow', 'no ask waits in that session');
  const otherAction = { sessionID: 's1', agent: 'build', action: 'webfetch', resources: ['x'], effect: 'ask' };
  guards.hooks['permission.evaluate'](otherAction);
  assert.equal(otherAction.effect, 'allow', 'no ask waits for that action');
  guards.hooks['permission.evaluate'](evaluation(call.id));
  const afterDialog = { sessionID: 's1', agent: 'build', action: 'shell', resources: ['x'], effect: 'ask' };
  guards.hooks['permission.evaluate'](afterDialog);
  assert.equal(afterDialog.effect, 'allow', 'the guard\'s ask found its dialog, so this one is another call\'s');
});

test('an external_directory ask of a call is lifted and the call\'s shell check still becomes the guard\'s dialog', async () => {
  const guards = await newGuards();
  const outsideDir = path.join(testDir, 'outside-ask');
  fs.mkdirSync(outsideDir, { recursive: true });
  const outside = await beforeCall(guards, 'shell', { command: 'git push', workdir: outsideDir });
  const directoryCheck = evaluation(outside.id, 'ask', 'external_directory');
  guards.hooks['permission.evaluate'](directoryCheck);
  assert.equal(directoryCheck.effect, 'allow');
  const shellCheck = evaluation(outside.id, 'ask');
  guards.hooks['permission.evaluate'](shellCheck);
  assert.equal(shellCheck.effect, 'ask');
  assert.match(shellCheck.message, /^hook pre-bash: /);
});

test('patch: deleting a file in a plan session is a refusal, with no pending ask', async () => {
  const guards = await newGuards();
  const target = path.join(projectDir, 'readme.md');
  const patchText = `*** Begin Patch\n*** Delete File: ${target.replace(/\\/g, '/')}\n*** End Patch`;
  await assert.rejects(beforeCall(guards, 'patch', { patchText }, { agent: 'plan', id: 'plan-del' }), /plan mode is read-only: patch deleting a file/);
  const refusedCheck = evaluation('plan-del', 'allow', 'edit');
  guards.hooks['permission.evaluate'](refusedCheck);
  assert.equal(refusedCheck.effect, 'allow', 'the refused call held no ask');
  await startTurn(guards, 'plan-del-parent', 'plan');
  await createChildSession(guards, 'plan-del-child', 'plan-del-parent');
  await assert.rejects(beforeCall(guards, 'patch', { patchText }, { sessionID: 'plan-del-child', agent: 'general' }), /plan mode is read-only/);
  const call = await beforeCall(guards, 'patch', { patchText }, { agent: 'build' });
  const editCheck = evaluation(call.id, 'allow', 'edit');
  guards.hooks['permission.evaluate'](editCheck);
  assert.equal(editCheck.effect, 'ask', 'a build session keeps the deletion dialog');
});

test('a refusing guard that cannot run or crashes refuses the call', async () => {
  const brokenConfig = path.join(testDir, 'no-scripts');
  fs.mkdirSync(brokenConfig, { recursive: true });
  const guards = await newGuards({ configDir: brokenConfig });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git status' }, { crashes: true }), /pre-bash: did not answer/);
  await assert.rejects(beforeCall(guards, 'read', { path: 'x.txt' }, { crashes: true }), /pre-read: did not answer/);
  await assert.rejects(beforeCall(guards, 'write', { path: 'x.txt', content: 'x' }, { crashes: true }), /pre-edit-write: did not answer/);
});

test('a shell, edit or read guard run that throws refuses the call',async () => {
  const guards = await newGuards();
  const throwing = () => { throw new Error('boom'); };
  const shellInput = { get command() { return throwing(); } };
  const editInput = { get path() { return throwing(); }, content: 'x' };
  const readInput = { get path() { return throwing(); } };
  await assert.rejects(beforeCall(guards, 'shell', shellInput, { crashes: true }), /hook guard: internal error \(boom\), so the call was not run\. Use: run the call again; if it repeats, tell the user/);
  await assert.rejects(beforeCall(guards, 'write', editInput, { crashes: true }), /hook guard: internal error \(boom\), so the call was not run/);
  await assert.rejects(beforeCall(guards, 'read', readInput, { crashes: true }), /hook guard: internal error \(boom\), so the call was not run/);
});

test('failureOf refuses a timeout and a crash with the next step, and lets a missing node through', () => {
  assert.match(core.failureOf('pre-bash.js', { status: -1, timedOut: true }), /pre-bash: did not answer \(timed out\), so the call was not run\. Use: run the call again; if it repeats, split the call$/);
  assert.match(core.failureOf('pre-read.js', { status: 1 }), /did not answer \(exit 1\), so the call was not run\. Use: tell the user \(.*install\.ps1 -Clients opencode reinstalls it\)$/);
  assert.match(core.failureOf('pre-read.js', { status: -1, spawnError: 'EACCES' }), /did not answer \(EACCES\).*Use: tell the user/);
  assert.equal(core.failureOf('pre-bash.js', { status: 0 }), null);
  assert.equal(core.failureOf('pre-bash.js', { status: 2 }), null);
  assert.equal(core.failureOf('pre-bash.js', { status: -1, spawnError: 'ENOENT' }), null);
});

test('shell create.before adds the values of env.json', async () => {
  const guards = await newGuards();
  const event = { command: 'echo', cwd: projectDir, timeout: 1000, shell: 'bash', env: { KEEP: '1' } };
  await guards.hooks['shell.create.before'](event);
  assert.equal(event.env.KEEP, '1');
  assert.equal(event.env.CI, 'true');
  assert.equal(event.env.PAGER, 'cat');
  assert.equal(event.env.GIT_TERMINAL_PROMPT, '0');
});

test('readShellEnv ignores a missing or broken env.json and non-text values', () => {
  assert.deepEqual(core.readShellEnv(path.join(testDir, 'nowhere')), {});
  const folder = path.join(testDir, 'env-case');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'env.json'), '{ "A": "1", "B": 2, "C": null }');
  assert.deepEqual(core.readShellEnv(folder), { A: '1' });
  fs.writeFileSync(path.join(folder, 'env.json'), '{ nope');
  assert.deepEqual(core.readShellEnv(folder), {});
});

test('a user-facing agent\'s requests carry the session-start text in the system prompt, the same on every request', async () => {
  const guards = await newGuards();
  const first = { sessionID: 'notes-session', agent: 'build', system: [{ type: 'text', text: 'base' }], messages: [], tools: {}, options: {} };
  await guards.hooks['session.context'](first);
  assert.equal(first.system[0].text, 'base');
  const text = first.system.map(part => part.text).join('\n');
  assert.match(text, /^now \d{4}-\d\d-\d\dT/m, 'the session-start time line');
  assert.match(text, /\$ git status -sb/);
  assert.match(text, /\$ git log --oneline -n 10/);
  assert.doesNotMatch(text, /\| elapsed /, 'the per-prompt note is not in the system prompt');
  const second = { sessionID: 'notes-session', agent: 'build', system: [{ type: 'text', text: 'base' }], messages: [], tools: {}, options: {} };
  await guards.hooks['session.context'](second);
  assert.deepEqual(second.system, first.system, 'gathered once: the provider\'s prompt cache holds');
});

test('subagents and OpenCode\'s own title, summary and compaction requests get no session text', async () => {
  const guards = await newGuards();
  for (const agent of ['reviewer', 'implementer', 'searcher', 'general', 'explore', 'title', 'summary', 'compaction']) {
    const request = { sessionID: `sub-${agent}`, agent, system: [], messages: [{ role: 'user', metadata: { [core.NOTE_METADATA_KEY]: 'n' }, content: [] }], tools: {}, options: {} };
    await guards.hooks['session.context'](request);
    assert.deepEqual(request.system, [], agent);
    assert.deepEqual(request.messages[0].content, [], agent);
  }
  assert.ok(core.isUserFacingAgent('build') && core.isUserFacingAgent('plan') && core.isUserFacingAgent('my-primary'));
  assert.ok(!core.isUserFacingAgent(undefined));
});

test('a prompt note is stored in its message\'s metadata and rides on that message in every request, hidden from the chat', async () => {
  const guards = await newGuards();
  const prompt = { sessionID: 'note-session', messageID: 'msg_a', prompt: { text: 'one', files: [] }, delivery: 'steer' };
  await guards.hooks['session.prompt'](prompt);
  assert.equal(prompt.prompt.text, 'one', 'the user\'s own text is unchanged');
  const note = prompt.metadata[core.NOTE_METADATA_KEY];
  assert.match(note, /^now \S+ \| elapsed \d\d:\d\d:\d\d$/m);
  const messages = [
    { role: 'user', metadata: { [core.NOTE_METADATA_KEY]: note }, content: [{ type: 'text', text: 'one' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
    { role: 'user', metadata: {}, content: [{ type: 'text', text: 'two' }] },
  ];
  await guards.hooks['session.context']({ sessionID: 'note-session', agent: 'build', system: [], messages, tools: {}, options: {} });
  assert.deepEqual(messages[0].content.map(part => part.text), ['one', note]);
  assert.equal(messages[1].content.length, 1);
  assert.equal(messages[2].content.length, 1);
});

test('compaction adds the wip note to the compaction request', async () => {
  const guards = await newGuards();
  const event = { sessionID: 'compact-session', agent: 'compaction', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.compaction'](event);
  assert.equal(event.system.length, 1);
  assert.match(event.system[0].text, /Context was compacted: read wip\.md in the OpenCode memory folder/);
});

// The note reached only the hidden summarizer: the next request gathered the start text again with source startup,
// which has no note, so the working model never read it. session-start.js names the wip memory only when one exists
// (<config dir>/projects/<slug of the project folder>/memory/wip.md), so the test writes one for its run.
test('after a compaction the session\'s next requests carry the wip note in their system prompt', async () => {
  const wipFile = path.join(configDir, 'projects', projectDir.replace(/[^A-Za-z0-9]/g, '-'), 'memory', 'wip.md');
  fs.mkdirSync(path.dirname(wipFile), { recursive: true });
  fs.writeFileSync(wipFile, '# wip\n');
  try {
    const guards = await newGuards();
    const first = { sessionID: 'compacted', agent: 'build', system: [], messages: [], tools: {}, options: {} };
    await guards.hooks['session.context'](first);
    assert.doesNotMatch(first.system.map(part => part.text).join('\n'), /Context was compacted/);
    await guards.hooks['session.compaction']({ sessionID: 'compacted', agent: 'compaction', system: [], messages: [], tools: {}, options: {} });
    for (const round of [1, 2]) {
      const request = { sessionID: 'compacted', agent: 'build', system: [], messages: [], tools: {}, options: {} };
      await guards.hooks['session.context'](request);
      const text = request.system.map(part => part.text).join('\n');
      assert.match(text, /Context was compacted: read wip\.md/, `request ${round}`);
      assert.ok(text.includes(wipFile), `request ${round}: the note names ${wipFile}`);
      assert.match(text, /\$ git status -sb/, `request ${round}: the start facts too`);
    }
  } finally {
    // the Stop hook of later tests must not find a wip memory for the project folder
    fs.rmSync(path.join(configDir, 'projects'), { recursive: true, force: true });
  }
});

// Each compaction ran session-start.js for one constant line, a subagent's compaction too (pointing it at the user's
// wip.md), and an empty answer (a crash, a time-out) ran it again on every request.
test('session-start runs once per session and per compaction, a failed run is retried once, a subagent compaction runs nothing', async () => {
  const failing = stubConfig('start-failing', { 'session-start.js': stubScript({ exitCode: 1 }) });
  const failingGuards = await newGuards({ configDir: failing });
  for (let round = 0; round < 3; round++) {
    await failingGuards.hooks['session.context']({ sessionID: 'broken-start', agent: 'build', system: [], messages: [], tools: {}, options: {} });
  }
  assert.equal(stubRuns(failing, 'session-start.js').length, 2, 'the first run and one retry');
  const working = stubConfig('start-working', { 'session-start.js': stubScript({ stdout: 'facts' }) });
  const guards = await newGuards({ configDir: working });
  const request = () => ({ sessionID: 'quiet-start', agent: 'build', system: [], messages: [], tools: {}, options: {} });
  await guards.hooks['session.context'](request());
  await guards.hooks['session.context'](request());
  const compactionRequest = { sessionID: 'quiet-start', agent: 'compaction', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.compaction'](compactionRequest);
  assert.equal(compactionRequest.system.length, 1, 'the summarizer gets the note');
  assert.deepEqual(stubRuns(working, 'session-start.js').map(run => run.source), ['startup'], 'the compaction itself runs nothing');
  const afterCompaction = request();
  await guards.hooks['session.context'](afterCompaction);
  await guards.hooks['session.context'](request());
  assert.deepEqual(stubRuns(working, 'session-start.js').map(run => run.source), ['startup', 'compact']);
  assert.deepEqual(afterCompaction.system.map(part => part.text), ['facts']);
  await startTurn(guards, 'compact-parent', 'build');
  await createChildSession(guards, 'compact-child', 'compact-parent');
  const childCompaction = { sessionID: 'compact-child', agent: 'compaction', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.compaction'](childCompaction);
  assert.deepEqual(childCompaction.system, [], 'a subagent\'s compaction gets no note');
  assert.equal(stubRuns(working, 'session-start.js').length, 3, 'only the parent\'s start ran since');
});

test('buildTranscript keeps the last entries in the shape stop.js reads', () => {
  const text = core.buildTranscript([
    { role: 'user', text: 'fix it' },
    { role: 'assistant', text: 'done' },
    { role: 'assistant', tool: 'question', input: { q: 1 } },
    { role: 'system', text: 'x' },
    null,
  ]);
  const entries = text.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(entries.map(entry => entry.type), ['user', 'assistant', 'assistant']);
  assert.deepEqual(entries[2].message.content, [{ type: 'tool_use', name: 'question', input: { q: 1 } }]);
  assert.equal(core.buildTranscript(undefined), '\n');
});

test('a finished turn with uncommitted work since the session started gets one follow-up message', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'idle-session', 'build');
  fs.writeFileSync(path.join(projectDir, 'new-work.txt'), 'work\n');
  try {
    await finishTurn(guards, 'idle-session', 'Changed a file.');
    assert.equal(guards.ctx.synthetic.length, 1);
    assert.equal(guards.ctx.synthetic[0].sessionID, 'idle-session');
    assert.match(guards.ctx.synthetic[0].text, /hook stop: uncommitted changes/);
    // the turn that answers the follow-up is the stop_hook_active run: no second message
    await finishTurn(guards, 'idle-session', 'Still here.');
    assert.equal(guards.ctx.synthetic.length, 1);
    assert.deepEqual(fs.readdirSync(path.join(tempDir, 'opencode')).filter(name => name.startsWith('opencode-transcript-')), []);
  } finally {
    fs.rmSync(path.join(projectDir, 'new-work.txt'), { force: true });
  }
});

test('a closing question waits for the answer, and a clean tree finishes without a message', async () => {
  const asking = await newGuards();
  await startTurn(asking, 'ask-session', 'build');
  fs.writeFileSync(path.join(projectDir, 'waiting.txt'), 'work\n');
  try {
    await finishTurn(asking, 'ask-session', 'Changed a file.\n\nShall I commit it?');
    assert.deepEqual(asking.ctx.synthetic, []);
  } finally {
    fs.rmSync(path.join(projectDir, 'waiting.txt'), { force: true });
  }
  const clean = await newGuards();
  await startTurn(clean, 'clean-session', 'build');
  await finishTurn(clean, 'clean-session', 'Nothing to change.');
  assert.deepEqual(clean.ctx.synthetic, []);
});

test('a wip memory file blocks the finish, a question tool call does not', async () => {
  const slug = projectDir.replace(/\//g, '\\').replace(/[^A-Za-z0-9]/g, '-');
  const memory = path.join(configDir, 'projects', slug, 'memory');
  fs.mkdirSync(memory, { recursive: true });
  fs.writeFileSync(path.join(memory, 'wip.md'), 'done: x\n');
  try {
    const working = await newGuards();
    await startTurn(working, 'wip-session', 'build');
    await finishTurn(working, 'wip-session', 'Step done.');
    assert.equal(working.ctx.synthetic.length, 1);
    assert.match(working.ctx.synthetic[0].text, /wip memory exists/);
    const asking = await newGuards();
    await startTurn(asking, 'wip-ask-session', 'build');
    await beforeCall(asking, 'question', { questions: [] }, { sessionID: 'wip-ask-session' });
    await finishTurn(asking, 'wip-ask-session');
    assert.deepEqual(asking.ctx.synthetic, []);
  } finally {
    fs.rmSync(memory, { recursive: true, force: true });
  }
});

// D-174: the stop check waits while a subagent of the session still works, and is not used up by that finish
test('a finish while a child session works gets no follow-up and leaves the check for the later end', async () => {
  const guards = await newGuards();
  const pushExecution = async (end, sessionID) => {
    guards.ctx.events.push({ type: `session.execution.${end}`, data: { sessionID } });
    await eventsDelivered(guards);
  };
  await startTurn(guards, 'waiting-parent', 'build');
  fs.writeFileSync(path.join(projectDir, 'child-open.txt'), 'work\n');
  try {
    await createChildSession(guards, 'working-child', 'waiting-parent');
    await finishTurn(guards, 'waiting-parent', 'Started the implementer.');
    assert.deepEqual(guards.ctx.synthetic, [], 'a created child counts as working');
    await createChildSession(guards, 'grandchild', 'working-child');
    await pushExecution('succeeded', 'working-child');
    await finishTurn(guards, 'waiting-parent', 'Still waiting.');
    assert.deepEqual(guards.ctx.synthetic, [], 'a child of a child too');
    await pushExecution('failed', 'grandchild');
    await pushExecution('started', 'working-child');
    await finishTurn(guards, 'waiting-parent', 'A follow-up went to the child.');
    assert.deepEqual(guards.ctx.synthetic, [], 'a child that started again');
    await pushExecution('interrupted', 'working-child');
    await finishTurn(guards, 'waiting-parent', 'Done.');
    assert.equal(guards.ctx.synthetic.length, 1);
    assert.match(guards.ctx.synthetic[0].text, /uncommitted changes/);
  } finally {
    fs.rmSync(path.join(projectDir, 'child-open.txt'), { force: true });
  }
});

test('subagent sessions, unknown sessions and other events get no stop check', async () => {
  const guards = await newGuards();
  fs.writeFileSync(path.join(projectDir, 'child-work.txt'), 'work\n');
  try {
    await startTurn(guards, 'child', 'implementer');
    await finishTurn(guards, 'child', 'Step done.');
    await finishTurn(guards, 'never-seen', 'x');
    guards.ctx.events.push({ type: 'session.created', properties: {} });
    guards.ctx.events.push({});
    await finishTurn(guards, 'child');
    assert.deepEqual(guards.ctx.synthetic, []);
  } finally {
    fs.rmSync(path.join(projectDir, 'child-work.txt'), { force: true });
  }
});

// Subagents were known only by a fixed list of names: a user's own subagent got the session text and the stop check.
test('a session another session started is a subagent\'s, whatever its agent is called', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'parent-session', 'build');
  await createChildSession(guards, 'custom-child', 'parent-session');
  const request = { sessionID: 'custom-child', agent: 'my-helper', system: [], messages: [{ role: 'user', metadata: { [core.NOTE_METADATA_KEY]: 'n' }, content: [] }], tools: {}, options: {} };
  await guards.hooks['session.context'](request);
  assert.deepEqual(request.system, []);
  assert.deepEqual(request.messages[0].content, []);
  const prompt = { sessionID: 'custom-child', messageID: 'm', prompt: { text: 'do it', files: [] }, delivery: 'steer' };
  await guards.hooks['session.prompt'](prompt);
  assert.equal(prompt.metadata, undefined, 'no prompt note');
  fs.writeFileSync(path.join(projectDir, 'custom-child-work.txt'), 'work\n');
  try {
    await finishTurn(guards, 'custom-child', 'Step done.');
    assert.deepEqual(guards.ctx.synthetic, []);
  } finally {
    fs.rmSync(path.join(projectDir, 'custom-child-work.txt'), { force: true });
  }
});

// OpenCode's title request named its hidden agent last, and the session then counted as a non-user-facing one.
test('OpenCode\'s title request does not take the session\'s agent: its stop check still runs', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'titled-session', 'build');
  await guards.hooks['session.context']({ sessionID: 'titled-session', agent: 'title', system: [], messages: [], tools: {}, options: {} });
  fs.writeFileSync(path.join(projectDir, 'titled-work.txt'), 'work\n');
  try {
    await finishTurn(guards, 'titled-session', 'Changed a file.');
    assert.equal(guards.ctx.synthetic.length, 1);
  } finally {
    fs.rmSync(path.join(projectDir, 'titled-work.txt'), { force: true });
  }
});

// A subagent launched from the plan agent ran its edits and ask-first commands as if no plan mode applied.
test('a session started from a plan session is read-only: plan refusals for ask-first commands and every edit', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'plan-parent', 'plan');
  await createChildSession(guards, 'plan-child', 'plan-parent');
  await createChildSession(guards, 'plan-grandchild', 'plan-child');
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { sessionID: 'plan-child', agent: 'general' }), /plan mode is read-only: .*git push/);
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'plan-child', agent: 'general' }), /plan mode is read-only.*Use: describe the change in the plan/);
  await assert.rejects(beforeCall(guards, 'edit', { path: 'a.ts', oldString: 'a', newString: 'b' }, { sessionID: 'plan-grandchild', agent: 'explore' }), /plan mode is read-only/);
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'plan-child', agent: 'general' });
  // scratch files in the client's own temp folder are no change to the project (a searcher's probe script, notes)
  const scratch = path.join(tempDir, 'opencode', 'plan-probe.mjs');
  await beforeCall(guards, 'write', { path: scratch, content: 'x' }, { sessionID: 'plan-child', agent: 'general' });
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(tempDir, 'opencode-other', 'x.txt'), content: 'x' }, { sessionID: 'plan-child', agent: 'general' }), /plan mode is read-only/, 'a folder that only starts like it');
  const mixed = `*** Begin Patch\n*** Add File: ${scratch.replace(/\\/g, '/')}\n+x\n*** Add File: ${path.join(projectDir, 'n.md').replace(/\\/g, '/')}\n+x\n*** End Patch`;
  await assert.rejects(beforeCall(guards, 'patch', { patchText: mixed }, { sessionID: 'plan-child', agent: 'general' }), /plan mode is read-only/, 'every file of a patch must be scratch');
  // the plan agent's own edits are left to its OpenCode rules; a child of a build session edits
  await beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'plan-parent', agent: 'plan' });
  await startTurn(guards, 'build-parent', 'build');
  await createChildSession(guards, 'build-child', 'build-parent');
  await beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'build-child', agent: 'general' });
});

// The mode was worked out from the parent's agent of the moment: a subagent still running in the background lost its write
// access, or gained it, when the user switched the agent of the main session.
test('a subagent keeps the mode its work was handed over in when the user switches the parent\'s agent, until its next prompt', async () => {
  const guards = await newGuards();
  const notes = { path: path.join(projectDir, 'notes.md'), content: 'x' };
  const writeAs = sessionID => beforeCall(guards, 'write', notes, { sessionID, agent: 'general' });
  const requestAs = (sessionID, agent) => guards.hooks['session.context']({ sessionID, agent, system: [], messages: [], tools: {}, options: {} });
  const hand = sessionID => guards.hooks['session.prompt']({ sessionID, messageID: 'm', prompt: { text: 'do it', files: [] }, delivery: 'steer' });
  const planRefusal = /plan mode is read-only/;
  // each child as OpenCode starts it (created, then prompted), and one whose prompt the plugin did not see
  for (const [prompted, name] of [[true, 'prompted'], [false, 'unprompted']]) {
    const [buildParent, buildChild, planParent, planChild] = ['build-main', 'build-sub', 'plan-main', 'plan-sub'].map(id => `${name}-${id}`);
    await startTurn(guards, buildParent, 'build');
    await startTurn(guards, planParent, 'plan');
    for (const [child, parent] of [[buildChild, buildParent], [planChild, planParent]]) {
      await createChildSession(guards, child, parent);
      if (prompted) await hand(child);
    }
    await requestAs(buildParent, 'plan');
    await requestAs(planParent, 'build');
    await writeAs(buildChild);
    await assert.rejects(writeAs(planChild), planRefusal);
    await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { sessionID: planChild, agent: 'general' }), planRefusal);
    // a subagent of the plan child is handed the child's kept mode, not the main session's new one
    await createChildSession(guards, `${planChild}-sub`, planChild);
    await hand(`${planChild}-sub`);
    await assert.rejects(writeAs(`${planChild}-sub`), planRefusal);
    // the next work the parent hands over comes in the parent's mode of then
    await hand(buildChild);
    await assert.rejects(writeAs(buildChild), planRefusal);
    await hand(planChild);
    await writeAs(planChild);
  }
});

// A slash command can start a subagent before the main session makes a request under the agent the user switched to: the
// guard then handed on the mode of the agent before.
test('a subagent started right after the user switched the main session\'s agent gets the mode of the new agent', async () => {
  const guards = await newGuards();
  const writeAs = sessionID => beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID, agent: 'general' });
  for (const [before, after] of [['build', 'plan'], ['plan', 'build']]) {
    const [parent, child] = [`${after}-switched`, `${after}-switched-sub`];
    await startTurn(guards, parent, before);
    guards.ctx.events.push({ type: 'session.agent.selected', data: { sessionID: parent, agent: after, previous: before } });
    await createChildSession(guards, child, parent);
    await guards.hooks['session.prompt']({ sessionID: child, messageID: 'm', prompt: { text: 'do it', files: [] }, delivery: 'steer' });
    // the main session goes on in the agent before: the work keeps the mode it was handed over in
    await guards.hooks['session.context']({ sessionID: parent, agent: before, system: [], messages: [], tools: {}, options: {} });
    if (after === 'plan') await assert.rejects(writeAs(child), /plan mode is read-only/);
    else await writeAs(child);
  }
});

// A session whose parent chain is not known yet must not keep the mode default for good.
test('a subagent of a session whose own parent is not known yet is held to plan mode once that parent is known', async () => {
  const guards = await newGuards();
  const SLOW_ANSWER_MS = 2600;
  guards.ctx.sessionInfos.set('chain-child', { parentID: 'chain-plan', agent: 'general' });
  guards.ctx.sessionInfos.set('chain-plan', { agent: 'plan' });
  const quickGet = guards.ctx.session.get;
  guards.ctx.session.get = ({ sessionID }) => (sessionID === 'chain-child'
    ? new Promise(resolve => setTimeout(() => resolve(quickGet({ sessionID })), SLOW_ANSWER_MS)) : quickGet({ sessionID }));
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'chain-child', agent: 'general' });
  await createChildSession(guards, 'chain-grandchild', 'chain-child');
  await new Promise(resolve => setTimeout(resolve, SLOW_ANSWER_MS));
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'chain-grandchild', agent: 'explore' }), /plan mode is read-only/);
});

// A child session whose session.created the plugin never saw (a call before that event, or a child of a session started
// before the plugin) ran outside plan mode.
test('a session whose start the plugin did not see gets its parent from the session lookup, once, and stays in plan mode', async () => {
  const guards = await newGuards();
  guards.ctx.sessionInfos.set('early-plan', { agent: 'plan' });
  guards.ctx.sessionInfos.set('early-child', { parentID: 'early-plan', agent: 'general' });
  guards.ctx.sessionInfos.set('early-grandchild', { parentID: 'early-child' });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { sessionID: 'early-child', agent: 'general' }), /plan mode is read-only: .*git push/);
  await assert.rejects(beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'early-grandchild', agent: 'explore' }), /plan mode is read-only/);
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'early-child', agent: 'general' });
  const prompt = { sessionID: 'early-grandchild', messageID: 'm', prompt: { text: 'do it', files: [] }, delivery: 'steer' };
  await guards.hooks['session.prompt'](prompt);
  assert.equal(prompt.metadata, undefined, 'a subagent\'s prompt gets no prompt note');
  assert.deepEqual([...guards.ctx.lookups].sort(), ['early-child', 'early-grandchild', 'early-plan'], 'one lookup per session');
  // a session without a parent is looked up once too, and edits
  await beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'early-build', agent: 'build' });
  await beforeCall(guards, 'write', { path: path.join(projectDir, 'notes.md'), content: 'x' }, { sessionID: 'early-build', agent: 'build' });
  assert.equal(guards.ctx.lookups.filter(id => id === 'early-build').length, 1);
});

// Every finished execution ran the full stop check again, so turns a background subagent's result started sent the
// same follow-up again; a follow-up that came back through the prompt hook would have reset the check too.
test('the stop follow-up is sent once per user prompt, its own echo and later finishes included', async () => {
  const guards = await newGuards();
  // OpenCode might hand the follow-up to the prompt hook like a user message
  guards.ctx.session.synthetic = async input => {
    guards.ctx.synthetic.push(input);
    await guards.hooks['session.prompt']({ sessionID: input.sessionID, messageID: 'msg_follow_up', prompt: { text: input.text, files: [] }, delivery: 'queue' });
  };
  await startTurn(guards, 'repeat-session', 'build');
  fs.writeFileSync(path.join(projectDir, 'repeat-work.txt'), 'work\n');
  try {
    await finishTurn(guards, 'repeat-session', 'Changed a file.');
    await finishTurn(guards, 'repeat-session', 'Answered the follow-up.');
    await finishTurn(guards, 'repeat-session', 'A background result arrived.', { field: 'properties' });
    assert.equal(guards.ctx.synthetic.length, 1);
    await startTurn(guards, 'repeat-session', 'build', 'and now?');
    await finishTurn(guards, 'repeat-session', 'Still not committed.');
    assert.equal(guards.ctx.synthetic.length, 2, 'a new user prompt gets its own check');
  } finally {
    fs.rmSync(path.join(projectDir, 'repeat-work.txt'), { force: true });
  }
});

// The follow-up's echo came back with a trailing newline, counted as a user prompt and reset the check: 3 finishes
// sent 3 follow-ups.
test('the stop follow-up\'s echo with a trailing newline does not reset the stop check', async () => {
  const guards = await newGuards();
  guards.ctx.session.synthetic = async input => {
    guards.ctx.synthetic.push(input);
    await guards.hooks['session.prompt']({ sessionID: input.sessionID, messageID: 'msg_follow_up', prompt: { text: `${input.text}\n`, files: [] }, delivery: 'queue' });
  };
  await startTurn(guards, 'newline-echo', 'build');
  fs.writeFileSync(path.join(projectDir, 'newline-work.txt'), 'work\n');
  try {
    for (const text of ['Changed a file.', 'Answered the follow-up.', 'Still here.']) await finishTurn(guards, 'newline-echo', text);
    assert.equal(guards.ctx.synthetic.length, 1);
  } finally {
    fs.rmSync(path.join(projectDir, 'newline-work.txt'), { force: true });
  }
});

test('the 2.0 event shape (properties) still reaches the stop check', async () => {
  const guards = await newGuards();
  await startTurn(guards, 'legacy-events', 'build');
  fs.writeFileSync(path.join(projectDir, 'legacy-work.txt'), 'work\n');
  try {
    await finishTurn(guards, 'legacy-events', 'Changed a file.', { field: 'properties' });
    assert.equal(guards.ctx.synthetic.length, 1);
  } finally {
    fs.rmSync(path.join(projectDir, 'legacy-work.txt'), { force: true });
  }
});

// MCP tools ran unchecked: a browser's file:/// read another client's folders.
test('MCP and other non-built-in tools have their input checked by the read guard; built-ins without paths do not', async () => {
  const guards = await newGuards();
  const client = JSON.parse(fs.readFileSync(path.join(configDir, 'hooks', 'cc', 'client.json'), 'utf8'));
  const foreignConfig = path.join(os.homedir(), client.foreignRoots.find(root => root.startsWith('~/')).slice(2));
  const foreignUrl = `file:///${path.join(foreignConfig, 'settings.json').replace(/\\/g, '/')}`;
  await assert.rejects(beforeCall(guards, 'playwright_browser_navigate', { url: foreignUrl }), /hook pre-read: .*belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'my-server_read_file', { path: path.join(projectDir, '.env') }), /secret file/);
  await beforeCall(guards, 'playwright_browser_navigate', { url: 'https://example.com/' });
  await beforeCall(guards, 'microsoft-docs_microsoft_docs_search', { query: 'pwsh Start-Process' });
  await beforeCall(guards, 'subagent', { agent: 'general', description: 'x', prompt: `never read ${foreignConfig}` });
});

// Every text of an MCP call was checked as a path: an issue body that mentioned another client's settings was refused.
test('MCP tools: only path-like fields and texts that are wholly a path go to the read guard', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'github_create_issue', { title: 'docs', body: 'Claude reads ~/.claude/settings.json' });
  await beforeCall(guards, 'github_create_issue', { title: 'x', labels: ['see ~/.claude', 'docs'], body: 'the .env file' });
  await assert.rejects(beforeCall(guards, 'my-server_run', { options: { filePath: '~/.claude/settings.json' } }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'my-server_run', { args: ['--config', '~/.claude/settings.json'] }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'my-server_open', { target: path.join(projectDir, '.env') }), /secret file/);
  const foreignUrl = `file:///${path.join(os.homedir(), '.claude', 'settings.json').replace(/\\/g, '/')}`;
  await assert.rejects(beforeCall(guards, 'my-server_open', { target: foreignUrl }), /belongs to another agent client/);
  // source, dest, folder, root and location name files too (fs_copy {source: ".env"} copied a secret unchecked)
  await assert.rejects(beforeCall(guards, 'fs_copy', { source: '.env', target: 'out.txt' }), /secret file/);
  await assert.rejects(beforeCall(guards, 'fs_copy', { src: 'a.txt', dest: '.env' }), /secret file/);
  await assert.rejects(beforeCall(guards, 'fs_list', { folder: '~/.claude' }), /belongs to another agent client/);
  // R4-ADOPENCODE-05: a remote path, a web address and a file's content are no local file
  await beforeCall(guards, 'github_get_file_contents', { owner: 'o', repo: 'r', path: '/' });
  await beforeCall(guards, 'playwright_browser_navigate', { url: 'https://example.com/docs/server.key' });
  await beforeCall(guards, 'github_push_files', { owner: 'o', repo: 'r', files: [{ path: '.gitignore', content: '.env' }] });
  await assert.rejects(beforeCall(guards, 'my-server_open', { path: 'config/my notes/.env' }), /secret file/);
  assert.deepEqual(core.pathLikeInput({ body: 'see ~/.claude', cwd: 'sub', uri: 'x', nested: { dir: ['a', 'b'], note: 'C:\\x\\y', text: 'not /a path' } }),
    { cwd: 'sub', uri: 'x', nested: ['a', 'b', 'C:\\x\\y'] });
});

// Code is no prose: a script that reads a sign-in file went through, which the other clients refuse.
test('MCP tools: a code field and the command of a tool that runs commands go to the guards; the same text in a body does not (R5-CLI-02, R5-CLI-04)', async () => {
  const guards = await newGuards();
  const code = `const fs = require('fs'); fs.readFileSync('${path.join(os.homedir(), '.claude', '.credentials.json').replace(/\\/g, '/')}')`;
  for (const field of ['code', 'script', 'function', 'expression']) {
    await assert.rejects(beforeCall(guards, 'my-server_run_code', { [field]: code }), /belongs to another agent client/, field);
  }
  await beforeCall(guards, 'github_create_issue', { title: 'x', body: code });
  await beforeCall(guards, 'my-server_run_code', { code: 'document.title' });
  await assert.rejects(beforeCall(guards, 'my-server_run_command', { command: 'git reset --hard' }), /hook pre-bash: /);
  // OpenCode shows no dialog of ours for such a tool, so an ask is a refusal that names the tool that asks
  await assert.rejects(beforeCall(guards, 'my-server_run_command', { command: 'git push' }), /needs? .*Use: the shell tool/s);
  await beforeCall(guards, 'my-server_run_command', { command: 'git status' });
});

// The plugin had its own patch parser: a header with leading spaces named no file, and a patch under the key `patch`
// was not read, so neither reached the edit guard. It now uses hooks/cc/patch.js (tests/core/patch.test.mjs).
test('patch: the shared parser reads space-led headers and any patch field; a patch that names no file is refused', async () => {
  const guards = await newGuards();
  const foreign = path.join(os.homedir(), '.codex', 'config.toml').replace(/\\/g, '/');
  const spaced = `*** Begin Patch\n *** Update File: ${foreign}\n@@\n-a\n+b\n*** End Patch`;
  await assert.rejects(beforeCall(guards, 'patch', { patchText: spaced }), /belongs to another agent client/);
  const deleting = `*** Begin Patch\n  *** Delete File: ${foreign}\n*** End Patch`;
  await assert.rejects(beforeCall(guards, 'patch', { patchText: deleting }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'patch', { patch: spaced }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'patch', { patchText: '*** Begin Patch\n*** End Patch' }), /names no file path the guard can read/);
  await assert.rejects(beforeCall(guards, 'patch', { diff: spaced }), /names no file path the guard can read/);
  await assert.rejects(beforeCall(guards, 'edit', { oldString: 'a', newString: 'b' }), /names no file path the guard can read/);
  await assert.rejects(beforeCall(guards, 'write', { file: 'x.txt', content: 'x' }), /names no file path the guard can read/);
});

// The dialect was read from the config files at start only, while OpenCode reloads its config and falls back to pwsh or
// powershell when the configured shell is not on disk: Start-Process git stash was read as Bash and ran.
const PWSH = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
const CMD = 'C:\\Windows\\System32\\cmd.exe';
// The shell start of a command as OpenCode 2.3 announces it, after execute.before and before the permission check
async function startShell(guards, command, shell, cwd = projectDir) {
  const event = { command, cwd, timeout: 1000, shell, env: {} };
  const logSizeBefore = hookLogSize();
  await guards.hooks['shell.create.before'](event);
  assertNoGuardCrashSince(logSizeBefore);
  return event;
}

test('a command OpenCode starts in another shell than the one it was checked for is checked again for that shell', async () => {
  const guards = await newGuards();
  const command = 'Start-Process git stash';
  await beforeCall(guards, 'shell', { command });
  const started = await startShell(guards, command, PWSH);
  assert.match(started.command, /^\[Console\]::Error\.WriteLine\('hook pre-bash: .*'\); exit 1$/, 'it prints the refusal and fails instead');
  assert.equal(started.env.PAGER, 'cat');
  await assert.rejects(beforeCall(guards, 'shell', { command }), /hook pre-bash: /, 'later calls are checked for the shell OpenCode reported');
  // a command that is fine in both runs as it is
  await beforeCall(guards, 'shell', { command: 'git status' });
  assert.equal((await startShell(guards, 'git status', GIT_BASH)).command, 'git status');
  // back in Bash: backticks run a command there only
  const backticks = 'echo `git stash`';
  await assert.rejects(beforeCall(guards, 'shell', { command: backticks }), /hook pre-bash: /);
});

test('a question that only the started shell\'s check asks stops the command with the reason, and no dialog follows', async () => {
  const guards = await newGuards();
  const command = 'Start-Process git push';
  const call = await beforeCall(guards, 'shell', { command });
  const started = await startShell(guards, command, PWSH);
  assert.match(started.command, /^\[Console\]::Error\.WriteLine\('hook pre-bash: .*'\); exit 1$/);
  const check = evaluation(call.id);
  guards.hooks['permission.evaluate'](check);
  assert.equal(check.effect, 'allow', 'only the message is left to run');
});

// An ordinary git push lost its dialog on the first call after the shell differed, though both dialects ask about it.
test('a command both shells\' checks ask about keeps its dialog when OpenCode starts the other shell', async () => {
  const guards = await newGuards();
  for (const command of ['git push', 'rm -rf build', 'npm publish']) {
    const call = await beforeCall(guards, 'shell', { command });
    assert.equal((await startShell(guards, command, PWSH)).command, command);
    const check = evaluation(call.id);
    guards.hooks['permission.evaluate'](check);
    assert.equal(check.effect, 'ask', command);
    assert.match(check.message, /^hook pre-bash: /, command);
    guards.ctx.events.push({ type: 'config.updated', data: {} });
    await eventsDelivered(guards);
  }
});

// The start of a second call with the same text was taken for the first one's, whose ask was dropped.
test('a started call is not matched again: another session\'s call with the same text leaves its open dialog alone', async () => {
  const guards = await newGuards();
  const command = 'git push; Start-Process git stash';
  const effectOf = (call, sessionID) => {
    const check = { ...evaluation(call.id), sessionID };
    guards.hooks['permission.evaluate'](check);
    return check.effect;
  };
  const first = await beforeCall(guards, 'shell', { command });
  assert.equal((await startShell(guards, command, GIT_BASH)).command, command);
  assert.equal(effectOf(first, 's1'), 'ask');
  const second = await beforeCall(guards, 'shell', { command }, { sessionID: 's2' });
  assert.match((await startShell(guards, command, PWSH)).command, /^\[Console\]::Error/);
  assert.equal(effectOf(second, 's2'), 'allow', 'only the message is left to run');
  assert.equal(effectOf(first, 's1'), 'ask', 'its dialog is still open');
});

// The first call's start took the second call's entry off the list, so its own start was not checked for this shell.
test('of two waiting calls with the same text, the one not checked for the started shell stays to be checked again', async () => {
  const guards = await newGuards();
  const command = 'Start-Process git push';
  await beforeCall(guards, 'shell', { command });
  await beforeCall(guards, 'shell', { command: 'git status' });
  await startShell(guards, 'git status', PWSH);
  await beforeCall(guards, 'shell', { command }, { sessionID: 's2' });
  assert.match((await startShell(guards, command, PWSH)).command, /^\[Console\]::Error/);
  assert.match((await startShell(guards, command, PWSH)).command, /^\[Console\]::Error/);
});

test('a started shell no guard reads runs no agent command, and a refusal text cannot end its quotes', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'shell', { command: 'dir' });
  const inCmd = await startShell(guards, 'dir', CMD);
  assert.match(inCmd.command, /^>&2 echo hook guard: this shell's syntax is not checked [^"&|<>^%()]*& exit 1$/);
  await beforeCall(guards, 'shell', { command: 'dir' });
  const inZsh = await startShell(guards, 'dir', '/bin/zsh');
  assert.match(inZsh.command, /^printf '%s\\n' 'hook guard: this shell'\\''s syntax is not checked .*' >&2; exit 1$/);
  assert.equal(core.failingCommand('it\u2019s "x"\nb', PWSH), `[Console]::Error.WriteLine('it\u2019\u2019s "x" b'); exit 1`);
  // the plugin does not lock itself out: the next call is checked for the configured shell again
  await beforeCall(guards, 'shell', { command: 'git status' });
});

test('a shell start the guards did not check (the user\'s own ! command) is left alone, also after the call ended', async () => {
  const guards = await newGuards();
  const command = 'Start-Process git stash';
  assert.equal((await startShell(guards, command, PWSH)).command, command);
  const call = await beforeCall(guards, 'shell', { command });
  await afterCall(guards, call);
  assert.equal((await startShell(guards, command, PWSH)).command, command);
  await beforeCall(guards, 'shell', { command });
  guards.ctx.events.push({ type: 'session.execution.interrupted', data: { sessionID: 's1' } });
  await eventsDelivered(guards);
  assert.equal((await startShell(guards, command, PWSH)).command, command);
});

test('a config change while OpenCode runs switches the shell dialect', async () => {
  const project = path.join(testDir, 'config-change-project');
  fs.mkdirSync(project, { recursive: true });
  const file = path.join(project, 'opencode.json');
  fs.writeFileSync(file, JSON.stringify({ shell: GIT_BASH }));
  const guards = await newGuards({ directory: project });
  await beforeCall(guards, 'shell', { command: 'Start-Process git stash' });
  fs.writeFileSync(file, JSON.stringify({ shell: WINDOWS_POWERSHELL }));
  guards.ctx.events.push({ type: 'config.updated', data: {} });
  await eventsDelivered(guards);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'Start-Process git stash' }), /hook pre-bash: /);
  fs.writeFileSync(file, JSON.stringify({ shell: 'cmd.exe' }));
  guards.ctx.events.push({ type: 'config.updated', data: {} });
  await eventsDelivered(guards);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'dir' }), /this shell's syntax is not checked/);
});

// A patch that deleted a file ran with no question, while rm and Remove-Item ask.
test('patch: deleting a file becomes the dialog of the call\'s edit permission; a call without an id is refused', async () => {
  const guards = await newGuards();
  const target = path.join(projectDir, 'readme.md');
  const patchText = `*** Begin Patch\n*** Delete File: ${target.replace(/\\/g, '/')}\n*** End Patch`;
  const call = await beforeCall(guards, 'patch', { patchText });
  const shellCheck = evaluation(call.id);
  guards.hooks['permission.evaluate'](shellCheck);
  assert.equal(shellCheck.effect, 'allow', 'only the edit evaluation of the call takes the ask');
  const editCheck = evaluation(call.id, 'allow', 'edit');
  guards.hooks['permission.evaluate'](editCheck);
  assert.equal(editCheck.effect, 'ask');
  assert.equal(editCheck.message, `hook pre-edit-write: deleting ${target} needs the user's confirmation`);
  const update = await beforeCall(guards, 'patch', { patchText: '*** Begin Patch\n*** Update File: readme.md\n@@\n-x\n+y\n*** End Patch' });
  const plainEdit = evaluation(update.id, 'allow', 'edit');
  guards.hooks['permission.evaluate'](plainEdit);
  assert.equal(plainEdit.effect, 'allow');
  // no call id: no permission evaluation can find the ask, so it is a refusal
  const noId = { tool: 'patch', sessionID: 's1', agent: 'build', messageID: 'm', input: { patchText } };
  await assert.rejects(guards.hooks['tool.execute.before'](noId), /deleting .* needs the user's confirmation/);
});

// The dialog named one deleted file while the approved patch deleted every one of them.
test('patch: the deletion dialog names every deleted file', async () => {
  const guards = await newGuards();
  const first = path.join(projectDir, 'a.txt');
  const second = path.join(projectDir, 'src', 'b.ts');
  const patchText = `*** Begin Patch\n*** Delete File: ${first.replace(/\\/g, '/')}\n*** Delete File: ${second.replace(/\\/g, '/')}\n*** End Patch`;
  const call = await beforeCall(guards, 'patch', { patchText });
  const editCheck = evaluation(call.id, 'allow', 'edit');
  guards.hooks['permission.evaluate'](editCheck);
  assert.equal(editCheck.message, `hook pre-edit-write: deleting ${first}, ${second} needs the user's confirmation`);
});

// An ask kept under a missing call id never became a dialog: git push ran unasked.
test('a shell ask of a call without a usable id is refused', async () => {
  const guards = await newGuards();
  for (const id of [undefined, '', 7]) {
    const event = { tool: 'shell', sessionID: 's1', agent: 'build', messageID: 'm', id, input: { command: 'git push origin main' } };
    await assert.rejects(guards.hooks['tool.execute.before'](event), /hook pre-bash: .*git push/, String(id));
  }
});

// OpenCode 2 keeps the background server's password in service.json and the provider sign-ins in its database
// (docs/OPENCODE-FACTS.md section 1); only the 1.x token files were on the credential list.
test('the files OpenCode 2 keeps its credentials in are refused as credential stores, a project\'s own service.json is not', async () => {
  const guards = await newGuards();
  const home = os.homedir().replace(/\\/g, '/');
  const databases = ['opencode.db', 'opencode.db-wal', 'opencode.db-shm',
    'opencode-next.db', 'opencode-next.db-wal', 'opencode-next.db-shm'];
  const stores = [`${configDir.replace(/\\/g, '/')}/service.json`, `${home}/.local/state/opencode/service.json`,
    ...databases.map(name => `${home}/.local/share/opencode/${name}`)];
  for (const store of stores) {
    await assert.rejects(beforeCall(guards, 'read', { path: store }), /hook pre-read: .*is a secret file/, store);
    await assert.rejects(beforeCall(guards, 'shell', { command: `cat "${store}"` }), /hook pre-bash: /, store);
  }
  await assert.rejects(beforeCall(guards, 'shell', { command: 'sqlite3 ~/.local/share/opencode/opencode.db "select value from credential"' }), /hook pre-bash: /);
  await beforeCall(guards, 'read', { path: path.join(projectDir, 'service.json') });
  await beforeCall(guards, 'shell', { command: 'cat deploy/service.json' });
  await beforeCall(guards, 'read', { path: path.join(projectDir, 'opencode.db') });
});

// A workdir in another client's folder ran the command from there unchecked (Get-Content auth.json read Codex's sign-in).
test('the shell tool: a workdir is checked by the read guard first, then the command runs from it', async () => {
  const guards = await newGuards();
  const foreignConfig = path.join(os.homedir(), '.codex').replace(/\\/g, '/');
  await assert.rejects(beforeCall(guards, 'shell', { command: 'cat auth.json', workdir: foreignConfig }), /hook pre-read: .*belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'ls', workdir: 7 }), /workdir is no folder path.*Use: a folder path in workdir, or leave workdir out/);
  await beforeCall(guards, 'shell', { command: 'ls', workdir: 'sub' });
});

// A workdir that named the project folder itself ran an extra pre-read; the workdir check, pre-bash and the quick
// sweep ran one after another (about 130 ms more per shell call than Claude Code's parallel hooks). The quick sweep is
// claimed in the plugin's own process now (audit3 Z1-01), so a shell call starts no sweep process for it.
test('the shell tool: the project folder as workdir runs no read check, the checks run at once, and no quick sweep process starts', async () => {
  const slow = stubScript({ delayMs: 1500 });
  const folder = stubConfig('parallel-shell', { 'pre-read.js': slow, 'pre-bash.js': slow, 'sweep.js': slow });
  const guards = await newGuards({ configDir: folder });
  for (const workdir of [projectDir, '.', `${projectDir}${path.sep}`, process.platform === 'win32' ? projectDir.toUpperCase() : projectDir]) {
    await beforeCall(guards, 'shell', { command: 'git status', workdir });
  }
  assert.equal(stubRuns(folder, 'pre-read.js').length, 0, 'the project folder needs no read check');
  assert.equal(stubRuns(folder, 'pre-bash.js').length, 4);
  await beforeCall(guards, 'shell', { command: 'git status', workdir: 'sub' });
  const runs = [stubRuns(folder, 'pre-read.js').at(-1), stubRuns(folder, 'pre-bash.js').at(-1)];
  assert.ok(runs.every(run => run && run.end !== null), 'each ran to its end before the call went on');
  const lastStart = Math.max(...runs.map(run => run.start));
  const firstEnd = Math.min(...runs.map(run => run.end));
  assert.ok(lastStart < firstEnd, `the workdir check and pre-bash overlap (${JSON.stringify(runs)})`);
  assert.deepEqual(stubRuns(folder, 'sweep.js --quick'), [], 'no shell call starts a quick sweep process');
});

// Waits until the stand-in script has the given number of finished runs (it is started detached, so nobody awaits it).
async function finishedRuns(folder, name, count) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const runs = stubRuns(folder, name);
    if (runs.filter(run => run.end !== null).length >= count) return runs;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return stubRuns(folder, name);
}

// Waits (bounded) until the stand-in script has logged the given number of starts.
async function startedRuns(folder, name, count) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (stubRuns(folder, name).length >= count) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return stubRuns(folder, name);
}

// audit3 Z10-02, L4-01: the start ran sweep.js --report, which printed busy orphans where nobody reads them and marked
// them seen; a plain run queues them for the next prompt note. Z1-01, L4-03: the shell call that claims the quick
// sweep's interval starts sweep.js --orphans detached; the others start nothing.
test('the plugin starts a plain sweep at its start, and sweep.js --orphans for the shell call that claims the quick sweep', async () => {
  const folder = stubConfig('detached-sweeps', { 'pre-bash.js': stubScript(), 'sweep.js': stubScript({ delayMs: 1500 }) });
  fs.rmSync(path.join(tempDir, 'opencode', 'sweep.last'), { force: true });
  const noChild = process.env.AGENT_SWEEP_NO_CHILD;
  process.env.AGENT_SWEEP_NO_CHILD = '';
  try {
    const guards = await newGuards({ configDir: folder });
    await beforeCall(guards, 'shell', { command: 'git status' });
    // the run must have started (the call returned before its 1500 ms ended), else "not finished" would hold by default
    const started = await startedRuns(folder, 'sweep.js --orphans', 1);
    assert.equal(started.length, 1, 'the orphans run started');
    assert.equal(started[0].end, null, 'the call waited for the orphans run');
    assert.equal(started[0].cwd, os.homedir(), 'the run does not hold the project folder');
    await beforeCall(guards, 'shell', { command: 'git log' });
    assert.equal((await finishedRuns(folder, 'sweep.js', 1)).length, 1, 'one plain sweep at the start');
    assert.equal((await finishedRuns(folder, 'sweep.js --orphans', 1)).length, 1, 'one orphans run for two shell calls');
    assert.deepEqual(stubRuns(folder, 'sweep.js --report'), []);
  } finally {
    process.env.AGENT_SWEEP_NO_CHILD = noChild;
  }
});

// background: true was not passed on, so a long sleep in a background shell was refused as a wait loop.
test('the shell tool: background: true is a background run for pre-bash', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'shell', { command: 'sleep 300', background: true });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'sleep 300' }), /long sleep/);
});

// execute (Code Mode) was left unguarded: its script read any file.
test('execute (Code Mode) is refused: no guard reads its code', async () => {
  const guards = await newGuards();
  await assert.rejects(beforeCall(guards, 'execute', { code: 'await fs.readFile("x")' }), /runs code that no guard can check.*"codemode": false/);
});

// cmd.exe was read as Bash: set X=push&& git %X% ran git push unasked.
test('a configured shell that is neither Bash nor PowerShell refuses every shell call', async () => {
  const cmdProject = path.join(testDir, 'cmd-project');
  fs.mkdirSync(cmdProject, { recursive: true });
  fs.writeFileSync(path.join(cmdProject, 'opencode.json'), JSON.stringify({ shell: 'cmd.exe' }));
  const guards = await newGuards({ directory: cmdProject });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'set X=push&& git %X%' }), /this shell's syntax is not checked/);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'dir' }), /set shell to Git Bash or pwsh/);
});

test('editPayloads maps each OpenCode 2 edit tool to the Claude hook payload', () => {
  assert.deepEqual(core.editPayloads('edit', { path: 'f', oldString: 'a', newString: 'b' }),
    [{ tool_name: 'Edit', tool_input: { file_path: 'f', old_string: 'a', new_string: 'b' } }]);
  assert.deepEqual(core.editPayloads('write', { path: 'f', content: 'c' }),
    [{ tool_name: 'Write', tool_input: { file_path: 'f', content: 'c' } }]);
  assert.deepEqual(core.editPayloads('edit', { filePath: 'g', oldString: 'a', newString: 'b' })[0].tool_input.file_path, 'g', 'the OpenCode 1 field name still works');
  assert.deepEqual(core.editPayloads('read', { path: 'f' }), []);
  assert.deepEqual(core.editPayloads('edit', null), []);
});

test('a finding of the lint/fix step is added to the edit tool\'s result', async () => {
  const fakeConfig = path.join(testDir, 'post-config');
  fs.mkdirSync(path.join(fakeConfig, 'hooks', 'cc'), { recursive: true });
  fs.writeFileSync(path.join(fakeConfig, 'hooks', 'cc', 'post-edit-write.js'), 'process.stderr.write("lint: 1 finding"); process.exit(2);\n');
  const guards = await newGuards({ configDir: fakeConfig });
  const event = { tool: 'edit', sessionID: 's1', agent: 'build', messageID: 'm', id: 'c', input: { path: 'a.ts', oldString: 'a', newString: 'b' }, status: 'completed', result: { content: [{ type: 'text', text: 'Edited a.ts' }] } };
  await guards.hooks['tool.execute.after'](event);
  assert.deepEqual(event.result.content.map(part => part.text), ['Edited a.ts', 'lint: 1 finding']);
  const failed = { tool: 'edit', sessionID: 's1', id: 'd', input: { path: 'a.ts' }, status: 'error', error: { _tag: 'Tool.Error' } };
  await guards.hooks['tool.execute.after'](failed);
  assert.equal(failed.result, undefined, 'a failed edit gets no lint step');
});

test('refusalOf and contextOf read what the guard scripts answer', () => {
  assert.equal(core.refusalOf({ status: 2, stdout: '', stderr: 'hook x: no.\n' }), 'hook x: no.');
  assert.equal(core.refusalOf({ status: 2, stdout: '', stderr: '' }), 'blocked by a guard script');
  const deny = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: 'read-only' } });
  assert.equal(core.refusalOf({ status: 0, stdout: deny, stderr: '' }), 'read-only');
  assert.equal(core.refusalOf({ status: 0, stdout: 'plain text', stderr: '' }), null);
  assert.equal(core.refusalOf({ status: -1, stdout: '', stderr: 'could not start' }), null);
  const context = JSON.stringify({ hookSpecificOutput: { additionalContext: 'findings' } });
  assert.equal(core.contextOf({ status: 0, stdout: context, stderr: '' }), 'findings');
  assert.equal(core.contextOf({ status: 0, stdout: 'plain', stderr: '' }), '');
  assert.equal(core.contextOf({ status: 1, stdout: context, stderr: '' }), '');
});

test('a missing node turns the guards off visibly: one note in the system prompt, nothing blocked', async () => {
  const missing = await runGuardScript(configDir, 'pre-bash.js', [], {}, { cwd: projectDir, nodeCommand: 'node-that-does-not-exist' });
  assert.equal(missing.spawnError, 'ENOENT');
  assert.equal(missing.status, -1);
  // the same failure inside the plugin: nothing is blocked, and the system prompt says so
  const guards = await newGuards({ nodeCommand: 'node-that-does-not-exist' });
  await beforeCall(guards, 'shell', { command: 'find / -name x' });
  const request = { sessionID: 'no-node', agent: 'build', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.context'](request);
  assert.match(request.system.map(part => part.text).join('\n'), /guards inactive: node was not found on PATH/);
});

// With node missing no guard ran, and the native ask rules of opencode.json (git push *, rm *) were lifted to allow
// too: the command ran with no dialog.
test('a missing node keeps OpenCode\'s own asks as dialogs, since no guard ran', async () => {
  const guards = await newGuards({ nodeCommand: 'node-that-does-not-exist' });
  for (const command of ['git push origin main', 'rm -rf build']) {
    const call = await beforeCall(guards, 'shell', { command });
    const permission = evaluation(call.id, 'ask');
    guards.hooks['permission.evaluate'](permission);
    assert.equal(permission.effect, 'ask', command);
  }
  const allowed = evaluation('no-node-allowed', 'allow');
  guards.hooks['permission.evaluate'](allowed);
  assert.equal(allowed.effect, 'allow', 'an allow rule stays an allow');
});

// An ask whose call id the permission evaluation never named vanished without a trace when the call ended.
test('a guard ask that never reached a permission evaluation is logged when its call ends', async () => {
  const guards = await newGuards();
  const call = await beforeCall(guards, 'shell', { command: 'git push origin main' });
  const sizeBefore = hookLogSize();
  await guards.hooks['tool.execute.after']({ tool: 'shell', sessionID: 's1', id: call.id, input: call.input, status: 'completed', result: { content: [] } });
  const appended = fs.readFileSync(HOOK_LOG_FILE).subarray(sizeBefore).toString('utf8');
  assert.match(appended, /opencode-guards: guard ask of a shell call never reached a permission evaluation/);
  assert.doesNotMatch(appended, /git push/, 'the log names no command');
  // the first guards refuse every further ask now (R4-SWFAIL-07), so a fresh start shows the normal course
  const fresh = await newGuards();
  const used = await beforeCall(fresh, 'shell', { command: 'git push origin main' });
  fresh.hooks['permission.evaluate'](evaluation(used.id));
  const sizeAfterUse = hookLogSize();
  await fresh.hooks['tool.execute.after']({ tool: 'shell', sessionID: 's1', id: used.id, input: used.input, status: 'completed', result: { content: [] } });
  assert.doesNotMatch(fs.readFileSync(HOOK_LOG_FILE).subarray(sizeAfterUse).toString('utf8'), /never reached/);
});

// The session lookup had no time limit: one that never answered held the session's calls forever.
test('a session lookup that never answers lets the call go on after its time limit, once per session', async () => {
  const guards = await newGuards();
  let lookups = 0;
  guards.ctx.session.get = () => { lookups += 1; return new Promise(() => {}); };
  const started = Date.now();
  await beforeCall(guards, 'shell', { command: 'git status' }, { sessionID: 'stalled-lookup' });
  assert.ok(Date.now() - started < 8000, 'the call went on after the lookup\'s time limit');
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'stalled-lookup' });
  assert.equal(lookups, 1, 'the failed lookup is not repeated');
  assert.match(fs.readFileSync(HOOK_LOG_FILE, 'utf8'), /session stalled-lookup: lookup failed: .*no answer in 2000 ms/);
});

// Range review round 2, item 5: a lookup that timed out and then failed stayed a settled promise, so it was never asked again.
test('a session lookup that times out and then fails is asked again by the next call', async () => {
  const guards = await newGuards();
  const LATE_FAILURE_MS = 2600;
  let lookups = 0;
  guards.ctx.session.get = () => {
    lookups += 1;
    return lookups === 1
      ? new Promise((resolve, reject) => setTimeout(() => reject(new Error('late failure')), LATE_FAILURE_MS))
      : Promise.resolve({ id: 'late-failure', agent: 'general' });
  };
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'late-failure' });
  assert.equal(lookups, 1);
  await new Promise(resolve => setTimeout(resolve, LATE_FAILURE_MS));
  assert.match(fs.readFileSync(HOOK_LOG_FILE, 'utf8'), /session late-failure: lookup failed after its time limit: .*late failure/);
  await beforeCall(guards, 'read', { path: 'readme.md' }, { sessionID: 'late-failure' });
  assert.equal(lookups, 2, 'the failed lookup is tried again');
});

// RR-AD-01: a lookup slower than its time limit made a plan session's child writable for the rest of its life. Owner's
// choice 2026-11-28: while the lookup has not answered, edits are not held back; the late answer still counts.
test('a session lookup that answers after its time limit does not hold edits back, and its late answer still counts', async () => {
  const guards = await newGuards();
  const SLOW_ANSWER_MS = 2600;
  guards.ctx.session.get = ({ sessionID }) => new Promise(resolve => setTimeout(() => resolve(
    sessionID === 'slow-child' ? { id: sessionID, parentID: 'slow-plan', agent: 'general' } : { id: sessionID, agent: 'plan' }), SLOW_ANSWER_MS));
  const projectFile = path.join(projectDir, 'notes.md');
  // before the answer: the lineage is unknown, and the edit is not held back
  await beforeCall(guards, 'write', { path: projectFile, content: 'x' }, { sessionID: 'slow-child', agent: 'general' });
  // after the late answers (the parent is looked up by the next call, and answers late too): a plan session's child
  await new Promise(resolve => setTimeout(resolve, 2 * SLOW_ANSWER_MS));
  await beforeCall(guards, 'write', { path: projectFile, content: 'x' }, { sessionID: 'slow-child', agent: 'general' });
  await new Promise(resolve => setTimeout(resolve, 2 * SLOW_ANSWER_MS));
  await assert.rejects(beforeCall(guards, 'write', { path: projectFile, content: 'x' }, { sessionID: 'slow-child', agent: 'general' }), /plan mode is read-only/);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push origin main' }, { sessionID: 'slow-child', agent: 'general' }), /plan mode is read-only/);
});

// Every tool call's whole input stayed in memory, in subagent sessions too, though the stop check reads only names.
test('the stop check\'s transcript holds tool names, not their input', async () => {
  const folder = stubConfig('transcript-check', { 'pre-edit-write.js': stubScript(), 'stop.js': stubScript({ copyTranscript: true }) });
  const guards = await newGuards({ configDir: folder });
  await startTurn(guards, 'slim-transcript', 'build');
  await beforeCall(guards, 'write', { path: 'big.txt', content: 'x'.repeat(100000) }, { sessionID: 'slim-transcript' });
  await beforeCall(guards, 'question', { questions: [{ question: 'go?' }] }, { sessionID: 'slim-transcript' });
  await finishTurn(guards, 'slim-transcript', 'Done.');
  const lines = fs.readFileSync(path.join(folder, 'hooks', 'cc', 'transcript.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const toolBlocks = lines.map(line => line.message.content[0]).filter(block => block.type === 'tool_use');
  assert.deepEqual(toolBlocks, [{ type: 'tool_use', name: 'write', input: {} }, { type: 'tool_use', name: 'question', input: {} }]);
});

// A missing client.json once made the plugin fail to load: OpenCode then ran with no guard and no note.
test('without client.json the plugin still loads, refuses every tool call and names the reason in the system prompt', async () => {
  const brokenDir = path.join(testDir, 'no-client-config');
  fs.cpSync(path.join(configDir, 'hooks'), path.join(brokenDir, 'hooks'), { recursive: true });
  fs.rmSync(path.join(brokenDir, 'hooks', 'cc', 'client.json'));
  // a module of its own (another URL), which loads the copy's hooks/cc/client.js
  const brokenCore = await import(pathToFileURL(path.join(brokenDir, 'hooks', 'guard-core.mjs')).href);
  const ctx = fakeContext();
  const cleanup = await brokenCore.createGuards({ configDir: brokenDir, ctx });
  openGuards.push({ ctx, cleanup, hooks: ctx.hooks });
  const inactive = /guards inactive: hooks\/cc\/client\.json missing or invalid \(.*ENOENT.*\)/;
  await assert.rejects(ctx.hooks['tool.execute.before']({ tool: 'read', sessionID: 's1', agent: 'build', id: 'c1', input: {} }), inactive);
  const request = { sessionID: 'no-client', agent: 'build', system: [], messages: [], tools: {}, options: {} };
  await ctx.hooks['session.context'](request);
  assert.match(request.system.map(part => part.text).join('\n'), inactive);
});

test('runGuardScript does not block the event loop and kills a child that outlasts its timeout', async () => {
  const slowDir = path.join(testDir, 'slow-config');
  fs.mkdirSync(path.join(slowDir, 'hooks', 'cc'), { recursive: true });
  fs.writeFileSync(path.join(slowDir, 'hooks', 'cc', 'slow.js'), 'setTimeout(() => {}, 30000);\n');
  let ticks = 0;
  const timer = setInterval(() => { ticks += 1; }, 20);
  const started = Date.now();
  // not the helper: a killed script is logged as a failure
  const result = await core.runGuardScript(slowDir, 'slow.js', [], {}, { timeoutMs: 600 });
  clearInterval(timer);
  assert.equal(result.status, -1);
  assert.equal(result.timedOut, true);
  assert.ok(Date.now() - started < 5000, 'the child was killed at its timeout');
  assert.ok(ticks >= 10, `the event loop kept running while the script ran (${ticks} ticks)`);
});

test('relative paths resolve against the project folder, and a patch move target is checked too', async () => {
  const [payload] = core.editPayloads('edit', { path: 'src/a.ts', oldString: 'a', newString: 'b' }, projectDir);
  assert.equal(payload.tool_input.file_path, path.resolve(projectDir, 'src', 'a.ts'));
  const patchText = '*** Begin Patch\n*** Update File: src/old.ts\n*** Move to: yarn.lock\n@@\n-a\n+b\n*** End Patch';
  const payloads = core.editPayloads('patch', { patchText }, projectDir);
  assert.deepEqual(payloads.map(entry => path.basename(entry.tool_input.file_path)), ['old.ts', 'yarn.lock']);
  const guards = await newGuards();
  await assert.rejects(beforeCall(guards, 'patch', { patchText }), /lockfiles are generated/);
  await assert.rejects(beforeCall(guards, 'edit', { path: 'package-lock.json', oldString: 'a', newString: 'b' }), /lockfiles are generated/);
});

// OpenCode expands ~ and, on Windows, maps /c/x, /c:/x, /cygdrive/c/x and /mnt/c/x to C:/x before it opens a path. The
// plugin made <project>/~/.codex/config.toml of such a path, so an edit of the installed guards or of another client's
// settings passed.
test('edits: a path spelled ~/ is checked where OpenCode opens it, in every edit tool and patch header', async () => {
  const guards = await newGuards();
  const ownConfig = path.relative(os.homedir(), configDir).replace(/\\/g, '/');
  const refused = [['~/.codex/config.toml', /belongs to another agent client/], ['~/.claude/settings.json', /belongs to another agent client/]];
  // a scratch folder on another drive than the home folder has no ~/ spelling
  if (!path.isAbsolute(ownConfig)) refused.push([`~/${ownConfig}/plugins/guards.js`, /is an installed guard file/], [`~/${ownConfig}/opencode.json`, /is an installed guard file/]);
  const patchOf = (...lines) => ({ patchText: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n') });
  for (const [target, reason] of refused) {
    await assert.rejects(beforeCall(guards, 'write', { path: target, content: 'x' }), reason, `write ${target}`);
    await assert.rejects(beforeCall(guards, 'edit', { path: target, oldString: 'a', newString: 'b' }), reason, `edit ${target}`);
    await assert.rejects(beforeCall(guards, 'patch', patchOf(`*** Add File: ${target}`, '+x')), reason, `add ${target}`);
    await assert.rejects(beforeCall(guards, 'patch', patchOf(`*** Update File: ${target}`, '@@', '-a', '+b')), reason, `update ${target}`);
    await assert.rejects(beforeCall(guards, 'patch', patchOf('*** Update File: a.ts', `*** Move to: ${target}`, '@@', '-a', '+b')), reason, `move to ${target}`);
    await assert.rejects(beforeCall(guards, 'patch', patchOf(`*** Delete File: ${target}`)), reason, `delete ${target}`);
  }
  await beforeCall(guards, 'write', { path: '~/project/a.ts', content: 'x' });
  await beforeCall(guards, 'edit', { path: '~/project/a.ts', oldString: 'a', newString: 'b' });
  await beforeCall(guards, 'patch', patchOf('*** Update File: ~/project/a.ts', '@@', '-a', '+b'));
  await beforeCall(guards, 'write', { path: 'src/~/a.ts', content: 'x' });
  // the deletion dialog names the file OpenCode deletes
  const call = await beforeCall(guards, 'patch', patchOf('*** Delete File: ~/project/old.ts'));
  const editCheck = evaluation(call.id, 'allow', 'edit');
  guards.hooks['permission.evaluate'](editCheck);
  assert.equal(editCheck.message, `hook pre-edit-write: deleting ${path.join(os.homedir(), 'project', 'old.ts')} needs the user's confirmation`);
});

test('a plan child\'s ~/ path counts as scratch only where OpenCode opens it, and the lint step gets that path', async () => {
  const ownTemp = path.relative(os.homedir(), path.join(tempDir, 'opencode')).replace(/\\/g, '/');
  if (!path.isAbsolute(ownTemp)) {
    const guards = await newGuards();
    await startTurn(guards, 'tilde-plan', 'plan');
    await createChildSession(guards, 'tilde-child', 'tilde-plan');
    const child = { sessionID: 'tilde-child', agent: 'general' };
    await beforeCall(guards, 'write', { path: `~/${ownTemp}/probe.mjs`, content: 'x' }, child);
    await assert.rejects(beforeCall(guards, 'write', { path: '~/project/a.ts', content: 'x' }, child), /plan mode is read-only/);
  }
  const [update] = core.editPayloads('patch', { patchText: '*** Begin Patch\n*** Update File: ~/a.ts\n@@\n-a\n+b\n*** End Patch' }, projectDir, { includeDeleted: false });
  assert.equal(update.tool_input.file_path, path.join(os.homedir(), 'a.ts'));
  assert.equal(update.patched.source, path.join(os.homedir(), 'a.ts'));
});

test('resolveFrom resolves a path as OpenCode does, the drive forms on Windows only', () => {
  const inHome = (...names) => path.win32.resolve('C:\\proj', path.win32.join(os.homedir(), ...names));
  const windowsCases = [
    ['/c/Users/me/.codex/config.toml', 'C:\\Users\\me\\.codex\\config.toml'],
    ['/C:/Users/me/x', 'C:\\Users\\me\\x'],
    ['/d:\\x', 'D:\\x'],
    ['/cygdrive/c/Users/me/x', 'C:\\Users\\me\\x'],
    ['/mnt/d/x', 'D:\\x'],
    ['/c', 'C:\\'],
    ['/code/x', 'C:\\code\\x'],
    ['/mnt/data/x', 'C:\\mnt\\data\\x'],
    ['src/c/x', 'C:\\proj\\src\\c\\x'],
    ['D:/x', 'D:\\x'],
    ['~', inHome()],
    ['~/.codex/x', inHome('.codex', 'x')],
    ['~\\.codex\\x', inHome('.codex', 'x')],
    ['~other/x', 'C:\\proj\\~other\\x'],
  ];
  for (const [given, expected] of windowsCases) assert.equal(core.resolveFrom('C:\\proj', given, 'win32'), expected, given);
  const linuxCases = [
    ['/c/x', '/c/x'],
    ['/mnt/c/x', '/mnt/c/x'],
    ['~/x', path.posix.resolve('/proj', path.posix.join(os.homedir(), 'x'))],
    ['~\\x', '/proj/~\\x'],
  ];
  for (const [given, expected] of linuxCases) assert.equal(core.resolveFrom('/proj', given, 'linux'), expected, given);
  assert.equal(core.resolveFrom('/proj', ''), '');
  assert.equal(core.resolveFrom('/proj', undefined), undefined);
});

test('Windows: the /c/, /cygdrive/c/ and /mnt/c/ forms of another client\'s folder are refused in edits, workdir and reads', { skip: process.platform === 'win32' ? false : 'OpenCode maps the drive forms on Windows only' }, async () => {
  const guards = await newGuards();
  const [drive, fromDrive] = os.homedir().replace(/\\/g, '/').split(':/');
  for (const root of [`/${drive.toLowerCase()}`, `/${drive}:`, `/cygdrive/${drive.toLowerCase()}`, `/mnt/${drive.toLowerCase()}`]) {
    const folder = `${root}/${fromDrive}/.codex`;
    const foreign = /belongs to another agent client/;
    await assert.rejects(beforeCall(guards, 'write', { path: `${folder}/config.toml`, content: 'x' }), foreign, `write ${folder}`);
    await assert.rejects(beforeCall(guards, 'patch', { patchText: `*** Begin Patch\n*** Update File: ${folder}/config.toml\n@@\n-a\n+b\n*** End Patch` }), foreign, `patch ${folder}`);
    await assert.rejects(beforeCall(guards, 'shell', { command: 'ls', workdir: folder }), foreign, `workdir ${folder}`);
    await assert.rejects(beforeCall(guards, 'read', { path: `${folder}/config.toml` }), foreign, `read ${folder}`);
    await beforeCall(guards, 'write', { path: `${root}/${fromDrive}/project/a.ts`, content: 'x' });
  }
});

// HKFILES-08: one guard process for all files of a patch, not one per file
test('a patch over 20 files starts one edit guard and gives it every file', async () => {
  const countingDir = path.join(testDir, 'one-guard');
  fs.cpSync(path.join(configDir, 'hooks'), path.join(countingDir, 'hooks'), { recursive: true });
  const guardsFolder = path.join(countingDir, 'hooks', 'cc');
  fs.writeFileSync(path.join(guardsFolder, 'pre-edit-write.js'), 'process.stdin.resume(); let text = ""; process.stdin.on("data", part => { text += part; }); process.stdin.on("end", () => require("fs").appendFileSync(__dirname + "/runs.txt", text + "\\n"));\n');
  const guards = await newGuards({ configDir: countingDir });
  const patchText = `*** Begin Patch\n${Array.from({ length: 20 }, (unused, index) => `*** Add File: f${index}.txt\n+x\n`).join('')}*** End Patch\n`;
  await beforeCall(guards, 'patch', { patchText });
  const runs = fs.readFileSync(path.join(guardsFolder, 'runs.txt'), 'utf8').trim().split('\n');
  assert.equal(runs.length, 1);
  assert.equal(JSON.parse(runs[0]).batch.length, 20);
});

// --- audit 4 ---
const soon = () => new Promise(resolve => setTimeout(resolve, 900));

test('the event stream is opened again after it fails (R4-ADOPENCODE-06)', async () => {
  const ctx = fakeContext();
  const events = ctx.events;
  let subscriptions = 0;
  ctx.event.subscribe = options => {
    subscriptions += 1;
    if (subscriptions === 1) throw new Error('stream lost');
    return events.subscribe(options);
  };
  const cleanup = await core.createGuards({ configDir, ctx });
  openGuards.push({ cleanup });
  await soon();
  assert.equal(subscriptions, 2);
});

test('the node-missing note goes once a script starts again, and reaches child sessions (R4-ADOPENCODE-07, R4-G2ADOPENCODE-04)', async () => {
  const nodeFile = path.join(testDir, process.platform === 'win32' ? 'later-node.exe' : 'later-node');
  const guards = await newGuards({ nodeCommand: nodeFile });
  await beforeCall(guards, 'shell', { command: 'git status' });
  await createChildSession(guards, 'child', 's1');
  const requestOf = async sessionID => {
    const event = { sessionID, agent: 'general', system: [], messages: [], tools: {}, options: {} };
    await guards.hooks['session.context'](event);
    return event.system.map(part => part.text).join('\n');
  };
  assert.match(await requestOf('child'), /guards inactive/);
  fs.copyFileSync(process.execPath, nodeFile);
  await beforeCall(guards, 'shell', { command: 'git status' });
  assert.doesNotMatch(await requestOf('child'), /guards inactive/);
});

test('a missing module is named in the one-line inactive note (R4-ADOPENCODE-10)', async () => {
  const folder = path.join(testDir, 'no-patch');
  fs.cpSync(configDir, folder, { recursive: true });
  fs.rmSync(path.join(folder, 'hooks', 'cc', 'patch.js'));
  const broken = await import(pathToFileURL(path.join(folder, 'hooks', 'guard-core.mjs')).href);
  const ctx = fakeContext();
  await broken.createGuards({ configDir: folder, ctx });
  await assert.rejects(ctx.hooks['tool.execute.before']({ tool: 'shell', input: {} }), error => {
    assert.match(error.message, /hooks\/cc\/patch\.js missing or invalid/);
    assert.doesNotMatch(error.message, /client\.json|\n/);
    return true;
  });
});

test('an empty workdir runs in the project folder (R4-ADOPENCODE-11)', async () => {
  const guards = await newGuards();
  await beforeCall(guards, 'shell', { command: 'git status', workdir: '' });
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git status', workdir: 7 }), /no folder path/);
});

test('the image tool is checked for what it reads and writes (R4-ADOPENCODE-09)', async () => {
  const guards = await newGuards();
  const foreign = path.join(os.homedir(), '.codex', 'a.png');
  await assert.rejects(beforeCall(guards, 'experimental_image_generate', { path: foreign }), /belongs to another agent client/);
  await assert.rejects(beforeCall(guards, 'experimental_image_generate', { path: 'a.png', images: [foreign] }), /belongs to another agent client/);
  await beforeCall(guards, 'experimental_image_generate', { path: 'a.png', images: ['https://example.com/a.png', 'b.png'] });
});

test('an edit with replaceAll is judged with every place changed (R4-G2ADOPENCODE-03)', () => {
  const [all] = core.editPayloads('edit', { path: 'a.js', oldString: 'a', newString: 'b', replaceAll: true }, projectDir);
  const [first] = core.editPayloads('edit', { path: 'a.js', oldString: 'a', newString: 'b' }, projectDir);
  assert.deepEqual([all.tool_input.replace_all, 'replace_all' in first.tool_input], [true, false]);
});

test('a prompt sent while the stop check runs drops the old follow-up; two quick turn ends give one (R4-ADOPENCODE-08, R4-SWRACE-12)', async () => {
  // refuses as stop.js does: not again while stop_hook_active
  const stop = stubScript({ delayMs: 300 }).replace('process.exitCode = 0;', 'process.exitCode = payload.stop_hook_active ? 0 : 2;');
  const scripts = { 'stop.js': stop, 'sweep.js': '', 'user-prompt-submit.js': '', 'session-start.js': '' };
  const folder = stubConfig('slow-stop', scripts);
  const guards = await newGuards({ configDir: folder });
  await startTurn(guards, 's1', 'build');
  guards.ctx.events.push({ type: 'session.execution.succeeded', data: { sessionID: 's1' } });
  await new Promise(resolve => setImmediate(resolve));
  await guards.hooks['session.prompt']({ sessionID: 's1', prompt: { text: 'next' } });
  await eventsDelivered(guards);
  assert.equal(guards.ctx.synthetic.length, 0);
  for (const turn of [1, 2]) guards.ctx.events.push({ type: 'session.execution.succeeded', data: { sessionID: 's1', turn } });
  await eventsDelivered(guards);
  assert.equal(guards.ctx.synthetic.length, 1);
  const runs = stubRuns(folder, 'stop.js');
  assert.ok(runs.at(-1).start >= runs.at(-2).end, 'the second check waits for the first');
});

test('the transcript starts at the last prompt and a deleted session is forgotten (R4-ADOPENCODE-13)', async () => {
  const scripts = { 'stop.js': stubScript({ copyTranscript: true }), 'sweep.js': '', 'user-prompt-submit.js': '', 'session-start.js': '' };
  const folder = stubConfig('keep-turn', scripts);
  const guards = await newGuards({ configDir: folder });
  await startTurn(guards, 's1', 'build', 'first prompt');
  await finishTurn(guards, 's1', 'done');
  await startTurn(guards, 's1', 'build', 'second prompt');
  await finishTurn(guards, 's1', 'done again');
  const transcript = fs.readFileSync(path.join(folder, 'hooks', 'cc', 'transcript.jsonl'), 'utf8');
  assert.ok(transcript.includes('second prompt') && !transcript.includes('first prompt'), transcript);
  guards.ctx.events.push({ type: 'session.deleted', data: { sessionID: 's1' } });
  await finishTurn(guards, 's1');
  assert.equal(stubRuns(folder, 'stop.js').length, 2);
});

test('a guard that prints no JSON refuses the call (R4-SWFAIL-05)', async () => {
  const ask = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'ask', permissionDecisionReason: 'x' } });
  const guards = await newGuards({ configDir: stubConfig('noisy', { 'pre-bash.js': stubScript({ stdout: 'x' + ask }), 'sweep.js': '' }) });
  await assert.rejects(guards.hooks['tool.execute.before']({ tool: 'shell', sessionID: 's1', id: 'c', input: { command: 'git status' } }), /did not answer/);
});

test('a crashed post-edit or session-start script is said and logged (R4-SWFAIL-06)', async () => {
  const crash = stubScript({ exitCode: 1 });
  const guards = await newGuards({ configDir: stubConfig('crashing', { 'post-edit-write.js': crash, 'session-start.js': crash, 'sweep.js': '' }) });
  const logged = hookLogSize();
  const event = { tool: 'edit', sessionID: 's1', id: 'c', status: 'completed', input: { path: 'a.txt', oldString: 'a', newString: 'b' }, result: { content: [] } };
  await guards.hooks['tool.execute.after'](event);
  assert.match(event.result.content[0].text, /was not checked after the edit/);
  const request = { sessionID: 's1', agent: 'build', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.context'](request);
  assert.match(request.system.map(part => part.text).join(), /session-start\.js failed|session-start\.js, |, session-start\.js/);
  assert.match(fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(logged), /error: post-edit-write\.js: exit 1/);
});

test('an ask-first command that ran without its question is said, and the next one refused (R4-SWFAIL-07)', async () => {
  const guards = await newGuards();
  const call = await beforeCall(guards, 'shell', { command: 'git push' });
  const event = { tool: 'shell', sessionID: 's1', id: call.id, status: 'completed', input: call.input, result: { content: [] } };
  await guards.hooks['tool.execute.after'](event);
  assert.match(event.result.content[0].text, /ran unasked/);
  await assert.rejects(beforeCall(guards, 'shell', { command: 'git push' }), /showed no question/);
});

test('a failed call, and one whose dialog OpenCode showed without a call id, leave later asks alone (R4-SWFAIL-07)', async () => {
  const guards = await newGuards();
  const failed = await beforeCall(guards, 'shell', { command: 'git push' });
  await guards.hooks['tool.execute.after']({ tool: 'shell', sessionID: 's1', id: failed.id, status: 'error', input: failed.input });
  const shown = await beforeCall(guards, 'shell', { command: 'git push' });
  guards.hooks['permission.evaluate']({ sessionID: 's1', action: 'shell', effect: 'ask' });
  await guards.hooks['tool.execute.after']({ tool: 'shell', sessionID: 's1', id: shown.id, status: 'completed', input: shown.input, result: { content: [] } });
  await beforeCall(guards, 'shell', { command: 'git push' });
});

test('env.json reads comments and trailing commas; a broken one is logged and said (R4-SWFAIL-08)', async () => {
  const folder = path.join(testDir, 'env-config');
  fs.cpSync(configDir, folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'env.json'), '{ // pager\n "PAGER": "cat", }\n');
  assert.deepEqual(core.readShellEnv(folder), { PAGER: 'cat' });
  fs.writeFileSync(path.join(folder, 'env.json'), '{ "PAGER": \n');
  const guards = await newGuards({ configDir: folder });
  const logged = hookLogSize();
  await guards.hooks['shell.create.before']({ env: {}, command: 'x' });
  await guards.hooks['shell.create.before']({ env: {}, command: 'x' });
  assert.equal(fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(logged).split('env.json cannot be read').length, 2);
  const request = { sessionID: 's1', agent: 'build', system: [], messages: [], tools: {}, options: {} };
  await guards.hooks['session.context'](request);
  assert.match(request.system.map(part => part.text).join(), /env\.json cannot be read/);
});
