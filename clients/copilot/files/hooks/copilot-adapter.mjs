// GitHub Copilot CLI hook adapter: hooks/tailor-agents.json runs `<node> <config dir>/hooks/copilot-adapter.mjs <event>`
// (install.ps1 fills in the node executable's full path)
// for each hook event, and this file hands the payload to the guard scripts in hooks/cc/ (the decision code every
// client shares, unchanged), then turns their answer into what Copilot understands (docs/CLIENT-FACTS.md, Copilot):
//   pre-tool     PreToolUse (Claude-shaped payload: tool_name Bash/Read/Edit/Grep/Glob, tool_input). Shell commands go
//                to pre-bash.js (then the quick sweep's throttle, see preShell); a write_* shell call, or any tool whose
//                input names a shell id and text for it, is refused: Copilot types into no running shell any more, so no
//                such call is expected (docs/CLIENT-FACTS.md, Copilot). Edits go to pre-edit-write.js (one payload per
//                file; an Edit may carry a whole patch text, read by hooks/cc/patch.js, and a patch that deletes a file
//                is refused as rm is; an edit that names no file, a shell call with input but no command and a call
//                with no tool name are refused);
//                reads, searches and every other tool (MCP tools included) but the text-only ones (PASS_TOOLS) go to
//                pre-read.js. A refusal (exit 2 +
//                stderr, or a deny decision) becomes stdout {"permissionDecision":"deny","permissionDecisionReason":...} with exit 0:
//                Copilot does not forward the stderr of an exit 2 to the model. An "ask" becomes a deny with a hint,
//                since Copilot cannot show a hook's question (in -p and autopilot an ask is a deny anyway).
//   permission-request  permissionRequest (payload {hookName, sessionId, cwd, toolName, toolInput}): runs the same checks
//                as pre-tool (no second sweep; a shell call pre-tool let through a moment ago is not checked again) and
//                prints {"behavior":"allow"} only when the guards are silent about a shell call, a known read or text-only
//                tool, or a tool whose name only reads (hooks/cc/read-only-tool.js), so Copilot shows no prompt for it;
//                any other tool, refusal, ask, failure or unreadable payload prints nothing, and so does every edit (the
//                payload has no mode, and whether an allow lifts plan mode's block on edits is unverified).
//   post-tool    PostToolUse of an edit (the hooks file's matcher names the edit tools only): post-edit-write.js; its
//                report goes back as additionalContext, and a file it could not check as a note to check it yourself.
//   session-start  SessionStart: session-start.js, the workflow line and this PC's rules/machine.md as
//                {"additionalContext":...}; a startup also starts sweep.js in a process of its own.
//   prompt       UserPromptSubmit: user-prompt-submit.js's note as {"additionalContext":...}, after a compaction with
//                client.json's compactNote first.
//   pre-compact  preCompact: leaves a marker for the session's next prompt (no preCompact answer is known to
//                reach the model).
//   stop         Stop: stop.js on the session's events.jsonl turned into the transcript shape stop.js reads; a refusal
//                becomes {"decision":"block","reason":...}, which makes Copilot continue the turn.
//   session-end  sessionEnd: sweep.js in a process of its own that Copilot does not wait for.
// The same hooks also run from the tailor-agents-hooks plugin (the only way they run in the GitHub Copilot app), so the
// CLI starts every event twice: pre-tool and permission-request check both times, any other event's second copy ends
// silently (isSecondCopy).
// camelCase payloads (sessionId, toolName, toolArgs or toolInput) are read too. pre-tool fails closed: a guard script that is
// missing, crashes (any exit code but 0 and 2) or runs out of time, and any failure of this adapter, become a deny; the
// refusing guard scripts also refuse on an internal error themselves (exit 2). Every other event fails open
// (exit 0, no output, a line in the hooks.log of the client's temp folder), as its guard scripts do; a missing or
// invalid hooks/cc/client.json makes the guard scripts themselves refuse, and that refusal is passed on. Each event
// has one deadline (its timeoutSec in tailor-agents.hooks.json less DEADLINE_MARGIN_MS); each guard gets the time
// left, so Copilot never kills the adapter before it answers.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HOOKS_DIR = path.dirname(fileURLToPath(import.meta.url));
const GUARDS_DIR = path.join(HOOKS_DIR, 'cc');
export const CONFIG_DIR = path.dirname(HOOKS_DIR);
// The rendered global rules (core/rules/global.md through the manifest's targets).
const GLOBAL_RULES_FILE = 'tailor-agents.instructions.md';
const OWN_CONFIG_DIR_ENV = 'COPILOT_HOME';

// The patch parser and the read-only names the clients share, loaded here, not imported, so a missing or broken
// file makes every pre-tool call a deny (handleEvent throws, main refuses) instead of a crash before any answer.
let runner = null;
let patch = null;
let readOnly = null;
let loadError = null;
try {
  runner = require('./cc/guard-runner.js');
  patch = require('./cc/patch.js');
  readOnly = require('./cc/read-only-tool.js');
} catch (error) {
  loadError = error;
}

let client = null;
let paths = null;
// the quick sweep's throttle (hooks/cc/quick-sweep.js), claimed in this process: no shell call starts a sweep process
let quickSweep = null;
try {
  client = require('./cc/client.js');
  paths = require('./cc/paths.js');
  quickSweep = require('./cc/quick-sweep.js');
} catch {
  // the guard scripts report a missing or invalid client.json themselves (they refuse every guarded call)
}

