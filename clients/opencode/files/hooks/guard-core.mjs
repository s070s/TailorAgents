// The logic of plugins/guards.js. Kept out of plugins/ so the plugin file stays a thin wrapper; tests import this module
// directly.
//
// OpenCode 2 has no hook processes. It runs this plugin inside its own process, and the plugin hands each event to the
// guard scripts in hooks/cc/ (the decision code Claude Code's hooks use, unchanged): it sends the JSON payload those
// hooks read on stdin, and turns their answer into what OpenCode understands:
//   exit code 2 + stderr message          -> throw an Error from the tool "execute.before" hook (the model gets it as
//                                            the tool's error)
//   {"permissionDecision": "deny", ...}   -> the same
//   {"permissionDecision": "ask", ...}    -> the permission "evaluate" hook of the same tool call raises its effect to
//                                            "ask", so OpenCode shows its own permission dialog with the reason
//   stdout text                           -> session start: system prompt; prompt note: a text part on its user message
// Scripts run as asynchronous child processes, so a slow script never blocks OpenCode's event loop.
// A shell, edit or read guard (the read guard also checks MCP tools) that times out, crashes, throws inside the plugin
// or cannot start refuses the call (a
// missing node alone is let through, with a note in every model request, and OpenCode's own asks then stay dialogs);
// every other internal failure fails open
// (logged to the hooks.log of the client's temp folder), as the Claude hooks do. A missing or invalid hooks/cc/client.json refuses every tool call,
// since no guard could run at all.
// The temp folder, the config dir variable and the script timeouts come from hooks/cc/client.json, through the
// guard scripts' own modules.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
// A missing or invalid hooks/cc/client.json throws here; createGuards then refuses every tool call with the reason
// (see inactiveGuards) instead of the plugin failing to load, which would leave OpenCode without any guard and no note.
let client = null;
let paths = null;
// the patch parser every client shares (hooks/cc/patch.js); a missing file turns the guards off visibly, as client.json does
let patch = null;
// the quick sweep's throttle (hooks/cc/quick-sweep.js), claimed in this process: no shell call starts a sweep process
let quickSweep = null;
let clientError = null;
try {
  client = require('./cc/client.js');
  paths = require('./cc/paths.js');
  patch = require('./cc/patch.js');
  quickSweep = require('./cc/quick-sweep.js');
} catch (error) {
  clientError = error;
}

const EXIT_BLOCK = 2;
// null without client.json, which names the temp folder: nothing is logged then
const TEMP_DIR = paths && paths.TEMP_DIR;
const LOG_FILE = paths && paths.LOG_FILE;
const KILL_MARGIN_MS = 1000;
const SECOND_MS = 1000;
const PLAN_AGENT = 'plan';
// the child scripts read this to find pc-profile.json, projects/<slug>/memory/wip.md and so on
const CONFIG_DIR_ENV = client && client.configDirEnv;
// Tests only: "powershell" or "bash" replaces the dialect the config files give.
const DIALECT_ENV = 'OPENCODE_GUARDS_DIALECT';
// The config files OpenCode reads in one folder, in the order it applies them: opencode.jsonc after opencode.json, so
// it wins when a folder holds both (probe 2.3.0, docs/OPENCODE-FACTS.md section 11, "Config order").
const CONFIG_FILE_NAMES = ['opencode.json', 'opencode.jsonc'];
const PROJECT_CONFIG_FOLDER = '.opencode';
// OPENCODE_CONFIG names a config file of its own, read after the config dir's.
const CUSTOM_CONFIG_ENV = 'OPENCODE_CONFIG';
// OPENCODE_CONFIG_DIR names a config folder that takes the config dir's place (docs/OPENCODE-FACTS.md section 11,
// "Config order").
const CUSTOM_CONFIG_DIR_ENV = 'OPENCODE_CONFIG_DIR';
// The system config folder, read last: %ProgramData%\opencode on Windows, /etc/opencode on Linux, the Application
// Support folder on macOS (read from the 2.3.0 binary; the Windows one is probed, section 11).
const SYSTEM_CONFIG_FOLDER_NAME = 'opencode';
// The program of a configured shell: a quoted path, a path up to its .exe (it may hold spaces), or the first word.
const SHELL_PROGRAM = /^"([^"]+)"|^'([^']+)'|^(.+?\.exe)(?=\s|$)|^(\S+)/i;
// The shells pre-bash reads, by program name (no extension): Git Bash and sh as Bash, pwsh and Windows PowerShell.
const SHELL_DIALECTS = new Map([['bash', 'Bash'], ['sh', 'Bash'], ['pwsh', 'PowerShell'], ['powershell', 'PowerShell']]);
export const OTHER_SHELL_REFUSAL = 'hook guard: this shell\'s syntax is not checked (the configured shell is neither Git Bash '
  + 'nor pwsh), so the command was not run. Use: set shell to Git Bash or pwsh in opencode.json';
// The guard dialects a command is checked in when the shell tool's program is unknown.
const BOTH_DIALECTS = ['PowerShell', 'Bash'];
const SHELL_TOOL = 'shell';
// OpenCode's own subagents and this repo's: they get no session-start text, prompt note or stop check. A session whose
// parent the plugin saw (session.created) is a subagent's whatever its agent; this list covers the sessions created
// before the plugin started.
const SUBAGENT_NAMES = new Set(['searcher', 'implementer', 'reviewer', 'researcher', 'planner', 'writer', 'media-maker', 'tester', 'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst',
  'general', 'explore']);
// Hidden agents OpenCode runs for its own bookkeeping (session titles, summaries, compaction).
const INTERNAL_AGENTS = new Set(['title', 'summary', 'compaction']);
// How far up a chain of parent sessions the plan mode is looked for (a subagent's subagent, ...).
const MAX_PARENT_DEPTH = 10;
const EDIT_TOOLS = new Set(['edit', 'write', 'patch']);
// The permission action of the edit tools (it covers edit, write and patch: docs/OPENCODE-FACTS.md section 3).
const EDIT_PERMISSION = 'edit';
// The read-only file tools, as the tool names pre-read.js knows; their input goes to it as it is but for the drive form
// of `path` (readInput; only read's `path` is recorded in docs/OPENCODE-FACTS.md section 6, so pre-read checks every
// text field).
const READ_TOOLS = new Map([['read', 'Read'], ['glob', 'Glob'], ['grep', 'Grep'], ['list', 'List']]);
// OpenCode's built-in tools that touch no file by path (docs/OPENCODE-FACTS.md section 9), so no guard runs for them.
// Every other tool (an MCP server's <server>_<tool>, another plugin's) has its input checked by pre-read.js, so a
// browser's file:///, say, cannot read another client's folders or a secret file.
const UNGUARDED_TOOLS = new Set(['question', 'skill', 'subagent', 'webfetch', 'websearch',
  'todowrite', 'todoread', 'invalid']);
// Of an MCP tool's input only what may name a file goes to pre-read.js: the fields whose key names a path, texts that are
// wholly an absolute path, a ~/ path or a file: URL, and the fields that hold code or a command, which may read one.
const PATH_KEY = /path|file|dir|folder|cwd|uri|url|src|source|dest|target|root|location/i;
const WHOLE_PATH = /^(?:[A-Za-z]:[\\/]|[\\/]|~[\\/]|file:)/i;
// a file's content below a key such as `files` is no path
const CONTENT_KEY = /^(?:content|contents|text|body|message|data)$/i;
const CODE_KEY = /^(?:code|script|function|expression|command|cmd)$/i;
const REPOSITORY_KEYS = ['owner', 'repo'];
// nested input deeper than this is not a tool's input shape (pre-read.js keeps the same limit)
const MAX_INPUT_DEPTH = 8;
// reads the files of `images` and writes the one of `path` (the published @opencode/core 2.3.0, image-generate)
const IMAGE_TOOL = 'experimental_image_generate';
const WEB_ADDRESS = /^https?:\/\//i;
// Tools that run code no guard reads: execute (Code Mode) runs a script whose own tool calls are not recorded to fire
// execute.before (docs/OPENCODE-FACTS.md section 11, "Code Mode"), so it is refused. The 2.3.0 source runs
// execute.before for nested calls too (read by audit 4), but no live Code Mode run has shown it, so the refusal stays
// until a probe does.
const CODE_TOOLS = new Set(['execute']);
export const CODE_TOOL_REFUSAL = 'hook guard: this tool runs code that no guard can check, so it was not run. Use: the shell '
  + 'tool for commands and the edit, write or patch tools for edits. An MCP server this PC added itself offers its tools '
  + 'directly with "codemode": false in its mcp.servers entry';
export const UNREADABLE_EDIT = 'hook guard: this edit names no file path the guard can read (no path, or a patch without a '
  + '"*** Add/Update/Delete File:" line), so it was not run. Use: name the file in path, or write the patch with one such '
  + 'header line per file';
