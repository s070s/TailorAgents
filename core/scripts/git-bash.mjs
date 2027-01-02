// How heavy.mjs and land.mjs start a command line in bash (with pipefail, and on Windows quoted for Git Bash), how
// they stop it with everything it started, and where a command line's exit status can hide a failure.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

// The arguments and the extra spawn options. Node quotes for programs of the Microsoft C runtime, which halve a doubled
// backslash only before a quote; Git Bash's own runtime (MSYS2) halves every pair inside the quotes. So for Git Bash the
// command is quoted here, as Git for Windows does for its sh, and Node passes it on as written; then the program name
// needs its quotes too (its folder can hold a space). A bare `bash` can be WSL's launcher, which reads Node's form.
export function bashCommand(bash, command, platform = process.platform) {
  const options = ['-o', 'pipefail', '-c'];
  if (platform !== 'win32' || !path.win32.isAbsolute(bash)) return { args: [...options, command], spawnOptions: {} };
  return {
    args: [...options, `"${command.replace(/["\\]/g, '\\$&')}"`],
    spawnOptions: { windowsVerbatimArguments: true, argv0: `"${bash}"` },
  };
}

// The operators of a bash line, the longer ones first, and those among them that send output or take input elsewhere.
const OPERATORS = ['<<<', '<<-', '&>>', ';;&', '||', '&&', ';;', ';&', '|&', '<<', '>>', '&>', '>&', '<&', '>|', '<>', ';', '&', '|', '(', ')', '<', '>', '\n'];
const REDIRECTS = new Set(['<<<', '<<-', '<<', '&>>', '>>', '&>', '>&', '<&', '>|', '<>', '<', '>']);
const COMPOUND_OPENERS = new Set(['if', 'for', 'while', 'until', 'select', 'case']);
const COMPOUND_CLOSERS = new Set(['fi', 'done', 'esac']);
const COMMAND_PREFIXES = new Set(['then', 'do', 'else', 'elif', '!', 'time']);
const ASSIGNMENT_WORD = /^[A-Za-z_]\w*=/;
// after "||" these end with 0 whatever failed before them: they only report
const SWALLOWING_COMMANDS = new Set(['echo', 'printf', 'true', ':', 'cat', 'tail', 'head']);
// these do not fail by themselves, so nothing is lost when a ";" follows one
const SAFE_COMMANDS = new Set(['echo', 'printf', 'true', ':', 'export', 'unset', 'set']);
// an "exit" with this argument ends with a failure whatever ran before it
const FAILING_NUMBER = /^[1-9]\d*$/;

// The place of the quote that ends the one at `start`, or -1. In double quotes and $'...' a backslash escapes, and a
// $(...) in double quotes has quotes of its own.
function quoteEnd(command, start) {
  const quote = command[start];
  const escapes = quote !== "'" || command[start - 1] === '$';
  for (let at = start + 1; at < command.length; at++) {
    if (escapes && command[at] === '\\') at++;
    else if (quote === '"' && command.startsWith('$(', at)) {
      const inner = bashTokens(command, at + 2, ')');
      if (!inner) return -1;
      at = inner.end;
    } else if (command[at] === quote) return at;
  }
  return -1;
}