const EXIT_BLOCK = 2;
// timeoutSec of each event in tailor-agents.hooks.json (the adapter test keeps the two equal)
export const EVENT_TIMEOUT_SEC = { 'session-start': 45, prompt: 15, 'pre-tool': 30, 'permission-request': 30, 'post-tool': 75,
  'pre-compact': 15, stop: 30, 'session-end': 75 };
// time kept back from each event's timeout for node's start, the answer and Copilot's own overhead
const DEADLINE_MARGIN_MS = 3000;
const REINSTALL_HINT = 'Use: reinstall this client (install.ps1 -Clients copilot)';
const RETRY_HINT = 'Use: run the call again (the PC was too busy for the guard to answer in time); if it repeats, split the call';
const OUT_OF_TIME = 'the hook event\'s time ran out';
const DEFAULT_MODE = 'default';
const EVENTS_TAIL_BYTES = 2 * 1024 * 1024;
const MAX_TRANSCRIPT_ENTRIES = 200;
export const ASK_HINT = 'Copilot cannot show this hook\'s question, so the command was not run. Use: ask the user in chat; '
  + 'after a yes the user runs it at the Copilot prompt as ! <command> (it runs in PowerShell; a lone $ and Enter opens '
  + 'cmd.exe, where pwsh comes first), then go on';
// Copilot's tool names (PascalCase events map some of them to Claude's names); compared in lower case.
const SHELL_TOOL = /^(write_)?(bash|powershell|pwsh|shell)$/;
// Copilot 1.0.62 and later has no tool that types into a running shell, but write_* stays in its tool names: a write_*
// shell call, or any tool whose input names a shell id and carries text for it, is refused.
const KEYSTROKE_TOOL = /^write_/;
// the input shape of a typing call, whatever the tool's name (the field names beside `input` cover a renamed tool)
const SHELL_ID_FIELDS = ['shellId', 'shell_id', 'shellID'];
const KEY_TEXT_FIELDS = ['command', 'input', 'text', 'keys', 'chars', 'data'];
export const TYPING_REFUSAL = 'hook copilot-adapter: this call types into a running shell, which the guards do not check, so '
  + 'it was not run. Use: put the whole command in a new shell call';
// (the PostToolUse matcher of tailor-agents.hooks.json names the same tools; the adapter test keeps the two equal)
export const EDIT_TOOLS = new Set(['edit', 'create', 'write', 'multiedit', 'str_replace', 'str_replace_editor', 'apply_patch', 'notebookedit']);
const READ_TOOLS = new Map([['read', 'Read'], ['view', 'Read'], ['glob', 'Glob'], ['grep', 'Grep'], ['search', 'Grep'],
  ['rg', 'Grep'], ['ls', 'List'], ['list', 'List']]);
// Copilot's tools that take only prose (a question, a plan, a task for a subagent, a search query) and touch no file,
// each also under the Claude name PreToolUse sends for it (docs/CLIENT-FACTS.md, tool names; the todo tool is known by
// its input instead, isTodoCall); every other tool that is no shell or edit tool (MCP tools, web_fetch with its file:
// URLs, a tool Copilot adds later) goes to pre-read.js.
const PASS_TOOLS = new Set(['ask_user', 'askuserquestion', 'task', 'agent', 'write_agent', 'update_todo', 'web_search',
  'websearch', 'exit_plan_mode', 'task_complete', 'report_intent', 'store_memory']);
// Tools that only read although their name says no read verb: permissionRequest approves them like READ_TOOLS.
const OTHER_READING_TOOLS = new Set(['web_fetch', 'webfetch', 'skill']);
export const UNREADABLE_EDIT = 'hook copilot-adapter: this edit names no file path the guard can read, or no text (no path, '
  + 'and no "*** Add/Update/Delete File:" line in a patch; or no old_str, new_str or file_text), so it was not run. Use: '
  + 'name the file in path with its text, or write the patch with one such header line per file';
export const UNREADABLE_INPUT = 'hook copilot-adapter: this call has no input the guard can read (tool_input), so it was not '
  + 'run. Use: tell the user, the Copilot hook input may have changed';
export const UNREADABLE_SHELL = 'hook copilot-adapter: this shell call has no command text the guard can read (command), '
  + 'so it was not run. Use: put the whole command in command';
// Without a tool name no guard can tell how to check the call, so pre-tool refuses it.
export const NO_TOOL_NAME = 'hook copilot-adapter: this call names no tool (toolName), so the guards cannot check it, and it '
  + 'was not run. Use: tell the user, the Copilot hook input may have changed';
// session-start.js knows Claude's sources; Copilot names a new session "new"
const SOURCE_NAMES = { new: 'startup' };

function log(message) {
  if (!paths) return;
  try {
    paths.ensureTempDir();
    fs.appendFileSync(paths.LOG_FILE, `${new Date().toISOString()} copilot-adapter: ${message}\n`);
  } catch {
    // logging must never break a hook
  }
}

function describeError(error) {
  return error && error.stack ? error.stack.split('\n').slice(0, 2).join(' | ') : String(error);
}

// session-start.js counts the lines marked "error:" and names them at the next start
const logFailure = message => log(`error: ${message}`);

