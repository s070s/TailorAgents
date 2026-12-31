// The GitHub Copilot CLI hook adapter (clients/copilot/files/hooks/copilot-adapter.mjs) in a scratch render of the
// copilot tree: its pure helpers, every event run as Copilot runs it (stdin JSON, stdout JSON, always exit 0), and the
// PowerShell coverage of the shell policy: every ask of core/policy/shell-policy.json in its PowerShell forms, and
// every ask case of tests/core/pre-bash.cases.json, comes back as a refusal (with the ask hint), never as a silent
// allow, because Copilot shows no hook question. The PowerShell cases of pre-bash.cases.json and the generated
// foreign-root cases also run through the copilot render's pre-bash.js, as tests/hooks/pre-bash.test.mjs does for the
// claude and opencode renders.
// TEMP and TMP point into the scratch folder and the sweep runs dry on an empty process list, so no test touches this
// PC's processes, its real temp folders or ~/.copilot.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_DIR, renderTo } from '../../tools/render.mjs';
import { readShellPolicy } from '../../tools/generators.mjs';
import { configSecretCases, credentialPathCases, fillCases, fillPlaceholders, foreignRootCases, guardFileCases, loadCases, placeholderValues } from '../core/pre-bash-cases.mjs';

const SCRATCH_DIR = path.join(process.env.AGENTS_TEST_SCRATCH_DIR || path.join(os.tmpdir(), 'claude'),
  `test-copilot-${crypto.randomBytes(6).toString('hex')}`);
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
renderTo('copilot', TREE_DIR);
const MACHINE_MARKER = 'machine rule marker 7f3a';
fs.mkdirSync(path.join(TREE_DIR, 'rules'), { recursive: true });
fs.writeFileSync(path.join(TREE_DIR, 'rules', 'machine.md'), `# This PC\n\n- ${MACHINE_MARKER}\n`);

const ADAPTER = path.join(TREE_DIR, 'hooks', 'copilot-adapter.mjs');
const PRE_BASH = path.join(TREE_DIR, 'hooks', 'cc', 'pre-bash.js');
const adapter = await import(pathToFileURL(ADAPTER).href);
const HOOK_TIMEOUT_MS = 30000;
const FOREIGN_FILE = path.join(os.homedir(), '.claude', 'settings.json').replace(/\\/g, '/');
const FOREIGN_REFUSAL = 'belongs to another agent client';

after(() => fs.rmSync(SCRATCH_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }));

// hooks.log of the scratch TEMP: a guard that crashed logs "<hook>: error: ..." there, and a crash must fail a test
// even where the hook's exit code looks right.
const HOOK_LOG_FILE = path.join(TEMP_DIR, 'copilot', 'hooks.log');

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

// One adapter run: { status, stdout, stderr, answer } (answer = parsed stdout, or null when it is empty).
function runAdapter(eventName, payload, { rawInput } = {}) {
  const logSizeBefore = hookLogSize();
  const result = spawnSync(process.execPath, [ADAPTER, eventName], {
    input: rawInput ?? JSON.stringify(payload), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  // unreadable input is meant to log a failure line
  if (rawInput === undefined) assertNoGuardCrashSince(logSizeBefore);
  const stdout = result.stdout || '';
  return { status: result.status, stdout, stderr: result.stderr || '', answer: stdout.trim() === '' ? null : JSON.parse(stdout) };
}

const preTool = (toolName, toolInput, cwd = PROJECT_DIR) => runAdapter('pre-tool', {
  hook_event_name: 'PreToolUse', session_id: 'test', cwd, tool_name: toolName, tool_input: toolInput,
});

function assertDenied(result, text) {
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.answer, `expected a refusal; stderr: ${result.stderr}`);
  assert.equal(result.answer.permissionDecision, 'deny');
  assert.ok(result.answer.permissionDecisionReason.includes(text), result.answer.permissionDecisionReason);
}

function assertAllowed(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '', `expected no answer; stdout: ${result.stdout}`);
}

// --- pure helpers ---

test('normalizePayload reads camelCase payloads and parses a JSON toolArgs text', () => {
  const payload = adapter.normalizePayload({ sessionId: 's1', cwd: 'C:/p', toolName: 'powershell', toolArgs: '{"command":"git push"}' });
  assert.equal(payload.session_id, 's1');
  assert.equal(payload.tool_name, 'powershell');
  assert.deepEqual(payload.tool_input, { command: 'git push' });
  const patch = '*** Begin Patch\n*** Add File: a.txt\n+x\n*** End Patch\n';
  assert.equal(adapter.normalizePayload({ tool_name: 'Edit', tool_input: patch }).tool_input, patch);
});

// The adapter had its own patch parser: a header with leading spaces named no file, so the edit reached no guard. It
// now uses hooks/cc/patch.js (tests/core/patch.test.mjs).
test('pre-tool reads space-led patch headers through the shared parser', () => {
  const foreign = path.join(os.homedir(), '.codex', 'config.toml').replace(/\\/g, '/');
  assertDenied(preTool('Edit', `*** Begin Patch\n *** Update File: ${foreign}\n@@\n-a\n+b\n*** End Patch\n`), FOREIGN_REFUSAL);
  const deleted = path.join(PROJECT_DIR, 'gone.txt');
  const result = preTool('apply_patch', { input: `*** Begin Patch\n  *** Delete File: ${deleted.replace(/\\/g, '/')}\n*** End Patch\n` });
  assertDenied(result, `hook pre-edit-write: deleting ${deleted} needs`);
});

test('pre-tool names every file a patch deletes', () => {
  const first = path.join(PROJECT_DIR, 'a.txt');
  const second = path.join(PROJECT_DIR, 'src', 'b.ts');
  const text = `*** Begin Patch\n*** Delete File: ${first.replace(/\\/g, '/')}\n*** Delete File: ${second.replace(/\\/g, '/')}\n*** End Patch\n`;
  assertDenied(preTool('apply_patch', { input: text }), `hook pre-edit-write: deleting ${first}, ${second} needs`);
});

// An edit under a key the adapter does not read (file) reached no guard.
test('pre-tool refuses an edit that names no file path the guard can read', () => {
  const foreign = path.join(os.homedir(), '.codex', 'config.toml').replace(/\\/g, '/');
  assertDenied(preTool('edit', { file: foreign, old_str: 'a', new_str: 'b' }), 'names no file path the guard can read');
  assertDenied(preTool('Edit', 'replace a with b'), 'names no file path the guard can read');
  assertDenied(preTool('apply_patch', { input: '*** Begin Patch\n*** End Patch\n' }), 'names no file path the guard can read');
});

// A shell call with its command under another key (script) ran unchecked.
test('pre-tool refuses a shell call with input but no command text; an empty call passes', () => {
  assertDenied(preTool('powershell', { script: 'git push' }), adapter.UNREADABLE_SHELL);
  assertDenied(preTool('powershell', { command: '', description: 'push' }), adapter.UNREADABLE_SHELL);
  assertAllowed(preTool('powershell', {}));
});

test('editPayloads gives one Edit per patched file (move targets included) and Write for a created file', () => {
  const cwd = path.join(SCRATCH_DIR, 'p');
  const patch = '*** Begin Patch\n*** Update File: a.txt\n*** Move to: b.txt\n@@\n-x\n+y\n*** Delete File: c.txt\n*** End Patch\n';
  assert.deepEqual(adapter.editPayloads(patch, cwd).map(edit => [edit.tool_name, edit.tool_input.file_path]),
    [['Edit', path.join(cwd, 'a.txt')], ['Edit', path.join(cwd, 'b.txt')], ['Edit', path.join(cwd, 'c.txt')]]);
  assert.equal(adapter.editPayloads(patch, cwd, { includeDeleted: false }).length, 2);
  assert.deepEqual(adapter.editPayloads({ path: 'n.txt', file_text: 'hi' }, cwd),
    [{ tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'n.txt'), content: 'hi' } }]);
  assert.deepEqual(adapter.editPayloads({ path: 'n.txt', old_str: 'a', new_str: 'b' }, cwd),
    [{ tool_name: 'Edit', tool_input: { file_path: path.join(cwd, 'n.txt'), old_string: 'a', new_string: 'b' } }]);
  assert.deepEqual(adapter.editPayloads({ input: patch }, cwd).length, 3);
});

test('toolKind sorts Copilot tool names into shell, edit, pass and read (every unknown or MCP tool is read)', () => {
  const kinds = Object.fromEntries(['Bash', 'powershell', 'write_powershell', 'Edit', 'apply_patch', 'create', 'Read', 'view',
    'Grep', 'Glob', 'report_intent', 'ask_user', 'task', 'github-mcp-server-get_file_contents', ''].map(name => [name, adapter.toolKind(name)]));
  assert.deepEqual(kinds, { Bash: 'shell', powershell: 'shell', write_powershell: 'shell', Edit: 'edit', apply_patch: 'edit',
    create: 'edit', Read: 'read', view: 'read', Grep: 'read', Glob: 'read', report_intent: 'pass', ask_user: 'pass', task: 'pass',
    'github-mcp-server-get_file_contents': 'read', '': 'read' });
});