// The spellings of a drive OpenCode maps to X:/ on Windows before it opens a path: /x/, /x:/, /cygdrive/x/ and /mnt/x/
// (read from the published @opencode/util 2.3.0, FSUtil.windowsPath; not probed).
const DRIVE_FORM = /^\/(?:([a-zA-Z]):(?:[\\/]|$)|(?:cygdrive\/|mnt\/)?([a-zA-Z])(?:\/|$))/;
// The key of the prompt note in a user message's stored metadata (never shown in the chat).
export const NOTE_METADATA_KEY = 'opencodeGuardsNote';
const MAX_TRANSCRIPT_ENTRIES = 40;
// OpenCode read changed config files again and applied them (docs/OPENCODE-FACTS.md section 1).
const CONFIG_UPDATED_EVENT = 'config.updated';
// The events that end a session's turn (docs/OPENCODE-FACTS.md section 9).
const TURN_END_EVENT = /^session\.execution\.(?:succeeded|failed|interrupted)$/;
const GUARDS_INACTIVE_NOTE = 'guards inactive: node was not found on PATH, so none of the guard scripts (shell, edit, stop checks) ran; '
  + 'install Node.js (mise use -g node@lts) and restart OpenCode';
// What the model can do about a guard that did not answer: after a time-out run the call again, else tell the user.
const RETRY_HINT = 'Use: run the call again; if it repeats, split the call';
const REINSTALL_HINT = 'Use: tell the user (a guard script is missing or broken: install.ps1 -Clients opencode reinstalls it)';
const INTERNAL_ERROR_HINT = 'Use: run the call again; if it repeats, tell the user';
const PLAN_HINT = 'Use: describe the change in the plan; it runs after the plan is approved';
const ASK_SKIPPED_NOTICE = 'guards: this command needed your confirmation, but OpenCode showed no question for it, so it ran '
  + 'unasked. Tell the user. Ask-first commands are refused until OpenCode restarts.';
const ASK_SKIPPED_REFUSAL = 'OpenCode showed no question for an earlier one, so it was not run. Use: tell the user, who can run it';
// pre-bash's note on Claude Code's Bypass permissions mode, which OpenCode does not have (the Copilot and Codex adapters
// drop it too)
const CONFIRMATION_SUFFIX = / \(skipped in Bypass permissions mode\)$/;
// The pauses before a lost event stream is opened again, doubling from the first to the last.
const FIRST_RESUBSCRIBE_PAUSE_MS = 500;
const LAST_RESUBSCRIBE_PAUSE_MS = 60000;
// The longest wait for OpenCode's session lookup; a lookup that takes longer counts as failed (no parent).
const SESSION_LOOKUP_TIMEOUT_MS = 2000;

// Milliseconds a guard script may run: client.json hookBudgetsMs, the time budgets hooks/cc/lib.js keeps to.
const HOOK_TIMEOUTS_MS = client ? client.hookBudgetsMs : {};

function log(message) {
  if (!LOG_FILE) return;
  try {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} opencode-guards: ${message}\n`);
  } catch {
    // logging must never break a call
  }
}

// session-start.js counts the lines marked "error:" and names them at the next start
const logFailure = message => log(`error: ${message}`);

// a missing node has its own note, so its lines carry no error mark
const logSpawnFailure = (key, error) => (error.code === 'ENOENT' ? log : logFailure)(`${key}: ${error.message}`);

function describeError(error) {
  return error && error.stack ? error.stack.split('\n').slice(0, 2).join(' | ') : String(error);
}

// The first line of a script's stderr that says what happened (node prints the failing source line first).
function failureDetail(stderr) {
  const lines = String(stderr || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return lines.find(line => /^[A-Za-z]*Error\b/.test(line)) || lines[0] || 'no output';
}

// True for a script that neither allowed (0) nor refused (2); a missing node has its own note.
const isFailed = result => result.status !== 0 && result.status !== EXIT_BLOCK && result.spawnError !== 'ENOENT';

// OpenCode runs plugins inside its own executable (opencode-cli.exe), so process.execPath is not node there.
function nodeExecutable() {
  return /^node(\.exe)?$/i.test(path.basename(process.execPath)) ? process.execPath : 'node';
}

// Runs one guard script without blocking; resolves { status, stdout, stderr } (and spawnError, a code such as ENOENT, when
// it could not start). A script that cannot start or outlasts its timeout counts as status -1; the child is killed.
export function runGuardScript(configDir, scriptName, args, payload, options = {}) {
  const key = [scriptName, ...args].join(' ');
  const timeout = options.timeoutMs || (HOOK_TIMEOUTS_MS[key] || 10 * SECOND_MS) + KILL_MARGIN_MS;
  const scriptPath = path.join(configDir, 'hooks', 'cc', scriptName);
  // a missing folder would make the spawn fail like a missing node does
  const cwd = options.cwd && fs.existsSync(options.cwd) ? options.cwd : undefined;
  return new Promise(resolve => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer = null;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, ...result });
    };
    let child;
    try {
      child = spawn(options.nodeCommand || nodeExecutable(), [scriptPath, ...args], {
        cwd,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, [CONFIG_DIR_ENV]: configDir, ...(options.extraEnv || {}) },
      });
    } catch (error) {
      logSpawnFailure(key, error);
      finish({ status: -1, spawnError: error.code || 'ERROR' });
      return;
    }
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      logSpawnFailure(key, error);
      finish({ status: -1, spawnError: error.code || 'ERROR' });
    });
    child.on('close', code => {
      const status = code === null ? -1 : code;
      if (!settled && status !== 0 && status !== EXIT_BLOCK) logFailure(`${key}: exit ${status}: ${failureDetail(stderr)}`);
      finish({ status });
    });
    timer = setTimeout(() => {
      logFailure(`${key}: no answer in ${timeout} ms, killed`);
      child.kill();
      finish({ status: -1, timedOut: true });
    }, timeout);
    // a script that exits without reading its input must not raise EPIPE
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

// sweep.js in a process of its own that OpenCode does not wait for, its output going nowhere: a plain run at the start
// (only a plain run queues what it finds for the next prompt; --report prints it), --orphans for the quick sweep.
// Failures only go to the log, and the callback hears about a start failure.
export function startDetachedSweep(configDir, onSpawnError = () => {}, nodeCommand = null, args = []) {
  try {
    const child = spawn(nodeCommand || nodeExecutable(), [path.join(configDir, 'hooks', 'cc', 'sweep.js'), ...args], {
      stdio: 'ignore',
      detached: true,
      windowsHide: true,
      env: { ...process.env, [CONFIG_DIR_ENV]: configDir },
      // not the project folder, which Windows could then not delete
      cwd: os.homedir(),
    });
    child.on('error', error => {
      logSpawnFailure(`sweep ${args.join(' ')}`, error);
      onSpawnError(error.code || 'ERROR');
    });
    child.unref();
  } catch (error) {
    logFailure(`sweep ${args.join(' ')}: ${error}`);
  }
}

// The refusal in a script's answer, or null: exit code 2 with its stderr message, or a deny decision on stdout.
export function refusalOf(result) {
  if (result.status === EXIT_BLOCK) return result.stderr.trim() || 'blocked by a guard script';
  const decision = permissionDecisionOf(result);
  if (decision && decision.permissionDecision === 'deny') return decision.permissionDecisionReason || 'denied by a guard script';
  return null;
}

function isUnreadable(stdout) {
  if (String(stdout || '').trim() === '') return false;
  try {
    JSON.parse(stdout);
    return false;
  } catch {
    return true;
  }
}

// The refusal for a refusing guard (shell, edit, read) that did not answer: it timed out, crashed or could not start.
// Only a missing node (ENOENT) is let through, with the guards-inactive note of every model request.
export function failureOf(scriptName, result) {
  // a guard that printed something that is no JSON: its decision is unknown
  if (result.status === 0 && isUnreadable(result.stdout)) {
    return `hook ${scriptName.replace(/\.js$/, '')}: did not answer (its output cannot be read), so the call was not run. ${REINSTALL_HINT}`;
  }
  if (result.status === 0 || result.status === EXIT_BLOCK || result.spawnError === 'ENOENT') return null;
  const why = result.timedOut ? 'timed out' : result.spawnError || `exit ${result.status}`;
  // a guard that ran out of time is no broken install: the call can be tried again
  const hint = result.timedOut ? RETRY_HINT : REINSTALL_HINT;
  return `hook ${scriptName.replace(/\.js$/, '')}: did not answer (${why}), so the call was not run. ${hint}`;
}

// The confirmation a script asks for ("ask" decision), or null.
function askOf(result) {
  const decision = permissionDecisionOf(result);
  if (decision && decision.permissionDecision === 'ask') return decision.permissionDecisionReason || 'needs your confirmation';
  return null;
}

function permissionDecisionOf(result) {
  if (result.status !== 0 || result.stdout.trim() === '') return null;
  try {
    const decision = JSON.parse(result.stdout).hookSpecificOutput;
    return decision && typeof decision === 'object' ? decision : null;
  } catch {
    // plain text answers are context, not decisions
    return null;
  }
}

// Text a script wants the model to see: additionalContext of a JSON answer, else nothing.
export function contextOf(result) {
  const decision = permissionDecisionOf(result);
  return decision && typeof decision.additionalContext === 'string' ? decision.additionalContext : '';
}

// A path with its drive as X:/ (DRIVE_FORM), on Windows only: elsewhere /c/x is a folder of its own.
function withDrive(filePath, platform = process.platform) {
  if (platform !== 'win32') return filePath;
  return filePath.replace(DRIVE_FORM, (match, colonDrive, drive) => `${(colonDrive || drive).toUpperCase()}:/`);
}

// A path as OpenCode's file tools and the shell's workdir open it (read from the published @opencode/core 2.3.0,
// FileAccess.resolvePath): the drive forms mapped, ~ and ~/ (on Windows ~\ too) as the home folder, and a relative path
// from the project folder, not from OpenCode's own process folder.
export function resolveFrom(directory, filePath, platform = process.platform) {
  if (typeof filePath !== 'string' || filePath === '') return filePath;
  const { join, resolve } = platform === 'win32' ? path.win32 : path.posix;
  const named = withDrive(filePath, platform);
  const inHome = named === '~' || named.startsWith('~/') || (platform === 'win32' && named.startsWith('~\\'));
  const expanded = inHome ? join(os.homedir(), named.slice(2)) : named;
  return directory ? resolve(directory, expanded) : expanded;
}

// A read tool's input with its path's drive form mapped; pre-read.js expands ~ and relative paths itself.
function readInput(input) {
  return typeof input.path === 'string' ? { ...input, path: withDrive(input.path) } : input;
}

// A path in the form two names of one file share: its existing part with junctions and 8.3 short names resolved, in
// lower case on Windows (where case does not tell files apart).
function comparablePath(filePath) {
  let existing = path.resolve(filePath);
  const missingParts = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    missingParts.unshift(path.basename(existing));
    existing = parent;
  }
  let real = existing;
  try {
    real = fs.realpathSync.native(existing);
  } catch {
    // an unreadable folder keeps its resolved name
  }
  const full = path.join(real, ...missingParts);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

// The key of one tool call: ids are unique within a session at most.
const callKey = (sessionID, callId) => JSON.stringify([sessionID, callId]);

// True when both texts name the same folder.
function isSameFolder(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' || first === '' || second === '') return false;
  return comparablePath(first) === comparablePath(second);
}

// True for a file inside this client's own temp folder (scratch files, probe scripts).
function isInTempFolder(filePath) {
  if (!TEMP_DIR || typeof filePath !== 'string' || filePath === '') return false;
  return comparablePath(filePath).startsWith(comparablePath(TEMP_DIR) + path.sep);
}

// The promise's value, or a rejection with `message` when it has not settled within `timeoutMs`.
function withTimeout(promise, timeoutMs, message) {
  let timer = null;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

// The file an edit or write call names: `path` in OpenCode 2 (`filePath` was OpenCode 1's name).
function targetOf(input) {
  return typeof input.path === 'string' ? input.path : input.filePath;
}

// Claude-hook payloads (tool_name, tool_input) for one OpenCode edit-type tool call; one per file (a patch that moves a
// file also yields one for the target; includeDeleted = false leaves a patch's deleted files out). The patch text is
// read from any field hooks/cc/patch.js knows (patchText, patch, ...).
export function editPayloads(tool, input, directory, options = {}) {
  if (!input || typeof input !== 'object') return [];
  if (tool === 'edit') {
    const toolInput = { file_path: resolveFrom(directory, targetOf(input)), old_string: input.oldString, new_string: input.newString };
    // the guard works out the resulting text: every place changes with replaceAll
    if (input.replaceAll === true) toolInput.replace_all = true;
    return [{ tool_name: 'Edit', tool_input: toolInput }];
  }
  if (tool === 'write') return [{ tool_name: 'Write', tool_input: { file_path: resolveFrom(directory, targetOf(input)), content: input.content } }];
  if (tool === 'patch') {
    const patchText = patch.patchTextOf(input);
    return patchText === null ? [] : patch.editPayloads(patchText, directory, { ...options, resolve: resolveFrom });
  }
  return [];
}

const namesFile = payload => typeof payload.tool_input.file_path === 'string' && payload.tool_input.file_path !== '';

// The ask for a patch that deletes a file (the shell's rm and Remove-Item need the user's confirmation, so this does
// too), or null.
function patchDeletionAsk(input, directory) {
  const patchText = patch.patchTextOf(input);
  const deleted = patchText === null ? [] : patch.parsePatch(patchText).filter(file => file.action === 'Delete');
  if (deleted.length === 0) return null;
  const targets = deleted.map(file => resolveFrom(directory, file.filePath)).join(', ');
  return `hook pre-edit-write: deleting ${targets} needs the user's confirmation`;
}