const isText = value => typeof value === 'string' && value !== '';
const firstText = (...values) => values.find(isText);

// The payload in Claude's field names, whichever casing Copilot sent.
export function normalizePayload(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  // permissionRequest sends the arguments as toolInput, the other camelCase events as toolArgs
  let toolInput = input.tool_input ?? input.toolArgs ?? input.toolInput;
  if (typeof toolInput === 'string' && !toolInput.startsWith(patch.PATCH_START)) {
    try { toolInput = JSON.parse(toolInput); } catch { /* a patch text or other plain text stays as it is */ }
  }
  return {
    session_id: firstText(input.session_id, input.sessionId) || '',
    cwd: firstText(input.cwd) || process.cwd(),
    tool_name: firstText(input.tool_name, input.toolName) || '',
    tool_input: toolInput,
    // only in a call of a helper: pre-bash.js keeps a push to the releaser
    agent_id: firstText(input.agent_id, input.agentId),
    agent_type: firstText(input.agent_type, input.agentType),
    source: firstText(input.source) || '',
    prompt: firstText(input.prompt, input.initial_prompt) || '',
    transcript_path: firstText(input.transcript_path, input.transcriptPath) || '',
    stop_hook_active: input.stop_hook_active === true || input.stopHookActive === true,
  };
}

function resolveFrom(directory, filePath) {
  if (!isText(filePath)) return filePath;
  return path.resolve(directory, filePath);
}

// Claude-hook payloads (tool_name, tool_input) for one Copilot edit-type call; one per file (a patch that moves a file
// also yields one for the target; hooks/cc/patch.js reads the patch). Deleted files: includeDeleted = false leaves them
// out (nothing to lint after).
export function editPayloads(toolInput, directory, options = {}) {
  const patchText = patch.patchTextOf(toolInput);
  if (patchText !== null) return patch.editPayloads(patchText, directory, options);
  if (!toolInput || typeof toolInput !== 'object') return [];
  // pre-edit-write.js reads a notebook cell's edit as it is
  if (isText(toolInput.notebook_path)) {
    return [{ tool_name: 'NotebookEdit', tool_input: { ...toolInput, notebook_path: resolveFrom(directory, toolInput.notebook_path) } }];
  }
  const filePath = firstText(toolInput.path, toolInput.file_path, toolInput.filePath);
  if (!filePath) return [];
  const target = resolveFrom(directory, filePath);
  // a list of edits (multiedit): one Edit each; an entry that cannot be read makes the whole call unreadable
  if (Array.isArray(toolInput.edits)) {
    const edits = toolInput.edits.map(entry => editOf(target, entry || {}));
    return edits.every(Boolean) ? edits : [];
  }
  const content = [toolInput.file_text, toolInput.content].find(value => typeof value === 'string');
  if (content !== undefined && (toolInput.old_str ?? toolInput.old_string) === undefined) {
    return [{ tool_name: 'Write', tool_input: { file_path: target, content } }];
  }
  const edit = editOf(target, toolInput);
  return edit ? [edit] : [];
}

// The Edit payload of one replacement or insertion; null when no field holds its text, which no guard could check then.
function editOf(filePath, fields) {
  const oldText = fields.old_str ?? fields.old_string ?? fields.oldString;
  const newText = fields.new_str ?? fields.new_string ?? fields.newString ?? fields.insert_text;
  if (typeof oldText !== 'string' && typeof newText !== 'string') return null;
  return { tool_name: 'Edit', tool_input: { file_path: filePath, old_string: oldText ?? '', new_string: newText ?? '' } };
}

// str_replace_editor also views a file: that sends a path only and is a read.
function isViewCall(payload) {
  return payload.tool_name.toLowerCase() === 'str_replace_editor' && payload.tool_input?.command === 'view';
}

// The kind of guard a tool needs: 'shell', 'edit', 'pass' (none) or 'read' (the read tools and every other tool).
// A call that types into a running shell is also known by its input (isKeystrokeCall).
export function toolKind(toolName) {
  const name = String(toolName || '').toLowerCase();
  if (SHELL_TOOL.test(name)) return 'shell';
  if (EDIT_TOOLS.has(name)) return 'edit';
  if (PASS_TOOLS.has(name)) return 'pass';
  return 'read';
}

function shellCommandOf(toolInput) {
  if (typeof toolInput === 'string') return toolInput;
  if (!toolInput || typeof toolInput !== 'object') return '';
  return firstText(toolInput.command, toolInput.input) || '';
}

const hasValue = value => value !== undefined && value !== null && value !== '';

// True when a tool input carries anything (a non-empty text, or an object with a field).
const hasInput = toolInput => (typeof toolInput === 'string' ? toolInput.trim() !== ''
  : Boolean(toolInput) && typeof toolInput === 'object' && Object.keys(toolInput).length > 0);

// True for a call whose input is only a todo list as text, whatever name it is reported under.
function isTodoCall(toolInput) {
  return Boolean(toolInput) && typeof toolInput === 'object' && Object.keys(toolInput).length === 1 && typeof toolInput.todos === 'string';
}

