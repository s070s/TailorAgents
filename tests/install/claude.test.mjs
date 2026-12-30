// install.ps1 -Clients claude against scratch homes: the settings.json merge, the own-hook handling, retired files,
// secrets and the plugin step (ported from legacy/claude-pc/tests/bootstrap.test.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { renderClient } from '../../tools/render.mjs';
import { PWSH_ARGS, REPO_DIR, SCRIPT_TIMEOUT_MS, fileHashes, installedHashes, newHome, newScratchRoot, noPwsh, readJson, removeScratchRoot, runInstall, runPwsh,
  scratchEnv, writeFakeProgram, writeJson, writeTree } from './helpers.mjs';

const RETIRED_DENY_RULES = ['Bash(git reset *)', 'Bash(git restore:*)', 'PowerShell(git restore *)',
  'Bash(git stash)', 'Bash(git stash -*)', 'PowerShell(git stash pop *)',
  'Bash(git clean *)', 'Bash(git clean:*)', 'PowerShell(git clean *)', 'Bash(git checkout --:*)',
  'Read(**/.env.*)', 'Read(**/.env)', 'Read(**/*.pem)', 'Read(**/id_ed25519_sk)'];
const RETIRED_ALLOW_RULES = ['Bash(fd:*)', 'Bash(git diff:*)', 'Bash(rg:*)'];
const CLEAN_DENY_RULE = 'Bash(git clean -*f*)';
const RETIRED_ASK_RULE = 'Bash(git push *)';
const OWN_DENY_RULE = 'Bash(my-own-tool --wipe *)';
const HARD_RESET_RULE = 'Bash(git reset --hard*)';
const RETIRED_ENV_KEY = 'BASH_DEFAULT_TIMEOUT_MS';
const RETIRED_REPO_FILE = 'skills/retired-example/SKILL.md';

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

function installClaude(layout, extraArgs = [], options = {}) {
  return runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', ...extraArgs], options);
}

test('install claude drops retired rules and env values and keeps the PC\'s own rules', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-rules');
  writeJson(path.join(layout.claude, 'settings.json'), {
    permissions: { allow: [...RETIRED_ALLOW_RULES], deny: [...RETIRED_DENY_RULES, OWN_DENY_RULE], ask: [RETIRED_ASK_RULE] },
    env: { [RETIRED_ENV_KEY]: '600000' },
    effortLevel: 'low',
  });
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  const settings = readJson(path.join(layout.claude, 'settings.json'));
  const deny = settings.permissions.deny;
  assert.equal(settings.effortLevel, 'low', 'a level of the PC\'s own stays');
  for (const rule of RETIRED_DENY_RULES) assert.ok(!deny.includes(rule), `${rule} should be gone`);
  for (const rule of RETIRED_ALLOW_RULES) assert.ok(!settings.permissions.allow.includes(rule), `${rule} should be gone`);
  assert.ok(deny.includes(CLEAN_DENY_RULE), `${CLEAN_DENY_RULE} should be present`);
  assert.ok(deny.includes('Read(//**/.env.local)'), 'the rule that covers the whole PC should be present');
  assert.deepEqual(deny.filter(rule => rule.startsWith('Read(**/')), [], 'every former Read rule should be gone');
  assert.ok(deny.includes(OWN_DENY_RULE), 'the PC\'s own deny rule should stay');
  assert.ok(deny.includes(HARD_RESET_RULE), `${HARD_RESET_RULE} should be present`);
  assert.ok(!(settings.permissions.ask || []).includes(RETIRED_ASK_RULE), `${RETIRED_ASK_RULE} should be gone`);
  assert.ok(!Object.prototype.hasOwnProperty.call(settings.env || {}, RETIRED_ENV_KEY), `${RETIRED_ENV_KEY} should be gone`);
  const backups = fs.readdirSync(layout.claude).filter(name => name.startsWith('settings.json.bak-'));
  assert.equal(backups.length, 1, 'the PC\'s settings.json is backed up before the merge');
});

test('install claude moves an unchanged file the repo no longer has to a .bak-* copy', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-file');
  // a first run of its own writes repo-files.json, so this test does not depend on another one
  const first = installClaude(layout);
  assert.equal(first.status, 0, first.output);
  const manifestPath = path.join(layout.claude, 'repo-files.json');
  assert.ok(fs.existsSync(manifestPath), 'the first run should have written repo-files.json');
  const retiredPath = path.join(layout.claude, ...RETIRED_REPO_FILE.split('/'));
  const content = '---\nname: retired-example\ndescription: "gone from the repo"\n---\n';
  fs.mkdirSync(path.dirname(retiredPath), { recursive: true });
  fs.writeFileSync(retiredPath, content);
  const manifest = readJson(manifestPath);
  // the manifest is keyed by the Windows relative path and stores Get-FileHash's upper-case SHA256
  manifest[RETIRED_REPO_FILE.split('/').join('\\')] = crypto.createHash('sha256').update(content).digest('hex').toUpperCase();
  writeJson(manifestPath, manifest);
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(retiredPath), 'the retired file should be moved away');
  const backups = fs.readdirSync(path.dirname(retiredPath)).filter(name => name.startsWith('SKILL.md.bak-'));
  assert.equal(backups.length, 1, result.output);
});

// OAP-AUD4-OWN-08: the oldest copy holds the PC's settings from before the first install, the newest the last state.
test('install claude keeps the oldest and the newest backup of a merged settings.json', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'oldest-backup');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { model: 'own-model' });
  const backupModels = () => fs.readdirSync(layout.claude).filter(name => name.startsWith('settings.json.bak-')).sort()
    .map(name => readJson(path.join(layout.claude, name)).model);
  assert.equal(installClaude(layout).status, 0);
  for (const model of ['second-model', 'third-model']) {
    writeJson(settingsPath, { ...readJson(settingsPath), model });
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    assert.deepEqual(backupModels(), ['own-model', model]);
  }
});

