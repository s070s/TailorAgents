// OpenAI Codex CLI hook adapter: hooks.json runs `node '<config dir>/hooks/codex-adapter.mjs' <event>` (Codex starts
// each hook command with `pwsh -NoProfile -Command`) and this file hands the payload to the guard scripts in hooks/cc/
// (the decision code every client shares, unchanged), then turns their answer into what Codex understands
// (docs/CLIENT-FACTS.md, Codex):
//   pre-tool       PreToolUse. The shell tool (tool_name "Bash", tool_input.command = the PowerShell script) goes to
//                  pre-bash.js as a PowerShell command (then the quick sweep's throttle, see preShell), run from its workdir, which
//                  Codex sends as the payload's cwd (after pre-read.js checked another folder than the session's); a shell other than
//                  PowerShell, an apply_patch through the shell whose patch is not in the command or sits in an expanding
//                  string with $ or a backtick or names a relative path after a folder change (apply_patch as a word
//                  of rg, grep or git log/show/commit is no call),
//                  and js_repl (code no guard reads) are refused;
//                  apply_patch (tool_input.command = the patch text) goes to pre-edit-write.js once per patched file;
//                  the read tools, MCP tools and any tool this file does not know go to pre-read.js with their input as
//                  it is (every text checked as a path; the file tools grep_files, list_dir and read_file under the
//                  names Grep, List and Read, so a search without a path is checked as one of the working directory);
//                  Codex's own plan and agent tools pass; a call without a
//                  tool_name is refused. A refusal
//                  becomes stdout {"hookSpecificOutput":{"permissionDecision":"deny",...}} with exit 0 (Codex's pwsh
//                  wrapper turns exit 2 into 1). Codex has no "ask" answer for hooks (it would run the command), so an
//                  ask is left to Codex only when one of the prompt rules in rules/tailor-agents.rules covers the
//                  command (codex-asks.mjs); any other form is refused with a hint. An adapter failure refuses too
//                  (a module that cannot load, an edit with no file path, a shell call with no command text), and
//                  hooks.json's pre-tool command prints a refusal itself when node fails to run this file. A guard that is
//                  missing, crashes or is not run because the event's time (the hook timeout minus a margin) ran out refuses
//                  too; so does a patch that deletes a file and a command that starts an interpreter or remote shell bare
//                  (python, pwsh, ssh host): Codex runs no PreToolUse for the write_stdin text typed into it later. The
//                  shell payload holds only command: a workdir, shell or tty field (exec_command's) and write_stdin text
//                  (like a command, whole lines only, every ask refused) are checked should Codex ever send them
//                  (docs/CLIENT-FACTS.md, Codex).
//   permission-request  PermissionRequest (Codex is about to ask for approval): answers {"decision":{"behavior":"allow"}}
//                  (no prompt) only when the guards are silent about the call (pre-bash allows a shell command, no ask
//                  and no refusal; an edit passes outside plan mode; pre-read passes any other tool); else it prints
//                  nothing and Codex's prompt stays. It fails silent, so the prompt stays when the adapter fails.
//   post-tool      PostToolUse of apply_patch: post-edit-write.js per file, all within the hook's timeout minus a
//                  margin; its report goes back as additionalContext, with a line for each file it had no time for.
//   session-start  SessionStart: plain text into the context: the "guards: active" line, session-start.js and the
//                  workflow line; a startup also starts sweep.js in a process of its own. The session's folder is
//                  kept for pre-tool's workdir check (a prompt renews it, session-end removes it).
//   prompt         UserPromptSubmit: user-prompt-submit.js's note as additionalContext, after a compaction with
//                  client.json's compactNote first.
//   pre-compact    PreCompact: leaves a marker for the session's next prompt (no PreCompact answer is known to reach
//                  the model; whether Codex fires it is not probed: docs/CLIENT-FACTS.md, Codex).
//   stop           Stop: stop.js on a transcript made of last_assistant_message; a refusal becomes
//                  {"decision":"block","reason":...}, which makes Codex continue the turn.
//   session-end    SessionEnd (Codex waits at most 3 s): sweep.js in a process of its own; a compaction marker no
//                  prompt took is removed.
// The other events fail open when they fail (exit 0, no output, a line in the hooks.log of the client's temp folder),
// as their guard scripts do; the refusing guard scripts (pre-bash, pre-read, pre-edit-write) refuse on an internal
// error themselves (exit 2), and verdictOf turns any other exit code into a deny. A missing or invalid hooks/cc/client.json makes the guard scripts themselves refuse.
// hooks.json runs post-tool only for the edit tools (its matcher); pre-tool runs for every tool, so a tool this file
// does not know is still checked.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HOOKS_DIR = path.dirname(fileURLToPath(import.meta.url));
const GUARDS_DIR = path.join(HOOKS_DIR, 'cc');
export const CONFIG_DIR = path.dirname(HOOKS_DIR);
const OWN_CONFIG_DIR_ENV = 'CODEX_HOME';
// The folder whose rules/ Codex prompts by: a repo's own .codex when the guards run from a repo's set-up
// (tools/repo-launcher/launch.cjs)
const RULES_ROOT = process.env.TAILOR_AGENTS_REPO_CONFIG || CONFIG_DIR;
// The rules file name, for the hint (codex-asks.mjs holds the same name; this one is here so the hint exists even when
// that module cannot load).
const RULES_FILE_NAME = 'rules/tailor-agents.rules';

// The patch parser, the bare-interpreter check, the read-only names and the ask coverage are loaded here, not imported, so a missing or broken
// file makes every pre-tool call fail closed (answerText refuses it) instead of crashing before any answer, which Codex
// would read as "run the tool".
let runner = null;
let patch = null;
let interpreters = null;
let asks = null;
let readOnly = null;
let loadError = null;
try {
  runner = require('./cc/guard-runner.js');
  patch = require('./cc/patch.js');
  interpreters = require('./cc/bare-interpreter.js');
  readOnly = require('./cc/read-only-tool.js');
  asks = await import('./codex-asks.mjs');
} catch (error) {
  loadError = error;
}

let client = null;
let paths = null;
// the quick sweep's throttle (hooks/cc/quick-sweep.js), claimed in this process: no shell call starts a sweep process
let quickSweep = null;
let foreign = null;
try {
  client = require('./cc/client.js');
  paths = require('./cc/paths.js');
  quickSweep = require('./cc/quick-sweep.js');
  foreign = require('./cc/foreign.js');
} catch {
  // the guard scripts report a missing or invalid client.json themselves (they refuse every guarded call)
}