// True for a call that types into a running shell: a write_* shell tool, or any tool whose input names a shell id and
// carries text for it.
export function isKeystrokeCall(toolName, toolInput) {
  const name = String(toolName || '').toLowerCase();
  if (SHELL_TOOL.test(name)) return KEYSTROKE_TOOL.test(name);
  if (!toolInput || typeof toolInput !== 'object') return false;
  return SHELL_ID_FIELDS.some(field => hasValue(toolInput[field])) && KEY_TEXT_FIELDS.some(field => toolInput[field] !== undefined);
}

// The current event's deadline (Date.now() milliseconds); handleEvent sets it once per event.
let eventDeadline = Infinity;

const timeLeftMs = () => eventDeadline - Date.now();

function childEnvironment() {
  return { ...process.env, [(client && client.configDirEnv) || OWN_CONFIG_DIR_ENV]: CONFIG_DIR };
}

// Runs one guard script within the event's deadline (hooks/cc/guard-runner.js).
export function runGuard(scriptName, args, payload, cwd) {
  const configDirEnv = (client && client.configDirEnv) || OWN_CONFIG_DIR_ENV;
  const run = runner.guardRunner({ configDir: CONFIG_DIR, configDirEnv, budgets: client && client.hookBudgetsMs, timeLeftMs, log: logFailure });
  const result = run(scriptName, args, payload, cwd);
  if (isFailed(result)) logFailure(`${scriptName}: did not answer (exit ${result.status}): ${failureDetail(result)}`);
  return result;
}

// True for a guard that neither allowed (0) nor refused (2): missing, crashed, killed or out of time.
const isFailed = result => result.status !== 0 && result.status !== EXIT_BLOCK;