// The words (as written) and operators of a bash line from `start`, comments and here-document bodies left out; quoted
// text and $(...) stay inside their word. With `closing` it ends at that ")". null when a quote or $( stays open.
function bashTokens(command, start = 0, closing = '') {
  const tokens = [];
  const hereDocuments = [];
  let word = null;
  let depth = 0;
  const endWord = () => {
    if (word !== null) tokens.push({ word });
    word = null;
  };
  for (let at = start; at < command.length; at++) {
    const character = command[at];
    const operator = OPERATORS.find(candidate => command.startsWith(candidate, at));
    if (character === '\\') {
      // an escaped line end only continues the line
      if (command[at + 1] !== '\n') word = (word ?? '') + command.slice(at, at + 2);
      at++;
    } else if (character === "'" || character === '"' || character === '`') {
      const end = quoteEnd(command, at);
      if (end === -1) return null;
      word = (word ?? '') + command.slice(at, end + 1);
      at = end;
    } else if (command.startsWith('$(', at) || (word === null && command.startsWith('((', at))) {
      // $(...) and ((...)) hold no separator of this line
      const inner = bashTokens(command, at + (character === '$' ? 2 : 1), ')');
      if (!inner) return null;
      word = (word ?? '') + command.slice(at, inner.end + 1);
      at = inner.end;
    } else if (character === '#' && word === null) {
      const lineEnd = command.indexOf('\n', at);
      at = (lineEnd === -1 ? command.length : lineEnd) - 1;
    } else if (operator) {
      // the 2 of 2>&1 is no word of the command
      if (REDIRECTS.has(operator) && /^\d+$/.test(word ?? '')) word = null;
      endWord();
      if (operator === ')' && closing && depth === 0) return { tokens, end: at };
      if (operator === '(') depth++;
      if (operator === ')') depth--;
      tokens.push({ operator });
      at += operator.length - 1;
      if (operator === '<<' || operator === '<<-') {
        const delimiter = /^[ \t]*\\?(["']?)([^\s;&|<>()"']+)\1/.exec(command.slice(at + 1));
        if (delimiter) {
          hereDocuments.push({ end: delimiter[2], stripsTabs: operator === '<<-' });
          at += delimiter[0].length;
        }
      } else if (operator === '\n') {
        for (const { end, stripsTabs } of hereDocuments.splice(0)) {
          while (at + 1 < command.length) {
            const next = command.indexOf('\n', at + 1);
            const line = command.slice(at + 1, next === -1 ? command.length : next);
            at = next === -1 ? command.length : next;
            if ((stripsTabs ? line.replace(/^\t+/, '') : line) === end) break;
          }
        }
      }
    } else if (/\s/.test(character)) {
      endWord();
    } else {
      word = (word ?? '') + character;
    }
  }
  endWord();
  return closing ? null : { tokens, end: command.length };
}

// The commands of the tokens with the operators between them and the groups around them: { words, redirected },
// { operator, nested }, { opens } and { closes }, both with the kind of group. nested: inside if, for, while, case or a
// function body.
function bashItems(tokens) {
  const items = [];
  const groups = [];
  let current = null;
  let isFunctionNext = false;
  const startCommand = () => {
    current = { words: [], redirected: false };
    items.push(current);
  };
  for (let index = 0; index < tokens.length; index++) {
    const { word, operator } = tokens[index];
    if (operator && REDIRECTS.has(operator)) {
      if (!current) startCommand();
      current.redirected = true;
      // the word after it is its target; a here-document's delimiter is gone already
      if (operator !== '<<' && operator !== '<<-' && tokens[index + 1]?.word !== undefined) index++;
    } else if (operator) {
      current = null;
      if (operator === '(') {
        groups.push(isFunctionNext ? 'function' : 'paren');
        isFunctionNext = false;
        items.push({ opens: groups.at(-1) });
      } else if (operator === ')') {
        // the ")" of a case pattern closes nothing
        if (groups.at(-1) === 'paren' || groups.at(-1) === 'function') items.push({ closes: groups.pop() });
      } else {
        items.push({ operator, nested: groups.some(kind => kind === 'compound' || kind === 'function') });
      }
    } else if (current) {
      current.words.push(word);
    } else if (tokens[index + 1]?.operator === '(' && tokens[index + 2]?.operator === ')') {
      isFunctionNext = true;
      index += 2;
    } else if (word === 'function') {
      isFunctionNext = true;
      index += tokens[index + 2]?.operator === '(' ? 3 : 1;
    } else if (word === '{' || COMPOUND_OPENERS.has(word)) {
      groups.push(isFunctionNext ? 'function' : word === '{' ? 'brace' : 'compound');
      isFunctionNext = false;
      items.push({ opens: groups.at(-1) });
    } else if (word === '}' || COMPOUND_CLOSERS.has(word)) {
      items.push({ closes: groups.pop() });
    } else if (word === '[[') {
      // its && and || are tests, not separators
      startCommand();
      current.words.push(word);
      while (index + 1 < tokens.length && tokens[index].word !== ']]') current.words.push(tokens[++index].word ?? tokens[index].operator);
    } else if (!COMMAND_PREFIXES.has(word)) {
      startCommand();
      current.words.push(word);
    }
  }
  return items;
}

const unquoted = word => (word ?? '').replace(/["']/g, '');
const commandName = command => unquoted(command.words.find(word => !ASSIGNMENT_WORD.test(word)));
// the argument of an "exit" command, null for any other item
const exitArgumentOf = item => (item?.words && commandName(item) === 'exit' ? unquoted(item.words.slice(1).join(' ')) : null);
// "exit" and "exit $?" end with the status of what ran before them
const isPassedOn = argument => argument === '' || argument === '$?';

function swallows(command) {
  return SWALLOWING_COMMANDS.has(commandName(command)) || exitArgumentOf(command) === '0';
}

// What a "||" before the item at `index` gives up: the name of what follows it when that only reports and ends with 0.
function swallowedBy(items, index) {
  while (items[index]?.operator === '\n') index++;
  const first = items[index];
  if (first?.words) return swallows(first) ? commandName(first) : null;
  if (!first?.opens) return null;
  const inside = [];
  for (let depth = 0; index < items.length; index++) {
    if (items[index].opens) depth++;
    if (items[index].closes !== undefined && --depth === 0) break;
    if (items[index].words) inside.push(items[index]);
  }
  // an exit behind a report passes the report's 0 on
  const isSwallowed = inside.length > 0 && inside.every((command, at) => swallows(command) || (at > 0 && isPassedOn(exitArgumentOf(command))));
  return isSwallowed ? commandName(inside[0]) : null;
}

// Whether what follows a "||" at `index` ends the shell with a failure: an exit, or a { } group that ends in one with a
// number. The exit of a ( ) group leaves the shell running.
function endsShell(items, index) {
  while (items[index]?.operator === '\n') index++;
  const first = items[index];
  const argument = exitArgumentOf(first);
  if (argument !== null) return isPassedOn(argument) || FAILING_NUMBER.test(argument);
  if (first?.opens !== 'brace') return false;
  let last = null;
  for (let depth = 0; index < items.length; index++) {
    const item = items[index];
    if (item.opens) depth++;
    if (item.closes !== undefined && --depth === 0) break;
    const before = items[index - 1];
    // only a command of the group itself that nothing can skip: behind its "{", a ";" or a line break
    if (item.words) last = depth === 1 && (before.opens || before.operator === ';' || before.operator === '\n') ? item : null;
  }
  return FAILING_NUMBER.test(exitArgumentOf(last) ?? '');
}

// Where a bash command line's exit status can hide a failure: the first separator outside quotes behind which a command
// can fail unseen, as text for a message ('";"', 'a line break', '"&"', '"|| echo"'), else null. Not counted: ";" and
// line breaks in if, for, while, case or a function; after "set -e" (but behind "&&"); a status saved and returned
// ("t; rc=$?; ...; exit $rc"); a left side that cannot fail (echo, export, NAME=value) or ends in "|| exit"; in front
// of "exit 1" or a last "false". Read for the forms an agent writes: what a quoted command line (bash -c "a; b") holds
// stays unseen, and it does not read PowerShell.
export function unseenFailure(command) {
  const line = bashTokens(command);
  // an open quote is a syntax error, which fails by itself
  if (!line) return null;
  const items = bashItems(line.tokens);
  const last = items.findLast(item => item.words);
  const exitArgument = last && commandName(last) === 'exit' ? unquoted(last.words.slice(1).join(' ')) : '';
  let stopsOnFailure = false;
  let isStatusKept = false;
  const outer = [];
  // the list a separator would end: its commands, whether it holds "&&" or another operator, and whether it ends in an
  // "|| exit" that fails
  const emptyList = () => ({ commands: [], hasAnd: false, isChain: false, isStopping: false });
  let list = emptyList();
  for (const [index, item] of items.entries()) {
    const { operator } = item;
    if (item.words) {
      list.commands.push(item);
      if (commandName(item) === 'set' && outer.length === 0) {
        const flags = item.words.slice(1).join(' ');
        if (/(?:^|\s)-[a-zA-Z]*e|-o errexit/.test(flags)) stopsOnFailure = true;
        if (/(?:^|\s)\+[a-zA-Z]*e|\+o errexit/.test(flags)) stopsOnFailure = false;
      }
    } else if (item.opens) {
      outer.push(list);
      list = emptyList();
    } else if (item.closes !== undefined) {
      list = outer.pop() ?? emptyList();
      // defining a function cannot fail; any other group stands for what it ran
      if (item.closes !== 'function') list.commands.push({});
    } else if (operator === '&&' || operator === '|' || operator === '|&') {
      list.hasAnd ||= operator === '&&';
      list.isChain = true;
      list.isStopping = false;
    } else if (operator === '||') {
      list.isChain = true;
      list.isStopping = endsShell(items, index + 1);
      const swallower = swallowedBy(items, index + 1);
      if (swallower) return `"|| ${swallower}"`;
    } else if (operator === '&') {
      return '"&"';
    } else if (operator === ';' || operator === '\n') {
      const previous = items[index - 1]?.operator;
      // a line break after "&&", "||" or "|" only continues the line
      if (previous === '&&' || previous === '||' || previous === '|' || list.commands.length === 0) continue;
      const next = items.slice(index + 1).find(later => later.operator !== ';' && later.operator !== '\n');
      const [only] = list.commands;
      const isSafeLeft = list.commands.length === 1 && !list.isChain && only.words !== undefined && !only.redirected
        && !only.words.some(word => /\$\(|`/.test(word)) && (commandName(only) === '' || SAFE_COMMANDS.has(commandName(only)));
      const savedName = next?.words?.length === 1 ? /^([A-Za-z_]\w*)=["']?\$\?["']?$/.exec(next.words[0])?.[1] : undefined;
      const returnsStatus = isPassedOn(exitArgumentOf(next));
      isStatusKept ||= Boolean(savedName) && new RegExp(`\\b${savedName}\\b`).test(exitArgument);
      // what follows fails on its own, so the line cannot end with 0
      const failsNext = FAILING_NUMBER.test(exitArgumentOf(next) ?? '') || Boolean(next?.words && next === last && commandName(next) === 'false');
      // before a closing word or at the end it only ends the command
      const isSeparator = next !== undefined && next.closes === undefined && !item.nested;
      if (isSeparator && !isSafeLeft && !list.isStopping && !failsNext && !isStatusKept && !returnsStatus && !(stopsOnFailure && !list.hasAnd)) {
        return operator === ';' ? '";"' : 'a line break';
      }
      list = emptyList();
    }
  }
  return null;
}

const PROCESS_TABLE_TIMEOUT_MS = 10000;
const KILL_TIMEOUT_MS = 30000;
const WINDOWS_PROCESSES_SCRIPT = "Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate | ForEach-Object { '{0} {1} {2}' -f $_.ProcessId, $_.ParentProcessId, $(if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }) }";

// The numbers of each output line that matches; none when the program is missing or does not end in time.
function numbersFromOutput(program, args, pattern) {
  const output = spawnSync(program, args, { encoding: 'utf8', windowsHide: true, timeout: PROCESS_TABLE_TIMEOUT_MS }).stdout || '';
  return output.split(/\r?\n/).map(line => pattern.exec(line)).filter(Boolean).map(match => match.slice(1).map(Number));
}

// Every process with its parent and its start time (ms since 1970, 0 when Windows does not say).
function windowsProcesses() {
  for (const shell of ['pwsh', 'powershell.exe']) {
    const rows = numbersFromOutput(shell, ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PROCESSES_SCRIPT], /^(\d+) (\d+) (\d+)$/);
    if (rows.length > 0) return rows.map(([pid, parentPid, startedAt]) => ({ pid, parentPid, startedAt }));
  }
  return [];
}

// Git Bash's own process table, in Windows PIDs. The Windows parent of a program under timeout or a nested bash is a
// copy of the shell that has ended already; only this table still names the program above it.
function gitBashProcesses(bash) {
  // the columns are PID, PPID, PGID and WINPID, after a letter for a stopped process
  const rows = numbersFromOutput(bash, ['--noprofile', '--norc', '-c', '/usr/bin/ps'], /^\s*(?:[A-Z]\s+)?(\d+)\s+(\d+)\s+\d+\s+(\d+)\s/);
  const windowsPids = new Map(rows.map(([pid, , windowsPid]) => [pid, windowsPid]));
  return rows.map(([, parentPid, windowsPid]) => ({ pid: windowsPid, parentPid: windowsPids.get(parentPid) }));
}

// The PIDs of the process and everything it started, each parent before its children.
function windowsTree(rootPid, bash) {
  const processes = windowsProcesses();
  const startTimes = new Map(processes.map(entry => [entry.pid, entry.startedAt]));
  // a parent that started after its child is another program that got a reused PID
  const links = processes.filter(entry => entry.startedAt >= (startTimes.get(entry.parentPid) ?? 0));
  // read last, right before the kill: taskkill /T finds by itself what Windows links to these processes meanwhile
  if (bash) links.push(...gitBashProcesses(bash));
  const tree = new Set([rootPid]);
  // the loop also visits what it adds to the set
  for (const pid of tree) {
    for (const link of links) if (link.parentPid === pid && link.pid !== process.pid) tree.add(link.pid);
  }
  return [...tree];
}

// Kills a process and everything it started. Windows has no process groups, and taskkill /T follows only Windows' own
// parent links, which break below Git Bash programs. So the tree is collected first, from both process tables: a killed
// parent takes its links with it. Where a table cannot be read (bash is null without Git Bash), taskkill /T still finds
// what it can. Elsewhere the process leads a group of its own (detached) and the group gets the signal.
export function killProcessTree(pid, bash) {
  if (process.platform === 'win32') {
    const processIds = windowsTree(pid, bash).flatMap(treePid => ['/PID', String(treePid)]);
    // a taskkill that hangs must not hold the caller's cleanup for ever
    spawnSync('taskkill', ['/T', '/F', ...processIds], { stdio: 'ignore', windowsHide: true, timeout: KILL_TIMEOUT_MS });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // the group is already gone
  }
}
