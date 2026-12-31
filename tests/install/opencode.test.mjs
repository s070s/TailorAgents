// install.ps1 -Clients opencode against scratch homes: the tree, the opencode.json merge (OpenCode 1 -> 2.x, rules,
// MCP servers, models, shell), retired and changed files, secrets and the OpenCode Desktop step (ported from
// legacy/opencode-pc/tests/bootstrap.test.mjs). The real OpenCode config dir is never read.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openCodeShellAsks } from '../../tools/generators.mjs';
import { INSTALL, PWSH_ARGS, REPO_DIR, SCRIPT_TIMEOUT_MS, installedHashes, newHome, newScratchRoot, noPwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeFakeWinget, writeJson, writeTree } from './helpers.mjs';

const RETIRED_REPO_FILE = 'skills/retired-example/SKILL.md';

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

function installOpenCode(layout, extraArgs = [], options = {}) {
  return runInstall(layout, ['-Clients', 'opencode', '-Set', 'Essentials', ...extraArgs], options);
}

test('install opencode installs the tree, the merged opencode.json and the per-PC files', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'fresh');
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  for (const relative of ['AGENTS.md', 'env.json', 'opencode.json', 'plugins/guards.js', 'hooks/guard-core.mjs', 'hooks/cc/pre-bash.js',
    'agents/reviewer.md', 'commands/finish.md', 'scripts/heavy.mjs', 'skills/finish-checklist/SKILL.md', 'rules/machine.md', 'pc-profile.json', 'repo-files.json']) {
    assert.ok(fs.existsSync(path.join(layout.opencode, ...relative.split('/'))), relative);
  }
  const config = readJson(path.join(layout.opencode, 'opencode.json'));
  // <CFG> becomes this config dir as a forward-slash path
  assert.deepEqual(config.instructions, [`${layout.opencode.replace(/\\/g, '/')}/rules/machine.md`]);
  assert.deepEqual(config.permissions.find(rule => rule.action === 'shell'), { action: 'shell', resource: '*', effect: 'allow' });
  assert.equal(config.update, 'notify');
  assert.ok(!('model' in config), 'no model is invented');
  assert.deepEqual(Object.keys(config.mcp.servers), ['playwright'], 'only the essential MCP server of the inventory');
  assert.match(config.shell || '', /bash\.exe$/i, 'the shell tool runs this PC\'s Git Bash');
  assert.match(result.output, /choose the model in OpenCode Desktop or set it in opencode\.json/);
  assert.match(result.output, /sign in to a model provider in OpenCode Desktop/);
  for (const stays of ['opencode.meta.json', '.rendered', 'auth.json']) assert.ok(!fs.existsSync(path.join(layout.opencode, stays)), stays);
  const machine = fs.readFileSync(path.join(layout.opencode, 'rules', 'machine.md'), 'utf8');
  assert.match(machine, /^# This PC$/m);
  assert.match(machine, /Heavy slots: \d+ /);
  assert.ok(!fs.existsSync(layout.claude), 'nothing of another client is written');
});

// An opencode.json an OpenCode 1 set-up wrote: its keys move to the OpenCode 2 names, the PC's own values stay.
test('install opencode moves an OpenCode 1 config to 2.x and keeps the PC\'s own keys, model, providers, servers and rules; a second run changes nothing', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'merge');
  const seeded = {
    myOwnKey: 'kept',
    model: 'someprovider/some-model',
    provider: { someprovider: { options: { baseURL: 'http://localhost:1/v1' } } },
    agent: { reviewer: { model: 'someprovider/big-model', variant: 'high' } },
    permission: {
      edit: 'ask',
      bash: { '*': 'ask', 'my-own-tool --wipe *': 'deny', 'git push *': 'deny' },
      custom_tool: 'deny',
    },
    mcp: {
      'my-server': { type: 'local', command: ['my-server'], enabled: true },
      playwright: { type: 'local', command: ['old'], enabled: true },
      github: { type: 'remote', url: 'https://old.example', enabled: true },
    },
    instructions: ['my-rules.md'],
    autoupdate: false,
    shell: 'C:\\my\\own\\shell.exe',
  };
  writeJson(path.join(layout.opencode, 'opencode.json'), seeded);
  const first = installOpenCode(layout);
  assert.equal(first.status, 0, first.output);
  const config = readJson(path.join(layout.opencode, 'opencode.json'));
  assert.equal(config.myOwnKey, 'kept');
  assert.equal(config.model, 'someprovider/some-model');
  assert.deepEqual(config.provider, seeded.provider, 'OpenCode 2 still reads provider: left as it is');
  for (const key of ['permission', 'agent', 'autoupdate']) assert.ok(!(key in config), `${key} moved to its OpenCode 2 name`);
  assert.deepEqual(config.agents, { reviewer: { model: 'someprovider/big-model#high' } }, 'model and variant become provider/model#variant');
  assert.equal(config.update, 'notify', 'the repo defines update');
  assert.equal(config.shell, 'C:\\my\\own\\shell.exe', 'a shell the PC chose stays');
  assert.doesNotMatch(first.output, /choose the model in OpenCode Desktop/, 'a PC that has a model is not asked for one');
  // the repo's rules come first; for an action and resource both have, the stricter effect stays in the repo's place;
  // the PC's own rules come after them
  const key = rule => `${rule.action}|${rule.resource}|${rule.effect}`;
  const keys = config.permissions.map(key);
  assert.equal(keys.find(entry => entry.startsWith('shell|*|')), 'shell|*|ask', 'the PC asks for every command: it keeps asking');
  assert.ok(!keys.includes('shell|*|allow'));
  assert.ok(keys.indexOf('shell|*|ask') < keys.indexOf('shell|git clean|deny'), 'in the repo\'s place, so the repo\'s denies still come after it');
  assert.ok(keys.includes('shell|git push *|deny') && !keys.includes('shell|git push *|ask'), 'the PC\'s stricter effect for a rule both define');
  assert.ok(keys.includes('edit|*|ask'), 'the repo defines no edit rule, so the PC\'s own stays');
  assert.ok(keys.includes('custom_tool|*|deny'));
  assert.ok(keys.indexOf('shell|my-own-tool --wipe *|deny') > keys.indexOf('shell|git push *|deny'), 'own rules come after the repo\'s');
  // MCP: own server stays, the repo's definition replaces the old one but the PC's on/off choice stays, an unchosen inventory server goes
  assert.deepEqual(Object.keys(config.mcp), ['servers']);
  assert.deepEqual(config.mcp.servers['my-server'], { type: 'local', command: ['my-server'], disabled: false });
  assert.deepEqual(config.mcp.servers.playwright.command.slice(0, 2), ['npx', '-y']);
  assert.equal(config.mcp.servers.playwright.disabled, false);
  assert.equal(config.mcp.servers.playwright.codemode, false, 'an entry from before the key gets it');
  assert.ok(!('github' in config.mcp.servers), 'github is optional and was not chosen');
  assert.match(first.output, /removed: mcp\.servers\.github /);
  assert.deepEqual(config.instructions.length, 2);
  assert.ok(config.instructions.includes('my-rules.md'));
  const backups = fs.readdirSync(layout.opencode).filter(name => name.startsWith('opencode.json.bak-'));
  assert.equal(backups.length, 1, 'the PC\'s opencode.json is backed up before the merge');
  assert.deepEqual(readJson(path.join(layout.opencode, backups[0])), seeded);

  const before = installedHashes(layout);
  const second = installOpenCode(layout);
  assert.equal(second.status, 0, second.output);
  assert.match(second.output, /unchanged: opencode\.json/);
  assert.match(second.output, /summary \(opencode\): 0 created, 0 replaced/);
  assert.deepEqual(installedHashes(layout), before, 'a second run must not change or add a file');
});