// The first line that says what happened (node prints the failing source line first, then the error).
function failureDetail(result) {
  const lines = String(result.stderr || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return lines.find(line => /^[A-Za-z]*Error\b/.test(line)) || lines[0] || result.error || 'no output';
}

// True when a guard exited 0 and printed something that is no JSON: its decision is unknown.
function isUnreadable(result) {
  const printed = String(result.stdout || '').trim();
  if (result.status !== 0 || printed === '') return false;
  try {
    JSON.parse(printed);
    return false;
  } catch {
    return true;
  }
}

// The deny reason for a guard that did not answer (missing, crashed, killed, out of time): any status other than
// 0 (allow, or a decision on stdout) and 2 (refusal); null for an answer.
export function guardFailureOf(scriptName, result) {
  if (isUnreadable(result)) return `hook ${scriptName} did not answer (its output cannot be read), so the call was not run. ${REINSTALL_HINT}.`;
  const answer = runner.guardAnswer(result);
  if (answer.kind !== 'failed') return null;
  const hint = answer.ranOutOfTime ? RETRY_HINT : REINSTALL_HINT;
  return `hook ${scriptName} failed (exit ${result.status}): ${answer.detail || 'no output'}. ${hint}.`;
}

// The refusal text of a guard's answer, or null: exit 2 with its stderr, a deny decision, or an ask (with the hint).
export function refusalOf(result) {
  const answer = runner.guardAnswer(result);
  if (answer.kind === 'deny') return answer.reason;
  if (answer.kind === 'ask') return `hook pre-bash: ${answer.reason}. ${ASK_HINT}.`;
  return null;
}

const deny = reason => ({ permissionDecision: 'deny', permissionDecisionReason: reason });

// One guard's verdict for pre-tool: the deny reason (a failure to answer, a refusal or an ask), or null to allow.
function guardVerdict(scriptName, payload, cwd) {
  const result = runGuard(scriptName, [], payload, cwd);
  return guardFailureOf(scriptName, result) ?? refusalOf(result);
}

// A patch that deletes a file: the shell's rm and Remove-Item need the user's confirmation, so this does too.
function patchDeletion(toolInput, directory) {
  const patchText = patch.patchTextOf(toolInput);
  if (patchText === null) return null;
  const deleted = patch.parsePatch(patchText).filter(file => file.action === 'Delete');
  if (deleted.length === 0) return null;
  const targets = deleted.map(file => resolveFrom(directory, file.filePath));
  // PowerShell's literal form: '' is an apostrophe, curly ones included
  const quoted = targets.map(target => `'${target.replace(/['\u2018-\u201b]/g, '$&$&')}'`).join(',');
  return `hook pre-edit-write: deleting ${targets.join(', ')} needs the user's confirmation, and Copilot cannot ask about a `
    + 'patch, so no file of this patch was changed. Use: ask the user in chat; after a yes the user runs '
    + `! Remove-Item -LiteralPath ${quoted} at the Copilot prompt; send the other changes as a patch without Delete File lines`;
}

// runSweep = false: pre-tool claims the quick sweep for every shell call; permission-request does not repeat it
function preShell(payload, base, runSweep) {
  const command = shellCommandOf(payload.tool_input);
  // no input at all: the field may have another name now, so what runs is unknown
  if (payload.tool_input === undefined || payload.tool_input === null) return deny(UNREADABLE_SHELL);
  // a shell call whose input holds something but no command text: what it runs is unknown (a key the adapter does not
  // read)
  if (command.trim() === '') return hasInput(payload.tool_input) ? deny(UNREADABLE_SHELL) : null;
  // mode "async" keeps the shell running after the call returns: pre-bash judges it as a background run
  const toolInput = payload.tool_input;
  const runsAsync = Boolean(toolInput) && typeof toolInput === 'object' && toolInput.mode === 'async';
  const shellPayload = { ...base, tool_name: 'PowerShell', tool_input: runsAsync ? { command, run_in_background: true } : { command } };
  const refusal = guardVerdict('pre-bash.js', shellPayload, payload.cwd);
  if (refusal) return deny(refusal);
  // one file create or stat here; only the call that claims the interval's run starts sweep.js --orphans, detached
  if (runSweep && quickSweep && quickSweep.quickRunDue()) startDetachedSweep(['--orphans']);
  return null;
}

// Reads, searches and every tool this adapter does not know (MCP tools, a tool Copilot adds later): pre-read.js checks
// each text of the input as a path. An unknown tool goes in as mcp__<name>, the form by which pre-read.js tells prose,
// search words and web addresses from paths (Copilot's own MCP names lack it: github-mcp-server-search_code). A plain
// string input names no field to tell them apart by: it goes in as { input } under the tool's own name, checked whole.
function preRead(payload, base) {
  const name = String(payload.tool_name).toLowerCase();
  const isPlainText = typeof payload.tool_input === 'string';
  const toolName = READ_TOOLS.get(name) || (isPlainText ? payload.tool_name : `mcp__${payload.tool_name}`);
  const toolInput = isPlainText ? { input: payload.tool_input } : payload.tool_input;
  const refusal = guardVerdict('pre-read.js', { ...base, tool_name: toolName, tool_input: toolInput }, payload.cwd);
  return refusal ? deny(refusal) : null;
}

// The checks of one tool call shared by pre-tool and permission-request: a deny decision, or null when the guards are
// silent about the call.
function checkTool(payload, runSweep) {
  const kind = isViewCall(payload) ? 'read' : toolKind(payload.tool_name);
  const { cwd, session_id, agent_id, agent_type } = payload;
  const base = { cwd, session_id, permission_mode: DEFAULT_MODE, agent_id, agent_type };
  if (kind === 'edit') {
    const edits = editPayloads(payload.tool_input, payload.cwd);
    if (edits.length === 0) return deny(UNREADABLE_EDIT);
    const refusal = guardVerdict('pre-edit-write.js', patch.editCall(base, edits), payload.cwd);
    if (refusal) return deny(refusal);
    const deletion = patchDeletion(payload.tool_input, payload.cwd);
    return deletion ? deny(deletion) : null;
  }
  if (isKeystrokeCall(payload.tool_name, payload.tool_input)) return deny(TYPING_REFUSAL);
  if (kind === 'shell') return preShell(payload, base, runSweep);
  if (kind === 'pass' || isTodoCall(payload.tool_input)) return null;
  // a read tool with no input at all: the field may have another name now (an MCP tool may send none)
  const isMissing = payload.tool_input === undefined || payload.tool_input === null;
  if (isMissing && READ_TOOLS.has(payload.tool_name.toLowerCase())) return deny(UNREADABLE_INPUT);
  return preRead(payload, base);
}

// A shell call that pre-tool let through is remembered for a short time, so permission-request, which Copilot may run
// for the same call, does not run every guard again. The fingerprint holds what the guards judge (the command text, async
// or not) and where (folder, session); edits and reads are not remembered.
const ALLOWED_CALL_TTL_MS = 30000;
const MAX_REMEMBERED_CALLS = 8;

function shellCallFingerprint(payload) {
  // a typing call is always refused, so it is never remembered
  if (toolKind(payload.tool_name) !== 'shell' || isKeystrokeCall(payload.tool_name, payload.tool_input)) return null;
  const command = shellCommandOf(payload.tool_input);
  if (!isText(command) || command.trim() === '') return null;
  const toolInput = payload.tool_input;
  const runsAsync = Boolean(toolInput) && typeof toolInput === 'object' && toolInput.mode === 'async';
  return crypto.createHash('sha256').update(JSON.stringify([command, runsAsync, payload.cwd, payload.session_id, payload.agent_type])).digest('hex');
}

function allowedCallsPath(sessionId) {
  const safeId = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  return path.join(paths.TEMP_DIR, `copilot-allowed-${safeId}.json`);
}

// The fingerprints remembered for the session that are still fresh: [{ hash, at }]; none when unreadable.
function freshAllowedCalls(sessionId) {
  try {
    const calls = JSON.parse(fs.readFileSync(allowedCallsPath(sessionId), 'utf8'));
    return Array.isArray(calls) ? calls.filter(call => call && Date.now() - call.at <= ALLOWED_CALL_TTL_MS) : [];
  } catch {
    return [];
  }
}

function rememberAllowedCall(payload) {
  const hash = paths ? shellCallFingerprint(payload) : null;
  if (!hash) return;
  try {
    paths.ensureTempDir();
    const calls = [...freshAllowedCalls(payload.session_id), { hash, at: Date.now() }].slice(-MAX_REMEMBERED_CALLS);
    fs.writeFileSync(allowedCallsPath(payload.session_id), JSON.stringify(calls));
  } catch (error) {
    logFailure(`pre-tool: could not remember the call: ${describeError(error)}`);
  }
}

function wasAllowedByPreTool(payload) {
  const hash = paths ? shellCallFingerprint(payload) : null;
  return Boolean(hash) && timeLeftMs() > 0 && freshAllowedCalls(payload.session_id).some(call => call.hash === hash);
}

function preTool(payload) {
  if (!isText(payload.tool_name)) return deny(NO_TOOL_NAME);
  const refusal = checkTool(payload, true);
  if (refusal === null) rememberAllowedCall(payload);
  return refusal;
}

// Names of the tool that asks the user to approve a plan (not probed: whether Copilot routes it through permissionRequest
// is unknown, CLIENT-FACTS), compared in lower case.
const PLAN_EXIT_TOOLS = ['exit_plan_mode', 'exitplanmode'];
// Copilot's question tool under both its names, kept here too so a missing or broken client.json never makes it an
// approved tool
const QUESTION_TOOLS = ['ask_user', 'askuserquestion'];

function userDecisionTools() {
  const questionNames = ((client && client.questionTools) || []).map(tool => String(tool.name).toLowerCase());
  return new Set([...questionNames, ...QUESTION_TOOLS, ...PLAN_EXIT_TOOLS]);
}

// True for a tool that only reads or takes only text; a tool that changes something, and an unknown one, keeps its prompt.
// A shell call is judged by its command instead (checkTool).
function onlyReads(payload) {
  if (toolKind(payload.tool_name) === 'shell') return true;
  const name = payload.tool_name.toLowerCase();
  if (PASS_TOOLS.has(name) || READ_TOOLS.has(name) || OTHER_READING_TOOLS.has(name)) return true;
  // the todo tool under the Claude name PreToolUse sends for it
  if (name.startsWith('todo') && isTodoCall(payload.tool_input)) return true;
  return readOnly.isReadOnlyName(payload.tool_name);
}

// permissionRequest: Copilot is about to show its permission prompt. The call is approved (no prompt) only when it only
// reads (or is a shell call) and every guard is silent about it; anything else prints nothing, so the prompt stays (an ask-first command is refused by
// pre-tool with the ask hint anyway). A guard that fails or runs out of time is a refusal here too, never an approval.
// Without a readable tool name and input nothing is checked, so nothing is approved.
function permissionRequest(payload) {
  const hasToolInput = payload.tool_input !== undefined && payload.tool_input !== null;
  if (!isText(payload.tool_name) || !hasToolInput) return null;
  // the user's own decisions (a question, the approval of a plan) always stay with the user
  if (userDecisionTools().has(payload.tool_name.toLowerCase())) return null;
  // permissionRequest carries no mode: whether an allow lifts plan mode's own block on edits is unverified
  // (CLIENT-FACTS), so an edit keeps its prompt
  if (toolKind(payload.tool_name) === 'edit' || !onlyReads(payload)) return null;
  // a shell call pre-tool let through a moment ago was judged by the same guards
  if (wasAllowedByPreTool(payload)) {
    log(`permission-request: approved ${payload.tool_name} (checked by pre-tool)`);
    return { behavior: 'allow' };
  }
  if (checkTool(payload, false) !== null) return null;
  // the tool name only, never the input
  log(`permission-request: approved ${payload.tool_name}`);
  return { behavior: 'allow' };
}

// The note for a file post-edit-write.js did not check (no time left, or it did not answer), so the model checks it.
const uncheckedNote = (filePath, reason) => `hook post-edit-write: ${filePath} was not checked after the edit (${reason}): check it yourself`;

function postTool(payload) {
  if (toolKind(payload.tool_name) !== 'edit' || isViewCall(payload)) return null;
  const notes = [];
  for (const edit of editPayloads(payload.tool_input, payload.cwd, { includeDeleted: false })) {
    const filePath = edit.tool_input.file_path || edit.tool_input.notebook_path;
    // out of time: the rest of the files go unchecked (Copilot would kill the adapter and drop every note)
    if (timeLeftMs() <= 0) {
      logFailure(`post-tool: ${filePath} not checked, ${OUT_OF_TIME}`);
      notes.push(uncheckedNote(filePath, OUT_OF_TIME));
      continue;
    }
    const result = runGuard('post-edit-write.js', [], { cwd: payload.cwd, session_id: payload.session_id, ...edit }, payload.cwd);
    const answered = result.status === EXIT_BLOCK ? result.stderr.trim() : runner.contextOf(result);
    const text = answered || (isFailed(result) ? uncheckedNote(filePath, failureDetail(result)) : '');
    if (text) notes.push(text);
  }
  if (notes.length === 0) return null;
  const text = notes.join('\n');
  return { additionalContext: text, hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: text } };
}

