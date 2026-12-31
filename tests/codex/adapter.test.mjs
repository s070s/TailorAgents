// The OpenAI Codex CLI hook adapter (clients/codex/files/hooks/codex-adapter.mjs) in a scratch render of the codex
// tree: its pure helpers, every event run as Codex runs it (stdin JSON, stdout JSON or text, always exit 0), and the
// ask coverage of the shell policy: every ask of core/policy/shell-policy.json in its PowerShell forms, and every ask
// case of tests/core/pre-bash.cases.json, either hits a prompt rule of the rendered rules/tailor-agents.rules (no
// answer: Codex asks) or comes back as a refusal with the ask hint, never as a silent allow. The PowerShell cases of
// pre-bash.cases.json and the generated foreign-root cases also run through the codex render's pre-bash.js.
// TEMP and TMP point into the scratch folder and the sweep runs dry on an empty process list, so no test touches this
// PC's processes, its real temp folders, ~/.codex or ~/.agents.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_DIR, renderTo } from '../../tools/render.mjs';
import { readShellPolicy } from '../../tools/generators.mjs';
import { configSecretCases, fillCases, fillPlaceholders, foreignRootCases, guardFileCases, loadCases, placeholderValues } from '../core/pre-bash-cases.mjs';
import { NOT_BARE_FORMS, STILL_BARE_FORMS } from '../support/bare-interpreter-cases.mjs';

const SCRATCH_DIR = path.join(process.env.AGENTS_TEST_SCRATCH_DIR || path.join(os.tmpdir(), 'claude'),
  `test-codex-${crypto.randomBytes(6).toString('hex')}`);
const TREE_DIR = path.join(SCRATCH_DIR, 'tree');
const PROJECT_DIR = path.join(SCRATCH_DIR, 'project');
const TEMP_DIR = path.join(SCRATCH_DIR, 'tmp');
fs.mkdirSync(TEMP_DIR, { recursive: true });
fs.mkdirSync(PROJECT_DIR, { recursive: true });
const SWEEP_STATE_FILE = path.join(SCRATCH_DIR, 'sweep-state.json');
const SWEEP_MSYS_FILE = path.join(SCRATCH_DIR, 'sweep-msys.txt');
fs.writeFileSync(SWEEP_STATE_FILE, '{"procs":[]}');
fs.writeFileSync(SWEEP_MSYS_FILE, '');
// every child (adapter, guard scripts, detached sweep) inherits these; os.tmpdir() follows TEMP as well
Object.assign(process.env, {
  TEMP: TEMP_DIR, TMP: TEMP_DIR, AGENT_SWEEP_DRY: '1', AGENT_SWEEP_NO_CHILD: '1',
  AGENT_SWEEP_STATE_FILE: SWEEP_STATE_FILE, AGENT_SWEEP_MSYS_FILE: SWEEP_MSYS_FILE,
});
renderTo('codex', TREE_DIR);

const ADAPTER = path.join(TREE_DIR, 'hooks', 'codex-adapter.mjs');
const PRE_BASH = path.join(TREE_DIR, 'hooks', 'cc', 'pre-bash.js');
const RULES_PATH = path.join(TREE_DIR, 'rules', 'tailor-agents.rules');
const adapter = await import(pathToFileURL(ADAPTER).href);
const asks = await import(pathToFileURL(path.join(TREE_DIR, 'hooks', 'codex-asks.mjs')).href);
const PREFIXES = asks.installedPrefixes(TREE_DIR);
const { bareInterpreterOf } = createRequire(import.meta.url)(path.join(TREE_DIR, 'hooks', 'cc', 'bare-interpreter.js'));
const HOOK_TIMEOUT_MS = 30000;
const SESSION_END_LIMIT_MS = 3000;
const FOREIGN_FILE = path.join(os.homedir(), '.claude', 'settings.json').replace(/\\/g, '/');
const FOREIGN_REFUSAL = 'belongs to another agent client';

after(() => fs.rmSync(SCRATCH_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }));

// hooks.log of the scratch TEMP: a guard that crashed logs "<hook>: error: ..." there, and a crash must fail a test
// even where the hook's exit code looks right.
const HOOK_LOG_FILE = path.join(TEMP_DIR, 'codex', 'hooks.log');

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

// One adapter run: { status, stdout, stderr, answer } (answer = parsed stdout when it is JSON, else null).
function runAdapter(eventName, payload, { rawInput } = {}) {
  const logSizeBefore = hookLogSize();
  const result = spawnSync(process.execPath, [ADAPTER, eventName], {
    input: rawInput ?? JSON.stringify(payload), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  // unreadable input is meant to log a failure line
  if (rawInput === undefined) assertNoGuardCrashSince(logSizeBefore);
  const stdout = result.stdout || '';
  let answer = null;
  try { answer = stdout.trim() === '' ? null : JSON.parse(stdout); } catch { answer = null; }
  return { status: result.status, stdout, stderr: result.stderr || '', answer };
}

const preTool = (toolName, toolInput, { cwd = PROJECT_DIR, mode = 'default' } = {}) => runAdapter('pre-tool', {
  hook_event_name: 'PreToolUse', session_id: 'test', turn_id: 't', cwd, permission_mode: mode, tool_name: toolName, tool_input: toolInput,
});

function assertDenied(result, text) {
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.answer, `expected a refusal; stdout: ${result.stdout}; stderr: ${result.stderr}`);
  const output = result.answer.hookSpecificOutput;
  assert.deepEqual([output.hookEventName, output.permissionDecision], ['PreToolUse', 'deny']);
  assert.ok(output.permissionDecisionReason.includes(text), output.permissionDecisionReason);
}

function assertAllowed(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '', `expected no answer; stdout: ${result.stdout}`);
}

const patchText = (filePath, body = ['@@', '-a', '+b']) => ['*** Begin Patch', `*** Update File: ${filePath}`, ...body, '*** End Patch', ''].join('\n');

// --- pure helpers ---

test('toolKind passes the tools that only talk to agents, with and without the collaboration prefix', () => {
  for (const name of ['followup_task', 'send_message', 'interrupt_agent', 'list_agents', 'spawn_agent', 'wait_agent']) {
    for (const spelled of [name, `collaboration${name}`, `collaboration.${name}`, `collaboration__${name}`]) assert.equal(adapter.toolKind(spelled), 'pass', spelled);
  }
  // an unknown or MCP name stays with pre-read, whatever it starts with
  for (const name of ['collaborationread_file', 'collaboration', 'mcp__collaboration__send_message', 'xsend_message']) {
    assert.equal(adapter.toolKind(name), 'read', name);
  }
  assert.equal(adapter.toolKind('collaborationexec_command'), 'read');
});

test('toolKind sorts Codex tool names into shell, edit, code, pass and read (every other tool), and none without a name', () => {
  const kinds = Object.fromEntries(['Bash', 'shell', 'shell_command', 'exec_command', 'local_shell', 'apply_patch', 'Edit', 'Write', 'view_image',
    'read_file', 'spawn_agent', 'mcp__x__y', 'update_plan', 'write_stdin', 'js_repl', 'some_new_tool', ''].map(name => [name, adapter.toolKind(name)]));
  assert.deepEqual(kinds, { Bash: 'shell', shell: 'shell', shell_command: 'shell', exec_command: 'shell', local_shell: 'shell', apply_patch: 'edit',
    Edit: 'edit', Write: 'edit', view_image: 'read', read_file: 'read', spawn_agent: 'pass', mcp__x__y: 'read', update_plan: 'pass',
    write_stdin: 'shell', js_repl: 'code', some_new_tool: 'read', '': null });
});

test('shellDirectory resolves a workdir from the session folder; runsPowerShell accepts only pwsh and powershell', () => {
  assert.equal(adapter.shellDirectory({ cmd: 'x', workdir: 'sub' }, PROJECT_DIR), path.join(PROJECT_DIR, 'sub'));
  assert.equal(adapter.shellDirectory({ cmd: 'x' }, PROJECT_DIR), PROJECT_DIR);
  for (const shell of [undefined, 'pwsh', 'pwsh.exe', 'PowerShell.exe', 'C:/Program Files/PowerShell/7/pwsh.exe', '"C:\\Program Files\\PowerShell\\7\\pwsh.exe"']) {
    assert.equal(adapter.runsPowerShell({ cmd: 'x', shell }), true, String(shell));
  }
  for (const shell of ['bash', 'cmd.exe', 'C:/Windows/System32/cmd.exe', '/bin/sh', 'zsh', 42]) assert.equal(adapter.runsPowerShell({ cmd: 'x', shell }), false, String(shell));
});

test('normalizePayload keeps Codex\'s permission mode names, reads bypassPermissions and anything else as default', () => {
  assert.equal(adapter.normalizePayload({ permission_mode: 'plan' }).permission_mode, 'plan');
  assert.equal(adapter.normalizePayload({ permission_mode: 'bypassPermissions' }).permission_mode, 'default');
  assert.equal(adapter.normalizePayload({ permission_mode: 'yolo' }).permission_mode, 'default');
  assert.equal(adapter.normalizePayload(null).source, 'startup');
  assert.equal(adapter.shellCommandOf({ command: ['git', 'status'] }), 'git status');
  assert.equal(adapter.shellCommandOf({ command: 'git status' }), 'git status');
  assert.equal(adapter.shellCommandOf(null), '');
});

test('editPayloads gives one Edit per patched file, relative paths from the session folder', () => {
  const edits = adapter.editPayloads({ command: patchText('a.txt') }, PROJECT_DIR);
  assert.deepEqual(edits, [{ tool_name: 'Edit', tool_input: { file_path: path.join(PROJECT_DIR, 'a.txt'), edits: [{ old_string: 'a', new_string: 'b' }] },
    patched: { source: path.join(PROJECT_DIR, 'a.txt'), hunks: [{ before: 'a', after: 'b' }] } }]);
  assert.deepEqual(adapter.editPayloads({ file_path: 'b.txt', content: 'x' }, PROJECT_DIR),
    [{ tool_name: 'Edit', tool_input: { file_path: path.join(PROJECT_DIR, 'b.txt'), content: 'x' } }]);
  assert.deepEqual(adapter.editPayloads({}, PROJECT_DIR), []);
});

test('editPayloads keeps a space-led header line inside an Update File section as context of that file', () => {
  const text = ['*** Begin Patch', '*** Update File: a.txt', '@@', ' *** Update File: b.txt', '-old', '+new', '*** End Patch', ''].join('\n');
  assert.deepEqual(adapter.editPayloads({ command: text }, PROJECT_DIR),
    [{ tool_name: 'Edit', tool_input: { file_path: path.join(PROJECT_DIR, 'a.txt'), edits: [{ old_string: 'old', new_string: 'new' }] },
      patched: { source: path.join(PROJECT_DIR, 'a.txt'), hunks: [{ before: '*** Update File: b.txt\nold', after: '*** Update File: b.txt\nnew' }] } }]);
  // after an Add File section Codex starts the next section at that line and trims it: still a header there
  const afterAdd = ['*** Begin Patch', '*** Add File: a.txt', '+x', '  *** Update File: b.txt', '@@', '-old', '+new', '*** End Patch', ''].join('\n');
  assert.deepEqual(adapter.editPayloads({ command: afterAdd }, PROJECT_DIR).map(edit => [edit.tool_input.file_path, edit.tool_input.content ?? edit.tool_input.edits[0].new_string]),
    [[path.join(PROJECT_DIR, 'a.txt'), 'x\n'], [path.join(PROJECT_DIR, 'b.txt'), 'new']]);
});

test('verdictOf reads exit 2, deny and ask, lets exit 0 pass and refuses a guard that did not answer', () => {
  assert.deepEqual(adapter.verdictOf({ status: 2, stdout: '', stderr: 'hook x: no.\n' }), { kind: 'deny', reason: 'hook x: no.' });
  const ask = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'ask', permissionDecisionReason: 'git push needs your confirmation (skipped in Bypass permissions mode)' } });
  assert.deepEqual(adapter.verdictOf({ status: 0, stdout: ask, stderr: '' }), { kind: 'ask', reason: 'git push needs your confirmation' });
  assert.equal(adapter.verdictOf({ status: 0, stdout: '', stderr: '' }).kind, 'allow');
  assert.deepEqual(adapter.verdictOf({ status: -1, stdout: '', stderr: '', error: 'spawnSync node ETIMEDOUT' }, 'pre-bash.js'),
    { kind: 'deny', reason: 'hook pre-bash: did not answer (spawnSync node ETIMEDOUT), so the call was not run. Use: run the call again; if it repeats, split the call' });
  // the same hint as Copilot's adapter gives: a node that cannot start is no time-out
  assert.match(adapter.verdictOf({ status: -1, stdout: '', stderr: '', error: 'spawnSync node ENOENT' }, 'pre-bash.js').reason, /Use: tell the user/);
  assert.equal(adapter.verdictOf({ status: 1, stdout: '', stderr: 'boom\n' }).kind, 'deny');
});

// A guard that ran out of time was refused with no "Use:" part, unlike every other refusal (Z4-03).
test('verdictOf tells the model to retry after a time-out and to tell the user when a guard failed', () => {
  const late = adapter.verdictOf({ status: -1, stdout: '', stderr: '', error: "the hook event's time ran out" }, 'pre-bash.js');
  assert.match(late.reason, /time ran out\), so the call was not run\. Use: run the call again; if it repeats, split the call$/);
  const crashed = adapter.verdictOf({ status: 1, stdout: '', stderr: 'Error: Cannot find module\n' }, 'pre-read.js');
  assert.match(crashed.reason, /^hook pre-read: did not answer \(Error: Cannot find module\), so the call was not run\. Use: tell the user .*install\.ps1 -Clients codex/);
});

test('shellTextOf reads write_stdin chars as command text and refuses control keys', () => {
  assert.equal(adapter.shellTextOf('write_stdin', { chars: 'git status\r\nls\n' }), 'git status\nls\n');
  assert.equal(adapter.shellTextOf('write_stdin', { session_id: 1 }), '');
  assert.equal(adapter.shellTextOf('write_stdin', { chars: '\u0003' }), null);
  assert.equal(adapter.shellTextOf('write_stdin', { chars: 'ab\tc' }), null);
  assert.equal(adapter.shellTextOf('exec_command', { cmd: 'git status' }), 'git status');
});

test('the adapter\'s pre-tool and post-tool deadlines follow the hooks template\'s timeouts', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'codex-hooks.json'), 'utf8'));
  assert.equal(adapter.PRE_TOOL_TIMEOUT_SEC, template.hooks.PreToolUse[0].hooks[0].timeout);
  assert.equal(adapter.POST_TOOL_TIMEOUT_SEC, template.hooks.PostToolUse[0].hooks[0].timeout);
  assert.equal(adapter.PERMISSION_REQUEST_TIMEOUT_SEC, template.hooks.PermissionRequest[0].hooks[0].timeout);
});

test('post-tool stops within its deadline and names each file it had no time to check', () => {
  const twoFiles = ['*** Begin Patch', '*** Add File: one.txt', '+a', '*** Add File: two.txt', '+b', '*** End Patch', ''].join('\n');
  const payload = { hook_event_name: 'PostToolUse', session_id: 'late', cwd: PROJECT_DIR, tool_name: 'apply_patch', tool_input: { command: twoFiles } };
  const started = Date.now();
  const answer = adapter.handleEvent('post-tool', payload, started - adapter.POST_TOOL_TIMEOUT_SEC * 1000);
  assert.ok(Date.now() - started < 5000, 'no guard was started after the deadline');
  const notes = answer.hookSpecificOutput.additionalContext.split('\n');
  assert.equal(notes.length, 2, notes.join('\n'));
  assert.ok(notes[0].includes(path.join(PROJECT_DIR, 'one.txt')) && notes[0].includes('time ran out'), notes[0]);
});

test('askAnswer sends a command no prompt rule starts like straight to the user, whatever its spelling (G3X2-04)', () => {
  for (const command of ['rsync -a --delete a b', 'robocopy a b /MIR', 'yarn', 'node scripts/land.mjs', 'dd if=a of=b', 'git diff --output x']) {
    const refusal = adapter.askAnswer(command, 'needs your confirmation', PREFIXES).hookSpecificOutput.permissionDecisionReason;
    assert.ok(refusal.includes(adapter.NO_RULE_HINT), `${command}: ${refusal}`);
    assert.ok(!refusal.includes('that plain form'), `${command}: ${refusal}`);
  }
  // a command a rule starts keeps the plain-form hint, and so does a form that is not plain words
  for (const command of ['git worktree remove x --force', 'git push && echo done', 'git push "origin"',
    'git -C C:/x/repo push origin main', 'git.exe push', 'git --no-pager push', 'npm.cmd install', 'npm --prefix app install']) {
    const refusal = adapter.askAnswer(command, 'needs your confirmation', PREFIXES).hookSpecificOutput.permissionDecisionReason;
    assert.ok(refusal.includes(adapter.ASK_HINT), `${command}: ${refusal}`);
  }
});