function hookCommands(entries) {
  return (entries || []).flatMap(entry => entry.hooks.map(handler => handler.command));
}

test('install claude keeps the PC\'s own keys, env and hooks, drops its own retired hooks, and a second run changes nothing',
  { skip: noPwsh }, () => {
    const layout = newHome(scratchRoot, 'merge');
    const ownHookDir = `${layout.claude.replace(/\\/g, '/')}/hooks/cc`;
    const userHook = command => ({ hooks: [{ type: 'command', command }] });
    writeJson(path.join(layout.claude, 'settings.json'), {
      myOwnKey: 'kept',
      env: { MY_OWN_ENV: 'kept' },
      hooks: {
        PreToolUse: [{ matcher: 'MyTool', ...userHook('node "C:/mine/my-hook.js"') }, { matcher: 'Bash', ...userHook(`node "${ownHookDir}/old-pre-bash.js"`) },
          // a hooks/cc/ folder of the PC's own, outside the config dir: not the repo's
          { matcher: 'Write', ...userHook('node "C:/mine/hooks/cc/my-guard.js"') },
          // one entry holding the PC's own handler and a repo one: the PC's handler must stay
          { matcher: 'Edit', hooks: [...userHook('node "C:/mine/mixed.js"').hooks, ...userHook(`node "${ownHookDir}/old-pre-edit.js"`).hooks] }],
        Notification: [userHook('node "C:/mine/notify.js"'), userHook(`node "${ownHookDir}/retired.js"`),
          { hooks: [...userHook('node "C:/mine/notify-mixed.js"').hooks, ...userHook(`node "${ownHookDir}/retired.js"`).hooks] }],
        PreCompact: [userHook(`node "${ownHookDir}/retired.js"`)],
      },
    });
    const first = installClaude(layout);
    assert.equal(first.status, 0, first.output);
    const settings = readJson(path.join(layout.claude, 'settings.json'));
    assert.equal(settings.myOwnKey, 'kept');
    assert.equal(settings.env.MY_OWN_ENV, 'kept');
    const preToolUse = hookCommands(settings.hooks.PreToolUse);
    assert.ok(preToolUse.includes('node "C:/mine/my-hook.js"'), first.output);
    assert.ok(preToolUse.includes('node "C:/mine/hooks/cc/my-guard.js"'), 'a hooks/cc/ handler outside the config dir is the PC\'s own');
    assert.ok(preToolUse.some(command => command.endsWith('/hooks/cc/pre-bash.js"')), 'the repo\'s own pre-bash hook should be there');
    assert.ok(!preToolUse.some(command => command.includes('old-pre-bash.js')), 'the earlier copy of the repo hook should be gone');
    assert.ok(preToolUse.includes('node "C:/mine/mixed.js"'), 'the PC\'s handler in a mixed entry should stay');
    assert.ok(!preToolUse.some(command => command.includes('old-pre-edit.js')), 'the repo handler in a mixed entry should be gone');
    assert.deepEqual(hookCommands(settings.hooks.Notification), ['node "C:/mine/notify.js"', 'node "C:/mine/notify-mixed.js"']);
    assert.ok(!Object.prototype.hasOwnProperty.call(settings.hooks, 'PreCompact'), 'an event left with no hooks should be gone');

    const before = installedHashes(layout);
    const second = installClaude(layout);
    assert.equal(second.status, 0, second.output);
    assert.match(second.output, /unchanged: settings\.json/);
    assert.match(second.output, /summary \(claude\): 0 created, 0 replaced/);
    assert.deepEqual(installedHashes(layout), before, 'a second run must not change or add a file');
  });

// The repo wins each inner key it defines; the PC's other inner keys stay. A marketplace only a plugin nobody chose
// needs is neither added nor kept from an earlier run; a deprecated key an earlier run wrote goes.
test('install claude merges nested settings key by key, adds only the marketplaces chosen plugins need, drops the retired settings',
  { skip: noPwsh }, () => {
    const layout = newHome(scratchRoot, 'nested');
    const ownMarketplace = { source: { source: 'github', repo: 'me/my-plugins' } };
    writeJson(path.join(layout.claude, 'settings.json'), {
      extraKnownMarketplaces: { 'my-plugins': ownMarketplace, 'superpowers-dev': { source: { source: 'git', url: 'https://example.invalid/x.git' } } },
      modelSettings: { 'my-model': { autoCompactWindow: 1, effortLevel: 'high' }, 'claude-opus-5-5': { myKey: 'kept', autoCompactWindow: 1 } },
      attribution: { myKey: 'kept', commit: 'old' },
      includeCoAuthoredBy: false,
      effortLevel: 'high',
    });
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    const settings = readJson(path.join(layout.claude, 'settings.json'));
    assert.deepEqual(Object.keys(settings.extraKnownMarketplaces).sort(), ['claude-plugins-official', 'my-plugins']);
    assert.deepEqual(settings.extraKnownMarketplaces['my-plugins'], ownMarketplace);
    assert.deepEqual(settings.modelSettings['my-model'], { autoCompactWindow: 1, effortLevel: 'high' });
    assert.deepEqual(settings.modelSettings['claude-opus-5-5'], { myKey: 'kept', autoCompactWindow: 400000 });
    assert.deepEqual(settings.attribution, { myKey: 'kept', commit: '', pr: '', sessionUrl: false });
    assert.ok(!Object.prototype.hasOwnProperty.call(settings, 'includeCoAuthoredBy'), 'the deprecated key should be gone');
    assert.ok(!Object.hasOwn(settings, 'effortLevel'), 'the level an earlier install wrote should be gone');
  });