const EXIT_BLOCK = 2;
// timeouts of the PreToolUse, PermissionRequest and PostToolUse hooks in codex-hooks.json (the adapter test keeps them equal); the
// deadline of an event's guards is its timeout minus a margin for node's start and Codex's own overhead
export const PRE_TOOL_TIMEOUT_SEC = 30;
export const POST_TOOL_TIMEOUT_SEC = 75;
export const PERMISSION_REQUEST_TIMEOUT_SEC = 30;
const EVENT_TIMEOUTS_SEC = { 'pre-tool': PRE_TOOL_TIMEOUT_SEC, 'permission-request': PERMISSION_REQUEST_TIMEOUT_SEC, 'post-tool': POST_TOOL_TIMEOUT_SEC };
const DEADLINE_MARGIN_MS = 3000;
const OUT_OF_TIME = "the hook event's time ran out";
// what the model can do about a guard that did not answer: after a time-out run the call again, else tell the user
const RETRY_HINT = 'Use: run the call again; if it repeats, split the call';
const REINSTALL_HINT = 'Use: tell the user (a guard script is missing or broken: install.ps1 -Clients codex reinstalls it)';
const DEFAULT_MODE = 'default';
// Codex sends Claude's permission mode names; anything else is read as the default mode. bypassPermissions is read
// as the default too: Codex reports it for the danger-full-access sandbox, which says nothing about approvals, so an
// ask-first command no prompt rule covers is refused in every mode (docs/CLIENT-FACTS.md, Codex).
const PERMISSION_MODES = new Set(['default', 'acceptEdits', 'plan', 'dontAsk']);
export const ACTIVE_LINE = 'guards: active (TailorAgents hooks for Codex)';
export const ASK_HINT = 'Codex asks before an ask-first command only when it runs as a plain top-level command spelled as '
  + `in ${RULES_FILE_NAME} (words of letters, digits and _ . / - : = only, commands joined only by ;; no `
  + 'variables, quotes, wildcards, redirects, backslashes, wrappers, && || | or line breaks; no .exe or .cmd, no option '
  + 'before the subcommand), so this form was not run. Use: that plain form on its own, in another folder with '
  + '`Set-Location <dir>; git push` or workdir instead of git -C, so '
  + 'Codex asks the user; or ask the user in chat and let them run it';
// A plain command no prompt rule starts like (rsync --delete, robocopy /MIR, node land.mjs): its plain form is refused
// again, so the hint sends the agent to the user at once.
export const NO_RULE_HINT = `no Codex prompt rule (${RULES_FILE_NAME}) covers this command in any spelling, so it was not run. Use: ask the user in chat and let them run it`;
const RULES_MISSING_HINT = `${RULES_FILE_NAME} is missing or unreadable, so Codex would ask about no command, and it `
  + 'was not run. Use: tell the user (install.ps1 -Clients codex writes the file again)';
const SHELL_TOOLS = new Set(['bash', 'shell', 'shell_command', 'local_shell', 'exec_command', 'unified_exec', 'container.exec', 'powershell',
  'pwsh', 'write_stdin']);
// write_stdin types its chars into a running tty session: only plain text and line breaks can be checked as a command
const STDIN_TOOL = 'write_stdin';
// where write_stdin's text may be (chars is Codex's name: docs/CLIENT-FACTS.md, Codex), and its fields that hold none
const STDIN_TEXT_FIELDS = ['chars', 'input', 'text'];
const STDIN_KNOWN_FIELDS = new Set([...STDIN_TEXT_FIELDS, 'session_id', 'yield_time_ms', 'max_output_tokens']);
const UNCHECKABLE_INPUT = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/;
export const EDIT_TOOLS = new Set(['apply_patch', 'edit', 'write']);
// tools that run code no guard reads (js_repl: JavaScript in a node process with file and process access)
const CODE_TOOLS = new Set(['js_repl']);
// Codex's own tools that take plan or agent text and touch no file; every other tool (read_file, view_image, MCP
// tools, a tool Codex adds later) goes to pre-read.js
const AGENT_TOOLS = new Set(['spawn_agent', 'send_input', 'send_message', 'followup_task', 'list_agents', 'interrupt_agent',
  'wait_agent', 'close_agent', 'resume_agent']);
const PASS_TOOLS = new Set([...AGENT_TOOLS, 'update_plan', 'wait', 'request_user_input', 'web_search', 'js_repl_reset']);
// Codex names its agent tools with a namespace in front (collaboration, multi_agent_v1), with or without a separator
const AGENT_TOOL_PREFIX = /^(?:collaboration|multi_agent_v1)(?:__|[._:/-])?/;
// the shells whose scripts pre-bash reads: client.json's shellDialect is powershell
const POWERSHELL_NAMES = new Set(['pwsh', 'powershell']);
// a turn without its prompt: stop.js only needs the closing text of the last answer
const TURN_PLACEHOLDER = '(this turn)';