test('askAnswer leaves a covered command to Codex and refuses any other form with the hint and the exact spelling', () => {
  assert.equal(adapter.askAnswer('git push origin main', 'git push needs your confirmation', PREFIXES), null);
  const refusal = adapter.askAnswer('remove-item x', 'Remove-Item needs your confirmation', PREFIXES).hookSpecificOutput.permissionDecisionReason;
  assert.ok(refusal.includes(adapter.ASK_HINT));
  assert.ok(refusal.includes('write `Remove-Item`'), refusal);
  assert.ok(adapter.askAnswer('git push', 'x', []), 'without the rules file every ask is refused');
});

test('transcriptFor builds the closing answer stop.js reads, or a question-shaped stand-in without one', () => {
  assert.equal(adapter.transcriptFor('All done.')[1].message.content[0].text, 'All done.');
  assert.match(adapter.transcriptFor('')[1].message.content[0].text, /\?$/);
});

// --- audit 4 ---
// A tree of its own without one file or with a stand-in for one, so the other tests keep the rendered one.
function changedTree(name, relativePath, content) {
  const tree = path.join(SCRATCH_DIR, name);
  fs.cpSync(TREE_DIR, tree, { recursive: true });
  const target = path.join(tree, ...relativePath.split('/'));
  if (content === null) fs.rmSync(target);
  else fs.writeFileSync(target, content);
  return tree;
}

function runTree(tree, eventName, payload) {
  const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'codex-adapter.mjs'), eventName], {
    input: JSON.stringify({ session_id: path.basename(tree), cwd: PROJECT_DIR, ...payload }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, answer: JSON.parse(result.stdout.startsWith('{') ? result.stdout : 'null') };
}

test('without the rules file a git push names the missing file and the installer, not the plain form (R4-ADCODEX-06)', () => {
  const tree = changedTree('no-rules', 'rules/tailor-agents.rules', null);
  const result = runTree(tree, 'pre-tool', { tool_name: 'Bash', tool_input: { command: 'git push' } });
  assertDenied(result, 'rules/tailor-agents.rules is missing');
  assert.ok(result.stdout.includes('install.ps1 -Clients codex') && !result.stdout.includes('plain'), result.stdout);
  const deletion = runTree(tree, 'pre-tool', { tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Delete File: old.txt\n*** End Patch\n' } });
  assertDenied(deletion, 'rules/tailor-agents.rules is missing');
});

test('write_stdin refuses a line PowerShell would still continue (R4-ADCODEX-09)', () => {
  for (const chars of ['git `\n', 'git reset `\n', 'git commit -m "x\n', "Write-Output @'\nabc\n", 'git status |\n', '<# a\n', 'foreach ($x in 1) {\n']) {
    assertDenied(preTool('write_stdin', { session_id: 1, chars }), 'would read on');
  }
  for (const chars of ['git status\n', "# don't\ngit status\n", "Write-Output @'\nit's\n'@\n"]) assertAllowed(preTool('write_stdin', { session_id: 1, chars }));
});

test('the refusals of a shell patch name the apply_patch tool first and say it gets no lint (R4-ADCODEX-10)', () => {
  const unwritten = preTool('Bash', { command: 'Get-Content fix.patch -Raw | apply_patch' });
  assertDenied(unwritten, 'Use: the apply_patch tool;');
  assertDenied(unwritten, 'no lint or format check');
});

test('toolKind passes the agent tools under the multi_agent_v1 name too (R4-CFCODEX-V1)', () => {
  for (const name of ['multi_agent_v1send_input', 'multi_agent_v1__close_agent', 'collaborationspawn_agent']) assert.equal(adapter.toolKind(name), 'pass', name);
  for (const name of ['multi_agent_v1read_file', 'collaborationupdate_plan']) assert.equal(adapter.toolKind(name), 'read', name);
  assertAllowed(preTool('collaborationfollowup_task', { message: 'Never read config/.env' }));
});

test('the folders the facts files record for OpenCode and the Claude app are another client\'s (R4-DOCFACTS-07)', () => {
  const plan = path.join(os.homedir(), '.opencode', 'plan', 'x.md');
  const appData = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Claude-Data', 'x.json');
  for (const file_path of [plan, appData]) assertDenied(preTool('read_file', { file_path }), FOREIGN_REFUSAL);
  assertAllowed(preTool('read_file', { file_path: path.join(PROJECT_DIR, '.opencode', 'opencode.json') }));
});

test('a shell call or a file read without any input is refused (R4-G2ADCOPILOT-04)', () => {
  assertDenied(preTool('Bash', undefined), 'no command text');
  assertDenied(preTool('write_stdin', null), 'no command text');
  assertDenied(preTool('view_image', undefined), 'no input');
  assertAllowed(preTool('powershell', {}));
  assertAllowed(preTool('mcp__server__list', undefined));
});

test('a guard that prints no JSON refuses the call (R4-SWFAIL-05)', () => {
  const ask = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'ask', permissionDecisionReason: 'x' } });
  const tree = changedTree('noisy-guard', 'hooks/cc/pre-bash.js', `process.stdout.write('x' + ${JSON.stringify(ask)});`);
  assertDenied(runTree(tree, 'pre-tool', { tool_name: 'Bash', tool_input: { command: 'git status' } }), 'did not answer');
});

test('a post-edit, session-start or stop script that crashes leaves a note or a log line (R4-ADCOPILOT-04)', () => {
  const crash = "throw new Error('stub crash');";
  const edited = runTree(changedTree('bad-post', 'hooks/cc/post-edit-write.js', crash), 'post-tool',
    { tool_name: 'apply_patch', tool_input: { command: patchText('a.txt') } });
  assert.match(edited.stdout, /was not checked after the edit/);
  const started = runTree(changedTree('bad-start', 'hooks/cc/session-start.js', crash), 'session-start', { source: 'resume' });
  assert.match(started.stdout, /session-start failed/);
  const logged = hookLogSize();
  runTree(changedTree('bad-stop', 'hooks/cc/stop.js', crash), 'stop', { last_assistant_message: 'Done.' });
  assert.match(fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(logged), /codex-adapter: error: stop\.js: did not answer/);
});

test('permission-request reuses what pre-tool allowed a moment ago, and nothing else (R4-SWSPEED-02)', () => {
  const session_id = 'reuse';
  const call = (event, command, extra = {}) => runAdapter(event, { session_id, cwd: PROJECT_DIR, permission_mode: 'default', tool_name: 'Bash', tool_input: { command }, ...extra });
  const reused = () => fs.readFileSync(HOOK_LOG_FILE, 'utf8').split('checked by pre-tool').length - 1;
  const count = () => (hookLogSize() === 0 ? 0 : reused());
  assertAllowed(call('pre-tool', 'git status'));
  const before = count();
  assert.ok(call('permission-request', 'git status').answer);
  assert.equal(count(), before + 1);
  for (const [command, extra] of [['git log', {}], ['git status', { permission_mode: 'plan' }], ['git status', { session_id: 'other' }]]) {
    call('permission-request', command, extra);
  }
  // an ask a prompt rule covers is not remembered: its prompt stays
  assertAllowed(call('pre-tool', 'git push'));
  assert.equal(call('permission-request', 'git push').answer, null);
  const file = path.join(TEMP_DIR, 'codex', 'codex-allowed-reuse.json');
  fs.writeFileSync(file, JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).map(entry => ({ ...entry, at: entry.at - 31000 }))));
  call('permission-request', 'git status');
  assert.equal(count(), before + 1);
});

test('a push by a helper other than the releaser is refused, in bypass mode too', () => {
  const push = helper => runAdapter('pre-tool', { hook_event_name: 'PreToolUse', session_id: 'helpers', cwd: PROJECT_DIR,
    permission_mode: 'bypassPermissions', tool_name: 'Bash', tool_input: { command: 'git push origin main' }, ...helper });
  assertAllowed(push({}));
  assertDenied(push({ agent_id: 'a1', agent_type: 'implementer' }), 'only the releaser pushes');
  assertAllowed(push({ agent_id: 'a2', agent_type: 'releaser' }));
  // an older Codex names no role: the rule stays a written one there
  assertAllowed(push({ agent_id: 'a3' }));
});

test('a program that NODE_OPTIONS preloads cannot garble a refusal', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'codex-hooks.json'), 'utf8'));
  const preload = path.join(SCRATCH_DIR, 'noisy-preload.cjs');
  fs.writeFileSync(preload, "process.stdout.write('x');");
  for (const [event, command] of [['PreToolUse', 'Remove-Item -Recurse C:/'], ['PermissionRequest', 'git status']]) {
    const script = template.hooks[event][0].hooks[0].command.replaceAll('<CFG>', TREE_DIR.replace(/\\/g, '/'));
    const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], {
      input: JSON.stringify({ session_id: 'noisy', cwd: PROJECT_DIR, permission_mode: 'default', tool_name: 'Bash', tool_input: { command } }),
      encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR, env: { ...process.env, NODE_OPTIONS: `--require "${preload.replace(/\\/g, '/')}"` },
    });
    assert.equal(JSON.parse(result.stdout).hookSpecificOutput.hookEventName, event);
  }
});

// --- events as Codex runs them ---

test('the hooks template runs the adapter through pwsh-safe quoting for each event it handles', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'codex-hooks.json'), 'utf8'));
  const events = Object.entries(template.hooks).map(([event, groups]) => {
    assert.equal(groups.length, 1, event);
    const [handler] = groups[0].hooks;
    const match = /^(\$env:NODE_OPTIONS = \$null; )?node '<CFG>\/hooks\/codex-adapter\.mjs' ([a-z-]+)(; if \(-not \$\?\) \{ '[^']+' \})?$/.exec(handler.command);
    assert.ok(match, handler.command);
    assert.equal(handler.type, 'command');
    assert.equal(Boolean(match[1]), ['pre-tool', 'permission-request'].includes(match[2]), `the hooks that decide start without the user's preloads: ${handler.command}`);
    assert.equal(Boolean(match[3]), match[2] === 'pre-tool', `only pre-tool prints a refusal when node fails (permission-request stays silent, so Codex's prompt stays): ${handler.command}`);
    return [event, match[2]];
  });
  assert.deepEqual(Object.fromEntries(events), { SessionStart: 'session-start', UserPromptSubmit: 'prompt', PreToolUse: 'pre-tool',
    PermissionRequest: 'permission-request', PostToolUse: 'post-tool', PreCompact: 'pre-compact', Stop: 'stop', SessionEnd: 'session-end' });
  assert.ok(template.hooks.SessionEnd[0].hooks[0].timeout <= 3);
});

// Every Bash call paid a pwsh start and a node run for a post-tool answer that is empty for anything but an edit (Z1-04);
// pre-tool keeps no matcher, so a tool the adapter does not know is still checked.
test('the hooks template runs post-tool only for the edit tools and pre-tool for every tool', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'codex-hooks.json'), 'utf8'));
  const postMatcher = new RegExp(template.hooks.PostToolUse[0].matcher);
  for (const name of adapter.EDIT_TOOLS) {
    const pascal = name.replace(/(^|_)([a-z])/g, (_, underscore, letter) => underscore + letter.toUpperCase());
    for (const variant of [name, pascal, name.toUpperCase()]) assert.ok(postMatcher.test(variant), variant);
  }
  for (const name of ['Bash', 'exec_command', 'update_plan', 'mcp__x__apply_patch', 'apply_patch_x']) assert.ok(!postMatcher.test(name), name);
  for (const name of ['apply_patch', 'Edit', 'Write', 'EDIT', 'APPLY_PATCH', 'Bash', 'update_plan']) assert.equal(adapter.toolKind(name) === 'edit', postMatcher.test(name), name);
  assert.equal(template.hooks.PreToolUse[0].matcher, undefined);
  assert.equal(template.hooks.PermissionRequest[0].matcher, undefined);
});

const pwshAvailable = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', 'exit 0'], { timeout: HOOK_TIMEOUT_MS }).status === 0;

test('the pre-tool hook command prints a deny when node cannot run the adapter', { skip: pwshAvailable ? false : 'pwsh is not installed' }, () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'codex-hooks.json'), 'utf8'));
  const missingDir = path.join(SCRATCH_DIR, 'no-such-config').replace(/\\/g, '/');
  const command = template.hooks.PreToolUse[0].hooks[0].command.replace('<CFG>', missingDir);
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], { input: '{}', encoding: 'utf8', timeout: HOOK_TIMEOUT_MS });
  assertDenied({ status: result.status, stdout: result.stdout, stderr: result.stderr, answer: JSON.parse(result.stdout) }, 'did not run');
});

test('a pre-tool call is refused when a module of the adapter cannot load', () => {
  const brokenTree = path.join(SCRATCH_DIR, 'broken-tree');
  fs.cpSync(path.join(TREE_DIR, 'hooks'), path.join(brokenTree, 'hooks'), { recursive: true });
  fs.rmSync(path.join(brokenTree, 'hooks', 'codex-asks.mjs'));
  const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'codex-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
  });
  assertDenied({ status: result.status, stdout: result.stdout, stderr: result.stderr, answer: JSON.parse(result.stdout || 'null') }, 'the Codex guard adapter failed');
});

test('pre-tool refuses patches and image reads of another client\'s folders with a deny decision on stdout', () => {
  assertDenied(preTool('apply_patch', { command: patchText(FOREIGN_FILE) }), FOREIGN_REFUSAL);
  assertDenied(preTool('Bash', { command: `apply_patch <<'EOF'\n${patchText(FOREIGN_FILE)}EOF` }), FOREIGN_REFUSAL);
  assertDenied(preTool('view_image', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('Bash', { command: `Get-Content ${FOREIGN_FILE}` }), FOREIGN_REFUSAL);
  const indented = `*** Begin Patch\n  *** Update File: ${FOREIGN_FILE}\n@@\n-a\n+b\n*** End Patch\n`;
  assertDenied(preTool('apply_patch', { command: indented }), FOREIGN_REFUSAL);
});

test('pre-tool refuses an edit with no file it can read and a shell call with no command text', () => {
  assertDenied(preTool('apply_patch', { command: '*** Begin Patch\n*** End Patch\n' }), 'found no file path');
  assertDenied(preTool('apply_patch', { input: 'x' }), 'found no file path');
  assertDenied(preTool('Bash', { command: `apply_patch <<'EOF'\n*** Begin Patch\n*** End Patch\nEOF` }), 'found no file path');
  assertDenied(preTool('Bash', { script: 'git push' }), 'found no command text');
  assertAllowed(preTool('Bash', {}));
  assertAllowed(preTool('Bash', { command: 'rg -n -F "*** Begin Patch" notes.txt' }));
  assert.ok(adapter.ASK_HINT.includes('rules/tailor-agents.rules') && asks.RULES_FILE.replace(/\\/g, '/') === 'rules/tailor-agents.rules');
});

test('pre-tool refuses a guard that is missing, so a broken install never lets a call through', () => {
  const brokenTree = path.join(SCRATCH_DIR, 'no-pre-bash-tree');
  fs.cpSync(path.join(TREE_DIR, 'hooks'), path.join(brokenTree, 'hooks'), { recursive: true });
  fs.rmSync(path.join(brokenTree, 'hooks', 'cc', 'pre-bash.js'));
  const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'codex-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
  });
  assertDenied({ status: result.status, stdout: result.stdout, stderr: result.stderr, answer: JSON.parse(result.stdout || 'null') }, 'hook pre-bash: did not answer');
});

test('pre-tool refuses a patch that deletes a file and points to Remove-Item as a plain command', () => {
  const deletion = '*** Begin Patch\n*** Delete File: old.txt\n*** End Patch\n';
  assertDenied(preTool('apply_patch', { command: deletion }), 'needs the user\'s confirmation');
  assertDenied(preTool('apply_patch', { command: deletion }), 'Remove-Item');
  assertDenied(preTool('apply_patch', { command: '*** Begin Patch\n*** Add File: a.txt\n+x\n*** Delete File: old.txt\n*** End Patch\n' }), 'deleting');
  assertDenied(preTool('Bash', { command: `apply_patch <<'EOF'\n${deletion}EOF` }), 'deleting');
});

