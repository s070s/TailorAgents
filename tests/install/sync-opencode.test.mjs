// sync.ps1 -Client opencode from a scratch live config dir into a scratch repo (ported from
// legacy/opencode-pc/tests/sync.test.mjs); the real OpenCode config dir and this repo's clients/ folder are never
// read or written.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openCodeShellAsks } from '../../tools/generators.mjs';
import { REPO_DIR, SCRIPT_TIMEOUT_MS, SYNC, newHome, newScratchRoot, noPwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson, writeTree } from './helpers.mjs';

const HOUR_MS = 60 * 60 * 1000;

let scratchRoot;
let caseNumber = 0;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

// A fresh scratch home (its .config/opencode is the live config dir) and a fresh git repo per test.
function newCase() {
  caseNumber += 1;
  const layout = newHome(scratchRoot, `case-${caseNumber}`);
  fs.mkdirSync(layout.opencode, { recursive: true });
  const repoDir = path.join(layout.home, 'repo');
  const repoFiles = path.join(repoDir, 'clients', 'opencode', 'files');
  fs.mkdirSync(repoFiles, { recursive: true });
  spawnSync('git', ['init', '-q', repoDir], { timeout: SCRIPT_TIMEOUT_MS });
  return { layout, configDir: layout.opencode, repoDir, repoFiles };
}

function runSync(scratch, extraArgs = [], repoDir = scratch.repoDir) {
  return runPwsh(['-File', SYNC, '-Client', 'opencode', '-RepoDir', repoDir, ...extraArgs], scratchEnv(scratch.layout));
}

function writeLive(scratch, name, document) {
  writeJson(path.join(scratch.configDir, name), document);
}

function setModifiedTime(filePath, millisecondsAgo) {
  const time = new Date(Date.now() - millisecondsAgo);
  fs.utimesSync(filePath, time, time);
}

// Fake secrets, built from parts so no file holds a token-shaped literal.
const SECRET_ENV = {
  MY_API_KEY: 'plain-by-name',
  GH_PAT: 'by-name-only',
  PROXY_HEADERS: 'Authorization: Bearer abc123',
  PROXY_LOGIN: `Basic ${Buffer.from('user:pass').toString('base64')}`,
  DATABASE_URL: 'postgres://app:hunter2@db.example/app',
  RELEASE_ID: `ghp${'_'}${'a'.repeat(36)}`,
  MODEL_GATEWAY: `sk${'-'}ant-${'b'.repeat(24)}`,
  ID_THING: ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxIn0', 'c2lnbmF0dXJl'].join('.'),
  BUILD_VALUE: 'f3a9'.repeat(10),
  DB_CONN: 'server=db;user=app',
};
// Harmless names that contain a short secret word (PAT, CONN) and a long dotted id must stay.
const PLAIN_ENV = {
  CI: 'true', PAGER: 'cat', NODE_OPTIONS: '--max-old-space-size=4096', HOME_HINT: 'C:/Users/someone/projects',
  NODE_PATH: 'C:/node/lib', PYTHONPATH: 'C:/py/lib', OPENCODE_AUTO_CONNECT: 'false',
  MODEL_ID: 'global.vendor.model-name-20251101-v1',
};

test('sync opencode: leaves out env.json values whose name or value looks secret and records their names', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'env.json', { ...SECRET_ENV, ...PLAIN_ENV });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const envText = fs.readFileSync(path.join(scratch.repoFiles, 'env.json'), 'utf8');
  assert.deepEqual(Object.keys(JSON.parse(envText)).sort(), Object.keys(PLAIN_ENV).sort());
  for (const value of Object.values(SECRET_ENV)) assert.ok(!envText.includes(value), `${value} reached the repo`);
  const meta = readJson(path.join(scratch.repoFiles, 'opencode.meta.json'));
  assert.deepEqual(meta.secretEnvKeys, Object.keys(SECRET_ENV).sort());
  assert.match(result.output, new RegExp(`${Object.keys(SECRET_ENV).length} secret env key\\(s\\) left out`));
});