// OpenCode's measured step durations sat in the temp folder it shared with Claude Code; its own temp folder gets a
// copy once, and the shared file stays for Claude Code.
test('install opencode copies durations.jsonl once from the shared temp folder into its own, never in a dry run', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'durations');
  const shared = path.join(layout.temp, 'claude', 'durations.jsonl');
  const own = path.join(layout.temp, 'opencode', 'durations.jsonl');
  const seeded = '{"step":"build","ms":1000}\n';
  fs.mkdirSync(path.dirname(shared), { recursive: true });
  fs.writeFileSync(shared, seeded);

  const dryRun = installOpenCode(layout, ['-DryRun']);
  assert.equal(dryRun.status, 0, dryRun.output);
  assert.ok(!fs.existsSync(own), 'a dry run copies nothing');

  const first = installOpenCode(layout);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /durations\.jsonl \(copied once from /);
  assert.equal(fs.readFileSync(own, 'utf8'), seeded);

  const grown = `${seeded}{"step":"test","ms":2000}\n`;
  fs.writeFileSync(shared, grown);
  const second = installOpenCode(layout);
  assert.equal(second.status, 0, second.output);
  assert.doesNotMatch(second.output, /copied once from/);
  assert.equal(fs.readFileSync(own, 'utf8'), seeded, 'the second run copies nothing');
  assert.equal(fs.readFileSync(shared, 'utf8'), grown, 'the shared file stays as it is');
});

const ruleOf = (action, resource, effect) => ({ action, resource, effect });
const ruleKeys = configPath => readJson(configPath).permissions.map(entry => `${entry.action}|${entry.resource}|${entry.effect}`);

// An old-repo PC (no rule record) kept its external_directory ask-all after the repo's allows for OpenCode's own
// folders, and the last match turned every use of them into a dialog.
test('install opencode removes the edit and external_directory rules an install from before the rule record wrote, and keeps the PC\'s other rules', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-rules');
  writeJson(path.join(layout.opencode, 'opencode.json'), { permission: { edit: 'allow', external_directory: { '*': 'ask', 'D:/mine/*': 'allow' }, webfetch: 'ask' } });
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  const config = readJson(path.join(layout.opencode, 'opencode.json'));
  assert.ok(!config.permissions.some(rule => rule.action === 'edit'), 'the old top-level edit allow would let the plan agent edit');
  assert.deepEqual(config.permissions.filter(rule => rule.action === 'external_directory').map(rule => rule.resource), ['*/Temp/opencode/*', '*/.config/opencode/*', 'D:/mine/*'],
    'the old ask-all would come after the allows for OpenCode\'s own folders');
  assert.deepEqual(config.permissions.filter(rule => rule.action === 'webfetch').map(rule => rule.effect), ['ask'], 'the PC\'s stricter webfetch rule stays');
  // the same rules written in the OpenCode 2 shape
  const native = newHome(scratchRoot, 'retired-rules-v2');
  writeJson(path.join(native.opencode, 'opencode.json'), { permissions: [ruleOf('edit', '*', 'allow'), ruleOf('external_directory', '*', 'ask'), ruleOf('my_action', '*', 'deny')] });
  const second = installOpenCode(native);
  assert.equal(second.status, 0, second.output);
  const nativeKeys = ruleKeys(path.join(native.opencode, 'opencode.json'));
  assert.ok(!nativeKeys.includes('edit|*|allow') && !nativeKeys.includes('external_directory|*|ask'));
  assert.equal(nativeKeys[nativeKeys.length - 1], 'my_action|*|deny');
});

// The PC's rule was taken from its first match, but OpenCode applies the last: allow followed by ask (in effect: ask)
// lost the ask.
test('install opencode takes the PC\'s rule for a target from its last match, in the place of its first', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'last-match');
  writeJson(path.join(layout.opencode, 'opencode.json'), { permissions: [ruleOf('shell', '*', 'allow'), ruleOf('my_action', '*', 'deny'), ruleOf('shell', '*', 'ask'), ruleOf('my_action', '*', 'allow')] });
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  const keys = ruleKeys(path.join(layout.opencode, 'opencode.json'));
  assert.equal(keys.find(entry => entry.startsWith('shell|*|')), 'shell|*|ask', 'the PC asks for every command: it keeps asking');
  assert.ok(!keys.includes('shell|*|allow'));
  assert.deepEqual(keys.filter(entry => entry.startsWith('my_action|')), ['my_action|*|allow'], 'one rule per target, its last effect');
});

// The merge kept the repo's rule for a target both had, so a stricter rule of the PC's lost to the repo's.
test('install opencode tells the repo\'s earlier rules (the rule record) from the PC\'s own: the record\'s are replaced or go, the PC\'s stay', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'rule-record');
  const first = installOpenCode(layout);
  assert.equal(first.status, 0, first.output);
  const recordPath = path.join(layout.opencode, 'opencode-repo-rules.json');
  const configPath = path.join(layout.opencode, 'opencode.json');
  const record = readJson(recordPath);
  assert.deepEqual(record.permissions, readJson(configPath).permissions, 'a fresh install records exactly the repo\'s rules');
  // an earlier repo version denied git push and asked for old-tool; this PC added its own rules since
  const config = readJson(configPath);
  config.permissions = config.permissions.map(rule => (rule.resource === 'git push *' ? ruleOf('shell', 'git push *', 'deny') : rule));
  config.permissions.push(ruleOf('shell', 'old-tool *', 'ask'), ruleOf('shell', 'npm test', 'deny'), ruleOf('external_directory', '*', 'ask'));
  writeJson(configPath, config);
  record.permissions = record.permissions.map(rule => (rule.resource === 'git push *' ? ruleOf('shell', 'git push *', 'deny') : rule));
  record.permissions.push(ruleOf('shell', 'old-tool *', 'ask'));
  writeJson(recordPath, record);
  const second = installOpenCode(layout);
  assert.equal(second.status, 0, second.output);
  const keys = ruleKeys(configPath);
  assert.ok(keys.includes('shell|git push *|ask') && !keys.includes('shell|git push *|deny'), 'the repo\'s own earlier rule takes the repo\'s current effect');
  assert.ok(!keys.some(entry => entry.startsWith('shell|old-tool *|')), 'a recorded rule the repo no longer defines goes');
  assert.ok(keys.includes('shell|npm test|deny') && keys.includes('external_directory|*|ask'), 'the PC\'s own rules stay');
  const newRecord = readJson(recordPath).permissions;
  assert.ok(!newRecord.some(rule => rule.resource === 'old-tool *'));
  assert.deepEqual(readJson(configPath).permissions.slice(0, newRecord.length), newRecord, 'the record holds the repo\'s current rules, which come first');
});

test('install opencode -Model and -AgentModel write the models; a malformed model is refused before anything is written', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'model');
  for (const model of ['no-slash-here', 'p/m#a#b']) {
    const bad = installOpenCode(layout, ['-Model', model]);
    assert.notEqual(bad.status, 0, bad.output);
    assert.match(bad.output, /must look like provider\/model-id/);
    assert.ok(!fs.existsSync(layout.opencode), 'nothing is written in the config dir');
    assert.ok(!fs.existsSync(layout.selection), 'nor the selection');
  }
  const good = installOpenCode(layout, ['-Model', 'p/main', '-AgentModel', 'searcher=p/small#low,reviewer=p/big']);
  assert.equal(good.status, 0, good.output);
  const config = readJson(path.join(layout.opencode, 'opencode.json'));
  assert.equal(config.model, 'p/main');
  assert.equal(config.agents.searcher.model, 'p/small#low');
  assert.equal(config.agents.reviewer.model, 'p/big');
  assert.ok(!('agent' in config));
  assert.doesNotMatch(good.output, /choose the model in OpenCode Desktop/);
});