// The transcript file stop.js reads, in the shape Claude Code writes: one JSON object per line. Entries are what the
// plugin saw of the session: { role: 'user', text } for a prompt, { role: 'assistant', text } for a finished text block,
// { role: 'assistant', tool, input } for a tool call.
export function buildTranscript(entries) {
  const lines = [];
  for (const entry of (Array.isArray(entries) ? entries : []).slice(-MAX_TRANSCRIPT_ENTRIES)) {
    if (!entry || (entry.role !== 'user' && entry.role !== 'assistant')) continue;
    const block = entry.tool
      ? { type: 'tool_use', name: entry.tool, input: entry.input || {} }
      : { type: 'text', text: String(entry.text || '') };
    lines.push(JSON.stringify({ type: entry.role, message: { content: [block] } }));
  }
  return lines.join('\n') + '\n';
}

// OpenCode's agent as the permission mode the guard scripts know: the plan agent is read-only (they refuse the ask-first
// commands); every other agent is "default" (they answer "ask", which becomes OpenCode's own permission dialog).
export function modeForAgent(agentName) {
  return agentName === PLAN_AGENT ? 'plan' : 'default';
}

// True for an agent the user talks to (build, plan, a custom primary): the session-level guards run only for these.
export function isUserFacingAgent(agentName) {
  return typeof agentName === 'string' && !SUBAGENT_NAMES.has(agentName) && !INTERNAL_AGENTS.has(agentName);
}

// True for a tool whose input pre-read.js checks: the read tools and every tool OpenCode does not ship (MCP tools).
function isCheckedByPreRead(tool) {
  return READ_TOOLS.has(tool) || (typeof tool === 'string' && tool !== SHELL_TOOL && !EDIT_TOOLS.has(tool) && !UNGUARDED_TOOLS.has(tool)
    && !CODE_TOOLS.has(tool));
}

// The texts of a value that may name a file: all of them under a path-like key, else only those that are wholly a path.
function pathTexts(value, underPathKey, depth, found) {
  if (typeof value === 'string') {
    if (underPathKey || WHOLE_PATH.test(value.trim())) found.push(value);
  } else if (value && typeof value === 'object' && depth < MAX_INPUT_DEPTH) {
    for (const [key, item] of Object.entries(value)) {
      const isPath = !CONTENT_KEY.test(key) && (underPathKey || (!Array.isArray(value) && PATH_KEY.test(key)));
      pathTexts(item, isPath, depth + 1, found);
    }
  }
  return found;
}

// The part of an MCP tool's input pre-read.js checks: its path-like fields, its code and commands, and the texts that are
// wholly a path, so free text (an issue body that mentions another client's folder) is no read. A top-level text keeps
// its field, so pre-read still sees a `path` or `cwd` folder and a `command`; owner and repo stay, by which it knows a
// path inside a remote repository.
export function pathLikeInput(input) {
  const kept = {};
  for (const [key, value] of Object.entries(input)) {
    const texts = pathTexts(value, PATH_KEY.test(key) || CODE_KEY.test(key), 0, []);
    if (texts.length === 0) continue;
    kept[key] = typeof value === 'string' ? value : texts;
  }
  for (const key of REPOSITORY_KEYS) if (typeof input[key] === 'string') kept[key] = input[key];
  return kept;
}

// Environment for every command the shell tool runs: <configDir>/env.json (the repo's env section), nothing else.
export function readShellEnv(configDir, onBroken = () => {}) {
  const file = path.join(configDir, 'env.json');
  try {
    // comments and trailing commas are fine, as in opencode.json
    const parsed = parseJsonc(fs.readFileSync(file, 'utf8'));
    const entries = Object.entries(parsed).filter(([, value]) => typeof value === 'string');
    return Object.fromEntries(entries);
  } catch (error) {
    if (error.code !== 'ENOENT') onBroken(file, error);
    return {};
  }
}