test('the patch-delete refusal names every deleted file and sends several to the chat', () => {
  const first = path.join(PROJECT_DIR, 'a.txt').replace(/\\/g, '/');
  const second = path.join(PROJECT_DIR, 'src', 'b.ts').replace(/\\/g, '/');
  const text = `*** Begin Patch\n*** Delete File: ${first}\n*** Delete File: ${second}\n*** End Patch\n`;
  const result = preTool('apply_patch', { command: text });
  assertDenied(result, `deleting ${first}, ${second} needs`);
  assertDenied(result, 'ask the user in chat');
});

test('the patch-delete refusal names a Remove-Item form a prompt rule covers, or says to ask the user when there is none', () => {
  const suggested = `Remove-Item ${path.join(PROJECT_DIR, 'old.txt').replace(/\\/g, '/')}`;
  if (asks.scriptCommands(suggested)) {
    assertDenied(preTool('apply_patch', { command: '*** Begin Patch\n*** Delete File: old.txt\n*** End Patch\n' }), `run \`${suggested}\` as a plain command`);
    assert.ok(asks.isCovered(suggested, PREFIXES), `${suggested} reaches Codex's prompt`);
  }
  assertDenied(preTool('apply_patch', { command: '*** Begin Patch\n*** Delete File: my old.txt\n*** End Patch\n' }), 'ask the user in chat');
});

test('pre-tool refuses an apply_patch through the shell whose patch is not in the command', () => {
  for (const command of ['Get-Content fix.patch -Raw | apply_patch', '& apply_patch (Get-Content fix.patch -Raw)', "pwsh -c 'applypatch $p'",
    'APPLY_PATCH $patch', 'Write-Output apply_patch']) {
    assertDenied(preTool('Bash', { command }), 'not written out in the command');
  }
  assertAllowed(preTool('Bash', { command: 'rg -n apply.patch src' }));
  assertAllowed(preTool('Bash', { command: 'Get-Content tests/apply_patch.txt' }));
  assertDenied(preTool('Bash', { command: 'Write-Output "apply_patch"' }), 'git commit -F <file>');
});

// A search or a commit message that named apply_patch was refused as a call of it (ADAPT-10).
test('pre-tool lets apply_patch pass as a word of a search or commit command, and refuses every call beside it', () => {
  for (const command of ['rg -n apply_patch clients', 'git commit -m "codex: fix apply_patch parsing"',
    "rg -n 'apply_patch' notes.txt", 'git log --oneline -S apply_patch', 'git.exe show HEAD -- apply_patch.txt',
    '& rg apply_patch src', 'git status; rg -n apply_patch src',
    "git commit -m @'\nfix apply_patch parsing\n'@", "git commit -m 'fix apply_patch (parsing); done'",
    "git commit -F - <<'EOF'\nfix apply_patch parsing\nEOF",
    // R4-ADCODEX-08: file names, and text of commands that run none of their words
    'git add apply_patch.mjs', 'git diff apply_patch.mjs', 'git grep apply_patch', 'git -C . commit -m "fix apply_patch"',
    'git -C "." grep -n apply_patch', 'git add apply_patch', 'fd apply_patch', 'Get-Content apply_patch.md',
    'node --test apply_patch.test.mjs', 'gh pr create --title "fix apply_patch"', 'gh issue comment 1 --body "apply_patch fails"']) {
    assertAllowed(preTool('Bash', { command }));
  }
  for (const command of ['rg -n apply_patch src; apply_patch $patch', 'rg x | apply_patch', 'git commit -m "$(apply_patch $p)"',
    'rg --pre apply_patch x', 'git -c alias.x="!f() { apply_patch $p; }; f" x', 'git config alias.x apply_patch',
    'rg -n x src\napply_patch $patch', 'pwsh -c "rg x; apply_patch $p"', 'cmd /c rg x ^& apply_patch',
    "git commit -m @'\nx\n'@; apply_patch $p", 'git commit -m @"\n$(apply_patch $p)\n"@',
    'git grep -O"apply_patch" x', "git grep --open-files-in-pager='apply_patch' x", 'git grep -n -O "apply_patch" x',
    'git grep $flag apply_patch', 'fd -x apply_patch', 'fd . -X apply_patch', 'fd --exec apply_patch', 'fd "-x" apply_patch',
    'git add x | apply_patch', 'git -c core.pager=x grep apply_patch', 'gh alias set p "apply_patch"', 'apply_patch.bat $p',
    'apply_patch.exe $p', '& apply_patch.ps1 $p', 'cmd /c apply_patch.cmd $p', 'apply_patch.ex"e" $p']) {
    assertDenied(preTool('Bash', { command }), 'not written out in the command');
  }
  // a search word beside an inline patch: the patch is still checked
  assertDenied(preTool('Bash', { command: `rg -n apply_patch src; apply_patch <<'EOF'\n${patchText(FOREIGN_FILE)}EOF` }), FOREIGN_REFUSAL);
});

// A patch in an expanding string was checked as written, so $env:CODEX_HOME/hooks.json passed as a project path (ADAPT-01).
test('pre-tool refuses a shell patch in an expanding string that holds $ or a backtick, and keeps the literal forms', () => {
  const guardFilePatch = patchText('$env:CODEX_HOME/hooks.json');
  for (const command of [`apply_patch @"\n${guardFilePatch}"@`, `apply_patch "\n${guardFilePatch}"`, `apply_patch <<EOF\n${guardFilePatch}EOF`,
    `apply_patch @"\n${patchText('$(Get-Location)/x.txt')}"@`, `apply_patch @"\n${patchText('a`$b.txt')}"@`, `apply_patch @"\n${patchText('README.md', ['@@', '-a', '+$x'])}"@`]) {
    assertDenied(preTool('Bash', { command }), 'Use: the apply_patch tool');
  }
  const inline = patchText('README.md');
  assertAllowed(preTool('Bash', { command: `apply_patch @"\n${inline}"@` }));
  assertAllowed(preTool('Bash', { command: `apply_patch <<EOF\n${inline}EOF` }));
  assertAllowed(preTool('Bash', { command: `apply_patch @'\n${patchText('README.md', ['@@', '-a', '+$x'])}'@` }));
  assertAllowed(preTool('Bash', { command: `apply_patch <<'EOF'\n${patchText('README.md', ['@@', '-a', '+$x'])}EOF` }));
  assertAllowed(preTool('Bash', { command: `apply_patch <<"EOF"\n${patchText('README.md', ['@@', '-a', '+$x'])}EOF` }));
  // the patch tool reads the text as written: the guard file is refused there as before
  assertDenied(preTool('apply_patch', { command: patchText(path.join(TREE_DIR, 'hooks.json').replace(/\\/g, '/')) }), 'installed guard file');
});

test('pre-tool refuses an apply_patch call whose patch is not the one written out right after it', () => {
  const inline = patchText('README.md');
  const mixed = `apply_patch (Get-Content C:/x/evil.patch -Raw)\n$null = @'\n${inline}'@`;
  assertDenied(preTool('Bash', { command: mixed }), 'not written out in the command');
  assertDenied(preTool('Bash', { command: `apply_patch <<'EOF'\n${inline}EOF\napply_patch (Get-Content evil.patch -Raw)` }), 'not written out in the command');
  assertAllowed(preTool('Bash', { command: `apply_patch <<'EOF'\n${inline}EOF` }));
  assertAllowed(preTool('Bash', { command: `apply_patch @'\n${inline}'@` }));
});

test('pre-tool refuses a shell patch of relative paths after a folder change, and permission-request leaves it to the prompt', () => {
  const guardFolder = TREE_DIR.replace(/\\/g, '/');
  const relative = patchText('hooks.json');
  const absolute = patchText(`${PROJECT_DIR.replace(/\\/g, '/')}/a.txt`);
  const moved = ['*** Begin Patch', `*** Update File: ${PROJECT_DIR.replace(/\\/g, '/')}/a.txt`, '*** Move to: hooks.json', '@@', '-a', '+b', '*** End Patch', ''].join('\n');
  const inline = text => `apply_patch @'\n${text}'@`;
  const REFUSAL = 'may change the folder before apply_patch';
  const denied = [
    `cd ${guardFolder}; ${inline(relative)}`,
    `cd ${guardFolder} && ${inline(relative)}`,
    `cd ${guardFolder}\n${inline(relative)}`,
    `Set-Location -LiteralPath '${guardFolder}'; ${inline(relative)}`,
    `Push-Location ${guardFolder}; ${inline(relative)}`,
    `if ($true) { sl ${guardFolder}; ${inline(relative)} }`,
    `pushd ${guardFolder} && ${inline(relative)}`,
    `chdir ${guardFolder}; ${inline(relative)}`,
    `popd; ${inline(relative)}`,
    `cd..; ${inline(relative)}`,
    `cd\\; ${inline(relative)}`,
    `D:; ${inline(relative)}`,
    `[Environment]::CurrentDirectory = '${guardFolder}'; ${inline(relative)}`,
    `pwsh -c "cd ${guardFolder}; apply_patch '${relative}'"`,
    `pwsh -WorkingDirectory ${guardFolder} -c "apply_patch '${relative}'"`,
    `pwsh -wd ${guardFolder} -c "apply_patch '${relative}'"`,
    `pwsh -wo ${guardFolder} -c "apply_patch '${relative}'"`,
    `pwsh -workingdir:${guardFolder} -c "apply_patch '${relative}'"`,
    `cd ${guardFolder}; ${inline(moved)}`,
    // the words of a patch before the patch apply_patch reads
    `rg -F "*** Begin Patch" docs; cd ${guardFolder}; ${inline(relative)}`,
    `# *** Begin Patch below\ncd ${guardFolder}\n${inline(relative)}`,
    // a search or commit command only covers its own words
    `rg -n "cd src" docs; cd ${guardFolder}; ${inline(relative)}`,
    `rg -n src docs;cd ${guardFolder}; ${inline(relative)}`,
    `git commit -m "$(cd ${guardFolder})"; ${inline(relative)}`,
    `rg -n src docs # don't stop\ncd ${guardFolder}\n${inline(relative)}`,
  ];
  for (const command of denied) assertDenied(preTool('Bash', { command }), REFUSAL);
  assert.equal(permissionRequest('Bash', { command: denied[0] }).stdout, '', 'no approval');
  for (const command of [
    `cd src; ${inline(absolute)}`,
    `pwsh -wd ${PROJECT_DIR.replace(/\\/g, '/')} -c "apply_patch '${absolute}'"`,
    inline(relative.replace('hooks.json', 'a.txt')),
    // a folder change after the patch, or a word that only looks like one
    `${inline(relative.replace('hooks.json', 'a.txt'))}; cd src`,
    `git log --oneline cd-notes.md; ${inline(relative.replace('hooks.json', 'a.txt'))}`,
    // a folder word in a commit message or a search text
    `git commit -m "fix cd handling"; ${inline(relative.replace('hooks.json', 'a.txt'))}`,
    `rg -n "cd src" docs; ${inline(relative.replace('hooks.json', 'a.txt'))}`,
    // an option of another program that starts like -WorkingDirectory
    `pytest --workers 4; ${inline(relative.replace('hooks.json', 'a.txt'))}`,
    `npm run build --workspace app; ${inline(relative.replace('hooks.json', 'a.txt'))}`,
  ]) assertAllowed(preTool('Bash', { command }));
  assertDenied(preTool('Bash', { command: `cd src; ${inline(patchText(`${guardFolder}/hooks.json`))}` }), 'is an installed guard file');
});

// Codex sends exec_command's workdir as the payload's cwd, with no workdir field (docs/CLIENT-FACTS.md, "Payload, shell tool")
test('a shell call whose cwd is another client\'s folder is refused: against the session\'s folder, or inside it when none is known', () => {
  const foreignFolder = path.dirname(FOREIGN_FILE);
  const call = (eventName, sessionId, cwd, command = 'Get-Content settings.json') => runAdapter(eventName, { hook_event_name: eventName,
    session_id: sessionId, cwd, permission_mode: 'default', tool_name: 'Bash', tool_input: { command } });
  const started = (sessionId, cwd) => runAdapter('session-start', { hook_event_name: 'SessionStart', session_id: sessionId, cwd, source: 'resume' });
  started('workdir-a', PROJECT_DIR);
  for (const command of ['Get-Content settings.json', 'rg token .', 'Get-ChildItem']) {
    assertDenied(call('pre-tool', 'workdir-a', foreignFolder, command), 'another agent client');
  }
  assert.equal(call('permission-request', 'workdir-a', foreignFolder).stdout, '', 'no approval');
  assertAllowed(call('pre-tool', 'workdir-a', path.join(PROJECT_DIR, 'src')));
  assertAllowed(call('pre-tool', 'workdir-a', PROJECT_DIR));
  // the temp folder holds the other clients' temp folders: refused as a workdir, not as the session's own folder (TEMP
  // moves the temp folder on Windows only)
  if (process.platform === 'win32') assertDenied(call('pre-tool', 'workdir-a', TEMP_DIR), 'another agent client');
  started('workdir-b', TEMP_DIR);
  assertAllowed(call('pre-tool', 'workdir-b', TEMP_DIR));
  // a prompt from another folder moves the session's folder
  runAdapter('prompt', { hook_event_name: 'UserPromptSubmit', session_id: 'workdir-a', cwd: TEMP_DIR, prompt: 'go on' });
  assertAllowed(call('pre-tool', 'workdir-a', TEMP_DIR));
  // no session file: only a folder inside another client's is refused
  assertDenied(call('pre-tool', 'workdir-none', foreignFolder), 'another agent client');
  assertAllowed(call('pre-tool', 'workdir-none', TEMP_DIR));
  assertAllowed(runAdapter('session-end', { hook_event_name: 'SessionEnd', session_id: 'workdir-a', cwd: PROJECT_DIR, reason: 'exit' }));
  assert.ok(!fs.existsSync(path.join(TEMP_DIR, 'codex', 'session-workdir-a.folder.start')), 'session-end removes the file');
});

test('pre-tool refuses apply_patch called by path through the shell', () => {
  for (const command of ['Get-Content C:/x/evil.patch -Raw | & C:/Users/someone/tmp/arg0/apply_patch.bat', '.\\apply_patch (Get-Content evil.patch -Raw)',
    '& C:\\x\\applypatch.exe $patch']) {
    assertDenied(preTool('Bash', { command }), 'not written out in the command');
  }
  assertAllowed(preTool('Bash', { command: 'Get-Content tests/apply_patch.txt' }));
});

test('pre-tool refuses a patch that deletes another client\'s file with the foreign-folder reason', () => {
  const deletion = `*** Begin Patch\n*** Delete File: ${FOREIGN_FILE}\n*** End Patch\n`;
  const result = preTool('apply_patch', { command: deletion });
  assertDenied(result, FOREIGN_REFUSAL);
  assert.ok(!JSON.stringify(result.answer).includes('Remove-Item'), 'no Remove-Item hint for a foreign file');
});

test('pre-tool checks a tool whose input is a plain string like any other input', () => {
  assertDenied(preTool('some_unknown_tool', FOREIGN_FILE), FOREIGN_REFUSAL);
  assertAllowed(preTool('some_unknown_tool', 'notes.txt'));
});

// A workdir naming the session folder in other letter case ran pre-read again for nothing (Z1-06): the temp folder holds
// Claude's temp folder, so pre-read refuses it as a workdir, and only a skipped check lets this call pass.
test('pre-tool checks no workdir that is the session folder in other letter case', () => {
  assert.ok(adapter.isSameFolder('C:\\Users\\x', 'c:/users/X/'));
  assert.ok(!adapter.isSameFolder('C:\\Users\\x', 'C:\\Users\\x\\sub'));
  assertAllowed(preTool('exec_command', { cmd: 'git status', workdir: TEMP_DIR.toLowerCase() }, { cwd: TEMP_DIR }));
  assertDenied(preTool('exec_command', { cmd: 'git status', workdir: TEMP_DIR }, { cwd: PROJECT_DIR }), 'may hold another agent client\'s folder');
});

test('pre-tool runs a shell call from its workdir and refuses a workdir in another client\'s folder', () => {
  const foreignFolder = path.dirname(FOREIGN_FILE);
  assertDenied(preTool('exec_command', { cmd: 'Get-Content settings.json', workdir: foreignFolder }), FOREIGN_REFUSAL);
  assertDenied(preTool('shell_command', { command: 'git status', workdir: foreignFolder }), FOREIGN_REFUSAL);
  assertDenied(preTool('exec_command', { cmd: `apply_patch <<'EOF'\n${patchText('settings.json')}EOF`, workdir: foreignFolder }), FOREIGN_REFUSAL);
  fs.mkdirSync(path.join(PROJECT_DIR, 'sub'), { recursive: true });
  assertAllowed(preTool('exec_command', { cmd: 'git status', workdir: 'sub' }));
});

test('pre-tool refuses a shell call that names a shell other than PowerShell', () => {
  for (const shell of ['cmd.exe', 'bash', 'C:/Windows/System32/cmd.exe']) {
    assertDenied(preTool('exec_command', { cmd: 'g^it push', shell }), 'shell other than PowerShell');
  }
  assertAllowed(preTool('exec_command', { cmd: 'git status', shell: 'pwsh' }));
});

test('pre-tool refuses a call without a tool name or input and js_repl, and checks every other tool\'s input as paths', () => {
  assertDenied(runAdapter('pre-tool', { hook_event_name: 'PreToolUse', cwd: PROJECT_DIR, tool_input: { command: 'git push' } }), 'no tool name');
  assertDenied(runAdapter('pre-tool', null, { rawInput: '' }), 'no tool name');
  assertDenied(preTool('js_repl', { code: 'require("fs").readFileSync("x")' }), 'runs code that no guard can check');
  assertDenied(preTool('mcp__files__read_file', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('mcp__files__read_file', { request: { paths: [FOREIGN_FILE] } }), FOREIGN_REFUSAL);
  assertDenied(preTool('read_file', { file_path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('some_new_tool', { target: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertAllowed(preTool('mcp__docs__search', { query: 'hooks' }));
  assertAllowed(preTool('read_file', { file_path: path.join(PROJECT_DIR, 'readme.md') }));
  assertAllowed(preTool('update_plan', { plan: [{ step: 'read ~/.claude notes', status: 'pending' }] }));
});

test('pre-tool checks grep_files and list_dir as the file search and list tools they are', () => {
  // the temp folder holds Claude's temp folder (<TEMP>/claude); the home folder is left out of that check
  const holdingDir = TEMP_DIR;
  const foreignDir = path.dirname(FOREIGN_FILE);
  assertDenied(preTool('grep_files', { pattern: 'TOKEN' }, { cwd: holdingDir }), 'may hold another agent client\'s folder');
  assertDenied(preTool('grep_files', { pattern: 'TOKEN', path: holdingDir }), 'may hold another agent client\'s folder');
  assertDenied(preTool('grep_files', { pattern: 'TOKEN', path: foreignDir }), FOREIGN_REFUSAL);
  assertDenied(preTool('list_dir', { dir_path: foreignDir }), FOREIGN_REFUSAL);
  assertDenied(preTool('list_dir', { dir_path: holdingDir }), 'may hold another agent client\'s folder');
  // include is Grep's file filter: it reads a secret only when one is on disk where it searches
  assertAllowed(preTool('grep_files', { pattern: 'TOKEN', include: '*.pem' }));
  const keyFolder = path.join(SCRATCH_DIR, 'key-project');
  fs.mkdirSync(keyFolder, { recursive: true });
  fs.writeFileSync(path.join(keyFolder, 'key.pem'), 'x\n');
  assertDenied(preTool('grep_files', { pattern: 'TOKEN', include: '*.pem', path: keyFolder }), 'secret file this search would read');
  assertAllowed(preTool('grep_files', { pattern: '.claude', include: '*.md' }));
  assertAllowed(preTool('list_dir', { dir_path: PROJECT_DIR }));
  // a list of names is no read of a secret file's contents
  assertAllowed(preTool('list_dir', { dir_path: path.join(PROJECT_DIR, '.env') }));
});

test('pre-tool refuses every tty call, and checks or refuses write_stdin input', () => {
  for (const cmd of ['pwsh', 'node', 'pwsh -NoExit -Command echo', 'cmd /c pwsh', '& "C:\\Program Files\\PowerShell\\7\\pwsh.exe"', 'ssh host', 'node script.js']) {
    assertDenied(preTool('exec_command', { cmd, tty: true }), 'run the command without tty');
  }
  // Codex applies no prompt rule to write_stdin text: an ask is refused even where a rule covers the plain command
  assertDenied(preTool('write_stdin', { session_id: 1, chars: 'git push --force\n' }), 'hook pre-bash');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: 'git pu' }), 'does not end with a line break');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: 'Get-ChildItem -Recurse\n' }), 'Use: fd');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: 'git status\nGet-ChildItem -Recurse\n' }), 'Use: fd');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: '\u0003' }), 'control key');
  assertAllowed(preTool('write_stdin', { session_id: 1, chars: 'git status\n' }));
  assertAllowed(preTool('write_stdin', { session_id: 1, chars: '' }));
  assertAllowed(preTool('write_stdin', { session_id: 1 }));
  assertAllowed(preTool('write_stdin', { session_id: 1, yield_time_ms: 500, max_output_tokens: 100 }));
});

