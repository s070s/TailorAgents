// The hooks plugin of the GitHub Copilot app (clients/copilot/install.ps1): the hook list it holds, its one-time
// registration and its removal, against a fake `copilot` program; the real ~/.copilot is never read or written.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeFakeProgram, writeJson } from './helpers.mjs';

const PLUGIN_ID = 'tailor-agents-hooks@tailor-agents';
let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

const pluginHookFile = layout => path.join(layout.copilot, 'desktop-app', 'plugins', 'tailor-agents-hooks', 'hooks.json');

// Statements run with common.ps1 and the Copilot installer loaded; only the fake `copilot` can run.
function runSteps(layout, statements, testFlag = '') {
  const script = [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    `$RepoDir = ${quotePwsh(REPO_DIR)}; $DryRun = $false; $ConfigDir = ${quotePwsh(layout.copilot)}`,
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'common.ps1'))}`,
    `. ${quotePwsh(path.join(REPO_DIR, 'clients', 'copilot', 'install.ps1'))}`,
    '$Issues = [System.Collections.Generic.List[string]]::new(); $ManualSteps = [System.Collections.Generic.List[string]]::new()',
    'function Clear-GeneratedFile([string]$RelativePath, [switch]$Backup) { "cleared: $RelativePath" }',
    ...statements,
    '$ManualSteps | ForEach-Object { "step: $_" }', '$Issues | ForEach-Object { "issue: $_" }',
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout, { AGENTS_INSTALL_TEST: testFlag }));
  assert.equal(result.status, 0, result.output);
  return result.output;
}

function newFakeHome(name) {
  const layout = newHome(scratchRoot, name);
  layout.log = path.join(layout.home, 'calls.log');
  writeFakeProgram(layout, 'copilot', [`echo %*>>"${layout.log}"`, 'exit /b 0']);
  return layout;
}

const calls = layout => (fs.existsSync(layout.log) ? fs.readFileSync(layout.log, 'utf8').split(/\r?\n/).filter(Boolean) : []);

test('install copilot writes the plugin with the hooks of the user hook file and none of the PC\'s own', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'plugin-hooks');
  const first = runInstall(layout, ['-Clients', 'copilot', '-Set', 'Essentials']);
  assert.equal(first.status, 0, first.output);
  const userHookFile = path.join(layout.copilot, 'hooks', 'tailor-agents.json');
  const userHooks = readJson(userHookFile);
  assert.deepEqual(readJson(pluginHookFile(layout)), userHooks);
  assert.ok(fs.existsSync(path.join(layout.copilot, 'desktop-app', '.claude-plugin', 'marketplace.json')));
  assert.ok(fs.existsSync(path.join(layout.copilot, 'desktop-app', 'plugins', 'tailor-agents-hooks', 'plugin.json')));
  userHooks.hooks.Stop.push({ type: 'command', bash: 'echo mine' });
  writeJson(userHookFile, userHooks);
  const second = runInstall(layout, ['-Clients', 'copilot', '-Set', 'Essentials']);
  assert.equal(second.status, 0, second.output);
  assert.equal(readJson(pluginHookFile(layout)).hooks.Stop.length, 1, second.output);
});

test('the hooks plugin is registered once, never under the test flag, and not again when settings.json names it', { skip: noPwsh }, () => {
  const layout = newFakeHome('register');
  assert.match(runSteps(layout, ['Register-CopilotHookPlugin'], '1'), /^test: .* is not registered/m);
  assert.match(runSteps(layout, ['$DryRun = $true', 'Register-CopilotHookPlugin']), /^dry-run: copilot plugin install /m);
  assert.deepEqual(calls(layout), []);
  runSteps(layout, ['Register-CopilotHookPlugin']);
  const registered = calls(layout);
  assert.equal(registered.length, 2, registered.join('\n'));
  assert.match(registered[0], /^plugin marketplace add .*desktop-app/);
  assert.equal(registered[1], `plugin install ${PLUGIN_ID}`);
  writeJson(path.join(layout.copilot, 'settings.json'), { enabledPlugins: { [PLUGIN_ID]: true }, extraKnownMarketplaces: { 'tailor-agents': {} } });
  assert.match(runSteps(layout, ['Register-CopilotHookPlugin']), /^present: /m);
  assert.equal(calls(layout).length, 2);
});

test('without copilot, registering and removing the hooks plugin are manual steps with the commands', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'no-copilot');
  writeJson(pluginHookFile(layout), { version: 1, hooks: {} });
  const output = runSteps(layout, ["$env:PATH = ''", 'Register-CopilotHookPlugin', 'Clear-CopilotHookPlugin']);
  assert.match(output, /^step: .*`copilot plugin marketplace add ".*desktop-app"`.*`copilot plugin install tailor-agents-hooks@tailor-agents`/m);
  assert.match(output, /^step: .*`copilot plugin uninstall tailor-agents-hooks`/m);
});

test('removing the set-up uninstalls the registered hooks plugin and then its hooks.json', { skip: noPwsh }, () => {
  const layout = newFakeHome('unregister');
  writeJson(pluginHookFile(layout), { version: 1, hooks: {} });
  writeJson(path.join(layout.copilot, 'settings.json'), { enabledPlugins: { [PLUGIN_ID]: true } });
  const output = runSteps(layout, ['Clear-CopilotHookPlugin']);
  assert.deepEqual(calls(layout), ['plugin uninstall tailor-agents-hooks']);
  assert.match(output, /^cleared: desktop-app.*hooks\.json/m);
});