// A misspelt -AgentModel name added an agent of its own that only had a model.
test('install opencode -AgentModel refuses an agent no one defines, and takes OpenCode\'s, the repo\'s and the PC\'s own', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'agent-names');
  const typo = installOpenCode(layout, ['-AgentModel', 'reviwer=p/big']);
  assert.notEqual(typo.status, 0, typo.output);
  assert.match(typo.output, /-AgentModel names agent 'reviwer', which is neither/);
  assert.ok(!fs.existsSync(path.join(layout.opencode, 'opencode.json')), 'nothing is written');
  fs.mkdirSync(path.join(layout.opencode, 'agents'), { recursive: true });
  fs.writeFileSync(path.join(layout.opencode, 'agents', 'my-helper.md'), '---\ndescription: mine\nmode: subagent\n---\nHelp.\n');
  const good = installOpenCode(layout, ['-AgentModel', 'my-helper=p/a,plan=p/b,reviewer=p/c']);
  assert.equal(good.status, 0, good.output);
  const config = readJson(path.join(layout.opencode, 'opencode.json'));
  assert.deepEqual([config.agents['my-helper'].model, config.agents.plan.model, config.agents.reviewer.model], ['p/a', 'p/b', 'p/c']);
});

test('install opencode says which of opencode.json and opencode.jsonc beside it wins (R4-INOPENCODE-13)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'jsonc-beside');
  writeJson(path.join(layout.opencode, 'opencode.json'), { model: 'p/m' });
  fs.writeFileSync(path.join(layout.opencode, 'opencode.jsonc'), '{}\n');
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /opencode\.jsonc exists next to opencode\.json: OpenCode reads both, single values such as shell and model come from the \.jsonc, and its permission rules are added after this install's rules, so they win where both match/);
});

test('install opencode leaves an opencode.json with comments alone and reports it', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'jsonc');
  const original = '{\n  // my notes\n  "model": "p/m"\n}\n';
  fs.mkdirSync(layout.opencode, { recursive: true });
  fs.writeFileSync(path.join(layout.opencode, 'opencode.json'), original);
  fs.writeFileSync(path.join(layout.opencode, 'opencode.jsonc'), '{}\n');
  const result = installOpenCode(layout);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: opencode\.json on this PC is not plain JSON/);
  // the remedy names the file and the rerun, not a hand merge from the repo copy (I5-05)
  assert.ok(result.output.includes(`remove the comments or the trailing comma from ${path.join(layout.opencode, 'opencode.json')}`), result.output);
  assert.match(result.output, /run install\.ps1 -Clients opencode again/);
  assert.equal(fs.readFileSync(path.join(layout.opencode, 'opencode.json'), 'utf8'), original);
});

test('install opencode moves an unchanged file the repo no longer has to a .bak-* copy', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-file');
  // a first run of its own writes repo-files.json, so this test does not depend on another one
  const first = installOpenCode(layout);
  assert.equal(first.status, 0, first.output);
  const manifestPath = path.join(layout.opencode, 'repo-files.json');
  assert.ok(fs.existsSync(manifestPath), 'the first run should have written repo-files.json');
  const retiredPath = path.join(layout.opencode, ...RETIRED_REPO_FILE.split('/'));
  const content = '---\nname: retired-example\ndescription: "gone from the repo"\n---\n';
  fs.mkdirSync(path.dirname(retiredPath), { recursive: true });
  fs.writeFileSync(retiredPath, content);
  const manifest = readJson(manifestPath);
  // the manifest is keyed by the Windows relative path and stores Get-FileHash's upper-case SHA256
  manifest[RETIRED_REPO_FILE.split('/').join('\\')] = crypto.createHash('sha256').update(content).digest('hex').toUpperCase();
  writeJson(manifestPath, manifest);
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(retiredPath), 'the retired file should be moved away');
  const backups = fs.readdirSync(path.dirname(retiredPath)).filter(name => name.startsWith('SKILL.md.bak-'));
  assert.equal(backups.length, 1, result.output);
});

test('install opencode never retires a merged file (env.json) that an older repo-files.json still lists', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'merged-file-record');
  const first = installOpenCode(layout);
  assert.equal(first.status, 0, first.output);
  const manifestPath = path.join(layout.opencode, 'repo-files.json');
  const envPath = path.join(layout.opencode, 'env.json');
  const manifest = readJson(manifestPath);
  // an install from before env.json became a merged file recorded it with the live file's hash
  manifest['env.json'] = crypto.createHash('sha256').update(fs.readFileSync(envPath)).digest('hex').toUpperCase();
  writeJson(manifestPath, manifest);
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  assert.ok(fs.existsSync(envPath));
  assert.deepEqual(fs.readdirSync(layout.opencode).filter(name => name.startsWith('env.json.bak-')), [], result.output);
  assert.doesNotMatch(result.output, /removed \(backed up\)\s+env\.json|env\.json was removed from the repo/);
});

test('install opencode keeps a file of the repo that this PC changed, as a .bak-* copy of the old one', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'changed-file');
  assert.equal(installOpenCode(layout).status, 0);
  const agentsPath = path.join(layout.opencode, 'AGENTS.md');
  const original = fs.readFileSync(agentsPath, 'utf8');
  fs.writeFileSync(agentsPath, `${original}\nlocal edit\n`);
  const result = installOpenCode(layout);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(agentsPath, 'utf8'), original, 'the repo file wins');
  const backups = fs.readdirSync(layout.opencode).filter(name => name.startsWith('AGENTS.md.bak-'));
  assert.equal(backups.length, 1);
  assert.match(fs.readFileSync(path.join(layout.opencode, backups[0]), 'utf8'), /local edit/);
});

// A rendered tree with only an opencode.json and an opencode.meta.json naming the given secret keys.
function newMinimalTree(name, meta = {}) {
  return writeTree(path.join(scratchRoot, name), {
    'opencode.json': '{ "autoupdate": "notify" }\n',
    'opencode.meta.json': `${JSON.stringify(meta)}\n`,
  });
}

test('install opencode runs from a tree with only an opencode.json', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'minimal');
  const result = installOpenCode(layout, ['-TreeDir', newMinimalTree('minimal-tree')]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /summary \(opencode\): /);
});

test('install opencode merges env.json: the PC\'s own keys and its secret values stay, the repo wins per key it sets', { skip: noPwsh }, () => {
  const tree = writeTree(path.join(scratchRoot, 'env-tree'), {
    'opencode.json': '{ "autoupdate": "notify" }\n',
    'opencode.meta.json': `${JSON.stringify({ secretEnvKeys: ['MY_API_KEY'] })}\n`,
    'env.json': `${JSON.stringify({ CI: 'true', PAGER: 'cat' })}\n`,
  });
  const layout = newHome(scratchRoot, 'env-merge');
  writeJson(path.join(layout.opencode, 'env.json'), { PAGER: 'less', MY_API_KEY: 'pc-only-value', MY_OWN: 'kept' });
  const result = installOpenCode(layout, ['-TreeDir', tree]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /merged: env\.json/);
  assert.deepEqual(readJson(path.join(layout.opencode, 'env.json')), { PAGER: 'cat', MY_API_KEY: 'pc-only-value', MY_OWN: 'kept', CI: 'true' });
  const second = installOpenCode(layout, ['-TreeDir', tree]);
  assert.equal(second.status, 0, second.output);
  assert.match(second.output, /unchanged: env\.json/);
});

test('install opencode merges objects key by key (experimental, an MCP server and its environment and headers), lists and scalars from the repo', { skip: noPwsh }, () => {
  const incoming = {
    experimental: { todo: true },
    plugin: ['repo-plugin'],
    mcp: { servers: { playwright: { type: 'local', command: ['npx', 'new'], environment: { REPO_VAR: '1' }, headers: { 'X-Repo': 'a' } } } },
  };
  const tree = writeTree(path.join(scratchRoot, 'nested-tree'), { 'opencode.json': `${JSON.stringify(incoming)}\n`, 'opencode.meta.json': '{}\n' });
  const layout = newHome(scratchRoot, 'nested-merge');
  // a date-like text must stay byte for byte (no time-zone conversion on the way through the merge)
  // two offsets, so at least one differs from the time zone of the PC that runs the test
  const dates = { lastSeen: '2026-11-17T10:00:00.123456+05:00', lastSeenWest: '2026-11-17T10:00:00.123456-07:00' };
  writeJson(path.join(layout.opencode, 'opencode.json'), {
    ...dates,
    experimental: { myflag: true, todo: false },
    plugin: ['pc-plugin'],
    mcp: { servers: { playwright: { type: 'local', command: ['old'], disabled: true, timeout: 5, environment: { PC_TOKEN: 'pc-value', REPO_VAR: '0' }, headers: { Authorization: 'pc-auth' } } } },
  });
  const result = installOpenCode(layout, ['-TreeDir', tree]);
  assert.equal(result.status, 0, result.output);
  const configPath = path.join(layout.opencode, 'opencode.json');
  const config = readJson(configPath);
  assert.deepEqual(config.experimental, { myflag: true, todo: true });
  assert.deepEqual(config.plugin, ['repo-plugin']);
  assert.deepEqual(config.mcp.servers.playwright, {
    type: 'local', command: ['npx', 'new'], disabled: true, timeout: 5,
    environment: { PC_TOKEN: 'pc-value', REPO_VAR: '1' }, headers: { Authorization: 'pc-auth', 'X-Repo': 'a' },
  });
  const text = fs.readFileSync(configPath, 'utf8');
  for (const [key, value] of Object.entries(dates)) assert.ok(text.includes(`"${key}": "${value}"`), `${key} changed: ${text}`);
});