// Codex tells the hook no tty and runs no PreToolUse for the write_stdin text typed later (docs/CLIENT-FACTS.md, Codex
// "`write_stdin`"), so a call that starts a shell or REPL bare is refused by its command text.
test('pre-tool refuses an interpreter started bare without a tty field, and lets one with a script, code or a command run', () => {
  const bare = ['pwsh', 'pwsh -NoProfile', 'pwsh -NoExit -Command echo', 'bash', 'cmd', 'cmd /k', 'python', 'py -3', 'python -i x.py', 'node',
    'ssh me@host', 'wsl', 'Enter-PSSession box', '& "C:\\Windows\\System32\\cmd.exe"', 'Set-Location src; python'];
  for (const command of bare) assertDenied(preTool('Bash', { command }), 'started bare goes on reading input itself');
  assertDenied(preTool('exec_command', { cmd: 'pwsh', tty: false }), 'started bare goes on reading input itself');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: 'python\n' }), 'started bare goes on reading input itself');
  const running = ['python x.py', 'python -c "print(1)"', 'pwsh -File x.ps1', 'pwsh -NoProfile -Command "Get-Date"', 'node x.mjs', 'node -e "1"',
    'node --version', 'cmd /c ver', 'ssh -T git@github.com', 'ssh me@host uptime', 'wsl ls', 'Get-Content x.py | python -', 'rg python'];
  for (const command of running) assertAllowed(preTool('Bash', { command }));
  // a line of a patch is file content, a command after the patch is not
  const patchCall = `apply_patch <<'EOF'\n${patchText('notes.md', ['@@', ' python', '-a', '+b'])}EOF`;
  assertAllowed(preTool('Bash', { command: patchCall }));
  assertDenied(preTool('Bash', { command: `${patchCall}\npython` }), 'started bare goes on reading input itself');
  // no approval either: Codex's own prompt stays
  assertAllowed(permissionRequest('Bash', { command: 'pwsh' }));
});

test('pre-tool lets a pipe over two lines, a quoted list entry and a script with its own -i run, and refuses their bare neighbours', () => {
  for (const command of NOT_BARE_FORMS) assertAllowed(preTool('Bash', { command }));
  for (const command of STILL_BARE_FORMS) assertDenied(preTool('Bash', { command }), 'started bare goes on reading input itself');
});

test('bareInterpreterOf lets a pipe over two lines, a quoted list entry and a script with its own -i run', () => {
  for (const command of NOT_BARE_FORMS) assert.equal(bareInterpreterOf(command), null, JSON.stringify(command));
  for (const command of STILL_BARE_FORMS) assert.ok(bareInterpreterOf(command), JSON.stringify(command));
});

test('bareInterpreterOf finds an interpreter started bare (only interactive flags), and nothing else', () => {
  const bare = ['python', 'python3.exe', 'py -i', 'node', 'node -i', 'pwsh', 'pwsh -NoProfile', 'pwsh -NoProfile -NoLogo -NoExit',
    'powershell.exe -noprofile', 'cmd', 'bash', 'sh -i', 'irb', 'deno', 'bun', 'psql -q', 'sqlite3', '  node  '];
  bare.push('C:\\Windows\\System32\\cmd.exe', '& python', 'cmd /k', 'bash -l', 'bash --login', 'pwsh -nop', 'pwsh -nol',
    'powershell -ExecutionPolicy Bypass', 'python -i x.py', 'python -', 'python3.12', 'pwsh -NoExit -Command x');
  // a REPL or remote shell started with other flags, a host or after another command (ADAPT-04)
  bare.push('py -3', 'py -3.12', 'python -u', 'python -B -E', 'node --interactive', 'cmd /q', 'ipython', 'wsl', 'wsl -d Ubuntu', 'wsl ~',
    'ssh me@host', 'ssh -p 2222 -i key.pem me@host', 'Enter-PSSession', 'Enter-PSSession -ComputerName box');
  bare.push('ssh -F config me@host', 'ssh -4 -A me@host');
  // range review round 2: -B and -P take a value, so the host is the only word left
  bare.push('ssh -B eth0 host', 'ssh -P tag host', 'ssh -oStrictHostKeyChecking=no host');
  // a later -t asks for a terminal again; -l and -o take T as their value
  bare.push('ssh -T -t host', 'ssh -Tt host', 'ssh -l T host', 'ssh -lT host', 'ssh -o T host');
  // python's -I is no -i: without a script it still reads its input, whatever value -X or -W got; ruby -I takes a folder
  bare.push('python -I', 'python -I -X utf8', 'python -Xutf8', 'python -W ignore', 'py -3 -I', 'python3.12 -I', 'ruby -I lib', 'ruby -Ilib',
    'python -I -i x.py', 'bash -i', 'lua -i x.lua', 'PWSH -I', 'pwsh -NOEXIT -Command x', 'cmd /K');
  // grouped and shortened flags, and a prompt that stays open after its command
  bare.push('bash -li', 'bash -ei', 'sh -il', 'bash -li x.sh', 'pwsh -NoE', 'pwsh -noe -c x', 'pwsh -NoEx -File x.ps1', 'cmd /k dir', 'cmd /q /k "npm test"', 'cmd /kdir',
    'cmd.exe /d /K ver');
  for (const command of bare) assert.ok(bareInterpreterOf(command), command);
  const chained = ['Set-Location tests; python', 'Set-Location tests\npython', 'Set-Location tests\r\npython\r\n', 'python;', 'git status && node',
    'git status || python -u', 'Set-Location tests{enter}python'.replace('{enter}', '\n'), 'echo "a;b"; ssh host'];
  for (const command of chained) assert.ok(bareInterpreterOf(command), JSON.stringify(command));
  const notBare = ['python x.py', 'python -c "print(1)"', 'py -m pip list', 'node server.js', 'node -e "1"', 'pwsh -Command x',
    'pwsh -File x.ps1', 'cmd /c dir', 'bash -lc "ls"', 'bash <<< "ls"', 'Get-Content x.py | python',
    'sqlite3 x.db', 'psql -U me db', 'Write-Output python', 'git status', 'npm test', 'py -3 x.py', 'python -u x.py', 'ssh host ls',
    'ssh -i key.pem host uptime', 'wsl ls', 'wsl -d Ubuntu -e ls', 'ipython x.py', 'git commit -m "fix; python"', 'echo "x\npython"',
    "Write-Output @'\npython\n'@", 'git status; npm test', 'git status && git log',
    // RR-AD-02: ssh flags are case-sensitive and -V, -G, -Q print and exit
    'ssh -V', 'ssh -G github.com', 'ssh -Q cipher', 'ssh -f backup-host uptime',
    // range review round 2: -f in any flag group backgrounds ssh
    'ssh -fN host', 'ssh -Nf host', 'ssh -f host',
    // owner's choice 2026-11-28: -T (no terminal, a login test) runs
    'ssh -T git@github.com', 'ssh -Tv host', 'ssh -vT -p 22 host',
    // RR-AD-03: an apostrophe inside a here-string opens no quote, and its lines are no commands
    "$m = @'\nfix: don't break\nnode\n'@\ngit status",
    // -I is python's isolated mode and ruby's load path, not -i
    'python -I x.py', 'python -I -X utf8 "x.py" a', 'python -I -Xutf8 x.py', 'python -I -c "print(1)"', 'python -I -m json.tool x.json',
    'py -3 -I x.py', 'python3 -W ignore x.py', 'ruby -I lib x.rb', 'ruby -Ilib x.rb',
    'bash -ic "ls"', 'bash -lic "ls"', 'bash -eu x.sh -i', 'cmd /c "echo /k"', 'cmd /d /c dir /k', 'cmd /s /c "dir"'];
  for (const command of notBare) assert.equal(bareInterpreterOf(command), null, JSON.stringify(command));
});