function log(message) {
  if (!paths) return;
  try {
    paths.ensureTempDir();
    fs.appendFileSync(paths.LOG_FILE, `${new Date().toISOString()} codex-adapter: ${message}\n`);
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

// The fields this adapter reads, with defaults.
export function normalizePayload(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    session_id: firstText(input.session_id) || '',
    cwd: firstText(input.cwd) || process.cwd(),
    tool_name: firstText(input.tool_name) || '',
    tool_input: input.tool_input,
    permission_mode: PERMISSION_MODES.has(input.permission_mode) ? input.permission_mode : DEFAULT_MODE,
    raw_permission_mode: typeof input.permission_mode === 'string' ? input.permission_mode : '',
    // only in a call of a helper (Codex 0.134.0 and later): pre-bash.js keeps a push to the releaser
    agent_id: firstText(input.agent_id),
    agent_type: firstText(input.agent_type),
    source: firstText(input.source) || 'startup',
    prompt: firstText(input.prompt) || '',
    last_assistant_message: typeof input.last_assistant_message === 'string' ? input.last_assistant_message : '',
    stop_hook_active: input.stop_hook_active === true,
  };
}

// The kind of guard a tool needs: 'shell', 'edit', 'code' (refused), 'pass' (none), 'read' (any other tool) or null
// (no tool name).
export function toolKind(toolName) {
  const name = String(toolName || '').trim().toLowerCase();
  if (name === '') return null;
  if (SHELL_TOOLS.has(name)) return 'shell';
  if (EDIT_TOOLS.has(name)) return 'edit';
  if (CODE_TOOLS.has(name)) return 'code';
  if (PASS_TOOLS.has(name) || AGENT_TOOLS.has(name.replace(AGENT_TOOL_PREFIX, ''))) return 'pass';
  return 'read';
}

// The folder a shell call runs in: its workdir (relative to the session's folder), else the session's folder.
export function shellDirectory(toolInput, cwd) {
  const workdir = toolInput && typeof toolInput === 'object' ? firstText(toolInput.workdir) : undefined;
  return workdir ? path.resolve(cwd, workdir) : cwd;
}

// True when two paths name the same folder: Windows compares paths without regard to letter case.
export const isSameFolder = (first, second) => path.resolve(first).toLowerCase() === path.resolve(second).toLowerCase();

// True when a shell call runs PowerShell: no shell field, or a pwsh or powershell program (a path to it too).
export function runsPowerShell(toolInput) {
  const shell = toolInput && typeof toolInput === 'object' ? toolInput.shell : undefined;
  if (shell === undefined || shell === null || shell === '') return true;
  if (typeof shell !== 'string') return false;
  const program = path.win32.basename(shell.trim().replace(/^["']|["']$/g, '')).toLowerCase().replace(/\.exe$/, '');
  return POWERSHELL_NAMES.has(program);
}

// True when a tool input carries anything (a non-empty text, or an object with a field).
const hasInput = toolInput => (typeof toolInput === 'string' ? toolInput.trim() !== ''
  : Boolean(toolInput) && typeof toolInput === 'object' && Object.keys(toolInput).length > 0);

// The script of a shell call: tool_input.command as a text, or an argument list joined with spaces.
export function shellCommandOf(toolInput) {
  if (typeof toolInput === 'string') return toolInput;
  if (!toolInput || typeof toolInput !== 'object') return '';
  const command = toolInput.command ?? toolInput.cmd;
  if (Array.isArray(command)) return command.map(String).join(' ');
  return isText(command) ? command : '';
}

// Claude-hook edit payloads for an edit-type call: one per patched file, or the call's own file_path.
export function editPayloads(toolInput, directory, options = {}) {
  const patchText = patch.patchTextOf(toolInput);
  if (patchText !== null) return patch.editPayloads(patchText, directory, options);
  if (!toolInput || typeof toolInput !== 'object' || !isText(toolInput.file_path)) return [];
  return [{ tool_name: 'Edit', tool_input: { ...toolInput, file_path: path.resolve(directory, toolInput.file_path) } }];
}

// The text write_stdin types: chars (Codex's name), else input or text (a renamed field); undefined when none is set.
const stdinTextOf = toolInput => (toolInput && typeof toolInput === 'object'
  ? STDIN_TEXT_FIELDS.map(name => toolInput[name]).find(value => value !== undefined && value !== null) : undefined);

// True when a write_stdin call carries a field that is neither a text the adapter reads nor one of Codex's own
// non-text fields: its text may be there, under a name no guard reads.
const hasUnreadStdinField = toolInput => Boolean(toolInput) && typeof toolInput === 'object'
  && Object.entries(toolInput).some(([name, value]) => !STDIN_KNOWN_FIELDS.has(name) && hasInput(value));

// The text a shell tool runs: for write_stdin the chars (line breaks separate commands); null when the chars hold a
// control key (Ctrl-C, Tab, Escape ...), which would make the shell run other text than the hook checks, are no text,
// or are missing while another field carries something.
export function shellTextOf(toolName, toolInput) {
  if (String(toolName || '').toLowerCase() !== STDIN_TOOL) return shellCommandOf(toolInput);
  const chars = stdinTextOf(toolInput);
  if (chars === undefined) return hasUnreadStdinField(toolInput) ? null : '';
  if (typeof chars !== 'string') return null;
  return UNCHECKABLE_INPUT.test(chars) ? null : chars.replace(/\r\n?/g, '\n');
}

// a line end after which PowerShell reads on: a backtick, a pipe, && or a comma, or an opening bracket
const UNFINISHED_END = /(?:`|\||&&|,|[([{])\s*$/;
const HERE_STRING_OPENER = /^@(['"])[ \t]*\n/;

// True when PowerShell would still wait for more input after these lines, so the next call's text would be joined to
// them unchecked: an open quote, here-string or block comment, or an end that continues the line.
function leavesInputUnfinished(text) {
  let quote = '';
  let code = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const hereString = quote === '' && char === '@' ? HERE_STRING_OPENER.exec(text.slice(index)) : null;
    if (hereString) {
      // one literal block up to the line that starts with '@ or "@: quotes inside it open nothing
      const closing = text.indexOf(`\n${hereString[1]}@`, index + 2);
      if (closing === -1) return true;
      index = closing + 2;
      code += '""';
    } else if (quote === '' && text.startsWith('<#', index)) {
      const closing = text.indexOf('#>', index + 2);
      if (closing === -1) return true;
      index = closing + 1;
    } else if (quote === '' && char === '#' && /^$|[\s;&|(){}]/.test(text.charAt(index - 1))) {
      while (index + 1 < text.length && text[index + 1] !== '\n') index += 1;
    } else if (quote !== "'" && char === '`') {
      code += text.slice(index, index + 2);
      index += 1;
    } else {
      if (quote === '' && (char === "'" || char === '"')) quote = char;
      else if (quote === char) quote = '';
      code += char;
    }
  }
  return quote !== '' || UNFINISHED_END.test(code);
}

const isListCommand = toolInput => Boolean(toolInput) && typeof toolInput === 'object' && Array.isArray(toolInput.command ?? toolInput.cmd);

// The deadline of the event's guards (Date.now() milliseconds); handleEvent sets it for pre-tool, permission-request and post-tool.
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

// A guard's answer as { kind: 'allow' | 'deny' | 'ask', reason }: exit 2 with its stderr or a deny decision refuses, and
// so does a guard that did not answer (any status other than 0 and 2: missing, crashed, killed, out of time).
// True when a guard exited 0 and printed something that is no JSON: its decision is unknown.
function isUnreadable(result) {
  if (result.status !== 0 || result.stdout.trim() === '') return false;
  try {
    JSON.parse(result.stdout);
    return false;
  } catch {
    return true;
  }
}

export function verdictOf(result, scriptName = 'guard') {
  if (isUnreadable(result)) {
    const name = scriptName.replace(/\.js$/, '');
    return { kind: 'deny', reason: `hook ${name}: did not answer (its output cannot be read), so the call was not run. ${REINSTALL_HINT}` };
  }
  const answer = runner.guardAnswer(result);
  if (answer.kind !== 'failed') return { kind: answer.kind, reason: answer.reason || '' };
  const why = answer.detail || `exit ${result.status}`;
  const hint = answer.ranOutOfTime ? RETRY_HINT : REINSTALL_HINT;
  return { kind: 'deny', reason: `hook ${scriptName.replace(/\.js$/, '')}: did not answer (${why}), so the call was not run. ${hint}` };
}

const deny = reason => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });

// An ask of pre-bash: nothing when Codex's own prompt rules cover the script (Codex then asks), else a refusal.
export function askAnswer(command, reason, prefixes) {
  // null: the rules file cannot be read, so the plain form would be refused again
  if (prefixes === null) return deny(`hook pre-bash: ${reason}. ${RULES_MISSING_HINT}.`);
  if (asks.isCovered(command, prefixes)) return null;
  const spelling = asks.caseOnlyMatch(command, prefixes);
  const caseHint = spelling ? ` (Codex compares the exact letters: write \`${spelling}\`)` : '';
  const hasNoRule = !spelling && prefixes.length > 0 && asks.scriptCommands(command) && !asks.startsLikeRule(command, prefixes);
  const hint = hasNoRule ? NO_RULE_HINT : ASK_HINT;
  return deny(`hook pre-bash: ${reason}${caseHint}. ${hint}.`);
}

const UNREADABLE_EDIT = 'the Codex guard adapter found no file path in this edit (no "*** Add/Update/Delete File:" line '
  + 'and no file_path), so it was not run: write the patch with one such header line per file';
// Codex sends no PreToolUse for write_stdin text, so what is typed into a running shell or REPL is checked by nobody.
const interactiveRefusal = program => `hook codex-adapter: ${program} started bare goes on reading input itself, and what `
  + 'is later typed into it (write_stdin) reaches no guard, so it was not run. Use: pass the code inline (python -c, '
  + 'node -e, pwsh -Command) or run a script file';