test('isKeystrokeCall knows a keystroke call by a write_* shell name or by a shell id with text, whatever the name', () => {
  assert.equal(adapter.isKeystrokeCall('write_powershell', { input: 'x' }), true);
  assert.equal(adapter.isKeystrokeCall('send_keys', { shellId: 'a1', input: 'git push{enter}' }), true);
  assert.equal(adapter.isKeystrokeCall('mystery', { shell_id: 3, text: 'x' }), true);
  assert.equal(adapter.isKeystrokeCall('powershell', { command: 'git status' }), false);
  assert.equal(adapter.isKeystrokeCall('read_powershell', { shellId: 'a1', delay: 5 }), false);
  assert.equal(adapter.isKeystrokeCall('write_file', { path: 'a.txt', content: 'x' }), false);
  assert.equal(adapter.isKeystrokeCall('Bash', { command: 'git status', shellId: 'x' }), false);
  assert.equal(adapter.isKeystrokeCall('powershell', { command: 'npm test', shellId: 'x' }), false);
});

test('refusalOf turns exit 2, deny and ask into a refusal text, the ask with the hint, and lets the rest pass', () => {
  assert.equal(adapter.refusalOf({ status: 2, stdout: '', stderr: 'hook x: no.\n' }), 'hook x: no.');
  const ask = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'ask',
    permissionDecisionReason: 'git push needs your confirmation (skipped in Bypass permissions mode)' } });
  assert.equal(adapter.refusalOf({ status: 0, stdout: ask, stderr: '' }), `hook pre-bash: git push needs your confirmation. ${adapter.ASK_HINT}.`);
  // a lone $ opens cmd.exe on Windows, where the PowerShell command does not run (docs/CLIENT-FACTS.md, Copilot)
  assert.match(adapter.ASK_HINT, /! <command> \(it runs in PowerShell; a lone \$ and Enter opens cmd\.exe, where pwsh comes first\)/);
  const deny = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: 'plan mode' } });
  assert.equal(adapter.refusalOf({ status: 0, stdout: deny, stderr: '' }), 'plan mode');
  assert.equal(adapter.refusalOf({ status: 0, stdout: '', stderr: '' }), null);
  assert.equal(adapter.refusalOf({ status: -1, stdout: '', stderr: '' }), null);
});

test('guardFailureOf names a guard that did not answer (any exit but 0 and 2) with its first stderr line or error', () => {
  assert.equal(adapter.guardFailureOf('pre-bash.js', { status: 0, stdout: '', stderr: '', error: '' }), null);
  assert.equal(adapter.guardFailureOf('pre-bash.js', { status: 2, stdout: '', stderr: 'no', error: '' }), null);
  assert.equal(adapter.guardFailureOf('pre-bash.js', { status: 1, stdout: '', stderr: '\nError: Cannot find module x\n  at y\n', error: '' }),
    'hook pre-bash.js failed (exit 1): Error: Cannot find module x. Use: reinstall this client (install.ps1 -Clients copilot).');
  assert.match(adapter.guardFailureOf('pre-read.js', { status: -1, stdout: '', stderr: '', error: 'spawnSync node ETIMEDOUT' }),
    /^hook pre-read\.js failed \(exit -1\): spawnSync node ETIMEDOUT\. /);
});

// Z4-02: a guard that ran out of time is no broken install, so the model is told to retry, not to reinstall
test('guardFailureOf tells the model to run the call again, not to reinstall, for a guard that ran out of time', () => {
  const outOfTime = adapter.guardFailureOf('pre-bash.js', { status: -1, stdout: '', stderr: '', error: 'the hook event\'s time ran out' });
  const killed = adapter.guardFailureOf('pre-bash.js', { status: -1, stdout: '', stderr: '', error: 'spawnSync node ETIMEDOUT' });
  for (const text of [outOfTime, killed]) {
    assert.match(text, /Use: run the call again/);
    assert.ok(!/reinstall/.test(text), text);
  }
  assert.match(adapter.guardFailureOf('pre-bash.js', { status: -1, stdout: '', stderr: '', error: 'spawnSync node ENOENT' }), /reinstall this client/);
  assert.match(adapter.guardFailureOf('pre-bash.js', { status: 1, stdout: '', stderr: 'boom', error: '' }), /reinstall this client/);
});

test('transcriptFromEvents keeps user and assistant messages and turns tool requests into tool_use blocks', () => {
  const lines = adapter.transcriptFromEvents([
    { type: 'session.start', data: {} },
    { type: 'user.message', data: { content: 'hi' } },
    { type: 'assistant.message', data: { content: '', toolRequests: [{ toolCallId: '1', name: 'ask_user', arguments: { question: 'ok?' } }] } },
    { type: 'tool.execution_start', data: {} },
    { type: 'assistant.message', data: { content: 'Done.' } },
  ]);
  assert.deepEqual(lines, [
    { type: 'user', message: { content: [{ type: 'text', text: 'hi' }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'ask_user', input: { question: 'ok?' } }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Done.' }] } },
  ]);
});

// --- events as Copilot runs them ---

test('the hooks template runs the adapter with node for each event it handles', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'tailor-agents.hooks.json'), 'utf8'));
  assert.equal(template.version, 1);
  const events = Object.entries(template.hooks).map(([event, entries]) => {
    assert.equal(entries.length, 1, event);
    const [entry] = entries;
    assert.deepEqual([entry.type, entry.exec, entry.args[0]], ['command', 'node', '<CFG>/hooks/copilot-adapter.mjs'], event);
    return entry.args[1];
  });
  assert.deepEqual(events.sort(), ['permission-request', 'post-tool', 'pre-compact', 'pre-tool', 'prompt', 'session-end', 'session-start', 'stop']);
  const timeouts = Object.fromEntries(Object.values(template.hooks).map(([entry]) => [entry.args[1], entry.timeoutSec]));
  assert.deepEqual(timeouts, adapter.EVENT_TIMEOUT_SEC, 'the adapter\'s deadlines follow the template\'s timeoutSec');
});

// Z1-03: PostToolUse starts the adapter only for the edit tools (it answers nothing after any other tool). A PreToolUse
// matcher stays out: whether Copilot applies a regex matcher to PascalCase entries is unprobed, and a misread one would
// switch the guards off.
test('the PostToolUse entry has a matcher that names exactly the adapter\'s edit tools, in any case; no other event has one', () => {
  const template = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'tailor-agents.hooks.json'), 'utf8'));
  const matcher = new RegExp(template.hooks.PostToolUse[0].matcher);
  for (const name of adapter.EDIT_TOOLS) {
    const pascal = name.replace(/(^|_)([a-z])/g, (_, underscore, letter) => underscore + letter.toUpperCase());
    for (const variant of [name, pascal, name.toUpperCase()]) assert.ok(matcher.test(variant), variant);
  }
  for (const name of ['powershell', 'Bash', 'view', 'Read', 'report_intent', 'edit_file', 'multi', 'xedit', 'write_powershell', 'github-mcp-server-edit']) {
    assert.ok(!matcher.test(name), name);
    assert.notEqual(adapter.toolKind(name), 'edit', name);
  }
  for (const [event, [entry]] of Object.entries(template.hooks)) {
    if (event !== 'PostToolUse') assert.equal(entry.matcher, undefined, event);
  }
});

// Copilot reads every *.json below hooks/ as a hook file and logs an error for one without a "hooks" object.
test('every JSON file below the render\'s hooks/ folder is a valid Copilot hook file', () => {
  const hooksDir = path.join(TREE_DIR, 'hooks');
  const jsonFiles = fs.readdirSync(hooksDir, { recursive: true }).filter(name => name.endsWith('.json'));
  assert.ok(jsonFiles.length >= 2, jsonFiles.join(', '));
  for (const name of jsonFiles) {
    const document = JSON.parse(fs.readFileSync(path.join(hooksDir, name), 'utf8'));
    assert.equal(document.version, 1, name);
    assert.equal(typeof document.hooks, 'object', name);
    assert.ok(document.hooks !== null && !Array.isArray(document.hooks), name);
  }
});