// Merge-Setting of clients/claude/install.ps1 run on its own, with an inventory whose dropped plugin is the only one
// from its marketplace: the merge that drops the plugin drops the marketplace too, so a second merge changes nothing.
test('install claude drops the marketplace of a plugin it drops in the same run', { skip: noPwsh }, () => {
  const live = {
    enabledPlugins: { 'dropped@side-market': true, 'kept@main-market': true },
    extraKnownMarketplaces: { 'side-market': { source: { source: 'github', repo: 'x/side' } }, 'main-market': { source: { source: 'github', repo: 'x/main' } } },
  };
  const incoming = { enabledPlugins: { 'kept@main-market': true }, extraKnownMarketplaces: live.extraKnownMarketplaces };
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'claude', 'install.ps1')}'`,
    "$Inventory = [ordered]@{ plugins = @([ordered]@{ id = 'dropped@side-market' }, [ordered]@{ id = 'kept@main-market' }) }",
    "$Selection = [ordered]@{ pluginIds = @('kept@main-market') }",
    `$live = '${JSON.stringify(live)}' | ConvertFrom-Json -AsHashtable`,
    `$incoming = '${JSON.stringify(incoming)}' | ConvertFrom-Json -AsHashtable`,
    // stream 6: the line that names the switched-off plugin
    '$first = Merge-Setting $live $incoming 6>$null',
    '$second = Merge-Setting $first $incoming 6>$null',
    '[ordered]@{ first = $first; second = $second } | ConvertTo-Json -Depth 10 -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  const { first, second } = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(first.extraKnownMarketplaces), ['main-market'], 'the first run drops the marketplace');
  assert.deepEqual(Object.keys(first.enabledPlugins), ['kept@main-market']);
  assert.deepEqual(second, first, 'a second run changes nothing');
});

test('install claude leaves a settings.json with comments alone and reports it', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'jsonc');
  const original = '{\n  // my notes\n  "model": "opus"\n}\n';
  fs.mkdirSync(layout.claude, { recursive: true });
  fs.writeFileSync(path.join(layout.claude, 'settings.json'), original);
  const result = installClaude(layout);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: settings\.json on this PC is not plain JSON/);
  assert.equal(fs.readFileSync(path.join(layout.claude, 'settings.json'), 'utf8'), original);
});

// A rendered tree with only the files the Claude steps read (no plugins.json) and a settings.meta.json naming the
// given secret env keys.
function newMinimalTree(name, secretEnvKeys = []) {
  return writeTree(path.join(scratchRoot, name), {
    'settings.json': '{ "env": { "CI": "true" } }\n',
    'settings.meta.json': `${JSON.stringify({ secretEnvKeys })}\n`,
  });
}

test('install claude runs from a tree without plugins.json', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'no-plugins');
  const result = installClaude(layout, ['-TreeDir', newMinimalTree('no-plugins-tree')]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /summary \(claude\): /);
});

test('install claude keeps a date-like text of the PC\'s settings.json byte for byte', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'date-text');
  // two offsets, so at least one differs from the time zone of the PC that runs the test
  const dates = { lastSeen: '2026-11-17T10:00:00.123456+05:00', lastSeenWest: '2026-11-17T10:00:00.123456-07:00' };
  writeJson(path.join(layout.claude, 'settings.json'), { ...dates, env: { OWN: 'x' } });
  const result = installClaude(layout, ['-TreeDir', newMinimalTree('date-tree')]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /merged: settings\.json/);
  const text = fs.readFileSync(path.join(layout.claude, 'settings.json'), 'utf8');
  for (const [key, value] of Object.entries(dates)) assert.ok(text.includes(`"${key}": "${value}"`), `${key} changed: ${text}`);
});

test('install claude asks only for the secret env values this PC has not set, and never prints a value', { skip: noPwsh }, () => {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const setKey = `OCP_TEST_SET_${suffix}`;
  const missingKey = `OCP_TEST_MISSING_${suffix}`;
  const secretValue = `value-${suffix}`;
  const tree = newMinimalTree('secret-tree', [setKey, missingKey]);
  const layout = newHome(scratchRoot, 'secret');
  writeJson(path.join(layout.claude, 'settings.json'), { env: { [setKey]: secretValue } });
  // the second run leaves settings.json unchanged and must still name the missing key
  for (const run of ['first', 'second']) {
    const result = installClaude(layout, ['-TreeDir', tree]);
    assert.equal(result.status, 0, `${run}: ${result.output}`);
    assert.match(result.output, new RegExp(`set the env value "${missingKey}"`), `${run}: ${result.output}`);
    assert.doesNotMatch(result.output, new RegExp(`set the env value "${setKey}"`), `${run}: ${result.output}`);
    assert.ok(!result.output.includes(secretValue), `${run}: a secret value was printed`);
  }
});