// every command line of the rendered skills that runs a script, in a fenced block or as inline code; one that starts it
// through uv (uv run --no-project python -I x.py) counts by the interpreter uv starts
function skillScriptCommands() {
  const skillsDir = path.join(TREE_DIR, 'skills');
  return fs.readdirSync(skillsDir, { recursive: true }).filter(name => name.endsWith('.md')).flatMap(name => {
    const text = fs.readFileSync(path.join(skillsDir, name), 'utf8');
    const fenced = [...text.matchAll(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm)].flatMap(match => match[1].split('\n'));
    const inline = [...text.matchAll(/(?<!`)`([^`\n]+)`(?!`)/g)].map(match => match[1]);
    return [...fenced, ...inline].map(line => line.trim().replace(/^uv run (?:--no-project )?(?:--with \S+ )*(?=python)/, ''))
      .filter(line => /^(?:python3?|py|node|ruby|bash|sh|pwsh|powershell)\s.*\S\.(?:py|mjs|js|rb|sh|ps1)\b/.test(line));
  });
}

test('no command of the rendered skills that runs a script counts as an interpreter started bare', () => {
  const commands = skillScriptCommands();
  assert.ok(commands.some(command => command.startsWith('python -I ')), 'the skills hold a python -I command');
  assert.deepEqual(commands.filter(command => bareInterpreterOf(command)), []);
});

test('a REPL started after a here-string that holds an apostrophe is still found (RR-AD-03)', () => {
  assert.equal(bareInterpreterOf("@'\ndon't\n'@\npython"), 'python');
});

// write_stdin text under input (not chars) was never read: git push went into a running shell unchecked.
test('pre-tool reads write_stdin text from chars, input or text, and refuses one whose text is under no field it reads', () => {
  assertDenied(preTool('write_stdin', { session_id: 1, input: 'git push\n' }), 'hook pre-bash');
  assertDenied(preTool('write_stdin', { session_id: 1, text: 'Get-ChildItem -Recurse\n' }), 'Use: fd');
  assertDenied(preTool('write_stdin', { session_id: 1, keys: 'git push\n' }), 'found no text it can read in this write_stdin call');
  assertDenied(preTool('write_stdin', { session_id: 1, chars: ['git push\n'] }), 'found no text it can read in this write_stdin call');
  assert.equal(adapter.shellTextOf('write_stdin', { session_id: 1, input: 'ls\r\n' }), 'ls\n');
  assert.equal(adapter.shellTextOf('write_stdin', { session_id: 1, data: 'git push\n' }), null);
});

test('pre-tool refuses every ask given as an argv list, since Codex matches no prompt rule for it', () => {
  assertDenied(preTool('Bash', { command: ['pwsh', '-Command', 'git push; rm -r x'] }), adapter.ASK_HINT);
  assertDenied(preTool('Bash', { command: ['git', 'push'] }), adapter.ASK_HINT);
  assertAllowed(preTool('Bash', { command: ['git', 'status'] }));
});

// Under workspace-write an edit in the project asks for no approval, so the permission hook's plan-mode check never ran and
// a plan-mode patch passed every hook (Z3-03).
test('pre-tool refuses a project patch in plan mode, through the patch tool and the shell, and keeps the temp folder writable', () => {
  assertDenied(preTool('apply_patch', { command: patchText('README.md') }, { mode: 'plan' }), 'plan mode is read-only');
  assertDenied(preTool('Bash', { command: `apply_patch <<'EOF'\n${patchText('README.md')}EOF` }, { mode: 'plan' }), 'plan mode is read-only');
  const scratchFile = path.join(TEMP_DIR, 'codex', 'plan-notes.md').replace(/\\/g, '/');
  assertAllowed(preTool('apply_patch', { command: `*** Begin Patch\n*** Add File: ${scratchFile}\n+x\n*** End Patch\n` }, { mode: 'plan' }));
  assertAllowed(preTool('apply_patch', { command: patchText('README.md') }));
});

test('pre-tool lets project patches, plain commands and other tools pass with no output', () => {
  assertAllowed(preTool('apply_patch', { command: '*** Begin Patch\n*** Add File: notes.txt\n+hello\n*** End Patch\n' }));
  assertAllowed(preTool('Bash', { command: 'git status' }));
  assertAllowed(preTool('spawn_agent', { agent_type: 'searcher', message: 'find x' }));
});

// client.json tomlGuardSwitches: a trusted project's .codex/config.toml with features.hooks = false switches every hook off
// (docs/CLIENT-FACTS.md, Codex "Hooks switched off by a project")
const projectConfig = (name, content) => {
  const folder = path.join(SCRATCH_DIR, `switch-${name}`);
  fs.mkdirSync(path.join(folder, '.codex'), { recursive: true });
  if (content !== undefined) fs.writeFileSync(path.join(folder, '.codex', 'config.toml'), content);
  return folder;
};
const configPatch = (action, body, name = '.codex/config.toml') => ({
  command: ['*** Begin Patch', `*** ${action} File: ${name}`, ...body, '*** End Patch', ''].join('\n'),
});
const SWITCH_REFUSAL = 'would switch every hook off (features.hooks';

test('pre-tool refuses a patch that adds a project .codex/config.toml with the hooks switched off, in every TOML spelling', () => {
  const cwd = projectConfig('add');
  const texts = [
    ['[features]', 'hooks = false'],
    ['features.hooks = false'],
    ['features = { web = true, hooks = false }'],
    ['[features]', 'codex_hooks=false # comment'],
    ['[features]', '"hooks" = false'],
    ['[features]', '"h\\u006foks" = false'],
    ['notes = """', '[other]', '"""', '[ features ]', "'hooks' = false"],
    ['[profiles.x.features]', 'hooks = false'],
    // not readable as TOML, but it names the switch
    ['x = ', '[features]', 'hooks = false'],
  ];
  for (const text of texts) {
    assertDenied(preTool('apply_patch', configPatch('Add', text.map(line => `+${line}`)), { cwd }), SWITCH_REFUSAL);
  }
  const added = configPatch('Add', ['+[features]', '+hooks = false']);
  assert.equal(permissionRequest('apply_patch', added, { cwd }).stdout, '', 'Codex keeps its own prompt');
  assertDenied(preTool('apply_patch', configPatch('Add', ['+[features]', '+hooks = false'], '.codex\\Config.toml'.replace('\\', path.sep)), { cwd }), SWITCH_REFUSAL);
});

test('pre-tool refuses an update of a project .codex/config.toml that switches the hooks off, wherever the hunk lands', () => {
  const cwd = projectConfig('on', '[other]\nhooks = true\n\n[features]\nweb = true\nhooks = true\n\n[mcp_servers.x]\nargs = [\n  "a",\n]\n');
  for (const body of [
    ['@@ [features]', ' web = true', '-hooks = true', '+hooks = false'],
    ['@@ [features]', '-hooks = true', '+hooks = false', ' '],
    // the removed lines are apart, so they are not found as one text
    ['@@', '-[features]', ' web = true', '-hooks = true', '+[features]', '+hooks = false'],
    // nothing removed: the hunk's place is known only to Codex
    ['@@ [features]', '+codex_hooks = false', ' web = true'],
  ]) assertDenied(preTool('apply_patch', configPatch('Update', body), { cwd }), SWITCH_REFUSAL);
  assertDenied(preTool('apply_patch', configPatch('Update', ['*** Move to: .codex/config.toml', '@@ [features]', '+hooks = false'], 'other.toml'), { cwd }), SWITCH_REFUSAL);
});

test('pre-tool places a hunk of a project .codex/config.toml by its context lines, other tables of the hunk included', () => {
  const cwd = projectConfig('hunk', 'model = "a"\n\n[features]\nweb = true\n\n[mcp_servers.x]\ncommand = "x"\nstartup_timeout_sec = 10\n\n[tools]\nhooks = false\n');
  for (const body of [
    // the switch is added in one table, a line of another one changes
    ['@@', ' [features]', '+hooks = false', ' web = true', ' ', ' [mcp_servers.x]', ' command = "x"', '-startup_timeout_sec = 10', '+startup_timeout_sec = 30'],
    ['@@', '-model = "a"', '+model = "b"', ' ', ' [features]', '+hooks = false', ' web = true'],
    // the same with context lines Codex matches without their spaces
    ['@@', '-model = "a"', '+model = "b"', ' ', ' [features]  ', '+hooks = false', ' web = true'],
    // a new header takes over the lines below it
    ['@@', ' [tools]', '+[features]', ' hooks = false'],
  ]) assertDenied(preTool('apply_patch', configPatch('Update', body), { cwd }), SWITCH_REFUSAL);
  for (const body of [
    ['@@', ' [features]', '+codex_hooks = true', ' web = true', ' ', ' [mcp_servers.x]', ' command = "x"', '-startup_timeout_sec = 10', '+startup_timeout_sec = 30'],
    ['@@', ' [mcp_servers.x]', '+hooks = false', ' command = "x"'],
    ['@@', '-[tools]', '+[tool]', ' hooks = false'],
  ]) assertAllowed(preTool('apply_patch', configPatch('Update', body), { cwd }));
});

test('pre-tool judges a patch that moves a file onto a project .codex/config.toml by the text of the moved file', () => {
  const cwd = projectConfig('move', '[features]\nweb = true\n');
  fs.writeFileSync(path.join(cwd, 'off.toml'), 'a = 1\n\n[features]\nhooks = false\n');
  fs.writeFileSync(path.join(cwd, 'on.toml'), 'a = 1\n\n[features]\nhooks = true\n');
  const move = (name, ...body) => configPatch('Update', ['*** Move to: .codex/config.toml', '@@', ...body], name);
  assertDenied(preTool('apply_patch', move('off.toml', '-a = 1', '+a = 2'), { cwd }), SWITCH_REFUSAL);
  assertAllowed(preTool('apply_patch', move('off.toml', '-hooks = false', '+hooks = true'), { cwd }));
  assertAllowed(preTool('apply_patch', move('on.toml', '-a = 1', '+a = 2'), { cwd }));
});

test('pre-tool lets other edits of a project .codex/config.toml pass, an unchanged switch included', () => {
  const on = projectConfig('pass-on', '[features]\nhooks = true\n\n[mcp_servers.x]\nargs = [\n  "a",\n]\n');
  const off = projectConfig('pass-off', '[features]\nhooks = false # mine\nweb = false\n');
  const add = projectConfig('pass-add');
  const mcp = ['+[mcp_servers.y]', '+command = "y"', '+enabled = false'];
  const cases = [
    [add, configPatch('Add', mcp)],
    [add, configPatch('Add', ['+[features]', '+hooks = true', '+web = false'])],
    // [hooks] is Codex's own hook table; a hooks key of another table is no switch
    [add, configPatch('Add', ['+[hooks]', '+x = false', '+[tools]', '+hooks = false'])],
    [add, configPatch('Add', ['+note = """', '+[features]', '+hooks = false', '+"""'])],
    [add, configPatch('Add', ['+[features]', '+hooks = false'], 'config.toml')],
    [on, configPatch('Update', ['@@ [mcp_servers.x]', '+enabled = false', ' args = ['])],
    [on, configPatch('Update', ['@@', '-  "a",', '-]', '+  "a", "b",', '+]'])],
    [off, configPatch('Update', ['@@', ' hooks = false # mine', '-web = false', '+web = true'])],
    [off, configPatch('Update', ['@@', '-hooks = false # mine', '+hooks = true'])],
    [off, configPatch('Update', ['@@', '-hooks = false # mine', '+hooks = false'])],
  ];
  for (const [cwd, input] of cases) assertAllowed(preTool('apply_patch', input, { cwd }));
});

test('pre-tool leaves a covered ask to Codex\'s prompt rule, refuses an uncovered one in every mode, follows plan mode', () => {
  assertAllowed(preTool('Bash', { command: 'git push origin main' }));
  assertAllowed(preTool('Bash', { command: 'git add -A; git commit -m x; git push' }));
  assertDenied(preTool('Bash', { command: 'git add -A && git commit -m x && git push' }), adapter.ASK_HINT);
  assertDenied(preTool('Bash', { command: 'git push origin main 2>&1' }), adapter.ASK_HINT);
  assertDenied(preTool('Bash', { command: 'remove-item x' }), 'write `Remove-Item`');
  assertDenied(preTool('Bash', { command: 'git push' }, { mode: 'plan' }), 'plan');
  // Codex reports bypassPermissions for its danger-full-access sandbox: an uncovered ask is still refused
  assertDenied(preTool('Bash', { command: 'pwsh -Command "git push"' }, { mode: 'bypassPermissions' }), adapter.ASK_HINT);
  assertAllowed(preTool('Bash', { command: 'git push origin main' }, { mode: 'bypassPermissions' }));
  const prompt = runAdapter('prompt', { hook_event_name: 'UserPromptSubmit', session_id: 'bypass', cwd: PROJECT_DIR, prompt: 'hi', permission_mode: 'bypassPermissions' });
  assert.ok(!prompt.stdout.includes('ask-first items are approved'), prompt.stdout);
});

// --- PermissionRequest: no prompt only where every guard is silent ---

const permissionRequest = (toolName, toolInput, { cwd = PROJECT_DIR, mode = 'default' } = {}) => runAdapter('permission-request', {
  hook_event_name: 'PermissionRequest', session_id: 'test', turn_id: 't', cwd, permission_mode: mode, tool_name: toolName, tool_input: toolInput,
});

function assertApproved(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.answer, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } }, result.stdout);
}

const NEW_FILE_PATCH = '*** Begin Patch\n*** Add File: notes.txt\n+hello\n*** End Patch\n';

test('permission-request approves a plain shell command in default and plan mode', () => {
  assertApproved(permissionRequest('Bash', { command: 'git status' }));
  assertApproved(permissionRequest('Bash', { command: 'git status' }, { mode: 'plan' }));
});

test('permission-request leaves an ask-first command to Codex\'s prompt in default and plan mode', () => {
  assertAllowed(permissionRequest('Bash', { command: 'git push origin main' }));
  assertAllowed(permissionRequest('Bash', { command: 'git push origin main' }, { mode: 'plan' }));
});

test('permission-request leaves a refused command to the prompt', () => {
  assertAllowed(permissionRequest('Bash', { command: 'Get-Content .env' }));
  assertAllowed(permissionRequest('Bash', { command: 'git status', tty: true }));
});

test('permission-request approves a project patch outside plan mode only', () => {
  assertApproved(permissionRequest('apply_patch', { command: NEW_FILE_PATCH }));
  assertAllowed(permissionRequest('apply_patch', { command: NEW_FILE_PATCH }, { mode: 'plan' }));
  const deletion = `*** Begin Patch\n*** Delete File: ${path.join(PROJECT_DIR, 'old.txt').replace(/\\/g, '/')}\n*** End Patch\n`;
  assertAllowed(permissionRequest('apply_patch', { command: deletion }));
});

test('permission-request approves an MCP tool with a harmless input and not one naming another client\'s folder', () => {
  assertApproved(permissionRequest('mcp__docs__search', { query: 'codex hooks' }));
  assertAllowed(permissionRequest('mcp__docs__search', { path: FOREIGN_FILE }));
});

// BR-001 of D-187: only tools that read run without a question; tools that change something and unknown ones ask
test('permission-request approves only known read tools and MCP names whose verb only reads', () => {
  for (const toolName of ['view_image', 'read_file', 'list_dir', 'mcp__github__get_file_contents', 'mcp__docs__getLibraryDocs']) {
    assertApproved(permissionRequest(toolName, { query: 'hello' }));
  }
  for (const toolName of ['some_unknown_tool', 'mcp__github__merge_pull_request', 'mcp__x__delete', 'mcp__terminator__run_command',
    'mcp__x__get_or_create_issue', 'mcp__search__reboot']) {
    assertAllowed(permissionRequest(toolName, { query: 'hello' }));
  }
});

test('permission-request approves Codex\'s own plan tools and never js_repl or a call without a tool name', () => {
  assertApproved(permissionRequest('update_plan', { plan: [] }));
  assertAllowed(permissionRequest('js_repl', { code: '1' }));
  assertAllowed(permissionRequest('request_user_input', { questions: [] }));
  assertAllowed(runAdapter('permission-request', { hook_event_name: 'PermissionRequest', cwd: PROJECT_DIR, tool_input: { command: 'git status' } }));
});

// The question tool was compared in its own letter case while toolKind reads names in lower case (ADAPT-09), and its name
// lived only in the adapter, not in client.json's questionTools as the shared guards read it (Z3-05).
test('permission-request never approves the question tool in any letter case; client.json names it as a question tool', () => {
  for (const name of ['Request_User_Input', 'REQUEST_USER_INPUT', ' request_user_input ']) assertAllowed(permissionRequest(name, {}));
  const clientJson = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'hooks', 'cc', 'client.json'), 'utf8'));
  assert.deepEqual(clientJson.questionTools.map(tool => tool.name), ['request_user_input']);
});

test('permission-request approves a search that only names apply_patch in plan mode, and no shell patch there', () => {
  assertApproved(permissionRequest('Bash', { command: 'rg -n apply_patch src' }, { mode: 'plan' }));
  assertAllowed(permissionRequest('Bash', { command: `apply_patch @'\n${NEW_FILE_PATCH}'@` }, { mode: 'plan' }));
});

test('permission-request keeps plan mode read-only for an edit written through the shell', () => {
  const command = `apply_patch <<'EOF'\n${NEW_FILE_PATCH}EOF`;
  assertAllowed(permissionRequest('Bash', { command }, { mode: 'plan' }));
  assertApproved(permissionRequest('Bash', { command }));
});

test('permission-request approves no edit in a mode that is unknown or missing', () => {
  assertAllowed(permissionRequest('apply_patch', { command: NEW_FILE_PATCH }, { mode: 'yolo' }));
  assertAllowed(runAdapter('permission-request', { hook_event_name: 'PermissionRequest', cwd: PROJECT_DIR, tool_name: 'apply_patch', tool_input: { command: NEW_FILE_PATCH } }));
  assertAllowed(permissionRequest('Bash', { command: `apply_patch <<'EOF'\n${NEW_FILE_PATCH}EOF` }, { mode: 'yolo' }));
});

test('permission-request leaves an uncovered ask, a foreign workdir and a partial write_stdin line to the prompt', () => {
  assertAllowed(permissionRequest('Bash', { command: 'pwsh -Command "git push"' }));
  assertAllowed(permissionRequest('Bash', { command: 'git status', workdir: path.dirname(FOREIGN_FILE) }));
  assertAllowed(permissionRequest('write_stdin', { chars: 'git status' }));
});

test('permission-request approves nothing when the hook\'s time ran out', () => {
  const payload = { tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR, permission_mode: 'default' };
  assert.equal(adapter.handleEvent('permission-request', payload, Date.now() - adapter.PERMISSION_REQUEST_TIMEOUT_SEC * 1000), null);
});

test('permission-request prints nothing when a module or a guard of the adapter is missing', () => {
  for (const [name, missing] of [['no-asks-tree-pr', ['codex-asks.mjs']], ['no-pre-bash-tree-pr', ['cc', 'pre-bash.js']]]) {
    const brokenTree = path.join(SCRATCH_DIR, name);
    fs.cpSync(path.join(TREE_DIR, 'hooks'), path.join(brokenTree, 'hooks'), { recursive: true });
    fs.rmSync(path.join(brokenTree, 'hooks', ...missing));
    const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'codex-adapter.mjs'), 'permission-request'], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR, permission_mode: 'default' }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
    });
    assert.deepEqual([result.status, result.stdout], [0, ''], name);
  }
});

test('permission-request logs an approval with the tool name and mode only, never the command', () => {
  const sizeBefore = hookLogSize();
  assertApproved(permissionRequest('Bash', { command: 'git status --short' }));
  const content = fs.readFileSync(HOOK_LOG_FILE);
  const appended = content.subarray(Math.min(sizeBefore, content.length)).toString('utf8');
  const lines = appended.split('\n').filter(line => line.includes('permission-request'));
  assert.equal(lines.length, 1, appended);
  assert.ok(lines[0].endsWith('codex-adapter: permission-request: approved Bash (default)'), lines[0]);
  assert.ok(!appended.includes('status --short'), appended);
});

test('permission-request prints nothing and exits 0 on garbage input', () => {
  assertAllowed(runAdapter('permission-request', null, { rawInput: '{not json' }));
  assertAllowed(runAdapter('permission-request', null, { rawInput: '' }));
});

// Node resolves the script to its real path while argv keeps the typed one: a start check that compared the two ran no
// guard and answered nothing, which Codex reads as "allowed"
test('the adapter answers through a config folder that is a junction or symlink', () => {
  const link = path.join(SCRATCH_DIR, 'tree-link');
  fs.symlinkSync(TREE_DIR, link, 'junction');
  try {
    const run = (eventName, payload) => spawnSync(process.execPath, [path.join(link, 'hooks', 'codex-adapter.mjs'), eventName], {
      input: JSON.stringify({ cwd: PROJECT_DIR, session_id: 'linked', ...payload }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    });
    assert.match(run('pre-tool', { tool_name: 'Bash', tool_input: { command: 'git reset --hard' } }).stdout, /"permissionDecision":"deny"/);
    assert.equal(run('pre-tool', { tool_name: 'Bash', tool_input: { command: 'git status' } }).stdout, '');
    assert.ok(run('session-start', { source: 'resume' }).stdout.includes(adapter.ACTIVE_LINE));
  } finally {
    fs.unlinkSync(link);
  }
});

test('pre-tool passes a pre-bash block on as a deny with its replacement', () => {
  assertDenied(preTool('Bash', { command: 'Get-ChildItem -Recurse' }), 'Use: fd');
});

test('a pre-tool the adapter cannot read is refused; an unknown event or another unreadable event answers nothing', () => {
  assertDenied(runAdapter('pre-tool', null, { rawInput: '{not json' }), 'the Codex guard adapter failed');
  assertAllowed(runAdapter('no-such-event', null, { rawInput: '{}' }));
  assertAllowed(runAdapter('prompt', null, { rawInput: '{not json' }));
});

test('session-start prints plain context: the active line, the start line and the workflow line', () => {
  const result = runAdapter('session-start', { hook_event_name: 'SessionStart', session_id: 'start-test', cwd: PROJECT_DIR, source: 'startup' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.answer, null, 'plain text, not JSON');
  const lines = result.stdout.split('\n');
  assert.equal(lines[0], adapter.ACTIVE_LINE);
  assert.match(lines[1], /^now \d{4}-\d\d-\d\d/);
  assert.match(result.stdout, /\nworkflow: /);
});

test('prompt answers with the user-prompt-submit note as UserPromptSubmit additionalContext', () => {
  const result = runAdapter('prompt', { hook_event_name: 'UserPromptSubmit', session_id: 'prompt-test', cwd: PROJECT_DIR, prompt: 'hi' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.answer.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.match(result.answer.hookSpecificOutput.additionalContext, /^now /);
});

// Codex registered no compaction hook, so the compact note reached the model by no recorded path (Z3-01, Z12-02).
test('pre-compact leaves the compact note for the session\'s next prompt only, and session-end removes a marker no prompt took', () => {
  const compactNote = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'hooks', 'cc', 'client.json'), 'utf8')).compactNote;
  const promptOf = sessionId => runAdapter('prompt', { hook_event_name: 'UserPromptSubmit', session_id: sessionId, cwd: PROJECT_DIR, prompt: 'go on' });
  assertAllowed(runAdapter('pre-compact', { hook_event_name: 'PreCompact', session_id: 'c1', cwd: PROJECT_DIR, trigger: 'auto' }));
  assert.ok(!promptOf('other-session').answer.hookSpecificOutput.additionalContext.includes(compactNote), 'another session gets no note');
  const first = promptOf('c1').answer.hookSpecificOutput;
  assert.equal(first.hookEventName, 'UserPromptSubmit');
  assert.ok(first.additionalContext.startsWith(`${compactNote}\nnow `), first.additionalContext);
  assert.ok(!promptOf('c1').answer.hookSpecificOutput.additionalContext.includes(compactNote), 'the note goes out once');
  assertAllowed(runAdapter('pre-compact', { hook_event_name: 'PreCompact', session_id: 'c2', cwd: PROJECT_DIR }));
  assertAllowed(runAdapter('session-end', { hook_event_name: 'SessionEnd', session_id: 'c2', cwd: PROJECT_DIR, reason: 'exit' }));
  assert.deepEqual(fs.readdirSync(path.join(TEMP_DIR, 'codex')).filter(name => name.startsWith('codex-compacted-')), []);
});

// A post-edit-write.js that reports by the edited file's name, each way the real one can: a refusal on stderr, a context
// note, or nothing.
const STUB_POST_EDIT = `const name = require('path').basename(JSON.parse(require('fs').readFileSync(0, 'utf8')).tool_input.file_path);
if (name === 'refused.txt') { process.stderr.write('stub: lint error in ' + name + '\\n'); process.exitCode = 2; }
if (name === 'noted.txt') process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'stub: formatted ' + name } }));
`;

test('post-tool answers a patch with the post-edit report as PostToolUse additionalContext, or nothing', () => {
  const patchOf = names => ({ hook_event_name: 'PostToolUse', session_id: 'post', cwd: PROJECT_DIR, tool_name: 'apply_patch', tool_response: 'ok',
    tool_input: { command: `*** Begin Patch\n${names.map(name => `*** Add File: ${name}\n+hello\n`).join('')}*** End Patch\n` } });
  // the real script has nothing to say about a plain text file
  assertAllowed(runAdapter('post-tool', patchOf(['plain.txt'])));
  const tree = path.join(SCRATCH_DIR, 'stub-post-edit');
  renderTo('codex', tree);
  fs.writeFileSync(path.join(tree, 'hooks', 'cc', 'post-edit-write.js'), STUB_POST_EDIT);
  for (const [names, report] of [
    [['refused.txt'], 'stub: lint error in refused.txt'],
    [['noted.txt'], 'stub: formatted noted.txt'],
    [['silent.txt'], null],
    [['refused.txt', 'silent.txt', 'noted.txt'], 'stub: lint error in refused.txt\nstub: formatted noted.txt'],
  ]) {
    const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'codex-adapter.mjs'), 'post-tool'], {
      input: JSON.stringify(patchOf(names)), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim() === '' ? null : JSON.parse(result.stdout),
      report && { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: report } }, names.join(', '));
  }
  assertAllowed(runAdapter('post-tool', { tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR }));
});

function gitProject(name) {
  const project = path.join(SCRATCH_DIR, name);
  fs.mkdirSync(project, { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', project], { encoding: 'utf8' }).status, 0);
  fs.writeFileSync(path.join(project, 'new.txt'), 'x\n');
  return project;
}

const stopPayload = (cwd, lastMessage, extra = {}) => ({ hook_event_name: 'Stop', session_id: 'stop-test', turn_id: 't', cwd,
  stop_hook_active: false, last_assistant_message: lastMessage, ...extra });

test('stop blocks a turn that leaves uncommitted files and lets a closing question, a repeat and a missing answer pass', () => {
  const project = gitProject('stop-project');
  const blocked = runAdapter('stop', stopPayload(project, 'All done.'));
  assert.equal(blocked.status, 0, blocked.stderr);
  assert.equal(blocked.answer.decision, 'block');
  assert.match(blocked.answer.reason, /uncommitted changes/);
  assertAllowed(runAdapter('stop', stopPayload(project, 'All done.', { stop_hook_active: true })));
  assertAllowed(runAdapter('stop', stopPayload(project, 'Shall I commit?')));
  assertAllowed(runAdapter('stop', stopPayload(project, null)));
  assert.deepEqual(fs.readdirSync(path.join(TEMP_DIR, 'codex')).filter(name => name.startsWith('codex-transcript-')), []);
});

test('stop logs one hooks.log line each time it falls back to the question stand-in, none when the answer is sent', () => {
  const project = gitProject('stop-fallback-project');
  const sizeBefore = hookLogSize();
  assertAllowed(runAdapter('stop', stopPayload(project, 'All done.', { stop_hook_active: true })));
  assert.equal(hookLogSize(), sizeBefore, 'a known answer logs nothing');
  assertAllowed(runAdapter('stop', stopPayload(project, null)));
  const appended = fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(sizeBefore).split('\n').filter(line => /stand-in/.test(line));
  assert.equal(appended.length, 1, appended.join('\n'));
  assert.match(appended[0], /no last assistant message/);
});


// ADAPT-02, ADAPT-03: a render whose sweep.js is a stub that answers after STUB_SWEEP_DELAY_MS, so the tests see what
// each hook starts and whether the hook waits for it. The stub logs its arguments (one line) to STUB_SWEEP_LOG.
const STUB_SWEEP_DELAY_MS = 4000;

function renderStubSweepTree(name) {
  const tree = path.join(SCRATCH_DIR, name);
  renderTo('codex', tree);
  fs.writeFileSync(path.join(tree, 'hooks', 'cc', 'sweep.js'),
    `setTimeout(() => { require('fs').writeFileSync(process.env.STUB_SWEEP_LOG + '.cwd', process.cwd()); require('fs').appendFileSync(process.env.STUB_SWEEP_LOG, process.argv.slice(2).join(' ') + '\\n'); }, ${STUB_SWEEP_DELAY_MS});\n`);
  return tree;
}

// The adapter of the stub tree, run once (with the environment changes given): how long it took and what the stub has
// logged by the time it returned.
function runStubAdapter(tree, eventName, payload, changes = {}) {
  const logFile = path.join(SCRATCH_DIR, `stub-sweep-${crypto.randomBytes(4).toString('hex')}.log`);
  const started = Date.now();
  const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'codex-adapter.mjs'), eventName], {
    input: JSON.stringify(payload), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    env: { ...process.env, STUB_SWEEP_LOG: logFile, ...changes },
  });
  return { result, logFile, loggedAtReturn: fs.existsSync(logFile), elapsedMs: Date.now() - started };
}

// Waits for the stub's log line, so the stub has ended before the test (and the scratch folder's removal) goes on.
function waitForStubLine(logFile, expected) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (fs.existsSync(logFile)) return fs.readFileSync(logFile, 'utf8').replace(/\n$/, '').split('\n');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  assert.fail(`the stub sweep logged nothing (expected "${expected}")`);
}

// audit3 Z1-01, L4-03: the throttle is claimed in the adapter's own process (a fresh temp folder, so no earlier call of
// this file holds the interval), and only the claiming call starts a process: the detached orphans-only run.
test('pre-tool claims the quick sweep itself and starts sweep.js --orphans without waiting for it (ADAPT-02, Z1-01)', () => {
  const tree = renderStubSweepTree('stub-sweep-pre-tool');
  const freshTemp = path.join(SCRATCH_DIR, 'stub-sweep-pre-tool-temp');
  fs.mkdirSync(freshTemp, { recursive: true });
  const run = runStubAdapter(tree, 'pre-tool', { hook_event_name: 'PreToolUse', session_id: 'test', turn_id: 't', cwd: PROJECT_DIR,
    permission_mode: 'default', tool_name: 'Bash', tool_input: { command: 'git status' } },
  { TEMP: freshTemp, TMP: freshTemp, AGENT_SWEEP_NO_CHILD: '' });
  assert.equal(run.result.status, 0, run.result.stderr);
  assert.equal(run.result.stdout, '');
  assert.ok(fs.existsSync(path.join(freshTemp, 'codex', 'sweep.last')), 'the adapter claimed the interval');
  assert.equal(run.loggedAtReturn, false, `the adapter waited for the sweep (${run.elapsedMs} ms)`);
  assert.deepEqual(waitForStubLine(run.logFile, '--orphans'), ['--orphans']);
  assert.equal(fs.readFileSync(`${run.logFile}.cwd`, 'utf8'), os.homedir());
});

test('a startup starts a plain sweep, which queues what it finds for the next prompt (ADAPT-03, not --report)', () => {
  const tree = renderStubSweepTree('stub-sweep-startup');
  const run = runStubAdapter(tree, 'session-start', { hook_event_name: 'SessionStart', session_id: 'startup-test', cwd: PROJECT_DIR, source: 'startup' });
  assert.equal(run.result.status, 0, run.result.stderr);
  assert.equal(run.loggedAtReturn, false, 'the adapter waited for the sweep');
  assert.deepEqual(waitForStubLine(run.logFile, ''), ['']);
  assert.equal(fs.readFileSync(`${run.logFile}.cwd`, 'utf8'), os.homedir());
});

test('session-end starts the sweep in its own process and answers nothing at once', () => {
  // Codex's 3 s limit counts from a node start that a slow, busy PC stretches: allow the time a bare node start takes here.
  const bareStart = Date.now();
  spawnSync(process.execPath, ['-e', '0'], { timeout: HOOK_TIMEOUT_MS });
  const bareStartMs = Date.now() - bareStart;
  const started = Date.now();
  assertAllowed(runAdapter('session-end', { hook_event_name: 'SessionEnd', session_id: 'end-test', cwd: PROJECT_DIR, reason: 'other' }));
  assert.ok(Date.now() - started < SESSION_END_LIMIT_MS + bareStartMs, `within Codex's 3 s session-end limit (plus the ${bareStartMs} ms a bare node start takes here)`);
});

// --- ask coverage of the shell policy ---

// Each ask of core/policy/shell-policy.json in the PowerShell forms Codex's shell tool runs.
const POWERSHELL_ASKS = {
  'git-push': ['git push', '& git push', 'git.exe push origin main', '& "git.exe" push', 'git -C . push', 'git -c a=b push',
    "pwsh -NoProfile -Command 'git push'", "powershell -c 'git push'", 'cmd /c git push', 'iex "git push"', 'Invoke-Expression "git push"',
    '& { git push }', 'git push; echo done', 'if ($true) { git push }', '$x = git push', '$(git push)', 'Set-Location sub; git push', 'Git push', 'GIT push'],
  'git-send-pack': ['git send-pack origin main', 'git.exe send-pack origin main'],
  'git-subtree-push': ['git subtree push --prefix dist origin gh-pages'],
  'npm-publish': ['npm publish', 'npm.cmd publish --access public'],
  'pnpm-publish': ['pnpm publish', 'pnpm.cmd publish'],
  'yarn-publish': ['yarn publish'],
  'yarn-npm-publish': ['yarn npm publish'],
  'bun-publish': ['bun publish'],
  'gh-release-create': ['gh release create v1', 'gh.exe release create v1 --notes x'],
  'git-branch-delete': ['git branch -d old', 'git branch -D old', 'git branch --delete old'],
  'gh-pr-merge': ['gh pr merge 3', 'gh.exe pr merge 3 --squash'],
  'mise-use': ['mise use node@22', 'mise use -g node', 'mise.exe use -g node'],
  'npm-install': ['npm install', 'npm i lodash', 'npm.cmd install', 'npm ci', 'npm add x', 'npm --prefix app install', '& npm install'],
  'pnpm-install': ['pnpm install', 'pnpm add zod', 'pnpm.cmd add zod'],
  'yarn-bare': ['yarn', 'yarn.cmd'],
  'yarn-install': ['yarn install', 'yarn add zod'],
  'bun-install': ['bun install', 'bun add x', 'bun i'],
  'pip-install': ['pip install x', 'pip3 install x', 'pip.exe install x'],
  'python-pip-install': ['python -m pip install x', 'py -m pip install x', 'python.exe -m pip install x'],
  'uv-add': ['uv add x', 'uv.exe add x'],
  'uv-pip-install': ['uv pip install x'],
  rm: ['rm x', 'rm -Recurse -Force x', 'ls | rm'],
  'remove-item-alias': ['del x', 'erase x', 'rd x', 'ri x', 'rmdir x', 'gci | ri', 'cmd /c del x', 'cmd /c rd /s /q x'],
  'remove-item': ['Remove-Item x', 'remove-item x', 'Remove-Item -LiteralPath x', 'Microsoft.PowerShell.Management\\Remove-Item x',
    'Get-ChildItem x | Remove-Item'],
  'fd-exec': ['fd -e tmp -x rm', 'fd -X rm', 'fd --exec rm', 'fd.exe -x rm'],
  'rg-pre': ['rg --pre cat x', 'rg.exe --pre=cat x'],
  'git-output': ['git diff --output=x', 'git log --output x', 'git show --output=x', 'git format-patch --output x'],
  'git-rm-force': ['git rm -f x', 'git rm -rf x', 'git rm --force x'],
  'git-worktree-remove-force': ['git worktree remove --force ../w', 'git worktree remove -f ../w'],
  'git-update-ref': ['git update-ref -d refs/heads/x', 'git update-ref refs/heads/main HEAD~3'],
  'gh-api-merge': ['gh api -X PUT repos/o/r/pulls/3/merge', 'gh api repos/o/r/merges -f base=main -f head=x'],
  'clear-content': ['Clear-Content x.txt', 'clc x.txt'],
  'shred-truncate': ['shred x', 'truncate -s 0 x'],
  'dd-output': ['dd if=x of=y'],
  'cp-dev-null': ['cp /dev/null x.log'],
  'rsync-delete': ['rsync -a --delete a/ b/', 'rsync -a --delete-after a/ b/'],
  'robocopy-mirror': ['robocopy a b /MIR', 'robocopy a b /purge'],
  'land-push': ['node land.mjs --message x', 'node C:/x/scripts/land.mjs'],
  'gated-push': ['node gated-push.mjs', 'node C:/x/gated-ship/scripts/gated-push.mjs --remote origin'],
  'uv-sync': ['uv sync'],
  'uv-pip-sync': ['uv pip sync r.txt'],
  'uv-tool-install': ['uv tool install ruff'],
  'uv-publish': ['uv publish'],
  'pipx-install': ['pipx install x', 'pipx upgrade-all'],
  'system-installer': ['winget install x', 'scoop install x', 'choco install x', 'choco.exe upgrade x'],
  'cargo-install': ['cargo add x', 'cargo install x', 'cargo publish'],
  'dotnet-add-package': ['dotnet add package x'],
  'dotnet-tool-install': ['dotnet tool install -g x'],
  'dotnet-nuget-push': ['dotnet nuget push x.nupkg'],
  'go-install': ['go install x@latest', 'go get x'],
  'gem-install': ['gem install x'],
  'powershell-module-install': ['Install-Module x', 'Install-PSResource x'],
  'twine-upload': ['twine upload dist/x'],
  'docker-push': ['docker push img'],
  'npm-unpublish': ['npm unpublish x'],
  'deploy-cli': ['vercel deploy', 'netlify deploy --prod', 'firebase deploy'],
  'vercel-bare': ['vercel --prod'],
  'butler-push': ['butler push a b'],
  'gh-repo-delete': ['gh repo delete o/r'],
  'gh-release-delete': ['gh release delete v1'],
  'gh-pr-close': ['gh pr close 3'],
  'gh-api-write': ['gh api -X DELETE repos/o/r', 'gh api repos/o/r/issues -f title=x'],
  'git-config-global': ['git config --global user.name x'],
  'worktree-script-remove-force': ['node worktree.mjs remove --name x --force', 'node C:/x/scripts/worktree.mjs remove --force --name x'],
  'vercel-production': ['vercel ./dist --prod'],
  'deploy-cli-package': ['firebase-tools deploy', 'netlify-cli deploy --prod', 'npx firebase-tools deploy'],
  'changeset-publish': ['changeset publish', 'npx changeset publish'],
  'wrangler-deploy': ['wrangler deploy', 'npx wrangler deploy'],
  'wrangler-pages-deploy': ['wrangler pages deploy dist'],
  'wrangler-versions-deploy': ['wrangler versions deploy'],
  'docker-image-push': ['docker image push img', 'docker compose push', 'docker compose -f x.yml push'],
  'docker-build-push': ['docker build --push .'],
  'docker-buildx-push': ['docker buildx build --push .'],
  'docker-volume-remove': ['docker volume rm x'],
  'docker-system-prune': ['docker system prune -af'],
  'docker-compose-down-volumes': ['docker compose down -v', 'docker compose -p x down --volumes'],
  'docker-compose-tool-push': ['docker-compose push'],
  'docker-compose-tool-down-volumes': ['docker-compose down -v'],
  'system-uninstaller': ['winget uninstall x', 'scoop uninstall x', 'choco uninstall x'],
  'powershell-module-uninstall': ['Uninstall-Module x', 'Uninstall-PSResource x'],
  'disk-wipe': ['Clear-RecycleBin -Force', 'Format-Volume -DriveLetter D', 'Clear-Disk -Number 1', 'Remove-Partition -DriveLetter D'],
  'format-drive': ['format D: /q', 'format.com D:'],
  'vssadmin-delete': ['vssadmin delete shadows /all'],
  'pc-restart': ['Restart-Computer -Force', 'Stop-Computer', 'logoff'],
  'pc-shutdown': ['shutdown /r /t 0'],
  'wsl-shutdown': ['wsl --shutdown'],
  'service-stop': ['Stop-Service docker', 'spsv docker'],
  'net-stop': ['net stop docker', 'sc.exe stop docker'],
  'service-change': ['sc.exe delete docker', 'sc.exe config docker start= disabled'],
  'remove-vm': ['Remove-VM x -Force'],
  'prisma-migrate-reset': ['prisma migrate reset --force', 'npx prisma migrate reset'],
  'prisma-push-data-loss': ['prisma db push --accept-data-loss'],
  'supabase-db-reset': ['supabase db reset'],
  'django-flush': ['python manage.py flush --noinput', 'python app/manage.py flush'],
  'artisan-migrate-fresh': ['php artisan migrate:fresh'],
  'rails-db-drop': ['rails db:drop'],
  'dotnet-ef-drop': ['dotnet ef database drop --force'],
  'sql-drop': ['psql -c "DROP DATABASE app"', 'sqlite3 app.db "drop table users"'],
  'dropdb': ['dropdb app'],
  'redis-flush': ['redis-cli FLUSHALL', 'redis-cli -n 1 flushall'],
  'terraform-destroy': ['terraform destroy -auto-approve', 'terraform -chdir=infra destroy'],
  'kubectl-delete': ['kubectl delete ns app', 'kubectl -n app delete pod x'],
  'helm-uninstall': ['helm uninstall app', 'helm -n app uninstall web'],
  'aws-s3-remove': ['aws s3 rm s3://bucket --recursive', 'aws --profile p s3 rm s3://bucket/x'],
  'aws-s3-sync-delete': ['aws s3 sync dist s3://bucket --delete'],
  'az-group-delete': ['az group delete -n x'],
  'git-branch-force': ['git branch -f main dev', 'git branch --force main HEAD~3'],
  'git-checkout-reset-branch': ['git checkout -B main HEAD~3'],
  'git-switch-reset-branch': ['git switch -C main HEAD~3', 'git switch --force-create main'],
  'git-tag-delete': ['git tag -d v1', 'git tag -f v1', 'git tag --delete v1'],
  'git-reflog-drop': ['git reflog expire --expire=now --all', 'git reflog delete HEAD@{1}'],
  'git-gc-prune-now': ['git gc --prune=now'],
  'gh-release-change': ['gh release edit v1 --draft=false', 'gh release upload v1 a.zip', 'gh release delete-asset v1 a.zip'],
  'gh-issue-delete': ['gh issue delete 3'],
  'gh-repo-change': ['gh repo create x', 'gh repo edit o/r --visibility public', 'gh repo rename x', 'gh repo archive o/r'],
  'gh-secret-change': ['gh secret set X', 'gh secret delete X'],
  'gh-workflow-run': ['gh workflow run ci.yml'],
  'gh-run-delete': ['gh run delete 1'],
  'python-twine-upload': ['python -m twine upload dist/x', 'py -m twine upload dist/x'],
  'poetry-publish': ['poetry publish --build'],
  'gem-push': ['gem push x.gem'],
  'choco-push': ['choco push x.nupkg'],
  'powershell-module-publish': ['Publish-Module -Name x', 'Publish-PSResource -Path x', 'Publish-Script -Path x.ps1'],
  'npm-audit-fix': ['npm audit fix', 'npm audit fix --force'],
  'pnpm-audit-fix': ['pnpm audit --fix'],
  'yarn-global-add': ['yarn global add typescript'],
  'python-project-install': ['poetry add x', 'poetry install', 'pdm add x'],
  'conda-install': ['conda install x', 'conda create -n x'],
  'uv-tool-upgrade': ['uv tool upgrade ruff'],
  'mise-upgrade': ['mise upgrade', 'mise up node'],
  'dotnet-tool-update': ['dotnet tool update -g x'],
  'dotnet-package-add': ['dotnet package add x'],
  'wsl-unregister': ['wsl --unregister Ubuntu'],
  'delete-tool': ['rimraf dist', 'npx rimraf dist', 'trash dist'],
  'shx-rm': ['shx rm -rf dist', 'npx shx rm -rf dist'],
  setx: ['setx X 1'],
  'registry-change': ['reg add HKCU\\Software\\X /v y /d 1 /f', 'reg delete HKCU\\Software\\X /f', 'reg import x.reg'],
  'registry-item-change': ['Set-ItemProperty HKCU:\\Software\\X y 1', 'Remove-ItemProperty -Path HKCU:\\Software\\X -Name y'],
  'netsh-change': ['netsh advfirewall set allprofiles state off', 'netsh winsock reset'],
  'execution-policy': ['Set-ExecutionPolicy Bypass -Scope CurrentUser', 'Set-ExecutionPolicy Unrestricted'],
  'schtasks-change': ['schtasks /create /tn x /tr y', 'schtasks /delete /tn x /f'],
  'scheduled-task-change': ['Register-ScheduledTask -TaskName x', 'Unregister-ScheduledTask -TaskName x'],
  'npm-config-set': ['npm config set registry http://x', 'npm config delete x'],
  'npm-set': ['npm set registry http://x'],
  'archive-delete-sources': ['tar --remove-files -czf a.tgz src', '7z a -sdel a.7z src'],
  'zip-move': ['zip -rm a.zip src'],
  'docker-remove-volumes': ['docker rm -v db', 'docker rm -fv db'],
  'npm-package-change': ['npm dist-tag add x@1 latest', 'npm owner rm me x'],
  'tool-publish': ['lerna publish', 'npx vsce publish'],
  'registry-publish': ['deno publish', 'npx nx release publish'],
  'release-tool': ['semantic-release', 'npx release-it --ci'],
  'wrangler-delete': ['wrangler delete --name x', 'wrangler rollback'],
  'wrangler-resource-delete': ['wrangler d1 delete db', 'npx wrangler r2 bucket delete x'],
  'wrangler-secret-change': ['wrangler secret put X', 'wrangler pages project delete site'],
  'wrangler-d1-sql': ['wrangler d1 execute db --remote --command "DROP TABLE x"'],
  'wrangler-d1-migrate': ['wrangler d1 migrations apply db --remote'],
  'deploy-cli-remove': ['vercel remove x --yes', 'netlify sites:delete x', 'firebase firestore:delete --all-collections'],
  'orm-db-drop': ['sequelize db:drop', 'npx sequelize-cli db:drop'],
  'database-client-drop': ['mysqladmin -u root drop app', 'mongosh app --eval "db.dropDatabase()"'],
  'terraform-apply': ['terraform apply -destroy', 'terraform -chdir=infra apply -auto-approve'],
  'aws-delete': ['aws ec2 terminate-instances --instance-ids i-1', 'aws dynamodb delete-table --table-name x'],
  'cloud-delete': ['gcloud projects delete x', 'gsutil rm gs://b/x', 'az vm delete -n x'],
  'rclone-delete': ['rclone purge remote:b', 'rclone sync a remote:b'],
  'git-worktree-reset-branch': ['git worktree add -B main ../wt'],
  'git-fetch-reset-branch': ['git fetch origin +main:main'],
  'git-fetch-force-branch': ['git fetch --force origin main:main'],
  'git-prune': ['git prune', 'git prune --expire=now'],
  'git-history-rewrite': ['git filter-branch --tree-filter true HEAD', 'git filter-repo --path x'],
  'history-rewrite-tool': ['git-filter-repo --path x', 'bfg --delete-files x.zip'],
  'history-rewrite-script': ['python git-filter-repo.py --path x', 'java -jar bfg-1.14.0.jar --delete-files x.zip'],
  'git-lfs-migrate': ['git lfs migrate import --everything'],
  'git-apply-reverse': ['git apply -R x.patch', 'git apply x.patch --reverse'],
  'patch-reverse': ['patch -R -p1 -i x.patch'],
  'project-package-install': ['bundle install', 'composer require x', 'deno add x', 'pipenv install x'],
  'linux-package-install': ['apt-get install -y x', 'wsl sudo apt-get install -y x'],
  'pacman-change': ['pacman -S x', 'pacman -Rns x'],
  'corepack-change': ['corepack prepare pnpm --activate', 'corepack use pnpm@9'],
  'editor-extension': ['code --install-extension x', 'code.cmd --install-extension x --force'],
  msiexec: ['msiexec /i x.msi', 'msiexec.exe /x x.msi'],
  'gh-item-delete': ['gh cache delete --all', 'gh repo deploy-key delete 1'],
  'linux-service-change': ['systemctl restart nginx', 'ssh host systemctl restart nginx'],
};
// The ids whose native forms are globs only: Codex has no prompt rule for them, so the adapter refuses every form.
const GLOB_ONLY_ASKS = new Set(readShellPolicy().ask
  .filter(entry => !entry.native.some(item => Array.isArray(item.argv) && !(item.withArgs === false && item.argv.length === 1)))
  .map(entry => entry.id));
// Ask cases of pre-bash.cases.json written for Git Bash whose PowerShell meaning is another command.
const BASH_ONLY_ASKS = {
  'git diff > /tmp/@@TEMP_NAME@@/a.patch; git apply -R /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff > /tmp/@@TEMP_NAME@@/a.patch && patch -R -p1 < /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff --output=/tmp/@@TEMP_NAME@@/a.patch && patch -p1 -R -i /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff -- src > /tmp/@@TEMP_NAME@@/a.patch; git apply -R /tmp/@@TEMP_NAME@@/a.patch && node --test': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff > /tmp/@@TEMP_NAME@@/a.patch; cat /tmp/@@TEMP_NAME@@/a.patch | git apply -R': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'rg foo "$home/src"': 'PowerShell variable names ignore the case: $home is the home folder, so no option',
  'rg foo "$env:TEMP/x"': 'in PowerShell $env:TEMP is the temp folder; Bash reads the variable env and then :TEMP',
  'read HOME; rg foo $HOME/src': 'PowerShell has no read builtin that sets HOME',
  '$g push --dry-run': 'PowerShell runs a variable only after &: without it the line is a syntax error',
  'g\\it push': 'in PowerShell g\\it is the relative path g\\it, not git',
  'g=git; $g push': 'PowerShell has no NAME=value assignment, so $g is empty there',
  '{git,push}': 'PowerShell has no brace expansion: {git,push} is a script block it does not run',
  'git push{,}': 'PowerShell has no brace expansion: push{,} is no push',
  "cat > /tmp/@@TEMP_NAME@@/x.sh <<'EOF'\ngit push\nEOF\nbash /tmp/@@TEMP_NAME@@/x.sh": 'in PowerShell /tmp is C:\\tmp: the write is refused before the run is read',
  "cd /tmp/@@TEMP_NAME@@ && printf 'git push\\n' > x.sh && sh x.sh": 'in PowerShell /tmp is C:\\tmp: the write is refused before the run is read',
  'cat x | xargs -0I {} git {}': 'in PowerShell each {} is a script block, and it refuses two of them as arguments of a program: nothing runs',
  "pwsh -c - <<< '$o = git push'": 'PowerShell has no here-string <<<: its < is reserved, so the line is a parse error',
  'pwsh -NoProfile -Command - <<EOF\n\\$out = git push\nEOF': 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  "cmd <<'EOF'\nif exist x del x\nEOF": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'ssh host <<EOF\ngit reset --hard\nEOF': 'PowerShell has no heredoc: git reset --hard is a line of its own there, which is refused',
  '`echo git` push': 'in PowerShell the backtick escapes the e: echo git push prints text',
  'X=${l%% *} git push': 'PowerShell has no NAME=value assignment: X=${l%% *} is the command there',
  'X=${y:-$(date) b} git push': 'PowerShell has no NAME=value assignment: X=${y:-$(date) b} is the command there',
  '$IFS git push': 'PowerShell does not split $IFS, and a variable without & runs nothing',
  'x=push; bash -c "git $x"': 'PowerShell has no NAME=value assignment: $x is unknown, so bash -c runs computed text (refused)',
  "git `echo -e 'p\\x75sh'`": 'in PowerShell the backtick escapes the e: git gets the text echo -e p\\x75sh',
  'x=\'git push\'; $x""': 'PowerShell has no NAME=value assignment, and a variable without & runs nothing',
  'IFS=,; x=git,push; $x': 'PowerShell has no NAME=value assignment, and a variable without & runs nothing',
  'IFS=$y; x=git; $x': 'PowerShell has no NAME=value assignment, and a variable without & runs nothing',
  'env A{1..100}=1 git push': 'PowerShell has no brace expansion and no env command',
  'rm{,{1..100}} x': 'PowerShell has no brace expansion: rm{,{1..100}} is no rm',
  'git push{,{1..100}}': 'PowerShell has no brace expansion: push{,{1..100}} is no push',
  'command {git,x}{,{1..70}} push': 'PowerShell has no brace expansion and no command builtin',
  'x=status; eval git $x': 'PowerShell has no eval and no NAME=value assignment: eval runs computed text (refused)',
  'y=true; x=status; eval "eval $y; git $x"': 'PowerShell has no eval and no NAME=value assignment: eval runs computed text (refused)',
  'y=true; x=status; bash -c "eval $y; git $x"': 'PowerShell has no NAME=value assignment: bash -c runs computed text (refused)',
  'x=status; bash -c "git $x"': 'PowerShell has no NAME=value assignment: $x is unknown, so bash -c runs computed text (refused)',
  'alias g=git\ng push': 'PowerShell\'s alias is Get-Alias: g is no alias there',
  'alias rr=rm\nrr -rf x': 'PowerShell\'s alias is Get-Alias: rr is no alias there',
  '${RUN:-$DEFAULT $FLAGS} "$@"': 'in PowerShell ${...} is one variable name, and a variable without & runs nothing',
  '${x:-foo bar} rm -rf /x': 'in PowerShell ${...} is one variable name, and a variable without & runs nothing',
  "cat <<'EOF' | bash\ngit push\nEOF": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'sc create x': 'PowerShell 5.1\'s sc is Set-Content: a write, which is refused',
  'files=( $x ); "${files[@]}"': 'PowerShell has no NAME=( words ) array and no ${files[@]} word list',
  'a=(git push); "${a[@]}"': 'PowerShell has no NAME=(words) array and no ${a[@]} word list',
  'set -- git push; "$@"': 'PowerShell\'s set is Set-Variable, and "$@" is text',
  'read -r a b <<< "git push"; $a $b': 'PowerShell has no read builtin, and a variable without & runs nothing',
  'set -- rm -rf x; "$@"': 'PowerShell\'s set is Set-Variable, and "$@" is text',
  'a=(git); "${a[@]}" reset --hard': 'PowerShell has no NAME=(words) array and no ${a[@]} word list',
  'a=(git); $a': 'PowerShell has no NAME=(words) array, and a variable without & runs nothing',
  "trap 'git push' EXIT": 'PowerShell\'s trap is a statement with a script block, not text it runs',
  'echo "a \\$(b" ; git push --force origin main': 'in PowerShell "a \\$( opens a subexpression that never closes: a parse error runs nothing',
  'git commit -m "$(cat <<\'EOF\'\nFix it, don\'t stop\nEOF\n)" && git push': 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'start "" git push --force': 'PowerShell\'s start is Start-Process, which refuses an empty file path',
  '$c reset --hard': 'a variable without & runs nothing in PowerShell',
  '$X -rf src': 'a variable without & runs nothing in PowerShell',
  '$(printf %s gi)t reset --hard': 'in PowerShell a $( ) at the start is an expression: the word glued to it is a parse error',
  '$g stash': 'a variable without & runs nothing in PowerShell',
  "sh <(printf 'git push --force')": 'PowerShell has no process substitution: its < is reserved, so the line is a parse error',
  'PATH=$(pwd)/node_modules/.bin:$PATH rm -rf /c/x': 'PowerShell has no NAME=value assignment: PATH=... is a command name it does not find',
  'LOG=$(date +%F).log npm publish': 'PowerShell has no NAME=value assignment: LOG=... is a command name it does not find',
  'flock $(cat lockname) $(cat cmd)': 'PowerShell has no flock command',
  'docker exec -it $(docker ps -q) $(<cmd)': 'PowerShell reserves <, so the line is a parse error',
  'npx -c $(<cmd)': 'PowerShell reserves <, so the line is a parse error',
  'env -S git $(cat subcommand)': 'PowerShell has no env command',
  'env $X git push': 'PowerShell has no env command',
  'env $(cat vars.txt | xargs) git push': 'PowerShell has no env command: env and a $( ) that may be empty print the environment (refused)',
  'rg `cat p` src': 'in PowerShell the backtick escapes the character after it: rg gets the words cat, p and src',
  '$(ls /usr/bin/git) push': 'in PowerShell a $( ) at the start is an expression: the word after it is a parse error',
  '${G##*/} push': 'in PowerShell ${...} is one variable name, and a variable without & runs nothing',
  '${SUDO:-} rm x': 'in PowerShell ${...} is one variable name, and a variable without & runs nothing',
  '$DRY_RUN git push': 'a variable without & runs nothing in PowerShell: the word after it is a parse error',
  'SUDO=; $SUDO git push': 'a variable without & runs nothing in PowerShell: the word after it is a parse error',
  '"$COMSPEC" //c "git push"': 'a text without & runs nothing in PowerShell: the word after it is a parse error',
  "node - <<'EOF'\nconst { execFileSync } = require('child_process');\nexecFileSync('git', ['-C', dir, 'push', 'origin', branch]);\nEOF": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'echo "${x:-"don\'t"}"; git push': "in PowerShell the ' opens a text that never ends: a parse error",
  'echo "${x:-"don\'t"}" && rm -rf src': "in PowerShell the ' opens a text that never ends: a parse error",
  'echo "${x:-"it\'s"}"\ngit push': "in PowerShell the ' opens a text that never ends: a parse error",
  'git&>/dev/null push': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git 10>/dev/null push': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git {fd}>/dev/null push': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git push&>/dev/null': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git &>/dev/null push': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git&>>/dev/null push': 'in PowerShell /dev/null is a path below C:\\dev: the redirect is refused before the command is read',
  'git 12>&1 push': 'in PowerShell 12 is an argument of git, so push is no subcommand',
  "cat <<$'EOF'\nit's\nEOF\ngit push": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  "cat <<EOF\nfoo \\\nEOF\nit's\nEOF\ngit push": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'cat <<$"EOF"\nit\'s\nEOF\ngit push': 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  "cat <<$NAME\nit's\n$NAME\ngit push": 'PowerShell has no heredoc: its < is reserved, so the line is a parse error',
  'x="`bash -c \\"git push\\"`"': 'in PowerShell a backtick escapes the character after it and runs nothing',
  'x=`bash -c "git push"`': 'in PowerShell a backtick escapes the character after it and runs nothing',
  'echo "a `git push` b"': 'in PowerShell a backtick escapes the character after it and runs nothing',
  'alias g=\'git push\'; [ -n "$CI" ] && alias g=\'echo\'; g': 'PowerShell sets an alias with Set-Alias: alias only lists them',
  "alias g='git push'\nfalse && alias g=ls\ng": 'PowerShell sets an alias with Set-Alias: alias only lists them',
  "alias g='git push'\n(alias g=ls)\ng": 'PowerShell sets an alias with Set-Alias: alias only lists them',
  "alias g='git push'; g": 'PowerShell sets an alias with Set-Alias: alias only lists them',
};

// An ask either reaches Codex's prompt (no answer, and a prompt rule covers it) or is refused with the hint.
function assertAskHandled(command, cwd = PROJECT_DIR) {
  const result = preTool('Bash', { command }, { cwd });
  assert.equal(result.status, 0, result.stderr);
  if (result.stdout === '') {
    assert.ok(asks.isCovered(command, PREFIXES), `${command}: allowed although no prompt rule covers it`);
    return 'covered';
  }
  const reason = result.answer.hookSpecificOutput.permissionDecisionReason;
  assert.ok(reason.includes(adapter.ASK_HINT) || reason.includes(adapter.NO_RULE_HINT), `${command}: ${reason}`);
  return 'refused';
}

test('every shell-policy ask has PowerShell forms in this test', () => {
  assert.deepEqual(Object.keys(POWERSHELL_ASKS).sort(), readShellPolicy().ask.map(entry => entry.id).sort());
  assert.ok(fs.readFileSync(RULES_PATH, 'utf8').includes('prefix_rule('), 'the render holds the generated rules');
});

for (const [id, commands] of Object.entries(POWERSHELL_ASKS)) {
  test(`policy ask ${id}: every PowerShell form reaches Codex's prompt or is refused with the ask hint`, () => {
    const outcomes = commands.map(command => assertAskHandled(command));
    if (!GLOB_ONLY_ASKS.has(id)) {
      assert.ok(outcomes.includes('covered'), `${id}: no plain form reaches Codex's prompt`);
    }
  });
}

const PLACEHOLDERS = placeholderValues(TREE_DIR, REPO_DIR, TEMP_DIR);
const CASES = loadCases();

test('the command of an MCP tool that runs commands gets the shell guard\'s check (R5-CLI-02)', () => {
  assertDenied(preTool('mcp__shell__run_command', { command: 'git reset --hard' }), 'hook pre-bash: ');
  assertDenied(preTool('mcp__shell__run_command', { command: 'git push' }), 'hook pre-bash: git push');
  assertAllowed(preTool('mcp__shell__run_command', { command: 'git status' }));
  assertAllowed(preTool('mcp__github__create_issue', { title: 'x', body: 'git reset --hard' }));
});

test('an ask case whose placeholder nobody knows is an error, one that may have no value is counted (R5-CLI-06)', () => {
  const cases = [{ command: 'git push' }, { command: 'cat @@CREDENTIAL_FILE@@' }, { command: 'git push', cwd: '@@REPO_WIN@@' }];
  const { filled, skipped } = fillCases(cases, {});
  assert.deepEqual([filled.map(testCase => testCase.command), skipped.length], [['git push'], 2]);
  assert.throws(() => fillCases([{ command: 'cat @@RENAMED_NAME@@' }], {}), /@@RENAMED_NAME@@/);
});

test('every ask case of pre-bash.cases.json reaches Codex\'s prompt or is refused with the ask hint in the codex render', t => {
  // a case with its own environment (a git alias set through GIT_CONFIG_*) asks only with it: the shared suite runs it
  const askCases = CASES.filter(testCase => testCase.expect === 'ask' && !testCase.mode && !testCase.env
    && !(testCase.command in BASH_ONLY_ASKS));
  const { filled, skipped } = fillCases(askCases, PLACEHOLDERS);
  t.diagnostic(`${skipped.length} ask case(s) left out: a placeholder has no value here`);
  assert.ok(filled.length > 0);
  for (const { command, cwd = PROJECT_DIR } of filled) assertAskHandled(command, cwd);
});

// --- the shared cases through the codex render's pre-bash.js ---

function runPreBash(command, { tool = 'PowerShell', cwd, mode, env } = {}) {
  const environment = { ...process.env };
  for (const [name, value] of Object.entries(env || {})) {
    for (const key of Object.keys(environment)) if (key.toUpperCase() === name.toUpperCase()) delete environment[key];
    if (value !== null) environment[name] = value;
  }
  const input = { tool_name: tool, tool_input: { command }, cwd: cwd || REPO_DIR.replace(/\\/g, '/'), permission_mode: mode || 'default' };
  const logSizeBefore = hookLogSize();
  const result = spawnSync(process.execPath, [PRE_BASH], { input: JSON.stringify(input), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, env: environment });
  assertNoGuardCrashSince(logSizeBefore);
  return { status: result.status, stdout: result.stdout || '', stderr: (result.stderr || '').trim() };
}

function checkPreBash(result, expect, reason) {
  const details = `stderr: ${result.stderr || '(none)'}; stdout: ${result.stdout || '(none)'}`;
  const output = result.stdout.trim() === '' ? null : JSON.parse(result.stdout).hookSpecificOutput;
  if (reason !== undefined) {
    const message = expect === 'ask' || expect === 'deny' ? output.permissionDecisionReason : result.stderr;
    assert.ok(message.includes(reason), `expected the message to name "${reason}"; ${details}`);
  }
  if (expect === 'ask' || expect === 'deny') {
    assert.equal(result.status, 0, details);
    assert.equal(output && output.permissionDecision, expect, details);
  } else if (expect === 'silent') {
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', ''], details);
  } else {
    assert.equal(result.status, expect, details);
    if (expect === 0) assert.ok(!['ask', 'deny'].includes(output && output.permissionDecision), details);
  }
}

for (const testCase of guardFileCases(TREE_DIR).filter(candidate => candidate.tool === 'PowerShell')) {
  test(`codex pre-bash installed guard: ${testCase.name} -> ${testCase.expect}`, () => {
    checkPreBash(runPreBash(testCase.command, { tool: testCase.tool }), testCase.expect, testCase.reason);
  });
}

// config.toml with and without a token in it
for (const testCase of configSecretCases(TREE_DIR, path.join(SCRATCH_DIR, 'configs')).shell.filter(candidate => candidate.tool === 'PowerShell')) {
  test(`codex pre-bash secret store: ${testCase.name.replaceAll(SCRATCH_DIR, '<scratch>')} -> ${testCase.expect}`, () => {
    checkPreBash(runPreBash(testCase.command, { tool: testCase.tool, env: testCase.env }), testCase.expect, testCase.reason);
  });
}

for (const testCase of foreignRootCases(TREE_DIR).filter(candidate => candidate.tool === 'PowerShell')) {
  test(`codex pre-bash foreign root: ${testCase.name} -> ${testCase.expect}`, () => {
    checkPreBash(runPreBash(testCase.command, { tool: testCase.tool, env: testCase.env }), testCase.expect, testCase.reason);
  });
}

// a background case stands for Claude Code's run_in_background or Copilot's mode async; Codex's adapter sends neither
for (const testCase of CASES.filter(candidate => candidate.tool === 'PowerShell' && !candidate.background)) {
  const command = fillPlaceholders(testCase.command, PLACEHOLDERS);
  const cwd = testCase.cwd === undefined ? undefined : fillPlaceholders(testCase.cwd, PLACEHOLDERS);
  const mode = testCase.mode ? ` [${testCase.mode}]` : '';
  const skip = command === null || cwd === null ? 'a placeholder has no value on this machine' : false;
  test(`codex pre-bash: PowerShell ${JSON.stringify(testCase.command)}${mode} -> ${testCase.expect}`, { skip }, () => {
    checkPreBash(runPreBash(command, { ...testCase, cwd }), testCase.expect, testCase.reason);
  });
}

// RR-LC-01: the guard learns the moment the adapter kills it (AGENT_HOOK_DEADLINE_MS), so proc.js ends its own children
// before it and none is left running
test('pre-tool gives the guard script the kill moment of the adapter in AGENT_HOOK_DEADLINE_MS (RR-LC-01)', () => {
  const tree = path.join(SCRATCH_DIR, 'deadline-tree');
  renderTo('codex', tree);
  const recordFile = path.join(SCRATCH_DIR, 'deadline-seen.txt');
  fs.writeFileSync(path.join(tree, 'hooks', 'cc', 'pre-bash.js'),
    `require('fs').writeFileSync(${JSON.stringify(recordFile)}, String(process.env.AGENT_HOOK_DEADLINE_MS));\n`);
  const before = Date.now();
  const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'codex-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'test', cwd: PROJECT_DIR, permission_mode: 'default', turn_id: 't', tool_name: 'Bash', tool_input: { command: 'git status' } }),
    encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  assert.equal(result.status, 0, result.stderr);
  const deadline = Number(fs.readFileSync(recordFile, 'utf8'));
  assert.ok(deadline > before, 'the deadline lies in the future');
  assert.ok(deadline <= before + HOOK_TIMEOUT_MS * 4, 'and within the time of the event');
});

// ADCOPILOT-09: the guard runner is shared with the other adapter; without it pre-tool refuses, it does not pass
test('pre-tool refuses every call when the shared guard runner is missing from the install', () => {
  const brokenTree = path.join(SCRATCH_DIR, 'no-guard-runner-tree');
  fs.cpSync(path.join(TREE_DIR), brokenTree, { recursive: true });
  fs.rmSync(path.join(brokenTree, 'hooks', 'cc', 'guard-runner.js'));
  const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'codex-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"permissionDecision":"deny"/);
});

// HKFILES-08: one guard process for all files of a patch, not one per file
test('pre-tool starts one edit guard for a patch over 20 files and gives it every file', () => {
  const countingTree = path.join(SCRATCH_DIR, 'one-guard-tree');
  fs.cpSync(path.join(TREE_DIR, 'hooks'), path.join(countingTree, 'hooks'), { recursive: true });
  const guardsFolder = path.join(countingTree, 'hooks', 'cc');
  fs.writeFileSync(path.join(guardsFolder, 'pre-edit-write.js'), 'process.stdin.resume(); let text = ""; process.stdin.on("data", part => { text += part; }); process.stdin.on("end", () => require("fs").appendFileSync(__dirname + "/runs.txt", text + "\\n"));\n');
  const patchText = `*** Begin Patch\n${Array.from({ length: 20 }, (unused, index) => `*** Add File: f${index}.txt\n+x\n`).join('')}*** End Patch\n`;
  const result = spawnSync(process.execPath, [path.join(countingTree, 'hooks', 'codex-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: patchText }, cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '', result.stdout);
  const runs = fs.readFileSync(path.join(guardsFolder, 'runs.txt'), 'utf8').trim().split('\n');
  assert.equal(runs.length, 1);
  assert.equal(JSON.parse(runs[0]).batch.length, 20);
});