test('install opencode asks only for the secret values this PC has not set, and never prints a value', { skip: noPwsh }, () => {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const setKey = `OCP_TEST_SET_${suffix}`;
  const missingKey = `OCP_TEST_MISSING_${suffix}`;
  const secretValue = `value-${suffix}`;
  const tree = newMinimalTree('secret-tree', {
    secretEnvKeys: [setKey, missingKey],
    secretConfigKeys: ['mcp.servers.custom.headers.Authorization', 'mcp.servers.other.environment.TOKEN'],
  });
  const layout = newHome(scratchRoot, 'secret');
  // this PC has one config value set already (the second path stays unset)
  writeJson(path.join(layout.opencode, 'opencode.json'), { mcp: { servers: { custom: { type: 'remote', url: 'https://x.example', headers: { Authorization: secretValue } } } } });
  // the second run leaves opencode.json unchanged and must still name what is missing
  for (const run of ['first', 'second']) {
    const result = installOpenCode(layout, ['-TreeDir', tree], { extraEnv: { [setKey]: secretValue } });
    assert.equal(result.status, 0, `${run}: ${result.output}`);
    assert.match(result.output, new RegExp(`set the user environment variable "${missingKey}"`), `${run}: ${result.output}`);
    assert.doesNotMatch(result.output, new RegExp(`environment variable "${setKey}"`), `${run}: ${result.output}`);
    assert.match(result.output, /set "mcp\.servers\.other\.environment\.TOKEN" in opencode\.json/, `${run}: ${result.output}`);
    assert.doesNotMatch(result.output, /mcp\.servers\.custom\.headers\.Authorization/, `${run}: ${result.output}`);
    assert.ok(!result.output.includes(secretValue), `${run}: a secret value was printed`);
  }
});

// pwsh.exe's full path from the real PATH, for runs that replace PATH. lstat, not existsSync: the Microsoft Store
// PowerShell is an app execution alias in WindowsApps, a reparse point existsSync reports as missing.
function pwshPath() {
  for (const folder of (process.env.PATH || process.env.Path || '').split(path.delimiter)) {
    const candidate = path.join(folder, 'pwsh.exe');
    if (folder && fs.lstatSync(candidate, { throwIfNoEntry: false })) return candidate;
  }
  return 'pwsh';
}

// The OpenCode step with fake programs first on PATH (and no other opencode): .cmd files that print a version, and the
// scratch LOCALAPPDATA holding a stand-in for OpenCode Desktop's bundled CLI when `desktop` is set. A dry run.
// `desktopFolder` is the install folder name: 2.3 to 2.5 used @opencode-aidesktop, 2.0 @opencodedesktop;
// `rune` puts the CLI where 2.6 and later keep it.
function openCodeStepOutput(files, { desktop = false, desktopFolder = '@opencode-aidesktop', rune = false } = {}) {
  const layout = newHome(scratchRoot, `cli-${crypto.randomBytes(3).toString('hex')}`);
  fs.rmSync(path.join(layout.bin, 'opencode.cmd'));
  // without a winget the step is one to do by hand, not a dry-run command
  writeFakeWinget(layout);
  for (const [name, lines] of Object.entries(files)) fs.writeFileSync(path.join(layout.bin, name), ['@echo off', ...lines, ''].join('\r\n'));
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  if (desktop) {
    const resources = rune ? path.join(layout.home, 'AppData', 'Roaming', 'rune-opencode', 'cli', '2.7.0-x64')
      : path.join(layout.localAppData, 'Programs', desktopFolder, 'resources');
    fs.mkdirSync(resources, { recursive: true });
    // any small program stands in: the step only needs the file and reads the first line it prints
    fs.copyFileSync(path.join(systemRoot, 'System32', 'whoami.exe'), path.join(resources, 'opencode-cli.exe'));
  }
  // node stays reachable (the tree is rendered with it); no other opencode may be found
  const env = scratchEnv(layout, { PATH: `${layout.bin};${path.dirname(process.execPath)};${systemRoot}\\System32` });
  const result = runPwsh(['-File', INSTALL, '-Clients', 'opencode', '-Set', 'Essentials', '-SkipToolkit', '-DryRun'], env, { pwsh: pwshPath() });
  assert.equal(result.status, 0, result.output);
  return result.output;
}

test('install opencode: the OpenCode step installs OpenCode Desktop (dry run), keeps a present one and reports an OpenCode 1 CLI', { skip: noPwsh }, () => {
  const missing = openCodeStepOutput({});
  assert.match(missing, /--- OpenCode\r?\ndry-run: winget install -e --id Anomaly\.OpenCode\.Desktop/);
  const present = openCodeStepOutput({}, { desktop: true });
  assert.match(present, /present: OpenCode Desktop/);
  assert.doesNotMatch(present, /winget install -e --id Anomaly\.OpenCode\.Desktop/);
  const presentOldFolder = openCodeStepOutput({}, { desktop: true, desktopFolder: '@opencodedesktop' });
  assert.match(presentOldFolder, /present: OpenCode Desktop/);
  assert.doesNotMatch(presentOldFolder, /winget install -e --id Anomaly\.OpenCode\.Desktop/);
  assert.match(openCodeStepOutput({}, { desktop: true, rune: true }), /present: OpenCode Desktop/);
  const oldCli = openCodeStepOutput({ 'opencode.cmd': ['echo 1.19.5'] }, { desktop: true });
  assert.match(oldCli, /present: opencode 1\.19\.5/);
  assert.match(oldCli, /is OpenCode 1\.19\.5, which rejects this repo's OpenCode 2 config: remove it \(npm uninstall -g opencode-ai\)/);
  const newCli = openCodeStepOutput({ 'opencode.cmd': ['echo opencode v2.0.29'] }, { desktop: true });
  assert.match(newCli, /present: opencode 2\.0\.29/);
  assert.doesNotMatch(newCli, /which rejects/);
});

// Merge-McpServer and Test-ConfigPathSet of clients/opencode/install.ps1 run on their own: a command list sync took a
// key out of (opencode.meta.json lists its positions) stays the PC's own, and a list path counts as set.
test('install opencode keeps the PC\'s command list with its own key, and finds list paths in the secret steps', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'command-tree'), {
    'opencode.meta.json': JSON.stringify({ secretConfigKeys: ['mcp.servers.ctx.command.3', 'mcp.servers.ctx.command.4'] }),
  });
  const own = { type: 'local', command: ['npx', '-y', 'pkg', '--api-key', 'KEYVALUE'] };
  const repo = { type: 'local', command: ['npx', '-y', 'pkg'] };
  const changedInRepo = { type: 'local', command: ['npx', '-y', 'newer-pkg'] };
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    `$ClientTree = '${treeDir}'`,
    `$own = '${JSON.stringify(own)}' | ConvertFrom-Json -AsHashtable`,
    `$repo = '${JSON.stringify(repo)}' | ConvertFrom-Json -AsHashtable`,
    `$changedInRepo = '${JSON.stringify(changedInRepo)}' | ConvertFrom-Json -AsHashtable`,
    '[ordered]@{',
    "  kept = (Merge-McpServer 'ctx' $own $repo)['command']",
    "  replaced = (Merge-McpServer 'ctx' $own $changedInRepo)['command']",
    "  fresh = (Merge-McpServer 'ctx' $null $repo)['command']",
    "  keySet = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $own } } }) 'mcp.servers.ctx.command.4'",
    "  keyMissing = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $repo } } }) 'mcp.servers.ctx.command.4'",
    '} | ConvertTo-Json -Depth 5 -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  const merged = JSON.parse(result.stdout);
  assert.deepEqual(merged.kept, own.command, 'the PC keeps its key');
  assert.deepEqual(merged.replaced, changedInRepo.command, 'a list the repo changed wins');
  assert.deepEqual(merged.fresh, repo.command);
  assert.equal(merged.keySet, true);
  assert.equal(merged.keyMissing, false);
});

