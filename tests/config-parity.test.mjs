// The native configs of OpenCode, Copilot and Codex are written by hand; these checks tie them to each other and to
// the shared lists: every agent file and MCP config of a render is a guard root, the MCP servers and the agent role
// descriptions are the same in every client, and OpenCode's native read rules give the verdict of secrets.js.
// The guard lists of every client.json are compared with a copy written out here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { renderClients } from './support/rendered-clients.mjs';
import { readFrontmatter, readJson } from './support/tree-files.mjs';
import { parseToml } from '../tools/toml-merge.mjs';

const codexConfigOf = target => parseToml(fs.readFileSync(path.join(target.treeDir, 'config.toml'), 'utf8')).data;

const [claude, opencode, copilot, codex] = renderClients(['claude', 'opencode', 'copilot', 'codex']);
const secrets = createRequire(import.meta.url)(path.join(opencode.treeDir, 'hooks', 'cc', 'secrets.js'));

const MCP_CONFIG_FILE = { opencode: 'opencode.json', copilot: 'mcp-config.json', codex: 'config.toml' };

function isGuardRoot(target, relativePath) {
  return target.client.guardFiles.some(name => (name.endsWith('/') ? relativePath.startsWith(name) : relativePath === name));
}

// A time budget for a script and flag set that the adapter never starts describes a run that does not happen.
test('every hook time budget of Copilot and Codex names a script and flags that its adapter starts', () => {
  for (const target of [copilot, codex]) {
    const source = fs.readFileSync(path.join(target.treeDir, 'hooks', `${target.id}-adapter.mjs`), 'utf8');
    for (const key of Object.keys(target.client.hookBudgetsMs)) {
      for (const word of key.split(' ')) assert.ok(source.includes(`'${word}'`), `${target.id}: ${key}`);
    }
  }
});

test('every rendered agent file and MCP config of each client is a guard root (OXPCFG-02)', () => {
  for (const target of [claude, opencode, copilot, codex]) {
    const agentsDir = path.join(target.treeDir, 'agents');
    if (fs.existsSync(agentsDir)) {
      for (const name of fs.readdirSync(agentsDir)) {
        assert.ok(isGuardRoot(target, `agents/${name}`), `${target.id}: agents/${name}`);
      }
    }
    const mcpFile = MCP_CONFIG_FILE[target.id];
    if (mcpFile) assert.ok(isGuardRoot(target, mcpFile), `${target.id}: ${mcpFile}`);
  }
});

// The guard lists of each client.json, written out here on purpose: the hook suites build their cases from client.json
// itself, so an entry that is lost there takes its cases with it. A change of a list is made in both places.
const COPILOT_STORES = ['config.json', 'providers.json', 'mcp-oauth-config/', 'mcp-secrets/'];
const OPENCODE_DATA_STORES = ['auth.json', 'mcp-auth.json', 'opencode.db', 'opencode.db-wal', 'opencode.db-shm',
  'opencode-next.db', 'opencode-next.db-wal', 'opencode-next.db-shm'];
const HELPERS = ['searcher', 'researcher', 'planner', 'implementer', 'writer', 'media-maker', 'tester', 'reviewer',
  'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst'];
const GUARD_LISTS = {
  claude: {
    credentialPaths: ['<config>/.credentials.json', '~/.claude.json', '<config>/.claude.json'],
    configsWithSecrets: ['<config>/settings.json'],
    guardFiles: ['settings.json', ...HELPERS.map(name => `agents/${name}.md`)],
    guardSwitches: ['disableAllHooks'],
  },
  opencode: {
    credentialPaths: [
      ...OPENCODE_DATA_STORES.map(name => `~/.local/share/opencode/${name}`),
      ...OPENCODE_DATA_STORES.map(name => `$XDG_DATA_HOME/opencode/${name}`),
      '<config>/service.json', '$OPENCODE_CONFIG_DIR/service.json', '~/.local/state/opencode/service.json',
      '$XDG_STATE_HOME/opencode/service.json',
    ],
    configsWithSecrets: ['<config>/opencode.json', '<config>/opencode.jsonc', '<config>/env.json'],
    guardFiles: ['opencode.json', 'opencode.jsonc', 'opencode-repo-rules.json', 'env.json', 'plugins/',
      ...HELPERS.map(name => `agents/${name}.md`)],
  },
  copilot: {
    credentialPaths: [...COPILOT_STORES.map(name => `<config>/${name}`), ...COPILOT_STORES.map(name => `~/.copilot/${name}`)],
    configsWithSecrets: ['<config>/mcp-config.json'],
    guardFiles: ['settings.json', 'mcp-config.json', ...HELPERS.map(name => `agents/${name}.agent.md`), 'desktop-app/'],
    guardSwitches: ['disableAllHooks'],
    switchSettingsFolders: ['.github/copilot', '.claude'],
  },
  codex: {
    credentialPaths: ['<config>/auth.json', '~/.codex/auth.json'],
    configsWithSecrets: ['<config>/config.toml'],
    guardFiles: ['hooks.json', 'config.toml', 'rules/tailor-agents.rules', ...HELPERS.map(name => `agents/${name}.toml`)],
    tomlGuardSwitches: ['features.hooks', 'features.codex_hooks'],
  },
};
const GUARD_LIST_NAMES = ['credentialPaths', 'configsWithSecrets', 'guardFiles', 'guardSwitches', 'tomlGuardSwitches', 'switchSettingsFolders'];