test('sync opencode: leaves secrets out of mcp headers and environment, keeps {env:} references, records the dotted paths', { skip: noPwsh }, () => {
  const scratch = newCase();
  const literalToken = `ghp${'_'}${'c'.repeat(36)}`;
  writeLive(scratch, 'opencode.json', {
    $schema: 'https://opencode.ai/config.json',
    mcp: {
      servers: {
        github: {
          type: 'remote', url: 'https://example.com/mcp', disabled: true,
          headers: { Authorization: 'Bearer {env:GITHUB_MCP_TOKEN}', 'X-Api-Key': 'literal-by-name', 'X-Token-Value': literalToken, 'X-Region': 'eu' },
        },
        local: { type: 'local', command: ['x'], environment: { MY_SECRET: 'abc', MODE: 'fast', LONG: 'f3a9'.repeat(10) } },
      },
    },
    custom_note: `see ${literalToken}`,
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const text = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  assert.ok(!text.includes(literalToken) && !text.includes('literal-by-name') && !text.includes('abc'), 'a secret reached the repo');
  const config = JSON.parse(text);
  assert.deepEqual(config.mcp.servers.github.headers, { Authorization: 'Bearer {env:GITHUB_MCP_TOKEN}', 'X-Region': 'eu' });
  assert.deepEqual(config.mcp.servers.local.environment, { MODE: 'fast' });
  assert.ok(!('custom_note' in config));
  const meta = readJson(path.join(scratch.repoFiles, 'opencode.meta.json'));
  assert.deepEqual(meta.secretConfigKeys, ['custom_note', 'mcp.servers.github.headers.X-Api-Key', 'mcp.servers.github.headers.X-Token-Value',
    'mcp.servers.local.environment.LONG', 'mcp.servers.local.environment.MY_SECRET']);
});

// Only the place of an OpenCode 1 server map was changed: the entries stayed 1.x, and the recorded secret paths named
// a place the exported file does not have.
test('sync opencode writes flat OpenCode 1 servers in their 2.x form, beside mcp.servers too, and install keeps the PC\'s key', { skip: noPwsh }, () => {
  const scratch = newCase();
  const key = `value-${'k'.repeat(8)}`;
  const repoPath = path.join(scratch.repoFiles, 'opencode.json');
  writeJson(repoPath, { mcp: { servers: {} } });
  setModifiedTime(repoPath, 2 * HOUR_MS);
  writeLive(scratch, 'opencode.json', {
    mcp: {
      servers: { native: { type: 'local', command: ['n'] } },
      flat: { type: 'local', command: ['run', '--api-key', key], enabled: false },
    },
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const exported = fs.readFileSync(repoPath, 'utf8');
  assert.ok(!exported.includes(key), 'a secret reached the repo');
  const { servers } = JSON.parse(exported).mcp;
  assert.deepEqual(Object.keys(servers).sort(), ['flat', 'native']);
  assert.deepEqual([servers.flat.disabled, 'enabled' in servers.flat], [true, false]);
  const meta = readJson(path.join(scratch.repoFiles, 'opencode.meta.json'));
  assert.ok(meta.secretConfigKeys.length > 0 && meta.secretConfigKeys.every(dotted => dotted.startsWith('mcp.servers.flat.')), meta.secretConfigKeys.join(', '));
  const tree = writeTree(path.join(scratch.layout.home, 'tree'), { 'opencode.json': exported, 'opencode.meta.json': JSON.stringify(meta) });
  const install = runInstall(scratch.layout, ['-Clients', 'opencode', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(install.status, 0, install.output);
  assert.deepEqual(readJson(path.join(scratch.configDir, 'opencode.json')).mcp.servers.flat.command, ['run', '--api-key', key]);
});

test('sync opencode: a permission pattern or a keybind with a secret word in its name stays, a setting named as a secret goes (R4-ININSTALL-01)', { skip: noPwsh }, () => {
  const scratch = newCase();
  const rules = { permission: { read: { '*.key': 'deny', '*token*': 'ask' } }, keybinds: { session_new: 'ctrl+n' } };
  writeLive(scratch, 'opencode.json', { ...rules, server_options: { password: 'zebra-crossing', hostname: 'localhost' } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  assert.deepEqual({ permission: config.permission, keybinds: config.keybinds }, rules);
  assert.deepEqual(config.server_options, { hostname: 'localhost' });
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretConfigKeys, ['server_options.password']);
});

// A rule without its resource would match every shell command on the PCs that install the repo copy.
test('sync opencode: leaves a permission rule whose resource holds a token out whole, and a secret flag with its value', { skip: noPwsh }, () => {
  const scratch = newCase();
  const key = `ctx7sk-${'1a2b'.repeat(8)}`;
  writeLive(scratch, 'opencode.json', {
    permissions: [
      { action: 'shell', resource: `curl -H "Authorization: Bearer ${'x'.repeat(12)}" *`, effect: 'allow' },
      { action: 'shell', resource: 'ls *', effect: 'allow' },
    ],
    mcp: { servers: { ctx: { type: 'local', command: ['npx', '-y', '@upstash/context7-mcp', '--api-key', key] } } },
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const text = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  assert.ok(!text.includes(key) && !text.includes('Bearer'), 'a secret reached the repo');
  const config = JSON.parse(text);
  assert.deepEqual(config.permissions, [{ action: 'shell', resource: 'ls *', effect: 'allow' }]);
  assert.deepEqual(config.mcp.servers.ctx.command, ['npx', '-y', '@upstash/context7-mcp']);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretConfigKeys,
    ['mcp.servers.ctx.command.3', 'mcp.servers.ctx.command.4', 'permissions.0.resource']);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretListFlags,
    { 'mcp.servers.ctx.command.3': '--api-key', 'mcp.servers.ctx.command.4': '--api-key' }, 'the meta names the flag next to its positions');
});

test('sync opencode keeps a header argument that holds only an {env:} reference, and the argument after an on/off flag', { skip: noPwsh }, () => {
  const scratch = newCase();
  const commands = {
    remote: ['npx', 'mcp-remote', 'https://example.test/mcp', '--header', 'Authorization: Bearer {env:TOKEN}'],
    local: ['srv', '--no-auth', 'C:/data', '--use-keyring', 'serve', '--token={env:TOKEN}'],
  };
  writeLive(scratch, 'opencode.json', { mcp: { servers: { remote: { type: 'local', command: commands.remote }, local: { type: 'local', command: commands.local } } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  assert.deepEqual(config.mcp.servers.remote.command, commands.remote);
  assert.deepEqual(config.mcp.servers.local.command, commands.local);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretConfigKeys, []);
});

// Range review round 2, items 1 and 7.
test('sync opencode leaves out a token after --url= or #access_token=, and keeps ?tokenizer= and ?keyword=', { skip: noPwsh }, () => {
  const scratch = newCase();
  const token = 'f0'.repeat(16);
  const commands = { a: ['x', `--url=https://x/mcp?token=${token}`], b: ['x', `https://x/cb#access_token=${token}`], c: ['x', 'https://x/?tokenizer=bpe'], d: ['x', 'https://x/?keyword=x'] };
  const servers = Object.fromEntries(Object.entries(commands).map(([name, command]) => [name, { type: 'local', command }]));
  writeLive(scratch, 'opencode.json', { mcp: { servers } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const text = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  assert.ok(!text.includes(token), 'a token reached the repo');
  assert.ok(text.includes('?tokenizer=bpe') && text.includes('?keyword=x'));
});

test('sync opencode keeps the repo\'s secret env names when this PC has no env.json', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeJson(path.join(scratch.repoFiles, 'opencode.meta.json'), { secretEnvKeys: ['MY_API_KEY'], secretConfigKeys: [] });
  writeLive(scratch, 'opencode.json', { update: 'notify' });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretEnvKeys, ['MY_API_KEY']);
});

test('sync opencode keeps the repo\'s secretListFlags map when opencode.json is not exported', { skip: noPwsh }, () => {
  const scratch = newCase();
  const metaPath = path.join(scratch.repoFiles, 'opencode.meta.json');
  const flagMap = { 'mcp.servers.ctx.command.2': '--api-key' };
  writeJson(metaPath, { secretEnvKeys: [], secretConfigKeys: ['mcp.servers.ctx.command.2'], secretListFlags: flagMap });
  writeLive(scratch, 'env.json', { PLAIN: 'value' });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(metaPath).secretListFlags, flagMap);
  assert.deepEqual(readJson(metaPath).secretConfigKeys, ['mcp.servers.ctx.command.2']);
});

test('sync opencode: leaves out the per-PC keys (model, providers, shell, each agent\'s model and variant) and keeps the rest', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'opencode.json', {
    model: 'p/main', small_model: 'p/small', provider: { p: { options: { apiKey: 'x' } } },
    providers: { p: { settings: { baseURL: 'https://p.example' } } },
    enabled_providers: ['p'], disabled_providers: ['q'], username: 'someone', shell: 'C:\\Program Files\\Git\\bin\\bash.exe',
    agents: { searcher: { model: 'p/s#low' }, reviewer: { model: 'p/r#high', steps: 40 }, build: { steps: 10 } },
    agent: { implementer: { model: 'p/i', variant: 'medium' } },
    update: 'notify',
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  assert.deepEqual(config, { agents: { reviewer: { steps: 40 }, build: { steps: 10 } }, update: 'notify' });
});

test('sync opencode: the config dir becomes a token in object keys too', { skip: noPwsh }, () => {
  const scratch = newCase();
  const forward = scratch.configDir.replace(/\\/g, '/');
  writeLive(scratch, 'opencode.json', { permission: { external_directory: { [`${forward}/cache/*`]: 'allow' } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.json')), { permission: { external_directory: { '<CFG>/cache/*': 'allow' } } });
  writeLive(scratch, 'opencode.json', { permissions: [{ action: 'external_directory', resource: `${forward}/cache/*`, effect: 'allow' }] });
  const second = runSync(scratch, ['-Force']);
  assert.equal(second.status, 0, second.output);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.json')), { permissions: [{ action: 'external_directory', resource: '<CFG>/cache/*', effect: 'allow' }] });
});

test('sync opencode: replaces the config dir by tokens only as a whole path, not inside a sibling path', { skip: noPwsh }, () => {
  const scratch = newCase();
  const forward = scratch.configDir.replace(/\\/g, '/');
  const backslash = scratch.configDir.replace(/\//g, '\\');
  // the long form of the path: differs from os.tmpdir()'s where TEMP holds an 8.3 short name (CI's RUNNER~1)
  const longForward = fs.realpathSync.native(scratch.configDir).replace(/\\/g, '/');
  writeLive(scratch, 'opencode.json', {
    instructions: [`${forward}/rules/machine.md`, backslash, `${forward}-other/x.md`, `${backslash}.json`, `${longForward}/rules/more.md`],
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  const homeForward = scratch.layout.home.replace(/\\/g, '/');
  const homeBackslash = scratch.layout.home.replace(/\//g, '\\');
  assert.deepEqual(config.instructions, ['<CFG>/rules/machine.md', '<CFGW>', `<HOME>${forward.slice(homeForward.length)}-other/x.md`, `<HOMEW>${backslash.slice(homeBackslash.length)}.json`, '<CFG>/rules/more.md']);
});

test('sync opencode writes this PC\'s home as <HOME> in env.json too, and install expands the tokens again', { skip: noPwsh }, () => {
  const scratch = newCase();
  const homeForward = scratch.layout.home.replace(/\\/g, '/');
  const homeBackslash = scratch.layout.home.replace(/\//g, '\\');
  writeLive(scratch, 'env.json', { WORK_DIR: `${homeForward}/work`, TOOL_DIR: `${homeBackslash}\\tool`, CI: 'true' });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const exported = readJson(path.join(scratch.repoFiles, 'env.json'));
  assert.deepEqual(exported, { WORK_DIR: '<HOME>/work', TOOL_DIR: '<HOMEW>\\tool', CI: 'true' });
  // install restores the same absolute paths from that repo copy
  const tree = path.join(scratch.layout.home, 'tree');
  fs.cpSync(TEMPLATE_DIR, tree, { recursive: true });
  fs.writeFileSync(path.join(tree, 'opencode.json'), renderShellAsks(fs.readFileSync(path.join(TEMPLATE_DIR, 'opencode.json'), 'utf8')));
  fs.copyFileSync(path.join(scratch.repoFiles, 'env.json'), path.join(tree, 'env.json'));
  const install = runInstall(scratch.layout, ['-Clients', 'opencode', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(install.status, 0, install.output);
  assert.deepEqual(readJson(path.join(scratch.configDir, 'env.json')), { WORK_DIR: `${homeForward}/work`, TOOL_DIR: `${homeBackslash}\\tool`, CI: 'true' });
});

// A repo copy edited after the live copy (pulled, not installed yet), for a file sync rebuilds.
function writeNewerRepoFile(scratch, name, text) {
  writeLive(scratch, name, { CI: 'true' });
  setModifiedTime(path.join(scratch.configDir, name), 2 * HOUR_MS);
  const repoPath = path.join(scratch.repoFiles, name);
  fs.writeFileSync(repoPath, text);
  setModifiedTime(repoPath, HOUR_MS);
  return repoPath;
}

for (const name of ['opencode.json', 'env.json']) {
  test(`sync opencode: refuses to overwrite a newer repo ${name} without -Force, and -DryRun only warns`, { skip: noPwsh }, () => {
    const scratch = newCase();
    const repoText = '{ "edited": "in the repo" }\n';
    const repoPath = writeNewerRepoFile(scratch, name, repoText);
    const refused = runSync(scratch);
    assert.notEqual(refused.status, 0, refused.output);
    // pwsh wraps a long error message onto lines that start with "|"
    assert.match(refused.output, new RegExp(`changed in the repo since this PC last.*overwrite:[\\s|]*${name.replace('.', '\\.')}`, 's'));
    assert.equal(fs.readFileSync(repoPath, 'utf8'), repoText);
    const dryRun = runSync(scratch, ['-DryRun']);
    assert.equal(dryRun.status, 0, dryRun.output);
    assert.match(dryRun.output, new RegExp(name.replace('.', '\\.')));
    assert.equal(fs.readFileSync(repoPath, 'utf8'), repoText);
    const forced = runSync(scratch, ['-Force']);
    assert.equal(forced.status, 0, forced.output);
    assert.notEqual(fs.readFileSync(repoPath, 'utf8'), repoText);
  });
}

// The tree is edited in the repo now: a repo tree file newer than the live copy no longer stops a sync, and stays.
test('sync opencode: a newer tree file of the repo is left alone and does not stop the sync', { skip: noPwsh }, () => {
  const scratch = newCase();
  fs.mkdirSync(path.join(scratch.configDir, 'agents'), { recursive: true });
  fs.mkdirSync(path.join(scratch.repoFiles, 'agents'), { recursive: true });
  fs.writeFileSync(path.join(scratch.configDir, 'agents', 'a.md'), 'live\n');
  setModifiedTime(path.join(scratch.configDir, 'agents', 'a.md'), 2 * HOUR_MS);
  fs.writeFileSync(path.join(scratch.repoFiles, 'agents', 'a.md'), 'repo\n');
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(path.join(scratch.repoFiles, 'agents', 'a.md'), 'utf8'), 'repo\n');
});

const SECRET_FILES = ['.env', '.env.local', '.envrc', 'mise.local.toml', 'server.pem', 'signing.key', 'id_rsa',
  'id_rsa.pub', 'credentials.json', 'settings.local.json', 'auth.json', 'mcp-auth.json', 'package.json', 'bun.lock',
  '.venv/lib/site.py', 'node_modules/dep/index.js'];

// Only native config comes back: AGENTS.md, the tree folders, secret files in them and OpenCode's own plugin installs
// stay out of the repo.
test('sync opencode: writes only opencode.json, env.json and opencode.meta.json, nothing else of the config dir', { skip: noPwsh }, () => {
  const scratch = newCase();
  fs.writeFileSync(path.join(scratch.configDir, 'AGENTS.md'), 'rules\n');
  for (const [folder, file] of [['agents', 'x.md'], ['commands', 'y.md'], ['plugins', 'z.js'], ['hooks', 'h.js'], ['scripts', 's.mjs'], ['rules', 'machine.md'], ['projects', 'p.md']]) {
    fs.mkdirSync(path.join(scratch.configDir, folder), { recursive: true });
    fs.writeFileSync(path.join(scratch.configDir, folder, file), 'x\n');
  }
  const skillDir = path.join(scratch.configDir, 'skills', 'demo');
  for (const name of ['SKILL.md', ...SECRET_FILES]) {
    fs.mkdirSync(path.dirname(path.join(skillDir, name)), { recursive: true });
    fs.writeFileSync(path.join(skillDir, name), 'x\n');
  }
  for (const stray of ['pc-profile.json', 'repo-files.json', 'opencode.json.bak-20260101-000000']) fs.writeFileSync(path.join(scratch.configDir, stray), '{}\n');
  writeLive(scratch, 'opencode.json', { update: 'notify' });
  writeLive(scratch, 'env.json', { CI: 'true' });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(fs.readdirSync(scratch.repoFiles).sort(), ['env.json', 'opencode.json', 'opencode.meta.json']);
});

// A lean PC: an inventory with MCP servers this PC did not choose, and a repo copy synced earlier from a fuller PC.
function writeLeanPcCase(scratch, repoConfig) {
  const inventory = { mcp: ['aaa', 'tool-a', 'tool-b'].map(id => ({ id, tier: 'optional' })) };
  writeJson(path.join(scratch.configDir, 'skills', 'fresh-pc-setup', 'inventory.json'), inventory);
  const repoPath = path.join(scratch.repoFiles, 'opencode.json');
  writeJson(repoPath, repoConfig);
  setModifiedTime(repoPath, 2 * HOUR_MS);
}

test('sync opencode: keeps the repo\'s mcp entries for inventory servers this PC did not choose, in the repo\'s order', { skip: noPwsh }, () => {
  const scratch = newCase();
  const server = name => ({ type: 'remote', url: `https://${name}.example`, disabled: true });
  writeLeanPcCase(scratch, { mcp: { servers: { 'tool-b': server('b'), 'tool-a': server('a'), 'gone-elsewhere': server('gone') } } });
  // tool-a is switched on here: this PC's own choice, so the repo keeps its own (R4-G2ININSTALL-06)
  writeLive(scratch, 'opencode.json', { mcp: { servers: { 'new-one': server('new'), 'tool-a': { ...server('a'), disabled: false } } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  assert.deepEqual(Object.entries(config.mcp.servers).map(([name, entry]) => [name, entry.disabled]),
    [['tool-b', true], ['tool-a', true], ['new-one', true]]);
});

test('sync opencode: mcp servers whose names differ only in letter case are both exported', { skip: noPwsh }, () => {
  const scratch = newCase();
  const server = name => ({ type: 'remote', url: `https://${name}.example`, disabled: true });
  const secretServer = name => ({ ...server(name), headers: { 'X-Api-Key': `test-value-${name}` } });
  writeLeanPcCase(scratch, { mcp: { servers: { 'tool-a': server('a') } } });
  writeLive(scratch, 'opencode.json', { mcp: { servers: { Web: secretServer('one'), web: secretServer('two') } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(Object.keys(readJson(path.join(scratch.repoFiles, 'opencode.json')).mcp.servers).sort(), ['Web', 'tool-a', 'web']);
  const secretKeys = readJson(path.join(scratch.repoFiles, 'opencode.meta.json')).secretConfigKeys;
  assert.deepEqual([...secretKeys].sort(), ['mcp.servers.Web.headers.X-Api-Key', 'mcp.servers.web.headers.X-Api-Key']);
});

// (git push * would be one of the generated shell asks, which go back into the template marker instead.)
test('sync opencode: keeps a PC\'s own rule order in the permissions list', { skip: noPwsh }, () => {
  const scratch = newCase();
  const rule = (resource, effect) => ({ action: 'shell', resource, effect });
  writeLive(scratch, 'opencode.json', { permissions: [rule('*', 'allow'), rule('my-deploy *', 'ask'), rule('mine *', 'deny')] });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
  assert.deepEqual(config.permissions.map(entry => entry.resource), ['*', 'my-deploy *', 'mine *']);
});

// install.ps1 takes an empty config file for a missing one, so sync does too; anything else without a JSON object is named.
for (const [emptyName, otherName] of [['env.json', 'opencode.json'], ['opencode.json', 'env.json']]) {
  test(`sync opencode: an empty ${emptyName} is absent, leaves the repo copy and does not stop the export of ${otherName}; a broken one is named`, { skip: noPwsh }, () => {
    const scratch = newCase();
    const repoText = '{ "FROM": "another PC" }\n';
    fs.writeFileSync(path.join(scratch.repoFiles, emptyName), repoText);
    fs.writeFileSync(path.join(scratch.configDir, emptyName), '');
    writeLive(scratch, otherName, { OWN: 'value' });
    const result = runSync(scratch);
    assert.equal(result.status, 0, result.output);
    assert.ok(result.output.includes(`absent: ${emptyName} (empty on this PC`), result.output);
    assert.equal(fs.readFileSync(path.join(scratch.repoFiles, emptyName), 'utf8'), repoText);
    assert.equal(readJson(path.join(scratch.repoFiles, otherName)).OWN, 'value');
    for (const [text, message] of [['[]', 'holds no JSON object'], ['{ "a": 1', 'is not valid JSON']]) {
      fs.writeFileSync(path.join(scratch.configDir, emptyName), text);
      const refused = runSync(scratch);
      assert.notEqual(refused.status, 0, refused.output);
      // pwsh wraps a long error message onto lines that start with "|", so the text is compared without blanks
      assert.ok(refused.output.replace(/[\s|]+/g, '').includes(`${emptyName}${message.replaceAll(' ', '')}`), refused.output);
    }
  });
}

test('sync opencode keeps the repo\'s key order in opencode.json and env.json, so a PC with another order moves nothing', { skip: noPwsh }, () => {
  const scratch = newCase();
  const repoTexts = {
    'opencode.json': '{\n  "update": "notify",\n  "experimental": { "a": true, "b": false }\n}\n',
    'env.json': '{\n  "CI": "true",\n  "PAGER": "cat"\n}\n',
  };
  for (const [name, text] of Object.entries(repoTexts)) fs.writeFileSync(path.join(scratch.repoFiles, name), text);
  writeLive(scratch, 'opencode.json', { experimental: { b: false, a: true }, update: 'notify' });
  writeLive(scratch, 'env.json', { PAGER: 'cat', CI: 'true' });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  for (const [name, text] of Object.entries(repoTexts)) assert.equal(fs.readFileSync(path.join(scratch.repoFiles, name), 'utf8'), text, name);
});

// ConvertFrom-Json would read a date-like text as a DateTime and write it back in this PC's time zone
test('sync opencode keeps a date-like text of the PC\'s opencode.json and env.json byte for byte', { skip: noPwsh }, () => {
  const scratch = newCase();
  const dates = { lastSeen: '2026-11-17T10:00:00.123456+05:00', lastSeenWest: '2026-11-17T10:00:00.123456-07:00' };
  writeLive(scratch, 'opencode.json', { experimental: { ...dates } });
  writeLive(scratch, 'env.json', { BUILD_DATE: dates.lastSeen });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'opencode.json')).experimental, dates);
  assert.equal(readJson(path.join(scratch.repoFiles, 'env.json')).BUILD_DATE, dates.lastSeen);
});

// install.ps1 renders the default */.config/opencode/* allow rule for a config dir XDG_CONFIG_HOME moved (below home
// and outside it); sync gives the repo the default back and leaves other external_directory rules alone.
test('sync opencode: the external_directory rule of a moved config dir goes back to the default glob', { skip: noPwsh }, () => {
  const scratch = newCase();
  const rule = resource => ({ action: 'external_directory', resource, effect: 'allow' });
  const cases = [
    { xdg: path.join(scratch.layout.home, 'Agent Configs é'), glob: '*/Agent Configs é/opencode/*' },
    { xdg: path.join(scratchRoot, `outside-${caseNumber}`), glob: `${path.join(scratchRoot, `outside-${caseNumber}`, 'opencode').split(path.sep).join('/')}/*` },
  ];
  for (const { xdg, glob } of cases) {
    const configDir = path.join(xdg, 'opencode');
    writeJson(path.join(configDir, 'opencode.json'), { permissions: [rule('*/Temp/opencode/*'), rule(glob), rule('D:/work/*')] });
    const result = runPwsh(['-File', SYNC, '-Client', 'opencode', '-RepoDir', scratch.repoDir], scratchEnv(scratch.layout, { XDG_CONFIG_HOME: xdg }));
    assert.equal(result.status, 0, result.output);
    const config = readJson(path.join(scratch.repoFiles, 'opencode.json'));
    assert.deepEqual(config.permissions.map(entry => entry.resource), ['*/Temp/opencode/*', '*/.config/opencode/*', 'D:/work/*']);
  }
});

const TEMPLATE_DIR = path.join(REPO_DIR, 'clients', 'opencode', 'files');
const SHELL_ASK_MARKER = '{{agents:opencode-shell-asks}}';

// A scratch home with this repo's OpenCode tree installed, and a scratch repo holding a copy of clients/opencode/files.
function newInstalledCase() {
  const scratch = newCase();
  const install = runInstall(scratch.layout, ['-Clients', 'opencode', '-Set', 'Essentials']);
  assert.equal(install.status, 0, install.output);
  fs.cpSync(TEMPLATE_DIR, scratch.repoFiles, { recursive: true });
  return scratch;
}

// The template as render.mjs fills it: the marker line becomes the generated shell ask rules.
function renderShellAsks(text) {
  return text.replace(SHELL_ASK_MARKER, openCodeShellAsks());
}

// The first generated shell ask of a permission list (any ask of the template's own comes before them).
function firstGeneratedAsk(permissions) {
  const generated = new Set(JSON.parse(`[${openCodeShellAsks()}]`).map(rule => rule.resource));
  return permissions.findIndex(rule => rule.effect === 'ask' && generated.has(rule.resource));
}

test('sync opencode right after an install of this repo gives back opencode.json and env.json byte for byte, marker line included', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  for (const name of ['opencode.json', 'env.json', 'opencode.meta.json']) {
    assert.equal(fs.readFileSync(path.join(scratch.repoFiles, name), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, name), 'utf8').replace(/\r\n/g, '\n'), name);
  }
  assert.match(fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8'), /^\{\{agents:opencode-shell-asks\}\}$/m);
});

test('sync opencode puts the marker back where the generated asks stood, keeps a PC\'s own rule after it, and the render gives the live rules', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  const ownRule = { action: 'shell', resource: 'my-deploy *', effect: 'ask' };
  live.permissions.push(ownRule);
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const exported = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  const template = fs.readFileSync(path.join(TEMPLATE_DIR, 'opencode.json'), 'utf8');
  const ownRuleLine = '    { "action": "shell", "resource": "my-deploy *", "effect": "ask" }';
  assert.equal(exported, template.replace(SHELL_ASK_MARKER, `${SHELL_ASK_MARKER},\n${ownRuleLine}`));
  assert.deepEqual(JSON.parse(renderShellAsks(exported)).permissions, live.permissions);
});

// The repo then holds an ask and a deny for one target: the second install lost the deny, and a deny on the first
// generated ask was exported before the marker, where the ask follows it.
test('sync opencode: a deny set over a generated ask stays in force through two installs, on this PC and on another', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  // one deny in the place of the first generated ask, one added at the end over the last ask
  const replaced = live.permissions[firstGeneratedAsk(live.permissions)].resource;
  const added = live.permissions.findLast(rule => rule.action === 'shell' && rule.effect === 'ask').resource;
  live.permissions = live.permissions.map(rule => (rule.resource === replaced ? { ...rule, effect: 'deny' } : rule));
  live.permissions.push({ action: 'shell', resource: added, effect: 'deny' });
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const exported = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  const tree = writeTree(path.join(scratch.layout.home, 'tree'), { 'opencode.json': renderShellAsks(exported) });
  for (const layout of [scratch.layout, newCase().layout]) {
    for (const run of ['first', 'second']) {
      const install = runInstall(layout, ['-Clients', 'opencode', '-Set', 'Essentials', '-TreeDir', tree]);
      assert.equal(install.status, 0, `${run}: ${install.output}`);
    }
    const rules = readJson(path.join(layout.opencode, 'opencode.json')).permissions;
    for (const target of [replaced, added]) assert.equal(rules.filter(rule => rule.action === 'shell' && rule.resource === target).at(-1).effect, 'deny', target);
  }
});

test('sync opencode keeps the marker in its repo place when this PC has none of the generated asks', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  const generated = new Set(JSON.parse(`[${openCodeShellAsks()}]`).map(rule => rule.resource));
  live.permissions = live.permissions.filter(rule => !(rule.effect === 'ask' && generated.has(rule.resource)));
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, 'opencode.json'), 'utf8'));
});

// An install from an older policy: its asks are generated rules too, so one the repo policy dropped does not become
// a rule of this PC's own.
test('sync opencode treats asks of the policy installed on this PC as generated, even when the repo policy dropped them', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const policyPath = path.join(scratch.configDir, 'hooks', 'cc', 'shell-policy.json');
  const policy = readJson(policyPath);
  const olderEntry = { ...policy.ask[0], id: 'old-tool-publish', native: [{ argv: ['old-tool', 'publish'], bare: true }] };
  policy.ask.push(olderEntry);
  writeJson(policyPath, policy);
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  const olderAsks = JSON.parse(`[${openCodeShellAsks({ ask: [olderEntry] })}]`);
  assert.ok(olderAsks.length > 0, 'the older policy entry yields at least one ask');
  const lastAsk = live.permissions.findLastIndex(rule => rule.effect === 'ask');
  live.permissions.splice(lastAsk + 1, 0, ...olderAsks);
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, 'opencode.json'), 'utf8'));
});

test('sync opencode warns about a PC rule between generated asks, which moves after them on the next install', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  const firstAsk = firstGeneratedAsk(live.permissions);
  live.permissions.splice(firstAsk + 1, 0, { action: 'shell', resource: 'my-deploy *', effect: 'ask' });
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /1 rule\(s\) of this PC stand between generated shell asks .*shell\|my-deploy \*\|ask/);
});

test('sync opencode says how many generated asks are missing on this PC and that the next install brings them back', { skip: noPwsh }, () => {
  const scratch = newInstalledCase();
  const livePath = path.join(scratch.configDir, 'opencode.json');
  const live = readJson(livePath);
  const firstAsk = firstGeneratedAsk(live.permissions);
  live.permissions.splice(firstAsk, 2);
  writeJson(livePath, live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /2 generated shell ask\(s\) are missing on this PC; they come from core\/policy\/shell-policy\.json and return on the next install/);
  assert.equal(fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, 'opencode.json'), 'utf8'));
});

test('sync opencode: -DryRun lists what it would write and writes nothing', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'opencode.json', { autoupdate: 'notify' });
  const result = runSync(scratch, ['-DryRun']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /\(dry run\)/);
  assert.match(result.output, /dry-run: write .*opencode\.json/);
  assert.deepEqual(fs.readdirSync(scratch.repoFiles), []);
});

function repoStatus() {
  return spawnSync('git', ['-C', REPO_DIR, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS }).stdout;
}

test('with AGENTS_INSTALL_TEST=1 sync refuses to write into this repo without -DryRun', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'opencode.json', { update: 'notify' });
  const statusBefore = repoStatus();
  const result = runSync(scratch, [], REPO_DIR);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /AGENTS_INSTALL_TEST=1 and this run would write into this repo/);
  assert.equal(repoStatus(), statusBefore, 'the repo must stay unchanged');
});

test('with AGENTS_INSTALL_TEST=1 sync refuses the real user\'s config dir, even for a dry run', { skip: noPwsh }, () => {
  const scratch = newCase();
  // os.homedir() is this user's real profile; the folder does not exist and must not be created
  const realConfigDir = path.join(os.homedir(), '.config', 'opencode', 't9-sync-guard-probe-nonexistent');
  const result = runSync(scratch, ['-DryRun', '-ConfigDir', realConfigDir]);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /AGENTS_INSTALL_TEST=1 and this run would touch the real user's folders/);
  assert.ok(!fs.existsSync(realConfigDir));
});

test('sync opencode -DryRun against this repo lists its plan and changes nothing in the repo', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'opencode.json', { update: 'notify' });
  const statusBefore = repoStatus();
  const result = runSync(scratch, ['-DryRun'], REPO_DIR);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /\(dry run\)/);
  assert.equal(repoStatus(), statusBefore, 'a dry run must not change the repo');
});

test('sync opencode keeps the repo\'s {env:} reference where this PC holds a literal token (R4-G2ININSTALL-05)', { skip: noPwsh }, () => {
  const scratch = newCase();
  const token = ['ghp', '_', 'c'.repeat(36)].join('');
  const server = authorization => ({ mcp: { servers: { docs: { type: 'remote', url: 'https://example.test/mcp', headers: { Authorization: authorization } } } } });
  writeJson(path.join(scratch.repoFiles, 'opencode.json'), server('Bearer {env:DOCS_TOKEN}'));
  writeLive(scratch, 'opencode.json', server(`Bearer ${token}`));
  const result = runSync(scratch, ['-Force']);
  assert.equal(result.status, 0, result.output);
  const exported = fs.readFileSync(path.join(scratch.repoFiles, 'opencode.json'), 'utf8');
  assert.equal(JSON.parse(exported).mcp.servers.docs.headers.Authorization, 'Bearer {env:DOCS_TOKEN}');
  assert.match(result.output, /mcp\.servers\.docs\.headers\.Authorization keeps the repo's reference/);
  for (const name of fs.readdirSync(scratch.repoFiles)) assert.ok(!fs.readFileSync(path.join(scratch.repoFiles, name), 'utf8').includes(token), name);
  assert.ok(!result.output.includes(token), 'the token was printed');
});

test('sync opencode -DryRun right after a sync calls every file unchanged and exports nothing (R4-G2ININSTALL-09)', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'opencode.json', { autoupdate: false });
  writeLive(scratch, 'env.json', { CI: 'true' });
  const real = runSync(scratch);
  assert.equal(real.status, 0, real.output);
  const dryRun = runSync(scratch, ['-DryRun']);
  assert.equal(dryRun.status, 0, dryRun.output);
  assert.match(dryRun.output, /^unchanged: .*opencode\.json\r?$/m);
  assert.match(dryRun.output, /^unchanged: .*env\.json\r?$/m);
  assert.doesNotMatch(dryRun.output, /dry-run: write|exported/);
});

test('sync inside a packaged app writes nothing, and its dry run still lists the plan (R4-ININSTALL-03)', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeLive(scratch, 'env.json', { CI: 'true' });
  const env = scratchEnv(scratch.layout, { AGENTS_INSTALL_TEST_PACKAGED: '1' });
  const run = extraArgs => runPwsh(['-File', SYNC, '-Client', 'opencode', '-RepoDir', scratch.repoDir, ...extraArgs], env);
  const real = run([]);
  assert.notEqual(real.status, 0, real.output);
  assert.match(real.output, /from a normal terminal/);
  assert.deepEqual(fs.readdirSync(scratch.repoFiles), []);
  assert.ok(!fs.existsSync(path.join(path.dirname(scratch.layout.selection), 'sync-state.json')), 'no sync state');
  const dryRun = run(['-DryRun']);
  assert.equal(dryRun.status, 0, dryRun.output);
  assert.match(dryRun.output, /dry-run: write .*env\.json/);
});