// A JSON or JSONC text as data: comments outside strings are dropped first, then trailing commas (in two passes, so a
// comma that only a comment separates from its } or ] goes too).
export function parseJsonc(text) {
  return JSON.parse(withoutTrailingCommas(withoutComments(String(text).replace(/^﻿/, ''))));
}

// The text with its // and /* */ comments outside strings dropped (a block comment becomes a space).
function withoutComments(source) {
  let plain = '';
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    const next = source[index + 1];
    if (character === '"') {
      const end = stringEnd(source, index);
      plain += source.slice(index, end);
      index = end;
    } else if (character === '/' && next === '/') {
      while (index < source.length && source[index] !== '\n') index += 1;
    } else if (character === '/' && next === '*') {
      const end = source.indexOf('*/', index + 2);
      index = end === -1 ? source.length : end + 2;
      plain += ' ';
    } else {
      plain += character;
      index += 1;
    }
  }
  return plain;
}

// The text without each comma outside a string that only whitespace separates from a } or ].
function withoutTrailingCommas(source) {
  let plain = '';
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === '"') {
      const end = stringEnd(source, index);
      plain += source.slice(index, end);
      index = end;
      continue;
    }
    if (character !== ',' || !/^\s*[}\]]/.test(source.slice(index + 1))) plain += character;
    index += 1;
  }
  return plain;
}

// The index just past the JSON string that starts at `start` (its closing quote included).
function stringEnd(source, start) {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') index += 2;
    else if (source[index] === '"') return index + 1;
    else index += 1;
  }
  return source.length;
}

// The folders from the drive root down to `directory`: OpenCode searches them all for project config, past a git root.
function projectFolders(directory) {
  const folders = [path.resolve(directory)];
  while (path.dirname(folders[0]) !== folders[0]) folders.unshift(path.dirname(folders[0]));
  return folders;
}

// The system config folder (see SYSTEM_CONFIG_FOLDER_NAME).
function systemConfigFolder(platform = process.platform) {
  if (platform === 'darwin') return path.posix.join('/Library/Application Support', SYSTEM_CONFIG_FOLDER_NAME);
  if (platform === 'win32') return path.join(process.env.ProgramData || 'C:\\ProgramData', SYSTEM_CONFIG_FOLDER_NAME);
  return path.posix.join('/etc', SYSTEM_CONFIG_FOLDER_NAME);
}

// The config files OpenCode reads, in its order (docs/OPENCODE-FACTS.md section 11, "Config order"; the last one wins):
// the config dir's (OPENCODE_CONFIG_DIR replaces it), OPENCODE_CONFIG, the project's from the drive root down to the
// project folder, then their .opencode/ files, then the system config. The config dirs and the system dir keep their own
// place in the order: the search upwards leaves them out.
export function configFiles(configDir, directory) {
  const inFolder = folder => CONFIG_FILE_NAMES.map(name => path.join(folder, name));
  const files = [...inFolder(process.env[CUSTOM_CONFIG_DIR_ENV] || configDir)];
  if (process.env[CUSTOM_CONFIG_ENV]) files.push(process.env[CUSTOM_CONFIG_ENV]);
  if (directory) {
    const ownDirs = [configDir, process.env[CUSTOM_CONFIG_DIR_ENV], systemConfigFolder()].filter(Boolean).map(folder => path.resolve(folder).toLowerCase());
    const folders = projectFolders(directory);
    const searched = [...folders, ...folders.map(folder => path.join(folder, PROJECT_CONFIG_FOLDER))];
    files.push(...searched.filter(folder => !ownDirs.includes(folder.toLowerCase())).flatMap(inFolder));
  }
  files.push(...inFolder(systemConfigFolder()));
  return files;
}

// The `shell` key the config files set, the last one winning; null when none sets it. Throws when an existing file
// cannot be read or parsed: the shell it may set is unknown, and the other files' shell must not stand in for it.
export function configuredShell(configDir, directory) {
  return shellOfFiles(configFiles(configDir, directory));
}

// The guard dialect of the shell tool as { dialect, unsupported }: unsupported means a shell no guard reads may run the
// commands.
export function configuredDialect(configDir, directory) {
  const dialect = shellDialectOf(configuredShell(configDir, directory));
  return { dialect, unsupported: dialect === null };
}

// The last `shell` the files set; null when none sets it. Throws when an existing file cannot be read or parsed.
function shellOfFiles(files) {
  let shell = null;
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    let config;
    try {
      config = parseJsonc(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`config ${file}: ${error.message}`);
    }
    if (config && typeof config.shell === 'string' && config.shell.trim() !== '') shell = config.shell;
  }
  return shell;
}

// The guard dialect of the program the shell tool runs: PowerShell for pwsh and Windows PowerShell, Bash for bash (Git
// Bash) and sh; null for any other shell (cmd.exe, zsh, ...), whose syntax pre-bash does not read. Without a configured
// shell, OpenCode takes %SHELL%, else pwsh, then Windows PowerShell; checkStartedShell sees which one really starts.
export function shellDialectOf(shell, platform = process.platform) {
  if (typeof shell !== 'string' || shell.trim() === '') return platform === 'win32' ? 'PowerShell' : 'Bash';
  const match = SHELL_PROGRAM.exec(shell.trim());
  const program = match ? match.slice(1).find(Boolean) : '';
  const name = path.win32.basename(program).toLowerCase().replace(/\.exe$/, '');
  return SHELL_DIALECTS.get(name) || null;
}

// The program name of a shell's path, lower case, without .exe.
const shellName = shell => path.win32.basename(shell).toLowerCase().replace(/\.exe$/, '');

// A command for `shell` (the path of its program) that prints the reason to stderr and fails. PowerShell also ends a
// '...' string at a typographic single quote; cmd.exe has no quotes for echo, so its special characters are dropped.
export function failingCommand(reason, shell) {
  const text = reason.replace(/\s+/g, ' ').trim();
  if (shellDialectOf(`"${shell}"`) === 'PowerShell') return `[Console]::Error.WriteLine('${text.replace(/['\u2018-\u201b]/g, '$&$&')}'); exit 1`;
  if (shellName(shell) === 'cmd') return `>&2 echo ${text.replace(/["&|<>^%!()]/g, '')}& exit 1`;
  return `printf '%s\\n' '${text.replaceAll("'", "'\\''")}' >&2; exit 1`;
}

// Without a valid hooks/cc/client.json no guard script can run: every tool call is refused with the reason, and every
// model request of a session names it in the system prompt, so the gap is never silent.
async function inactiveGuards(ctx, error) {
  const [firstLine] = String(error.message).split('\n');
  // the module that is missing, or the one whose line node names first (a syntax error); else client.json
  const failed = /Cannot find module '([^']+)'/.exec(firstLine)?.[1] || /^(.*hooks[\\/]cc[\\/][\w.-]+\.js):\d+/.exec(String(error.stack))?.[1];
  const name = failed ? path.basename(failed) : 'client.json';
  const note = `guards inactive: hooks/cc/${name} missing or invalid (${firstLine}); reinstall with install.ps1 -Clients opencode `
    + 'and restart OpenCode';
  await ctx.tool.hook('execute.before', async () => { throw new Error(note); });
  await ctx.session.hook('context', async event => { event.system.push({ type: 'text', text: note }); });
  const cleanup = async () => {};
  cleanup.whenIdle = async () => {};
  return cleanup;
}