test('install claude does not offer a built-in plugin of plugins.json, and the PC\'s choice about it stays', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'builtin-plugin');
  writeJson(path.join(layout.claude, 'settings.json'), { enabledPlugins: { 'built@builtin': false } });
  const tree = writeTree(path.join(scratchRoot, 'builtin-tree'), {
    'settings.json': '{ "env": { "CI": "true" } }\n',
    'plugins.json': JSON.stringify({ marketplaces: [], plugins: [{ id: 'built@builtin', scope: 'user', enabled: true }] }),
  });
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'All', '-DryRun', '-TreeDir', tree, '-SkipToolkit', '-SkipApp'], { keepSteps: true });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /--- plugins/);
  assert.doesNotMatch(result.output, /built@builtin|chosen: .*\bbuilt\b/);
  const real = installClaude(layout, ['-TreeDir', tree]);
  assert.equal(real.status, 0, real.output);
  assert.equal(readJson(path.join(layout.claude, 'settings.json')).enabledPlugins['built@builtin'], false);
});

test('install claude writes the PC values into settings.json env and only the chosen plugins', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'pc-values');
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  const settings = readJson(path.join(layout.claude, 'settings.json'));
  assert.match(settings.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS, /^\d+$/);
  assert.match(settings.env.CLAUDE_CODE_GIT_BASH_PATH || '', /bash\.exe$/i);
  for (const command of hookCommands(settings.hooks.PreToolUse)) assert.ok(!command.includes('<CFG>'), command);
  const essentialOnly = Object.keys(settings.enabledPlugins || {});
  assert.ok(!essentialOnly.includes('superpowers@claude-plugins-official'), 'an optional plugin nobody chose stays out');
});

// The user's guard_failure choice (the workflow skill) is kept: the install writes it into the PreToolUse hooks.
test('install claude writes onFailure by the guard_failure choice of workflow.json and keeps that choice', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard-failure');
  const workflowPath = path.join(layout.claude, 'workflow.json');
  const onFailureValues = () => {
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    const hooks = readJson(path.join(layout.claude, 'settings.json')).hooks.PreToolUse.flatMap(entry => entry.hooks);
    assert.ok(hooks.length >= 4, 'the four guards are installed');
    return [...new Set(hooks.map(hook => hook.onFailure ?? 'absent'))];
  };
  assert.deepEqual(onFailureValues(), ['block'], 'without a choice');
  writeJson(workflowPath, { guard_failure: 'go-on' });
  assert.deepEqual(onFailureValues(), ['absent'], 'go-on');
  assert.deepEqual(readJson(workflowPath), { guard_failure: 'go-on' }, 'the choice stays');
  writeJson(workflowPath, { guard_failure: 'refuse' });
  assert.deepEqual(onFailureValues(), ['block'], 'refuse again');
});

function sortedEntries(directory) {
  return fs.existsSync(directory) ? fs.readdirSync(directory).sort() : [];
}

// Isolation the other way round: a Claude-only run touches no OpenCode folder, only Claude's config dir, its temp
// folder, selection.json, clients.json, sync-state.json and its own staging (removed at the end). pwsh keeps its
// start-up cache under LOCALAPPDATA.
test('install claude alone writes only Claude\'s folders, selection.json, clients.json and sync-state.json, nothing of OpenCode', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'claude-only');
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(layout.opencode), 'the OpenCode config dir must not exist');
  assert.deepEqual(sortedEntries(layout.home), ['.claude', 'AppData', 'fake-bin', 'tmp']);
  assert.deepEqual(sortedEntries(layout.localAppData).filter(name => name !== 'Microsoft'), ['TailorAgents']);
  assert.deepEqual(sortedEntries(path.dirname(layout.selection)), ['clients.json', 'selection.json', 'sync-state.json']);
  // the repo's settings.json as installed, so a later sync tells a pull from this PC's own change
  const recorded = readJson(path.join(path.dirname(layout.selection), 'sync-state.json'));
  assert.match(recorded[path.join(REPO_DIR, 'clients', 'claude', 'files', 'settings.json').toLowerCase()] || '', /^[0-9A-F]{64}$/);
  assert.deepEqual(sortedEntries(layout.temp), ['claude'], 'only Claude\'s temp folder; the staging folder is gone');
  assert.deepEqual(sortedEntries(path.join(layout.temp, 'claude')), ['browser-profiles']);
});

// The other clients' folders that already exist (config dirs, the Codex skills folder, temp folders) keep every file
// as it was.
test('install claude leaves the other clients\' existing folders as they were', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'others-present');
  const otherFolders = [layout.opencode, layout.copilot, layout.codex, layout.agentsSkills,
    ...['opencode', 'copilot', 'codex'].map(name => path.join(layout.temp, name))];
  for (const folder of otherFolders) {
    writeTree(folder, { 'settings.json': '{ "mine": true }\n', 'hooks/cc/pre-bash.js': '// theirs\n', 'skills/x/SKILL.md': 'theirs\n' });
  }
  const before = otherFolders.map(folder => fileHashes(folder));
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(otherFolders.map(folder => fileHashes(folder)), before);
});

// A real plugin install would change the user's real Claude Code: the test flag refuses it (the fake claude lists
// no plugins, so the step would install the essential ones).
test('with AGENTS_INSTALL_TEST=1 a real plugin step is refused', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard-plugins');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-SkipToolkit', '-SkipApp'], { keepSteps: true });
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /AGENTS_INSTALL_TEST=1: the plugin step installs programs on this PC/);
  assert.doesNotMatch(result.output, /done: install /);
});

// The plugin step (skipped by the other tests) must find its shared helpers. -DryRun writes nothing; the fake
// `claude` first on PATH answers the list calls with empty JSON.
test('install claude: the plugin step runs (dry run, fake claude)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'plugin-dry-run');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-SkipToolkit', '-DryRun'], { keepSteps: true });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /--- plugins/);
  assert.match(result.output, /dry-run: claude plugin install feature-dev@claude-plugins-official/);
  assert.match(result.output, /dry-run: claude plugin marketplace add anthropics\/claude-plugins-official/);
  assert.match(result.output, /dry-run: claude plugin disable playwright@claude-plugins-official --scope user --json/, 'an essential plugin that stays off is disabled after its install');
  assert.doesNotMatch(result.output, /marketplace add \S*superpowers/, 'no chosen plugin comes from superpowers-dev');
  assert.doesNotMatch(result.output, /not recognized/);
  assert.ok(!fs.existsSync(layout.claude), 'a dry run writes nothing');
});