test('the guard lists of every client.json hold exactly the entries written out in this file', () => {
  const problems = [];
  for (const target of [claude, opencode, copilot, codex]) {
    for (const listName of GUARD_LIST_NAMES) {
      const expected = GUARD_LISTS[target.id][listName] || [];
      const actual = (target.client[listName] || []).map(entry => entry.path ?? entry);
      problems.push(...expected.filter(entry => !actual.includes(entry)).map(entry => `${target.id} ${listName}: ${entry} is missing in client.json`),
        ...actual.filter(entry => !expected.includes(entry)).map(entry => `${target.id} ${listName}: ${entry} is not in GUARD_LISTS of this test`));
    }
  }
  assert.deepEqual(problems, []);
});

// A server as { url } or { command, args, env }, the same shape for every client
function normalizedServer(command, args, env, url) {
  return JSON.parse(JSON.stringify(url ? { url } : { command, args, env }));
}

function serversOf(target) {
  if (target.id === 'opencode') {
    const servers = readJson(path.join(target.treeDir, 'opencode.json')).mcp.servers;
    return Object.fromEntries(Object.entries(servers).map(([id, server]) => [id,
      normalizedServer(server.command?.[0], server.command?.slice(1), server.environment, server.url)]));
  }
  if (target.id === 'copilot') {
    const servers = readJson(path.join(target.treeDir, 'mcp-config.json')).mcpServers;
    return Object.fromEntries(Object.entries(servers).map(([id, server]) => [id,
      normalizedServer(server.command, server.args, server.env, server.url)]));
  }
  const servers = codexConfigOf(target).mcp_servers;
  return Object.fromEntries(Object.entries(servers).map(([id, server]) => [id,
    normalizedServer(server.command, server.args, server.env, server.url)]));
}

test('the MCP servers of OpenCode, Copilot and Codex have the same launch command, url and env (OXPCFG-08)', () => {
  const byClient = { opencode: serversOf(opencode), copilot: serversOf(copilot), codex: serversOf(codex) };
  const inventory = readJson(path.join(opencode.treeDir, 'skills', 'fresh-pc-setup', 'inventory.json'));
  const inventoryIds = inventory.mcp.map(server => server.id);
  for (const [clientId, servers] of Object.entries(byClient)) {
    for (const name of Object.keys(servers)) {
      assert.ok(inventoryIds.includes(name), `${clientId}: ${name} is not in the inventory`);
      assert.ok(name in byClient.opencode, `${clientId}: ${name} is not in opencode.json`);
    }
  }
  for (const clientId of ['copilot', 'codex']) {
    for (const [name, server] of Object.entries(byClient[clientId])) {
      assert.deepEqual(server, byClient.opencode[name], `${clientId} ${name} differs from opencode.json`);
    }
  }
});

test('the agent role descriptions in Codex config.toml equal the OpenCode and Copilot agent files (OXPCFG-08)', () => {
  const roles = codexConfigOf(codex).agents;
  for (const name of HELPERS) {
    const opencodeDescription = readFrontmatter(path.join(opencode.treeDir, 'agents', `${name}.md`)).description;
    const copilotDescription = readFrontmatter(path.join(copilot.treeDir, 'agents', `${name}.agent.md`)).description;
    assert.equal(roles[name].description, opencodeDescription, `codex ${name} vs opencode`);
    assert.equal(roles[name].description, copilotDescription, `codex ${name} vs copilot`);
  }
});