// The meta names the flag of a secret list item (secretListFlags): install finds the PC's key by it, so an index that
// went stale (the repo list changed order since sync recorded it) neither drops the key nor hides the step.
test('install opencode finds the PC\'s key by its recorded flag when the index is stale', { skip: noPwsh }, () => {
  const flagged = writeTree(path.join(scratchRoot, 'flag-tree'), {
    'opencode.meta.json': JSON.stringify({
      secretConfigKeys: ['mcp.servers.ctx.command.2', 'mcp.servers.ctx.command.3'],
      secretListFlags: { 'mcp.servers.ctx.command.2': '--api-key', 'mcp.servers.ctx.command.3': '--api-key' },
    }),
  });
  const own = { type: 'local', command: ['npx', '-y', 'pkg', '--headless', '--api-key', 'KEYVALUE'] };
  const repo = { type: 'local', command: ['npx', '-y', 'pkg', '--headless'] };
  const withoutKey = { type: 'local', command: ['npx', '-y', 'pkg', '--headless', '--extra'] };
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    `$ClientTree = '${flagged}'`,
    `$own = '${JSON.stringify(own)}' | ConvertFrom-Json -AsHashtable`,
    `$repo = '${JSON.stringify(repo)}' | ConvertFrom-Json -AsHashtable`,
    `$withoutKey = '${JSON.stringify(withoutKey)}' | ConvertFrom-Json -AsHashtable`,
    "$meta = Read-JsonFile (Join-Path $ClientTree 'opencode.meta.json')",
    "$flag = Get-SecretListFlag $meta 'mcp.servers.ctx.command.2'",
    '[ordered]@{',
    "  kept = (Merge-McpServer 'ctx' $own $repo)['command']",
    "  flag = $flag",
    "  keySet = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $own } } }) 'mcp.servers.ctx.command.2' $flag",
    "  keyMissing = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $withoutKey } } }) 'mcp.servers.ctx.command.2' $flag",
    "  oldMetaIndexOnly = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $withoutKey } } }) 'mcp.servers.ctx.command.2'",
    '} | ConvertTo-Json -Depth 5 -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  const found = JSON.parse(result.stdout);
  assert.deepEqual(found.kept, own.command, 'the PC keeps its key although the recorded indexes now hold other items');
  assert.equal(found.flag, '--api-key');
  assert.equal(found.keySet, true);
  assert.equal(found.keyMissing, false, 'no key after the flag: the step prints');
  assert.equal(found.oldMetaIndexOnly, true, 'a meta without a flag reads the index alone (as before)');
});

// A reference ({env:}) value counts as the PC's own key only when the repo copy does not hold that same pair.
test('install opencode counts a flag as set only with a real value after it (not a reference, a flag or an empty =)', { skip: noPwsh }, () => {
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    "function Test-Command($Arguments) { Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = [ordered]@{ command = $Arguments } } } }) 'mcp.servers.ctx.command.5' '--api-key' }",
    '[ordered]@{',
    "  keyed = Test-Command @('x', '--api-key', 'KEYVALUE')",
    "  flagThenFlag = Test-Command @('x', '--api-key', '--verbose')",
    "  emptyValue = Test-Command @('x', '--api-key=')",
    "  referenceValue = Test-Command @('x', '--api-key', '{env:KEY}')",
    "  referenceSameInRepo = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = [ordered]@{ command = @('x', '--api-key', '{env:KEY}') } } } }) 'mcp.servers.ctx.command.5' '--api-key' ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = [ordered]@{ command = @('x', '--api-key', '{env:KEY}') } } } })",
    '} | ConvertTo-Json -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { keyed: true, flagThenFlag: false, emptyValue: false, referenceValue: true, referenceSameInRepo: false });
});

test('install opencode finds a --flag=value key by its flag name, not by a longer flag', { skip: noPwsh }, () => {
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    "$set = [ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = [ordered]@{ command = @('-y', '--token=KEYVALUE', 'pkg') } } } }",
    "$notSet = [ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = [ordered]@{ command = @('-y', '--tokens-per-page', 'pkg') } } } }",
    '[ordered]@{',
    "  set = Test-ConfigPathSet $set 'mcp.servers.ctx.command.5' '--token'",
    "  notSet = Test-ConfigPathSet $notSet 'mcp.servers.ctx.command.5' '--token'",
    '} | ConvertTo-Json -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { set: true, notSet: false });
});

test('install opencode keeps a PC key held as an {env:} reference and counts it as set', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'ref-flag-tree'), {
    'opencode.meta.json': JSON.stringify({
      secretConfigKeys: ['mcp.servers.ctx.command.2', 'mcp.servers.ctx.command.3'],
      secretListFlags: { 'mcp.servers.ctx.command.2': '--api-key', 'mcp.servers.ctx.command.3': '--api-key' },
    }),
    'opencode.json': JSON.stringify({ mcp: { servers: { ctx: { type: 'local', command: ['npx', '-y', 'pkg'] } } } }),
  });
  const own = { type: 'local', command: ['npx', '-y', 'pkg', '--api-key', '{env:KEY}'] };
  const repo = { type: 'local', command: ['npx', '-y', 'pkg'] };
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    `$ClientTree = '${treeDir}'`,
    `$own = '${JSON.stringify(own)}' | ConvertFrom-Json -AsHashtable`,
    `$repo = '${JSON.stringify(repo)}' | ConvertFrom-Json -AsHashtable`,
    "$repoConfig = Read-JsonFile (Join-Path $ClientTree 'opencode.json')",
    '[ordered]@{',
    "  kept = (Merge-McpServer 'ctx' $own $repo)['command']",
    "  keySet = Test-ConfigPathSet ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{ ctx = $own } } }) 'mcp.servers.ctx.command.2' '--api-key' $repoConfig",
    '} | ConvertTo-Json -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { kept: own.command, keySet: true });
});

test('install opencode does not read a NAME passthrough word (flag API_KEY, no dashes) as a pair', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'name-flag-tree'), {
    'opencode.meta.json': JSON.stringify({
      secretConfigKeys: ['mcp.servers.ctx.command.4'],
      secretListFlags: { 'mcp.servers.ctx.command.4': 'API_KEY' },
    }),
  });
  const own = { type: 'local', command: ['run', '-e', 'API_KEY', 'image'] };
  const repo = { type: 'local', command: ['run', '-e', 'image'] };
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    `$ClientTree = '${treeDir}'`,
    `$own = '${JSON.stringify(own)}' | ConvertFrom-Json -AsHashtable`,
    `$repo = '${JSON.stringify(repo)}' | ConvertFrom-Json -AsHashtable`,
    "(Merge-McpServer 'ctx' $own $repo)['command'] | ConvertTo-Json -Compress",
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), own.command, 'the PC keeps its passthrough');
});