test('install claude shows a kept permissions.ask rule as a note on every run, never as a manual step (I5-04)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'kept-ask-rule');
  const ownAskRule = 'Bash(foo *)';
  writeJson(path.join(layout.claude, 'settings.json'), { permissions: { ask: [ownAskRule] } });
  for (const run of [1, 2]) {
    const result = installClaude(layout);
    assert.equal(result.status, 0, `run ${run}: ${result.output}`);
    assert.match(result.output, /note: settings\.json permissions\.ask still has "Bash\(foo \*\)"/, `run ${run}`);
    assert.ok(!/^- .*permissions\.ask still has/m.test(result.output), `run ${run}: no manual step`);
    assert.ok(readJson(path.join(layout.claude, 'settings.json')).permissions.ask.includes(ownAskRule), 'the rule stays');
  }
});

test('install claude -SkipPlugins records the repo files as installed except plugins.json', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'skip-plugins-record');
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  const recorded = readJson(path.join(path.dirname(layout.selection), 'sync-state.json'));
  const filesFolder = path.join(REPO_DIR, 'clients', 'claude', 'files');
  assert.ok(recorded[path.join(filesFolder, 'settings.json').toLowerCase()], 'settings.json is recorded');
  assert.ok(!(path.join(filesFolder, 'plugins.json').toLowerCase() in recorded), 'plugins.json was not applied, so it is not recorded');
});

// Install-Plugin run on its own (dry run, a fake `claude` function that lists nothing): its output lines and manual steps.
function runPluginStep(treeDir, inventoryIds, chosenIds, { enabledIds = [], disabledByDefault = [] } = {}) {
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'claude', 'install.ps1')}'`,
    // the installer loads it from fresh-pc-setup's inventory.ps1, which needs a render
    'function Get-PluginName([string]$Id) { $Id.Split("@")[0] }',
    'function claude {}',
    'function Invoke-ClaudeJson { @() }',
    '$DryRun = $true',
    `$ClientTree = '${treeDir}'`,
    `$ConfigDir = '${path.join(scratchRoot, 'plugin-step', '.claude')}'`,
    `$Inventory = [ordered]@{ plugins = @(${inventoryIds.map(id => `[ordered]@{ id = '${id}'${disabledByDefault.includes(id) ? '; enabled = $false' : ''} }`).join(', ')}) }`,
    `$Selection = [ordered]@{ pluginIds = @(${chosenIds.map(id => `'${id}'`).join(', ')}) }`,
    '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    '$Issues = [System.Collections.Generic.List[string]]::new()',
    `$script:InstalledPluginList = @(${enabledIds.map(id => `@{ id = '${id}'; scope = 'user'; enabled = $true }`).join(', ')})`,
    '$lines = @(Install-Plugin)',
    '[ordered]@{ lines = $lines; steps = @($ManualSteps); home = $HOME } | ConvertTo-Json -Depth 5 -Compress',
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

// The inventory of the render says which plugins stay off; a PC that has one on already gets it switched off.
test('install claude switches off the plugin-building plugins that a PC has on', { skip: noPwsh }, () => {
  const inventory = JSON.parse(renderClient('claude').get('skills/fresh-pc-setup/inventory.json').toString('utf8'));
  const ids = ['plugin-dev', 'mcp-apps', 'mcp-server-dev', 'mcp-tunnels'].map(name => `${name}@claude-plugins-official`);
  const off = inventory.plugins.filter(plugin => plugin.enabled === false).map(plugin => plugin.id);
  const treeDir = writeTree(path.join(scratchRoot, 'plugins-off-tree'), { 'plugins.json': JSON.stringify({ marketplaces: [], plugins: [] }) });
  const { lines } = runPluginStep(treeDir, ids, ids, { enabledIds: ids, disabledByDefault: off });
  assert.deepEqual(lines.filter(line => line.startsWith('dry-run:')), ids.map(id => `dry-run: claude plugin disable ${id} --scope user --json`));
});

// OAP-AUD4-OWN-15: sync.ps1 drops a plugin only when this record shows it was installed here.
test('install claude records the plugins this PC has, for sync.ps1', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'plugin-record');
  const treeDir = writeTree(path.join(scratchRoot, 'plugin-record-tree'), { 'plugins.json': JSON.stringify({ marketplaces: [], plugins: [] }) });
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'claude', 'install.ps1')}'`,
    'function claude {}',
    'function Invoke-ClaudeJson { @() }',
    '$DryRun = $false',
    `$ClientTree = '${treeDir}'`,
    `$ConfigDir = '${layout.claude}'`,
    '$Inventory = [ordered]@{ plugins = @() }',
    '$Selection = [ordered]@{ pluginIds = @() }',
    '$Issues = [System.Collections.Generic.List[string]]::new()',
    "$script:InstalledPluginList = @(@{ id = 'had@market'; scope = 'user'; enabled = $true }, @{ id = 'other@market'; scope = 'project'; enabled = $true })",
    'Install-Plugin',
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout));
  assert.equal(result.status, 0, result.output);
  const state = readJson(path.join(path.dirname(layout.selection), 'sync-state.json'));
  assert.deepEqual(state, { 'claude-plugin:had@market': 'installed' });
});