test('pre-tool refuses reads, searches and edits of another client\'s folders with a deny decision on stdout', () => {
  assertDenied(preTool('Read', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('view', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('Grep', { pattern: 'x', paths: path.dirname(FOREIGN_FILE), output_mode: 'content' }), FOREIGN_REFUSAL);
  assertDenied(preTool('Glob', { pattern: '**/*.json', paths: path.dirname(FOREIGN_FILE) }), FOREIGN_REFUSAL);
  const patch = `*** Begin Patch\n*** Update File: ${FOREIGN_FILE}\n@@\n-a\n+b\n*** End Patch\n`;
  assertDenied(preTool('Edit', patch), FOREIGN_REFUSAL);
  assertDenied(preTool('create', { path: FOREIGN_FILE, file_text: '{}' }), FOREIGN_REFUSAL);
});

test('pre-tool refuses view and grep of a secret file in any folder, and lets an env template pass', () => {
  const secretRefusal = 'is a secret file';
  assertDenied(preTool('view', { path: path.join(PROJECT_DIR, '.env') }), secretRefusal);
  assertDenied(preTool('view', { path: path.join(os.homedir(), '.ssh', 'id_rsa') }), secretRefusal);
  // a broad glob is refused where it reaches a secret file on disk
  fs.writeFileSync(path.join(PROJECT_DIR, 'cert.pem'), 'x\n');
  try {
    assertDenied(preTool('grep', { pattern: 'TOKEN', glob: '*.pem' }), secretRefusal);
  } finally {
    fs.rmSync(path.join(PROJECT_DIR, 'cert.pem'));
  }
  assertAllowed(preTool('view', { path: path.join(PROJECT_DIR, '.env.example') }));
});

// Copilot's Grep and Glob name their folders in paths (docs/CLIENT-FACTS.md, tool names); the working directory was
// checked instead, so a .env in another folder was read and a clean folder was refused for a .env in the project.
test('pre-tool checks the folders a Grep\'s paths names for secret files, not the working directory', () => {
  const secretRefusal = 'is a secret file this search would read';
  const dirty = path.join(SCRATCH_DIR, 'dirty-project');
  const clean = path.join(dirty, 'src');
  fs.mkdirSync(clean, { recursive: true });
  fs.writeFileSync(path.join(dirty, '.env'), 'TOKEN=x\n');
  fs.writeFileSync(path.join(clean, 'a.txt'), 'x\n');
  const search = paths => ({ pattern: 'TOKEN', paths, output_mode: 'content' });
  for (const paths of [dirty, [dirty], [clean, dirty]]) assertDenied(preTool('Grep', search(paths)), secretRefusal);
  for (const paths of [clean, [clean], 'src', ['src']]) assertAllowed(preTool('Grep', search(paths), dirty));
  assertDenied(preTool('Grep', { pattern: 'TOKEN', output_mode: 'content' }, dirty), secretRefusal);
  assertDenied(preTool('Grep', search([]), dirty), secretRefusal);
  assertDenied(preTool('Grep', search(path.join(dirty, '.env'))), 'is a secret file');
});

test('pre-tool lets project reads, edits, plain commands and unguarded tools pass with no output', () => {
  assertAllowed(preTool('Read', { path: path.join(PROJECT_DIR, 'a.txt') }));
  assertAllowed(preTool('Edit', '*** Begin Patch\n*** Add File: notes.txt\n+hello\n*** End Patch\n'));
  assertAllowed(preTool('Bash', { command: 'git status', description: 'status' }));
  assertAllowed(preTool('report_intent', { intent: 'x' }));
});

test('a push by a helper other than the releaser is refused as that, with either spelling of its name', () => {
  const push = helper => runAdapter('pre-tool', { sessionId: 'helpers', cwd: PROJECT_DIR, toolName: 'powershell', toolArgs: '{"command":"git push origin main"}', ...helper });
  assertDenied(push({ agentId: 'a1', agentType: 'implementer' }), 'only the releaser pushes');
  assertDenied(push({ agent_id: 'a1', agent_type: 'tester' }), 'only the releaser pushes');
  assertDenied(push({ agentId: 'a2', agentType: 'releaser' }), adapter.ASK_HINT);
});

test('pre-tool turns a pre-bash ask into a deny with the hint, for Claude-shaped and camelCase payloads', () => {
  assertDenied(preTool('Bash', { command: 'git push origin main' }), adapter.ASK_HINT);
  assertDenied(runAdapter('pre-tool', { sessionId: 'test', cwd: PROJECT_DIR, toolName: 'powershell', toolArgs: '{"command":"Remove-Item x"}' }),
    adapter.ASK_HINT);
});

test('pre-tool judges a powershell call with mode async as a background run: an unbounded wait loop is denied', () => {
  const loop = 'while (-not (Test-Path x)) { Start-Sleep 5 }';
  assertDenied(preTool('powershell', { command: loop, mode: 'async' }), 'background wait loop');
  // in the foreground any sleep-based wait loop polls: denied too, with its own reason
  assertDenied(preTool('powershell', { command: loop, mode: 'sync' }), 'sleep-based wait loop');
  const boundedLoop = 'foreach ($i in 1..10) { if (Test-Path x) { break }; Start-Sleep 5 }';
  assertAllowed(preTool('powershell', { command: boundedLoop, mode: 'async' }));
});

// D-183: Copilot types into no running shell any more, so one text refuses a write_* shell call or a shell id with text
test('pre-tool refuses every write_* shell call and every call with a shell id and text, with one text', () => {
  for (const [toolName, toolInput] of [
    ['write_powershell', { shellId: '1', input: 'git status{enter}' }],
    ['write_powershell', { shellId: '1', input: '' }],
    ['write_bash', { input: 'git pu' }],
    ['write_powershell', {}],
    ['send_shell_input', { shell_id: '1', text: 'git status' }],
  ]) assertDenied(preTool(toolName, toolInput), adapter.TYPING_REFUSAL);
});

test('pre-tool hands a bare start, a pipe over two lines and a powershell call with a shellId to pre-bash', () => {
  assertAllowed(preTool('powershell', { command: 'python -I tool.py' }));
  assertAllowed(preTool('powershell', { command: 'python', mode: 'async' }));
  assertAllowed(preTool('powershell', { command: 'Get-Content x.py |\n  python -' }));
  assertDenied(preTool('powershell', { command: 'git push', shellId: '1' }), adapter.ASK_HINT);
});

test('pre-tool lets Copilot\'s text-only tools pass: prose that looks like a secret file name is no path', () => {
  assertAllowed(preTool('task', { prompt: 'Generate a self-signed cert and save it as server.key' }));
  assertAllowed(preTool('update_todo', { todos: 'save the cert as server.key' }));
  assertAllowed(preTool('store_memory', { fact: 'keys live in server.key' }));
});

// PreToolUse sends Claude's name for a tool that has one (docs/CLIENT-FACTS.md, tool names), but the pass list held only
// Copilot's own names
test('pre-tool lets the text-only tools pass under the names PreToolUse sends, and keeps checking every other tool', () => {
  const prose = `Save the key as server.key and leave ${FOREIGN_FILE} as it is`;
  for (const [toolName, toolInput] of [
    ['AskUserQuestion', { question: prose }],
    ['Agent', { prompt: prose }],
    ['Task', { prompt: prose }],
    ['TodoWrite', { todos: prose }],
    ['write_agent', { agent_id: 'a1', message: prose }],
    ['WebSearch', { query: prose }],
    ['web_search', { query: prose }],
    ['exit_plan_mode', { summary: prose }],
    ['task_complete', { summary: prose }],
  ]) assertAllowed(preTool(toolName, toolInput));
  assertDenied(preTool('WebFetch', { url: `file:///${FOREIGN_FILE.replace(/^\//, '')}` }), FOREIGN_REFUSAL);
  assertDenied(preTool('web_fetch', { url: `file:///${FOREIGN_FILE.replace(/^\//, '')}` }), FOREIGN_REFUSAL);
  assertDenied(preTool('Read', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('github-mcp-server-ask_user', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('some_todo_tool', { todos: 'x', path: FOREIGN_FILE }), FOREIGN_REFUSAL);
});

test('pre-tool hands MCP and other unknown tools to pre-read: a foreign or secret path in their input is denied', () => {
  assertDenied(preTool('github-mcp-server-get_file_contents', { path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('filesystem-read_file', { args: { files: [FOREIGN_FILE] } }), FOREIGN_REFUSAL);
  assertDenied(preTool('some_tool', FOREIGN_FILE), FOREIGN_REFUSAL);
  assertDenied(preTool('filesystem-read_file', { path: path.join(PROJECT_DIR, '.env') }), 'is a secret file');
  assertAllowed(preTool('filesystem-read_file', { path: path.join(PROJECT_DIR, 'a.txt') }));
  assertAllowed(preTool('ask_user', { question: `May I read ${FOREIGN_FILE}?` }));
});

// pre-read.js tells a file name from prose by the mcp__ prefix, which Copilot's tool names do not have, so a search word,
// an issue title or a web address counted as a path
test('pre-tool reads the input of an unknown tool as pre-read reads an MCP tool\'s: prose, search words and web addresses are no file', () => {
  const searchTool = 'github-mcp-server-search_code';
  for (const query of ['id_rsa', '.env', 'path to server.key']) assertAllowed(preTool(searchTool, { query }));
  assertAllowed(preTool('github-mcp-server-issue_write', { title: 'Rotate server.key', body: 'Renew the certificate\nthen replace cert.pem.' }));
  assertAllowed(preTool('WebFetch', { url: 'https://example.com/docs/.env.production' }));
  const secretRefusal = 'is a secret file';
  for (const name of ['.env', 'id_rsa', 'C:/Users/me/app/.env', 'C:/Users/Test User/app/.env', 'my notes/server.key']) {
    assertDenied(preTool('filesystem-read_text_file', { path: name }), secretRefusal);
  }
  assertDenied(preTool('filesystem-read_multiple_files', { paths: ['a.txt', 'C:/Users/Test User/app/id_rsa'] }), secretRefusal);
  assertDenied(preTool('playwright-browser_navigate', { url: 'file:///C:/Users/me/app/.env' }), secretRefusal);
  assertDenied(preTool('playwright-browser_navigate', { url: `file:///${FOREIGN_FILE.replace(/^\//, '')}` }), FOREIGN_REFUSAL);
  // a plain text names no field, so it stays checked as a path; prose that holds a client's folder as a whole path too
  assertDenied(preTool('some_tool', '.env'), secretRefusal);
  assertDenied(preTool(searchTool, { query: `where is ${FOREIGN_FILE} written` }), FOREIGN_REFUSAL);
});

test('pre-tool refuses a patch that deletes a file as it refuses rm: a deny with the ask hint', () => {
  const patch = '*** Begin Patch\n*** Update File: a.txt\n@@\n-x\n+y\n*** Delete File: old.txt\n*** End Patch\n';
  const result = preTool('Edit', patch);
  assertDenied(result, 'Remove-Item -LiteralPath ');
  assertDenied(result, 'no file of this patch was changed');
  assert.ok(result.answer.permissionDecisionReason.startsWith(`hook pre-edit-write: deleting ${path.join(PROJECT_DIR, 'old.txt')} needs`),
    result.answer.permissionDecisionReason);
  assertDenied(preTool('apply_patch', { input: patch }), 'Remove-Item -LiteralPath ');
});

test('pre-tool passes a pre-bash block on as a deny with its replacement', () => {
  assertDenied(preTool('Bash', { command: 'Get-ChildItem -Recurse' }), 'Use: fd');
});

// Node resolves the script to its real path while argv keeps the typed one: a start check that compared the two ran no
// guard and answered nothing, which Copilot reads as "allowed"
test('the adapter answers through a config folder that is a junction or symlink', () => {
  const link = path.join(SCRATCH_DIR, 'tree-link');
  fs.symlinkSync(TREE_DIR, link, 'junction');
  try {
    const run = command => spawnSync(process.execPath, [path.join(link, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
      input: JSON.stringify({ cwd: PROJECT_DIR, sessionId: 'linked', toolName: 'powershell', toolArgs: { command } }),
      encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    }).stdout;
    assert.match(run('git reset --hard'), /"permissionDecision":"deny"/);
    assert.equal(run('git status'), '');
  } finally {
    fs.unlinkSync(link);
  }
});

test('pre-tool fails closed: an unreadable payload is a deny; other events and an unknown event fail open', () => {
  assertDenied(runAdapter('pre-tool', null, { rawInput: '{not json' }), 'copilot-adapter failed: ');
  assertAllowed(runAdapter('prompt', null, { rawInput: '{not json' }));
  assertAllowed(runAdapter('no-such-event', null, { rawInput: '{}' }));
});

// A call without a tool name went to pre-read and passed when its input named no foreign path (ADAPT-06).
test('pre-tool refuses a call without a tool name, whatever its input', () => {
  assertDenied(runAdapter('pre-tool', { sessionId: 'test', cwd: PROJECT_DIR, toolArgs: '{"path":"notes.txt"}' }), 'names no tool');
  assertDenied(runAdapter('pre-tool', null, { rawInput: '' }), 'names no tool');
});

// permissionRequest payload as probed 2026-11-24 (docs/CLIENT-FACTS.md): hookName, sessionId, timestamp, cwd, toolName,
// toolInput (an object), permissionSuggestions.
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
  const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'copilot-adapter.mjs'), eventName], {
    input: JSON.stringify({ session_id: path.basename(tree), cwd: PROJECT_DIR, ...payload }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  return { status: result.status, stdout: result.stdout, answer: result.stdout ? JSON.parse(result.stdout) : null };
}

const SILENCED = '// eslint-' + 'disable-next-line\n';

test('an edit sent as a list or with renamed fields is checked or refused; a view passes (R4-ADCOPILOT-05)', () => {
  const file = path.join(PROJECT_DIR, 'a.js');
  for (const [tool, input] of [['multiedit', { path: file, edits: [{ old_str: 'a', new_str: SILENCED }] }],
    ['create', { path: file, file_text: SILENCED, old_str: null }], ['str_replace_editor', { command: 'insert', path: file, insert_text: SILENCED }]]) {
    const refused = preTool(tool, input);
    assert.ok(refused.answer && !refused.answer.permissionDecisionReason.includes('or no text'), `${tool}: ${refused.stdout}`);
  }
  assertDenied(preTool('edit', { path: file, oldText: 'a', newText: SILENCED }), 'or no text');
  assertDenied(preTool('multiedit', { path: file, edits: [{ oldText: 'a' }] }), 'or no text');
  assertAllowed(preTool('multiedit', { path: file, edits: [{ old_str: 'a', new_str: 'b' }] }));
  assertAllowed(preTool('create', { path: file, file_text: '' }));
  assertAllowed(preTool('str_replace_editor', { command: 'view', path: file }));
  assertDenied(preTool('str_replace_editor', { command: 'view', path: FOREIGN_FILE }), FOREIGN_REFUSAL);
});

test('the command of an MCP tool that runs commands gets the shell guard\'s check (R5-CLI-02)', () => {
  assertDenied(preTool('shell-server-run_command', { command: 'git reset --hard' }), 'hook pre-bash: ');
  assertDenied(preTool('shell-server-run_command', { command: 'git push' }), 'hook pre-bash: git push');
  assertAllowed(preTool('shell-server-run_command', { command: 'git status' }));
  assertAllowed(preTool('github-mcp-server-issue_write', { title: 'x', body: 'git reset --hard' }));
});

test('a notebook edit is checked by its notebook_path (R5-CLI-03)', () => {
  const edit = { notebook_path: 'src/x.ipynb', cell_id: 'a', new_source: 'print(1)' };
  assert.deepEqual(adapter.editPayloads(edit, PROJECT_DIR), [{ tool_name: 'NotebookEdit', tool_input: { ...edit, notebook_path: path.join(PROJECT_DIR, 'src', 'x.ipynb') } }]);
  assertAllowed(preTool('NotebookEdit', edit));
  assertDenied(preTool('NotebookEdit', { ...edit, notebook_path: FOREIGN_FILE }), FOREIGN_REFUSAL);
  assertDenied(preTool('NotebookEdit', { ...edit, new_source: `# eslint-${'disable'}\n// eslint-${'disable'}-next-line` }), 'hook pre-edit-write');
  assertDenied(preTool('NotebookEdit', { new_source: 'print(1)' }), 'no file path');
});

test('a shell call or a view without any input is refused (R4-G2ADCOPILOT-04)', () => {
  assertDenied(preTool('Bash', undefined), 'no command text');
  assertDenied(preTool('view', null), 'no input');
  assertAllowed(preTool('powershell', {}));
  assertAllowed(preTool('some-server-list', undefined));
});

test('a guard that prints no JSON refuses the call (R4-SWFAIL-05)', () => {
  const ask = JSON.stringify({ hookSpecificOutput: { permissionDecision: 'ask', permissionDecisionReason: 'x' } });
  const tree = changedTree('noisy-guard', 'hooks/cc/pre-bash.js', `process.stdout.write('x' + ${JSON.stringify(ask)});`);
  const result = runTree(tree, 'pre-tool', { tool_name: 'Bash', tool_input: { command: 'git status' } });
  assert.match(result.answer.permissionDecisionReason, /did not answer/);
});

test('a post-edit, session-start or stop script that is missing or crashes leaves a note or a log line (R4-ADCOPILOT-04)', () => {
  const crash = "throw new Error('stub crash');";
  const edit = { tool_name: 'Edit', tool_input: { path: 'a.txt', old_str: 'a', new_str: 'b' } };
  for (const [name, content] of [['no-post', null], ['bad-post', crash]]) {
    const edited = runTree(changedTree(name, 'hooks/cc/post-edit-write.js', content), 'post-tool', edit);
    assert.match(edited.stdout, /was not checked after the edit/, name);
  }
  const started = runTree(changedTree('bad-start', 'hooks/cc/session-start.js', crash), 'session-start', { source: 'resume' });
  assert.match(started.stdout, /session-start failed/);
  const logged = hookLogSize();
  runTree(changedTree('bad-stop', 'hooks/cc/stop.js', crash), 'stop', {});
  assert.match(fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(logged), /copilot-adapter: error: stop\.js: did not answer/);
});

const permissionRequest = (toolName, toolInput, cwd = PROJECT_DIR) => runAdapter('permission-request', {
  hookName: 'permissionRequest', sessionId: 'test', timestamp: 1, cwd, toolName, toolInput, permissionSuggestions: [],
});

function assertApproved(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.answer, { behavior: 'allow' });
}

// ADAPT-05: the payload has no mode and an allow may lift plan mode's own block on edits (unverified): edits keep their prompt
test('permission-request prints nothing for an edit the guards accept, so plan mode\'s edit block is never lifted', () => {
  assertAllowed(permissionRequest('edit', { path: path.join(PROJECT_DIR, 'a.txt'), old_str: 'a', new_str: 'b' }));
  assertAllowed(permissionRequest('create', { path: path.join(PROJECT_DIR, 'new.txt'), file_text: 'hi' }));
  assertAllowed(permissionRequest('apply_patch', `*** Begin Patch\n*** Update File: ${path.join(PROJECT_DIR, 'a.txt')}\n@@\n-a\n+b\n*** End Patch\n`));
  assert.equal(adapter.handleEvent('permission-request', { toolName: 'edit', toolInput: { path: path.join(PROJECT_DIR, 'a.txt'), old_str: 'a', new_str: 'b' },
    cwd: PROJECT_DIR }), null);
});

test('permission-request approves what the guards are silent about: a plain command, a harmless MCP tool', () => {
  assertApproved(permissionRequest('powershell', { command: 'git status' }));
  assertApproved(permissionRequest('github-mcp-server-get_file_contents', { path: path.join(PROJECT_DIR, 'a.txt') }));
  assertApproved(permissionRequest('view', { path: path.join(PROJECT_DIR, 'a.txt') }));
});

// BR-001 of D-187: only tools that read run without a question; tools that change something and unknown ones ask
test('permission-request approves only known read and text-only tools and MCP names whose verb only reads', () => {
  for (const toolName of ['view', 'grep', 'web_fetch', 'skill', 'report_intent', 'github-mcp-server-search_code',
    'github-mcp-server-pull_request_read', 'github-mcp-server-get_commit', 'docs-getLibraryDocs', 'read_powershell', 'list_powershell']) {
    assertApproved(permissionRequest(toolName, { query: 'hello' }));
  }
  for (const toolName of ['some_unknown_tool', 'github-mcp-server-merge_pull_request', 'mcp__x__delete', 'github-mcp-server-push_files',
    'terminator-run_command', 'x-get_or_create_issue', 'x-view_and_click', 'x-mark_all_notifications_read', 'x-getAndDeleteUser', 'x-thread_spreadsheet',
    'stop_powershell']) {
    assertAllowed(permissionRequest(toolName, { query: 'hello' }));
  }
  // an input that is only a todo list lets the todo tool through, not a changing tool
  assertApproved(permissionRequest('TodoWrite', { todos: '- one' }));
  assertAllowed(permissionRequest('x-delete_all', { todos: '- one' }));
});

test('permission-request prints nothing for an ask-first command, a refusal, or another client\'s folder', () => {
  assertAllowed(permissionRequest('powershell', { command: 'git push origin main' }));
  assertAllowed(permissionRequest('powershell', { command: 'Remove-Item x' }));
  assertAllowed(permissionRequest('powershell', { command: 'Get-ChildItem -Recurse' }));
  assertAllowed(permissionRequest('powershell', { command: `Get-Content ${path.join(PROJECT_DIR, '.env')}` }));
  assertAllowed(permissionRequest('view', { path: path.join(PROJECT_DIR, '.env') }));
  assertAllowed(permissionRequest('edit', { path: FOREIGN_FILE, old_str: 'a', new_str: 'b' }));
  assertAllowed(permissionRequest('powershell', { command: `Get-Content ${FOREIGN_FILE}` }));
  assertAllowed(permissionRequest('github-mcp-server-get_file_contents', { path: FOREIGN_FILE }));
  assertAllowed(permissionRequest('write_powershell', { shellId: '1', input: 'git push{enter}' }));
  assertAllowed(permissionRequest('edit', '*** Begin Patch\n*** Delete File: old.txt\n*** End Patch\n'));
});

test('permission-request prints nothing for an unreadable payload, garbage stdin or an unknown event shape, and exits 0', () => {
  assertAllowed(runAdapter('permission-request', {}));
  assertAllowed(runAdapter('permission-request', { cwd: PROJECT_DIR, toolName: 'powershell' }));
  assertAllowed(runAdapter('permission-request', { cwd: PROJECT_DIR, toolInput: { command: 'git status' } }));
  assertAllowed(runAdapter('permission-request', null, { rawInput: '{not json' }));
  assertAllowed(runAdapter('permission-request', null, { rawInput: '' }));
});

// One permission-request run against a render that `breakTree` changes: { status, stdout, stderr }.
function permissionRequestInBrokenTree(name, breakTree, toolName, toolInput) {
  const brokenTree = path.join(SCRATCH_DIR, name);
  renderTo('copilot', brokenTree);
  breakTree(brokenTree);
  const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'copilot-adapter.mjs'), 'permission-request'], {
    input: JSON.stringify({ hookName: 'permissionRequest', sessionId: name, cwd: PROJECT_DIR, toolName, toolInput }),
    encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('permission-request never approves when a guard script is missing from the install', () => {
  const result = permissionRequestInBrokenTree('broken-tree-permission',
    tree => fs.rmSync(path.join(tree, 'hooks', 'cc', 'pre-bash.js')), 'powershell', { command: 'git status' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
});

test('permission-request never approves the question tool when client.json is missing', () => {
  const result = permissionRequestInBrokenTree('broken-tree-no-client',
    tree => fs.rmSync(path.join(tree, 'hooks', 'cc', 'client.json')), 'ask_user', { question: 'Which file?' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
});

test('permission-request approves nothing when the adapter itself crashes (no patch.js) or a guard exits 1', () => {
  const noPatch = permissionRequestInBrokenTree('broken-tree-no-patch',
    tree => fs.rmSync(path.join(tree, 'hooks', 'cc', 'patch.js')), 'powershell', { command: 'git status' });
  assert.equal(noPatch.status, 0, noPatch.stderr);
  assert.equal(noPatch.stdout, '');
  const crashingGuard = permissionRequestInBrokenTree('broken-tree-crashing-guard',
    tree => fs.writeFileSync(path.join(tree, 'hooks', 'cc', 'pre-read.js'), 'process.exit(1);\n'), 'some_unknown_tool', { query: 'hello' });
  assert.equal(crashingGuard.status, 0, crashingGuard.stderr);
  assert.equal(crashingGuard.stdout, '');
});

test('permission-request is not approved once the event\'s deadline has run out', () => {
  const payload = { toolName: 'powershell', toolInput: { command: 'git status' }, cwd: PROJECT_DIR };
  const startedLongAgo = Date.now() - adapter.EVENT_TIMEOUT_SEC['permission-request'] * 1000;
  assert.equal(adapter.handleEvent('permission-request', payload, startedLongAgo), null);
  assert.deepEqual(adapter.handleEvent('permission-request', payload), { behavior: 'allow' });
});

test('permission-request prints nothing for shell calls pre-tool refuses: a wait loop, typing into a running shell', () => {
  assertAllowed(permissionRequest('powershell', { command: 'while (-not (Test-Path x)) { Start-Sleep 5 }', mode: 'async' }));
  assertAllowed(permissionRequest('write_powershell', { shellId: '1', input: 'git status{enter}' }));
});

test('permission-request approves a pass tool and a PascalCase Claude-shaped payload', () => {
  assertApproved(permissionRequest('report_intent', { intent: 'x' }));
  assertApproved(runAdapter('permission-request', { tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: PROJECT_DIR }));
});

test('permission-request leaves the user\'s own decisions alone: the question tool and the plan approval get no allow', () => {
  assertAllowed(permissionRequest('ask_user', { question: 'Which file?' }));
  assertAllowed(permissionRequest('ASK_USER', { question: 'Which file?' }));
  assertAllowed(permissionRequest('AskUserQuestion', { question: 'Which file?' }));
  assertAllowed(permissionRequest('exit_plan_mode', { summary: 'the plan' }));
  assertAllowed(permissionRequest('ExitPlanMode', { summary: 'the plan' }));
  assertAllowed(permissionRequest('Exit_Plan_Mode', {}));
});

test('permission-request does not claim the quick sweep, which pre-tool does for a shell call', () => {
  const marker = path.join(TEMP_DIR, 'copilot', 'sweep.last');
  fs.rmSync(marker, { force: true });
  assertApproved(permissionRequest('powershell', { command: 'git status' }));
  assert.equal(fs.existsSync(marker), false, 'permission-request claimed the quick sweep');
  assertAllowed(preTool('powershell', { command: 'git status' }));
  // the adapter claims the interval in its own process, before it answers
  assert.equal(fs.existsSync(marker), true, 'pre-tool no longer leaves the sweep marker: this test proves nothing');
});

// audit3 Z1-01, L4-03: the throttle is claimed in the adapter's own process (a fresh temp folder, so no earlier call of
// this file holds the interval), and only the claiming call starts a process: the detached orphans-only run.
test('pre-tool claims the quick sweep itself and starts sweep.js --orphans without waiting for it', () => {
  const stubTree = path.join(SCRATCH_DIR, 'stub-sweep-quick-tree');
  renderTo('copilot', stubTree);
  const logFile = path.join(SCRATCH_DIR, 'stub-sweep-quick.log');
  const freshTemp = path.join(SCRATCH_DIR, 'stub-sweep-quick-temp');
  fs.mkdirSync(freshTemp, { recursive: true });
  fs.writeFileSync(path.join(stubTree, 'hooks', 'cc', 'sweep.js'),
    "setTimeout(() => { require('fs').writeFileSync(process.env.STUB_SWEEP_LOG + '.cwd', process.cwd()); require('fs').appendFileSync(process.env.STUB_SWEEP_LOG, process.argv.slice(2).join(' ') + '\\n'); }, 3000);\n");
  const result = spawnSync(process.execPath, [path.join(stubTree, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ toolName: 'powershell', toolArgs: { command: 'git status' }, cwd: PROJECT_DIR }), encoding: 'utf8',
    timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    env: { ...process.env, STUB_SWEEP_LOG: logFile, TEMP: freshTemp, TMP: freshTemp, AGENT_SWEEP_NO_CHILD: '' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.ok(fs.existsSync(path.join(freshTemp, 'copilot', 'sweep.last')), 'the adapter claimed the interval');
  assert.equal(fs.existsSync(logFile), false, 'the adapter waited for the sweep');
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(logFile) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  assert.equal(fs.readFileSync(logFile, 'utf8'), '--orphans\n');
  assert.equal(fs.readFileSync(`${logFile}.cwd`, 'utf8'), os.homedir());
});

test('permission-request logs one line per approval with the tool name and never the arguments', () => {
  const marker = 'argument-marker-5512';
  const sizeBefore = hookLogSize();
  assertApproved(permissionRequest('powershell', { command: `Write-Output ${marker}` }));
  const appended = fs.readFileSync(HOOK_LOG_FILE).subarray(sizeBefore).toString('utf8');
  assert.match(appended, /copilot-adapter: permission-request: approved powershell\n/);
  assert.ok(!appended.includes(marker), appended);
});

// Z1-02: permission-request reuses the verdict of pre-tool for the same shell call instead of running the guards again
test('permission-request reuses what pre-tool let through for the same shell call, in the same session and folder, and nothing else', () => {
  const run = (event, sessionId, toolName, toolInput, cwd = PROJECT_DIR) => runAdapter(event, event === 'pre-tool'
    ? { hook_event_name: 'PreToolUse', session_id: sessionId, cwd, tool_name: toolName, tool_input: toolInput }
    : { hookName: 'permissionRequest', sessionId, cwd, toolName, toolInput });
  const reused = (sessionId, toolName, toolInput, cwd) => {
    const sizeBefore = hookLogSize();
    assertApproved(run('permission-request', sessionId, toolName, toolInput, cwd));
    return fs.readFileSync(HOOK_LOG_FILE).subarray(sizeBefore).toString('utf8').includes('(checked by pre-tool)');
  };
  // the PascalCase pre-tool call (Bash) and the raw permission call (powershell) are the same call
  assertAllowed(run('pre-tool', 'reuse-a', 'Bash', { command: 'Get-Date -Format o', description: 'time' }));
  assert.equal(reused('reuse-a', 'powershell', { command: 'Get-Date -Format o' }), true, 'the same call');
  assert.equal(reused('reuse-a', 'powershell', { command: 'Get-Date -Format u' }), false, 'another command');
  assert.equal(reused('reuse-b', 'powershell', { command: 'Get-Date -Format o' }), false, 'another session');
  assert.equal(reused('reuse-a', 'powershell', { command: 'Get-Date -Format o' }, os.tmpdir()), false, 'another folder');
  assert.equal(reused('reuse-a', 'powershell', { command: 'Get-Date -Format o', mode: 'async' }), false, 'async is another call');
  // a refused call is never remembered; permission-request still prints nothing for it
  assertDenied(run('pre-tool', 'reuse-a', 'Bash', { command: 'git push origin main' }), adapter.ASK_HINT);
  assertAllowed(run('permission-request', 'reuse-a', 'powershell', { command: 'git push origin main' }));
  // an entry older than its time to live is not used
  const file = path.join(TEMP_DIR, 'copilot', 'copilot-allowed-reuse-a.json');
  const calls = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(calls.length >= 1 && calls.every(call => /^[0-9a-f]{64}$/.test(call.hash)), JSON.stringify(calls));
  fs.writeFileSync(file, JSON.stringify(calls.map(call => ({ ...call, at: call.at - 60000 }))));
  assert.equal(reused('reuse-a', 'powershell', { command: 'Get-Date -Format o' }), false, 'a stale entry');
  // session-end removes the session's file
  assertAllowed(run('session-end', 'reuse-a', 'x', {}));
  assert.equal(fs.existsSync(file), false);
});

// ADAPT-08: a file post-edit-write did not check is named, as Codex does
test('post-tool names every file it could not check when the event\'s time has run out', () => {
  const first = path.join(PROJECT_DIR, 'one.txt');
  const second = path.join(PROJECT_DIR, 'two.txt');
  const patch = `*** Begin Patch\n*** Update File: ${first}\n@@\n-a\n+b\n*** Update File: ${second}\n@@\n-a\n+b\n*** End Patch\n`;
  const startedLongAgo = Date.now() - adapter.EVENT_TIMEOUT_SEC['post-tool'] * 1000;
  const answer = adapter.handleEvent('post-tool', { tool_name: 'apply_patch', tool_input: patch, cwd: PROJECT_DIR }, startedLongAgo);
  for (const file of [first, second]) {
    assert.ok(answer.additionalContext.includes(`${file.replace(/\\/g, '/')} was not checked after the edit`) || answer.additionalContext.includes(`${file} was not checked after the edit`),
      answer.additionalContext);
  }
  assert.match(answer.additionalContext, /check it yourself/);
  assert.equal(answer.hookSpecificOutput.additionalContext, answer.additionalContext);
});

// ADAPT-11: the sweep of a session end is not waited for
test('session-end starts the sweep detached: the answer comes before the sweep has finished', () => {
  // the sweep is a stub that logs after 3 s (the real one took about 2.5 s in the copilot render, audit3 ADAPT-11), so the
  // test sees whether the adapter waited and can wait for the stub itself: no sweep outlives the test
  const stubTree = path.join(SCRATCH_DIR, 'stub-sweep-tree');
  renderTo('copilot', stubTree);
  const logFile = path.join(SCRATCH_DIR, 'stub-sweep-end.log');
  fs.writeFileSync(path.join(stubTree, 'hooks', 'cc', 'sweep.js'),
    "setTimeout(() => { require('fs').writeFileSync(process.env.STUB_SWEEP_LOG + '.cwd', process.cwd()); require('fs').appendFileSync(process.env.STUB_SWEEP_LOG, process.argv.slice(2).join(' ') + '\\n'); }, 3000);\n");
  const result = spawnSync(process.execPath, [path.join(stubTree, 'hooks', 'copilot-adapter.mjs'), 'session-end'], {
    input: JSON.stringify({ sessionId: 'detached-end', cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    env: { ...process.env, STUB_SWEEP_LOG: logFile },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(logFile), false, 'the adapter waited for the sweep');
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(logFile) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  assert.ok(fs.existsSync(logFile), 'the stub sweep never ran');
  assert.equal(fs.readFileSync(logFile + '.cwd', 'utf8'), os.homedir());
});

test('pre-tool denies every guarded call when a guard script is missing from the install', () => {
  const brokenTree = path.join(SCRATCH_DIR, 'broken-tree');
  renderTo('copilot', brokenTree);
  fs.rmSync(path.join(brokenTree, 'hooks', 'cc', 'pre-bash.js'));
  const run = command => {
    const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
      input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'test', cwd: PROJECT_DIR, tool_name: 'Bash', tool_input: { command } }),
      encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
    });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, answer: result.stdout.trim() ? JSON.parse(result.stdout) : null };
  };
  for (const command of ['git push origin main', 'git status']) {
    const result = run(command);
    assertDenied(result, 'hook pre-bash.js failed (exit 1): ');
    assert.ok(result.answer.permissionDecisionReason.endsWith('Use: reinstall this client (install.ps1 -Clients copilot).'));
  }
});

test('post-tool hands an edited file to post-edit-write and returns its report as additionalContext', () => {
  const project = path.join(SCRATCH_DIR, 'post-tool');
  const binDir = path.join(project, 'node_modules', '.bin');
  fs.mkdirSync(binDir, { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', project], { encoding: 'utf8' }).status, 0);
  // a project formatter that always fails: post-edit-write reports it (exit 2), the adapter passes the report on
  fs.writeFileSync(path.join(binDir, 'prettier.cmd'), '@echo prettier found a fake problem\r\n@exit /b 1\r\n');
  fs.writeFileSync(path.join(binDir, 'prettier'), '#!/bin/sh\necho prettier found a fake problem\nexit 1\n', { mode: 0o755 });
  // post-edit-write runs a formatter only in a project that has its config
  fs.writeFileSync(path.join(project, '.prettierrc'), '{}\n');
  fs.writeFileSync(path.join(project, 'a.md'), '# a\n');
  fs.writeFileSync(path.join(project, 'b.txt'), 'b\n');
  const postTool = (toolName, toolInput) => runAdapter('post-tool', {
    hook_event_name: 'PostToolUse', session_id: 'test', cwd: project, tool_name: toolName, tool_input: toolInput,
  });
  const reported = postTool('Edit', { path: 'a.md', old_str: '# a', new_str: '# a' });
  assert.equal(reported.status, 0, reported.stderr);
  assert.match(reported.answer.additionalContext, /prettier\S* failed on .*a\.md/);
  assert.equal(reported.answer.hookSpecificOutput.additionalContext, reported.answer.additionalContext);
  assertAllowed(postTool('Edit', { path: 'b.txt', old_str: 'b', new_str: 'c' }));
  assertAllowed(postTool('Bash', { command: 'git status' }));
});

test('session-start answers with additionalContext holding the start line, the workflow line and this PC\'s machine rules', () => {
  const result = runAdapter('session-start', { hook_event_name: 'SessionStart', session_id: 'start-test', cwd: PROJECT_DIR, source: 'new' });
  assert.equal(result.status, 0, result.stderr);
  const context = result.answer.additionalContext;
  assert.match(context, /^now \d{4}-\d\d-\d\d/);
  assert.match(context, /\nworkflow: /);
  assert.ok(context.includes(MACHINE_MARKER), context);
  assert.match(context, /\nglobal rules: .*\/instructions\/tailor-agents\.instructions\.md \(read it now unless it is already in your context\)\n/);
});

// Z3-04: a session whose hooks never started shows no start note, so the rules tell the model what that means
test('the rendered instructions tell the model that a missing "global rules:" start line means the guard hooks did not run', () => {
  const instructions = fs.readFileSync(path.join(TREE_DIR, 'instructions', 'tailor-agents.instructions.md'), 'utf8');
  assert.match(instructions, /- Hooks: the session start prints a `global rules:` line\. None in the context → the guard hooks did not run/);
});

test('prompt answers with the user-prompt-submit note as additionalContext', () => {
  const result = runAdapter('prompt', { hook_event_name: 'UserPromptSubmit', session_id: 'prompt-test', cwd: PROJECT_DIR, prompt: 'hi' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.answer.additionalContext, /^now /);
});

test('preCompact leaves the compact note for the session\'s next prompt only, which sends it as additionalContext', () => {
  const compactNote = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'hooks', 'cc', 'client.json'), 'utf8')).compactNote;
  const promptPayload = sessionId => ({ hook_event_name: 'UserPromptSubmit', session_id: sessionId, cwd: PROJECT_DIR, prompt: 'go on' });
  assertAllowed(runAdapter('pre-compact', { sessionId: 'compact-test', cwd: PROJECT_DIR, timestamp: 1 }));
  assert.ok(!runAdapter('prompt', promptPayload('other-session')).answer.additionalContext.includes(compactNote), 'another session');
  const first = runAdapter('prompt', promptPayload('compact-test'));
  assert.ok(first.answer.additionalContext.startsWith(`${compactNote}\nnow `), first.answer.additionalContext);
  // a later prompt has a later timestamp: the very same payload is taken for the other hook copy of the same call
  const second = runAdapter('prompt', { ...promptPayload('compact-test'), timestamp: 2 });
  assert.ok(!second.answer.additionalContext.includes(compactNote), 'the note goes out once');
});

// A git project with one untracked file and a Copilot events.jsonl whose last turn ends with the given assistant text.
function stopProject(name, closingText) {
  const project = path.join(SCRATCH_DIR, name);
  fs.mkdirSync(project, { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', project], { encoding: 'utf8' }).status, 0);
  fs.writeFileSync(path.join(project, 'new.txt'), 'x\n');
  const eventsPath = path.join(SCRATCH_DIR, `${name}-events.jsonl`);
  const events = [
    { type: 'user.message', data: { content: 'do it' } },
    { type: 'assistant.message', data: { content: closingText, toolRequests: [] } },
  ];
  fs.writeFileSync(eventsPath, `${events.map(event => JSON.stringify(event)).join('\n')}\n`);
  return { project, eventsPath };
}

const stopPayload = (cwd, transcriptPath, extra = {}) => ({ hook_event_name: 'Stop', session_id: 'stop-test', cwd,
  transcript_path: transcriptPath, stop_reason: 'end_turn', stop_hook_active: false, ...extra });

test('stop blocks a turn that leaves uncommitted files and lets a closing question, a repeat and an unreadable transcript pass', () => {
  const done = stopProject('stop-done', 'All done.');
  const blocked = runAdapter('stop', stopPayload(done.project, done.eventsPath));
  assert.equal(blocked.status, 0, blocked.stderr);
  assert.equal(blocked.answer.decision, 'block');
  assert.match(blocked.answer.reason, /uncommitted changes/);
  assertAllowed(runAdapter('stop', stopPayload(done.project, done.eventsPath, { stop_hook_active: true })));
  const asking = stopProject('stop-asking', 'Shall I commit?');
  assertAllowed(runAdapter('stop', stopPayload(asking.project, asking.eventsPath)));
  assertAllowed(runAdapter('stop', stopPayload(done.project, path.join(SCRATCH_DIR, 'missing-events.jsonl'))));
  assert.deepEqual(fs.readdirSync(path.join(TEMP_DIR, 'copilot')).filter(name => name.startsWith('copilot-transcript-')), []);
});

test('stop logs one hooks.log line each time it falls back to the question stand-in, none for a readable transcript', () => {
  const done = stopProject('stop-fallback', 'All done.');
  const sizeBefore = hookLogSize();
  runAdapter('stop', stopPayload(done.project, done.eventsPath, { stop_hook_active: true }));
  assert.equal(hookLogSize(), sizeBefore, 'a readable transcript logs nothing');
  assertAllowed(runAdapter('stop', stopPayload(done.project, path.join(SCRATCH_DIR, 'missing-events-2.jsonl'))));
  const appended = fs.readFileSync(HOOK_LOG_FILE, 'utf8').slice(sizeBefore).split('\n').filter(line => /stop:/.test(line));
  assert.equal(appended.length, 1, appended.join('\n'));
  assert.match(appended[0], /transcript unreadable or empty/);
});

test('session-end runs the sweep and answers nothing', () => {
  assertAllowed(runAdapter('session-end', { hook_event_name: 'sessionEnd', session_id: 'end-test', cwd: PROJECT_DIR }));
});

test('session-end removes the compact marker of a session compacted and ended before another prompt', () => {
  assertAllowed(runAdapter('pre-compact', { sessionId: 'compact-end-test', cwd: PROJECT_DIR, timestamp: 1 }));
  const marker = path.join(TEMP_DIR, 'copilot', 'copilot-compacted-compact-end-test');
  assert.ok(fs.existsSync(marker), marker);
  assertAllowed(runAdapter('session-end', { hook_event_name: 'sessionEnd', session_id: 'compact-end-test', cwd: PROJECT_DIR }));
  assert.ok(!fs.existsSync(marker), 'marker stays');
});

// --- PowerShell coverage of the shell policy ---

// Each ask of core/policy/shell-policy.json in the PowerShell forms Copilot's shell tool runs (on Windows its shell
// tool is PowerShell, whatever the payload's tool_name says).
const POWERSHELL_ASKS = {
  'git-push': ['git push', '& git push', 'git.exe push origin main', '& "git.exe" push', 'git -C . push', 'git -c a=b push',
    "pwsh -NoProfile -Command 'git push'", "powershell -c 'git push'", 'cmd /c git push', 'iex "git push"', 'Invoke-Expression "git push"',
    '& { git push }', 'git push; echo done', 'if ($true) { git push }', '$x = git push', '$(git push)', 'Set-Location sub; git push',
    '& $g push', '$g = \'git\'; & $g push', '& (Get-Command git) push', 'Set-Alias g git; g push', 'git $(\'push\')', 'git @(\'push\')',
    '$c = \'push\'; git $c', '& ([scriptblock]::Create(\'git push\'))', '[Diagnostics.Process]::Start(\'git\', \'push\')'],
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
  'mise-use': ['mise use node@22', 'mise.exe use -g node'],
  'npm-install': ['npm install', 'npm i lodash', 'npm.cmd install', 'npm ci', 'npm add x', 'npm --prefix app install', '& npm install'],
  'pnpm-install': ['pnpm install', 'pnpm add zod', 'pnpm.cmd add zod'],
  'yarn-bare': ['yarn', 'yarn.cmd'],
  'yarn-install': ['yarn install', 'yarn add zod'],
  'bun-install': ['bun install', 'bun add x', 'bun i'],
  'pip-install': ['pip install x', 'pip3 install x', 'pip.exe install x'],
  'python-pip-install': ['python -m pip install x', 'py -m pip install x', 'python.exe -m pip install x'],
  'uv-add': ['uv add x', 'uv.exe add x'],
  'uv-pip-install': ['uv pip install x'],
  rm: ['rm x', 'rm -Recurse -Force x', 'ls | rm', 'unlink x'],
  'remove-item-alias': ['del x', 'erase x', 'rd x', 'ri x', 'rmdir x', 'gci | ri', 'cmd /c del x', 'cmd /c rd /s /q x'],
  'remove-item': ['Remove-Item x', 'remove-item x', 'Remove-Item -LiteralPath x', 'Microsoft.PowerShell.Management\\Remove-Item x',
    'Get-ChildItem x | Remove-Item', '[System.IO.File]::Delete(\'x\')', '[IO.Directory]::Delete(\'x\', $true)', '(Get-Item x).Delete()',
    'Get-ChildItem x | ForEach-Object { $_.Delete() }', 'New-Alias zz Remove-Item; zz x'],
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
// Ask cases of pre-bash.cases.json written for Git Bash whose PowerShell meaning is another command.
const BASH_ONLY_ASKS = {
  'git diff > /tmp/@@TEMP_NAME@@/a.patch; git apply -R /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff > /tmp/@@TEMP_NAME@@/a.patch && patch -R -p1 < /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff --output=/tmp/@@TEMP_NAME@@/a.patch && patch -p1 -R -i /tmp/@@TEMP_NAME@@/a.patch': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff -- src > /tmp/@@TEMP_NAME@@/a.patch; git apply -R /tmp/@@TEMP_NAME@@/a.patch && node --test': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  'git diff > /tmp/@@TEMP_NAME@@/a.patch; cat /tmp/@@TEMP_NAME@@/a.patch | git apply -R': 'in PowerShell /tmp is C:\\tmp: the write is refused before the patch is read',
  '$g push --dry-run': 'PowerShell runs a variable only after &: without it the line is a syntax error',
  'rg foo "$home/src"': 'PowerShell variable names ignore the case: $home is the home folder, so no option',
  'rg foo "$env:TEMP/x"': 'in PowerShell $env:TEMP is the temp folder; Bash reads the variable env and then :TEMP',
  'read HOME; rg foo $HOME/src': 'PowerShell has no read builtin that sets HOME',
  'g\\it push': 'in PowerShell g\\it is the relative path g\\it, not git',
  'g=git; $g push': 'in PowerShell g=git is a command and $g push without & runs nothing',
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

test('every shell-policy ask has PowerShell forms in this test', () => {
  assert.deepEqual(Object.keys(POWERSHELL_ASKS).sort(), readShellPolicy().ask.map(entry => entry.id).sort());
});

for (const [id, commands] of Object.entries(POWERSHELL_ASKS)) {
  test(`policy ask ${id}: every PowerShell form is refused with the ask hint`, () => {
    for (const command of commands) assertDenied(preTool('Bash', { command }), adapter.ASK_HINT);
  });
}

const PLACEHOLDERS = placeholderValues(TREE_DIR, REPO_DIR, TEMP_DIR);
const CASES = loadCases();

test('every ask case of pre-bash.cases.json is refused with the ask hint in the copilot render', t => {
  // a case with its own environment (a git alias set through GIT_CONFIG_*) asks only with it: the shared suite runs it
  const askCases = CASES.filter(testCase => testCase.expect === 'ask' && !testCase.mode && !testCase.env
    && !(testCase.command in BASH_ONLY_ASKS));
  const { filled, skipped } = fillCases(askCases, PLACEHOLDERS);
  t.diagnostic(`${skipped.length} ask case(s) left out: a placeholder has no value here`);
  assert.ok(filled.length > 0);
  for (const { tool, command, cwd = PROJECT_DIR } of filled) {
    const result = preTool('Bash', { command }, cwd);
    assert.ok(result.answer, `${tool} ${command}: allowed with no refusal`);
    assert.ok(result.answer.permissionDecisionReason.includes(adapter.ASK_HINT), `${command}: ${result.answer.permissionDecisionReason}`);
  }
});

// --- the shared cases through the copilot render's pre-bash.js ---

// The cases run this many hooks at once (the cores shared by the test files that run at once, no more than the free RAM holds at ~128 MB per hook process), as
// tests/hooks/pre-bash.test.mjs does, so a few hundred serial node starts do not make this file the slowest of the suite.
const CASE_CONCURRENCY = Math.max(1, Math.min(Math.max(1, Math.floor(os.availableParallelism() / Number(process.env.AGENTS_TEST_CONCURRENCY || 2))), Math.floor(os.freemem() / (128 * 1024 * 1024))));

function spawnPreBash(input, environment) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PRE_BASH], { env: environment, timeout: HOOK_TIMEOUT_MS });
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', chunk => stdout.push(chunk));
    child.stderr.on('data', chunk => stderr.push(chunk));
    child.on('error', reject);
    child.on('close', (status, signal) => resolve({ status: signal ? null : status, stdout: Buffer.concat(stdout).toString('utf8'),
      stderr: Buffer.concat(stderr).toString('utf8') }));
    child.stdin.on('error', () => {}); // a hook that exits before reading all of its input
    child.stdin.end(input);
  });
}

async function runPreBash(command, { tool = 'PowerShell', cwd, mode, env, background } = {}) {
  const environment = { ...process.env };
  for (const [name, value] of Object.entries(env || {})) {
    for (const key of Object.keys(environment)) if (key.toUpperCase() === name.toUpperCase()) delete environment[key];
    if (value !== null) environment[name] = value;
  }
  // the adapter sends mode "async" as run_in_background (tested on its own above)
  const toolInput = background ? { command, run_in_background: true } : { command };
  const input = { tool_name: tool, tool_input: toolInput, cwd: cwd || REPO_DIR.replace(/\\/g, '/'), permission_mode: mode || 'default' };
  const logSizeBefore = hookLogSize();
  const result = await spawnPreBash(JSON.stringify(input), environment);
  assertNoGuardCrashSince(logSizeBefore);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr.trim() };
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

describe('cases', { concurrency: CASE_CONCURRENCY }, () => {
  for (const testCase of guardFileCases(TREE_DIR).filter(candidate => candidate.tool === 'PowerShell')) {
    test(`copilot pre-bash installed guard: ${testCase.name} -> ${testCase.expect}`, async () => {
      checkPreBash(await runPreBash(testCase.command, { tool: testCase.tool }), testCase.expect, testCase.reason);
    });
  }

  // the files and folders that keep keys and tokens, and mcp-config.json with and without a token in it
  const readsStore = candidate => candidate.tool === 'PowerShell' && candidate.command.startsWith('Get-Content ');
  for (const testCase of [...credentialPathCases(TREE_DIR, path.join(SCRATCH_DIR, 'credentials')),
    ...configSecretCases(TREE_DIR, path.join(SCRATCH_DIR, 'configs')).shell].filter(readsStore)) {
    test(`copilot pre-bash secret store: ${testCase.name.replaceAll(SCRATCH_DIR, '<scratch>')} -> ${testCase.expect}`, async () => {
      checkPreBash(await runPreBash(testCase.command, { tool: testCase.tool, env: testCase.env }), testCase.expect, testCase.reason);
    });
  }

  for (const testCase of foreignRootCases(TREE_DIR).filter(candidate => candidate.tool === 'PowerShell')) {
    test(`copilot pre-bash foreign root: ${testCase.name} -> ${testCase.expect}`, async () => {
      checkPreBash(await runPreBash(testCase.command, { tool: testCase.tool, env: testCase.env }), testCase.expect, testCase.reason);
    });
  }

  for (const testCase of CASES.filter(candidate => candidate.tool === 'PowerShell')) {
    const command = fillPlaceholders(testCase.command, PLACEHOLDERS);
    const cwd = testCase.cwd === undefined ? undefined : fillPlaceholders(testCase.cwd, PLACEHOLDERS);
    const mode = testCase.mode ? ` [${testCase.mode}]` : '';
    const skip = command === null || cwd === null ? 'a placeholder has no value on this machine' : false;
    test(`copilot pre-bash: PowerShell ${JSON.stringify(testCase.command)}${mode} -> ${testCase.expect}`, { skip }, async () => {
      checkPreBash(await runPreBash(command, { ...testCase, cwd }), testCase.expect, testCase.reason);
    });
  }
});

// RR-LC-01: the guard learns the moment the adapter kills it (AGENT_HOOK_DEADLINE_MS), so proc.js ends its own children
// before it and none is left running
test('pre-tool gives the guard script the kill moment of the adapter in AGENT_HOOK_DEADLINE_MS (RR-LC-01)', () => {
  const tree = path.join(SCRATCH_DIR, 'deadline-tree');
  renderTo('copilot', tree);
  const recordFile = path.join(SCRATCH_DIR, 'deadline-seen.txt');
  fs.writeFileSync(path.join(tree, 'hooks', 'cc', 'pre-bash.js'),
    `require('fs').writeFileSync(${JSON.stringify(recordFile)}, String(process.env.AGENT_HOOK_DEADLINE_MS));\n`);
  const before = Date.now();
  const result = spawnSync(process.execPath, [path.join(tree, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'test', cwd: PROJECT_DIR, tool_name: 'Bash', tool_input: { command: 'git status' } }),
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
  const result = spawnSync(process.execPath, [path.join(brokenTree, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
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
  const result = spawnSync(process.execPath, [path.join(countingTree, 'hooks', 'copilot-adapter.mjs'), 'pre-tool'], {
    input: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: patchText }, cwd: PROJECT_DIR }), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, cwd: PROJECT_DIR,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '', result.stdout);
  const runs = fs.readFileSync(path.join(guardsFolder, 'runs.txt'), 'utf8').trim().split('\n');
  assert.equal(runs.length, 1);
  assert.equal(JSON.parse(runs[0]).batch.length, 20);
});

// The CLI runs the user hook file and the desktop app's plugin, which hold the same hooks: every call comes twice.
test('the second copy of an event ends silently, but pre-tool is checked and refused by both copies', () => {
  const start = { hook_event_name: 'SessionStart', session_id: 'twice', cwd: PROJECT_DIR, source: 'resume' };
  assert.ok(runAdapter('session-start', start).answer, 'the first copy answers');
  assertAllowed(runAdapter('session-start', start));
  assert.ok(runAdapter('session-start', { ...start, session_id: 'twice-other' }).answer, 'another call answers');
  const refused = { toolName: 'view', toolArgs: { path: FOREIGN_FILE }, sessionId: 'twice', cwd: PROJECT_DIR };
  for (const copy of [1, 2]) {
    assert.equal(runAdapter('pre-tool', refused).answer?.permissionDecision, 'deny', `copy ${copy}`);
  }
});

test('the second copy of a stop ends silently', () => {
  const payload = { session_id: 'twice-stop', cwd: PROJECT_DIR, transcript_path: path.join(SCRATCH_DIR, 'absent.jsonl') };
  const first = runTree(changedTree('twice-stop-tree', 'hooks/cc/stop.js', 'process.stderr.write("blocked"); process.exit(2);\n'), 'stop', payload);
  assert.equal(first.answer?.decision, 'block', first.stdout);
  const second = runTree(path.join(SCRATCH_DIR, 'twice-stop-tree'), 'stop', payload);
  assert.deepEqual([second.status, second.stdout], [0, '']);
});