// The OpenCode step's functions run on their own: common.ps1 and clients/opencode/install.ps1 loaded, then the
// statements, which end with one value written as JSON. As a file: the repo's rules no longer fit
// into a Windows command line (32,767 characters).
function runStepFunctions(statements) {
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'opencode', 'install.ps1')}'`,
    ...statements,
  ].join('\n');
  const scriptFile = path.join(scratchRoot, `step-${crypto.randomBytes(6).toString('hex')}.ps1`);
  fs.writeFileSync(scriptFile, script);
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-File', scriptFile], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr || String(result.error));
  return JSON.parse(result.stdout);
}

// A value as a PowerShell expression, read the way the installer reads its JSON files.
const psValue = value => `(ConvertFrom-JsonText '${JSON.stringify(value).replaceAll("'", "''")}')`;

function repoConfig() {
  const template = fs.readFileSync(path.join(REPO_DIR, 'clients', 'opencode', 'files', 'opencode.json'), 'utf8');
  return JSON.parse(template.replace('{{agents:opencode-shell-asks}}', openCodeShellAsks()));
}

// The effect OpenCode gives a call: that of the last rule whose action and resource patterns match.
function effectOf(rules, action, resource) {
  const escape = part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const matches = (pattern, value) => new RegExp(`^${pattern.split('*').map(escape).join('[\\s\\S]*')}$`).test(value);
  return rules.filter(rule => matches(rule.action, action) && matches(rule.resource, resource)).at(-1)?.effect;
}

// A catch-all rule of an OpenCode 1 config came after the repo's rules and cancelled every deny and ask of them.
test('opencode merge: an OpenCode 1 catch-all allow or ask stands before the repo\'s rules, a deny stays last', { skip: noPwsh }, () => {
  const configs = [
    { permission: 'allow' },
    { permission: { '*': 'ask' } },
    { permission: { '*': 'ask', webfetch: 'allow' } },
    { permission: { '*': 'deny' } },
  ];
  const merged = runStepFunctions([
    '$Inventory = [ordered]@{}',
    `$repo = ${psValue(repoConfig())}`,
    `$configs = ${psValue(configs)}`,
    '$merged = foreach ($config in $configs) { ,@((Merge-OpenCodeConfig -Existing $config -Incoming $repo -InstalledRules $null)["permissions"]) }',
    'ConvertTo-Json -InputObject @($merged) -Depth 5 -Compress',
  ]);
  const [allowAll, askAll, askAllButWeb, denyAll] = merged;
  for (const [rules, catchAll] of [[allowAll, 'allow'], [askAll, 'ask']]) {
    const keys = rules.map(rule => `${rule.action}|${rule.resource}|${rule.effect}`);
    const own = keys.indexOf(`*|*|${catchAll}`);
    assert.ok(own >= 0 && own < keys.indexOf('read|*.env|deny') && own < keys.indexOf('shell|git reset --hard*|deny'), keys.slice(0, 5).join(', '));
    assert.equal(effectOf(rules, 'read', 'a.env'), 'deny');
    assert.equal(effectOf(rules, 'shell', 'git reset --hard'), 'deny');
    assert.equal(effectOf(rules, 'shell', 'git push origin'), 'ask');
    assert.equal(effectOf(rules, 'shell', 'ls'), catchAll);
    assert.equal(effectOf(rules, 'webfetch', 'https://a.example'), catchAll, 'a PC that asks for everything is asked for what the repo allows');
    assert.equal(effectOf(rules, 'my_tool', 'x'), catchAll);
  }
  assert.equal(effectOf(askAllButWeb, 'webfetch', 'https://a.example'), 'allow', 'the PC\'s own exception after its catch-all stays');
  assert.equal(effectOf(askAllButWeb, 'shell', 'ls'), 'ask');
  assert.equal(effectOf(denyAll, 'shell', 'ls'), 'deny');
  assert.equal(effectOf(denyAll, 'read', 'a.txt'), 'deny');
});

test('install opencode keeps a PC that asks for everything asking through later runs, and gives the repo\'s allows back once the catch-all goes', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'catch-all-ask');
  const configPath = path.join(layout.opencode, 'opencode.json');
  writeJson(configPath, { permission: { '*': 'ask' } });
  assert.equal(installOpenCode(layout).status, 0);
  const second = installOpenCode(layout);
  assert.equal(second.status, 0, second.output);
  assert.match(second.output, /unchanged: opencode\.json/);
  const config = readJson(configPath);
  assert.equal(effectOf(config.permissions, 'webfetch', 'https://a.example'), 'ask');
  writeJson(configPath, { ...config, permissions: config.permissions.filter(rule => rule.action !== '*') });
  const third = installOpenCode(layout);
  assert.equal(third.status, 0, third.output);
  assert.equal(effectOf(readJson(configPath).permissions, 'webfetch', 'https://a.example'), 'allow');
});

test('opencode merge: servers directly under mcp beside mcp.servers move into it, mcp.servers winning a name in both', { skip: noPwsh }, () => {
  const local = command => ({ type: 'local', command: [command] });
  const existing = { mcp: { servers: { a: local('a'), both: local('new') }, b: { ...local('b'), enabled: false }, both: local('old'), toggled: { enabled: true } } };
  const merged = runStepFunctions([
    '$Inventory = [ordered]@{}',
    `$merged = Merge-OpenCodeConfig -Existing ${psValue(existing)} -Incoming ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{} } }) -InstalledRules $null`,
    'ConvertTo-Json -InputObject $merged["mcp"] -Depth 5 -Compress',
  ]);
  assert.deepEqual(Object.keys(merged), ['servers']);
  assert.deepEqual(Object.keys(merged.servers).sort(), ['a', 'b', 'both']);
  assert.equal(merged.servers.b.disabled, true);
  assert.deepEqual(merged.servers.both.command, ['new']);
});

test('opencode merge: a server the PC has without a disabled key stays on, a new one starts disabled', { skip: noPwsh }, () => {
  const repo = { type: 'local', command: ['pkg'], disabled: true };
  const merged = runStepFunctions([
    '$ClientTree = "no-tree"',
    `$repo = ${psValue(repo)}`,
    '[ordered]@{',
    `  on = (Merge-McpServer 'a' ${psValue({ type: 'local', command: ['old'] })} $repo)['disabled']`,
    `  noChoice = (Merge-McpServer 'a' ${psValue({ environment: { A: 'b' } })} $repo)['disabled']`,
    "  fresh = (Merge-McpServer 'a' $null $repo)['disabled']",
    '} | ConvertTo-Json -Compress',
  ]);
  assert.deepEqual(merged, { on: false, noChoice: true, fresh: true });
});

test('opencode merge: an unchosen inventory server with something of the PC\'s own stays, one like the repo\'s goes, both named', { skip: noPwsh }, () => {
  const repo = name => ({ type: 'remote', url: `https://${name}.example`, headers: { Authorization: 'Bearer {env:TOKEN}' }, disabled: true });
  const existing = {
    servers: {
      ownHeader: { ...repo('ownHeader'), url: 'https://elsewhere.example', headers: { Authorization: 'Bearer mine' } },
      ownKey: { ...repo('ownKey'), timeout: { catalog: 1 } },
      same: repo('same'),
      older: { ...repo('older'), url: 'https://older.example', disabled: false },
    },
  };
  const names = Object.keys(existing.servers);
  const merged = runStepFunctions([
    `$Inventory = [ordered]@{ mcp = @(${psValue(names.map(id => ({ id })))}) }`,
    '$Selection = [ordered]@{ mcpIds = @() }',
    `$merged = Merge-McpConfig ${psValue(existing)} ${psValue({ servers: Object.fromEntries(names.map(name => [name, repo(name)])) })}`,
    'ConvertTo-Json -InputObject ([ordered]@{ servers = @($merged["servers"].Keys); notes = @($McpNotes) }) -Compress',
  ]);
  assert.deepEqual(merged.servers, ['ownHeader', 'ownKey']);
  for (const name of names) assert.ok(merged.notes.some(line => line.includes(`mcp.servers.${name} `)), `${name}: ${merged.notes.join(' / ')}`);
});

