// The shared files of a per-repo install (tools/install-repo.mjs): .claude/settings.json and .mcp.json hold the repo's own
// values beside ours. What an install added is recorded in the lock file, so an update replaces and a removal takes out
// exactly those values, and a value the repo set itself always wins.

const LAUNCHER_PATH = '/.claude/hooks/cloud-hook.cjs';
// No `args` and no shell variable: Copilot CLI reads .claude/settings.json too, ignores `args` and runs `command` in
// PowerShell on Windows; a `node` without its script fails there, and a failing hook refuses every tool call.
const LAUNCHER_COMMAND = `node -e "require((process.env.CLAUDE_PROJECT_DIR||process.cwd())+'${LAUNCHER_PATH}')"`;
const SETUP_HOOK_TIMEOUT_S = 300;
// sweep.js stops leftover processes of a PC; a container is thrown away
const PC_ONLY_HOOKS = new Set(['sweep.js']);
const HOOK_COMMAND = /hooks\/cc\/([\w-]+\.js)"/;
const VALUE_TABLES = ['env', 'attribution'];

// The rendered hooks as launcher calls that read the same in bash, PowerShell and cmd.
export function cloudHooks(hooks, hasSetup) {
  const result = {};
  for (const [event, entries] of Object.entries(hooks)) {
    for (const entry of entries) {
      const handlers = entry.hooks.map(handler => [HOOK_COMMAND.exec(handler.command)?.[1], handler])
        .filter(([file]) => file && !PC_ONLY_HOOKS.has(file))
        .map(([file, handler]) => ({ ...handler, command: `${LAUNCHER_COMMAND} ${file}` }));
      if (handlers.length > 0) (result[event] ??= []).push({ ...entry, hooks: handlers });
    }
  }
  if (hasSetup) {
    const setup = { type: 'command', command: `${LAUNCHER_COMMAND} setup`, timeout: SETUP_HOOK_TIMEOUT_S };
    (result.SessionStart ??= []).push({ matcher: 'startup|resume', hooks: [setup] });
  }
  return result;
}

// in the command, or in the `args` of an install before 2027-01-01
const isOwnHookEntry = entry => (entry.hooks ?? []).some(handler => [handler.command, ...(handler.args ?? [])].some(text => String(text).includes(LAUNCHER_PATH)));

const isSame = (first, second) => JSON.stringify(first) === JSON.stringify(second);

function withoutSame(table, recorded) {
  return Object.fromEntries(Object.entries(table ?? {}).filter(([key, value]) => !(Object.hasOwn(recorded ?? {}, key) && isSame(recorded[key], value))));
}

function foreignHooks(hooks) {
  const kept = Object.entries(hooks ?? {}).map(([event, entries]) => [event, entries.filter(entry => !isOwnHookEntry(entry))]);
  return Object.fromEntries(kept.filter(([, entries]) => entries.length > 0));
}

// Everything of ours as a record: what an install without a record (before 2027-01-01) is taken to have added.
export function recordOfSource(source, mcpServers) {
  return { env: source.env ?? {}, attribution: source.attribution ?? {}, outputStyle: source.outputStyle, deny: source.permissions.deny, mcpServers };
}

// What an install adds to the repo's own values.
export function addedValues(ownSettings, ownServers, source, mcpServers) {
  const missing = (incoming, own) => Object.fromEntries(Object.entries(incoming ?? {}).filter(([key]) => !Object.hasOwn(own ?? {}, key)));
  return {
    env: missing(source.env, ownSettings.env),
    attribution: missing(source.attribution, ownSettings.attribution),
    ...(ownSettings.outputStyle === undefined ? { outputStyle: source.outputStyle } : {}),
    deny: source.permissions.deny.filter(rule => !(ownSettings.permissions?.deny ?? []).includes(rule)),
    mcpServers: missing(mcpServers, ownServers),
  };
}

// The settings with our values taken out; emptied parts stay, so an update keeps the order of the file.
export function ownSettings(settings, recorded) {
  const own = { ...settings };
  for (const table of VALUE_TABLES) if (own[table]) own[table] = withoutSame(own[table], recorded[table]);
  if (recorded.outputStyle !== undefined && own.outputStyle === recorded.outputStyle) own.outputStyle = undefined;
  if (own.permissions?.deny) own.permissions = { ...own.permissions, deny: own.permissions.deny.filter(rule => !recorded.deny.includes(rule)) };
  if (own.hooks) own.hooks = foreignHooks(own.hooks);
  return own;
}

export const ownServers = (servers, recorded) => withoutSame(servers, recorded.mcpServers);

// The repo's own settings stay: its keys win, its deny rules and hooks are kept beside ours.
export function mergeSettings(existing, source, hasSetup) {
  const merged = { ...existing };
  for (const table of VALUE_TABLES) merged[table] = { ...source[table], ...existing[table] };
  merged.outputStyle = existing.outputStyle ?? source.outputStyle;
  merged.permissions = { ...existing.permissions, deny: [...new Set([...(existing.permissions?.deny ?? []), ...source.permissions.deny])] };
  const hooks = foreignHooks(existing.hooks);
  for (const [event, entries] of Object.entries(cloudHooks(source.hooks, hasSetup))) hooks[event] = [...(hooks[event] ?? []), ...entries];
  merged.hooks = hooks;
  return merged;
}

const isEmptyPart = value => value === undefined || (typeof value === 'object' && value !== null && Object.keys(value).length === 0);

// The same object without parts that hold nothing; null when nothing is left.
export function withoutEmptyParts(document) {
  const kept = Object.entries(document)
    .map(([key, value]) => [key, key === 'permissions' && value ? withoutEmptyParts(value) ?? undefined : value])
    .filter(([, value]) => !isEmptyPart(value));
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}