// Copilot gives a custom agent that runs as a subagent no repository instruction file unless its frontmatter asks for them
// (docs/CLIENT-FACTS.md, Copilot "Project instructions in a subagent")
test('Copilot\'s implementer and reviewer get the project\'s AGENTS.md as subagents, the searcher does not', () => {
  const includesInstructions = name => readFrontmatter(path.join(copilot.treeDir, 'agents', `${name}.agent.md`))['include-custom-instructions'];
  assert.equal(includesInstructions('implementer'), 'true');
  assert.equal(includesInstructions('reviewer'), 'true');
  assert.equal(includesInstructions('searcher'), undefined);
});

test('Codex config.toml sets the same non-interactive shell environment as OpenCode env.json (OXPCFG-06)', () => {
  const policy = codexConfigOf(codex).shell_environment_policy;
  const shared = readJson(path.join(opencode.treeDir, 'env.json'));
  for (const name of ['CI', 'PAGER', 'GIT_PAGER', 'GH_PAGER', 'NO_COLOR', 'FORCE_COLOR', 'GIT_TERMINAL_PROMPT', 'DIRENV_LOG_FORMAT']) {
    assert.equal(policy.set[name], shared[name], name);
  }
});

const escapeRegex = text => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

// The last rule of the action that matches wins; `*` is any text including `/`, a pattern ending in ` *` also covers
// the bare command, backslashes count as `/`, case is ignored (docs/OPENCODE-FACTS.md, section 3).
function nativeEffect(rules, action, resource) {
  const text = resource.replace(/\\/g, '/').toLowerCase();
  let effect = 'ask';
  for (const rule of rules.filter(entry => entry.action === action)) {
    const pattern = rule.resource.toLowerCase();
    const bareToo = pattern.endsWith(' *');
    const source = (bareToo ? pattern.slice(0, -2) : pattern).split('*').map(escapeRegex).join('.*');
    if (new RegExp(`^${source}${bareToo ? '( .*)?' : ''}$`).test(text)) effect = rule.effect;
  }
  return effect;
}

test('opencode.json read rules refuse the same names as secrets.js, plain and in a folder (OXPCFG-03)', () => {
  const rules = readJson(path.join(opencode.treeDir, 'opencode.json')).permissions;
  const names = ['.env', '.env.local', '.env.production', '.env.example', '.env.sample', '.env.template', '.env.dist',
    '.envrc', 'mise.local.toml', 'cert.pem', 'server.key', 'id_rsa', 'id_rsa.old', 'id_rsa2', 'id_ed25519.bak',
    'id_ecdsa_sk', 'id_dsa', 'id_rsa.pub', 'id_rsa.go', 'id_ed25519.pub', 'app.env.ts', 'config.env.d.ts',
    'paid_rsa', 'prod.env', 'readme.md', 'index.js', 'package.json', 'my.env.example', 'envrc', 'key.txt',
    // key containers and credential stores (SECRETS-06); a project's auth.json is no store
    'server.pfx', 'client.p12', 'putty.ppk', '.git-credentials', '.credentials.json', 'mcp-auth.json', 'auth.json',
    'pfx.md', 'credentials.json'];
  const problems = [];
  for (const name of names) {
    for (const filePath of [name, `C:\\proj\\sub\\${name}`, `/home/me/${name}`]) {
      const native = nativeEffect(rules, 'read', filePath) === 'deny';
      const guard = secrets.isSecretPath(filePath, 'C:\\proj');
      if (native !== guard) problems.push(`${filePath}: native ${native ? 'deny' : 'allow'}, guard ${guard ? 'refuse' : 'allow'}`);
    }
  }
  assert.deepEqual(problems, []);
  // the one native extra kept on purpose (tests/opencode/modes.test.mjs): any *.env file, a template such as example.env too
  assert.equal(nativeEffect(rules, 'read', 'C:\\proj\\example.env'), 'deny');
  assert.equal(secrets.isSecretPath('C:\\proj\\example.env', 'C:\\proj'), false);
  // a folder with `id_` inside its name must not open a secret file the guard refuses (the allows are name-anchored)
  assert.equal(nativeEffect(rules, 'read', 'C:\\Users\\david_k\\proj\\.env.md'), 'deny');
  assert.equal(secrets.isSecretPath('C:\\Users\\david_k\\proj\\.env.md', 'C:\\Users\\david_k\\proj'), true);
  // the other native extra: `*/id_rsa*` also matches a folder name, where the guard allows the file
  assert.equal(nativeEffect(rules, 'read', 'C:\\proj\\id_rsa_keys\\config.json'), 'deny');
  assert.equal(secrets.isSecretPath('C:\\proj\\id_rsa_keys\\config.json', 'C:\\proj'), false);
  assert.equal(nativeEffect(rules, 'read', 'C:\\Users\\david_k\\proj\\id_rsa.pub'), 'allow');
});

