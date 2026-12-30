// install.ps1 as a whole against scratch homes: dry runs on an empty and a pre-filled home, the client choice, the
// selection file and the guard that keeps a test run out of the real user's folders.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_DIR, SCRIPT_TIMEOUT_MS, SYNC, fileHashes, installedHashes, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson, writeTree } from './helpers.mjs';

// A repo file each client installs (OpenCode gets the rules as skills).
const MODIFIED_REPO_FILES = { claude: path.join('rules', 'tests.md'), opencode: path.join('skills', 'rules-tests', 'SKILL.md') };
const FOREIGN_FILES = [path.join('skills', 'my-own', 'SKILL.md'), 'my-notes.txt'];

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

function countMatches(text, pattern) {
  return (text.match(pattern) || []).length;
}

test('install dry run on an empty home: every step runs, lists what it would create, and writes nothing', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'empty-dry-run');
  const result = runInstall(layout, ['-Clients', 'claude,opencode', '-Set', 'Essentials', '-DryRun'], { keepSteps: true });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^install claude, opencode \(dry run\)/m);
  assert.equal(countMatches(result.output, /^--- toolkit \(setup\.ps1\)/gm), 1, 'the toolkit step runs once for the PC');
  assert.match(result.output, /DRY RUN: winget install -e --no-upgrade [^\r\n]* Git\.Git/);
  for (const client of ['claude', 'opencode']) {
    assert.match(result.output, new RegExp(`^=== ${client} -> .* \\(dry run\\)`, 'm'));
    assert.match(result.output, new RegExp(`--- summary \\(${client}\\): [1-9]\\d* created, 0 replaced`));
  }
  assert.match(result.output, /would create: /);
  assert.match(result.output, /dry-run: claude plugin install /);
  assert.match(result.output, /dry-run: winget install -e --id /);
  // a claude on PATH (the fake one) does not count as the installed program under test
  assert.match(result.output, /dry-run: winget install -e --id Anthropic\.ClaudeCode/);
  assert.deepEqual(installedHashes(layout), { claude: {}, opencode: {}, copilot: {}, codex: {}, agentsSkills: {}, selection: {} }, 'a dry run writes nothing');
  assert.ok(!fs.existsSync(path.join(layout.temp, 'TailorAgents')), 'the staging folder is removed');
});

// A home that already has both clients: the PC's own keys, hooks, files and skills, a repo file changed on this PC
// and the toolkit choice an older install recorded in Claude's pc-profile.json.
function writePrefilledHome(layout) {
  writeJson(path.join(layout.claude, 'settings.json'), {
    myOwnKey: 'kept',
    hooks: { PreToolUse: [{ matcher: 'MyTool', hooks: [{ type: 'command', command: 'node "C:/mine/my-hook.js"' }] }] },
  });
  writeJson(path.join(layout.claude, 'pc-profile.json'), { selection: { chosen: ['hyperfine'], optional: ['hyperfine'] } });
  writeJson(path.join(layout.opencode, 'opencode.json'), { $schema: 'https://opencode.ai/config.json', myOwnKey: 'kept' });
  for (const [client, configDir] of [['claude', layout.claude], ['opencode', layout.opencode]]) {
    for (const relative of [...FOREIGN_FILES, MODIFIED_REPO_FILES[client]]) {
      fs.mkdirSync(path.dirname(path.join(configDir, relative)), { recursive: true });
      fs.writeFileSync(path.join(configDir, relative), `this PC's own ${relative}\n`);
    }
  }
}

function backupsOf(directory, name) {
  return fs.readdirSync(directory).filter(entry => entry.startsWith(`${name}.bak-`));
}

test('install on a pre-filled home: the dry run changes nothing, the real run keeps the PC\'s own keys and files, backs up what it replaces and moves the old choice into selection.json',
  { skip: noPwsh }, () => {
    const layout = newHome(scratchRoot, 'prefilled');
    writePrefilledHome(layout);
    const original = installedHashes(layout);

    const dryRun = runInstall(layout, ['-Clients', 'claude,opencode', '-DryRun']);
    assert.equal(dryRun.status, 0, dryRun.output);
    assert.match(dryRun.output, /would merge \(live file differs\): settings\.json/);
    assert.match(dryRun.output, /would merge \(live file differs\): opencode\.json/);
    assert.match(dryRun.output, /would replace \(live file differs\): rules[\\/]tests\.md/);
    assert.match(dryRun.output, /would replace \(live file differs\): skills[\\/]rules-tests[\\/]SKILL\.md/);
    assert.match(dryRun.output, /chosen: hyperfine/);
    assert.deepEqual(installedHashes(layout), original, 'a dry run changes nothing');

    // no -Set: a non-interactive run takes this PC's earlier choice
    const result = runInstall(layout, ['-Clients', 'claude,opencode']);
    assert.equal(result.status, 0, result.output);
    const settings = readJson(path.join(layout.claude, 'settings.json'));
    assert.equal(settings.myOwnKey, 'kept');
    assert.ok(settings.hooks.PreToolUse.some(entry => entry.hooks.some(handler => handler.command === 'node "C:/mine/my-hook.js"')), 'the PC\'s own hook stays');
    assert.equal(readJson(path.join(layout.opencode, 'opencode.json')).myOwnKey, 'kept');
    for (const [client, configDir, configName] of [['claude', layout.claude, 'settings.json'], ['opencode', layout.opencode, 'opencode.json']]) {
      const modified = MODIFIED_REPO_FILES[client];
      const modifiedText = `this PC's own ${modified}\n`;
      for (const relative of [...FOREIGN_FILES, modified]) assert.ok(fs.existsSync(path.join(configDir, relative)), `${relative} must still be there`);
      for (const relative of FOREIGN_FILES) assert.equal(fs.readFileSync(path.join(configDir, relative), 'utf8'), `this PC's own ${relative}\n`);
      assert.notEqual(fs.readFileSync(path.join(configDir, modified), 'utf8'), modifiedText, 'the repo file wins');
      const modifiedDir = path.dirname(path.join(configDir, modified));
      const backups = backupsOf(modifiedDir, path.basename(modified));
      assert.equal(backups.length, 1, `${configDir}: the changed repo file is backed up`);
      assert.equal(fs.readFileSync(path.join(modifiedDir, backups[0]), 'utf8'), modifiedText);
      assert.equal(backupsOf(configDir, configName).length, 1, `${configName} is backed up before the merge`);
    }
    assert.deepEqual(readJson(layout.selection).chosen, ['hyperfine']);
    for (const configDir of [layout.claude, layout.opencode]) {
      assert.deepEqual(readJson(path.join(configDir, 'pc-profile.json')).selection.chosen, ['hyperfine'], `${configDir}: the selection is copied in`);
    }

    const afterFirst = installedHashes(layout);
    const second = runInstall(layout, ['-Clients', 'claude,opencode']);
    assert.equal(second.status, 0, second.output);
    assert.match(second.output, /summary \(claude\): 0 created, 0 replaced/);
    assert.match(second.output, /summary \(opencode\): 0 created, 0 replaced/);
    assert.deepEqual(installedHashes(layout), afterFirst, 'a second run must not change or add a file');
  });

// The installer creates %TEMP%\<install.tempName>; the rendered tree names its temp folder by the phrases' "temp" slot.
// Both must name the same folder.
test('each client manifest\'s install.tempName is the last part of its phrases.json temp path', () => {
  const clientsDir = path.join(REPO_DIR, 'clients');
  const checked = [];
  for (const client of fs.readdirSync(clientsDir)) {
    const manifestPath = path.join(clientsDir, client, 'manifest.json');
    const phrasesPath = path.join(clientsDir, client, 'phrases.json');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(phrasesPath)) continue;
    const tempName = readJson(manifestPath).install?.tempName;
    const tempPhrase = readJson(phrasesPath).temp;
    if (tempName === undefined || tempPhrase === undefined) continue;
    const tempText = Array.isArray(tempPhrase) ? tempPhrase.join('\n') : tempPhrase;
    assert.equal(tempName, tempText.split(/[\\/]/).at(-1), `clients/${client}`);
    checked.push(client);
  }
  assert.ok(['claude', 'opencode', 'copilot'].every(client => checked.includes(client)), `checked: ${checked.join(', ')}`);
});

