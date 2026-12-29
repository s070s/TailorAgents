// sync.ps1 -Client copilot from a scratch live config dir (COPILOT_HOME) into a scratch repo: only settings.json,
// mcp-config.json and copilot.meta.json come back, without per-PC keys or secrets, and a sync right after an install
// gives the repo files back byte for byte. The real ~/.copilot and this repo's clients/ folder are never written.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, SCRIPT_TIMEOUT_MS, SYNC, newHome, newScratchRoot, noPwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson } from './helpers.mjs';

const TEMPLATE_DIR = path.join(REPO_DIR, 'clients', 'copilot', 'files');
const EXPORTED_FILES = ['copilot.meta.json', 'mcp-config.json', 'settings.json'];

let scratchRoot;
let caseNumber = 0;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

// A fresh scratch home (its .copilot is the live config dir) and a fresh git repo per test.
function newCase() {
  caseNumber += 1;
  const layout = newHome(scratchRoot, `case-${caseNumber}`);
  fs.mkdirSync(layout.copilot, { recursive: true });
  const repoDir = path.join(layout.home, 'repo');
  const repoFiles = path.join(repoDir, 'clients', 'copilot', 'files');
  fs.mkdirSync(repoFiles, { recursive: true });
  spawnSync('git', ['init', '-q', repoDir], { timeout: SCRIPT_TIMEOUT_MS });
  return { layout, configDir: layout.copilot, repoDir, repoFiles };
}

function runSync(scratch, extraArgs = []) {
  return runPwsh(['-File', SYNC, '-Client', 'copilot', '-RepoDir', scratch.repoDir, ...extraArgs], scratchEnv(scratch.layout));
}

// A fake token, built from parts so no file holds a token-shaped literal.
const FAKE_TOKEN = `ghp${'_'}${'a'.repeat(36)}`;

test('sync copilot: leaves out the per-PC keys and secret values, keeps the rest, records the secret paths', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeJson(path.join(scratch.configDir, 'settings.json'), {
    includeCoAuthoredBy: false,
    model: 'some-model',
    effortLevel: 'high',
    disabledMcpServers: ['playwright'],
    enabledMcpServers: ['mine'],
    powershellFlags: ['-NoProfile'],
    hooks: { PreToolUse: [{ type: 'command', bash: 'echo this PC only' }] },
    disableAllHooks: false,
    disabledHooks: ['sha256:abc'],
    subagents: { agents: { reviewer: { model: 'big-model', effortLevel: 'high' }, searcher: { model: 'small-model' } } },
    myToken: `Bearer ${FAKE_TOKEN}`,
  });
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), {
    mcpServers: {
      remote: { type: 'http', url: 'https://example.test/mcp', headers: { Authorization: `Bearer ${FAKE_TOKEN}`, 'X-Plain': 'yes' }, tools: ['*'] },
      local: { type: 'local', command: 'srv', env: { API_KEY: 'plain-by-name', LEVEL: 'debug' }, tools: ['*'] },
    },
  });
  writeJson(path.join(scratch.configDir, 'config.json'), { trustedFolders: ['C:/secret-place'] });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(fs.readdirSync(scratch.repoFiles).sort(), EXPORTED_FILES, 'only the native config comes back, never config.json');
  const settings = readJson(path.join(scratch.repoFiles, 'settings.json'));
  assert.deepEqual(settings, { includeCoAuthoredBy: false, powershellFlags: ['-NoProfile'], subagents: { agents: { reviewer: { effortLevel: 'high' } } } });
  const mcpText = fs.readFileSync(path.join(scratch.repoFiles, 'mcp-config.json'), 'utf8');
  assert.ok(!mcpText.includes(FAKE_TOKEN) && !mcpText.includes('plain-by-name'), 'no secret reaches the repo');
  const servers = JSON.parse(mcpText).mcpServers;
  assert.deepEqual(servers.remote.headers, { 'X-Plain': 'yes' });
  assert.deepEqual(servers.local.env, { LEVEL: 'debug' });
  const meta = readJson(path.join(scratch.repoFiles, 'copilot.meta.json'));
  assert.deepEqual(meta.secretSettingKeys, ['myToken']);
  assert.deepEqual(meta.secretConfigKeys, ['mcpServers.local.env.API_KEY', 'mcpServers.remote.headers.Authorization']);
});