test('opencode.json shell rules allow the git clean dry runs and deny every other git clean (OXPCFG-04, RR-AD-05)', () => {
  const rules = readJson(path.join(opencode.treeDir, 'opencode.json')).permissions;
  // allow (owner's choice 2026-11-28): a dry run only lists files
  for (const command of ['git clean -n', 'git clean -n -d', 'git clean -nd', 'git clean --dry-run -d']) {
    assert.equal(nativeEffect(rules, 'shell', command), 'allow', command);
  }
  // a real git clean hidden after a dry run (a chain, a line break, $( ), a backtick) stays denied when the guards do not run
  for (const command of ['git clean', 'git clean -fd', 'git clean -d -x', 'git clean -i', 'git clean -n && git clean -dx',
    'git clean -n\ngit clean -fdx', 'git clean -n\r\ngit clean -fdx', 'git clean -n $(git clean -fdx)', 'git clean -n `git clean -fdx`',
    'git clean -n | git clean -fdx', 'git clean --dry-run; git clean -dx', 'git clean --dry-run\ngit clean -dx', 'git clean --dry-run\r\ngit clean -dx',
    // --no-dry-run turns the dry run off; a bracket runs a second command (PowerShell groups, bash process substitution)
    'git clean -n --no-dry-run -fdx', 'git clean --dry-run -fdx --no-dry-run', 'git clean -n --no-dry -fdx',
    'git clean -n (git clean -fdx)', 'git clean -n @(git clean -fdx)', 'git clean -n <(git clean -fdx)', 'git clean -n >(git clean -fdx)']) {
    assert.equal(nativeEffect(rules, 'shell', command), 'deny', command);
  }
});

// OpenCode and Codex take a server's start state from their own config, not from the inventory's "disabled"
test('the inventory and the OpenCode and Codex configs agree on whether each MCP server starts disabled', () => {
  const inventory = readJson(path.join(opencode.treeDir, 'skills', 'fresh-pc-setup', 'inventory.json'));
  const opencodeServers = readJson(path.join(opencode.treeDir, 'opencode.json')).mcp.servers;
  const codexServers = codexConfigOf(codex).mcp_servers;
  for (const { id, disabled } of inventory.mcp) {
    if (opencodeServers[id]) assert.equal(opencodeServers[id].disabled === true, disabled === true, `opencode ${id}`);
    if (codexServers[id]) assert.equal(codexServers[id].enabled === false, disabled === true, `codex ${id}`);
  }
});

// Without the strict list Copilot adds its default tools to a delegated agent's list; with it, only the named ones stay, so
// the shell's session tools and the skill tool are named (docs/CLIENT-FACTS.md, Copilot "Strict tool list").
test('each Copilot helper has a strict tool list with what its Claude Code twin has', () => {
  const SHELL_TOOLS = ['shell', 'list_powershell', 'read_powershell', 'stop_powershell', 'write_powershell'];
  const TWIN_TOOLS = { Read: ['read'], Grep: ['search'], Edit: ['edit'], WebFetch: ['web'], Skill: ['skill'], Bash: SHELL_TOOLS };
  for (const helper of HELPERS) {
    const claudeTools = String(readFrontmatter(path.join(claude.treeDir, 'agents', `${helper}.md`)).tools).split(/,\s*/);
    const copilotAgent = readFrontmatter(path.join(copilot.treeDir, 'agents', `${helper}.agent.md`));
    const copilotTools = String(copilotAgent.tools).match(/[a-z_]+/g);
    const expected = Object.keys(TWIN_TOOLS).filter(tool => claudeTools.includes(tool)).flatMap(tool => TWIN_TOOLS[tool]);
    assert.equal(copilotAgent['strict-tools-list'], 'true', helper);
    assert.deepEqual([...copilotTools].sort(), expected.sort(), helper);
  }
});