// Both old bootstraps ran on this PC: each client's pc-profile.json holds its own choice (a Claude plugin, an OpenCode
// MCP server), and no selection.json exists yet.
function writeTwoProfiles(layout) {
  writeJson(path.join(layout.claude, 'pc-profile.json'), { selection: { chosen: ['superpowers'], optional: ['superpowers'] } });
  writeJson(path.join(layout.opencode, 'pc-profile.json'), { selection: { chosen: ['microsoft-docs'], optional: ['microsoft-docs'] } });
}

function openCodeServers(layout) {
  return Object.keys(readJson(path.join(layout.opencode, 'opencode.json')).mcp.servers);
}

test('install of both clients takes in both old pc-profile.json choices: nothing chosen is dropped, and each client is marked migrated', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'two-profiles');
  writeTwoProfiles(layout);
  const result = runInstall(layout, ['-Clients', 'claude,opencode']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /chosen: superpowers, microsoft-docs/);
  const selection = readJson(layout.selection);
  assert.deepEqual(selection.chosen, ['superpowers', 'microsoft-docs']);
  assert.deepEqual(selection.migrated, ['claude', 'opencode']);
  assert.ok(openCodeServers(layout).includes('microsoft-docs'), 'the PC\'s chosen MCP server stays');
});

test('a later first install of the other client still takes in its own old pc-profile.json choice', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'two-profiles-one-by-one');
  writeTwoProfiles(layout);
  const claudeRun = runInstall(layout, ['-Clients', 'claude']);
  assert.equal(claudeRun.status, 0, claudeRun.output);
  assert.deepEqual(readJson(layout.selection), { chosen: ['superpowers'], optional: ['superpowers'], migrated: ['claude'], runtimeVersion: 'Lts' });
  const openCodeRun = runInstall(layout, ['-Clients', 'opencode']);
  assert.equal(openCodeRun.status, 0, openCodeRun.output);
  assert.match(openCodeRun.output, /chosen: microsoft-docs/);
  const selection = readJson(layout.selection);
  assert.deepEqual(selection.chosen, ['microsoft-docs', 'superpowers'], 'the Claude plugin, unknown to OpenCode, is kept');
  assert.deepEqual(selection.migrated, ['claude', 'opencode']);
  assert.ok(openCodeServers(layout).includes('microsoft-docs'), 'the PC\'s chosen MCP server stays');
  // migrated: a changed pc-profile.json is not read again
  writeJson(path.join(layout.opencode, 'pc-profile.json'), { selection: { chosen: ['github'] } });
  const third = runInstall(layout, ['-Clients', 'opencode', '-DryRun']);
  assert.equal(third.status, 0, third.output);
  assert.match(third.output, /chosen: microsoft-docs\r?$/m);
});

// The rendered trees name %TEMP%\<temp name>; GetTempPath() would take TMP first.
test('install puts the client temp folder and its own staging under TEMP, never under a different TMP', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'temp-not-tmp');
  const otherTmp = path.join(layout.home, 'other-tmp');
  fs.mkdirSync(otherTmp);
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials'], { extraEnv: { TMP: otherTmp } });
  assert.equal(result.status, 0, result.output);
  assert.ok(fs.existsSync(path.join(layout.temp, 'claude', 'browser-profiles')), 'browser-profiles goes under TEMP');
  assert.deepEqual(fs.readdirSync(otherTmp), [], 'nothing goes under TMP');
});

test('install -Clients all installs every client that has an installer', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'all');
  const result = runInstall(layout, ['-Clients', 'all', '-Set', 'Essentials', '-DryRun']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^install claude, opencode, copilot, codex \(dry run\)/m);
  assert.deepEqual(installedHashes(layout), { claude: {}, opencode: {}, copilot: {}, codex: {}, agentsSkills: {}, selection: {} }, 'a dry run writes nothing');
});

test('install refuses an unknown client before writing anything', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'refused');
  for (const [clients, message] of [['cursor', /unknown client\(s\): cursor/], ['claude,cursor', /unknown client\(s\): cursor/]]) {
    const result = runInstall(layout, ['-Clients', clients, '-Set', 'Essentials']);
    assert.notEqual(result.status, 0, result.output);
    assert.match(result.output, message);
  }
  assert.deepEqual(installedHashes(layout), { claude: {}, opencode: {}, copilot: {}, codex: {}, agentsSkills: {}, selection: {} });
});

test('install needs -Clients in a non-interactive run', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'no-clients');
  const result = runInstall(layout, ['-Set', 'Essentials']);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /-Clients is required in a non-interactive run/);
});

test('install -TreeDir goes with exactly one client', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'tree-dir');
  const result = runInstall(layout, ['-Clients', 'claude,opencode', '-Set', 'Essentials', '-TreeDir', layout.home]);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /-TreeDir goes with exactly one client/);
});

test('with AGENTS_INSTALL_TEST=1 install refuses a config dir in the real user\'s folders, even for a dry run', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard');
  // os.homedir() is this user's real profile; the folder does not exist and must not be created
  const realClaudeDir = path.join(os.homedir(), '.claude', 't9-guard-probe-nonexistent');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-DryRun'], { extraEnv: { CLAUDE_CONFIG_DIR: realClaudeDir } });
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /AGENTS_INSTALL_TEST=1 and this run would touch the real user's folders/);
  assert.ok(!fs.existsSync(realClaudeDir));
});

test('with AGENTS_INSTALL_TEST=1 install refuses a real config folder that a variable moved out of the profile', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard-moved');
  // stands for a real folder of this user, handed over as scratchEnv hands over the variables of the test process
  const movedDir = path.join(scratchRoot, 'guard-moved-real-config');
  const env = { CLAUDE_CONFIG_DIR: movedDir };
  const args = ['-Clients', 'claude', '-Set', 'Essentials', '-DryRun'];
  const refused = runInstall(layout, args, { extraEnv: { ...env, AGENTS_TEST_REAL_CONFIG_DIRS: `${path.join(scratchRoot, 'another')};${movedDir}` } });
  assert.notEqual(refused.status, 0, refused.output);
  assert.match(refused.output, /AGENTS_INSTALL_TEST=1 and this run would touch the real user's folders/);
  assert.ok(!fs.existsSync(movedDir));
  const scratchFolder = runInstall(layout, args, { extraEnv: { ...env, AGENTS_TEST_REAL_CONFIG_DIRS: '' } });
  assert.equal(scratchFolder.status, 0, scratchFolder.output);
});

test('scratchEnv hands the config folders of this process\'s own variables to the scratch-home check', () => {
  const saved = { XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME, CODEX_HOME: process.env.CODEX_HOME };
  const moved = path.join(scratchRoot, 'moved');
  try {
    process.env.XDG_CONFIG_HOME = moved;
    process.env.CODEX_HOME = path.join(moved, 'codex-home');
    const folders = scratchEnv(newHome(scratchRoot, 'handed-over')).AGENTS_TEST_REAL_CONFIG_DIRS.split(';');
    assert.ok(folders.includes(path.join(moved, 'opencode')) && folders.includes(path.join(moved, 'codex-home')), folders.join(';'));
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
});

// setup.ps1 (dry run) reads ~/.bashrc to add its profile lines; a folder of that name makes it fail.
test('install prints an issue of the toolkit step once and exits 1', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'toolkit-issue');
  fs.mkdirSync(path.join(layout.home, '.bashrc'));
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-SkipPlugins', '-SkipApp', '-DryRun'], { keepSteps: true });
  assert.equal(result.status, 1, result.output);
  assert.equal(countMatches(result.output, /^issue: toolkit: setup\.ps1 exited with 1 /gm), 1, result.output);
});

test('an install with issues ends with what to do about them', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'next-step');
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), 'broken = [1 2]\n');
  const result = runInstall(layout, ['-Clients', 'codex']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /\d+ issue\(s\) above: fix what they name and run the same command again; finished parts are skipped/);
});

