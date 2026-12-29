// Replays the Bash, PowerShell and Monitor commands of this PC's Claude Code transcripts through two versions of the pre-bash
// hook (a git ref, default HEAD, and the working tree) and lists every command whose verdict changed. Run it after a
// pre-bash change, before committing: new blocks are likely false blocks of real work, new allows are weakened rules.
// Each command runs in the folder it ran in (the transcript's cwd), so rules that depend on the work folder are judged
// as in real use; a folder that no longer exists is replaced by the repo.
// Local only, never in CI: it reads the transcripts under <config dir>/projects (CLAUDE_CONFIG_DIR or ~/.claude). The
// working-tree hook is a scratch render of the claude client (tools/render.mjs). Secrets in the commands and reasons it
// prints are masked as in the process reports (redactCommandLine of core/hooks/cc/procscan.js).
//
// usage: node tools/replay-pre-bash.mjs [--base <git ref>] [--limit <n>] [--mode <permission mode>] [--strict]
// --mode: the permission_mode of every payload (default, plan, bypassPermissions, ...; default "default").
// --strict: new allows also fail the run (exit 3).
// Exit 0 = no new blocks; 1 = new blocks, new timeouts (a hook run past its 10 s) or new errors (an exit code other
// than 0 and 2) found; 2 = no comparison: bad arguments, no commands in the transcripts, the base hook could not be read
// or failed on some command, or the replay itself failed (one line says why); 3 = only new allows found, with --strict.
// A refusal of plan mode counts as a block. A command blocked by both hooks with another rule text is a changed rule.
// The last line counts the new allows.
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { isMainModule } from './main-module.mjs';
import { phraseMap, REPO_DIR, renderTo } from './render.mjs';

// A base ref's hook, as the Claude render installs it: core/hooks/cc/ with the Claude client.json and the ask list
// next to it (paths from the repo root; refs before the hooks moved to core/ are not supported).
const HOOK_SOURCE_DIR = 'core/hooks/cc';
const BASE_EXTRA_FILES = [
  ['clients/claude/files/hooks/cc/client.json', 'client.json'],
  ['core/policy/shell-policy.json', 'shell-policy.json'],
];
const BASE_PHRASES = 'clients/claude/phrases.json';
// a slot of a source file (tools/render.mjs fills it from the client's phrases), and how deep one may hold others
const SLOT = /\{\{agents:([\w-]+)\}\}/g;
const SLOT_DEPTH = 5;
const CLIENT = 'claude';
const DEFAULT_LIMIT = 2000;
const DEFAULT_MODE = 'default';
const CONCURRENCY = 4;
// the pre-bash timeout in clients/claude/files/settings.json
const HOOK_TIMEOUT_MS = 10000;
const SHOWN_COMMAND_CHARS = 200;
const SHOWN_REASON_CHARS = 160;
// the tools the pre-bash hook runs for in clients/claude/files/settings.json
const SHELL_TOOLS = new Set(['Bash', 'PowerShell', 'Monitor']);
const USAGE = 'usage: node tools/replay-pre-bash.mjs [--base <git ref>] [--limit <n>] [--mode <permission mode>] [--strict]';
const EXIT_NEW_ALLOWS = 3;
const CHANGE_LABELS = ['new blocks', 'new timeouts', 'new errors', 'new asks', 'new allows', 'changed rules'];

function parseArguments(argv) {
  const options = { base: 'HEAD', limit: DEFAULT_LIMIT, mode: DEFAULT_MODE, strict: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--base' && argv[index + 1]) options.base = argv[++index];
    else if (arg === '--limit' && Number(argv[index + 1]) > 0) options.limit = Number(argv[++index]);
    else if (arg === '--mode' && argv[index + 1]) options.mode = argv[++index];
    else if (arg === '--strict') options.strict = true;
    else {
      console.error(USAGE);
      process.exit(2);
    }
  }
  return options;
}

function gitShow(ref, repoPath) {
  return execFileSync('git', ['-C', REPO_DIR, 'show', `${ref}:${repoPath}`], { encoding: 'utf8' });
}

// A source text with its slots filled from the phrases of the same ref, so a hint reads as the installed hook prints it.
function fillSlots(text, phrases) {
  let filled = text;
  for (let depth = 0; depth < SLOT_DEPTH && filled.search(SLOT) >= 0; depth++) {
    filled = filled.replace(SLOT, (slot, name) => phrases.get(name) ?? slot);
  }
  return filled;
}

// The base hook (with every module it requires, client.json and the ask list) written to a fresh temp folder.
function extractBaseHook(ref, folder) {
  // --full-tree: paths from the repo root, whatever the current folder
  const listing = execFileSync('git', ['-C', REPO_DIR, 'ls-tree', '--full-tree', '--name-only', ref, `${HOOK_SOURCE_DIR}/`], { encoding: 'utf8' });
  const files = listing.split('\n').filter(repoPath => repoPath.endsWith('.js')).map(repoPath => [repoPath, path.basename(repoPath)]);
  if (files.length === 0) throw new Error(`no ${HOOK_SOURCE_DIR}/*.js at ${ref}`);
  const phrases = phraseMap(JSON.parse(gitShow(ref, BASE_PHRASES)), BASE_PHRASES);
  for (const [repoPath, fileName] of [...files, ...BASE_EXTRA_FILES]) {
    fs.writeFileSync(path.join(folder, fileName), fillSlots(gitShow(ref, repoPath), phrases));
  }
  return path.join(folder, 'pre-bash.js');
}