test('sync copilot, then install: a server with dots in its name keeps its secret header without a step, and its emptied list item goes (R4-ININSTALL-13)', { skip: noPwsh }, () => {
  const scratch = newCase();
  const live = {
    mcpServers: {
      'io.example.docs': {
        type: 'http', url: 'https://example.test/mcp', headers: { Authorization: `Bearer ${FAKE_TOKEN}` }, tools: ['*'],
        checks: [{ name: 'api', command: `curl -H "Authorization: Bearer ${FAKE_TOKEN}" x` }, { name: 'disk', command: 'df' }],
      },
    },
  };
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), live);
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'copilot.meta.json')).secretConfigKeys,
    ['mcpServers.io.example.docs.checks.0.command', 'mcpServers.io.example.docs.headers.Authorization']);
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'mcp-config.json')).mcpServers['io.example.docs'].checks, [{ name: 'disk', command: 'df' }]);
  const install = runInstall(scratch.layout, ['-Clients', 'copilot', '-Set', 'Essentials', '-TreeDir', scratch.repoFiles]);
  assert.equal(install.status, 0, install.output);
  assert.doesNotMatch(install.output, /set "mcpServers\.io\.example\.docs\.headers\.Authorization"/);
  assert.equal(readJson(path.join(scratch.configDir, 'mcp-config.json')).mcpServers['io.example.docs'].headers.Authorization, live.mcpServers['io.example.docs'].headers.Authorization);
});

test('sync copilot: leaves out a secret flag with its value, name=value arguments and incomplete list items; keeps counts and author names', { skip: noPwsh }, () => {
  const scratch = newCase();
  const key = `ctx7sk-${'1a2b'.repeat(8)}`;
  const sha = '0123456789abcdef'.repeat(2) + '01234567';
  writeJson(path.join(scratch.configDir, 'settings.json'), {
    // a string item that goes before them: the item after it is found at its place in the shorter list
    statusChecks: [`curl -H "Authorization: Bearer ${FAKE_TOKEN}" y`, { name: 'api', command: `curl -H "Authorization: Bearer ${FAKE_TOKEN}" x` }, { name: 'disk', command: 'df' }],
  });
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), {
    mcpServers: {
      ctx: {
        type: 'local', command: 'npx', tools: ['*'],
        args: ['-y', '@upstash/context7-mcp', '--api-key', key, `--token=${'f0'.repeat(20)}`, '--from', `git+https://example.test/x@${sha}`, '--headless'],
        env: { MAX_MCP_OUTPUT_TOKENS: '32000', GIT_AUTHOR_NAME: 'Someone', Authorization: 'plain-by-name' },
      },
    },
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const mcpText = fs.readFileSync(path.join(scratch.repoFiles, 'mcp-config.json'), 'utf8');
  assert.ok(!mcpText.includes(key) && !mcpText.includes('f0f0') && !mcpText.includes('plain-by-name'), 'a secret reached the repo');
  const server = JSON.parse(mcpText).mcpServers.ctx;
  assert.deepEqual(server.args, ['-y', '@upstash/context7-mcp', '--from', `git+https://example.test/x@${sha}`, '--headless']);
  assert.deepEqual(server.env, { MAX_MCP_OUTPUT_TOKENS: '32000', GIT_AUTHOR_NAME: 'Someone' });
  assert.deepEqual(readJson(path.join(scratch.repoFiles, 'settings.json')).statusChecks, [{ name: 'disk', command: 'df' }], 'the item without its command goes whole');
  const meta = readJson(path.join(scratch.repoFiles, 'copilot.meta.json'));
  assert.deepEqual(meta.secretConfigKeys, ['mcpServers.ctx.args.2', 'mcpServers.ctx.args.3', 'mcpServers.ctx.args.4', 'mcpServers.ctx.env.Authorization']);
  assert.deepEqual(meta.secretSettingKeys, ['statusChecks.0', 'statusChecks.1.command']);
  assert.deepEqual(meta.secretListFlags, { 'mcpServers.ctx.args.2': '--api-key', 'mcpServers.ctx.args.3': '--api-key', 'mcpServers.ctx.args.4': '--token' },
    'the meta names the flag of each secret argument (a --token=value item as --token)');
});

