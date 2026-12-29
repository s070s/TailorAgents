// install.ps1 on a PC set up before the repo was renamed from OptimizeAgentsForPc to TailorAgents (2026-12-20), against
// scratch homes: the data folder %LOCALAPPDATA%\OptimizeAgentsForPc moves to TailorAgents (a dry run moves nothing),
// Codex's config.toml and AGENTS.md blocks with the former marker names are rewritten as one block with the current
// names, and Copilot's former hook file goes (backed up), so no guard runs twice. A former install is made by
// installing and then giving the results their former names.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, SYNC, newHome, newScratchRoot, noPwsh, removeScratchRoot, runInstall, runPwsh, scratchEnv } from './helpers.mjs';

const FORMER_FOLDER = 'OptimizeAgentsForPc';
const CURRENT_FOLDER = 'TailorAgents';
const UNINSTALL = path.join(REPO_DIR, 'uninstall.ps1');

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

const readText = filePath => fs.readFileSync(filePath, 'utf8');
const install = (layout, client, extraArgs = []) => runInstall(layout, ['-Clients', client, '-Set', 'Essentials', ...extraArgs]);
// The text as an install from before the rename wrote it.
const withFormerNames = text => text.replace(/tailor-agents/g, 'optimize-agents').replace(/TailorAgents/g, FORMER_FOLDER);

test('the data folder of a former install moves to its current name; a dry run only says so', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'data-folder');
  assert.equal(install(layout, 'claude').status, 0);
  const current = path.join(layout.localAppData, CURRENT_FOLDER);
  const former = path.join(layout.localAppData, FORMER_FOLDER);
  fs.renameSync(current, former);
  const selection = readText(path.join(former, 'selection.json'));

  const dryRun = install(layout, 'claude', ['-DryRun']);
  assert.equal(dryRun.status, 0, dryRun.output);
  assert.match(dryRun.output, /would move: .*OptimizeAgentsForPc -> .*TailorAgents/);
  assert.ok(fs.existsSync(former) && !fs.existsSync(current), 'a dry run moves nothing');

  const result = install(layout, 'claude');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /moved: .*OptimizeAgentsForPc -> .*TailorAgents/);
  assert.ok(!fs.existsSync(former), 'the former folder is gone');
  assert.equal(readText(path.join(current, 'selection.json')), selection, 'its files came along');
  assert.ok(fs.existsSync(path.join(current, 'clients.json')));
});

test('with both data folders present the current one is used and the former stays, with a line saying so', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'both-folders');
  assert.equal(install(layout, 'claude').status, 0);
  const former = path.join(layout.localAppData, FORMER_FOLDER);
  fs.mkdirSync(former);
  fs.writeFileSync(path.join(former, 'selection.json'), '{}\n');
  const result = install(layout, 'claude');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /kept: .*OptimizeAgentsForPc/);
  assert.equal(readText(path.join(former, 'selection.json')), '{}\n');
});

test('Codex blocks with the former marker names become one block with the current names; the PC\'s own text stays', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'codex-markers');
  assert.equal(install(layout, 'codex').status, 0);
  const configPath = path.join(layout.codex, 'config.toml');
  const agentsPath = path.join(layout.codex, 'AGENTS.md');
  const currentConfig = readText(configPath);
  const currentAgents = readText(agentsPath);
  fs.writeFileSync(configPath, `model = "mine"\n\n${withFormerNames(currentConfig)}`);
  fs.writeFileSync(agentsPath, `${withFormerNames(currentAgents)}\n# My own notes\n`);

  const result = install(layout, 'codex');
  assert.equal(result.status, 0, result.output);
  const config = readText(configPath);
  const agents = readText(agentsPath);
  for (const [name, text] of [['config.toml', config], ['AGENTS.md', agents]]) {
    assert.doesNotMatch(text, /optimize-agents|OptimizeAgentsForPc/, `${name}: no former name left`);
    assert.equal(text.match(/>>> tailor-agents/g).length, 1, `${name}: one block`);
  }
  assert.ok(config.startsWith('model = "mine"\n'), 'the PC\'s own key stays');
  assert.equal(agents, `${currentAgents}\n# My own notes\n`, 'the block as a fresh install writes it, the PC\'s text after it');
});