test('with AGENTS_INSTALL_TEST=1 a real toolkit step is refused before any client is installed', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard-toolkit');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-SkipPlugins', '-SkipApp'], { keepSteps: true });
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /AGENTS_INSTALL_TEST=1: the toolkit step installs programs on this PC/);
  assert.deepEqual(fileHashes(layout.claude), {}, 'no client file is written');
});

// Runs PowerShell statements with installer/common.ps1 dot-sourced and the script-scope state its functions read.
function runCommon(layout, statements, extraEnv = {}) {
  const common = path.join(REPO_DIR, 'installer', 'common.ps1');
  const script = [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    `$RepoDir = ${quotePwsh(REPO_DIR)}`, '$DryRun = $false', "$Timestamp = 'test'",
    '$Counts = [ordered]@{ created = 0; replaced = 0; unchanged = 0 }',
    '$Issues = [System.Collections.Generic.List[string]]::new()', '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    `. ${quotePwsh(common)}`, ...statements,
  ].join('; ');
  return runPwsh(['-Command', script], scratchEnv(layout, extraEnv));
}

test('a user variable stored with %USERPROFILE% or %APPDATA% in it names a real config folder, not one of the scratch home', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'guard-stored');
  const realProfile = path.join(scratchRoot, 'real-profile');
  const result = runCommon(layout, [
    "$rawValues = @{ CLAUDE_CONFIG_DIR = '%UserProfile%\\cfg\\claude'; XDG_CONFIG_HOME = '%APPDATA%\\xdg'; CODEX_HOME = '%LOCALAPPDATA%\\codex'; COPILOT_HOME = '%AGENTS_TEST_OTHER%\\copilot' }",
    'function Get-StoredVariable([string]$Name) { $rawValues[$Name] }',
    `Get-RealConfigDir ${quotePwsh(realProfile)}`,
  ], { AGENTS_TEST_OTHER: 'D:\\other', AGENTS_TEST_REAL_CONFIG_DIRS: '' });
  assert.equal(result.status, 0, result.output);
  const folders = result.output.split(/\r?\n/);
  for (const folder of [`${realProfile}\\cfg\\claude`, `${realProfile}\\AppData\\Roaming\\xdg\\opencode`, `${realProfile}\\AppData\\Local\\codex`, 'D:\\other\\copilot']) {
    assert.ok(folders.includes(folder), `${folder}\n${result.output}`);
  }
  assert.ok(!result.output.includes(layout.home), result.output);
});

// The statement that loads the toolkit's inventory.ps1 (Resolve-InventoryName), rendered as install.ps1 does it.
function loadInventoryScript(layout) {
  return `. (Join-Path (Expand-ToolkitTree 'claude' ${quotePwsh(path.join(layout.temp, 'toolkit'))}) 'scripts\\inventory.ps1')`;
}