// The move split an agent into agent.<name> (prompt) and agents.<name> (model): OpenCode then drops the first.
test('opencode merge: an OpenCode 1 agent with more than a model stays whole under agent, also with -AgentModel and over a split file', { skip: noPwsh }, () => {
  const own = { prompt: 'Be careful.', permission: { bash: 'deny' } };
  const configs = [
    { agent: { reviewer: { ...own, model: 'p/big', variant: 'high' }, searcher: { model: 'p/small' }, build: { ...own } } },
    { agent: { reviewer: { ...own } }, agents: { reviewer: { model: 'p/big#high' } } },
    { agent: { reviewer: { prompt: 'old' } }, agents: { reviewer: { model: 'p/new', system: 'a real 2.x entry' } } },
  ];
  const results = runStepFunctions([
    `$RepoDir = '${REPO_DIR}'`,
    '$ClientFiles = "no-files"; $ConfigDir = "no-config"',
    "$ClientOptions = [ordered]@{ Model = ''; AgentModel = @('build=p/b') }",
    `$configs = ${psValue(configs)}`,
    '$results = foreach ($config in $configs) { $moved = ConvertFrom-V1Config $config; Add-ModelSetting $moved; $moved }',
    'ConvertTo-Json -InputObject @($results) -Depth 8 -Compress',
  ]);
  const [whole, split, real] = results;
  assert.deepEqual(whole.agent, { reviewer: { ...own, model: 'p/big#high' }, build: { ...own, model: 'p/b' } });
  assert.deepEqual(whole.agents, { searcher: { model: 'p/small' } });
  assert.deepEqual(split.agent.reviewer, { ...own, model: 'p/big#high' });
  assert.ok(!('reviewer' in split.agents), 'no name stands in both');
  assert.deepEqual(real.agent, { reviewer: { prompt: 'old' } });
  assert.deepEqual(real.agents.reviewer, { model: 'p/new', system: 'a real 2.x entry' });
});

function mergePermissionRules(existing, incoming) {
  return runStepFunctions([
    `$merged = Merge-PermissionRule -Existing ${psValue(existing)} -Incoming ${psValue(incoming)} -Installed $null`,
    'ConvertTo-Json -InputObject @($merged) -Depth 5 -Compress',
  ]);
}

// A synced rule stands after the repo's own rule for the same target; the merge took the first and lost it.
test('opencode merge: of two repo rules for one target the last one\'s effect stands in the first one\'s place', { skip: noPwsh }, () => {
  const incoming = [ruleOf('shell', '*', 'allow'), ruleOf('shell', 'git reset --hard*', 'deny'), ruleOf('shell', 'x', 'ask'), ruleOf('shell', 'x', 'deny'), ruleOf('shell', '*', 'ask')];
  assert.deepEqual(mergePermissionRules([], incoming), [ruleOf('shell', '*', 'ask'), ruleOf('shell', 'git reset --hard*', 'deny'), ruleOf('shell', 'x', 'deny')]);
});

// Two repo asks differ only in the case of a flag (git branch -d, -D): both stay.
test('opencode merge: a PC rule that differs from a repo rule only in letter case is not added after it', { skip: noPwsh }, () => {
  const incoming = [ruleOf('shell', 'git push *', 'ask'), ruleOf('shell', 'git branch -d *', 'ask'), ruleOf('shell', 'git branch -D *', 'ask')];
  assert.deepEqual(mergePermissionRules([ruleOf('shell', 'Git Push *', 'allow')], incoming), incoming);
});

test('opencode merge: a PC server of the other type takes the repo\'s entry with only its disabled, timeout and headers', { skip: noPwsh }, () => {
  const local = { type: 'local', command: ['gh-mcp'], environment: { TOKEN: 'x' }, disabled: false, timeout: { catalog: 5 } };
  const remote = { type: 'remote', url: 'https://repo.example', headers: { Authorization: 'Bearer {env:T}' }, disabled: true };
  const merged = runStepFunctions([
    '$ClientTree = "no-tree"',
    `$toRemote = Merge-McpServer 'github' ${psValue(local)} ${psValue(remote)}`,
    `$toLocal = Merge-McpServer 'other' ${psValue({ ...remote, disabled: false })} ${psValue({ type: 'local', command: ['run'], disabled: true })}`,
    'ConvertTo-Json -InputObject ([ordered]@{ toRemote = $toRemote; toLocal = $toLocal; notes = @($McpNotes) }) -Depth 5 -Compress',
  ]);
  assert.deepEqual(merged.toRemote, { ...remote, disabled: false, timeout: { catalog: 5 } });
  assert.deepEqual(merged.toLocal, { type: 'local', command: ['run'], disabled: false });
  assert.match(merged.notes[0], /mcp\.servers\.github .*opencode\.json\.bak-/);
});

test('opencode merge: the 1.x oauth keys of a server get their 2.x names, and an entry with only "enabled" is dropped', { skip: noPwsh }, () => {
  const oauth = { clientId: 'i', clientSecret: 's', scope: 'read', callbackPort: 1234, redirectUri: 'http://127.0.0.1/cb' };
  const existing = { mcp: { far: { type: 'remote', url: 'https://a.example', oauth }, off: { type: 'remote', url: 'https://b.example', oauth: false }, toggled: { enabled: false } } };
  const merged = runStepFunctions([
    `$moved = ConvertFrom-V1Config ${psValue(existing)}`,
    'ConvertTo-Json -InputObject $moved["mcp"]["servers"] -Depth 5 -Compress',
  ]);
  assert.deepEqual(Object.keys(merged), ['far', 'off']);
  assert.deepEqual(merged.far.oauth, { client_id: 'i', client_secret: 's', scope: 'read', callback_port: 1234, redirect_uri: 'http://127.0.0.1/cb' });
  assert.equal(merged.off.oauth, false);
});

test('opencode merge: -AgentModel takes an agent name in any letter case and writes the known one', { skip: noPwsh }, () => {
  const config = runStepFunctions([
    `$RepoDir = '${REPO_DIR}'`,
    '$ClientFiles = "no-files"; $ConfigDir = "no-config"',
    "$ClientOptions = [ordered]@{ Model = ''; AgentModel = @('Reviewer=p/c') }",
    '$config = [ordered]@{}; Add-ModelSetting $config',
    'ConvertTo-Json -InputObject $config -Depth 5 -Compress',
  ]);
  assert.deepEqual(config, { agents: { reviewer: { model: 'p/c' } } });
});

test('opencode merge: a Git Bash shell that is gone is replaced, a present one and a bare program name stay', { skip: noPwsh }, () => {
  const present = path.join(scratchRoot, 'present-git', 'bin', 'bash.exe');
  writeTree(path.dirname(present), { 'bash.exe': '' });
  const gone = path.join(scratchRoot, 'gone-git', 'bin', 'bash.exe');
  const shells = runStepFunctions([
    "$PcProfile = [ordered]@{ gitBash = 'C:\\New\\Git\\bin\\bash.exe' }",
    `$shells = foreach ($shell in ${psValue([gone, present, 'pwsh', path.join(scratchRoot, 'gone', 'nu.exe')])}) { $config = [ordered]@{ shell = $shell }; Add-ShellSetting $config; $config['shell'] }`,
    'ConvertTo-Json -InputObject @($shells) -Compress',
  ]);
  assert.deepEqual(shells, ['C:\\New\\Git\\bin\\bash.exe', present, 'pwsh', path.join(scratchRoot, 'gone', 'nu.exe')]);
});