// sweep.js in a process of its own that Copilot does not wait for (its output goes nowhere).
function startDetachedSweep(args) {
  try {
    const child = spawn(process.execPath, [path.join(GUARDS_DIR, 'sweep.js'), ...args], {
      stdio: 'ignore', detached: true, windowsHide: true, env: childEnvironment(),
      // not the project folder, which Windows could then not delete
      cwd: os.homedir(),
    });
    child.on('error', error => logFailure(`sweep ${args.join(' ')}: ${error.message}`));
    child.unref();
  } catch (error) {
    logFailure(`sweep ${args.join(' ')}: ${describeError(error)}`);
  }
}

// This PC's machine rules (install.ps1 writes rules/machine.md): Copilot loads only instructions/, so they come here.
function machineRules() {
  try {
    return fs.readFileSync(path.join(CONFIG_DIR, 'rules', 'machine.md'), 'utf8').replace(/^﻿/, '').trim();
  } catch {
    return '';
  }
}

// Whether Copilot loads an `applyTo: "**"` instructions file before any file is in context is not verified
// (CLIENT-FACTS), so the start note names the global rules file as required reading.
function globalRulesNote() {
  // a repo's own .github when the guards run from a repo's set-up (tools/repo-launcher/launch.cjs)
  const rulesRoot = process.env.TAILOR_AGENTS_REPO_CONFIG || CONFIG_DIR;
  const rulesPath = path.join(rulesRoot, 'instructions', GLOBAL_RULES_FILE).replaceAll('\\', '/');
  return `global rules: ${rulesPath} (read it now unless it is already in your context)`;
}