// Any tty program can read later write_stdin text (also a script that runs its input), so a tty call is refused should
// Codex ever send the field; today's payload lacks it (docs/CLIENT-FACTS.md, Codex "`write_stdin`").
const TTY_SHELL_REFUSAL = 'hook codex-adapter: a tty call takes later input (write_stdin) that Codex runs without asking, '
  + 'so it was not run. Use: run the command without tty, each command as its own call';
const PARTIAL_LINE_REFUSAL = 'hook codex-adapter: this input does not end with a line break, so the line it starts could not be '
  + 'checked whole, and it was not sent. Use: send whole lines, each ending with a line break';
const UNFINISHED_INPUT_REFUSAL = 'hook codex-adapter: PowerShell would read on after this input (an open quote or here-string, or a '
  + 'line that ends with a backtick, pipe or bracket), so the next input would be joined to it unchecked, and it was not sent. '
  + 'Use: send each command whole in one call';
const UNCHECKABLE_INPUT_REFUSAL = 'hook codex-adapter: this input holds a control key (Ctrl-C, Tab, Escape ...), so the text the '
  + 'shell would run is unknown and it was not sent. Use: plain text and line breaks only';
const UNREADABLE_SHELL = 'the Codex guard adapter found no command text in this shell call (tool_input.command or cmd), '
  + 'so it was not run: tell the user, the Codex tool input may have changed';
const UNREADABLE_STDIN = 'the Codex guard adapter found no text it can read in this write_stdin call (chars), so it was '
  + 'not sent: tell the user, the Codex tool input may have changed';
const NO_TOOL_NAME = 'the Codex guard adapter found no tool name in this call (tool_name), so it was not run: tell the user, '
  + 'the Codex hook input may have changed';
const CODE_TOOL_REFUSAL = 'hook codex-adapter: this tool runs code that no guard can check, so it was not run. Use: the shell '
  + 'tool for commands and apply_patch for edits';
const OTHER_SHELL_REFUSAL = 'hook codex-adapter: this call names a shell other than PowerShell, and the guards read every '
  + 'command as PowerShell, so it was not run. Use: leave out the shell field (Codex then runs PowerShell)';
const SHELL_PATCH_NOT_INLINE = 'hook codex-adapter: this command runs apply_patch with a patch that is not written out in the '
  + 'command, so the files it changes cannot be checked, and it was not run. Use: the apply_patch tool; the whole patch text '
  + '("*** Begin Patch" ... "*** End Patch") inline after apply_patch is checked too, but a shell patch gets no lint or '
  + 'format check; where apply_patch is only a search word, write '
  + 'it as apply.patch, and where it is only text in a message, pass the message from a file (git commit -F <file>)';
const EXPANDING_PATCH_REFUSAL = 'hook codex-adapter: this apply_patch text is in an expanding string (@"..."@, "..." or a '
  + 'heredoc with an unquoted delimiter) and holds $ or a backtick, which the shell replaces before apply_patch reads it, '
  + 'so the files it changes cannot be checked, and it was not run. Use: the apply_patch tool; a literal @\'...\'@ '
  + '(single-quoted here-string) is checked too, but a shell patch gets no lint or format check';
const MOVED_PATCH_REFUSAL = 'hook codex-adapter: this command may change the folder before apply_patch and the patch names a file '
  + 'by a relative path, so the files it changes cannot be checked, and it was not run. Use: the apply_patch tool, or absolute '
  + 'paths in the patch';