// Invoke-PluginCommand run on its own as a real run (no test flag): `claude` is a function of the script, so no program
// starts, in a scratch home all the same. A function does not set the exit code, so the stand-in does.
test('install claude: a plugin command that fails is an issue, one that finds its goal already met is done', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'plugin-command');
  const label = 'disable tool@market at user scope';
  const longError = 'x'.repeat(300);
  const answers = [[0, 'disabled'], [1, 'the plugin is already disabled'], [1, 'already_in_goal_state'], [1, 'network error'], [1, longError]];
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'claude', 'install.ps1')}'`,
    '$calls = [System.Collections.Generic.List[string]]::new()',
    'function claude { $calls.Add(($args -join " ")); $global:LASTEXITCODE = $fakeExit; $fakeText }',
    '$DryRun = $false',
    '$runs = foreach ($answer in (\'' + JSON.stringify(answers) + '\' | ConvertFrom-Json)) {',
    '  $fakeExit = [int]$answer[0]; $fakeText = [string]$answer[1]',
    '  $Issues = [System.Collections.Generic.List[string]]::new()',
    `  $lines = @(Invoke-PluginCommand @('plugin', 'disable', 'tool@market', '--scope', 'user', '--json') '${label}')`,
    '  [ordered]@{ lines = $lines; issues = @($Issues) }',
    '}',
    '[ordered]@{ runs = @($runs); calls = @($calls) } | ConvertTo-Json -Depth 5 -Compress',
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout, { AGENTS_INSTALL_TEST: '' }));
  assert.equal(result.status, 0, result.output);
  const { runs, calls } = JSON.parse(result.output);
  assert.deepEqual(runs, [
    { lines: [`done: ${label}`], issues: [] },
    { lines: [`done: ${label} (already)`], issues: [] },
    { lines: [`done: ${label} (already)`], issues: [] },
    { lines: [], issues: [`${label} failed: network error`] },
    { lines: [], issues: [`${label} failed: ${longError.slice(0, 200)}`] },
  ]);
  assert.deepEqual(calls, answers.map(() => 'plugin disable tool@market --scope user --json'));
});

// A marketplace whose address holds a token (named in settings.meta.json secretPluginKeys) is a manual step and its
// plugins wait; the other marketplace is added.
test('install claude names a private marketplace as a manual step and skips its plugins', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'private-marketplace-tree'), {
    'plugins.json': JSON.stringify({ marketplaces: [{ name: 'market', source: 'github', repo: 'owner/market' }], plugins: [] }),
    'settings.meta.json': JSON.stringify({ secretPluginKeys: ['marketplaces.private.url'] }),
  });
  const { lines, steps } = runPluginStep(treeDir, ['tool@private', 'other@market'], ['tool@private', 'other@market']);
  assert.deepEqual(steps.map(step => step.replace(/ \(.*$/, '')), ['add marketplace private by hand']);
  assert.ok(lines.includes('dry-run: claude plugin install other@market --scope user --json'), lines.join('\n'));
  assert.ok(!lines.some(line => line.includes('tool@private')), 'a plugin of the private marketplace waits');
});

// An older sync wrote every scope: a chosen plugin whose last or only entry is a project one was skipped without a line.
test('install claude installs a chosen plugin that plugins.json also or only lists at project scope, and expands a home folder in a marketplace address', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'project-scope-tree'), {
    'plugins.json': JSON.stringify({
      marketplaces: [{ name: 'market', source: 'git', url: '<HOME>/dev/market.git' }],
      plugins: [{ id: 'both@market', scope: 'user', enabled: true }, { id: 'both@market', scope: 'project', enabled: true }, { id: 'only@market', scope: 'project', enabled: true }],
    }),
  });
  const { lines, home } = runPluginStep(treeDir, ['both@market', 'only@market'], ['both@market', 'only@market']);
  for (const id of ['both@market', 'only@market']) assert.ok(lines.includes(`dry-run: claude plugin install ${id} --scope user --json`), lines.join('\n'));
  assert.ok(lines.includes(`dry-run: claude plugin marketplace add ${home.replace(/\\/g, '/')}/dev/market.git`), lines.join('\n'));
});

// OAP-AUD4-WINFIX-10: the owner's own plugin, dropped settings, marketplaces and hooks below a path with a dollar sign.
const treeInstall = (layout, name, files, extraArgs = []) => {
  const treeDir = writeTree(path.join(scratchRoot, name), files);
  const result = runInstall(layout, ['-Clients', 'claude', '-TreeDir', treeDir, ...extraArgs]);
  assert.equal(result.status, 0, result.output);
  return result;
};

test('install claude leaves a plugin that only plugins.json names on, until a choice that named it leaves it out', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'own-plugin');
  const files = { 'plugins.json': JSON.stringify({ marketplaces: [], plugins: [{ id: 'foo@custom', scope: 'user', enabled: true }] }),
    'settings.json': JSON.stringify({ enabledPlugins: { 'foo@custom': true } }) };
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { enabledPlugins: { 'foo@custom': true } });
  treeInstall(layout, 'own-plugin-tree', files);
  assert.equal(readJson(settingsPath).enabledPlugins['foo@custom'], true);

  treeInstall(layout, 'own-plugin-tree', files, ['-Optional', 'foo']);
  const left = treeInstall(layout, 'own-plugin-tree', files, ['-Set', 'Essentials']);
  assert.ok(!('foo@custom' in (readJson(settingsPath).enabledPlugins ?? {})), left.output);
  assert.match(left.output, /^switched off: foo@custom /m);
});