function sessionStart(payload) {
  const source = SOURCE_NAMES[payload.source] || payload.source || 'startup';
  const started = runGuard('session-start.js', [], { session_id: payload.session_id, cwd: payload.cwd, source }, payload.cwd);
  const failure = isFailed(started) ? `session-start failed (${failureDetail(started)}): ${REINSTALL_HINT}` : '';
  const startText = started.stdout.trim();
  // a plain run, not --report: only a plain run queues what it finds for the next prompt (--report prints it where nobody reads)
  if (source === 'startup') startDetachedSweep([]);
  // session-start.js prints the workflow line among its lines
  const parts = [failure, startText, globalRulesNote(), machineRules()].filter(Boolean);
  return parts.length > 0 ? { additionalContext: parts.join('\n') } : null;
}

// The file preCompact leaves for the session's next prompt (the compact note goes out with it).
function compactMarkerPath(sessionId) {
  const safeId = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  return path.join(paths.TEMP_DIR, `copilot-compacted-${safeId}`);
}

// preCompact: no preCompact answer is known to reach the model (CLIENT-FACTS), so a marker file carries client.json's
// compactNote to the session's next prompt, whose additionalContext reaches the model.
function preCompact(payload) {
  if (!paths) return null;
  paths.ensureTempDir();
  fs.writeFileSync(compactMarkerPath(payload.session_id), `${new Date().toISOString()}\n`);
  return null;
}

// True once after a compaction of this session: the marker is removed as it is read.
function takeCompactMarker(sessionId) {
  if (!paths) return false;
  try {
    fs.rmSync(compactMarkerPath(sessionId));
    return true;
  } catch {
    return false;
  }
}

function prompt(payload) {
  const compactNote = takeCompactMarker(payload.session_id) && client ? client.compactNote : '';
  const note = runGuard('user-prompt-submit.js', [], {
    session_id: payload.session_id, cwd: payload.cwd, permission_mode: DEFAULT_MODE, prompt: payload.prompt,
  }, payload.cwd).stdout.trim();
  const text = [compactNote, note].filter(Boolean).join('\n');
  return text ? { additionalContext: text } : null;
}

// The tail of Copilot's events.jsonl as parsed events; partial and non-JSON lines are skipped.
function readEvents(eventsPath) {
  const descriptor = fs.openSync(eventsPath, 'r');
  try {
    const size = fs.fstatSync(descriptor).size;
    const start = Math.max(0, size - EVENTS_TAIL_BYTES);
    const buffer = Buffer.alloc(size - start);
    fs.readSync(descriptor, buffer, 0, buffer.length, start);
    const lines = buffer.toString('utf8').split(/\r?\n/);
    if (start > 0) lines.shift();
    return lines.flatMap(line => {
      try {
        const event = JSON.parse(line);
        return event && typeof event === 'object' ? [event] : [];
      } catch {
        return [];
      }
    });
  } finally {
    fs.closeSync(descriptor);
  }
}

// Copilot's session events as the transcript lines stop.js reads (Claude's shape): user.message -> a user text,
// assistant.message -> its text and its tool calls (toolRequests: name, arguments) as tool_use blocks.
export function transcriptFromEvents(events) {
  const lines = [];
  for (const event of events) {
    const data = event && event.data && typeof event.data === 'object' ? event.data : {};
    if (event.type === 'user.message') {
      lines.push({ type: 'user', message: { content: [{ type: 'text', text: String(data.content ?? '') }] } });
    } else if (event.type === 'assistant.message') {
      const blocks = [];
      if (isText(data.content)) blocks.push({ type: 'text', text: data.content });
      for (const request of Array.isArray(data.toolRequests) ? data.toolRequests : []) {
        if (request && isText(request.name)) blocks.push({ type: 'tool_use', name: request.name, input: request.arguments ?? {} });
      }
      if (blocks.length > 0) lines.push({ type: 'assistant', message: { content: blocks } });
    }
  }
  return lines.slice(-MAX_TRANSCRIPT_ENTRIES);
}

// Without a readable transcript stop.js cannot tell whether the turn ended with a question: a turn that ends with one
// makes it skip the wip and uncommitted checks, so only the attribution check runs (the safe side: no false block
// while the user is being asked).
const UNREADABLE_TRANSCRIPT = [
  { type: 'user', message: { content: [{ type: 'text', text: '(transcript unreadable)' }] } },
  { type: 'assistant', message: { content: [{ type: 'text', text: 'transcript unreadable: attribution check only?' }] } },
];

function transcriptLines(eventsPath) {
  try {
    const lines = transcriptFromEvents(readEvents(eventsPath));
    if (lines.some(line => line.type === 'assistant')) return lines;
  } catch (error) {
    return unreadableTranscript(eventsPath, error.message);
  }
  return unreadableTranscript(eventsPath);
}