// Unique shell commands from the transcripts in `projectsDir`, newest transcript first: at most `limit` of them, and how
// many were found. Every .jsonl below a project's folder counts: a subagent's transcript is in <session>/subagents/, a
// workflow's deeper.
function collectCommands(projectsDir, limit) {
  const seen = new Map();
  for (const project of fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir) : []) {
    const folder = path.join(projectsDir, project);
    if (!fs.statSync(folder).isDirectory()) continue;
    for (const file of fs.readdirSync(folder, { recursive: true }).filter(name => name.endsWith('.jsonl'))) {
      const fullPath = path.join(folder, file);
      collectFromTranscript(fullPath, fs.statSync(fullPath).mtimeMs, seen);
    }
  }
  const newestFirst = [...seen.values()].sort((left, right) => right.time - left.time);
  return { cases: newestFirst.slice(0, limit), found: newestFirst.length };
}

// Adds the shell commands of one transcript to `seen`: key -> { tool, command, background, cwd, time }, cwd null when the
// line has none. A command started in the background may wait where a foreground one may not, so the two are two entries.
export function collectFromTranscript(filePath, time, seen) {
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    if (!line.includes('"tool_use"')) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const content = entry?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const item of content) {
      const command = item?.input?.command;
      if (item?.type !== 'tool_use' || !SHELL_TOOLS.has(item.name) || typeof command !== 'string') continue;
      // the same command in another folder can get another verdict, so it is replayed once per folder
      const cwd = typeof entry.cwd === 'string' && entry.cwd !== '' ? entry.cwd : null;
      const background = item.input.run_in_background === true;
      const key = `${item.name}\u0000${background}\u0000${cwd}\u0000${command}`;
      if (!seen.has(key) || seen.get(key).time < time) seen.set(key, { tool: item.name, command, background, cwd, time });
    }
  }
}

// The folder a replayed command runs in: the recorded one while it exists, else the repo.
export function replayFolder(recordedCwd) {
  const exists = Boolean(recordedCwd) && fs.existsSync(recordedCwd) && fs.statSync(recordedCwd).isDirectory();
  return exists ? recordedCwd : REPO_DIR;
}

// The decision a hook prints as JSON with exit code 0 (ask, or deny in plan mode) and its reason; {} when it prints none.
function printedDecision(stdout) {
  try {
    const { permissionDecision: decision, permissionDecisionReason: reason } = JSON.parse(stdout).hookSpecificOutput;
    return { decision, reason };
  } catch {
    return {};
  }
}

// One hook run: exit code, whether it asked or refused by its JSON, the rule (its first stderr line, else that JSON's
// reason), and whether it ran out of the hook's timeout in settings.json (Claude Code then lets the command run).
export function runHook(hookPath, current, mode) {
  const folder = replayFolder(current.cwd);
  const toolInput = { command: current.command, ...(current.background ? { run_in_background: true } : {}) };
  return new Promise(resolve => {
    // AGENT_SWEEP_NO_CHILD: a replayed call must not start a real orphan sweep, as a real shell call would
    const env = { ...process.env, AGENT_SWEEP_NO_CHILD: '1' };
    const child = spawn(process.execPath, [hookPath], { cwd: folder, env, timeout: HOOK_TIMEOUT_MS });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('close', (code, signal) => {
      const { decision, reason } = printedDecision(stdout);
      const rule = stderr.trim().split('\n')[0] || (decision === 'deny' && reason) || '';
      resolve({ code, timedOut: signal !== null, asks: decision === 'ask', denies: decision === 'deny',
        reason: signal !== null ? `no verdict within ${HOOK_TIMEOUT_MS / 1000} s` : rule });
    });
    // a hook that exits before reading all of stdin closes the pipe: the write error is not a result
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ tool_name: current.tool, tool_input: toolInput, cwd: folder, permission_mode: mode }));
  });
}

// Any exit code but 0 (allow or ask) and 2 (block) is an error: the hook crashed, and Claude Code lets the command run.
export function verdict(result) {
  if (result.timedOut) return 'timeout';
  if (result.code === 2 || result.denies) return 'block';
  if (result.code !== 0) return 'error';
  return result.asks ? 'ask' : 'allow';
}

// The working tree's hook, as the claude render installs it, written to a fresh temp folder.
function renderCurrentHook(folder) {
  renderTo(CLIENT, folder);
  return path.join(folder, 'hooks', 'cc', 'pre-bash.js');
}

