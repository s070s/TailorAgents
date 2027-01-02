// The optional plugins of Claude Code's marketplaces for Codex and Copilot (installer/common.ps1), against fake `codex`
// and `copilot` programs; nothing real is installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, newHome, newScratchRoot, noPwsh, quotePwsh, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeFakeProgram, writeJson } from './helpers.mjs';

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

// A scratch home whose fake codex and copilot log their arguments; an argument list holding "unity" fails.
function newPluginHome(name) {
  const layout = newHome(scratchRoot, name);
  layout.log = path.join(layout.home, 'calls.log');
  for (const program of ['codex', 'copilot']) {
    writeFakeProgram(layout, program, [`echo ${program} %*>>"${layout.log}"`, 'echo %*| findstr unity >nul && (echo boom & exit /b 1)', 'exit /b 0']);
  }
  return layout;
}

const calls = layout => (fs.existsSync(layout.log) ? fs.readFileSync(layout.log, 'utf8').split(/\r?\n/).filter(Boolean) : []);

// Statements run with common.ps1 loaded; AGENTS_INSTALL_TEST is off unless asked, so only the fake programs run.
function runShared(layout, statements, testFlag = '') {
  const script = [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    `$RepoDir = ${quotePwsh(REPO_DIR)}; $StagingDir = ${quotePwsh(path.join(layout.temp, 'staging'))}; $DryRun = $false`,
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'common.ps1'))}`,
    'function Get-PluginName([string]$Id) { $Id.Split("@")[0] }',
    '$Issues = [System.Collections.Generic.List[string]]::new(); $ManualSteps = [System.Collections.Generic.List[string]]::new()',
    `$ConfigDir = ${quotePwsh(layout.copilot)}`,
    ...statements,
    '$ManualSteps | ForEach-Object { "step: $_" }', '$Issues | ForEach-Object { "issue: $_" }',
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout, { AGENTS_INSTALL_TEST: testFlag }));
  assert.equal(result.status, 0, result.output);
  return result.output;
}

function choose(names) {
  const items = names.map(name => `@{ id = '${name}@claude-plugins-official' }`).join(', ');
  const list = names.map(quotePwsh).join(', ');
  return [`$Inventory = [ordered]@{ plugins = @(${items}) }`, `$Selection = [ordered]@{ chosen = @(${list}); optional = @(${list}) }`];
}

test('shared plugins: codex and copilot get the marketplace once and each chosen plugin, and one failure does not stop the rest', { skip: noPwsh }, () => {
  for (const [program, verb] of [['codex', 'add'], ['copilot', 'install']]) {
    const layout = newPluginHome(`install-${program}`);
    const output = runShared(layout, [...choose(['unity', 'playground']), `Install-SharedPlugin '${program}' '${verb}'`]);
    assert.deepEqual(calls(layout), [
      `${program} plugin marketplace add anthropics/claude-plugins-official`,
      `${program} plugin ${verb} unity@claude-plugins-official`,
      `${program} plugin ${verb} playground@claude-plugins-official`,
    ], output);
    assert.match(output, new RegExp(`^issue: ${program}: ${verb} unity@claude-plugins-official failed: boom`, 'm'));
    assert.match(output, new RegExp(`^done: ${verb} playground@claude-plugins-official`, 'm'));
  }
});

test('shared plugins: one that Claude Code keeps off is installed only when chosen by its own name', { skip: noPwsh }, () => {
  const layout = newPluginHome('kept-off');
  const inventory = "$Inventory = [ordered]@{ plugins = @([ordered]@{ id = 'modern-web-guidance@claude-plugins-official'; enabled = $false }, [ordered]@{ id = 'playground@claude-plugins-official' }) }";
  const pick = chosen => `$Selection = [ordered]@{ chosen = @(${chosen.map(quotePwsh).join(', ')}); optional = @('modern-web-guidance', 'playground') }`;
  const grouped = runShared(layout, [inventory, pick(['claude-web']), "Install-SharedPlugin 'codex' 'add'"]);
  assert.match(grouped, /^left out: modern-web-guidance@claude-plugins-official .*-Optional modern-web-guidance/m);
  assert.doesNotMatch(grouped, /plugin add modern-web-guidance/);
  assert.ok(calls(layout).includes('codex plugin add playground@claude-plugins-official'), grouped);
  assert.ok(!calls(layout).some(call => call.includes('modern-web-guidance')), grouped);
  const named = runShared(layout, [inventory, pick(['claude-web', 'modern-web-guidance']), "Install-SharedPlugin 'codex' 'add'"]);
  assert.doesNotMatch(named, /^left out:/m);
  assert.ok(calls(layout).includes('codex plugin add modern-web-guidance@claude-plugins-official'), named);
});

test('install codex,copilot: a group does not install a plugin that Claude Code keeps off, its own name does (dry run)', { skip: noPwsh }, () => {
  const layout = newPluginHome('dry-run-kept-off');
  for (const clients of ['codex,copilot', 'claude,codex']) {
    const base = ['-Clients', clients, '-SkipToolkit', '-SkipApp', '-DryRun'];
    const group = runInstall(layout, [...base, '-Optional', 'gamedev'], { keepSteps: true });
    assert.equal(group.status, 0, group.output);
    assert.match(group.output, /^left out: unity@claude-plugins-official/m);
    assert.doesNotMatch(group.output, /codex plugin add unity@|copilot plugin install unity@/);
    const named = runInstall(layout, [...base, '-Optional', 'unity'], { keepSteps: true });
    assert.equal(named.status, 0, named.output);
    assert.match(named.output, /^dry-run: codex plugin add unity@claude-plugins-official/m);
  }
  assert.deepEqual(calls(layout), []);
});

test('shared plugins: what copilot settings.json already names is not installed again', { skip: noPwsh }, () => {
  const layout = newPluginHome('present');
  writeJson(path.join(layout.copilot, 'settings.json'), {
    enabledPlugins: { 'playground@claude-plugins-official': false },
    extraKnownMarketplaces: { 'claude-plugins-official': {} },
  });
  const output = runShared(layout, [...choose(['playground']), "Install-SharedPlugin 'copilot' 'install'"]);
  assert.deepEqual(calls(layout), [], output);
  assert.match(output, /^present: playground@claude-plugins-official/m);
});

test('shared plugins: a missing program is a manual step with both commands; nothing chosen does nothing', { skip: noPwsh }, () => {
  const layout = newPluginHome('missing');
  const output = runShared(layout, ["$env:PATH = ''", ...choose(['playground']), "Install-SharedPlugin 'codex' 'add'"]);
  assert.match(output, /^step: install codex, .*`codex plugin marketplace add anthropics\/claude-plugins-official`.*`codex plugin add playground@claude-plugins-official`/m);
  assert.doesNotMatch(output, /^issue:/m);
  assert.doesNotMatch(runShared(layout, [...choose([]), "Install-SharedPlugin 'codex' 'add'"]), /plugin/);
});

test('shared plugins: AGENTS_INSTALL_TEST=1 runs nothing', { skip: noPwsh }, () => {
  const layout = newPluginHome('test-flag');
  runShared(layout, [...choose(['playground']), "try { Install-SharedPlugin 'codex' 'add' } catch { $Issues.Add($_.Exception.Message) }"], '1');
  assert.deepEqual(calls(layout), []);
});

test('shared plugins: removing the set-up names the plugins it installed as a manual step', { skip: noPwsh }, () => {
  const layout = newPluginHome('removal');
  runShared(layout, [...choose(['playground']), "Install-SharedPlugin 'copilot' 'install'"]);
  const output = runShared(layout, ["Add-SharedPluginRemovalStep 'copilot' 'use copilot plugin uninstall'", "Add-SharedPluginRemovalStep 'codex' 'x'"]);
  assert.match(output, /^step: copilot: .*playground@claude-plugins-official.*use copilot plugin uninstall/m);
  assert.doesNotMatch(output, /^step: codex/m);
});

test('shared plugins: the items are Claude\'s list without the ones covered otherwise, all optional, and the menu says what they cost', { skip: noPwsh }, () => {
  const layout = newPluginHome('items');
  const output = runShared(layout, [
    "$Inventory = [ordered]@{ groups = @(); tools = @() }",
    'Add-SharedPluginItem',
    '$Inventory.plugins | ForEach-Object { "item: $($_.id) $($_.tier)" }',
    '$Inventory.groups | ForEach-Object { "group: $($_.id) $($_.title)" }',
    'function Read-Host($Prompt) { Write-Host "prompt: $Prompt"; return "" }',
    '$null = Read-OptionalPick $Inventory @()',
  ]);
  assert.match(output, /^item: feature-dev@claude-plugins-official optional/m);
  assert.doesNotMatch(output, /^item: (github|microsoft-docs|playwright|skill-creator|plugin-dev)@/m);
  assert.doesNotMatch(output, /^item: .* essential/m);
  assert.match(output, /^group: claude-web Plugins: web design/m);
  assert.match(output, /skill descriptions/);
});

test('install codex,copilot: only chosen plugins, none with -SkipPlugins or by default (dry run)', { skip: noPwsh }, () => {
  const layout = newPluginHome('dry-run');
  const base = ['-Clients', 'codex,copilot', '-SkipToolkit', '-SkipApp', '-DryRun'];
  const chosen = runInstall(layout, [...base, '-Optional', 'playground'], { keepSteps: true });
  assert.equal(chosen.status, 0, chosen.output);
  assert.match(chosen.output, /^dry-run: codex plugin add playground@claude-plugins-official/m);
  assert.match(chosen.output, /^dry-run: copilot plugin install playground@claude-plugins-official/m);
  assert.doesNotMatch(chosen.output, /feature-dev@/);
  for (const extra of [['-Set', 'Essentials'], ['-Optional', 'playground', '-SkipPlugins']]) {
    const result = runInstall(layout, [...base, ...extra], { keepSteps: true });
    assert.equal(result.status, 0, result.output);
    // Copilot's own hooks plugin (the guards) is no optional plugin: it is registered in every run
    const optionalOnly = result.output.replace(/^.*(desktop-app|tailor-agents-hooks).*$/gm, '');
    assert.doesNotMatch(optionalOnly, /plugin (marketplace|add|install)/);
  }
  assert.deepEqual(calls(layout), []);
});