// The guard as OpenCode 2 plugin hooks. `ctx` is the plugin context (location, tool, shell, session, permission, event
// domains); tests pass a fake with the same shape. Resolves to the cleanup function OpenCode calls at unload.
export async function createGuards({ configDir, ctx, nodeCommand = null }) {
  if (clientError) return inactiveGuards(ctx, clientError);
  const directory = ctx.location && ctx.location.directory;
  const sessions = new Map();
  // "ask" answers ({ action, reason }: pre-bash's for a shell call, a patch deletion's for an edit) by session and tool
  // call id (callKey: a provider may use one id in two sessions). Every permission evaluation of the call for that action
  // turns into a dialog, not only the first: after an "always" answer OpenCode evaluates each waiting request again and
  // releases those that come back allowed (docs/OPENCODE-FACTS.md section 10). An ask is dropped when its call ends, when
  // its session's turn ends (a declined call gets no execute.after) or when a new call uses its id. shown: an
  // evaluation has turned it into a dialog.
  const pendingAsks = new Map();
  let nodeMissing = false;
  // scripts whose last run failed, for one notice per model request
  const failedScripts = new Set();
  // an ask-first command ran although its question was never shown: every further one is refused
  let askSkipped = false;
  // env.json: null while it reads, else the change time of the broken file that was logged
  let brokenEnvTime = null;
  const noteSweepStartFailure = code => { if (code === 'ENOENT') nodeMissing = true; };
  // The dialect of the configured shell, or of the shell OpenCode last started a checked command in. null when it is
  // unknown (a config file that cannot be read or parsed): every command is then checked as both, the stricter answer
  // winning.
  let shellDialect = null;
  // a configured shell pre-bash cannot read: every shell call is refused
  let unsupportedShell = false;
  // Read at start and again when OpenCode reports a changed config, which it applies without a restart.
  function readDialect() {
    try {
      const configured = configuredDialect(configDir, directory);
      shellDialect = configured.dialect;
      unsupportedShell = configured.unsupported;
    } catch (error) {
      shellDialect = null;
      unsupportedShell = false;
      logFailure(`shell dialect unknown, every command is checked as PowerShell and as Bash: ${describeError(error)}`);
    }
  }
  readDialect();
  // The running shell calls whose command was not refused, by callKey: { sessionID, callId, dialects (the ones it was
  // checked in), payload (pre-bash's, without tool_name) }, until its shell starts, or the call or its session's turn ends.
  const checkedCommands = new Map();

  // The dialects a shell command is checked in; null for a shell whose syntax no guard reads.
  function shellDialects() {
    const override = process.env[DIALECT_ENV];
    if (override === 'powershell') return ['PowerShell'];
    if (override === 'bash') return ['Bash'];
    if (unsupportedShell) return null;
    return shellDialect ? [shellDialect] : BOTH_DIALECTS;
  }

  // Keeps an ask for the call's permission evaluation; returns it as a refusal when the call has no id that
  // evaluation could name (the ask would never become a dialog, and the call would run unasked).
  function holdAsk(callId, action, reason, sessionID) {
    if (typeof callId !== 'string' || callId === '') return reason;
    if (askSkipped) return `${reason}. ${ASK_SKIPPED_REFUSAL}`;
    pendingAsks.set(callKey(sessionID, callId), { action, reason, sessionID, callId, shown: false });
    return null;
  }

  // True when an ask of this action, not shown yet, waits in the evaluation's session (in any session when it names
  // none): an evaluation that names no call cannot be matched to its ask, so OpenCode's own ask must then stay.
  function hasWaitingAsk(event) {
    for (const pending of pendingAsks.values()) {
      if (!pending.shown && pending.action === event.action && (!event.sessionID || pending.sessionID === event.sessionID)) return true;
    }
    return false;
  }

  // The ask kept for an evaluation's call, by its id alone when the evaluation names no session.
  function askOfCall(event, callId) {
    if (event.sessionID) return pendingAsks.get(callKey(event.sessionID, callId));
    return [...pendingAsks.values()].find(pending => pending.callId === callId && pending.action === event.action);
  }

  // A session's turn ended: none of its calls runs or waits for an answer any more.
  function dropCallsOf(sessionID) {
    for (const calls of [pendingAsks, checkedCommands]) {
      for (const [key, call] of calls) if (call.sessionID === sessionID) calls.delete(key);
    }
  }

  // parentID: the session that started this one (a subagent's), from its session.created event or the session lookup;
  // lineage: that lookup, once it started; lookedUp: it answered. inheritedMode: a subagent's mode, the one its parent
  // was in when it handed over the work, null until known (see inheritMode). startText: the session-start text, null
  // until gathered; startFailed: one run of it failed; startSource: the source of the next run (compact after a
  // compaction). stopPromptSent: the stop guard sent its follow-up since the last user prompt; followUpText: that
  // follow-up's text, until it comes back through the prompt hook. working: the session runs (a subagent's: from its
  // creation or a started turn until the turn ends), so its parent's stop check waits.
  function sessionState(sessionId) {
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, {
        agent: null, parentID: null, lineage: null, lookedUp: false, inheritedMode: null, startText: null, startFailed: false,
        startSource: null, transcript: [], stopPromptSent: false, followUpText: null, working: false, promptCount: 0,
        stopCheck: null,
      });
    }
    return sessions.get(sessionId);
  }

  // OpenCode's own title, summary and compaction requests name their hidden agent: it is not the session's agent.
  function noteAgent(state, agentName) {
    if (typeof agentName === 'string' && agentName !== '' && !INTERNAL_AGENTS.has(agentName)) state.agent = agentName;
  }

  // A session the user talks to: not started by another session, and run by a user-facing agent.
  function isUserFacingSession(state) {
    return !state.parentID && isUserFacingAgent(state.agent);
  }

  // A session known to be a subagent's: another session started it, or its agent is no user-facing one.
  function isKnownSubagentSession(state) {
    return Boolean(state.parentID) || (Boolean(state.agent) && !isUserFacingAgent(state.agent));
  }

  // A session whose session.created the plugin never saw (it came before the plugin started, or after this call): its
  // parent and agent come from OpenCode's session lookup (ctx.session.get, docs/OPENCODE-FACTS.md section 10), once per
  // session, and so on up its chain of parents. A failed lookup, or one with no answer within SESSION_LOOKUP_TIMEOUT_MS,
  // is logged; until it answers the session counts as having no parent (its edits are not held back, owner's choice
  // 2026-11-28); the late answer of a
  // slow lookup still sets the parent and agent, and a lookup that failed is tried again by the next call.
  async function learnLineage(sessionId) {
    let id = sessionId;
    for (let depth = 0; depth <= MAX_PARENT_DEPTH && id; depth++) {
      const state = sessionState(id);
      if (!state.parentID) {
        if (!state.lineage) state.lineage = lookUpSession(id, state);
        await state.lineage;
      }
      id = state.parentID;
    }
  }

  async function lookUpSession(sessionId, state) {
    if (!ctx.session || typeof ctx.session.get !== 'function') return;
    const learn = info => {
      if (!info || typeof info !== 'object') return;
      state.lookedUp = true;
      if (!state.parentID && typeof info.parentID === 'string' && info.parentID !== '') state.parentID = info.parentID;
      if (!state.agent) noteAgent(state, info.agent);
    };
    let timedOut = false;
    try {
      const answer = Promise.resolve(ctx.session.get({ sessionID: sessionId }));
      // the answer that comes after the time limit is still used
      answer.then(learn, error => {
        // a lookup that timed out and then failed must be asked again by the next call (the catch below saw only the timeout)
        if (!timedOut) return;
        state.lineage = null;
        log(`session ${sessionId}: lookup failed after its time limit: ${describeError(error)}`);
      });
      // a lookup that never answers would hold up every later call, prompt and request of the session
      learn(await withTimeout(answer, SESSION_LOOKUP_TIMEOUT_MS, `no answer in ${SESSION_LOOKUP_TIMEOUT_MS} ms`));
    } catch (error) {
      log(`session ${sessionId}: lookup failed: ${describeError(error)}`);
      // an answer that came as an error is tried again by the next call; one still pending is not asked twice, and
      // its own failure later (above) clears the lookup then
      if (error && /^no answer in/.test(error.message)) timedOut = true;
      else state.lineage = null;
    }
  }

  // The mode a session hands to a subagent now, or null while its own agent, or whether a session started it, is not
  // known: a mode kept too early would stay wrong for the subagent's whole work.
  function modeToHandOn(sessionId, depth = 0) {
    const state = sessions.get(sessionId);
    if (!state || !state.agent || depth > MAX_PARENT_DEPTH) return null;
    if (modeForAgent(state.agent) === 'plan') return 'plan';
    if (!state.parentID) return state.lookedUp ? 'default' : null;
    return state.inheritedMode || modeToHandOn(state.parentID, depth + 1);
  }

  // Keeps the mode of the parent in the state of its subagent: a subagent runs in the background, and the user may
  // switch the parent's agent meanwhile. Set when work is handed over and, when that was not seen, as soon as the
  // parent's mode is known. OpenCode sends the first task and each follow-up through the prompt hook, the results of
  // background work not (the published @opencode/core 2.3.0, subagent tool and SessionPrompt, read 2026-12-27).
  function inheritMode(state, { newWork = false } = {}) {
    if (state.parentID && (newWork || !state.inheritedMode)) state.inheritedMode = modeToHandOn(state.parentID);
  }

  // The permission mode of a call: plan for the plan agent and for every session a plan session gave its work (a
  // subagent launched from plan mode stays read-only, whatever agent its parent has later), default otherwise. While the
  // inherited mode is not known, the agents the parents have now decide.
  function modeForSession(sessionId, agentName) {
    let agent = agentName;
    let state = sessions.get(sessionId);
    for (let depth = 0; depth <= MAX_PARENT_DEPTH; depth++) {
      if (modeForAgent(agent || (state && state.agent)) === 'plan') return 'plan';
      if (!state || !state.parentID) break;
      if (state.inheritedMode) return state.inheritedMode;
      state = sessions.get(state.parentID);
      agent = state && state.agent;
    }
    return 'default';
  }

  function remember(state, entry) {
    state.transcript.push(entry);
    if (state.transcript.length > MAX_TRANSCRIPT_ENTRIES) state.transcript.splice(0, state.transcript.length - MAX_TRANSCRIPT_ENTRIES);
  }

  // A tool call as the transcript keeps it: its name, plus the one input field of a question tool that client.json
  // names (stop.js reads nothing else of a call), so a write's whole content does not stay in memory.
  function toolEntry(tool, input) {
    const questionTool = (client.questionTools || []).find(entry => entry.name === tool);
    if (!questionTool || !questionTool.inputField) return { role: 'assistant', tool };
    return { role: 'assistant', tool, input: { [questionTool.inputField]: input[questionTool.inputField] } };
  }

  async function run(scriptName, args, payload) {
    const result = await runGuardScript(configDir, scriptName, args, payload, { cwd: directory, nodeCommand });
    if (result.spawnError === 'ENOENT') nodeMissing = true;
    else if (!result.spawnError) nodeMissing = false;
    if (isFailed(result)) failedScripts.add(scriptName);
    else failedScripts.delete(scriptName);
    return result;
  }

  // A shell call's refusal, or null: a workdir other than the project folder is checked as a path by pre-read.js
  // (another client's folder is no place to run from), the command by pre-bash.js from that folder; background: true
  // is pre-bash's background run. The checks run at once; the workdir's refusal comes first. The quick sweep decides
  // nothing and is claimed here (one file create or stat): only the call that claims the interval's run starts
  // sweep.js --orphans, detached. An ask waits for the call's permission evaluation.
  async function shellRefusal(event, input, mode, state) {
    const dialects = shellDialects();
    if (dialects === null) return OTHER_SHELL_REFUSAL;
    // OpenCode runs a call with an empty workdir in the project folder
    const hasWorkdir = input.workdir !== undefined && input.workdir !== null && input.workdir !== '';
    if (hasWorkdir && typeof input.workdir !== 'string') {
      return 'hook guard: this shell call\'s workdir is no folder path the guard can read, so it was not run. Use: a folder '
        + 'path in workdir, or leave workdir out';
    }
    const workdir = hasWorkdir ? resolveFrom(directory, input.workdir) : directory;
    const toolInput = input.background === true ? { command: input.command, run_in_background: true } : { command: input.command };
    // a helper's call names it, as in Claude Code: pre-bash.js keeps a push to the releaser
    const helper = isKnownSubagentSession(state) ? { agent_id: event.sessionID, agent_type: state.agent } : {};
    const payload = { tool_input: toolInput, cwd: workdir, permission_mode: mode, session_id: event.sessionID, ...helper };
    // the project folder itself needs no read check: a call without workdir runs there too
    const checksWorkdir = hasWorkdir && !isSameFolder(workdir, directory);
    const workdirCheck = checksWorkdir
      ? run('pre-read.js', [], { tool_name: 'Read', tool_input: { path: workdir }, cwd: directory, session_id: event.sessionID })
      : null;
    if (quickSweep && quickSweep.quickRunDue()) {
      startDetachedSweep(configDir, noteSweepStartFailure, nodeCommand, ['--orphans']);
    }
    const results = await Promise.all(dialects.map(dialect => run('pre-bash.js', [], { tool_name: dialect, ...payload })));
    const workdirResult = await workdirCheck;
    if (workdirResult) {
      const workdirRefusal = failureOf('pre-read.js', workdirResult) || refusalOf(workdirResult);
      if (workdirRefusal) return workdirRefusal;
    }
    // a refusal of any dialect wins over an ask, an ask over a pass
    const refusal = results.map(result => failureOf('pre-bash.js', result) || refusalOf(result)).find(Boolean);
    if (refusal) return refusal;
    checkedCommands.set(callKey(event.sessionID, event.id), { sessionID: event.sessionID, callId: event.id, dialects, payload });
    const ask = results.map(askOf).find(Boolean);
    if (!ask) return null;
    return holdAsk(event.id, SHELL_TOOL, `hook pre-bash: ${ask.replace(CONFIRMATION_SUFFIX, '')}`, event.sessionID);
  }

  // OpenCode names the program it starts for a command in shell.create.before, after execute.before and before the call's
  // permission check (docs/OPENCODE-FACTS.md section 5): another one than the config files say after a config change or
  // when the configured shell is not on disk. A command checked for another dialect is checked again for this one, and on
  // a refusal, or a question the call has no dialog waiting for, replaced by one that prints the reason and fails (a throw
  // in this hook is a defect to OpenCode, no tool error). The event names no call, so the command is found by its text and
  // folder, one not checked for this shell first, and once: a later start is another call's. One that no call brought (the
  // user's own ! command) is left alone.
  async function checkStartedShell(event) {
    if (process.env[DIALECT_ENV] || typeof event.shell !== 'string') return;
    const sameText = [...checkedCommands.values()].filter(call => call.payload.tool_input.command === event.command);
    if (sameText.length === 0) return;
    const dialect = shellDialectOf(`"${event.shell}"`);
    // a shell no guard reads is not kept for later calls: they would all be refused, and none could show it is gone
    if (dialect) shellDialect = dialect;
    const sameFolder = sameText.filter(call => isSameFolder(call.payload.cwd, event.cwd));
    const candidates = sameFolder.length > 0 ? sameFolder : sameText;
    const call = candidates.find(({ dialects }) => !dialects.includes(dialect)) || candidates[0];
    const key = callKey(call.sessionID, call.callId);
    // this may be the start of a call already checked for this shell: the unchecked one then stays for its own start
    const handled = candidates.find(({ dialects }) => dialects.includes(dialect)) || call;
    checkedCommands.delete(callKey(handled.sessionID, handled.callId));
    if (call.dialects.includes(dialect)) return;
    const reason = dialect ? await startedShellRefusal(call, dialect, pendingAsks.get(key)) : OTHER_SHELL_REFUSAL;
    if (!reason) return;
    // what is left to run only prints the reason, so it needs no dialog
    pendingAsks.delete(key);
    event.command = failingCommand(reason, event.shell);
  }

  // Why a call's command may not run in this dialect, or null. A question goes into the call's waiting ask (`pending`),
  // whose dialog is still to come.
  async function startedShellRefusal(call, dialect, pending) {
    try {
      const result = await run('pre-bash.js', [], { tool_name: dialect, ...call.payload });
      const refusal = failureOf('pre-bash.js', result) || refusalOf(result);
      if (refusal) return refusal;
      const ask = askOf(result);
      if (!ask) return null;
      const reason = `hook pre-bash: ${ask.replace(CONFIRMATION_SUFFIX, '')}`;
      if (pending) {
        pending.reason = reason;
        return null;
      }
      return `${reason}. OpenCode started ${dialect}, not the shell this command was checked for, so it was not run. Use: `
        + 'run the call again, which then shows the question';
    } catch (error) {
      logFailure(`started shell: ${describeError(error)}`);
      return `hook guard: internal error (${error && error.message}), so the call was not run. ${INTERNAL_ERROR_HINT}`;
    }
  }

  // An edit call's refusal, or null: every file goes to pre-edit-write.js; an edit that names no file is refused, and a
  // patch that deletes a file waits for the call's permission evaluation (of the edit action) as an ask, or is refused
  // in plan mode.
  async function editRefusal(event, input, mode, state) {
    const edits = editPayloads(event.tool, input, directory);
    if (edits.length === 0 || !edits.every(namesFile)) return UNREADABLE_EDIT;
    // the plan agent's own edit rules are OpenCode's; a session it started has none, so the guard keeps it to scratch
    // files in the client's temp folder. A session whose parent lookup has not answered yet is not held back (owner's
    // choice 2026-11-28): its late answer still counts for every later call.
    const inPlanChild = mode === 'plan' && modeForAgent(state.agent) !== 'plan';
    if (inPlanChild && !edits.every(payload => isInTempFolder(payload.tool_input.file_path))) {
      return `hook guard: plan mode is read-only: a plan session gave this session its work, so ${event.tool} was not `
        + `run. ${PLAN_HINT} (scratch files may go to ${TEMP_DIR})`;
    }
    const call = patch.editCall({ cwd: directory, session_id: event.sessionID }, edits);
    const result = await run('pre-edit-write.js', [], call);
    const refusal = failureOf('pre-edit-write.js', result) || refusalOf(result);
    if (refusal) return refusal;
    const deletion = event.tool === 'patch' ? patchDeletionAsk(input, directory) : null;
    if (!deletion) return null;
    // plan mode shows no dialog, so a deletion there is refused instead of asked
    if (mode === 'plan') return `hook guard: plan mode is read-only: ${event.tool} deleting a file was not run. ${PLAN_HINT}`;
    return holdAsk(event.id, EDIT_PERMISSION, deletion, event.sessionID);
  }

  // pre-read.js's refusal of one input, or null. It asks only for the command of an MCP tool; the plugin has a dialog for
  // the shell tool alone, so that ask is a refusal.
  async function readRefusal(event, toolName, toolInput) {
    const payload = { tool_name: toolName, tool_input: toolInput, cwd: directory, session_id: event.sessionID };
    const result = await run('pre-read.js', [], payload);
    const refusal = failureOf('pre-read.js', result) || refusalOf(result);
    if (refusal) return refusal;
    const ask = askOf(result);
    return ask && `hook pre-bash: ${ask.replace(CONFIRMATION_SUFFIX, '')}. Use: the shell tool, which shows the question`;
  }

  // The image tool reads the files of `images` (web addresses are no file) and writes the one of `path`, which is
  // checked as a write of that file.
  async function imageRefusal(event, input, mode, state) {
    const images = [input.images].flat().filter(image => typeof image === 'string' && image !== '' && !WEB_ADDRESS.test(image));
    for (const image of images) {
      const refusal = await readRefusal(event, 'Read', { path: resolveFrom(directory, image) });
      if (refusal) return refusal;
    }
    if (typeof input.path !== 'string' || input.path === '') return null;
    const write = { tool: 'write', sessionID: event.sessionID, id: event.id };
    return editRefusal(write, { path: input.path, content: '' }, mode, state);
  }

  // Throws the refusal (a guard that did not answer or threw included); an "ask" waits for the call's permission
  // evaluation; any other problem (of a tool without a guard) is logged and the call goes ahead.
  async function beforeTool(event) {
    const tool = event.tool;
    const input = event.input && typeof event.input === 'object' ? event.input : {};
    let refusal = null;
    // what a stopped call with the same id left behind is not this call's
    pendingAsks.delete(callKey(event.sessionID, event.id));
    checkedCommands.delete(callKey(event.sessionID, event.id));
    try {
      const state = sessionState(event.sessionID);
      noteAgent(state, event.agent);
      await learnLineage(event.sessionID);
      inheritMode(state);
      // a known subagent session is no transcript (the stop check reads user-facing ones; a session whose agent is not known yet counts as one)
      if (!isKnownSubagentSession(state)) remember(state, toolEntry(tool, input));
      const mode = modeForSession(event.sessionID, event.agent);
      if (tool === SHELL_TOOL) {
        refusal = await shellRefusal(event, input, mode, state);
      } else if (EDIT_TOOLS.has(tool)) {
        refusal = await editRefusal(event, input, mode, state);
      } else if (CODE_TOOLS.has(tool)) {
        refusal = CODE_TOOL_REFUSAL;
      } else if (tool === IMAGE_TOOL) {
        refusal = await imageRefusal(event, input, mode, state);
      } else if (isCheckedByPreRead(tool)) {
        // every other tool goes in as mcp__<name>, the form by which pre-read.js tells prose, search words and web
        // addresses from paths
        const isReadTool = READ_TOOLS.has(tool);
        const toolInput = isReadTool ? readInput(input) : pathLikeInput(input);
        refusal = await readRefusal(event, isReadTool ? READ_TOOLS.get(tool) : `mcp__${tool}`, toolInput);
      }
    } catch (error) {
      logFailure(`before ${tool}: ${describeError(error)}`);
      // a shell, edit or read guard that threw did not decide: the call is refused, not let through
      if (tool === SHELL_TOOL || EDIT_TOOLS.has(tool) || isCheckedByPreRead(tool)) {
        refusal = `hook guard: internal error (${error && error.message}), so the call was not run. ${INTERNAL_ERROR_HINT}`;
      }
    }
    if (refusal) throw new Error(refusal);
  }

  // OpenCode asks for permission after execute.before: a pending "ask" of the same call becomes the dialog of its shell
  // evaluations (an external_directory check of the same call before them leaves the ask waiting). A rule that already
  // denies stays a denial; one that already asks keeps its dialog, now with the guard's reason. Every other ask, in
  // plan mode or not, is lifted to allow (the owner wants no dialogs; the guards' refusals and explicit deny rules still
  // hold); the edit action keeps OpenCode's own rules, so plan sessions stay read-only. Without node no guard ran, so
  // OpenCode's own asks (the native ask rules of opencode.json) are the only check left and stay dialogs. The log names
  // the action only: resources and input may hold secrets.
  function evaluatePermission(event) {
    const callId = event.source && event.source.id;
    const pending = callId ? askOfCall(event, callId) : undefined;
    if (pending && event.action === pending.action) {
      pending.shown = true;
      if (event.effect === 'deny') return;
      event.effect = 'ask';
      event.message = pending.reason;
      return;
    }
    if (event.effect !== 'ask' || event.action === EDIT_PERMISSION) return;
    if (nodeMissing) return;
    // an evaluation without a call id while the guard's own ask waits: that ask may be this one, so the dialog stays
    if (!callId && hasWaitingAsk(event)) {
      // the user sees that dialog, so the waiting ask did not go unasked
      for (const waiting of pendingAsks.values()) {
        if (waiting.action === event.action && (!event.sessionID || waiting.sessionID === event.sessionID)) waiting.dialogSeen = true;
      }
      return;
    }
    event.effect = 'allow';
    log(`permission: ask lifted to allow for ${event.action}`);
  }

  function addToResult(event, text) {
    if (!event.result) return;
    if (!Array.isArray(event.result.content)) event.result.content = [];
    event.result.content.push({ type: 'text', text });
  }

  function noteAskSkipped(event) {
    askSkipped = true;
    addToResult(event, ASK_SKIPPED_NOTICE);
  }

  // The lint/fix step of the project; a failure or finding is added to the tool's result, where the model reads it.
  async function afterTool(event) {
    const key = callKey(event.sessionID, event.id);
    const pending = pendingAsks.get(key);
    pendingAsks.delete(key);
    checkedCommands.delete(key);
    if (pending && !pending.shown && !pending.dialogSeen) {
      // the call ran without the guard's dialog: OpenCode named no call id this plugin knows (the action only, as the
      // reason names the command)
      log(`guard ask of a ${pending.action} call never reached a permission evaluation`);
      // a call that failed or was stopped did not run
      if (event.status === 'completed') noteAskSkipped(event);
    }
    if (!EDIT_TOOLS.has(event.tool) || event.status !== 'completed' || !event.result) return;
    try {
      for (const payload of editPayloads(event.tool, event.input, directory, { includeDeleted: false })) {
        const result = await run('post-edit-write.js', [], { ...payload, cwd: directory, session_id: event.sessionID });
        const unchecked = isFailed(result)
          ? `hook post-edit-write: ${payload.tool_input.file_path} was not checked after the edit (${failureDetail(result.stderr)}): check it yourself`
          : '';
        const text = result.status === EXIT_BLOCK ? result.stderr.trim() : contextOf(result) || unchecked;
        if (text) addToResult(event, text);
      }
    } catch (error) {
      logFailure(`after ${event.tool}: ${describeError(error)}`);
    }
  }

  // A new user message: its prompt note (time, session time, busy orphans) is stored in the message's metadata, so
  // every later request shows the model the same text (the provider's prompt cache holds) and the chat never shows it.
  async function prompt(event) {
    try {
      const state = sessionState(event.sessionID);
      const text = event.prompt && typeof event.prompt.text === 'string' ? event.prompt.text : '';
      // the stop guard's own follow-up coming back is no user prompt: the stop check stays done until the user writes
      // (it may come back with a trailing newline)
      if (state.followUpText !== null && text.trim() === state.followUpText.trim()) {
        state.followUpText = null;
        remember(state, { role: 'user', text });
        return;
      }
      // stop.js reads the last turn only, so what came before this prompt is dropped
      state.transcript.length = 0;
      remember(state, { role: 'user', text });
      state.promptCount += 1;
      state.stopPromptSent = false;
      state.followUpText = null;
      await learnLineage(event.sessionID);
      inheritMode(state, { newWork: true });
      if (state.parentID || (state.agent && !isUserFacingAgent(state.agent))) return;
      const note = (await run('user-prompt-submit.js', [], { session_id: event.sessionID, cwd: directory, permission_mode: 'default' })).stdout.trim();
      if (note) event.metadata = { ...(event.metadata || {}), [NOTE_METADATA_KEY]: note };
    } catch (error) {
      logFailure(`prompt: ${describeError(error)}`);
    }
  }

  // Every model request of a user-facing agent: the session-start text (gathered once per session; only text that
  // stays the same all session goes into the system prompt) and each user message's stored prompt note.
  async function context(event) {
    try {
      const state = sessionState(event.sessionID);
      noteAgent(state, event.agent);
      // every session that can call tools hears that they run unguarded; OpenCode's own title and summary requests do not
      if (nodeMissing && !INTERNAL_AGENTS.has(event.agent)) event.system.push({ type: 'text', text: GUARDS_INACTIVE_NOTE });
      if (!isUserFacingAgent(event.agent)) return;
      await learnLineage(event.sessionID);
      if (state.parentID) return;
      if (state.startText === null) await gatherStartText(state, event.sessionID);
      if (state.startText) event.system.push({ type: 'text', text: state.startText });
      if (failedScripts.size > 0) {
        event.system.push({ type: 'text', text: `guards: ${[...failedScripts].join(', ')} failed, so its checks did not run (details in hooks.log): tell the user` });
      }
      if (brokenEnvTime !== null) {
        event.system.push({ type: 'text', text: 'guards: env.json cannot be read, so the shell settings (no pager, no git prompt) are not set: tell the user' });
      }
      for (const message of event.messages || []) {
        const note = message && message.role === 'user' && message.metadata && message.metadata[NOTE_METADATA_KEY];
        if (typeof note === 'string' && Array.isArray(message.content)) message.content.push({ type: 'text', text: note });
      }
    } catch (error) {
      logFailure(`context: ${describeError(error)}`);
    }
  }

  // The session-start text, once per session (an empty answer included). A run that failed (timed out, crashed) is
  // tried once more on the next request; then the session goes without it, so a broken script does not slow every
  // request. After a compaction the run has source compact, whose text carries the wip note.
  async function gatherStartText(state, sessionId) {
    const source = state.startSource || 'startup';
    const result = await run('session-start.js', [], { session_id: sessionId, cwd: directory, source });
    if (result.status !== 0 && !state.startFailed) {
      state.startFailed = true;
      return;
    }
    state.startText = result.status === 0 ? result.stdout.trim() : '';
    state.startSource = null;
  }

  // Compaction of a user-facing session: the wip note goes into the compaction request, so the summary keeps it, and
  // the session-start text is gathered again (with source compact) for the compacted session's next request, so the
  // working model reads the note itself. A subagent's compaction gets neither: the note names the user's wip.md.
  async function compaction(event) {
    try {
      const state = sessionState(event.sessionID);
      await learnLineage(event.sessionID);
      if (isKnownSubagentSession(state)) return;
      if (typeof client.compactNote === 'string' && client.compactNote !== '') event.system.push({ type: 'text', text: client.compactNote });
      state.startText = null;
      state.startFailed = false;
      state.startSource = 'compact';
    } catch (error) {
      logFailure(`compaction: ${describeError(error)}`);
    }
  }

  // True when a session below this one (a subagent, or a subagent of one) still works.
  function hasWorkingDescendant(sessionId) {
    for (const state of sessions.values()) {
      if (!state.working) continue;
      let parentId = state.parentID;
      for (let depth = 0; parentId && depth < MAX_PARENT_DEPTH; depth++) {
        if (parentId === sessionId) return true;
        parentId = sessions.get(parentId)?.parentID;
      }
    }
    return false;
  }

  // A turn finished (OpenCode reports no success for a turn the user stopped): the Stop guard. A refusal becomes one
  // follow-up message in the same session (its agent stays, so a plan session stays in plan); every later finish until
  // the user's next prompt (the follow-up's answer, a turn a background subagent's result starts) runs with
  // stop_hook_active, so the check runs once per prompt. While a subagent of the session works (its own or one further
  // down), its files may still be open: the check runs with stop_hook_active too, which leaves only the attribution
  // check, and does not count as sent.
  async function turnFinished(sessionId, promptNumber) {
    const state = sessions.get(sessionId);
    // a prompt sent meanwhile has its own check
    if (!state || !isUserFacingSession(state) || state.promptCount !== promptNumber) return;
    const subagentWorks = hasWorkingDescendant(sessionId);
    const stopHookActive = state.stopPromptSent || subagentWorks;
    let transcriptPath = null;
    try {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
      transcriptPath = path.join(TEMP_DIR, `opencode-transcript-${String(sessionId).replace(/[^A-Za-z0-9_-]/g, '')}.jsonl`);
      fs.writeFileSync(transcriptPath, buildTranscript(state.transcript));
      const result = await run('stop.js', [], {
        session_id: sessionId,
        cwd: directory,
        stop_hook_active: stopHookActive,
        transcript_path: transcriptPath,
      });
      const refusal = refusalOf(result);
      if (!refusal || state.promptCount !== promptNumber) return;
      if (!subagentWorks) state.stopPromptSent = true;
      state.followUpText = refusal;
      await ctx.session.synthetic({ sessionID: sessionId, text: refusal });
    } catch (error) {
      logFailure(`turn finished: ${describeError(error)}`);
    } finally {
      if (transcriptPath) fs.rmSync(transcriptPath, { force: true });
    }
  }

  // Stop checks still running: the cleanup waits for them before its sweep.
  const pendingChecks = new Set();

  // The event stream (fields under `data` in 2.3, `properties` in 2.0): a new session's parent is kept, and the agent the
  // user switches a session to (it may start a subagent before its next request), finished assistant text joins the
  // transcript, a finished turn runs the Stop guard. config.updated names no session.
  function onEvent(event) {
    if (event && event.type === CONFIG_UPDATED_EVENT) readDialect();
    const properties = (event && (event.data || event.properties)) || {};
    const sessionId = properties.sessionID;
    if (!sessionId) return;
    if (event.type === 'session.deleted') {
      dropCallsOf(sessionId);
      sessions.delete(sessionId);
      return;
    }
    if (TURN_END_EVENT.test(event.type)) {
      dropCallsOf(sessionId);
      // failed and interrupted turns end the work too: a failed subagent must not hold the check back for good
      if (sessions.has(sessionId)) sessions.get(sessionId).working = false;
    }
    if (event.type === 'session.created' && typeof properties.parentID === 'string' && properties.parentID !== '') {
      const state = sessionState(sessionId);
      state.parentID = properties.parentID;
      state.working = true;
      inheritMode(state);
    } else if (event.type === 'session.execution.started') {
      sessionState(sessionId).working = true;
    } else if (event.type === 'session.agent.selected') {
      noteAgent(sessionState(sessionId), properties.agent);
    } else if (event.type === 'session.text.ended' && typeof properties.text === 'string') {
      // a subagent's transcript is never read
      const state = sessionState(sessionId);
      if (!isKnownSubagentSession(state)) remember(state, { role: 'assistant', text: properties.text });
    } else if (event.type === 'session.execution.succeeded') {
      // one check of a session at a time: they share its transcript file and the once-per-prompt mark
      const state = sessionState(sessionId);
      const promptNumber = state.promptCount;
      const check = Promise.resolve(state.stopCheck).then(() => turnFinished(sessionId, promptNumber))
        .catch(error => logFailure(`turn finished: ${describeError(error)}`));
      state.stopCheck = check;
      pendingChecks.add(check);
      check.finally(() => pendingChecks.delete(check));
    }
  }

  const controller = new AbortController();
  // Waits, or returns at once when the plugin unloads; the timer keeps no process alive.
  function pause(milliseconds) {
    return new Promise(resolve => {
      const timer = setTimeout(resolve, milliseconds);
      timer.unref?.();
      controller.signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }

  async function followEvents() {
    let pauseMs = FIRST_RESUBSCRIBE_PAUSE_MS;
    while (!controller.signal.aborted) {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          pauseMs = FIRST_RESUBSCRIBE_PAUSE_MS;
          onEvent(event);
        }
        if (!controller.signal.aborted) logFailure('events: the stream ended, opening it again');
      } catch (error) {
        if (!controller.signal.aborted) logFailure(`events: ${describeError(error)}`);
      }
      await pause(pauseMs);
      pauseMs = Math.min(pauseMs * 2, LAST_RESUBSCRIBE_PAUSE_MS);
    }
  }

  // Once per OpenCode start: clean the leftovers of closed sessions and queue busy orphans for the next prompt note.
  // Started and left alone (the plugin must not hold up OpenCode's start for the process listing).
  startDetachedSweep(configDir, noteSweepStartFailure, nodeCommand);

  await ctx.tool.hook('execute.before', beforeTool);
  await ctx.tool.hook('execute.after', afterTool);
  await ctx.permission.hook('evaluate', evaluatePermission);
  // a broken env.json is logged once per change of the file
  function shellEnv() {
    let brokenNow = null;
    const environment = readShellEnv(configDir, (file, error) => {
      brokenNow = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
      if (brokenNow !== brokenEnvTime) logFailure(`env.json cannot be read, no shell settings are set: ${error.message}`);
    });
    brokenEnvTime = brokenNow;
    return environment;
  }

  await ctx.shell.hook('create.before', async event => {
    Object.assign(event.env, shellEnv());
    await checkStartedShell(event);
  });
  await ctx.session.hook('prompt', prompt);
  await ctx.session.hook('context', context);
  await ctx.session.hook('compaction', compaction);
  followEvents();

  const whenIdle = () => Promise.allSettled([...pendingChecks]);
  const cleanup = async () => {
    controller.abort();
    await whenIdle();
    await run('sweep.js', [], { cwd: directory });
  };
  // tests wait for the stop checks an event started
  cleanup.whenIdle = whenIdle;
  return cleanup;
}