test('install claude takes what the repo dropped out of settings.json while it is still what it wrote', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'dropped-setting');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { env: { BEFORE: 'mine' } });
  const first = { permissions: { allow: ['Bash(a *)', 'Bash(b *)'], deny: ['Bash(c *)'] }, env: { BEFORE: 'mine', GONE: '1', CHANGED: '1' }, outputStyle: 'terse' };
  treeInstall(layout, 'dropped-first', { 'settings.json': JSON.stringify(first) });
  const live = readJson(settingsPath);
  writeJson(settingsPath, { ...live, env: { ...live.env, CHANGED: 'by this PC', MY_API_KEY: 'test-value' } });
  // a secret beside the dropped values stays and does not keep them
  const second = { 'settings.json': JSON.stringify({ permissions: { allow: ['Bash(a *)'] } }), 'settings.meta.json': JSON.stringify({ secretEnvKeys: ['MY_API_KEY'] }) };
  const result = treeInstall(layout, 'dropped-second', second);
  const merged = readJson(settingsPath);
  assert.deepEqual(merged.permissions.allow, ['Bash(a *)']);
  assert.deepEqual(merged.permissions.deny, ['Bash(c *)']);
  assert.match(result.output, /note: settings\.json permissions\.deny still has "Bash\(c \*\)"/);
  assert.ok(!('GONE' in merged.env) && !('outputStyle' in merged), JSON.stringify(merged));
  assert.equal(merged.env.BEFORE, 'mine', 'the PC had it before the first install');
  assert.equal(merged.env.CHANGED, 'by this PC');
  assert.equal(merged.env.MY_API_KEY, 'test-value');

  writeJson(settingsPath, { ...merged, permissions: { ...merged.permissions, allow: ['Bash(a *)', 'Bash(b *)'] } });
  treeInstall(layout, 'dropped-second', second);
  assert.deepEqual(readJson(settingsPath).permissions.allow, ['Bash(a *)', 'Bash(b *)'], 'added again by this PC: it is the PC\'s own');
});

test('uninstall with the toolkit part leaves of settings.json only the PC\'s own, the marketplaces included', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'marketplaces-go');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { theme: 'dark' });
  const install = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(install.status, 0, install.output);
  assert.ok(readJson(settingsPath).extraKnownMarketplaces, 'the install wrote marketplaces');
  // the plugins are gone, as claude plugin uninstall leaves it
  const { enabledPlugins, ...withoutPlugins } = readJson(settingsPath);
  writeJson(settingsPath, withoutPlugins);
  const result = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'claude', '-Parts', 'setup,toolkit', '-Tools', 'all'],
    scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(scratchRoot, 'marketplaces-trash'), AGENTS_TEST_INSTALLED_PACKAGES: 'None.Such' }));
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(settingsPath), { theme: 'dark' });
});

// An uninstall of claude with this list of plugins (batch lines) and of marketplaces: the settings it leaves. Under
// AGENTS_INSTALL_TEST a removal by claude itself throws, so a listed marketplace must be one the uninstall keeps.
function uninstallWithMarketplaces(name, settings, pluginListLines, marketplaces) {
  const layout = newHome(scratchRoot, name);
  const settingsPath = path.join(layout.claude, 'settings.json');
  if (settings) writeJson(settingsPath, settings);
  const install = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(install.status, 0, install.output);
  const { enabledPlugins, ...withoutPlugins } = readJson(settingsPath);
  writeJson(settingsPath, withoutPlugins);
  writeFakeProgram(layout, 'claude', ['if "%2"=="list" goto plugins', `if "%3"=="list" echo ${JSON.stringify(marketplaces)}`, 'exit /b 0', ':plugins', ...pluginListLines]);
  const result = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'claude', '-Parts', 'setup,toolkit', '-Tools', 'all'],
    scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(scratchRoot, `${name}-trash`), AGENTS_TEST_INSTALLED_PACKAGES: 'None.Such' }));
  return { result, settings: fs.existsSync(settingsPath) ? readJson(settingsPath) : {} };
}

test('uninstall claude keeps a marketplace the PC had before the install, and every one when claude cannot list its plugins (R5-INST-09)', { skip: noPwsh }, () => {
  const noPlugins = ['echo []', 'exit /b 0'];
  const plain = uninstallWithMarketplaces('market-plain', null, noPlugins, []);
  assert.equal(plain.result.status, 0, plain.result.output);
  assert.deepEqual(plain.settings, {});
  const listed = [{ name: 'claude-plugins-official' }];
  const own = { 'claude-plugins-official': { source: { source: 'github', repo: 'anthropics/claude-plugins-official' } } };
  const kept = uninstallWithMarketplaces('market-own', { extraKnownMarketplaces: own }, noPlugins, listed);
  assert.equal(kept.result.status, 0, kept.result.output);
  assert.deepEqual(kept.settings, { extraKnownMarketplaces: own });
  const failed = uninstallWithMarketplaces('market-unlisted', null, ['exit /b 1'], listed);
  assert.equal(failed.result.status, 1, failed.result.output);
  assert.match(failed.result.output, /issue: claude: `claude plugin list` failed, so .*marketplaces.* stayed/);
  assert.ok('claude-plugins-official' in failed.settings.extraKnownMarketplaces, failed.result.output);
});