// The stand-in turn is used silently by nobody: every use leaves one hooks.log line.
function unreadableTranscript(eventsPath, reason = '') {
  log(`stop: transcript unreadable or empty (${eventsPath}${reason ? `: ${reason}` : ''}): using a closing-question stand-in, so the wip and uncommitted checks are skipped`);
  return UNREADABLE_TRANSCRIPT;
}

function stop(payload) {
  if (!paths) return null;
  paths.ensureTempDir();
  const safeId = String(payload.session_id).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  // the process id keeps two stop hooks of one session from writing one file
  const transcriptPath = path.join(paths.TEMP_DIR, `copilot-transcript-${safeId}-${process.pid}.jsonl`);
  try {
    const lines = isText(payload.transcript_path) ? transcriptLines(payload.transcript_path) : unreadableTranscript('no transcript_path');
    fs.writeFileSync(transcriptPath, `${lines.map(line => JSON.stringify(line)).join('\n')}\n`);
    const result = runGuard('stop.js', [], {
      session_id: payload.session_id, cwd: payload.cwd, stop_hook_active: payload.stop_hook_active, transcript_path: transcriptPath,
    }, payload.cwd);
    const refusal = result.status === EXIT_BLOCK ? result.stderr.trim() : '';
    return refusal ? { decision: 'block', reason: refusal } : null;
  } finally {
    fs.rmSync(transcriptPath, { force: true });
  }
}

function sessionEnd(payload) {
  // a session compacted and ended before another prompt leaves no marker for a later session
  try { fs.rmSync(compactMarkerPath(payload.session_id), { force: true }); } catch { /* no temp folder known: nothing to remove */ }
  // the session's remembered shell calls are of no use any more
  try { if (paths) fs.rmSync(allowedCallsPath(payload.session_id), { force: true }); } catch { /* nothing to remove */ }
  // nobody reads the sweep's output (as at the startup), so Copilot does not wait for it
  startDetachedSweep([]);
  return null;
}

// The events both hook copies run in full: a skipped guard would be a hole.
const GUARD_EVENTS = new Set(['pre-tool', 'permission-request']);
// how long the first copy's claim holds the second one off; the same payload later is a new event
const COPY_CLAIM_TTL_MS = 10000;

// True when the other copy of this hook claimed this very call moments ago. The claim is a file created exclusively in
// the client's temp folder, under a name sweep.js deletes once it is old. Any failure runs the hook.
function isSecondCopy(eventName, rawInput) {
  if (!paths || GUARD_EVENTS.has(eventName)) return false;
  try {
    paths.ensureTempDir();
    const hash = crypto.createHash('sha256').update(`${eventName}\n${rawInput}`).digest('hex');
    const claimPath = path.join(paths.TEMP_DIR, `copilot-allowed-claim-${hash}.json`);
    try {
      fs.writeFileSync(claimPath, '', { flag: 'wx' });
      return false;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    if (Date.now() - fs.statSync(claimPath).mtimeMs < COPY_CLAIM_TTL_MS) return true;
    fs.rmSync(claimPath, { force: true });
    fs.writeFileSync(claimPath, '', { flag: 'wx' });
    return false;
  } catch {
    return false;
  }
}

const HANDLERS = { 'pre-tool': preTool, 'permission-request': permissionRequest, 'post-tool': postTool, 'session-start': sessionStart,
  prompt, 'pre-compact': preCompact, stop, 'session-end': sessionEnd };

// The answer for one event: the object to print on stdout, or null. Throws for an unknown event. `startedAt` is when
// Copilot started the hook (Date.now() milliseconds): the event's deadline counts from there.
export function handleEvent(eventName, rawPayload, startedAt = Date.now()) {
  const handler = HANDLERS[eventName];
  if (!handler) throw new Error(`unknown event ${eventName}; known: ${Object.keys(HANDLERS).join(', ')}`);
  if (loadError) throw loadError;
  eventDeadline = startedAt + EVENT_TIMEOUT_SEC[eventName] * 1000 - DEADLINE_MARGIN_MS;
  return handler(normalizePayload(rawPayload));
}

function main() {
  const eventName = process.argv[2];
  const startedAt = Date.now() - process.uptime() * 1000;
  let answer = null;
  try {
    const text = fs.readFileSync(0, 'utf8').replace(/^﻿/, '');
    if (isSecondCopy(eventName, text)) return;
    answer = handleEvent(eventName, text.trim() === '' ? {} : JSON.parse(text), startedAt);
  } catch (error) {
    logFailure(`${eventName}: ${describeError(error)}`);
    // a tool call the guards could not check does not run
    if (eventName === 'pre-tool') answer = deny(`copilot-adapter failed: ${error && error.message ? error.message : String(error)}`);
  }
  if (answer) fs.writeSync(1, JSON.stringify(answer));
  process.exitCode = 0;
}

// Real paths on both sides, in any letter case: Node resolves the started file to its real path, so in a config folder
// reached through a junction or symlink the typed path differs, and no guard would run. A path that cannot be resolved
// counts as started, so the guards run rather than stay silent.
function isStartedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(import.meta.url)).toLowerCase() === fs.realpathSync(process.argv[1]).toLowerCase();
  } catch {
    return true;
  }
}

if (isStartedDirectly()) main();