// The label and text of how one command's verdict changed, or null when it did not. `before` and `after` are runHook
// results. Two blocks with another rule text (the first stderr line) are a changed rule: a refactor swapped the rule
// that refuses the command. `mask` takes the secrets out of a text, before it is cut: a reason may quote the command.
export function classifyChange(current, before, after, mask) {
  const was = verdict(before);
  const now = verdict(after);
  const reasonOf = result => mask(result.reason).slice(0, SHOWN_REASON_CHARS);
  if (was === now && (now !== 'block' || before.reason === after.reason)) return null;
  const shown = `${current.tool} | ${mask(current.command.replace(/\s+/g, ' ')).slice(0, SHOWN_COMMAND_CHARS)}`;
  if (was === now) return ['changed rules', `${shown}\n    was: ${reasonOf(before)}\n    now: ${reasonOf(after)}`];
  if (now === 'block') return ['new blocks', `${shown}\n    -> ${reasonOf(after)}`];
  if (now === 'timeout') return ['new timeouts', `${shown} (was ${was})`];
  if (now === 'error') return ['new errors', `${shown} (exit ${after.code}: ${reasonOf(after)})`];
  if (now === 'ask') return ['new asks', `${shown} (was ${was})`];
  return ['new allows', `${shown} (was ${was}: ${reasonOf(before)})`];
}

// The exit code of a finished replay (see the header); `changes` maps each label to its list.
export function exitCodeFor(changes, baseErrors, strict) {
  if (baseErrors > 0) return 2;
  if (changes['new blocks'].length + changes['new timeouts'].length + changes['new errors'].length > 0) return 1;
  return strict && changes['new allows'].length > 0 ? EXIT_NEW_ALLOWS : 0;
}

async function compareAll(cases, baseHook, currentHook, mode) {
  const { redactCommandLine } = createRequire(import.meta.url)(path.join(path.dirname(currentHook), 'procscan.js'));
  const changes = Object.fromEntries(CHANGE_LABELS.map(label => [label, []]));
  let baseErrors = 0;
  let next = 0;
  const worker = async () => {
    while (next < cases.length) {
      const current = cases[next++];
      const [before, after] = await Promise.all([runHook(baseHook, current, mode), runHook(currentHook, current, mode)]);
      if (verdict(before) === 'error') baseErrors += 1;
      const change = classifyChange(current, before, after, redactCommandLine);
      if (change) changes[change[0]].push(change[1]);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { changes, baseErrors };
}

// The comparison of the options, printed; the exit code (see the header).
async function replay(options, tempFolder) {
  const baseFolder = path.join(tempFolder, 'base');
  fs.mkdirSync(baseFolder, { recursive: true });
  const projectsDir = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  const { cases, found } = collectCommands(projectsDir, options.limit);
  if (cases.length === 0) throw new Error(`no shell commands in the transcripts below ${projectsDir}`);
  let baseHook;
  try {
    baseHook = extractBaseHook(options.base, baseFolder);
  } catch (error) {
    throw new Error(`cannot read the pre-bash hook at ${options.base}: ${error.message}`);
  }
  const currentHook = renderCurrentHook(path.join(tempFolder, 'current'));
  const { changes, baseErrors } = await compareAll(cases, baseHook, currentHook, options.mode);
  console.log(`replayed ${cases.length} unique commands (mode ${options.mode}): ${options.base} hook vs working tree`);
  console.log(`found ${found} unique commands in the transcripts${cases.length < found ? `; the newest ${cases.length} were replayed (--limit)` : ''}`);
  for (const [label, lines] of Object.entries(changes)) console.log(`\n${label.toUpperCase()} (${lines.length})${lines.length ? `:\n${lines.join('\n')}` : ''}`);
  if (baseErrors > 0) {
    // a base that crashes makes every comparison with it meaningless
    console.error(`\nthe ${options.base} hook failed (exit code other than 0 and 2) on ${baseErrors} commands: see its hooks.log`);
  }
  const strictNote = options.strict ? 'exit 3' : 'exit 3 with --strict';
  console.log(`\n${changes['new allows'].length} new allows (weakened rules; ${strictNote}), ${changes['new blocks'].length} new blocks, ${changes['changed rules'].length} changed rules`);
  return exitCodeFor(changes, baseErrors, options.strict);
}

async function main(argv) {
  const options = parseArguments(argv);
  const tempFolder = path.join(os.tmpdir(), 'claude', `replay-${crypto.randomBytes(6).toString('hex')}`);
  try {
    process.exitCode = await replay(options, tempFolder);
  } catch (error) {
    // node's own exit code for an uncaught error is 1, which stands for new blocks here
    console.error(`the replay failed: ${error.message.split('\n')[0]}`);
    process.exitCode = 2;
  } finally {
    removeFolder(tempFolder);
  }
}

// (a folder an antivirus still holds changes nothing about the result)
function removeFolder(folder) {
  try {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (error) {
    console.error(`${folder} could not be deleted: ${error.message}`);
  }
}

// Importing the file (for its pure functions, in tests) must not run the replay.
if (isMainModule(import.meta.url)) await main(process.argv.slice(2));