// Runs PowerShell statements with install.ps1's own functions (not its run) and the script-scope state they read. A
// whole run cannot stand in for a PC without Node: its toolkit step adds the real PATH of the registry again.
function runInstallFunctions(layout, statements, extraEnv = {}) {
  return runCommon(layout, [
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'apps.ps1'))}`,
    `$installAst = [Management.Automation.Language.Parser]::ParseFile(${quotePwsh(path.join(REPO_DIR, 'install.ps1'))}, [ref]$null, [ref]$null)`,
    '$installAst.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.FunctionDefinitionAst] } | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }',
    '$DryRun = $true', '$SkipToolkit = $false', "$TreeDir = ''", '$PrintedIssueCount = 0', '$ClientOptions = [ordered]@{ SkipApp = $false; SkipCli = $false; SkipPlugins = $true }',
    `$StagingDir = ${quotePwsh(path.join(layout.temp, 'staging'))}`, ...statements,
  ], extraEnv);
}

test('a dry run on a PC without Node lists the client programs and a note, no issue; with -SkipToolkit it stays an issue', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'dry-run-no-node');
  const nodeFree = (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(folder => folder && !fs.existsSync(path.join(folder, 'node.exe')) && !fs.existsSync(path.join(folder, 'node.cmd')));
  const env = { PATH: [layout.bin, ...nodeFree].join(path.delimiter) };
  const installEach = "foreach ($client in 'claude', 'opencode', 'copilot', 'codex') { Select-Client $client; Install-Client $client }";
  const dryRun = runInstallFunctions(layout, [installEach, '"issues=$($Issues.Count)"'], env);
  assert.equal(dryRun.status, 0, dryRun.output);
  for (const client of ['claude', 'opencode', 'copilot', 'codex']) {
    assert.match(dryRun.output, new RegExp(`^note: node is not on this PC yet; .* files and settings of ${client}\\r?$`, 'm'));
  }
  assert.match(dryRun.output, /^dry-run: winget install -e --id Anthropic\.ClaudeCode/m);
  assert.match(dryRun.output, /^issues=0\r?$/m);
  assert.doesNotMatch(dryRun.output, /install Node/);

  const withoutToolkit = runInstallFunctions(layout, ['$SkipToolkit = $true', "Select-Client 'claude'", "Install-Client 'claude'"], env);
  assert.match(withoutToolkit.output, /^issue: claude: node is not on PATH, so the tree could not be rendered; install Node, then run install\.ps1 again/m);
  assert.doesNotMatch(withoutToolkit.output, /^note: node is not on this PC yet/m);
});

test('after a run that installed a program the first closing step is a new terminal window; without one it is not listed', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'new-terminal-step');
  const closingSteps = changed => {
    const { status, output } = runInstallFunctions(layout, [
      "function Get-ClientTree { return 'tree' }", 'function Install-ClientTree { }', 'function Install-PcFile { }',
      'function Invoke-ClientStep([string]$Client, [string]$Step) { if ($Step -eq "Complete-ClientInstall") { $ManualSteps.Add("sign in to $Client") } }',
      '$SkipToolkit = $true', '$Counts = [ordered]@{ created = 0; replaced = 0; merged = 0; unchanged = 0 }', `$ProgramChanged = $${changed}`,
      "foreach ($client in 'claude', 'copilot') { Select-Client $client; Install-Client $client }",
    ]);
    assert.equal(status, 0, output);
    return output.split(/\r?\n/).filter(line => /^-(?:--)? (?:steps|open|sign)/.test(line));
  };
  const newTerminal = '- open a new terminal window first: the new commands (claude, copilot, opencode, codex, gh) are not found in this one';
  assert.deepEqual(closingSteps(true), ['--- steps only you can do (claude)', newTerminal, '- sign in to claude', '--- steps only you can do (copilot)', newTerminal, '- sign in to copilot']);
  assert.deepEqual(closingSteps(false), ['--- steps only you can do (claude)', '- sign in to claude', '--- steps only you can do (copilot)', '- sign in to copilot']);
});

test('a client program installed in the run asks only its own client for a restart, a toolkit change asks every client', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'restart-per-client');
  const setup = path.join(layout.home, 'changed-setup.ps1');
  fs.writeFileSync(setup, "'toolkit changed: programs, PATH or shell profiles'\n");
  const restarts = before => {
    const { status, output } = runInstallFunctions(layout, [
      "function Get-ClientTree { return 'tree' }", 'function Install-ClientTree { }', 'function Install-PcFile { }', 'function Add-RegistryPathToSession { }',
      // as Invoke-WingetInstall reports a program it installed
      'function Invoke-ClientStep([string]$Client, [string]$Step) { if ($Step -eq "Install-ClientApp" -and $Client -eq "opencode") { $script:ProgramChanged = $true; $script:ClientProgramChanged = $true }; if ($Step -eq "Complete-ClientInstall") { "restart $Client=$(Test-ClientChanged)" } }',
      '$Counts = [ordered]@{ created = 0; replaced = 0; merged = 0; unchanged = 0; removed = 0 }', ...before, '$SkipToolkit = $true',
      "foreach ($client in 'claude', 'opencode', 'copilot') { Select-Client $client; Install-Client $client }",
    ]);
    assert.equal(status, 0, output);
    return output.split(/\r?\n/).filter(line => line.startsWith('restart '));
  };
  assert.deepEqual(restarts([]), ['restart claude=False', 'restart opencode=True', 'restart copilot=False']);
  assert.deepEqual(restarts([`Install-Toolkit -SetupScript ${quotePwsh(setup)} -ToolIds @('git')`]), ['restart claude=True', 'restart opencode=True', 'restart copilot=True']);
});

test('the Codex step for a new terminal is left out when the run has the general one; a folder missing from the PATH stays a step', { skip: noPwsh }, () => {
  const result = runInstallFunctions(newHome(scratchRoot, 'codex-path-step'), [
    `. ${quotePwsh(path.join(REPO_DIR, 'clients', 'codex', 'install.ps1'))}`,
    // any folder of this PC's user PATH stands in for winget's package folder (only read)
    "$onPath = @([Environment]::GetEnvironmentVariable('Path', 'User') -split ';' | Where-Object { $_ })[0]",
    "foreach ($ProgramChanged in $true, $false) { foreach ($folder in $onPath, 'C:\\not\\on\\path') { $ManualSteps.Clear(); Add-CodexPathStep $folder; \"changed=$ProgramChanged \" + ($ManualSteps -join '|') } }",
  ]);
  assert.equal(result.status, 0, result.output);
  const steps = result.output.split(/\r?\n/).filter(line => line.startsWith('changed='));
  assert.equal(steps.length, 4, result.output);
  assert.equal(steps[0], 'changed=True ');
  assert.match(steps[1], /^changed=True add C:\\not\\on\\path to your user PATH/);
  assert.match(steps[2], /^changed=False open a new terminal for `codex`/);
  assert.match(steps[3], /^changed=False add C:\\not\\on\\path to your user PATH/);
});

test('a menu asks again after a number too long for it, digits of another script or a lone comma', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'menu-numbers');
  const inventory = {
    groups: [{ id: 'shell-automation' }],
    tools: [
      { id: 'just', tier: 'optional', kind: 'winget', groups: ['shell-automation'], why: 'w' },
      { id: 'hyperfine', tier: 'optional', kind: 'winget', groups: ['shell-automation'], why: 'w' },
    ],
  };
  const result = runInstallFunctions(layout, [
    loadInventoryScript(layout),
    `$Inventory = ConvertFrom-Json ${quotePwsh(JSON.stringify(inventory))} -AsHashtable`,
    "$KnownClients = @('claude', 'opencode', 'copilot', 'codex')",
    // each answer is used once; running out of answers ends the call
    'function Read-Host([string]$Prompt) { if ($Answers.Count -eq 0) { throw "no answer left" }; $Answers.Dequeue() }',
    'function Set-Answer([string[]]$Texts) { $script:Answers = [System.Collections.Generic.Queue[string]]::new($Texts) }',
    "$entries = @([ordered]@{ name = 'just'; text = 't' }, [ordered]@{ name = 'hyperfine'; text = 't' })",
    "Set-Answer '99999999999', '\u0663', '2'", '"optional=$(@(Read-OptionalPick $Inventory $entries) -join \',\') left=$($Answers.Count)"',
    "Set-Answer '99999999999', '1'", '"member=$(Read-GroupMemberPick $Inventory \'shell-automation\') left=$($Answers.Count)"',
    "Set-Answer '99999999999', ',', '2,1'", '"client=$(@(Read-ClientChoice (Get-AvailableClient)) -join \',\') left=$($Answers.Count)"',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^optional=hyperfine left=0\r?$/m);
  assert.match(result.output, /^member=shell-automation:-just left=0\r?$/m);
  assert.match(result.output, /^client=claude,opencode left=0\r?$/m);
});

// A root spelled differently from the file paths (8.3 short names do the same) must not shift the relative paths.
test('the tree copy puts files at their relative paths when the tree root is spelled with a .., forward slashes and a trailing separator', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'tree-root-spelling');
  const tree = writeTree(path.join(layout.home, 'tree'), { 'rules/a.md': 'a\n', 'hooks/cc/b.js': 'b\n', 'settings.json': '{}\n' });
  const spelled = `${tree.replaceAll('\\', '/')}/sub/../`;
  const configDir = path.join(layout.home, 'target');
  const result = runCommon(layout, [
    "$ClientManifest = @{ install = @{ mergedFiles = @('settings.json') } }",
    `$ConfigDir = ${quotePwsh(configDir)}`, `$ClientTree = ${quotePwsh(spelled)}`, 'Install-ClientTree',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(Object.keys(fileHashes(configDir)).sort(), ['hooks\\cc\\b.js', 'repo-files.json', 'rules\\a.md']);
});

test('the tree copy puts files at their relative paths when the tree root is an 8.3 short name', { skip: noPwsh }, (t) => {
  const layout = newHome(scratchRoot, 'tree-root-short-name');
  const tree = writeTree(path.join(layout.home, 'long folder name'), { 'rules/a.md': 'a\n', 'hooks/cc/b.js': 'b\n', 'settings.json': '{}\n' });
  const shortNameScript = [
    "$ErrorActionPreference = 'Stop'",
    `Add-Type -Namespace ShortName -Name Native -MemberDefinition '[DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern uint GetShortPathNameW(string longPath, System.Text.StringBuilder shortPath, uint length);'`,
    '$buffer = [System.Text.StringBuilder]::new(1024)',
    `[void][ShortName.Native]::GetShortPathNameW(${quotePwsh(tree)}, $buffer, 1024)`,
    'Write-Output "short=$($buffer.ToString())"',
  ].join('; ');
  const shortNameResult = runPwsh(['-Command', shortNameScript], scratchEnv(layout));
  assert.equal(shortNameResult.status, 0, shortNameResult.output);
  const shortTree = shortNameResult.output.match(/^short=(.+)$/m)?.[1].trim();
  if (!shortTree || shortTree.toLowerCase() === tree.toLowerCase()) {
    t.skip('8.3 short names are not enabled on this drive');
    return;
  }
  const configDir = path.join(layout.home, 'target');
  const result = runCommon(layout, [
    "$ClientManifest = @{ install = @{ mergedFiles = @('settings.json') } }",
    `$ConfigDir = ${quotePwsh(configDir)}`, `$ClientTree = ${quotePwsh(shortTree)}`, 'Install-ClientTree',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(Object.keys(fileHashes(configDir)).sort(), ['hooks\\cc\\b.js', 'repo-files.json', 'rules\\a.md']);
});

test('Test-PackagedProcess is false in a normal terminal',{ skip: noPwsh }, () => {
  const result = runCommon(newHome(scratchRoot, 'not-packaged'), ['Write-Output "packaged=$(Test-PackagedProcess)"']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /packaged=False/);
});

test('Test-VirtualizedPackageName passes the Microsoft Store PowerShell and no package, refuses other packages', { skip: noPwsh }, () => {
  const names = {
    'Microsoft.PowerShell_7.7.0.0_x64__8wekyb3d8bbwe': 'False',
    'Microsoft.PowerShellPreview_7.8.0.0_x64__8wekyb3d8bbwe': 'False',
    '': 'False',
    'Claude_1.2.3.0_x64__pzs8sxrjxfjjc': 'True',
    'Microsoft.PowerShell_7.7.0.0_x64__otherpublisher': 'True',
    'Microsoft.PowerShell.Other_1.0.0.0_x64__8wekyb3d8bbwe': 'True',
    'Microsoft.PowerShellX_1.0.0.0_x64__8wekyb3d8bbwe': 'True',
    'Microsoft.PowerShell_7.7.0.0_neutral_split.scale-100_8wekyb3d8bbwe': 'False',
    '<error 87>': 'True',
  };
  const result = runCommon(newHome(scratchRoot, 'virtualized-name'), Object.keys(names).map((name, index) => `Write-Output "name${index}=$(Test-VirtualizedPackageName ${quotePwsh(name)})"`));
  assert.equal(result.status, 0, result.output);
  Object.values(names).forEach((expected, index) => assert.match(result.output, new RegExp(`^name${index}=${expected}\\s*$`, 'm')));
});

test('install stops before writing anything when it runs inside a packaged app', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'packaged');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials'], { extraEnv: { AGENTS_INSTALL_TEST_PACKAGED: '1' } });
  assert.notEqual(result.status, 0, result.output);
  // pwsh wraps its error text at the console width: join the wrapped lines
  assert.match(result.output.replace(/\r?\n\s*\|\s*/g, ' '), /Run install\.ps1 from a normal terminal, not from inside a packaged desktop app such as the Claude desktop app \(its MSIX container redirects %LOCALAPPDATA%\)\./);
  assert.deepEqual(installedHashes(layout), { claude: {}, opencode: {}, copilot: {}, codex: {}, agentsSkills: {}, selection: {} });
});

test('a write error in one client is reported as an issue, the next client is still installed and the exit code is 1', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'client-fails');
  // a file where Claude needs the rules folder
  fs.mkdirSync(layout.claude, { recursive: true });
  fs.writeFileSync(path.join(layout.claude, 'rules'), 'not a folder\n');
  const result = runInstall(layout, ['-Clients', 'claude,opencode', '-Set', 'Essentials']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /^issue: claude: install stopped: /m);
  assert.match(result.output, /--- summary \(opencode\): [1-9]\d* created/);
  assert.ok(fs.existsSync(path.join(layout.opencode, 'opencode.json')), 'OpenCode is installed after Claude failed');
});

test('a change of letter case alone replaces a generated file', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'case-only');
  assert.equal(runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']).status, 0);
  const profilePath = path.join(layout.claude, 'pc-profile.json');
  const original = fs.readFileSync(profilePath, 'utf8');
  fs.writeFileSync(profilePath, original.toLowerCase());
  assert.notEqual(fs.readFileSync(profilePath, 'utf8'), original, 'the probe must differ in case');
  const result = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(profilePath, 'utf8'), original);
});

// OAP-AUD4-OWN-13: an older Node leaves locks and folders behind, so every run that starts it says which one it needs.
test('install, uninstall and sync name the Node version needed when the node on PATH is older', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'old-node');
  const tree = path.join(scratchRoot, 'old-node-tree');
  const render = spawnSync(process.execPath, [path.join(REPO_DIR, 'tools', 'render.mjs'), 'claude', tree], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(render.status, 0, `${render.stdout}${render.stderr}`);
  const updateStep = /^- update Node\.js 24\.12\.0 to 24\.21\.0 or later/m;
  const fakeNode = version => fs.writeFileSync(path.join(layout.bin, 'node.cmd'), `@echo off\r\necho ${version}\r\n`);
  fakeNode('v24.21.0');
  const newEnough = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(newEnough.status, 0, newEnough.output);
  assert.doesNotMatch(newEnough.output, /update Node\.js/);
  fakeNode('v24.12.0');
  const installed = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(installed.status, 0, installed.output);
  assert.match(installed.output, updateStep);
  const synced = runPwsh(['-File', SYNC, '-Client', 'claude', '-DryRun'], scratchEnv(layout));
  assert.match(synced.output, updateStep);
  const uninstalled = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'claude', '-Parts', 'setup', '-DryRun'], scratchEnv(layout));
  assert.match(uninstalled.output, updateStep);
});

test('install refuses a second positional argument instead of binding it to -Set', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'positional');
  const result = runInstall(layout, ['-Clients', 'claude', 'all']);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /positional parameter cannot be found/i);
  assert.deepEqual(installedHashes(layout), { claude: {}, opencode: {}, copilot: {}, codex: {}, agentsSkills: {}, selection: {} });
});

test('a second run leaves repo-files.json alone and a changed repo file gets a backup name unique per run', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'manifest-and-stamp');
  // render once: two renders of a working tree that is being edited could differ
  const tree = path.join(scratchRoot, 'manifest-and-stamp-tree');
  const render = spawnSync(process.execPath, [path.join(REPO_DIR, 'tools', 'render.mjs'), 'claude', tree], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(render.status, 0, `${render.stdout}${render.stderr}`);
  const installArgs = ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', tree];
  assert.equal(runInstall(layout, installArgs).status, 0);
  const manifestPath = path.join(layout.claude, 'repo-files.json');
  const modifiedTime = fs.statSync(manifestPath).mtimeMs;
  const testsRule = path.join(layout.claude, MODIFIED_REPO_FILES.claude);
  fs.writeFileSync(testsRule, 'changed on this PC\n');
  assert.equal(runInstall(layout, installArgs).status, 0);
  assert.equal(fs.statSync(manifestPath).mtimeMs, modifiedTime, 'repo-files.json is not rewritten');
  const backups = backupsOf(path.dirname(testsRule), path.basename(testsRule));
  assert.equal(backups.length, 1);
  assert.match(backups[0], /\.bak-\d{8}-\d{6}-\d{3}-\d+$/, 'the stamp has milliseconds and the process id');
});

test('a "~" default config dir keeps a $ in HOME literally', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'home-dollar');
  const result = runCommon(layout, ["Write-Output \"dir=$(Resolve-ConfigDirSpec @{ default = '~\\.probe' })\""], { HOME: 'C:\\Users\\a$&b', USERPROFILE: 'C:\\Users\\a$&b' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /dir=C:\\Users\\a\$&b\\\.probe/);
});

test('install with XDG_CONFIG_HOME at a path with spaces and an é: OpenCode\'s rules and its external_directory allow rule name that folder', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'opencode-elsewhere');
  const configHome = path.join(scratchRoot, 'Config Home é');
  const configDir = path.join(configHome, 'opencode');
  const result = runInstall(layout, ['-Clients', 'opencode', '-Set', 'Essentials'], { extraEnv: { XDG_CONFIG_HOME: configHome } });
  assert.equal(result.status, 0, result.output);
  const configSlashed = path.resolve(configDir).split(path.sep).join('/');
  assert.ok(fs.readFileSync(path.join(configDir, 'AGENTS.md'), 'utf8').includes(`node "${configSlashed}/scripts/heavy.mjs"`), 'AGENTS.md names the config dir');
  const allows = readJson(path.join(configDir, 'opencode.json')).permissions
    .filter(rule => rule.action === 'external_directory').map(rule => rule.resource);
  assert.ok(allows.includes(`${configSlashed}/*`), JSON.stringify(allows));
  assert.ok(!allows.includes('*/.config/opencode/*'), JSON.stringify(allows));
});

// clients.json next to selection.json: every installed client's folders, for the other clients' guards.
const clientsFileOf = layout => path.join(path.dirname(layout.selection), 'clients.json');
const slashed = folder => path.resolve(folder).split(path.sep).join('/');

test('install writes clients.json with each client\'s folders, keeps the clients of earlier runs and rewrites a broken file', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'clients-file');
  const customCodex = path.join(scratchRoot, 'clients-file-codex-home');
  const first = runInstall(layout, ['-Clients', 'claude,codex', '-Set', 'Essentials'], { extraEnv: { CODEX_HOME: customCodex } });
  assert.equal(first.status, 0, first.output);
  const recorded = readJson(clientsFileOf(layout)).clients;
  assert.deepEqual(Object.keys(recorded), ['claude', 'codex']);
  assert.equal(recorded.codex.configDir, path.resolve(customCodex));
  assert.deepEqual(recorded.codex.roots, [layout.agentsSkills]);
  assert.equal(recorded.codex.tempDir, path.join(layout.temp, 'codex'));
  assert.equal(recorded.claude.configDir, layout.claude);
  assert.ok(recorded.claude.ownedPaths.includes(path.join(layout.home, '.claude.json')), JSON.stringify(recorded.claude));
  assert.ok(recorded.claude.ownedPaths.includes(path.join(layout.home, 'AppData', 'Roaming', 'Claude')), JSON.stringify(recorded.claude));

  const second = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials'], { extraEnv: { CODEX_HOME: customCodex } });
  assert.equal(second.status, 0, second.output);
  assert.deepEqual(readJson(clientsFileOf(layout)).clients, recorded, 'a later run keeps codex and changes nothing');

  fs.writeFileSync(clientsFileOf(layout), '{ broken');
  const third = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(third.status, 0, third.output);
  assert.match(third.output, /clients\.json could not be read/);
  assert.deepEqual(Object.keys(readJson(clientsFileOf(layout)).clients), ['claude']);
});

test('selection.json keeps the names and clients another run recorded while this one asked its questions', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'selection-reread');
  writeJson(layout.selection, { chosen: ['name-of-the-other-run'], optional: [], migrated: ['codex'], runtimeVersion: 'Lts' });
  const result = runInstallFunctions(layout, [
    "$DryRun = $false; function Get-KnownInventoryName($Inventory) { return @('just') }; $Inventory = @{}",
    `$SelectionPath = ${quotePwsh(layout.selection)}`, "$Selection = [ordered]@{ chosen = @('just'); optional = @('just'); runtimeVersion = 'Latest' }",
    "Save-Selection -PreviousSelection ([ordered]@{ chosen = @('name-read-before'); migrated = @('claude') }) -Clients @('claude')",
  ]);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(layout.selection), { chosen: ['just', 'name-read-before', 'name-of-the-other-run'], optional: ['just'], migrated: ['claude', 'codex'], runtimeVersion: 'Latest' });
});

test('a client installed at a custom path is refused by the other client\'s installed guards, and its text names that path', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'clients-guard');
  const customCodex = path.join(scratchRoot, 'clients-guard-codex-home');
  const install = runInstall(layout, ['-Clients', 'claude,codex', '-Set', 'Essentials'], { extraEnv: { CODEX_HOME: customCodex } });
  assert.equal(install.status, 0, install.output);
  assert.ok(fs.readFileSync(path.join(customCodex, 'AGENTS.md'), 'utf8').includes(`node "${slashed(customCodex)}/scripts/heavy.mjs"`), 'the codex rules name its config dir');
  // a Claude Code session does not share CODEX_HOME: only clients.json tells its guards where Codex lives
  const env = scratchEnv(layout);
  delete env.CODEX_HOME;
  const runGuard = (hook, payload) => spawnSync(process.execPath, [path.join(layout.claude, 'hooks', 'cc', hook)],
    { input: JSON.stringify({ cwd: layout.home, ...payload }), encoding: 'utf8', env, timeout: SCRIPT_TIMEOUT_MS });
  const read = runGuard('pre-read.js', { tool_name: 'Read', tool_input: { file_path: path.join(customCodex, 'config.toml') } });
  assert.equal(read.status, 2, read.stderr);
  assert.match(read.stderr, /belongs to another agent client/);
  const shell = runGuard('pre-bash.js', { tool_name: 'Bash', tool_input: { command: `cat "${slashed(customCodex)}/config.toml"` } });
  assert.equal(shell.status, 2, shell.stderr);
  const edit = runGuard('pre-edit-write.js', { tool_name: 'Write', tool_input: { file_path: clientsFileOf(layout), content: '{}' } });
  assert.equal(edit.status, 2, `${edit.stderr} (clients.json is a guard file)`);
  fs.renameSync(clientsFileOf(layout), `${clientsFileOf(layout)}.moved`);
  const unknown = runGuard('pre-read.js', { tool_name: 'Read', tool_input: { file_path: path.join(customCodex, 'config.toml') } });
  assert.equal(unknown.status, 0, `${unknown.stderr} (without clients.json only the built-in roots apply)`);
});

// LIVE-07: machine.md said "Any other optional item is not installed" although just, direnv and others were on the PC.
test('the machine rules list optional tools that are on PATH but not chosen, and say the rest is not chosen', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'machine-present');
  fs.mkdirSync(layout.bin, { recursive: true });
  fs.writeFileSync(path.join(layout.bin, 'just.cmd'), '@echo off\r\n');
  fs.writeFileSync(path.join(layout.bin, 'hyperfine.cmd'), '@echo off\r\n');
  const inventory = {
    groups: [{ id: 'shell-automation' }],
    tools: [
      { id: 'just', tier: 'optional', kind: 'winget' },
      { id: 'hyperfine', tier: 'optional', kind: 'winget' },
      { id: 'tool-not-on-this-pc-zz', tier: 'optional', kind: 'winget' },
      { id: 'node-not-chosen-but-essential', tier: 'essential', kind: 'winget' },
    ],
  };
  const result = runCommon(layout, [
    loadInventoryScript(layout),
    `$Inventory = ConvertFrom-Json ${quotePwsh(JSON.stringify(inventory))} -AsHashtable`,
    '$PcProfile = [ordered]@{ os = "Windows"; cpu = "cpu"; cores = 1; threads = 1; ramGb = 8; drives = "C:"; homeDrive = "C:"; pwsh = "7"; antivirus = "none"; heavySlots = 1; freeRamFloorGb = 4 }',
    '"MACHINE-START"; Get-MachineRuleText -PcProfile $PcProfile -Inventory $Inventory -ChosenNames @("hyperfine")',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /single items hyperfine\./);
  assert.match(result.output, /already on this PC \(use them, no question\): just\./);
  assert.doesNotMatch(result.output, /tool-not-on-this-pc-zz/);
  assert.match(result.output, /Any other optional item is not chosen and may be missing: ask me/);
  assert.doesNotMatch(result.output, /is not installed: ask me/);
});

test('the machine rules find an optional tool whatever the letter case of its file name, and only by its whole name', { skip: noPwsh }, () => {
  const presentIn = (name, files) => {
    const layout = newHome(scratchRoot, name);
    // a folder of its own: the fake-bin folder also holds the fake client programs
    const folder = path.join(layout.home, 'tools-on-path');
    fs.mkdirSync(folder);
    for (const file of files) fs.writeFileSync(path.join(folder, file), '@echo off\r\n');
    const inventory = { groups: [], tools: [{ id: 'just', tier: 'optional', kind: 'winget' }] };
    const result = runCommon(layout, [
      loadInventoryScript(layout),
      `$Inventory = ConvertFrom-Json ${quotePwsh(JSON.stringify(inventory))} -AsHashtable`,
      // twice: the second call reads the names kept from the first
      'foreach ($call in 1, 2) { "present$call=$(@(Get-PresentOptionalTool $Inventory @()) -join \',\')." }',
    ], { AGENTS_OPTIONAL_TOOL_PATH: folder });
    assert.equal(result.status, 0, result.output);
    return result.output.split(/\r?\n/).filter(line => line.startsWith('present'));
  };
  assert.deepEqual(presentIn('path-capitals', ['JUST.cmd', 'other.cmd']), ['present1=just.', 'present2=just.']);
  assert.deepEqual(presentIn('path-one-name', ['myjust.cmd']), ['present1=.', 'present2=.'], 'a longer name is another program');
  assert.deepEqual(presentIn('path-no-name', []), ['present1=.', 'present2=.']);
});

// A tool of a chosen group (or one a chosen tool needs) is chosen, not "already on this PC but not chosen".
test('the machine rules do not list the members of a chosen group or the tools they need as not chosen', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'machine-group');
  fs.mkdirSync(layout.bin, { recursive: true });
  for (const name of ['just', 'direnv', 'watchexec', 'hyperfine', 'jq']) fs.writeFileSync(path.join(layout.bin, `${name}.cmd`), '@echo off\r\n');
  const inventory = {
    groups: [{ id: 'shell-automation' }],
    tools: [
      { id: 'just', tier: 'optional', kind: 'winget', groups: ['shell-automation'], needs: 'direnv' },
      { id: 'direnv', tier: 'optional', kind: 'winget', needs: 'watchexec' },
      { id: 'watchexec', tier: 'optional', kind: 'winget' },
      { id: 'hyperfine', tier: 'optional', kind: 'winget', groups: ['shell-automation'] },
      { id: 'jq', tier: 'optional', kind: 'winget' },
    ],
  };
  const result = runCommon(layout, [
    loadInventoryScript(layout),
    `$Inventory = ConvertFrom-Json ${quotePwsh(JSON.stringify(inventory))} -AsHashtable`,
    '$PcProfile = [ordered]@{ os = "Windows"; cpu = "cpu"; cores = 1; threads = 1; ramGb = 8; drives = "C:"; homeDrive = "C:"; pwsh = "7"; antivirus = "none"; heavySlots = 1; freeRamFloorGb = 4 }',
    '"MACHINE-START"; Get-MachineRuleText -PcProfile $PcProfile -Inventory $Inventory -ChosenNames @("shell-automation:-hyperfine")',
  ]);
  assert.equal(result.status, 0, result.output);
  // direnv and watchexec come through needs, one behind the other; a member left out of the group is not chosen
  assert.match(result.output, /groups shell-automation \(without hyperfine\); single items none\. .*already on this PC \(use them, no question\): hyperfine, jq\./);
});

// A home an earlier install left with skills and an OpenCode command under their old names (before the renames to
// maintainable-code and performance-engineering): the files are planted as that install recorded them, then the next
// run must retire them.
test('a reinstall retires the renamed skills and OpenCode command of every client and leaves only backups', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'renamed-skill');
  const install = () => runInstall(layout, ['-Clients', 'all', '-Set', 'Essentials']);
  const first = install();
  assert.equal(first.status, 0, first.output);

  const maintainability = { oldName: ['refactor', 'modular'].join('-'), newName: 'maintainable-code' };
  const performance = { oldName: ['optimize', 'performance'].join('-'), newName: 'performance-engineering' };
  const skillOf = name => path.join('skills', name, 'SKILL.md');
  const commandOf = name => path.join('commands', `${name}.md`);
  const skillPlaces = [
    { root: layout.claude, fileOf: skillOf },
    { root: layout.opencode, fileOf: skillOf },
    { root: layout.copilot, fileOf: skillOf },
    { root: layout.agentsSkills, fileOf: name => path.join(name, 'SKILL.md') },
  ];
  const planted = [
    ...[maintainability, performance].flatMap(names => skillPlaces.map(place => ({ ...place, ...names }))),
    { root: layout.opencode, fileOf: commandOf, ...maintainability },
  ];
  const oldText = 'the text an earlier install put here\n';
  const oldHash = crypto.createHash('sha256').update(oldText).digest('hex').toUpperCase();
  for (const { root, fileOf, oldName } of planted) {
    writeTree(root, { [fileOf(oldName)]: oldText });
    const recordPath = path.join(root, 'repo-files.json');
    writeJson(recordPath, { ...readJson(recordPath), [fileOf(oldName)]: oldHash });
  }

  const second = install();
  assert.equal(second.status, 0, second.output);
  for (const { root, fileOf, oldName, newName } of planted) {
    const oldPath = path.join(root, fileOf(oldName));
    assert.ok(fs.existsSync(path.join(root, fileOf(newName))), `${fileOf(newName)} is installed in ${root}`);
    assert.ok(!fs.existsSync(oldPath), `${oldPath} is gone`);
    const backups = fs.readdirSync(path.dirname(oldPath)).filter(entry => entry.startsWith(`${path.basename(oldPath)}.bak-`));
    assert.equal(backups.length, 1, `${oldPath}: ${backups.join(', ')}`);
    if (fileOf(oldName).endsWith('SKILL.md')) assert.deepEqual(fs.readdirSync(path.dirname(oldPath)), backups, 'the old skill folder holds the backup only');
  }
});

// OAP-AUD4-WINFIX-05: the shared writes, backups, merges and records of installer/common.ps1.
test('a second backup of a file in one run keeps the first copy', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'backup-once');
  const file = path.join(layout.home, 'SKILL.md');
  fs.writeFileSync(file, 'the owner edit\n');
  const result = runCommon(layout, [
    `Backup-File ${quotePwsh(file)}`, `Set-Content -LiteralPath ${quotePwsh(file)} -Value 'the first client'`, `Backup-File ${quotePwsh(file)}`,
  ]);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(`${file}.bak-test`, 'utf8'), 'the owner edit\n');
});

test('install refuses two clients whose folders are one place, and takes a config dir that is a link', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'one-place');
  const edited = path.join(layout.agentsSkills, 'audit', 'SKILL.md');
  writeTree(layout.agentsSkills, { 'audit/SKILL.md': 'edited by the owner\n' });
  fs.mkdirSync(layout.claude, { recursive: true });
  fs.symlinkSync(layout.agentsSkills, path.join(layout.claude, 'skills'), 'junction');
  const junction = runInstall(layout, ['-Clients', 'claude,codex', '-Set', 'Essentials']);
  assert.notEqual(junction.status, 0, junction.output);
  assert.match(junction.output, /claude and codex would install into the same folder/);
  assert.equal(fs.readFileSync(edited, 'utf8'), 'edited by the owner\n');
  assert.ok(!fs.existsSync(layout.selection), 'nothing was written');

  const sameVariable = runInstall(layout, ['-Clients', 'claude,copilot', '-Set', 'Essentials'], { extraEnv: { COPILOT_HOME: layout.claude } });
  assert.notEqual(sameVariable.status, 0, sameVariable.output);
  assert.match(sameVariable.output, /claude and copilot would install into the same folder/);

  const linked = newHome(scratchRoot, 'linked-config-dir');
  const dotfiles = path.join(linked.home, 'dotfiles');
  fs.mkdirSync(dotfiles);
  fs.symlinkSync(dotfiles, linked.claude, 'junction');
  const allowed = runCommon(linked, ["$TreeDir = ''", "Assert-SeparateClientFolder @('claude', 'codex')", "'allowed'"]);
  assert.equal(allowed.status, 0, allowed.output);
  assert.match(allowed.output, /^allowed/m);
});

// Before: Copy-Item wrote into the target, so an interrupted copy left half a script behind.
test('a tree file and a Codex text are replaced through a temp file, also read-only, hard-linked and held open', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'atomic-copy');
  const inHome = name => path.join(layout.home, name);
  const [source, replaced, readOnly, linked, otherName, text, held] = ['source.js', 'replaced.js', 'read-only.js', 'linked.js', 'dotfiles.js', 'AGENTS.md', 'held.js'].map(inHome);
  fs.writeFileSync(source, 'new\r\ntext\n');
  for (const file of [replaced, readOnly, otherName, text, held]) fs.writeFileSync(file, 'old\n');
  fs.linkSync(otherName, linked);
  fs.chmodSync(readOnly, 0o444);
  const copy = target => `Copy-TreeFile -SourcePath ${quotePwsh(source)} -TargetPath ${quotePwsh(target)} -Label t -Record @{} -RecordKey t`;
  // a file written into keeps its NTFS file index; one a temp file replaced gets that file's
  const fileIndex = file => fs.statSync(file, { bigint: true }).ino;
  const before = [replaced, readOnly, text].map(fileIndex);
  const result = runCommon(layout, [
    `. ${quotePwsh(path.join(REPO_DIR, 'clients', 'codex', 'install.ps1'))}`,
    copy(replaced), `Save-CodexText ${quotePwsh(text)} 'written' 'replaced' 'AGENTS.md'`,
    copy(readOnly), copy(linked),
    // an antivirus lets go after the first try
    `$script:holder = [IO.File]::Open(${quotePwsh(held)}, 'Open', 'Read', 'Read')`,
    'function Start-Sleep { $script:holder.Dispose() }',
    copy(held),
  ]);
  assert.equal(result.status, 0, result.output);
  [replaced, readOnly, text].forEach((file, at) => assert.notEqual(fileIndex(file), before[at], `${file} was written into`));
  for (const file of [replaced, readOnly, linked, otherName, held]) assert.equal(fs.readFileSync(file, 'utf8'), 'new\r\ntext\n', file);
  assert.equal(fs.readFileSync(text, 'utf8'), 'written');
  assert.deepEqual(fs.readdirSync(layout.home).filter(name => name.includes('.tmp-')), [], 'no temp file is left');
});

// The record lost a dropped value before the config was written: a write that failed left the value there for good.
test('a value the repo dropped leaves the record only with the config that was written without it (R5-INST-06)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'dropped-record');
  const recordPath = path.join(layout.home, 'repo-config.json');
  const written = { 'a.json': { gone: 1, stays: 2 }, 'b.json': { other: 1 } };
  fs.writeFileSync(recordPath, `${JSON.stringify(written)}\n`);
  const record = () => JSON.parse(fs.readFileSync(recordPath, 'utf8'));
  const clear = [`$ConfigDir = ${quotePwsh(layout.home)}`, "$incoming = ConvertFrom-JsonText '{\"stays\":2}'", "$live = ConvertFrom-JsonText '{\"gone\":1,\"stays\":2}'",
    "Clear-DroppedRepoValue $live 'a.json' $incoming @{ mapPaths = @(); listPaths = @(); warnPaths = @(); keptPaths = @() }", '"live=$(@($live.Keys) -join ",")"'];
  const stopped = runCommon(layout, clear);
  assert.match(stopped.output, /^live=stays\r?$/m, stopped.output);
  assert.deepEqual(record(), written, 'nothing was written, so the next run still knows the value');
  const finished = runCommon(layout, [...clear, "Save-RepoRecord 'a.json' $incoming"]);
  assert.equal(finished.status, 0, finished.output);
  assert.deepEqual(record(), { 'a.json': { stays: 2 }, 'b.json': { other: 1 } });
});

// Every line of a script that writes or copies a file by a call that writes in place. Write-RawFile, Write-Utf8LfFile and
// the backup helpers are the ways to write one.
const inPlaceWrites = text => text.split(/\r?\n/).map(line => line.trim())
  .filter(line => !line.startsWith('#') && /\bWriteAll(?:Text|Bytes|Lines)\b|\b(?:Set-Content|Add-Content|Out-File|Copy-Item)\b/i.test(line));

// The places that may: Write-RawFile itself, a render in the staging folder, a copy beside a file or in the backup
// folder, and OpenCode's durations.jsonl, which is copied once and only when it is not there.
const ALLOWED_WRITES = {
  'installer/common.ps1': [
    '[IO.File]::WriteAllBytes($Path, $Bytes)',
    '[IO.File]::WriteAllBytes($temporaryPath, $Bytes)',
    'if (-not (Test-Path -LiteralPath $backupPath)) { Copy-Item -LiteralPath $Path -Destination $backupPath -Force }',
    'if (-not $text.Contains($PhraseMarkerStart)) { [IO.File]::WriteAllBytes($targetPath, $bytes); continue }',
    '[IO.File]::WriteAllBytes($targetPath, $utf8.GetBytes((Expand-PhraseSlot -Text $text -Phrases $phrases -Where $installedPath)))',
  ],
  'installer/remove.ps1': ['Copy-Item -LiteralPath $Path -Destination $copy -Force', 'Copy-Item -LiteralPath $path -Destination $target -Force'],
  'clients/opencode/install.ps1': ['Copy-Item -LiteralPath $source -Destination $target'],
};

test('no installer script writes a live config in place', () => {
  const folders = ['', 'installer', ...['claude', 'codex', 'copilot', 'opencode'].map(client => `clients/${client}`)];
  const scripts = folders.flatMap(folder => fs.readdirSync(path.join(REPO_DIR, folder)).filter(name => name.endsWith('.ps1')).map(name => path.posix.join(folder, name)));
  for (const name of ['install.ps1', 'uninstall.ps1', 'sync.ps1', 'installer/apps.ps1', 'clients/codex/sync.ps1']) assert.ok(scripts.includes(name), name);
  const found = scripts.map(script => [script, inPlaceWrites(fs.readFileSync(path.join(REPO_DIR, script), 'utf8'))]).filter(([, lines]) => lines.length > 0);
  assert.deepEqual(Object.fromEntries(found), ALLOWED_WRITES);
});

test('the in-place check sees every call that writes a file, and no comment (R5-INST-10)', () => {
  const calls = ['Set-Content -LiteralPath $path -Value $text', '$text | Out-File $path', 'add-content $path $line', '[IO.File]::WriteAllLines($path, $lines)',
    '[System.IO.File]::WriteAllText($path, $text)', 'Copy-Item $from $to'];
  assert.deepEqual(inPlaceWrites(calls.map(call => `  ${call}`).join('\r\n')), calls);
  assert.deepEqual(inPlaceWrites('# Set-Content would write in place\nWrite-Utf8LfFile $path $text\nGet-Content $path\n'), []);
});

test('a config merge and an uninstall keep apart two keys that differ only in letter case', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'letter-case');
  const live = { env: { http_proxy: 'a', HTTP_PROXY: 'b', Editor: 'mine' }, servers: { docs: 1, Docs: 2 } };
  const repo = { env: { EDITOR: 'repo' } };
  const result = runCommon(layout, [
    `. ${quotePwsh(path.join(REPO_DIR, 'clients', 'claude', 'install.ps1'))}`,
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'remove.ps1'))}`,
    `$ConfigDir = ${quotePwsh(layout.claude)}`,
    `$live = ConvertFrom-JsonText '${JSON.stringify(live)}'`,
    `$repo = ConvertFrom-PortableNode (ConvertFrom-JsonText '${JSON.stringify(repo)}')`,
    '$merged = Merge-Setting $live $repo',
    '$written = ConvertFrom-PortableNode (ConvertFrom-JsonText \'{"env":{"http_proxy":"a","HTTP_PROXY":"b"}}\')',
    '$RemoveChangedValues = $false',
    "$left = (Select-NonRepoValue $merged $written '' @('env')).value",
    '[ordered]@{ merged = $merged; left = $left } | ConvertTo-Json -Depth 10 -Compress',
  ]);
  assert.equal(result.status, 0, result.output);
  const { merged, left } = JSON.parse(result.output.split(/\r?\n/).find(line => line.startsWith('{')));
  assert.deepEqual(merged.env, { http_proxy: 'a', HTTP_PROXY: 'b', EDITOR: 'repo' }, 'both of the PC stay, the repo spelling replaces the PC one');
  assert.deepEqual(merged.servers, { docs: 1, Docs: 2 });
  assert.deepEqual(left.env, { EDITOR: 'repo' }, 'the uninstall takes both recorded spellings');
});

test('an install that stops halfway records what it copied, so uninstall finds it and the next install ends clean', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'half-installed');
  const files = { 'hooks/first.js': 'one\n', 'rules/second.md': 'two\n', 'skills/late/SKILL.md': 'three\n', 'settings.json': '{}\n' };
  const treeDir = writeTree(path.join(scratchRoot, 'half-tree'), files);
  const install = () => runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', treeDir]);
  const recorded = () => Object.keys(readJson(path.join(layout.claude, 'repo-files.json'))).sort();
  const obstacle = path.join(layout.claude, 'skills', 'late');
  writeTree(layout.claude, { 'skills/late': 'a file where a folder is needed\n' });

  const stopped = install();
  assert.match(stopped.output, /issue: claude: install stopped/);
  assert.deepEqual(recorded(), ['hooks\\first.js', 'rules\\second.md']);
  const removed = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'claude', '-Parts', 'setup'],
    scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(scratchRoot, 'half-trash') }));
  assert.equal(removed.status, 0, removed.output);
  assert.ok(!fs.existsSync(path.join(layout.claude, 'hooks', 'first.js')), removed.output);
  assert.ok(!fs.existsSync(path.join(layout.claude, 'rules', 'second.md')), removed.output);

  assert.notEqual(install().status, 0);
  fs.rmSync(obstacle);
  const second = install();
  assert.equal(second.status, 0, second.output);
  assert.deepEqual(recorded(), ['hooks\\first.js', 'rules\\second.md', 'skills\\late\\SKILL.md']);
  const backups = fs.readdirSync(layout.claude, { recursive: true }).filter(name => name.includes('.bak-'));
  assert.deepEqual(backups, []);
});

// OAP-AUD4-WINFIX-06: a member left out of a group is not forgotten by a client that does not know it.
test('selection.json keeps the left-out members this run\'s clients do not know', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'left-out-unknown');
  writeJson(layout.selection, { chosen: ['frontend:-frontend-design:-hyperfine'], optional: [], migrated: ['claude'], runtimeVersion: 'Lts' });
  const result = runInstallFunctions(layout, [
    "$DryRun = $false; function Get-KnownInventoryName($Inventory) { return @('frontend', 'hyperfine', 'just') }; $Inventory = @{}",
    `$SelectionPath = ${quotePwsh(layout.selection)}`,
    "$Selection = [ordered]@{ chosen = @('frontend', 'just'); optional = @('just'); runtimeVersion = 'Lts' }",
    "Save-Selection -PreviousSelection ([ordered]@{ chosen = @('frontend:-frontend-design:-hyperfine'); migrated = @('claude') }) -Clients @('codex')",
  ]);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(layout.selection).chosen, ['frontend:-frontend-design', 'just'], 'hyperfine is known and chosen again');
});