test('Copilot\'s former hook file goes (backed up) when the current one is written', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'copilot-hook');
  assert.equal(install(layout, 'copilot').status, 0);
  const hooks = path.join(layout.copilot, 'hooks');
  fs.copyFileSync(path.join(hooks, 'tailor-agents.json'), path.join(hooks, 'optimize-agents.json'));

  const dryRun = install(layout, 'copilot', ['-DryRun']);
  assert.equal(dryRun.status, 0, dryRun.output);
  assert.ok(fs.existsSync(path.join(hooks, 'optimize-agents.json')), 'a dry run removes nothing');

  const result = install(layout, 'copilot');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /removed \(backed up\): hooks\/optimize-agents\.json/);
  const names = fs.readdirSync(hooks);
  assert.ok(names.includes('tailor-agents.json'));
  assert.ok(!names.includes('optimize-agents.json'), 'Copilot would run the guards twice');
  assert.ok(names.some(name => name.startsWith('optimize-agents.json.bak-')), 'the former file is kept as a backup');
});

const uninstall = (layout, client, extraArgs = []) => runPwsh(['-File', UNINSTALL, '-Clients', client, '-Parts', 'setup', ...extraArgs],
  scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(layout.home, 'trash') }));

// sync.ps1 into a scratch repo, so this repo is never written.
function sync(layout, extraArgs = []) {
  const repoDir = path.join(layout.home, 'repo');
  fs.mkdirSync(path.join(repoDir, 'clients', 'claude', 'files'), { recursive: true });
  return runPwsh(['-File', SYNC, '-Client', 'claude', '-RepoDir', repoDir, ...extraArgs], scratchEnv(layout));
}

// A set-up of Claude Code whose data folder still has its former name.
function formerDataFolder(name) {
  const layout = newHome(scratchRoot, name);
  assert.equal(install(layout, 'claude').status, 0);
  const current = path.join(layout.localAppData, CURRENT_FOLDER);
  const former = path.join(layout.localAppData, FORMER_FOLDER);
  fs.renameSync(current, former);
  return { layout, current, former };
}

test('uninstall takes Copilot\'s former hook file with the set-up (R4-DIFF1-04)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'uninstall-copilot-hook');
  assert.equal(install(layout, 'copilot').status, 0);
  const hooks = path.join(layout.copilot, 'hooks');
  fs.renameSync(path.join(hooks, 'tailor-agents.json'), path.join(hooks, 'optimize-agents.json'));
  const result = uninstall(layout, 'copilot');
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(path.join(hooks, 'optimize-agents.json')), result.output);
  assert.ok(!fs.existsSync(path.join(hooks, 'copilot-adapter.mjs')), result.output);
  assert.doesNotMatch(result.output, /kept \(a kept config value names it\)/);
});

test('uninstall takes Codex blocks with the former marker names out and leaves the PC\'s own text (R4-DIFF5-06)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'uninstall-codex-markers');
  assert.equal(install(layout, 'codex').status, 0);
  const configPath = path.join(layout.codex, 'config.toml');
  const agentsPath = path.join(layout.codex, 'AGENTS.md');
  fs.writeFileSync(configPath, `model = "mine"\n\n${withFormerNames(readText(configPath))}`);
  // the marker lines only: the start line holds a hash of the block's text, which a former install took over its own
  fs.writeFileSync(agentsPath, `${readText(agentsPath).replace(/(<!-- (?:>>>|<<<) )tailor-agents/g, '$1optimize-agents')}\n# My own notes\n`);
  const result = uninstall(layout, 'codex');
  assert.equal(result.status, 0, result.output);
  for (const file of [configPath, agentsPath]) assert.doesNotMatch(readText(file), />>> (optimize|tailor)-agents/, file);
  assert.match(readText(configPath), /^model = "mine"$/m);
  assert.match(readText(agentsPath), /^# My own notes$/m);
});

test('uninstall and sync dry runs read the former data folder and move nothing (R4-DIFF5-06)', { skip: noPwsh }, () => {
  const { layout, current, former } = formerDataFolder('dry-runs-former');
  for (const result of [uninstall(layout, 'claude', ['-DryRun']), sync(layout, ['-DryRun'])]) {
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /would move: .*OptimizeAgentsForPc -> .*TailorAgents/);
    assert.ok(fs.existsSync(former) && !fs.existsSync(current), 'a dry run moves nothing');
  }
});

test('sync moves the former data folder to its current name (R4-DIFF5-06)', { skip: noPwsh }, () => {
  const { layout, current, former } = formerDataFolder('sync-former');
  const result = sync(layout);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /moved: .*OptimizeAgentsForPc -> .*TailorAgents/);
  assert.ok(!fs.existsSync(former));
  assert.ok(fs.existsSync(path.join(current, 'selection.json')));
});