test('sync copilot: a name=value argument removed only for its token-shaped value records no flag', { skip: noPwsh }, () => {
  const scratch = newCase();
  const tokenShapedName = `ghp_${'a1b2'.repeat(5)}_KEY`;
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), {
    mcpServers: { ctx: { type: 'local', command: 'npx', tools: ['*'], args: ['-y', `${tokenShapedName}=value`, '--token=plain'] } },
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const meta = readJson(path.join(scratch.repoFiles, 'copilot.meta.json'));
  assert.deepEqual(meta.secretConfigKeys, ['mcpServers.ctx.args.1', 'mcpServers.ctx.args.2']);
  assert.deepEqual(meta.secretListFlags, { 'mcpServers.ctx.args.2': '--token' }, 'the token-shaped prefix is not in the meta');
  assert.ok(!JSON.stringify(meta).includes('ghp_'), 'the token-shaped text reached the meta');
});

test('sync copilot records no secretListFlags entry for a token-shaped flag word', { skip: noPwsh }, () => {
  const scratch = newCase();
  const tokenShapedFlag = `--ghp_${'a1b2'.repeat(5)}_KEY`;
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), {
    mcpServers: { ctx: { type: 'local', command: 'npx', tools: ['*'], args: ['-y', tokenShapedFlag, 'value'] } },
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const meta = readJson(path.join(scratch.repoFiles, 'copilot.meta.json'));
  assert.ok(!JSON.stringify(meta).includes('ghp_'), 'the token-shaped flag reached the meta');
});

test('sync copilot keeps the repo\'s secret names of a file it did not export, and writes no meta file without any export', { skip: noPwsh }, () => {
  const scratch = newCase();
  const metaPath = path.join(scratch.repoFiles, 'copilot.meta.json');
  const flagMap = { 'mcpServers.ctx.args.2': '--api-key' };
  writeJson(metaPath, { secretSettingKeys: [], secretConfigKeys: ['mcpServers.remote.headers.Authorization', 'mcpServers.ctx.args.2'], secretListFlags: flagMap, tokens: {} });
  const nothing = runSync(scratch);
  assert.equal(nothing.status, 0, nothing.output);
  assert.deepEqual(readJson(metaPath).tokens, {}, 'no export: the meta file stays as it was');
  writeJson(path.join(scratch.configDir, 'settings.json'), { includeCoAuthoredBy: false });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(metaPath).secretConfigKeys, ['mcpServers.remote.headers.Authorization', 'mcpServers.ctx.args.2']);
  assert.deepEqual(readJson(metaPath).secretListFlags, flagMap, 'the flag map of the file not exported stays');
});

// install.ps1 takes an empty config file for a missing one, so sync does too; anything else without a JSON object is named.
for (const [emptyName, otherName] of [['mcp-config.json', 'settings.json'], ['settings.json', 'mcp-config.json']]) {
  test(`sync copilot: an empty ${emptyName} is absent, leaves the repo copy and does not stop the export of ${otherName}; a broken one is named`, { skip: noPwsh }, () => {
    const scratch = newCase();
    const repoText = '{ "from": "another PC" }\n';
    fs.writeFileSync(path.join(scratch.repoFiles, emptyName), repoText);
    fs.writeFileSync(path.join(scratch.configDir, emptyName), '');
    writeJson(path.join(scratch.configDir, otherName), { own: 'value' });
    const result = runSync(scratch);
    assert.equal(result.status, 0, result.output);
    assert.ok(result.output.includes(`absent: ${emptyName} (empty on this PC`), result.output);
    assert.equal(fs.readFileSync(path.join(scratch.repoFiles, emptyName), 'utf8'), repoText);
    assert.equal(readJson(path.join(scratch.repoFiles, otherName)).own, 'value');
    for (const [text, message] of [['[]', 'holds no JSON object'], ['{ "a": 1', 'is not valid JSON']]) {
      fs.writeFileSync(path.join(scratch.configDir, emptyName), text);
      const refused = runSync(scratch);
      assert.notEqual(refused.status, 0, refused.output);
      // pwsh wraps a long error message onto lines that start with "|", so the text is compared without blanks
      assert.ok(refused.output.replace(/[\s|]+/g, '').includes(`${emptyName}${message.replaceAll(' ', '')}`), refused.output);
    }
  });
}