test('install and uninstall claude know their own hooks below a config dir with a dollar sign', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'own-dollar$home');
  const settingsPath = path.join(layout.claude, 'settings.json');
  const install = () => runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(install().status, 0);
  const preBashHandlers = () => readJson(settingsPath).hooks.PreToolUse.flatMap(entry => entry.hooks).filter(handler => handler.command.includes('pre-bash.js'));
  const settings = readJson(settingsPath);
  settings.hooks.PreToolUse.flatMap(entry => entry.hooks).find(handler => handler.command.includes('pre-bash.js')).timeout = 999;
  writeJson(settingsPath, settings);
  assert.equal(install().status, 0);
  assert.equal(preBashHandlers().length, 1, JSON.stringify(preBashHandlers()));
  const removed = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'claude', '-Parts', 'setup'],
    scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(scratchRoot, 'dollar-trash') }));
  assert.equal(removed.status, 0, removed.output);
  assert.ok(!('hooks' in (fs.existsSync(settingsPath) ? readJson(settingsPath) : {})), removed.output);
});

test('sync writes the token for a config dir that a hook command holds escaped for bash', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'sync-escaped');
  const script = [
    '$ErrorActionPreference = "Stop"', 'Set-StrictMode -Version 3.0',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `$ast = [Management.Automation.Language.Parser]::ParseFile('${path.join(REPO_DIR, 'sync.ps1')}', [ref]$null, [ref]$null)`,
    "$ast.FindAll({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Get-PathPattern' }, $true) | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }",
    "$WholePathEnd = '(?=$|[\\\\/\\s\"])'",
    "[regex]::Replace('node \"C:/Users/a\\$b/.claude/hooks/x.js\"', (Get-PathPattern @('C:\\Users\\a$b\\.claude') '/'), '<CFG>')",
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout));
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^node "<CFG>\/hooks\/x\.js"/m);
});

// Pieces of clients/claude/install.ps1 run on their own: the given statements after its functions are loaded.
function runClaudeStatements(statements) {
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `. '${path.join(REPO_DIR, 'clients', 'claude', 'install.ps1')}'`,
    `$ConfigDir = '${path.join(scratchRoot, 'statements', '.claude')}'`,
    ...statements,
  ].join('\n');
  const result = spawnSync('pwsh', [...PWSH_ARGS, '-Command', script], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split(/\r?\n/);
}

test('install claude: a claude that prints no JSON is an issue, not a stop (R4-INCLAUDE-04)', { skip: noPwsh }, () => {
  const treeDir = writeTree(path.join(scratchRoot, 'no-json-tree'), { 'plugins.json': JSON.stringify({ marketplaces: [], plugins: [] }) });
  const lines = runClaudeStatements([
    'function claude {}',
    // the rendered Invoke-ClaudeJson: $null without -Required, a throw with it
    'function Invoke-ClaudeJson { param($Arguments, [switch]$Required) if ($Required) { throw "claude printed no JSON" } return $null }',
    `$ClientTree = '${treeDir}'`,
    '$DryRun = $true',
    '$Inventory = [ordered]@{ plugins = @() }',
    '$Selection = [ordered]@{ pluginIds = @() }',
    '$Issues = [System.Collections.Generic.List[string]]::new()',
    '$UnappliedRepoFiles = [System.Collections.Generic.List[string]]::new()',
    'Install-Plugin',
    '"unapplied=$UnappliedRepoFiles"',
    '$Issues',
  ]);
  assert.ok(lines.includes('unapplied=plugins.json'), lines.join('\n'));
  assert.match(lines.at(-1), /^plugins not installed: claude printed no JSON/);
});

test('install claude: a plugin outside the inventory keeps the disabled state of plugins.json (R4-INCLAUDE-07)', { skip: noPwsh }, () => {
  const plugin = (name, scope, enabled) => ({ id: `${name}@market`, scope, enabled });
  const filesDir = writeTree(path.join(scratchRoot, 'disabled-plugin-files'), {
    'plugins.json': JSON.stringify({ marketplaces: [], plugins: [plugin('off', 'user', false), plugin('on', 'user', true), plugin('project', 'project', false)] }),
  });
  const lines = runClaudeStatements([
    `$ClientFiles = '${filesDir}'`,
    '$Inventory = [ordered]@{}',
    'Add-ClientInventoryItem',
    '$Inventory.plugins | ForEach-Object { "$($_.id) enabled=$(if ($_.Contains(\'enabled\')) { $_.enabled } else { \'unset\' })" }',
  ]);
  assert.deepEqual(lines, ['off@market enabled=False', 'on@market enabled=True', 'project@market enabled=unset']);
});

test('install claude: a secret missing inside a list is not taken as set because the list is long enough (R4-INCLAUDE-10)', { skip: noPwsh }, () => {
  const handler = command => `@{ type = 'command'; command = '${command}' }`;
  const hooks = commands => `@{ hooks = @{ Stop = @(@{ hooks = @(${commands.map(handler).join(', ')}) }) } }`;
  const allow = rules => `@{ permissions = @{ allow = @(${rules.map(rule => `'${rule}'`).join(', ')}) } }`;
  const lines = runClaudeStatements([
    `$repoRules = ${allow(['a', 'b'])}`,
    `Test-SettingPathSet ${allow(['a', 'b'])} $repoRules 'permissions.allow.1'`,
    `Test-SettingPathSet ${allow(['a', 'b', 'secret'])} $repoRules 'permissions.allow.1'`,
    `$repoHooks = ${hooks(['node x.js'])}`,
    `Test-SettingPathSet ${hooks(['node x.js'])} $repoHooks 'hooks.Stop.0.hooks.0.command'`,
    `Test-SettingPathSet ${hooks(['node x.js', 'tool --token abc'])} $repoHooks 'hooks.Stop.0.hooks.0.command'`,
  ]);
  assert.deepEqual(lines, ['False', 'True', 'False', 'True']);
});