// apply_patch run through the shell (Codex intercepts it as a command name, and an apply_patch program can run it too);
// a quote, bracket or separator before it counts, so wrappers such as pwsh -c 'apply_patch ...' are seen as well. A name
// with an extension that runs nothing (apply_patch.md, apply_patch.test.mjs) is a file, not a call.
const SHELL_PATCH = /(^|[\s;&|(){}"'`])apply_?patch\b(?!\.(?!(?:exe|bat|cmd|ps1|com)\b)[\w.-]+(?=$|[\s;&|(){},]|["'](?=$|[\s;&|(){},])))/gi;
// apply_patch called by path (C:/x/apply_patch.bat, .\apply_patch)
const SHELL_PATCH_PATH = /[\\/]apply_?patch(\.(exe|bat|cmd|ps1))?(?=$|[\s;|)"'`])/gi;
// the one accepted form: the patch text starts right after apply_patch (heredoc, here-string or quoted text); group 2
// is the quote of a heredoc's delimiter, group 3 the here-string or string opener
const SHELL_PATCH_INLINE = /(^|[\s;&|(){}"'`])apply_?patch\s+(?:<<-?\s*(['"]?)\w+\2[ \t]*\r?\n|(@?['"])[ \t]*\r?\n?)\s*\*\*\* Begin Patch/gi;
// matchAll, not test: these patterns carry the g flag
const countMatches = (pattern, text) => [...text.matchAll(pattern)].length;
// the characters that start a new statement or command (a wrapper's script block or subexpression included)
const STATEMENT_BREAK = /[;&|(){}\r\n]/;
// commands that only search or record text and never run one of their words: apply_patch as their argument is a
// word, not a call (rg -n apply_patch src, git -C x commit -m "fix apply_patch"); pre-bash blocks Select-String
const TEXT_ONLY_STATEMENT = /^(?:(?:rg|grep|fd)(?:\.exe)?|git(?:\.exe)?(?:\s+-C\s+(?:"[^"$`]*"|'[^']*'|[^\s"'$`@-][^\s"'$`]*))?\s+(?:log|show|commit|add|diff|grep)|gh(?:\.exe)?\s+(?:pr|issue)\s+(?:create|edit|comment))\s/i;
// options that run a program named in the command: rg --pre, git grep -O and --open-files-in-pager, fd -x, -X and
// --exec. A statement with one is no text-only command, nor is a git grep or fd one with a variable or splat before the
// word, which may be such an option.
const RUNS_PROGRAM_OPTION = [
  // git -c sets a config value (an alias, a pager); only -C, which names a folder, is text-only
  /^[Gg][Ii][Tt](?:\.[Ee][Xx][Ee])?\s+-c\s/,
  /^rg\b[\s\S]*\s--pre\b/i,
  /^git\b[\s\S]*\sgrep(?=\s)[\s\S]*(?:[\s"'](?:-[A-Za-z]*O|--op)|[$`@])/,
  /^fd\b[\s\S]*(?:[\s"'](?:-[A-Za-z]*[xX]|--exec)|[$`@])/,
];
// what PowerShell (or a shell's heredoc) replaces in an expanding string: variables, subexpressions, escapes
const EXPANSION_MARK = /[$`]/;
const PATCH_END_LINE = '*** End Patch';
// the text of an inline patch: its lines are file content, not commands
const PATCH_BODY = /\*\*\* Begin Patch[\s\S]*?\*\*\* End Patch/g;
// what changes the folder of a later command: a folder command as a word (cd.., cd\ and cd~ too, quoted or in a wrapper's
// script), a drive on its own (D:), pwsh's -WorkingDirectory (-wd and its beginnings from -wo on, not --workers or
// --workspace) and .NET's current directory; each match starts at that word
const FOLDER_CHANGE = new RegExp([
  /(?<=^|[\s;&|(){}"'`])(?:cd|chdir|sl|set-location|push-location|pushd|pop-location|popd)(?=$|[\s;&|(){}"'`.\\/~])/,
  /(?<=^|[;&|(){}"'\r\n])\s*[a-z]:(?=\s*(?:$|[;&|(){}"'\r\n]))/,
  /(?<=\s)--?(?:wd|wo(?:r(?:k(?:i[a-z]*)?)?)?)(?=[\s:=])/,
  /CurrentDirectory/,
].map(pattern => pattern.source).join('|'), 'gi');
// a path that names the same file from every folder: a drive or share path (from / on a system without drives)
const isFixedPath = filePath => /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(filePath) || (path.sep === '/' && filePath.startsWith('/'));

// Where the statement that holds command[endIndex] starts. The text of a single-quoted string, a @'...'@ here-string
// and a heredoc with a quoted delimiter is literal (a commit message with a line break or a bracket in it is one
// statement); a double-quoted string breaks at the same characters as the plain text, since $( ) in it runs code. A
// quote in a comment (# don't) opens no string.
function statementStart(command, endIndex) {
  let start = 0;
  let quote = null;
  for (let index = 0; index < endIndex; index++) {
    const char = command[index];
    const atLineStart = index === 0 || command[index - 1] === '\n';
    if (quote === "'") {
      if (char === "'") quote = null;
    } else if (quote === "@'") {
      if (char === "'" && command[index + 1] === '@' && atLineStart) { quote = null; index++; }
    } else if (quote === '@"') {
      if (char === '"' && command[index + 1] === '@' && atLineStart) { quote = null; index++; }
      else if (STATEMENT_BREAK.test(char)) start = index + 1;
    } else if (quote === '"') {
      if (char === '`') index++;
      else if (char === '"') quote = null;
      else if (STATEMENT_BREAK.test(char)) start = index + 1;
    } else if (quote === '#') {
      if (char === '\n') quote = null;
      if (STATEMENT_BREAK.test(char)) start = index + 1;
    } else if (char === '`') {
      index++;
    } else if (char === '#' && /^$|[\s;&|(){}<]/.test(command.charAt(index - 1))) {
      quote = '#';
    } else if (char === '@' && /^@['"][ \t]*\r?\n/.test(command.slice(index, index + 8))) {
      quote = `@${command[index + 1]}`;
      index++;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === '<') {
      const heredoc = /^<<-?\s*'(\w+)'[ \t]*\r?\n/.exec(command.slice(index));
      const close = heredoc ? command.indexOf(`\n${heredoc[1]}`, index + heredoc[0].length - 1) : -1;
      if (heredoc && (close === -1 || close >= endIndex)) return start;
      if (heredoc) index = close + heredoc[1].length;
    } else if (STATEMENT_BREAK.test(char)) {
      start = index + 1;
    }
  }
  return start;
}

// True when the word at this index is only an argument of a search or commit command, which starts its statement.
function isTextArgument(command, index) {
  const statement = command.slice(statementStart(command, index), index).trimStart();
  return TEXT_ONLY_STATEMENT.test(statement) && !RUNS_PROGRAM_OPTION.some(pattern => pattern.test(statement));
}

// True when an apply_patch word (a SHELL_PATCH match) is only such an argument: it follows a space or a quote.
function isTextWord(command, match) {
  return /^[\s"']$/.test(match[1]) && isTextArgument(command, match.index + match[1].length);
}

// The apply_patch calls of a shell command: each apply_patch word in a command position and each apply_patch path.
function shellPatchCalls(command) {
  const calls = [...command.matchAll(SHELL_PATCH)].filter(match => !isTextWord(command, match));
  return calls.length + countMatches(SHELL_PATCH_PATH, command);
}

// True when the inline patch is in an expanding string (@"..."@, "..." or a heredoc with an unquoted delimiter) and
// holds $ or a backtick up to its end line: the shell replaces them before apply_patch reads the text, so the guards
// would check other paths than the ones patched ($env:CODEX_HOME/hooks.json is a project path as written).
function expandsPatchText(command) {
  const [inline] = command.matchAll(SHELL_PATCH_INLINE);
  if (!inline) return false;
  const [, before, heredocQuote, opener] = inline;
  const expands = opener === undefined ? heredocQuote === '' : opener.endsWith('"');
  if (!expands) return false;
  const start = inline.index + before.length;
  const end = command.indexOf(PATCH_END_LINE, start);
  return EXPANSION_MARK.test(command.slice(start, end === -1 ? command.length : end));
}

// True when the folder may have changed before the patch runs and the patch names a file (a move target too) relative
// to it: the guards read such a name from the folder the call starts in. Only the text before the inline patch counts
// (an earlier "*** Begin Patch" is a word of another command), and a folder word in a commit message or a search does not.
function patchesFromOtherFolder(command, patchText) {
  const [inline] = command.matchAll(SHELL_PATCH_INLINE);
  const beforePatch = command.slice(0, inline.index);
  if (![...beforePatch.matchAll(FOLDER_CHANGE)].some(match => !isTextArgument(beforePatch, match.index))) return false;
  return patch.parsePatch(patchText).some(file => [file.filePath, ...file.moveTargets].some(name => !isFixedPath(name)));
}

// Codex cannot ask about a patch, so a patch that deletes a file is refused: Remove-Item as a plain command makes it ask
// where a prompt rule covers that command (a path with spaces, quotes or other characters has no such form).
function patchDeletion(patchText, directory) {
  const deleted = patchText === null ? [] : patch.parsePatch(patchText).filter(file => file.action === 'Delete');
  if (deleted.length === 0) return null;
  const targets = deleted.map(file => path.resolve(directory, file.filePath).replace(/\\/g, '/'));
  const target = targets.join(', ');
  const command = `Remove-Item ${targets[0]}`;
  // the path must stay one word: a path with a space would split into two files to delete
  const commands = asks.scriptCommands(command);
  const isOneWord = commands !== null && commands.length === 1 && commands[0].length === 2;
  // one Remove-Item form names one file, so several deleted files go through the chat
  const prefixes = asks.installedPrefixes(RULES_ROOT);
  let use = 'ask the user in chat to delete it (no plain Remove-Item form of this path reaches Codex\'s prompt)';
  if (prefixes === null) use = `ask the user in chat to delete it (${RULES_FILE_NAME} is missing: install.ps1 -Clients codex writes it again)`;
  else if (isOneWord && targets.length === 1 && asks.isCovered(command, prefixes)) use = `run \`${command}\` as a plain command so Codex asks the user`;
  return deny(`hook pre-edit-write: deleting ${target} needs the user's confirmation, and Codex cannot ask about a patch, so `
    + `it was not run. Use: ${use}`);
}

function checkEdits(edits, base, cwd, patchText = null) {
  if (edits.length === 0) return deny(UNREADABLE_EDIT);
  const verdict = verdictOf(runGuard('pre-edit-write.js', [], patch.editCall(base, edits), cwd), 'pre-edit-write.js');
  if (verdict.kind !== 'allow') return deny(verdict.reason);
  // only after every edit is allowed, so a foreign file gets the foreign-folder reason, not a Remove-Item hint
  return patchDeletion(patchText, cwd);
}

// The file that keeps a session's folder: PreToolUse and PermissionRequest carry a call's workdir as cwd, only
// SessionStart, UserPromptSubmit and Stop the session's (docs/CLIENT-FACTS.md, "Payload, shell tool"). Its name is one
// sweep.js deletes after a week.
function sessionFolderFile(sessionId) {
  const safeId = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '');
  return paths && safeId !== '' ? path.join(paths.TEMP_DIR, `session-${safeId}.folder.start`) : null;
}

function keepSessionFolder(payload) {
  const file = sessionFolderFile(payload.session_id);
  if (!file) return;
  try {
    paths.ensureTempDir();
    fs.writeFileSync(file, payload.cwd);
  } catch (error) {
    logFailure(`session folder: ${describeError(error)}`);
  }
}

function sessionFolderOf(sessionId) {
  const file = sessionFolderFile(sessionId);
  try {
    return file ? fs.readFileSync(file, 'utf8') || null : null;
  } catch {
    return null;
  }
}

// True when the folder a shell call runs in is one the call chose: another than the session's. Without a known session
// folder it is a folder the call's workdir field names, or one inside another client's folder (a folder above one may be
// where the session started).
function isChosenFolder(directory, payload) {
  const sessionFolder = sessionFolderOf(payload.session_id);
  if (sessionFolder) return !isSameFolder(directory, sessionFolder);
  return !isSameFolder(directory, payload.cwd) || Boolean(foreign && foreign.foreignRootOfPath(path.resolve(directory)));
}

// The refusal for a workdir in or above another client's folder (pre-read.js reads it as a path); null when it passes.
function checkWorkdir(directory, base) {
  const readPayload = { ...base, tool_name: 'Read', tool_input: { path: directory } };
  const verdict = verdictOf(runGuard('pre-read.js', [], readPayload, base.cwd), 'pre-read.js');
  return verdict.kind === 'allow' ? null : deny(verdict.reason);
}

// A patch written through the shell (apply_patch <<'EOF') is checked like the apply_patch tool; apply_patch with no
// patch text in the command is refused, and so is one that names relative paths after a folder change; a patch text
// that only appears in another command (rg "*** Begin Patch") is left to pre-bash.
function checkShellPatch(command, base, directory) {
  const patchCalls = shellPatchCalls(command);
  const runsPatch = patchCalls > 0;
  // apply_patch reads one patch: it must be called once, with its patch text right after it
  if (runsPatch && (patchCalls !== 1 || countMatches(SHELL_PATCH_INLINE, command) !== 1)) return deny(SHELL_PATCH_NOT_INLINE);
  if (runsPatch && expandsPatchText(command)) return deny(EXPANDING_PATCH_REFUSAL);
  const patchText = patch.patchTextOf(command);
  if (patchText === null) return runsPatch ? deny(SHELL_PATCH_NOT_INLINE) : null;
  if (runsPatch && patchesFromOtherFolder(command, patchText)) return deny(MOVED_PATCH_REFUSAL);
  const edits = patch.editPayloads(patchText, directory);
  return edits.length > 0 || runsPatch ? checkEdits(edits, base, directory, patchText) : null;
}

// Every check of a shell call up to pre-bash.js, shared by the PreToolUse and PermissionRequest hooks. Either
// { early: true, answer } (a refusal, or null for an empty call: nothing more to check) or { early: false, verdict, ... }
// with pre-bash's verdict.
function checkShell(payload, guardBase, { reuseAllowed = false } = {}) {
  const command = shellTextOf(payload.tool_name, payload.tool_input);
  const isStdin = String(payload.tool_name).toLowerCase() === STDIN_TOOL;
  const finish = answer => ({ early: true, answer });
  if (command === null) return finish(deny(isStdin && typeof stdinTextOf(payload.tool_input) !== 'string' ? UNREADABLE_STDIN : UNCHECKABLE_INPUT_REFUSAL));
  if (!isStdin && payload.tool_input && payload.tool_input.tty === true) return finish(deny(TTY_SHELL_REFUSAL));
  if (!isStdin && !runsPowerShell(payload.tool_input)) return finish(deny(OTHER_SHELL_REFUSAL));
  // no input at all: the field may have another name now, so what runs is unknown
  const isMissing = payload.tool_input === undefined || payload.tool_input === null;
  if (command.trim() === '') return finish(isMissing || (hasInput(payload.tool_input) && !isStdin) ? deny(UNREADABLE_SHELL) : null);
  if (isStdin && !command.endsWith('\n')) return finish(deny(PARTIAL_LINE_REFUSAL));
  if (isStdin && leavesInputUnfinished(command)) return finish(deny(UNFINISHED_INPUT_REFUSAL));
  const directory = shellDirectory(payload.tool_input, payload.cwd);
  const fingerprint = shellCallFingerprint(isStdin, command, directory, payload);
  if (reuseAllowed && wasAllowedByPreTool(payload.session_id, fingerprint)) {
    return { early: false, verdict: { kind: 'allow' }, runsPatch: false, remembered: true };
  }
  if (isChosenFolder(directory, payload)) {
    const refusal = checkWorkdir(directory, guardBase);
    if (refusal) return finish(refusal);
  }
  const base = { ...guardBase, cwd: directory };
  const patchRefusal = checkShellPatch(command, base, directory);
  if (patchRefusal) return finish(patchRefusal);
  const bareInterpreter = interpreters.bareInterpreterOf(shellPatchCalls(command) > 0 ? command.replace(PATCH_BODY, '') : command);
  if (bareInterpreter) return finish(deny(interactiveRefusal(bareInterpreter)));
  const shellPayload = { ...base, tool_name: 'PowerShell', tool_input: { command } };
  const verdict = verdictOf(runGuard('pre-bash.js', [], shellPayload, directory), 'pre-bash.js');
  // an edit written through the shell is still an edit (the permission hook keeps plan mode read-only)
  const runsPatch = shellPatchCalls(command) > 0 || patch.patchTextOf(command) !== null;
  return { early: false, verdict, command, isStdin, shellPayload, directory, runsPatch, fingerprint };
}

// A shell call pre-bash allowed is remembered for a short time, so PermissionRequest, which Codex runs for the same call,
// does not run every guard again. The fingerprint holds what the guards judge (the text, typed or run) and where.
const ALLOWED_CALL_TTL_MS = 30000;
const MAX_REMEMBERED_CALLS = 8;

function shellCallFingerprint(isStdin, command, directory, payload) {
  const judged = [isStdin ? 'stdin' : 'shell', command, directory, payload.session_id, payload.permission_mode, payload.agent_type];
  return crypto.createHash('sha256').update(JSON.stringify(judged)).digest('hex');
}

function allowedCallsPath(sessionId) {
  const safeId = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  return path.join(paths.TEMP_DIR, `codex-allowed-${safeId}.json`);
}

// The calls remembered for the session that are still fresh: [{ hash, at }]; none when unreadable.
function freshAllowedCalls(sessionId) {
  try {
    const calls = JSON.parse(fs.readFileSync(allowedCallsPath(sessionId), 'utf8'));
    return Array.isArray(calls) ? calls.filter(call => call && Date.now() - call.at <= ALLOWED_CALL_TTL_MS) : [];
  } catch {
    return [];
  }
}

function rememberAllowedCall(sessionId, hash) {
  if (!paths) return;
  try {
    paths.ensureTempDir();
    const calls = [...freshAllowedCalls(sessionId), { hash, at: Date.now() }].slice(-MAX_REMEMBERED_CALLS);
    fs.writeFileSync(allowedCallsPath(sessionId), JSON.stringify(calls));
  } catch (error) {
    logFailure(`pre-tool: could not remember the call: ${describeError(error)}`);
  }
}

function wasAllowedByPreTool(sessionId, hash) {
  return Boolean(paths) && timeLeftMs() > 0 && freshAllowedCalls(sessionId).some(call => call.hash === hash);
}

function preShell(payload, guardBase) {
  const checked = checkShell(payload, guardBase);
  if (checked.early) return checked.answer;
  const { verdict, command, isStdin, shellPayload, directory } = checked;
  if (verdict.kind === 'deny') return deny(verdict.reason);
  // only a call the guards are silent about: an ask left to Codex's prompt must still show that prompt
  if (verdict.kind === 'allow' && !checked.runsPatch) rememberAllowedCall(payload.session_id, checked.fingerprint);
  if (verdict.kind === 'ask') {
    // Codex matches no prompt rule for an argv list or for write_stdin text, so no rule covers them
    const prefixes = isStdin || isListCommand(payload.tool_input) ? [] : asks.installedPrefixes(RULES_ROOT);
    const answer = askAnswer(command, verdict.reason, prefixes);
    if (answer) return answer;
  }
  // one file create or stat here; only the call that claims the interval's run starts sweep.js --orphans, detached
  if (quickSweep && quickSweep.quickRunDue()) startDetached('sweep.js', ['--orphans']);
  return null;
}

// Codex's file tools under the names pre-read.js gives its search and listing rules (docs/CLIENT-FACTS.md, Codex):
// grep_files { pattern, include, path } searches the working directory without a path, list_dir { dir_path } lists a
// folder, read_file { file_path } reads one.
const FILE_TOOLS = new Map([['grep_files', 'Grep'], ['list_dir', 'List'], ['read_file', 'Read']]);

// Any other tool (view_image, read_file, an MCP tool ...): its input as it is to pre-read.js, which checks every text
// in it as a path, so a path or file URL of another client's folder is refused.
function preRead(payload, base) {
  const readPayload = { ...base, tool_name: FILE_TOOLS.get(String(payload.tool_name).trim().toLowerCase()) || payload.tool_name,
    // pre-read.js skips a plain string input, so it goes in as an object
    tool_input: typeof payload.tool_input === 'string' ? { input: payload.tool_input } : payload.tool_input };
  const verdict = verdictOf(runGuard('pre-read.js', [], readPayload, payload.cwd), 'pre-read.js');
  if (verdict.kind === 'allow') return null;
  // the command of an MCP tool: Codex's prompt rules cover its own shell tool only
  return deny(verdict.kind === 'ask' ? `hook pre-bash: ${verdict.reason}. ${ASK_HINT}.` : verdict.reason);
}

// True for Codex's own file tools called with no input at all: the field may have another name now.
function hasLostInput(payload) {
  const name = payload.tool_name.trim().toLowerCase();
  if (!FILE_TOOLS.has(name) && name !== 'view_image') return false;
  return payload.tool_input === undefined || payload.tool_input === null;
}

const UNREADABLE_INPUT = 'the Codex guard adapter found no input in this call (tool_input), so it was not run: tell the user, '
  + 'the Codex tool input may have changed';

// What every guard gets of a call.
function guardBaseOf(payload) {
  const { cwd, session_id, permission_mode, agent_id, agent_type } = payload;
  return { cwd, session_id, permission_mode, agent_id, agent_type };
}

function preTool(payload) {
  const kind = toolKind(payload.tool_name);
  const base = guardBaseOf(payload);
  if (kind === null) return deny(NO_TOOL_NAME);
  if (kind === 'shell') return preShell(payload, base);
  if (kind === 'edit') return checkEdits(editPayloads(payload.tool_input, payload.cwd), base, payload.cwd, patch.patchTextOf(payload.tool_input));
  if (kind === 'code') return deny(CODE_TOOL_REFUSAL);
  if (kind === 'read') return hasLostInput(payload) ? deny(UNREADABLE_INPUT) : preRead(payload, base);
  return null;
}

// True for a tool of the read kind that only reads: Codex's own read tools, or a name that only reads. An MCP tool
// (mcp__server__tool) needs the read verb in its tool part, since a server may be named "search".
function onlyReads(toolName) {
  const name = toolName.trim();
  if (FILE_TOOLS.has(name.toLowerCase()) || name.toLowerCase() === 'view_image') return true;
  return readOnly.isReadOnlyName(name.split('__').pop());
}

// PermissionRequest: Codex is about to show its approval prompt. The call is approved (no prompt) only when every guard
// is silent about it and it is a shell call, an edit, a known read or text-only tool or a name that only reads; anything else prints nothing, so Codex's prompt stays (also for an ask-first command, whose prompt
// may be exactly the one a prompt rule asks for). A refusal needs no answer here: PreToolUse refuses it.
// The modes in which Codex lets edits run; a mode that is unknown or missing (what /plan sends is not probed) approves none.
const EDIT_APPROVAL_MODES = new Set(['default', 'acceptEdits', 'dontAsk', 'bypassPermissions']);
const approvesEdits = payload => EDIT_APPROVAL_MODES.has(payload.raw_permission_mode);
// Codex's question tool (client.json questionTools), kept here too so a missing or broken client.json never makes it an
// approved tool; compared in lower case, as toolKind reads names
const QUESTION_TOOLS = ['request_user_input'];

function userDecisionTools() {
  const questionNames = ((client && client.questionTools) || []).map(tool => String(tool.name).toLowerCase());
  return new Set([...questionNames, ...QUESTION_TOOLS]);
}

function isApproved(payload, base, kind) {
  if (kind === 'shell') {
    const checked = checkShell(payload, base, { reuseAllowed: true });
    if (checked.early || checked.verdict.kind !== 'allow') return false;
    if (checked.remembered) log(`permission-request: ${payload.tool_name} was checked by pre-tool`);
    return !checked.runsPatch || approvesEdits(payload);
  }
  // plan mode (and any mode not known to allow edits) stays read-only: no edit is approved there
  if (kind === 'edit') {
    if (!approvesEdits(payload)) return false;
    return checkEdits(editPayloads(payload.tool_input, payload.cwd), base, payload.cwd, patch.patchTextOf(payload.tool_input)) === null;
  }
  if (kind === 'read') return onlyReads(payload.tool_name) && !hasLostInput(payload) && preRead(payload, base) === null;
  // the user's own answer to a question always stays with the user
  return kind === 'pass' && !userDecisionTools().has(payload.tool_name.trim().toLowerCase());
}

function permissionRequest(payload) {
  const kind = toolKind(payload.tool_name);
  const base = guardBaseOf(payload);
  if (!isApproved(payload, base, kind)) return null;
  // the tool name and mode only, never the input
  log(`permission-request: approved ${payload.tool_name} (${payload.permission_mode})`);
  return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } };
}

// The note for a file post-edit-write.js did not check (no time left, or it did not answer); '' when it answered.
function uncheckedNote(result, filePath) {
  if (!isFailed(result)) return '';
  return `hook post-edit-write: ${filePath} was not checked after the edit (${failureDetail(result)}): check it yourself`;
}

function postTool(payload) {
  if (toolKind(payload.tool_name) !== 'edit') return null;
  const notes = [];
  for (const edit of editPayloads(payload.tool_input, payload.cwd, { includeDeleted: false })) {
    const result = runGuard('post-edit-write.js', [], { cwd: payload.cwd, session_id: payload.session_id, ...edit }, payload.cwd);
    const text = result.status === EXIT_BLOCK ? result.stderr.trim() : runner.contextOf(result) || uncheckedNote(result, edit.tool_input.file_path);
    if (text) notes.push(text);
  }
  if (notes.length === 0) return null;
  return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: notes.join('\n') } };
}

// A guard script in a process of its own that Codex does not wait for.
function startDetached(scriptName, args) {
  try {
    const child = spawn(process.execPath, [path.join(GUARDS_DIR, scriptName), ...args], {
      stdio: 'ignore', detached: true, windowsHide: true, env: childEnvironment(),
      // not the project folder, which Windows could then not delete
      cwd: os.homedir(),
    });
    child.on('error', error => logFailure(`${scriptName} ${args.join(' ')}: ${error.message}`));
    child.unref();
  } catch (error) {
    logFailure(`${scriptName} ${args.join(' ')}: ${describeError(error)}`);
  }
}

// Plain text: Codex adds a SessionStart hook's stdout to the context.
function sessionStart(payload) {
  keepSessionFolder(payload);
  const started = runGuard('session-start.js', [], { session_id: payload.session_id, cwd: payload.cwd, source: payload.source }, payload.cwd);
  const failure = isFailed(started) ? `session-start failed (${failureDetail(started)}): ${REINSTALL_HINT}` : '';
  const startText = started.stdout.trim();
  // a plain run, not --report: only a plain run queues what it finds for the next prompt (--report prints it where nobody reads)
  if (payload.source === 'startup') startDetached('sweep.js', []);
  // session-start.js prints the workflow line among its lines
  return [ACTIVE_LINE, failure, startText].filter(Boolean).join('\n');
}

// The file pre-compact leaves for the session's next prompt (the compact note goes out with it).
function compactMarkerPath(sessionId) {
  const safeId = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  return path.join(paths.TEMP_DIR, `codex-compacted-${safeId}`);
}

// PreCompact: no PreCompact answer is known to reach the model, and SessionStart is not recorded to come with source
// "compact" on Codex, so a marker file carries client.json's compactNote to the session's next prompt, whose
// additionalContext reaches the model.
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
  keepSessionFolder(payload);
  const compactNote = takeCompactMarker(payload.session_id) && client ? client.compactNote : '';
  const note = runGuard('user-prompt-submit.js', [], {
    session_id: payload.session_id, cwd: payload.cwd, permission_mode: payload.permission_mode, prompt: payload.prompt,
  }, payload.cwd).stdout.trim();
  const text = [compactNote, note].filter(Boolean).join('\n');
  return text ? { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } } : null;
}

// The transcript lines stop.js reads (Claude's shape) for a turn that ended with this answer. Without the answer
// stop.js cannot tell whether the turn ended with a question: a turn that ends with one makes it skip the wip and
// uncommitted checks, so only the attribution check runs (the safe side: no false block while the user is asked).
export function transcriptFor(lastAssistantMessage) {
  const known = isText(lastAssistantMessage) && lastAssistantMessage.trim() !== '';
  if (!known) log('stop: no last assistant message: using a closing-question stand-in, so the wip and uncommitted checks are skipped');
  const text = known ? lastAssistantMessage : 'answer unknown: attribution check only?';
  return [
    { type: 'user', message: { content: [{ type: 'text', text: TURN_PLACEHOLDER }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text }] } },
  ];
}

function stop(payload) {
  if (!paths) return null;
  paths.ensureTempDir();
  const safeId = String(payload.session_id).replace(/[^A-Za-z0-9_-]/g, '') || 'unknown';
  const transcriptPath = path.join(paths.TEMP_DIR, `codex-transcript-${safeId}-${process.pid}.jsonl`);
  try {
    fs.writeFileSync(transcriptPath, `${transcriptFor(payload.last_assistant_message).map(line => JSON.stringify(line)).join('\n')}\n`);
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
  try {
    if (paths) fs.rmSync(compactMarkerPath(payload.session_id), { force: true });
    const folderFile = sessionFolderFile(payload.session_id);
    if (folderFile) fs.rmSync(folderFile, { force: true });
    if (paths) fs.rmSync(allowedCallsPath(payload.session_id), { force: true });
  } catch (error) {
    logFailure(`session-end: ${describeError(error)}`);
  }
  startDetached('sweep.js', []);
  return null;
}

const HANDLERS = { 'pre-tool': preTool, 'permission-request': permissionRequest, 'post-tool': postTool, 'session-start': sessionStart, prompt,
  'pre-compact': preCompact, stop, 'session-end': sessionEnd };

// The answer for one event: a text or an object to print on stdout, or null. Throws for an unknown event.
// `startedAt` is when Codex started the hook (Date.now() milliseconds): the deadlines of pre-tool, permission-request and post-tool count from
// there.
export function handleEvent(eventName, rawPayload, startedAt = Date.now()) {
  const handler = HANDLERS[eventName];
  if (!handler) throw new Error(`unknown event ${eventName}; known: ${Object.keys(HANDLERS).join(', ')}`);
  if (loadError) throw loadError;
  const timeoutSec = EVENT_TIMEOUTS_SEC[eventName];
  eventDeadline = timeoutSec ? startedAt + timeoutSec * 1000 - DEADLINE_MARGIN_MS : Infinity;
  return handler(normalizePayload(rawPayload));
}

// The stdout text for an event: a failing pre-tool refuses the call (a guard that cannot run must not let it through),
// any other failing event prints nothing.
function answerText(eventName, stdinText, startedAt = Date.now()) {
  try {
    const text = String(stdinText || '').replace(/^﻿/, '');
    const answer = handleEvent(eventName, text.trim() === '' ? {} : JSON.parse(text), startedAt);
    if (answer === null || answer === '') return '';
    return typeof answer === 'string' ? answer : JSON.stringify(answer);
  } catch (error) {
    logFailure(`${eventName}: ${describeError(error)}`);
    if (eventName !== 'pre-tool') return '';
    return JSON.stringify(deny(`the Codex guard adapter failed (${error.message}), so the call was not run; the details are in hooks.log in the client's temp folder: tell the user`));
  }
}

function main() {
  let stdinText = '';
  try {
    stdinText = fs.readFileSync(0, 'utf8');
  } catch (error) {
    logFailure(`stdin: ${describeError(error)}`);
  }
  const output = answerText(process.argv[2], stdinText, Date.now() - process.uptime() * 1000);
  if (output) fs.writeSync(1, output);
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