// ConvertFrom-Json would read a date-like text as a DateTime and write it back in this PC's time zone
test('sync copilot keeps a date-like text of the PC\'s settings.json and mcp-config.json byte for byte', { skip: noPwsh }, () => {
  const scratch = newCase();
  const dates = { lastSeen: '2026-11-17T10:00:00.123456+05:00', lastSeenWest: '2026-11-17T10:00:00.123456-07:00' };
  writeJson(path.join(scratch.configDir, 'settings.json'), { powershellFlags: ['-NoProfile'], ...dates });
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), { mcpServers: { local: { type: 'local', command: 'srv', tools: ['*'], since: dates.lastSeen } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const settings = readJson(path.join(scratch.repoFiles, 'settings.json'));
  assert.equal(settings.lastSeen, dates.lastSeen);
  assert.equal(settings.lastSeenWest, dates.lastSeenWest);
  assert.equal(readJson(path.join(scratch.repoFiles, 'mcp-config.json')).mcpServers.local.since, dates.lastSeen);
});

test('sync copilot right after an install of this repo gives back settings.json, mcp-config.json and copilot.meta.json byte for byte', { skip: noPwsh }, () => {
  const scratch = newCase();
  const install = runInstall(scratch.layout, ['-Clients', 'copilot', '-Set', 'Essentials']);
  assert.equal(install.status, 0, install.output);
  for (const name of EXPORTED_FILES) fs.copyFileSync(path.join(TEMPLATE_DIR, name), path.join(scratch.repoFiles, name));
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  for (const name of EXPORTED_FILES) {
    assert.equal(fs.readFileSync(path.join(scratch.repoFiles, name), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, name), 'utf8'), name);
  }
});

test('sync copilot keeps the repo\'s key order in settings.json and mcp-config.json, so a PC with another order moves nothing', { skip: noPwsh }, () => {
  const scratch = newCase();
  const repoTexts = {
    'settings.json': '{\n  "powershellFlags": ["-NoProfile", "-NonInteractive"],\n  "footer": { "a": 1, "b": 2 }\n}\n',
    'mcp-config.json': '{\n  "mcpServers": {\n    "mine": { "type": "local", "command": "srv" }\n  }\n}\n',
  };
  for (const [name, text] of Object.entries(repoTexts)) fs.writeFileSync(path.join(scratch.repoFiles, name), text);
  writeJson(path.join(scratch.configDir, 'settings.json'), { footer: { b: 2, a: 1 }, powershellFlags: ['-NoProfile', '-NonInteractive'] });
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), { mcpServers: { mine: { command: 'srv', type: 'local' } } });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  for (const [name, text] of Object.entries(repoTexts)) assert.equal(fs.readFileSync(path.join(scratch.repoFiles, name), 'utf8'), text, name);
});

test('sync copilot after an install over live server secrets keeps them out of the repo copy', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeJson(path.join(scratch.configDir, 'mcp-config.json'), {
    mcpServers: { playwright: { type: 'local', command: 'old', env: { MY_API_KEY: FAKE_TOKEN }, headers: { Authorization: `Bearer ${FAKE_TOKEN}` } } },
  });
  const install = runInstall(scratch.layout, ['-Clients', 'copilot', '-Set', 'Essentials']);
  assert.equal(install.status, 0, install.output);
  assert.match(fs.readFileSync(path.join(scratch.configDir, 'mcp-config.json'), 'utf8'), new RegExp(FAKE_TOKEN), 'the install kept the live secret');
  for (const name of EXPORTED_FILES) fs.copyFileSync(path.join(TEMPLATE_DIR, name), path.join(scratch.repoFiles, name));
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(path.join(scratch.repoFiles, 'mcp-config.json'), 'utf8'), fs.readFileSync(path.join(TEMPLATE_DIR, 'mcp-config.json'), 'utf8'));
  assert.ok(!fs.readFileSync(path.join(scratch.repoFiles, 'copilot.meta.json'), 'utf8').includes(FAKE_TOKEN));
});