test('opencode merge: an OpenCode 1 "tools" switch-off meets the repo\'s rules, and a 2.x rule of the PC counts over a 1.x one', { skip: noPwsh }, () => {
  const existing = {
    tools: { webfetch: false, 'my-tool': false, bash: false, write: false, patch: true, read: true, lsp: false },
    permission: { lsp: 'allow', custom: 'allow' },
    permissions: [ruleOf('custom', '*', 'deny')],
  };
  const merged = runStepFunctions([
    '$Inventory = [ordered]@{}',
    `$merged = Merge-OpenCodeConfig -Existing ${psValue(existing)} -Incoming ${psValue(repoConfig())} -InstalledRules $null`,
    'ConvertTo-Json -InputObject $merged -Depth 6 -Compress',
  ]);
  assert.ok(!('tools' in merged));
  assert.equal(effectOf(merged.permissions, 'webfetch', 'https://a.example'), 'deny');
  assert.equal(effectOf(merged.permissions, 'my-tool', 'x'), 'deny');
  assert.equal(effectOf(merged.permissions, 'shell', 'ls'), 'deny');
  assert.equal(effectOf(merged.permissions, 'read', 'a.txt'), 'allow');
  assert.equal(effectOf(merged.permissions, 'lsp', 'a.txt'), 'allow', 'permission counts over tools');
  assert.equal(effectOf(merged.permissions, 'edit', 'a.txt'), 'deny', 'write switched off decides edit, although patch is on');
  assert.equal(effectOf(merged.permissions, 'custom', 'x'), 'deny', 'the 2.x rule counts');
  assert.equal(merged.permissions.filter(rule => rule.action === 'webfetch').length, 1, 'in the repo\'s place');
});

test('opencode merge: a 1.x start time-out, of a server and of "mcp", is kept as the three 2.x time-outs', { skip: noPwsh }, () => {
  const object = { catalog: 1 };
  const existing = { mcp: { timeout: 30000, far: { type: 'remote', url: 'https://a.example', timeout: 60000 }, set: { type: 'local', command: ['x'], timeout: object } } };
  const merged = runStepFunctions([
    '$Inventory = [ordered]@{}',
    `$merged = Merge-OpenCodeConfig -Existing ${psValue(existing)} -Incoming ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{} } }) -InstalledRules $null`,
    'ConvertTo-Json -InputObject $merged["mcp"] -Depth 5 -Compress',
  ]);
  const all = number => ({ startup: number, catalog: number, execution: number });
  assert.deepEqual(merged.timeout, all(30000));
  assert.deepEqual(merged.servers.far.timeout, all(60000));
  assert.deepEqual(merged.servers.set.timeout, object);
});

// A setting the repo dropped stayed on every PC and went back into the repo with that PC's next sync.
test('install opencode takes out what an earlier install wrote and the repo has dropped, and keeps the PC\'s own and changed values', { skip: noPwsh }, () => {
  const server = { type: 'local', command: ['x'], disabled: true };
  const before = writeTree(path.join(scratchRoot, 'dropped-before'), {
    'opencode.json': JSON.stringify({ dropped: 1, changed: 1, mine: 1, instructions: ['repo.md', 'gone.md'], mcp: { servers: { gone: server, kept: { ...server, timeout: { catalog: 1 } } } } }),
    'env.json': JSON.stringify({ DROPPED: 'a', STAYS: 'b' }),
  });
  const after = writeTree(path.join(scratchRoot, 'dropped-after'), {
    'opencode.json': JSON.stringify({ instructions: ['repo.md'], mcp: { servers: { kept: server } } }),
    'env.json': JSON.stringify({ STAYS: 'b' }),
  });
  const layout = newHome(scratchRoot, 'dropped-values');
  const configPath = path.join(layout.opencode, 'opencode.json');
  writeJson(configPath, { mine: 1 });
  const first = installOpenCode(layout, ['-TreeDir', before]);
  assert.equal(first.status, 0, first.output);
  writeJson(configPath, { ...readJson(configPath), changed: 2 });
  const second = installOpenCode(layout, ['-TreeDir', after]);
  assert.equal(second.status, 0, second.output);
  const config = readJson(configPath);
  assert.deepEqual([config.dropped, config.changed, config.mine], [undefined, 2, 1]);
  assert.deepEqual(config.instructions, ['repo.md']);
  assert.deepEqual(config.mcp.servers, { kept: server });
  assert.deepEqual(readJson(path.join(layout.opencode, 'env.json')), { STAYS: 'b' });
});

test('opencode merge: a one-word command an earlier install left as a string is a list of one again', { skip: noPwsh }, () => {
  const server = command => ({ type: 'local', command });
  const merged = runStepFunctions([
    '$ClientTree = "no-tree"',
    '[ordered]@{',
    `  repaired = (Merge-McpServer 'a' ${psValue(server('x'))} ${psValue(server('x'))})['command']`,
    `  list = (Merge-McpServer 'a' ${psValue(server(['x']))} ${psValue(server(['x']))})['command']`,
    `  empty = (Merge-McpServer 'a' ${psValue(server(null))} ${psValue(server(null))})['command']`,
    '} | ConvertTo-Json -Depth 4 -Compress',
  ]);
  assert.deepEqual(merged, { repaired: ['x'], list: ['x'], empty: [] });
});

// OpenCode tells server names apart by letter case, and so does the merge of every other object.
test('opencode merge: servers whose names differ only in letter case both stay', { skip: noPwsh }, () => {
  const local = command => ({ type: 'local', command: [command] });
  const existing = { mcp: { servers: { Web: local('a'), web: local('b') }, Old: local('c'), old: local('d') } };
  const merged = runStepFunctions([
    '$Inventory = [ordered]@{}',
    `$merged = Merge-OpenCodeConfig -Existing ${psValue(existing)} -Incoming ([ordered]@{ mcp = [ordered]@{ servers = [ordered]@{} } }) -InstalledRules $null`,
    'ConvertTo-Json -InputObject $merged["mcp"]["servers"] -Depth 5 -Compress',
  ]);
  assert.deepEqual(Object.keys(merged).sort(), ['Old', 'Web', 'old', 'web']);
});

test('install opencode takes a secret env value that env.json holds as set, also beside a broken opencode.json (R4-INOPENCODE-09, -10)', { skip: noPwsh }, () => {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const inFile = `OCP_TEST_IN_FILE_${suffix}`;
  const tree = newMinimalTree(`env-file-tree`, { secretEnvKeys: [inFile], secretConfigKeys: ['mcp.servers.other.environment.TOKEN'] });
  const layout = newHome(scratchRoot, 'env-file');
  writeJson(path.join(layout.opencode, 'env.json'), { [inFile]: 'value' });
  fs.writeFileSync(path.join(layout.opencode, 'opencode.json'), '{ broken');
  const result = installOpenCode(layout, ['-TreeDir', tree]);
  assert.doesNotMatch(result.output, /install stopped/);
  assert.doesNotMatch(result.output, new RegExp(inFile), result.output);
  assert.match(result.output, /set "mcp\.servers\.other\.environment\.TOKEN" in opencode\.json/);
});

test('install opencode: an unreadable rule record is reported with what it means, not with advice that cannot work (R4-INOPENCODE-12)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'broken-record');
  fs.mkdirSync(layout.opencode, { recursive: true });
  fs.writeFileSync(path.join(layout.opencode, 'opencode-repo-rules.json'), '{ broken');
  const result = installOpenCode(layout);
  assert.match(result.output, /opencode-repo-rules\.json is not valid JSON, so every rule of opencode\.json counted as this PC's own and the record is written anew/);
  assert.doesNotMatch(result.output, /delete it and run install\.ps1 again/);
});

test('install opencode names how to set the models when none is chosen (R4-SWOWNER-07)', { skip: noPwsh }, () => {
  const result = installOpenCode(newHome(scratchRoot, 'no-model'));
  assert.doesNotMatch(result.output, /see README/);
  assert.match(result.output, /-Clients opencode -Model <provider\/model> -AgentModel searcher=<provider\/model>,\.\.\. \(docs\/MANUAL\.md, section 2\)/);
});

test('install opencode: choosing the github server names its token variable as a step, unless it is set (R4-DIFF1-04)', { skip: noPwsh }, () => {
  for (const [value, expected] of [['', true], ['stand-in', false]]) {
    const layout = newHome(scratchRoot, `github-token-${expected}`);
    const result = runInstall(layout, ['-Clients', 'opencode', '-Optional', 'github'], { extraEnv: { GITHUB_MCP_TOKEN: value } });
    assert.equal(result.status, 0, result.output);
    assert.equal(/to use the github MCP server set the user environment variable/.test(result.output), expected, result.output);
  }
});