test('sync copilot writes this PC\'s home as ~ in the skill location lists and as <HOME> tokens elsewhere, and install expands the tokens again', { skip: noPwsh }, () => {
  const scratch = newCase();
  const homeForward = scratch.layout.home.replace(/\\/g, '/');
  const homeBackslash = scratch.layout.home.replace(/\//g, '\\');
  writeJson(path.join(scratch.configDir, 'settings.json'), {
    ignoredSkillsLocations: [`${homeBackslash}\\skills`, `${homeForward}/more`, '~/.agents/skills', 'D:/elsewhere'],
    skillDirectories: [`${homeForward}/dirs`],
    ownPath: `${homeForward}/proj`,
    ownCommand: `node "${homeBackslash}\\tool.js"`,
  });
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  const settings = readJson(path.join(scratch.repoFiles, 'settings.json'));
  assert.deepEqual(settings.ignoredSkillsLocations, ['~/skills', '~/more', '~/.agents/skills', 'D:/elsewhere']);
  assert.deepEqual(settings.skillDirectories, ['<HOME>/dirs']);
  assert.equal(settings.ownPath, '<HOME>/proj');
  assert.equal(settings.ownCommand, 'node "<HOMEW>\\tool.js"');
  const text = fs.readFileSync(path.join(scratch.repoFiles, 'settings.json'), 'utf8');
  assert.ok(!text.includes(homeForward) && !text.includes(scratch.layout.home.replace(/\\/g, '\\\\')), 'no PC path reaches the repo');
  // install restores the same absolute paths from that repo copy
  fs.rmSync(path.join(scratch.configDir, 'settings.json'));
  fs.copyFileSync(path.join(TEMPLATE_DIR, 'mcp-config.json'), path.join(scratch.repoFiles, 'mcp-config.json'));
  fs.copyFileSync(path.join(TEMPLATE_DIR, 'copilot.meta.json'), path.join(scratch.repoFiles, 'copilot.meta.json'));
  const tree = path.join(scratch.layout.home, 'tree');
  fs.cpSync(scratch.repoFiles, tree, { recursive: true });
  const install = runInstall(scratch.layout, ['-Clients', 'copilot', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(install.status, 0, install.output);
  const restored = readJson(path.join(scratch.configDir, 'settings.json'));
  assert.equal(restored.ownPath, `${homeForward}/proj`);
  assert.equal(restored.ownCommand, `node "${homeBackslash}\\tool.js"`);
});

test('sync copilot: -DryRun lists what it would write and writes nothing', { skip: noPwsh }, () => {
  const scratch = newCase();
  writeJson(path.join(scratch.configDir, 'settings.json'), { includeCoAuthoredBy: false });
  const result = runSync(scratch, ['-DryRun']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /dry-run: write .*settings\.json/);
  assert.deepEqual(fs.readdirSync(scratch.repoFiles), []);
});

// OAP-AUD4-WINFIX-14: the recorded name of a secret this PC lacks stays in the meta file.
test('sync copilot on a PC without a key keeps its recorded name and flag, and an install where the key is keeps it', { skip: noPwsh }, () => {
  const scratch = newCase();
  const mcpPath = path.join(scratch.configDir, 'mcp-config.json');
  const metaPath = path.join(scratch.repoFiles, 'copilot.meta.json');
  const server = args => ({ mcpServers: { ctx: { type: 'local', command: 'npx', tools: ['*'], args }, gone: { type: 'local', command: 'x', tools: ['*'] } } });
  const withKey = server(['-y', 'pkg', '--api-key', '${FAKE_TOKEN}', '--headless']);
  writeJson(mcpPath, withKey);
  assert.equal(runSync(scratch).status, 0);
  const recorded = readJson(metaPath);
  assert.deepEqual(recorded.secretConfigKeys, ['mcpServers.ctx.args.2', 'mcpServers.ctx.args.3']);

  writeJson(mcpPath, server(['-y', 'pkg', '--headless']));
  const result = runSync(scratch);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(metaPath), recorded, result.output);

  writeJson(mcpPath, withKey);
  const install = runInstall(scratch.layout, ['-Clients', 'copilot', '-Set', 'Essentials', '-TreeDir', scratch.repoFiles]);
  assert.equal(install.status, 0, install.output);
  assert.deepEqual(readJson(mcpPath).mcpServers.ctx.args, withKey.mcpServers.ctx.args);

  // the key replaced by a reference: the name is no longer asked for
  writeJson(mcpPath, server(['-y', 'pkg', '--api-key', '{env:CTX_KEY}', '--headless']));
  assert.equal(runSync(scratch).status, 0);
  assert.deepEqual(readJson(metaPath).secretConfigKeys, []);
});
