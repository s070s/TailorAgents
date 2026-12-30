// uninstall.ps1 against scratch homes: install.ps1 first, then the uninstall of some parts. Removed paths go to a scratch
// trash folder (AGENTS_UNINSTALL_TRASH_DIR) instead of the Recycle Bin; AGENTS_TEST_INSTALLED_PACKAGES and
// AGENTS_TEST_RUNNING_PROCESSES stand in for winget, npm, mise and the running programs. The real home is never read.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseToml } from '../../tools/toml-merge.mjs';
import { PWSH_ARGS, REPO_DIR, fileHashes, installedHashes, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson, writeTree } from './helpers.mjs';

const UNINSTALL = path.join(REPO_DIR, 'uninstall.ps1');
const REMOVE_FUNCTIONS = path.join(REPO_DIR, 'installer', 'remove.ps1');
const OWN_MANIFEST = 'repo-files.json';
const INSTRUCTION_START = '<!-- >>> tailor-agents';

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

function newLayout(name) {
  const layout = newHome(scratchRoot, name);
  return { ...layout, trash: path.join(scratchRoot, `${name}-trash`), clientsFile: path.join(path.dirname(layout.selection), 'clients.json') };
}

function install(layout, clients) {
  const result = runInstall(layout, ['-Clients', clients, '-Set', 'Essentials']);
  assert.equal(result.status, 0, result.output);
}

function uninstall(layout, args, extraEnv = {}) {
  return runPwsh(['-File', UNINSTALL, ...args], scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: layout.trash, ...extraEnv }));
}

const readText = filePath => fs.readFileSync(filePath, 'utf8');
const trashCount = layout => (fs.existsSync(layout.trash) ? fs.readdirSync(layout.trash).length : 0);

test('uninstall of every set-up leaves only the PC\'s own settings, keys and text, and the shared state goes', { skip: noPwsh }, () => {
  const layout = newLayout('own');
  writeJson(path.join(layout.claude, 'settings.json'), { theme: 'dark', env: { MY_VARIABLE: '1' } });
  writeJson(path.join(layout.copilot, 'settings.json'), { theme: 'dark' });
  writeJson(path.join(layout.opencode, 'opencode.json'), { theme: 'system' });
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), 'model = "my-model"\n');
  fs.writeFileSync(path.join(layout.codex, 'AGENTS.md'), 'My own rule.\n');
  install(layout, 'all');
  const syncStatePath = path.join(path.dirname(layout.selection), 'sync-state.json');
  fs.writeFileSync(syncStatePath, '{}\n');

  const result = uninstall(layout, ['-Clients', 'all', '-Parts', 'setup,backups,temp']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /ok: every client's config reads and names no removed file/);
  assert.doesNotMatch(result.output, /kept \(changed on this PC\)/);

  assert.deepEqual(readJson(path.join(layout.claude, 'settings.json')).theme, 'dark');
  assert.deepEqual(readJson(path.join(layout.claude, 'settings.json')).env, { MY_VARIABLE: '1' });
  assert.ok(!('hooks' in readJson(path.join(layout.claude, 'settings.json'))), 'the repo hooks went');
  assert.deepEqual(readJson(path.join(layout.copilot, 'settings.json')), { theme: 'dark' });
  assert.ok(!fs.existsSync(path.join(layout.copilot, 'mcp-config.json')), 'only the repo\'s servers were in it');
  assert.deepEqual(readJson(path.join(layout.opencode, 'opencode.json')), { theme: 'system' });
  assert.deepEqual({ ...parseToml(readText(path.join(layout.codex, 'config.toml'))).data }, { model: 'my-model' });
  assert.equal(readText(path.join(layout.codex, 'AGENTS.md')), 'My own rule.\n');
  assert.ok(!fs.existsSync(path.join(layout.codex, 'hooks.json')), 'only the repo\'s hook group was in it');

  for (const folder of [layout.claude, layout.copilot, layout.opencode, layout.codex, layout.agentsSkills]) {
    assert.ok(!fs.existsSync(path.join(folder, OWN_MANIFEST)), `${folder} has no ${OWN_MANIFEST}`);
    assert.ok(!fs.existsSync(path.join(folder, 'hooks', 'cc')), `${folder} has no guard hooks`);
  }
  for (const client of ['claude', 'copilot', 'opencode', 'codex']) assert.ok(!fs.existsSync(path.join(layout.temp, client)), `temp folder of ${client}`);
  assert.ok(!fs.existsSync(layout.clientsFile) && !fs.existsSync(layout.selection), 'clients.json and selection.json went');
  assert.ok(trashCount(layout) > 0, 'what went is in the trash');
  assert.ok(!fs.existsSync(syncStatePath), 'sync-state.json went');
  assert.ok(!fs.existsSync(path.dirname(layout.selection)), 'the TailorAgents folder went');
});

test('a CLAUDE.md or AGENTS.md from before the install is not put back, and a step names the backup that holds it', { skip: noPwsh }, () => {
  const layout = newLayout('own-rules');
  const ownFiles = [[layout.claude, 'CLAUDE.md', 'claude'], [layout.opencode, 'AGENTS.md', 'opencode']];
  for (const [folder, name] of [...ownFiles, [layout.codex, 'AGENTS.md']]) {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, name), `My own ${name}.\n`);
  }
  install(layout, 'claude,opencode,codex');
  // compared by their long form: a printed path has no 8.3 short name in it
  const realFolder = filePath => fs.realpathSync.native(path.dirname(filePath));
  // the file each step names, by client
  const named = output => Object.fromEntries([...output.replace(/\r/g, '').matchAll(/^- (\w+): the text \S+ held before an install replaced it .* it is in (.+): copy it to /gm)].map(match => [match[1], match[2]]));

  // a dry run makes no backup folder, so it names the backups where they are now, with the backups part too
  for (const parts of ['setup', 'setup,backups']) {
    const dryRun = named(uninstall(layout, ['-Clients', 'claude,opencode,codex', '-Parts', parts, '-DryRun']).output);
    assert.deepEqual(Object.keys(dryRun).sort(), ['claude', 'opencode'], `${parts}: Codex keeps the text in its AGENTS.md`);
    for (const [folder, name, client] of ownFiles) {
      assert.equal(realFolder(dryRun[client]), realFolder(path.join(folder, name)), parts);
      assert.equal(readText(dryRun[client]), `My own ${name}.\n`, parts);
    }
  }

  const result = uninstall(layout, ['-Clients', 'claude,opencode,codex', '-Parts', 'setup,backups']);
  assert.equal(result.status, 0, result.output);
  const steps = named(result.output);
  for (const [folder, name, client] of ownFiles) {
    assert.ok(!fs.existsSync(path.join(folder, name)), `${name} of the repo went`);
    assert.notEqual(realFolder(steps[client]), realFolder(path.join(folder, name)));
    assert.equal(readText(steps[client]), `My own ${name}.\n`, 'the named copy holds the own text');
  }
});

test('a set-up left in an earlier config folder is named by install and by uninstall, and stays', { skip: noPwsh }, () => {
  const layout = newLayout('former-folder');
  install(layout, 'claude');
  const second = { ...layout, claude: path.join(layout.home, '.claude-second') };
  const moved = runInstall(second, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(moved.status, 0, moved.output);
  assert.match(moved.output, /^- claude: a set-up is still in .*\\\.claude \(.*\); this run works on .*\.claude-second.*CLAUDE_CONFIG_DIR/m);
  assert.ok(readJson(layout.clientsFile).clients.claude.roots.some(root => root.endsWith('\\.claude')), 'the guards of the other clients still know it');

  const result = uninstall(second, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^- claude: a set-up is still in .*\\\.claude \(.*\); this run works on .*\.claude-second.*CLAUDE_CONFIG_DIR/m);
  assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), 'the other set-up is not removed unasked');
  assert.ok('claude' in readJson(layout.clientsFile).clients, 'clients.json still knows where it is');
});

test('uninstall of one client\'s set-up leaves the other client as it was and still listed', { skip: noPwsh }, () => {
  const layout = newLayout('one');
  install(layout, 'claude,codex');
  const claudeBefore = fileHashes(layout.claude);
  const skillsBefore = fileHashes(layout.agentsSkills);

  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(path.join(layout.claude, OWN_MANIFEST)));
  assert.ok(fs.existsSync(path.join(layout.codex, OWN_MANIFEST)), 'codex keeps its set-up');
  assert.ok(fs.existsSync(path.join(layout.codex, 'hooks', 'cc', 'pre-bash.js')));
  assert.deepEqual(fileHashes(layout.agentsSkills), skillsBefore, 'the skills codex reads stay');
  assert.deepEqual(Object.keys(readJson(layout.clientsFile).clients), ['codex']);
  assert.ok(fs.existsSync(layout.selection), 'selection.json stays while a set-up does');
  assert.notDeepEqual(fileHashes(layout.claude), claudeBefore);
});

test('a changed file and a changed value stay, are listed, keep repo-files.json; -RemoveChanged then takes them', { skip: noPwsh }, () => {
  const layout = newLayout('changed');
  install(layout, 'claude');
  const changedFile = path.join(layout.claude, 'scripts', 'heavy.mjs');
  fs.appendFileSync(changedFile, '// my change\n');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), model: 'my-own-model' });

  const first = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /kept \(changed on this PC\): scripts\\heavy\.mjs/);
  assert.match(first.output, /kept \(changed on this PC\): .*model/);
  assert.match(first.output, /run uninstall\.ps1 again with -RemoveChanged/);
  assert.ok(fs.existsSync(changedFile));
  assert.equal(readJson(settingsPath).model, 'my-own-model');
  assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), 'repo-files.json stays so the next run finds the kept file');
  assert.ok(!fs.existsSync(path.join(layout.claude, 'hooks', 'cc', 'pre-bash.js')), 'the unchanged files went');

  const second = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup', '-RemoveChanged']);
  assert.equal(second.status, 0, second.output);
  assert.ok(!fs.existsSync(changedFile));
  assert.ok(!fs.existsSync(path.join(layout.claude, OWN_MANIFEST)));
  assert.ok(!fs.existsSync(settingsPath) || !('model' in readJson(settingsPath)));
});

test('-RemoveChanged and the backups part copy hand-edited files, the config with changed values and *.bak-* files into one backup folder first, and print its path', { skip: noPwsh }, () => {
  const layout = newLayout('backup-copy');
  install(layout, 'claude');
  const changedFile = path.join(layout.claude, 'scripts', 'heavy.mjs');
  fs.appendFileSync(changedFile, '// my change\n');
  const changedText = readText(changedFile);
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), model: 'my-own-model' });
  const oldBackup = path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234');
  fs.writeFileSync(oldBackup, '{"old":true}\n');
  const backupParent = path.join(layout.home, 'TailorAgents-backup');

  const dry = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,backups', '-RemoveChanged', '-DryRun']);
  assert.equal(dry.status, 0, dry.output);
  assert.match(dry.output, /^changed on this PC \(backed up before it goes\): scripts\\heavy\.mjs\r?$/m);
  assert.match(dry.output, /^would be backed up: claude\\scripts\\heavy\.mjs\r?$/m);
  assert.match(dry.output, /^would be backed up: claude\\settings\.json\r?$/m);
  assert.match(dry.output, /^would remove \(changed on this PC\): settings\.json: model\r?$/m);
  assert.equal(dry.output.split(/\r?\n/).filter(line => line === '--- settings.json').length, 1, 'a dry run cleans the config once');
  assert.doesNotMatch(dry.output, /kept \(changed on this PC\)/);
  assert.match(dry.output, /^would back up 3 file\(s\) before the uninstall changed or removed them, to: /m);
  assert.ok(!fs.existsSync(backupParent), 'a dry run copies nothing');

  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,backups', '-RemoveChanged']);
  assert.equal(result.status, 0, result.output);
  const runs = fs.readdirSync(backupParent);
  assert.equal(runs.length, 1, 'one folder per run');
  const backupRoot = path.join(backupParent, runs[0]);
  const printed = result.output.split(/\r?\n/).find(line => line.startsWith('backed up 3 file(s) before the uninstall changed or removed them, to: '));
  assert.equal(printed, `backed up 3 file(s) before the uninstall changed or removed them, to: ${backupRoot}`);
  assert.equal(readText(path.join(backupRoot, 'claude', 'scripts', 'heavy.mjs')), changedText);
  assert.equal(readJson(path.join(backupRoot, 'claude', 'settings.json')).model, 'my-own-model');
  assert.equal(readText(path.join(backupRoot, 'claude', 'settings.json.bak-20260101-120000-000-1234')), '{"old":true}\n');
  assert.ok(!fs.existsSync(changedFile) && !fs.existsSync(oldBackup), 'the originals went');
  assert.ok(!fs.existsSync(settingsPath) || !('model' in readJson(settingsPath)), 'the changed value went');
});

test('a hand-edited file, a changed value and a *.bak-* file that cannot be backed up stay, each with an issue naming it', { skip: noPwsh }, () => {
  const layout = newLayout('backup-blocked');
  install(layout, 'claude');
  const changedFile = path.join(layout.claude, 'scripts', 'heavy.mjs');
  fs.appendFileSync(changedFile, '// my change\n');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), model: 'my-own-model' });
  const oldBackup = path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234');
  fs.writeFileSync(oldBackup, '{"old":true}\n');
  // a file where the backup folder must go makes every copy fail
  fs.writeFileSync(path.join(layout.home, 'TailorAgents-backup'), 'not a folder\n');

  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,backups', '-RemoveChanged']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /heavy\.mjs could not be backed up to .*, so it stayed/);
  assert.match(result.output, /settings\.json could not be backed up to .*, so it stayed/);
  assert.match(result.output, /settings\.json\.bak-20260101-120000-000-1234 could not be backed up to .*, so it stayed/);
  assert.ok(fs.existsSync(changedFile), 'the file stays');
  assert.equal(readJson(settingsPath).model, 'my-own-model', 'the changed value stays');
  assert.ok(fs.existsSync(oldBackup), 'the *.bak-* file stays');
  assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), 'repo-files.json stays so a later run finds it');
});

test('Codex: text edited inside the AGENTS.md block stays and is listed; -RemoveChanged backs it up and a changed skill under codex\\skills before they go', { skip: noPwsh }, () => {
  const layout = newLayout('backup-codex');
  install(layout, 'codex');
  const instructionPath = path.join(layout.codex, 'AGENTS.md');
  const instruction = readText(instructionPath);
  const firstLineEnd = instruction.indexOf('\n', instruction.indexOf(INSTRUCTION_START)) + 1;
  fs.writeFileSync(instructionPath, `${instruction.slice(0, firstLineEnd)}My edit inside the block.\n${instruction.slice(firstLineEnd)}`);
  const skillName = fs.readdirSync(layout.agentsSkills).find(name => fs.existsSync(path.join(layout.agentsSkills, name, 'SKILL.md')));
  const skillPath = path.join(layout.agentsSkills, skillName, 'SKILL.md');
  fs.appendFileSync(skillPath, '\nMy skill note.\n');

  const first = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /^kept \(changed on this PC\): AGENTS\.md: managed block\r?$/m);
  assert.match(readText(instructionPath), /My edit inside the block\./);

  const second = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup', '-RemoveChanged']);
  assert.equal(second.status, 0, second.output);
  const backupParent = path.join(layout.home, 'TailorAgents-backup');
  const backupRoot = path.join(backupParent, fs.readdirSync(backupParent)[0]);
  assert.match(readText(path.join(backupRoot, 'codex', 'AGENTS.md')), /My edit inside the block\./);
  assert.match(readText(path.join(backupRoot, 'codex', 'skills', skillName, 'SKILL.md')), /My skill note\./);
  assert.ok(!fs.existsSync(instructionPath) || !readText(instructionPath).includes(INSTRUCTION_START), 'the block went');
  assert.ok(!fs.existsSync(skillPath), 'the changed skill went');
});

test('Codex: a block written from older rules goes, a line added at its end stays and is listed (R4-INCODEX-07)', { skip: noPwsh }, () => {
  const layout = newLayout('codex-block-older');
  // the rules of an older checkout, as the tree the install reads
  const tree = path.join(scratchRoot, 'codex-older-tree');
  const render = spawnSync(process.execPath, [path.join(REPO_DIR, 'tools', 'render.mjs'), 'codex', tree, '--config-dir', layout.codex], { encoding: 'utf8' });
  assert.equal(render.status, 0, render.stderr);
  fs.writeFileSync(path.join(tree, 'AGENTS.md'), '# Older rules\n');
  const installed = runInstall(layout, ['-Clients', 'codex', '-Set', 'Essentials', '-TreeDir', tree]);
  assert.equal(installed.status, 0, installed.output);
  const instructionPath = path.join(layout.codex, 'AGENTS.md');
  const written = readText(instructionPath);
  assert.match(written, /# Older rules/);

  fs.writeFileSync(instructionPath, written.replace('<!-- <<< tailor-agents', 'My line at the end.\n<!-- <<< tailor-agents'));
  const edited = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup', '-DryRun']);
  assert.match(edited.output, /AGENTS\.md: managed block/);
  // the same text with CRLF line ends is no edit
  fs.writeFileSync(instructionPath, written.replace(/\n/g, '\r\n'));
  const same = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup', '-DryRun']);
  assert.doesNotMatch(same.output, /AGENTS\.md: managed block/);
  fs.writeFileSync(instructionPath, written);
  const result = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(instructionPath), 'the block was all it held');
});

test('Codex: an AGENTS.md that is not UTF-8 and holds no block does not stop the uninstall (R4-INCODEX-06)', { skip: noPwsh }, () => {
  const layout = newLayout('codex-not-utf8');
  install(layout, 'codex');
  const instructionPath = path.join(layout.codex, 'AGENTS.md');
  const own = Buffer.from('Regeln f\u00fcr mich\r\n', 'latin1');
  fs.writeFileSync(instructionPath, own);
  const result = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.ok(fs.readFileSync(instructionPath).equals(own));
  assert.ok(!fs.existsSync(path.join(layout.codex, OWN_MANIFEST)), 'the set-up went');
});

test('Codex: an unchanged AGENTS.md block goes without a backup or a kept line', { skip: noPwsh }, () => {
  const layout = newLayout('codex-block-same');
  install(layout, 'codex');
  const result = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /AGENTS\.md: managed block|backed up/);
  const instructionPath = path.join(layout.codex, 'AGENTS.md');
  assert.ok(!fs.existsSync(instructionPath) || !readText(instructionPath).includes(INSTRUCTION_START), 'the block went');
});

test('a Codex agent and a Copilot server the PC changed stay with the files they name; -RemoveChanged takes them', { skip: noPwsh }, () => {
  const layout = newLayout('changed-entries');
  install(layout, 'codex,copilot');
  const configPath = path.join(layout.codex, 'config.toml');
  fs.writeFileSync(configPath, readText(configPath).replace(/(\[agents\.reviewer\]\r?\ndescription = )"[^"\r\n]*"/, '$1"my reviewer"'));
  const mcpPath = path.join(layout.copilot, 'mcp-config.json');
  const mcp = readJson(mcpPath);
  mcp.mcpServers.playwright.args = [...mcp.mcpServers.playwright.args, '--my-flag'];
  writeJson(mcpPath, mcp);

  const first = uninstall(layout, ['-Clients', 'codex,copilot', '-Parts', 'setup']);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /kept \(changed on this PC\): config\.toml: agents\.reviewer/);
  assert.match(first.output, /kept \(a kept config value names it\): .*agents\\reviewer\.toml/);
  assert.match(first.output, /kept \(changed on this PC\): mcp-config\.json: mcpServers\.playwright\.args/);
  assert.match(first.output, /ok: every client's config reads and names no removed file/);
  assert.equal(parseToml(readText(configPath)).data.agents.reviewer.description, 'my reviewer');
  assert.ok(!('searcher' in parseToml(readText(configPath)).data.agents), 'the unchanged agents went');
  assert.ok(fs.existsSync(path.join(layout.codex, 'agents', 'reviewer.toml')), 'the role file the kept agent names stays');
  assert.ok(!fs.existsSync(path.join(layout.codex, 'agents', 'searcher.toml')));
  assert.ok(readJson(mcpPath).mcpServers.playwright.args.includes('--my-flag'));

  const second = uninstall(layout, ['-Clients', 'codex,copilot', '-Parts', 'setup', '-RemoveChanged']);
  assert.equal(second.status, 0, second.output);
  assert.ok(!fs.existsSync(path.join(layout.codex, 'agents', 'reviewer.toml')));
  assert.ok(!fs.existsSync(path.join(layout.codex, OWN_MANIFEST)) && !fs.existsSync(path.join(layout.copilot, OWN_MANIFEST)));
  assert.ok(!fs.existsSync(mcpPath), 'only the repo\'s server was in it');
});

test('a config the uninstall cannot read keeps the set-up files it names, and the run exits 1', { skip: noPwsh }, () => {
  const layout = newLayout('unreadable');
  install(layout, 'claude');
  const settingsPath = path.join(layout.claude, 'settings.json');
  fs.writeFileSync(settingsPath, `// my note\n${readText(settingsPath)}`);
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /settings\.json on this PC is not plain JSON/);
  assert.match(result.output, /claude: its set-up files stayed, because its config could not be cleaned/);
  assert.ok(fs.existsSync(path.join(layout.claude, 'hooks', 'cc', 'pre-bash.js')));
  assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)));
  assert.deepEqual(Object.keys(readJson(layout.clientsFile).clients), ['claude'], 'still listed');
  // the way out the issue names works: without the comment the next run cleans up (R4-SWOWNER-10)
  assert.ok(result.output.includes(`remove the comments or the trailing comma from ${settingsPath}, then run uninstall.ps1 again`), result.output);
  fs.writeFileSync(settingsPath, readText(settingsPath).replace('// my note\n', ''));
  const second = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(second.status, 0, second.output);
  assert.ok(!fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), second.output);
});

// winget, npm, mise and Claude Code delete what they uninstall for good; only files and folders go to the Recycle Bin.
test('no text of the uninstall promises the Recycle Bin for programs, tools and plugins', () => {
  const functions = readText(REMOVE_FUNCTIONS);
  const manual = readText(path.join(REPO_DIR, 'docs', 'MANUAL.md'));
  for (const [name, text] of [['uninstall.ps1', readText(UNINSTALL)], ['installer/remove.ps1', functions], ['docs/MANUAL.md', manual]]) {
    assert.doesNotMatch(text, /(everything|anything) removed (goes to|is in) the \**Recycle Bin/i, name);
  }
  const question = /Read-YesNo '(Go ahead[^']*)'/.exec(functions)[1];
  assert.match(question, /Files and folders go to the Recycle Bin/);
  assert.match(question, /programs, tools and plugins .* only with a new install/);
});

// a program put down by the client's own installer and a release-zip tool do go to the bin (Move-PathToBin)
test('the last line of the uninstall names who uninstalled what is not in the Recycle Bin', () => {
  const lastLine = /Write-Output '(- restart each client [^']*)'/.exec(readText(UNINSTALL))[1];
  assert.match(lastLine, /removed files and folders are in the Recycle Bin; programs, tools and plugins that winget, npm, mise, PowerShell or Claude Code uninstalled are not, and come back only with a new install/);
});

test('values and rules an earlier repo wrote go too: from the record of the install, without one from the retired lists', { skip: noPwsh }, () => {
  const layout = newLayout('older-repo');
  const olderTree = writeTree(path.join(scratchRoot, 'older-repo-tree'), {
    'settings.json': '{ "model": "older-model", "permissions": { "deny": ["Bash(dropped-since *)"] } }\n',
  });
  const older = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', olderTree]);
  assert.equal(older.status, 0, older.output);
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /kept \(changed on this PC\)/);
  const settingsPath = path.join(layout.claude, 'settings.json');
  assert.ok(!fs.existsSync(settingsPath) || !/older-model|dropped-since|"model"/.test(readText(settingsPath)), 'nothing of the repo stays');
  assert.ok(!fs.existsSync(path.join(layout.claude, 'repo-config.json')), 'the record went with the set-up');

  const plain = newLayout('older-repo-no-record');
  install(plain, 'claude');
  fs.rmSync(path.join(plain.claude, 'repo-config.json'));
  const plainPath = path.join(plain.claude, 'settings.json');
  const settings = readJson(plainPath);
  settings.permissions.deny.push('Bash(git stash *)', 'Bash(my-own *)');
  settings.env.BASH_MAX_OUTPUT_LENGTH = '50000';
  settings.env.BASH_DEFAULT_TIMEOUT_MS = '900000';
  writeJson(plainPath, settings);
  const retired = uninstall(plain, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(retired.status, 0, retired.output);
  // the plugins and their marketplaces belong to the toolkit part, so they stay
  const left = readJson(plainPath);
  assert.deepEqual(left.env, { BASH_DEFAULT_TIMEOUT_MS: '900000' });
  assert.deepEqual(left.permissions, { deny: ['Bash(my-own *)'] });
});

test('a key the PC added to a repo MCP server keeps the server, and is listed', { skip: noPwsh }, () => {
  const layout = newLayout('added-key');
  install(layout, 'copilot');
  const mcpPath = path.join(layout.copilot, 'mcp-config.json');
  const mcp = readJson(mcpPath);
  mcp.mcpServers.playwright.timeout = 90;
  writeJson(mcpPath, mcp);
  const result = uninstall(layout, ['-Clients', 'copilot', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /kept \(changed on this PC\): mcp-config\.json: mcpServers\.playwright\.timeout/);
  assert.equal(readJson(mcpPath).mcpServers.playwright.timeout, 90);
});

test('the size check does not follow a folder link: the linked files do not count, and they stay', { skip: noPwsh }, () => {
  const layout = newLayout('linked');
  const target = path.join(layout.home, 'linked-target');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'big.bin'), Buffer.alloc(2 * 1024 * 1024));
  const tempDir = path.join(layout.temp, 'claude');
  fs.mkdirSync(tempDir, { recursive: true });
  fs.symlinkSync(target, path.join(tempDir, 'link'), 'junction');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '1' });
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(tempDir), 'the folder went');
  assert.ok(fs.existsSync(path.join(target, 'big.bin')), 'the link\'s target stays');
});

test('a dry run names what the Recycle Bin would refuse', { skip: noPwsh }, () => {
  const layout = newLayout('dry-too-big');
  const tempFile = path.join(layout.temp, 'claude', 'big.bin');
  fs.mkdirSync(path.dirname(tempFile), { recursive: true });
  fs.writeFileSync(tempFile, Buffer.alloc(2 * 1024 * 1024));
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp', '-DryRun'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '1' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^would stay: .* is larger than the Recycle Bin \(2 MB > 1 MB\)/m);
  assert.doesNotMatch(result.output, /^would remove: claude\r?$/m);
});

test('an empty set-up folder that is in use stays and is named; the client still goes and the backups part runs', { skip: noPwsh }, async () => {
  const layout = newLayout('held-folder');
  install(layout, 'claude');
  const held = path.join(layout.claude, 'skills', 'audit');
  const backup = path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234');
  fs.writeFileSync(backup, '{}\n');
  const holder = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: held, stdio: 'ignore' });
  try {
    const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,backups']);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /^kept: .*skills\\audit \(the empty folder is in use/m);
    assert.ok(fs.existsSync(held));
    assert.ok(!fs.existsSync(backup), 'the backups part ran');
    assert.ok(!fs.existsSync(layout.clientsFile), 'the only client left clients.json');
  } finally {
    const exited = new Promise(resolve => holder.once('exit', resolve));
    holder.kill();
    await exited;
  }
});

test('a set-up file that cannot be removed keeps the records, and the next run takes the rest', { skip: noPwsh }, async () => {
  const layout = newLayout('stuck-file');
  install(layout, 'claude');
  const stuck = path.join(layout.claude, 'scripts', 'heavy.mjs');
  // pwsh opens without delete sharing, which Node cannot
  const holder = spawn('pwsh', [...PWSH_ARGS, '-Command', `$file = [IO.File]::Open(${quotePwsh(stuck)}, 'Open', 'Read', 'Read'); 'held'; Start-Sleep -Seconds 600`], { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    await new Promise(resolve => holder.stdout.once('data', resolve));
    const first = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
    assert.equal(first.status, 1, first.output);
    assert.ok(fs.existsSync(stuck));
    assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), 'repo-files.json stays');
    assert.ok('claude' in readJson(layout.clientsFile).clients, 'clients.json still lists the client');
  } finally {
    const exited = new Promise(resolve => holder.once('exit', resolve));
    holder.kill();
    await exited;
  }
  const second = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(second.status, 0, second.output);
  assert.ok(!fs.existsSync(stuck) && !fs.existsSync(path.join(layout.claude, OWN_MANIFEST)));
});

test('toolkit: a mise tool is unused by its name, without the version line', { skip: noPwsh }, () => {
  const result = uninstall(newLayout('mise-name'), ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'node', '-DryRun'], { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^dry-run: mise unuse -g node\r?$/m);
});

test('toolkit: -Parts all with a kept program leaves the toolkit out; a kept tool takes the others the set-up owns', { skip: noPwsh }, () => {
  const layout = newLayout('keep-program');
  writeJson(layout.selection, { chosen: ['hyperfine', 'fd'], optional: ['hyperfine', 'fd'], installed: ['hyperfine', 'fd'] });
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Anthropic.Claude,sharkdp.hyperfine,sharkdp.fd' };
  const program = uninstall(layout, ['-Clients', 'claude', '-Parts', 'all', '-Keep', 'claude-desktop', '-DryRun'], packages);
  assert.equal(program.status, 0, program.output);
  assert.match(program.output, /toolkit: left out/);
  assert.doesNotMatch(program.output, /in the Recycle Bin|restart each client/, 'a dry run removed nothing (R4-SWOWNER-05)');
  assert.doesNotMatch(program.output, /sharkdp\.hyperfine/);
  const tool = uninstall(layout, ['-Clients', 'claude', '-Parts', 'all', '-Keep', 'fd', '-DryRun'], packages);
  assert.equal(tool.status, 0, tool.output);
  assert.match(tool.output, /dry-run: winget uninstall -e --id sharkdp\.hyperfine /);
});

// An essential or chosen tool may have been on the PC before the set-up: without a record of its install it stays.
test('toolkit: all takes only what the set-up is recorded to have installed; any other tool is named and goes only by name (R5-INST-01)', { skip: noPwsh }, () => {
  const layout = newLayout('owned');
  writeJson(layout.selection, { chosen: ['hyperfine'], optional: ['hyperfine'] });
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Google.Chrome,BurntSushi.ripgrep.MSVC,sharkdp.hyperfine' };
  const run = tools => uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', tools, '-DryRun'], packages);
  const unrecorded = run('all');
  assert.equal(unrecorded.status, 0, unrecorded.output);
  const named = unrecorded.output.match(/^toolkit: not recorded as installed by the set-up.*: ([^:\r\n]+)\r?$/m);
  assert.deepEqual(named?.[1].split(', ').sort(), ['chrome', 'hyperfine', 'ripgrep'], unrecorded.output);
  assert.doesNotMatch(unrecorded.output, /winget uninstall/);
  assert.match(run('chrome').output, /winget uninstall -e --id Google\.Chrome /);
  writeJson(layout.selection, { chosen: [], optional: [], installed: ['chrome'] });
  const recorded = run('all');
  assert.match(recorded.output, /winget uninstall -e --id Google\.Chrome /);
  assert.doesNotMatch(recorded.output, /winget uninstall -e --id BurntSushi/);
});

test('the record of installed tools is added to, and an install keeps it', { skip: noPwsh }, () => {
  const layout = newLayout('installed-record');
  writeJson(layout.selection, { chosen: [], optional: [], installed: ['chrome'] });
  install(layout, 'claude');
  assert.deepEqual(readJson(layout.selection).installed, ['chrome']);
  const result = runRemoveFunctions(layout, [
    `$SelectionPath = ${quotePwsh(layout.selection)}`, `Add-InstalledRecord @('chrome', 'fd')`,
  ]);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(layout.selection).installed, ['chrome', 'fd']);
});

// The record went into the bin with the last set-up, so a later run no longer knew which tools the set-up installed.
test('the record of installed tools outlives the last set-up until its tools are gone (R5-INST-01)', { skip: noPwsh }, () => {
  const layout = newLayout('record-stays');
  const inventoryText = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'inventory.json'));
  const ghidraFolder = path.join(layout.localAppData, 'Programs', 'ghidra', inventoryText.match(/"id": "ghidra"[^\r\n]*?"folder": "([^"]+)"/)[1]);
  fs.mkdirSync(ghidraFolder, { recursive: true });
  install(layout, 'claude');
  writeJson(layout.selection, { ...readJson(layout.selection), installed: ['ghidra'] });
  const setupOnly = uninstall(layout, ['-Clients', 'all', '-Parts', 'setup,backups,temp']);
  assert.equal(setupOnly.status, 0, setupOnly.output);
  assert.match(setupOnly.output, /^kept: .*selection\.json .*which tools the set-up installed: ghidra/m);
  assert.deepEqual(readJson(layout.selection), { installed: ['ghidra'] });
  assert.ok(!fs.existsSync(layout.clientsFile), 'clients.json went');
  const tools = uninstall(layout, ['-Clients', 'all', '-Parts', 'toolkit', '-Tools', 'all']);
  assert.equal(tools.status, 0, tools.output);
  assert.ok(!fs.existsSync(ghidraFolder), tools.output);
  assert.ok(!fs.existsSync(path.dirname(layout.selection)), 'the empty record and its folder went');
});

test('a selection.json that holds only the record of installed tools is no earlier choice (R5-INST-01)', { skip: noPwsh }, () => {
  const layout = newLayout('record-only');
  const foundWith = document => {
    writeJson(layout.selection, document);
    return runRemoveFunctions(layout, [`$previous = Read-PreviousSelection ${quotePwsh(layout.selection)} ([ordered]@{})`, '"found=$($null -ne $previous)"']).output;
  };
  assert.match(foundWith({ installed: ['fd'] }), /^found=False\r?$/m);
  assert.match(foundWith({ installed: ['fd'], toolVersions: {} }), /^found=True\r?$/m);
});

test('toolkit: a removed tool leaves its groups, the clients\' rules and pc-profile.json', { skip: noPwsh }, () => {
  const layout = newLayout('removed-from-rules');
  install(layout, 'claude');
  const inventoryText = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'inventory.json'));
  const ghidraFolder = inventoryText.match(/"id": "ghidra"[^\r\n]*?"folder": "([^"]+)"/)[1];
  fs.mkdirSync(path.join(layout.localAppData, 'Programs', 'ghidra', ghidraFolder), { recursive: true });
  writeJson(layout.selection, { chosen: ['reverse-engineering'], optional: ['ghidra'] });
  const profilePath = path.join(layout.claude, 'pc-profile.json');
  writeJson(profilePath, { ...readJson(profilePath), selection: { chosen: ['reverse-engineering'], optional: ['ghidra'] } });
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ghidra']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(layout.selection).chosen, ['reverse-engineering:-ghidra']);
  assert.deepEqual(readJson(profilePath).selection.chosen, ['reverse-engineering:-ghidra']);
  assert.deepEqual(readJson(profilePath).selection.optional, []);
  assert.match(readText(path.join(layout.claude, 'rules', 'machine.md')), /reverse-engineering \(without ghidra\)/);
});

test('a chosen group leaves out a removed member, keeping what it already leaves out', { skip: noPwsh }, () => {
  const result = runRemoveFunctions(newLayout('group-without'), [
    "function Get-PluginName([string]$Id) { $Id.Split('@')[0] }",
    "function Get-GroupMember($Inventory, [string]$GroupId) { @($Inventory['tools'] | Where-Object { $GroupId -in $_['groups'] }) }",
    "$inventory = @{ groups = @(@{ id = 'mine' }); tools = @(@{ id = 'bat'; groups = @('mine') }, @{ id = 'delta'; groups = @('mine') }) }",
    "(Get-ChosenWithout $inventory @('mine', 'hyperfine') @('bat', 'hyperfine')) -join ','",
    "(Get-ChosenWithout $inventory @('mine:-delta') @('bat')) -join ','",
  ]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^mine:-bat\r?$/m);
  assert.match(result.output, /^mine:-delta:-bat\r?$/m);
});

test('toolkit: delta and gh take their git settings along; a value the owner changed stays', { skip: noPwsh }, () => {
  const layout = newLayout('git-settings');
  const gitConfig = path.join(layout.home, '.gitconfig');
  const written = ['[core]', '\tpager = delta', '[interactive]', '\tdiffFilter = my-own-filter', '[delta]', '\tnavigate = true',
    '[credential "https://github.com"]', '\thelper = ', '\thelper = !\'C:/gh/gh.exe\' auth git-credential', ''].join('\n');
  fs.writeFileSync(gitConfig, written);
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'delta,gh', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'dandavison.delta,GitHub.cli', GIT_CONFIG_GLOBAL: gitConfig });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /would remove: git config --global core\.pager/);
  assert.match(result.output, /would remove: git config --global delta\.navigate/);
  assert.doesNotMatch(result.output, /would remove: git config --global interactive/);
  assert.match(result.output, /would remove: git config --global credential\.https:\/\/github\.com\.helper/);
  assert.equal(readText(gitConfig), written, 'a dry run writes nothing');
  const real = runRemoveFunctions(layout, [`$env:GIT_CONFIG_GLOBAL = ${quotePwsh(gitConfig)}`, "Clear-GitToolSetting 'delta'", "Clear-GitToolSetting 'gh'"]);
  assert.equal(real.status, 0, real.output);
  const after = readText(gitConfig);
  assert.doesNotMatch(after, /pager|navigate|git-credential|helper/);
  assert.match(after, /diffFilter = my-own-filter/);
  const setup = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'scripts', 'setup.ps1'));
  for (const [key, value] of [['core.pager', 'delta'], ['interactive.diffFilter', 'delta --color-only'], ['delta.navigate', 'true']]) {
    assert.match(setup, new RegExp(`'${key.replace('.', '\\.')}'\\s+= '${value}'`), 'the values setup.ps1 writes');
  }
});

test('own values and deny rules from before the first install stay, and a replaced value is named', { skip: noPwsh }, () => {
  const layout = newLayout('before-values');
  const settingsPath = path.join(layout.claude, 'settings.json');
  // one rule the repo also has and one the install drops as a former repo rule
  writeJson(settingsPath, { model: 'opus', permissions: { deny: ['Read(//**/.env)', 'Read(**/.env)'] } });
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(settingsPath).permissions.deny, ['Read(//**/.env)', 'Read(**/.env)']);
  assert.match(result.output, /^- claude: settings\.json: the install replaced .*model \(was "opus"\)/m);
});

// The first install left the config alone (it had comments), so the second one is the first to change it; what the PC
// had was recorded only in a first install, and an own value equal to the repo's went with the set-up.
test('what a config held is recorded by the first install that can merge it, also when an earlier one could not (R5-INST-05)', { skip: noPwsh }, () => {
  const layout = newLayout('before-late');
  const settingsPath = path.join(layout.claude, 'settings.json');
  const own = { model: 'opus', permissions: { deny: ['Read(//**/.env)', 'Read(**/.env)'] } };
  fs.mkdirSync(layout.claude, { recursive: true });
  fs.writeFileSync(settingsPath, `// mine\n${JSON.stringify(own)}\n`);
  const refused = runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials']);
  assert.equal(refused.status, 1, refused.output);
  writeJson(settingsPath, own);
  install(layout, 'claude');
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(settingsPath).permissions.deny, own.permissions.deny);
  assert.match(result.output, /^- claude: settings\.json: the install replaced .*model \(was "opus"\)/m);
});

// The shell went while it named this PC's Git Bash, also one the PC had chosen itself, and a looser rule the repo's
// stricter one replaced was gone without a word.
test('uninstall opencode keeps the PC\'s own Git Bash shell and names the rules the install replaced (R5-INST-08)', { skip: noPwsh }, () => {
  const plain = newLayout('opencode-plain');
  install(plain, 'opencode');
  const { shell, permissions } = readJson(path.join(plain.opencode, 'opencode.json'));
  assert.ok(shell, 'this PC has Git Bash');
  const asking = permissions.find(rule => rule.effect === 'ask');
  const plainRun = uninstall(plain, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.equal(plainRun.status, 0, plainRun.output);
  assert.ok(!fs.existsSync(path.join(plain.opencode, 'opencode.json')), 'the shell the install set went with the rest');

  const layout = newLayout('opencode-own-shell');
  const configPath = path.join(layout.opencode, 'opencode.json');
  writeJson(configPath, { shell, permissions: [{ ...asking, effect: 'allow' }, { action: 'my_tool', resource: '*', effect: 'deny' }] });
  install(layout, 'opencode');
  const result = uninstall(layout, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(configPath), { shell, permissions: [{ action: 'my_tool', resource: '*', effect: 'deny' }] });
  const step = result.output.split(/\r?\n/).find(line => line.startsWith('- opencode: opencode.json: the install replaced'));
  assert.ok(step?.includes(`permissions ${asking.action} ${asking.resource} (was "allow")`), result.output);
  assert.ok(!step.includes('my_tool'));
});

test('without a record of the values from before, a step names the oldest config backup', { skip: noPwsh }, () => {
  const layout = newLayout('before-unknown');
  writeJson(path.join(layout.claude, 'settings.json'), { theme: 'dark' });
  install(layout, 'claude');
  fs.rmSync(path.join(layout.claude, 'repo-config.json'));
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^- claude: .*settings\.json as it was before .* is in .*settings\.json\.bak-/m);
});

test('an old config copy the bin cannot take goes to the backup folder, and the config counts as cleaned', { skip: noPwsh }, () => {
  const layout = newLayout('old-copy');
  writeJson(path.join(layout.claude, 'settings.json'), { theme: 'dark' });
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '0' });
  assert.equal(result.status, 1, result.output);
  assert.doesNotMatch(result.output, /could not be cleaned/);
  assert.deepEqual(fs.readdirSync(layout.claude).filter(name => name.includes('.before-uninstall-')), []);
  const backupParent = path.join(layout.home, 'TailorAgents-backup');
  const saved = fs.readdirSync(backupParent, { recursive: true }).filter(name => String(name).includes('.before-uninstall-'));
  assert.equal(saved.length, 1, result.output);
});

test('a set-up of which only changed values are left does not hold back the tools it needed', { skip: noPwsh }, () => {
  const layout = newLayout('leftover-setup');
  install(layout, 'claude');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), model: 'my-own-model' });
  const first = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(first.status, 0, first.output);
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ripgrep', '-DryRun'], { AGENTS_TEST_INSTALLED_PACKAGES: 'BurntSushi.ripgrep.MSVC' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /dry-run: winget uninstall -e --id BurntSushi\.ripgrep\.MSVC /);
  assert.doesNotMatch(result.output, /stays: ripgrep/);
});

test('only the set-up\'s own unindented profile lines go; the owner\'s form of a hook stays and is named', { skip: noPwsh }, () => {
  const layout = newLayout('profile-block');
  const bashrc = path.join(layout.home, '.bashrc');
  const block = ['if command -v mise; then', '  eval "$(mise activate bash)"', 'fi', 'export A=1; eval "$(mise activate bash)"', ''].join('\n');
  fs.writeFileSync(bashrc, `${block}if command -v mise >/dev/null; then eval "$(mise activate bash)"; fi\n`);
  const result = runRemoveFunctions(layout, [
    '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    `Clear-ProfileLine ${quotePwsh(bashrc)} 'mise activate bash'`, '$ManualSteps',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.equal(readText(bashrc), block);
  assert.match(result.output, /\.bashrc.*eval "\$\(mise activate bash\)"/);
});

test('a profile saved as Unicode keeps its encoding when the set-up\'s line goes, and one in an unknown encoding is left alone and named', { skip: noPwsh }, () => {
  const layout = newLayout('profile-encoding');
  const setupLine = 'if command -v mise >/dev/null; then eval "$(mise activate bash)"; fi\n';
  const unicodeProfile = path.join(layout.home, 'unicode-profile');
  const latinProfile = path.join(layout.home, 'latin-profile');
  fs.writeFileSync(unicodeProfile, `\uFEFF# é\n${setupLine}`, 'utf16le');
  const latinBytes = Buffer.from(`# é\n${setupLine}`, 'latin1');
  fs.writeFileSync(latinProfile, latinBytes);
  const result = runRemoveFunctions(layout, [
    '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    ...[unicodeProfile, latinProfile].map(profile => `Clear-ProfileLine ${quotePwsh(profile)} 'mise activate bash'`), '$ManualSteps',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(unicodeProfile, 'utf16le'), '\uFEFF# é\n');
  assert.deepEqual(fs.readFileSync(latinProfile), latinBytes);
  assert.match(result.output, /latin-profile.*is not saved as UTF-8/);
});

test('a broken record stops the set-up before its config, and a broken clients.json is an issue, not a stop', { skip: noPwsh }, () => {
  const layout = newLayout('broken-records');
  install(layout, 'claude,codex');
  const recordPath = path.join(layout.claude, OWN_MANIFEST);
  const recordText = readText(recordPath);
  fs.writeFileSync(recordPath, '{');
  const settingsBefore = readText(path.join(layout.claude, 'settings.json'));
  const broken = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(broken.status, 1, broken.output);
  assert.match(broken.output, /issue: .*repo-files\.json cannot be read.*run install\.ps1/);
  assert.equal(readText(path.join(layout.claude, 'settings.json')), settingsBefore);

  fs.writeFileSync(recordPath, recordText);
  fs.writeFileSync(layout.clientsFile, '{');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: .*clients\.json/);
  assert.match(result.output, /--- steps only you can do/);
  assert.equal(readText(layout.clientsFile), '{');
});

test('a set-up elsewhere keeps clients.json; skills left without their config dir are still removed', { skip: noPwsh }, () => {
  const layout = newLayout('elsewhere');
  install(layout, 'codex');
  const unset = { ...layout, codex: path.join(layout.home, '.codex-unset') };
  const elsewhere = uninstall(unset, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(elsewhere.status, 0, elsewhere.output);
  assert.match(elsewhere.output, /^- codex: a set-up is still in .*\.codex /m);
  assert.ok('codex' in readJson(layout.clientsFile).clients, 'clients.json stays and keeps the client');
  assert.ok(fs.existsSync(layout.selection), 'selection.json stays');

  fs.rmSync(layout.codex, { recursive: true, force: true });
  const gone = uninstall(layout, ['-Clients', 'codex', '-Parts', 'setup']);
  assert.equal(gone.status, 0, gone.output);
  assert.ok(!fs.existsSync(path.join(layout.agentsSkills, OWN_MANIFEST)), gone.output);
});

test('toolkit: mise and Node stay while mise cannot list its tools', { skip: noPwsh }, () => {
  const result = uninstall(newLayout('mise-unreadable'), ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'mise,node', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node', AGENTS_TEST_UNREADABLE_SOURCES: 'mise' });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: mise could not list its tools/);
  assert.match(result.output, /stays: mise, needed by .*could not list/);
  assert.match(result.output, /stays: node, needed by .*could not list/);
  assert.doesNotMatch(result.output, /dry-run: /);
});

test('console: a kept name is not in the list, -Tools stands for its tools, and -Tools needs the toolkit part', { skip: noPwsh }, () => {
  const result = runRemoveFunctions(newLayout('console-keep'), [
    ...CONSOLE_STAND_IN,
    '$plans = @(New-TestPlans)', enqueue(['all']),
    "\"kept: $(@(Read-ItemPick @(Get-AppPickItem $plans) $candidates $null @('codex-cli', 'python')) -join ',')\"",
    enqueue(['1']),
    "\"given: $(@(Read-ItemPick @(Get-AppPickItem $plans) $candidates $null @() @('python')) -join ',')\"",
    '$script:prompts',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^kept: claude-desktop,claude-cli,hyperfine\r?$/m);
  assert.match(result.output, /^given: claude-desktop,python\r?$/m);
  assert.doesNotMatch(result.output.split('given: ')[1], /4\. \[keep\] hyperfine/);
  const refused = uninstall(newLayout('tools-without-toolkit'), ['-Clients', 'claude', '-Parts', 'temp', '-Tools', 'ripgrep']);
  assert.notEqual(refused.status, 0);
  assert.match(refused.output, /-Tools goes with the toolkit part/);
});

test('an error in the -RemoveChanged pass cannot reach the next client: the switch is reset in a finally and at the start', () => {
  const setup = readText(UNINSTALL).split('function Uninstall-ClientSetup')[1].split('\nfunction ')[0];
  assert.match(setup, /\$script:RemoveChangedValues = \$false[\s\S]*\$script:RemoveChangedValues = \$true/);
  assert.match(setup, /finally \{[^}]*\$script:RemoveChangedValues = \$false/);
});

test('toolkit: a release-zip tool of an older version is found and goes with its parent folder; other folders stay', { skip: noPwsh }, () => {
  const layout = newLayout('old-release-zip');
  const parent = path.join(layout.localAppData, 'Programs', 'ghidra');
  fs.mkdirSync(path.join(parent, 'ghidra_11.0_PUBLIC'), { recursive: true });
  fs.writeFileSync(path.join(parent, 'ghidra_11.0_PUBLIC', 'ghidraRun.bat'), 'x');
  const args = ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ghidra'];
  const result = uninstall(layout, args);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(parent), result.output);
  fs.mkdirSync(path.join(parent, 'ghidra_11.0_PUBLIC'), { recursive: true });
  fs.mkdirSync(path.join(parent, 'my-scripts'));
  assert.equal(uninstall(layout, args).status, 0);
  assert.deepEqual(fs.readdirSync(parent), ['my-scripts']);
});

test('the backups part removes the folders it empties', { skip: noPwsh }, () => {
  const layout = newLayout('backup-folders');
  install(layout, 'claude');
  const skillFolder = path.join(layout.claude, 'skills', 'audit');
  fs.writeFileSync(path.join(skillFolder, 'SKILL.md.bak-20260101-120000-000-1234'), 'old\n');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,backups']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(skillFolder), result.output);
});

test('uninstall -DryRun lists what would go and writes nothing; a winget program is a dry-run line', { skip: noPwsh }, () => {
  const layout = newLayout('dry');
  install(layout, 'claude,opencode');
  fs.writeFileSync(path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234'), '{}\n');
  const before = installedHashes(layout);
  const tempBefore = fileHashes(layout.temp);

  const result = uninstall(layout, ['-Clients', 'all', '-Parts', 'setup,backups,temp,app', '-DryRun'], { AGENTS_TEST_INSTALLED_PACKAGES: 'Anthropic.Claude,Anomaly.OpenCode.Desktop' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /would remove/);
  assert.match(result.output, /--- check\r?\nskipped in a dry run: nothing changed/);
  assert.match(result.output, /dry-run: winget uninstall -e --id Anthropic\.Claude /);
  assert.match(result.output, /dry-run: winget uninstall -e --id Anomaly\.OpenCode\.Desktop /);
  assert.doesNotMatch(result.output, /are in the Recycle Bin/, 'a dry run removed nothing');
  assert.deepEqual(installedHashes(layout), before);
  assert.deepEqual(fileHashes(layout.temp), tempBefore);
  assert.equal(trashCount(layout), 0);
});

test('a running client is left alone, named, and the run exits 1', { skip: noPwsh }, () => {
  const layout = newLayout('running');
  install(layout, 'claude');
  const before = fileHashes(layout.claude);
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup,temp'], { AGENTS_TEST_RUNNING_PROCESSES: 'claude' });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /claude: it is running \(claude\), so nothing of it was removed/);
  assert.deepEqual(fileHashes(layout.claude), before);
  assert.ok(fs.existsSync(path.join(layout.temp, 'claude')));
});

test('toolkit: a tool a set-up or another tool needs is refused with who needs it; the others go', { skip: noPwsh }, () => {
  const layout = newLayout('toolkit');
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'git,node,mise,hyperfine,pwsh', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'Git.Git,Microsoft.PowerShell,jdx.mise,mise:node,sharkdp.hyperfine' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /stays: git, needed by the set-up of claude/);
  assert.match(result.output, /stays: node, needed by the set-up of claude/);
  assert.match(result.output, /stays: mise, needed by node \(they need it\)/);
  assert.match(result.output, /stays: pwsh, needed by uninstall\.ps1 runs on it/);
  assert.match(result.output, /dry-run: winget uninstall -e --id sharkdp\.hyperfine /);
  assert.doesNotMatch(result.output, /dry-run: winget uninstall -e --id (Git\.Git|jdx\.mise|Microsoft\.PowerShell) /);
});

test('toolkit without a set-up: Node stays for an npm-installed CLI, Git for direnv; a running npm CLI is left alone', { skip: noPwsh }, () => {
  const layout = newLayout('npm-cli');
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Git.Git,direnv.direnv,jdx.mise,mise:node,npm:@openai/codex' };
  const tools = uninstall(layout, ['-Clients', 'codex', '-Parts', 'toolkit', '-Tools', 'node,git', '-DryRun'], packages);
  assert.equal(tools.status, 0, tools.output);
  assert.match(tools.output, /stays: node, needed by Codex CLI \(installed with npm\)/);
  assert.match(tools.output, /stays: git, needed by direnv \(they need it\)/);

  const running = uninstall(layout, ['-Clients', 'codex', '-Parts', 'cli', '-DryRun'], { ...packages, AGENTS_TEST_RUNNING_PROCESSES: 'npm:@openai/codex' });
  assert.equal(running.status, 1, running.output);
  assert.match(running.output, /codex: it is running \(node \(@openai\/codex\)\)/);
  assert.doesNotMatch(running.output, /npm uninstall/);
});

test('toolkit: a removed tool\'s profile line goes (dry run), and a real removal in a test is refused per tool, not for the whole run', { skip: noPwsh }, () => {
  const layout = newLayout('toolkit-real');
  install(layout, 'claude');
  const bashrc = path.join(layout.home, '.bashrc');
  fs.writeFileSync(bashrc, 'export A=1\neval "$(direnv hook bash)"\n');
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'direnv.direnv,sharkdp.hyperfine' };
  const dry = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'direnv', '-DryRun'], packages);
  assert.equal(dry.status, 0, dry.output);
  assert.match(dry.output, /\.bashrc \(the direnv hook bash line\)/);
  assert.equal(readText(bashrc), 'export A=1\neval "$(direnv hook bash)"\n', 'a dry run writes nothing');

  const real = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'hyperfine,direnv'], packages);
  assert.equal(real.status, 1, real.output);
  assert.match(real.output, /issue: toolkit: hyperfine stayed: AGENTS_INSTALL_TEST=1/);
  assert.match(real.output, /issue: toolkit: direnv stayed: AGENTS_INSTALL_TEST=1/);
  assert.match(real.output, /--- check/, 'the run goes on to the check');
  assert.equal(readText(bashrc), 'export A=1\neval "$(direnv hook bash)"\n', 'a tool that stayed keeps its profile line');
});

// Runs statements after dot-sourcing installer/common.ps1, installer/remove.ps1 and the toolkit's shared.ps1, as
// uninstall.ps1 does.
function runRemoveFunctions(layout, statements) {
  const script = [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    `$RepoDir = ${quotePwsh(REPO_DIR)}`, '$DryRun = $false', "$Timestamp = 'test'",
    '$Issues = [System.Collections.Generic.List[string]]::new()',
    `. (Join-Path $RepoDir 'installer\\common.ps1')`, `. (Join-Path $RepoDir 'installer\\remove.ps1')`,
    `. (Join-Path $RepoDir 'core\\skills\\fresh-pc-setup\\scripts\\shared.ps1')`, ...statements,
  ].join('\n');
  return runPwsh(['-Command', script], scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: layout.trash }));
}

test('toolkit: the PATH repair profile line goes with the last hook line, not before, and uses setup.ps1\'s marker', { skip: noPwsh }, () => {
  const setupText = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'scripts', 'setup.ps1'));
  const marker = setupText.match(/^\$PathRepairMarker = '([^']+)'/m)[1];
  assert.ok(readText(UNINSTALL).includes(`$PathRepairMarker = '${marker}'`), 'uninstall.ps1 and setup.ps1 name the same marker');
  const layout = newLayout('path-repair-line');
  const profilePath = path.join(layout.home, 'profile.ps1');
  const repairLine = `$env:Path = 'x' # ${marker}`;
  const miseLine = 'if (Get-Command mise -ErrorAction SilentlyContinue) { mise activate pwsh | Out-String | Invoke-Expression }';
  // setup.ps1's own line: any other form of the hook is the owner's and keeps the repair line
  const direnvLine = setupText.match(/^    direnv = '((?:if \(\(Get-Command direnv)[^\r\n]*)'/m)[1];
  fs.writeFileSync(profilePath, `Set-Alias ll ls\n${repairLine}\n${miseLine}\n${direnvLine}\n`);
  const hookMarkers = "@('mise activate pwsh', 'direnv hook pwsh')";
  const clear = removedMarker => `Clear-PathRepairLine ${quotePwsh(profilePath)} ${quotePwsh(marker)} ${hookMarkers} '${removedMarker}'`;

  const direnvStays = runRemoveFunctions(layout, [clear('mise activate pwsh')]);
  assert.equal(direnvStays.status, 0, direnvStays.output);
  assert.equal(readText(profilePath), `Set-Alias ll ls\n${repairLine}\n${miseLine}\n${direnvLine}\n`, 'direnv still needs the repair line');

  fs.writeFileSync(profilePath, `Set-Alias ll ls\n${repairLine}\n${direnvLine}\n`);
  const lastHook = runRemoveFunctions(layout, [clear('direnv hook pwsh')]);
  assert.equal(lastHook.status, 0, lastHook.output);
  assert.equal(readText(profilePath), `Set-Alias ll ls\n${direnvLine}\n`, 'the repair line goes before its last hook line does');
});

// The console way. A test has no console (Test-InteractiveConsole), so the questions are answered through a stand-in
// Read-Host, and how the run of uninstall.ps1 uses the answers is read from its text.
const CONSOLE_STAND_IN = [
  '$script:answers = [System.Collections.Generic.Queue[string]]::new()', '$script:prompts = ""', '$script:asked = 0',
  'function Read-Host { param($Prompt) $script:asked++; $script:prompts += "$Prompt`n"; $script:answers.Dequeue() }',
  'function New-TestApp($Kind, $Name) { return [ordered]@{ kind = $Kind; name = $Name } }',
  'function New-TestPlan($Client, $Present, $Apps) { return [ordered]@{ client = $Client; present = $Present; apps = @($Apps); chosen = [System.Collections.Generic.List[string]]::new() } }',
  // Codex Desktop is an app of its client that is not on this PC
  `function New-TestPlans {
    New-TestPlan 'claude' ([ordered]@{ setup = 'its set-up'; temp = 'its temp folder'; desktop = 'x'; cli = 'x' }) @((New-TestApp 'desktop' 'Claude desktop app'), (New-TestApp 'cli' 'Claude Code CLI'))
    New-TestPlan 'codex' ([ordered]@{ cli = 'x' }) @((New-TestApp 'desktop' 'Codex Desktop'), (New-TestApp 'cli' 'Codex CLI'))
  }`,
  "$candidates = @([ordered]@{ name = 'hyperfine'; kind = 'winget'; item = [ordered]@{ why = 'benchmarks' } }, [ordered]@{ name = 'python'; kind = 'mise'; item = [ordered]@{} })",
];
const enqueue = answers => answers.map(answer => `$script:answers.Enqueue('${answer}')`).join('; ');

test('console: a number, a name or all in the one list picks what is uninstalled, Enter keeps everything, an unknown answer asks again', { skip: noPwsh }, () => {
  // the list: 1 claude-desktop, 2 claude-cli, 3 codex-cli, 4 hyperfine, 5 python
  const cases = [
    { answers: ['2, hyperfine'], tools: 'hyperfine', claude: 'cli', codex: '' },
    { answers: [''], tools: '', claude: '', codex: '' },
    { answers: ['1'], tools: '', claude: 'desktop', codex: '' },
    { answers: ['3 5'], tools: 'python', claude: '', codex: 'cli' },
    { answers: ['codex-cli,4'], tools: 'hyperfine', claude: '', codex: 'cli' },
    { answers: ['all'], tools: 'hyperfine,python', claude: 'desktop,cli', codex: 'cli' },
    { answers: ['5, python, 5'], tools: 'python', claude: '', codex: '' },
    { answers: ['9', '4'], tools: 'hyperfine', claude: '', codex: '' },
    { answers: ['0', '4'], tools: 'hyperfine', claude: '', codex: '' },
    { answers: ['99999999999', '4'], tools: 'hyperfine', claude: '', codex: '' },
    { answers: ['2, codex-desktop', ''], tools: '', claude: '', codex: '' },
  ];
  const result = runRemoveFunctions(newLayout('console-pick'), [
    ...CONSOLE_STAND_IN,
    ...cases.flatMap(({ answers }, index) => [
      '$plans = @(New-TestPlans); $script:asked = 0', enqueue(answers),
      '$tools = @(Add-PickedApp $plans @(Read-ItemPick @(Get-AppPickItem $plans) $candidates))',
      `"case ${index}: tools=$($tools -join ',') claude=$($plans[0].chosen -join ',') codex=$($plans[1].chosen -join ',') asked=$script:asked"`,
    ]),
    '$script:asked = 0; $none = @(Read-ItemPick @() @()); "nothing on the PC: $($none.Count) asked=$script:asked"',
    '$script:prompts',
  ]);
  assert.equal(result.status, 0, result.output);
  const lines = result.output.split(/\r?\n/);
  cases.forEach(({ answers, tools, claude, codex }, index) => {
    assert.ok(lines.includes(`case ${index}: tools=${tools} claude=${claude} codex=${codex} asked=${answers.length}`), `${JSON.stringify(answers)}: ${result.output}`);
  });
  assert.ok(lines.includes('nothing on the PC: 0 asked=0'), result.output);
  assert.match(result.output, /all kept:\r?\n {2}1\. \[keep\] claude-desktop \(Claude desktop app, desktop\)\r?\n {2}2\. \[keep\] claude-cli \(Claude Code CLI, cli\)\r?\n {2}3\. \[keep\] codex-cli \(Codex CLI, cli\)\r?\n {2}4\. \[keep\] hyperfine \(winget: benchmarks\)\r?\n {2}5\. \[keep\] python \(mise\)\r?\n/);
  assert.match(result.output, /^Numbers go from 1 to 5, names as listed/m);
});

test('-Tools takes numbers and names, and names a number too long for the list as unknown', { skip: noPwsh }, () => {
  const layout = newLayout('tools-numbers');
  const resolver = [
    `$ast = [Management.Automation.Language.Parser]::ParseFile(${quotePwsh(UNINSTALL)}, [ref]$null, [ref]$null)`,
    "$ast.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.FunctionDefinitionAst] -and $_.Name -eq 'Resolve-ToolName' } | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }",
  ];
  const result = runRemoveFunctions(layout, [
    ...CONSOLE_STAND_IN, ...resolver,
    '"picked: $(@(Resolve-ToolName $candidates @(\'2,hyperfine\')) -join \',\')"',
    'try { Resolve-ToolName $candidates @(\'99999999999\') } catch { "refused: $($_.Exception.Message)" }',
  ]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^picked: python,hyperfine\r?$/m);
  assert.match(result.output, /^refused: not a toolkit item on this PC: 99999999999; on this PC: hyperfine, python\r?$/m);
});

test('console: only a yes keeps every program, removes a part or goes ahead; -Parts, -KeepApps and a dry run ask nothing', { skip: noPwsh }, () => {
  const show = (label, answers, call) => `$script:asked = 0; ${enqueue(answers)}; "${label}: $(${call}) asked=$script:asked"`;
  const parts = (label, answers, requested) => ['$plans = @(New-TestPlans); $script:asked = 0', enqueue(answers), `Select-ClientPart $plans ${requested}`, `"${label}: claude=$($plans[0].chosen -join ',') codex=$($plans[1].chosen -join ',') asked=$script:asked"`];
  const result = runRemoveFunctions(newLayout('console-questions'), [
    ...CONSOLE_STAND_IN,
    show('go y', ['y'], 'Test-GoAhead $null'), show('go YES', [' YES '], 'Test-GoAhead $null'),
    show('go n', ['n'], 'Test-GoAhead $null'), show('go no', ['No'], 'Test-GoAhead $null'), show('go Enter', [''], 'Test-GoAhead $null'),
    show('go other', ['maybe', 'n'], 'Test-GoAhead $null'), show('go parts', [], "Test-GoAhead @('setup')"),
    '$DryRun = $true', show('go dry run', [], 'Test-GoAhead $null'), '$DryRun = $false',
    show('keep y', ['y'], 'Test-KeepAll $false $null'), show('keep Enter', [''], 'Test-KeepAll $false $null'),
    show('keep switch', [], 'Test-KeepAll $true $null'), show('keep parts', [], "Test-KeepAll $false @('setup')"), show('keep no part', [], 'Test-KeepAll $false @()'),
    ...parts('parts asked', ['n', 'y'], '$null'), ...parts('parts given', [], "@('setup', 'cli')"),
    "Select-ClientPart @(New-TestPlan 'copilot' ([ordered]@{}) @()) $null",
    "Assert-KeepName @('codex-cli', 'python') @(Get-AppPickItem $plans) $candidates",
    "try { Assert-KeepName @('python', 'codex-desktop') @(Get-AppPickItem $plans) $candidates -ToolkitLookedAt } catch { \"refused: $($_.Exception.Message)\" }",
    '$script:prompts',
  ]);
  assert.equal(result.status, 0, result.output);
  const lines = result.output.split(/\r?\n/);
  for (const line of [
    'go y: True asked=1', 'go YES: True asked=1', 'go n: False asked=1', 'go no: False asked=1', 'go Enter: False asked=1',
    'go other: False asked=2', 'go parts: True asked=0', 'go dry run: True asked=0',
    'keep y: True asked=1', 'keep Enter: False asked=1', 'keep switch: True asked=0', 'keep parts: False asked=0', 'keep no part: False asked=0',
    // the programs are not asked about one by one: they are picked in the list
    'parts asked: claude=temp codex= asked=2', 'parts given: claude=setup,cli codex=cli asked=0',
    'copilot: nothing of it on this PC', 'claude: remove its set-up? [y/N]', 'claude: remove its temp folder? [y/N]',
  ]) assert.ok(lines.includes(line), `${line} in ${result.output}`);
  assert.match(result.output, /^refused: not a client program or toolkit item on this PC: codex-desktop; on this PC: claude-desktop, /m);
});

test('console: the run of uninstall.ps1 asks through the tested functions, takes the picked names only from the list, and a no at the last question stops it', () => {
  const run = readText(UNINSTALL).split('\n# --- run\n')[1];
  assert.doesNotMatch(run, /Read-Host|Read-YesNo/, 'a question here is one no test can answer');
  assert.match(run, /\n +\$keepAll = Test-KeepAll \$keepAll \$requestedParts\n +Select-ClientPart \$chosenPlans \$requestedParts\n/);
  assert.match(run, /\$toolkitWanted = if \(\$keepAll\) \{ \$false \}/);
  assert.match(run, /if \(\$null -eq \$requestedParts\) \{ \$picked = @\(Add-PickedApp \$chosenPlans @\(Read-ItemPick .+\)\) \}/);
  assert.match(run, /elseif \(-not \(Test-GoAhead \$requestedParts\)\) \{ Write-Output 'stopped: nothing was removed'; \$anything = \$false \}\n\n +if \(\$anything\) \{\n/);
});

test('backups and the temp folder go on their own; the set-up stays', { skip: noPwsh }, () => {
  const layout = newLayout('backups');
  install(layout, 'claude');
  const backup = path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234');
  fs.writeFileSync(backup, '{}\n');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'backups,temp']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(backup));
  assert.ok(!fs.existsSync(path.join(layout.temp, 'claude')));
  assert.ok(fs.existsSync(path.join(layout.claude, OWN_MANIFEST)), 'the set-up stays');
  assert.ok(fs.existsSync(layout.clientsFile), 'clients.json stays');
});

test('the Claude Code CLI of the native installer goes with its own files; ~/.claude stays', { skip: noPwsh }, () => {
  const layout = newLayout('native');
  install(layout, 'claude');
  const program = path.join(layout.home, '.local', 'bin', 'claude.exe');
  const versions = path.join(layout.home, '.local', 'share', 'claude', 'versions', '1.0.0');
  fs.mkdirSync(path.dirname(program), { recursive: true });
  fs.mkdirSync(path.dirname(versions), { recursive: true });
  fs.writeFileSync(program, 'stand-in');
  fs.writeFileSync(versions, 'stand-in');
  const before = fileHashes(layout.claude);

  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'cli']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(program));
  assert.ok(!fs.existsSync(path.join(layout.home, '.local', 'share', 'claude')));
  assert.deepEqual(fileHashes(layout.claude), before, 'settings, sessions and the set-up stay');
});

test('uninstall needs -Parts in a non-interactive run and refuses an unknown part', { skip: noPwsh }, () => {
  const layout = newLayout('args');
  const missing = uninstall(layout, ['-Clients', 'claude']);
  assert.notEqual(missing.status, 0);
  assert.match(missing.output, /-Parts is required in a non-interactive run/);
  const unknown = uninstall(layout, ['-Clients', 'claude', '-Parts', 'everything']);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.output, /unknown part\(s\): everything/);
});

test('-KeepApps: a dry run removes the set-up parts, keeps every program and tool, and uninstalls none', { skip: noPwsh }, () => {
  const layout = newLayout('keep-apps');
  install(layout, 'claude');
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Anthropic.Claude,Anthropic.ClaudeCode,sharkdp.hyperfine' };
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'all', '-KeepApps', '-DryRun'], packages);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /would remove/);
  assert.match(result.output, /^keeps: every client program, toolkit tool and Claude Code plugin \(-KeepApps\)\r?$/m);
  assert.match(result.output, /^keeps: claude-desktop \(Claude desktop app\)\r?$/m);
  assert.match(result.output, /^keeps: claude-cli \(Claude Code CLI\)\r?$/m);
  assert.doesNotMatch(result.output, /winget uninstall|npm uninstall|mise unuse|plugin uninstall|Uninstall-Module/);

  const both = uninstall(layout, ['-Clients', 'claude', '-Parts', 'all', '-KeepApps', '-Tools', 'hyperfine', '-DryRun'], packages);
  assert.notEqual(both.status, 0);
  assert.match(both.output, /-KeepApps keeps every client program and toolkit item: leave out -Tools and -Keep/);
});

test('-Keep: only the programs and tools not kept are uninstalled, a needed tool is still refused, an unknown name is refused', { skip: noPwsh }, () => {
  const layout = newLayout('keep-items');
  install(layout, 'claude');
  writeJson(layout.selection, { ...readJson(layout.selection), installed: ['git', 'mise', 'node', 'hyperfine', 'fd'] });
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Anthropic.Claude,Anthropic.ClaudeCode,Git.Git,jdx.mise,mise:node,sharkdp.hyperfine,sharkdp.fd' };
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'app,toolkit', '-Keep', 'claude-desktop,hyperfine', '-DryRun'], packages);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^keeps: claude-desktop \(Claude desktop app\)\r?$/m);
  assert.match(result.output, /^keeps: hyperfine\r?$/m);
  assert.match(result.output, /dry-run: winget uninstall -e --id Anthropic\.ClaudeCode /);
  assert.match(result.output, /dry-run: winget uninstall -e --id sharkdp\.fd /);
  assert.doesNotMatch(result.output, /--id (Anthropic\.Claude|sharkdp\.hyperfine) /);
  assert.match(result.output, /stays: git, needed by the set-up of claude/);
  assert.match(result.output, /stays: node, needed by the set-up of claude/);

  const unknown = uninstall(layout, ['-Clients', 'claude', '-Parts', 'app,toolkit', '-Keep', 'no-such-tool', '-DryRun'], packages);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.output, /not a client program or toolkit item on this PC: no-such-tool/);
});

test('a runtime installed at another major than the pinned package (an LTS line resolved at install time) is found and uninstalled by its own id', { skip: noPwsh }, () => {
  const layout = newLayout('runtime-line');
  install(layout, 'claude');
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'Git.Git,jdx.mise,mise:node,Microsoft.DotNet.SDK.11,Microsoft.DotNet.SDK.12,EclipseAdoptium.Temurin.25.JDK,Microsoft.OpenJDK.17x' };
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'dotnet-sdk,jdk', '-DryRun'], packages);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /dry-run: winget uninstall -e --id Microsoft\.DotNet\.SDK\.12 /, 'the newest installed major of the line');
  assert.match(result.output, /dry-run: winget uninstall -e --id EclipseAdoptium\.Temurin\.25\.JDK /, 'the pinned id when it is installed');
  const missing = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'openjdk21', '-DryRun'], packages);
  assert.notEqual(missing.status, 0, 'an id outside the line pattern is not the item');
  assert.match(missing.output, /openjdk21/);
});

test('a runtime line with two installed majors: one is uninstalled and the other is named with its command', { skip: noPwsh }, () => {
  const layout = newLayout('runtime-two-majors');
  install(layout, 'claude');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'jdk', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'Git.Git,EclipseAdoptium.Temurin.25.JDK,EclipseAdoptium.Temurin.27.JDK' });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /dry-run: winget uninstall -e --id EclipseAdoptium\.Temurin\.25\.JDK /);
  assert.match(result.output, /EclipseAdoptium\.Temurin\.27\.JDK is installed too and stayed.*winget uninstall -e --id EclipseAdoptium\.Temurin\.27\.JDK/);
  assert.doesNotMatch(result.output, /dry-run: winget uninstall -e --id EclipseAdoptium\.Temurin\.27/);
});

test('the command link beside a program goes only before a winget uninstall', () => {
  const app = readText(UNINSTALL).split('function Uninstall-ClientApp')[1].split('\nfunction ')[0];
  assert.match(app, /-and \$source -eq 'winget'\) \{ Invoke-ClientStep \$Client 'Clear-ClientAppLink' \}/);
});

test('the backups of the shared state are copied before they go', { skip: noPwsh }, () => {
  const layout = newLayout('shared-backups');
  install(layout, 'claude');
  const name = 'selection.json.bak-20260101-120000-000-1234';
  const backup = path.join(path.dirname(layout.selection), name);
  fs.writeFileSync(backup, '{}\n');
  // the shared state's backups go with a client's backups part, so the client needs one of its own
  fs.writeFileSync(path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234'), '{}\n');
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'backups']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(backup), result.output);
  const root = path.join(layout.home, 'TailorAgents-backup');
  const [stamp] = fs.readdirSync(root);
  assert.equal(readText(path.join(root, stamp, 'shared', name)), '{}\n');
});

test('the temp part keeps undo files, re work and work trees unless -RemoveTempWork is given', { skip: noPwsh }, () => {
  const layout = newLayout('temp-work');
  const temp = path.join(layout.temp, 'claude');
  const kept = ['x.reg', 'net.txt', path.join('re', 'notes.md'), path.join('runs', 'tree', '.git'), path.join('runs', 'tree', 'work.txt')];
  writeTree(temp, Object.fromEntries([...kept, 'old.log', path.join('runs', 'run.log')].map(file => [file, 'x'])));
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^claude: its temp folder .*x\.reg/m, 'the plan names them');
  assert.match(result.output, /^kept \(your work in the temp folder\): .*runs.tree\r?$/m);
  assert.match(result.output, /-RemoveTempWork/);
  for (const file of kept) assert.ok(fs.existsSync(path.join(temp, file)), file);
  assert.ok(!fs.existsSync(path.join(temp, 'old.log')) && !fs.existsSync(path.join(temp, 'runs', 'run.log')), result.output);
  const all = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp', '-RemoveTempWork']);
  assert.equal(all.status, 0, all.output);
  assert.ok(!fs.existsSync(temp), all.output);
});

test('Node and uv stay while an MCP server that stays starts with npx or uvx', { skip: noPwsh }, () => {
  const layout = newLayout('server-runtimes');
  install(layout, 'opencode,copilot,codex');
  const packages = { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node,astral-sh.uv' };
  const args = ['-Clients', 'opencode,copilot,codex', '-Parts', 'setup,toolkit', '-Tools', 'node,uv', '-DryRun'];
  const keeping = uninstall(layout, [...args, '-KeepMcpServers'], packages);
  assert.equal(keeping.status, 0, keeping.output);
  assert.match(keeping.output, /stays: node, needed by .*MCP server playwright of copilot/);
  assert.match(keeping.output, /stays: node, needed by .*MCP server playwright of codex/);
  const going = uninstall(layout, args, packages);
  assert.doesNotMatch(going.output, /^stays: /m, 'the repo\'s own servers go with the set-up');
  writeJson(path.join(layout.claude, '.claude.json'), { mcpServers: { mine: { command: 'npx', args: ['-y', 'x'] } } });
  const own = uninstall(layout, args, packages);
  assert.match(own.output, /stays: node, needed by .*MCP server mine of claude/);
  assert.doesNotMatch(own.output, /stays: uv/);
  fs.appendFileSync(path.join(layout.codex, 'config.toml'), '\n[mcp_servers.mine]\ncommand = "uvx"\nargs = ["x"]\n');
  assert.match(uninstall(layout, args, packages).output, /stays: uv, needed by MCP server mine of codex/);
});

test('a plugin that starts a server says what it needs', () => {
  assert.match(readText(path.join(REPO_DIR, 'clients', 'claude', 'phrases.json')), /playwright@claude-plugins-official\\", \\"needs\\": \\"node\\"/);
});

test('every mise backend that runs on a runtime is known to the uninstall, ruby\'s gem: too', { skip: noPwsh }, () => {
  // read as text: the file holds phrase markers, so it is not JSON before it is rendered
  const inventory = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'inventory.json'));
  const prefixes = new Set([...inventory.matchAll(/"kind": "mise", "package": "([a-z]+:)/g)].map(match => match[1]));
  assert.ok(prefixes.size > 3, 'the inventory lists mise backends');
  // these two only download a release, so no runtime runs them
  for (const prefix of ['github:', 'aqua:']) prefixes.delete(prefix);
  const map = readText(UNINSTALL).match(/^\$BackendNeeds = .*$/m)[0];
  for (const prefix of prefixes) assert.ok(map.includes(`'${prefix}'`), `${prefix} is missing`);
  const result = uninstall(newLayout('gem-own'), ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ruby-runtime', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'RubyInstallerTeam.RubyWithDevKit.4.0,mise:gem:jekyll' });
  assert.match(result.output, /stays: ruby-runtime, needed by gem:jekyll/);
});

// The rule record comes over in one piece: its rules count one by one, also one the repo no longer defines.
test('uninstall opencode takes a rule the last install wrote and the repo no longer defines, and keeps the PC\'s own rule', { skip: noPwsh }, () => {
  const layout = newLayout('retired-rule');
  install(layout, 'opencode');
  const configPath = path.join(layout.opencode, 'opencode.json');
  const recordPath = path.join(layout.opencode, 'opencode-repo-rules.json');
  const retired = [{ action: 'shell', resource: 'retired-one *', effect: 'ask' }, { action: 'shell', resource: 'retired-two *', effect: 'ask' }];
  const own = { action: 'shell', resource: 'my-tool *', effect: 'deny' };
  const config = readJson(configPath);
  writeJson(configPath, { ...config, permissions: [...config.permissions, ...retired, own] });
  const record = readJson(recordPath);
  writeJson(recordPath, { ...record, permissions: [...record.permissions, ...retired] });
  const result = uninstall(layout, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(configPath).permissions, [own]);
});

test('uninstall opencode takes the model-only agent entries -AgentModel wrote, and keeps one with more in it', { skip: noPwsh }, () => {
  const layout = newLayout('agent-models');
  const configPath = path.join(layout.opencode, 'opencode.json');
  const installed = runInstall(layout, ['-Clients', 'opencode', '-Set', 'Essentials', '-AgentModel', 'searcher=x/y']);
  assert.equal(installed.status, 0, installed.output);
  const result = uninstall(layout, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(configPath) || !('agents' in readJson(configPath)), 'no agents key is left');

  const second = newLayout('agent-own-keys');
  const ownPath = path.join(second.opencode, 'opencode.json');
  install(second, 'opencode');
  writeJson(ownPath, { ...readJson(ownPath), agents: { searcher: { model: 'x/y', description: 'mine' }, reviewer: { model: 'x/z' } } });
  const kept = uninstall(second, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.equal(kept.status, 0, kept.output);
  assert.deepEqual(readJson(ownPath).agents, { searcher: { model: 'x/y', description: 'mine' } });
  assert.match(kept.output, /opencode\.json: agents\.searcher\.description/);
});

test('uninstall opencode keeps the rule record when opencode.json cannot be read', { skip: noPwsh }, () => {
  const layout = newLayout('unreadable-config');
  install(layout, 'opencode');
  const configPath = path.join(layout.opencode, 'opencode.json');
  fs.writeFileSync(configPath, `// mine\n${readText(configPath)}`);
  const result = uninstall(layout, ['-Clients', 'opencode', '-Parts', 'setup']);
  assert.match(result.output, /opencode\.json on this PC is not plain JSON/);
  assert.ok(fs.existsSync(path.join(layout.opencode, 'opencode-repo-rules.json')), 'the next uninstall needs it');
});

test('-KeepMcpServers: the repo\'s MCP servers stay in the OpenCode, Copilot and Codex configs while the rest of the set-up goes', { skip: noPwsh }, () => {
  const layout = newLayout('keep-mcp');
  install(layout, 'opencode,copilot,codex');
  const opencodePath = path.join(layout.opencode, 'opencode.json');
  const copilotPath = path.join(layout.copilot, 'mcp-config.json');
  const codexPath = path.join(layout.codex, 'config.toml');
  const opencodeServers = readJson(opencodePath).mcp.servers;
  const copilotServers = readJson(copilotPath).mcpServers;
  const codexServers = parseToml(readText(codexPath)).data.mcp_servers;
  assert.ok(Object.keys(opencodeServers).length > 0 && Object.keys(copilotServers).length > 0 && Object.keys(codexServers).length > 0, 'the install wrote servers');

  const result = uninstall(layout, ['-Clients', 'opencode,copilot,codex', '-Parts', 'setup', '-KeepMcpServers']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^keeps: the repo's MCP servers in the client configs \(-KeepMcpServers\)\r?$/m);
  const opencode = readJson(opencodePath);
  assert.deepEqual(opencode.mcp.servers, opencodeServers);
  assert.ok(!('agents' in opencode) && !('permissions' in opencode), 'the rest of the repo\'s opencode.json went');
  assert.deepEqual(readJson(copilotPath).mcpServers, copilotServers);
  const codexText = readText(codexPath);
  assert.ok(!codexText.includes(INSTRUCTION_START.replace('<!-- ', '# ')), 'the managed block went');
  const codex = parseToml(codexText).data;
  assert.deepEqual(Object.keys(codex.mcp_servers), Object.keys(codexServers));
  assert.ok(!('agents' in codex), 'the repo\'s agent tables went');
  assert.ok(!fs.existsSync(path.join(layout.opencode, OWN_MANIFEST)), 'the set-up files went');
});

test('install puts the desktop app and the CLI of each client; -SkipCli leaves out the CLIs', { skip: noPwsh }, () => {
  const layout = newLayout('apps');
  const run = extra => runInstall(layout, ['-Clients', 'claude,codex,copilot', '-Set', 'Essentials', '-SkipToolkit', '-SkipPlugins', '-DryRun', ...extra], { keepSteps: true });
  // the CLI steps find the stand-in claude, and codex or copilot when this PC has them, so only their headers are sure
  const both = run([]);
  assert.equal(both.status, 0, both.output);
  for (const id of ['Anthropic.Claude', 'OpenAI.ChatGPT', 'GitHub.CopilotApp']) {
    assert.match(both.output, new RegExp(`dry-run: winget install -e --id ${id.replace('.', '\\.')}\\r?$`, 'm'), id);
  }
  assert.match(both.output, /present: Claude Code CLI|dry-run: winget install -e --id Anthropic\.ClaudeCode/);
  for (const header of ['--- OpenAI Codex CLI', '--- GitHub Copilot CLI']) assert.ok(both.output.includes(header), header);
  const desktopOnly = run(['-SkipCli']);
  assert.equal(desktopOnly.status, 0, desktopOnly.output);
  assert.match(desktopOnly.output, /dry-run: winget install -e --id Anthropic\.Claude\r?$/m);
  assert.doesNotMatch(desktopOnly.output, /Claude Code CLI|Anthropic\.ClaudeCode/);
  for (const header of ['--- OpenAI Codex CLI', '--- GitHub Copilot CLI']) assert.ok(!desktopOnly.output.includes(header), header);
});

test('toolkit: a release-zip tool (Ghidra) is found by its folder; the folder goes to the trash and the real user variable is left alone in a test', { skip: noPwsh }, () => {
  const layout = newLayout('toolkit-release-zip');
  // the repo's inventory is a template (client slots), so the folder is read from its ghidra line
  const inventoryText = readText(path.join(REPO_DIR, 'core', 'skills', 'fresh-pc-setup', 'inventory.json'));
  const ghidraFolder = inventoryText.match(/"id": "ghidra"[^\r\n]*?"folder": "([^"]+)"/)[1];
  const folder = path.join(layout.localAppData, 'Programs', 'ghidra', ghidraFolder);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'ghidraRun.bat'), 'x');
  const dry = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ghidra', '-DryRun']);
  assert.equal(dry.status, 0, dry.output);
  assert.match(dry.output, /toolkit: ghidra \(release-zip\)/);
  assert.ok(fs.existsSync(folder), 'a dry run removes nothing');
  const real = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ghidra']);
  assert.equal(real.status, 0, real.output);
  assert.ok(!fs.existsSync(folder), real.output);
  assert.equal(trashCount(layout), 1);
  assert.match(real.output, /test: the user variable GHIDRA_INSTALL_DIR is left alone/);
});

test('toolkit: a runtime the PC\'s own tools need is refused with the tool named (mise npm: tools, npm globals); the guard tools stay while a set-up does', { skip: noPwsh }, () => {
  const layout = newLayout('toolkit-own-needs');
  const own = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'node', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node,mise:npm:own-tool' });
  assert.equal(own.status, 0, own.output);
  assert.match(own.output, /stays: node, needed by npm:own-tool \(they need it\)/);
  assert.doesNotMatch(own.output, /toolkit: node/);
  const global = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'node', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node,npm:left-pad,npm:npm,npm:corepack' });
  assert.match(global.output, /stays: node, needed by left-pad \(npm global\) \(they need it\)/);
  const plain = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'node', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'jdx.mise,mise:node,npm:npm,npm:corepack' });
  assert.match(plain.output, /toolkit: node \(mise\)/, 'npm and corepack come with Node');

  install(layout, 'claude');
  const guard = uninstall(layout, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ripgrep,fd,tokei', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'BurntSushi.ripgrep.MSVC,sharkdp.fd,XAMPPRocky.Tokei' });
  assert.match(guard.output, /stays: ripgrep, needed by the set-up of claude \(the guard hooks send grep, find and wc to rg\); remove that set-up first: uninstall\.ps1 -Clients claude -Parts setup/);
  // pre-bash.js gives an install hint and a fallback when fd, eza or tokei are missing, so they may go
  assert.doesNotMatch(guard.output, /stays: (fd|tokei)/);
  assert.match(guard.output, /dry-run: winget uninstall -e --id sharkdp\.fd /);
  assert.match(guard.output, /dry-run: winget uninstall -e --id XAMPPRocky\.Tokei /);
  const free = newLayout('toolkit-no-setup');
  const gone = uninstall(free, ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'ripgrep', '-DryRun'], { AGENTS_TEST_INSTALLED_PACKAGES: 'BurntSushi.ripgrep.MSVC' });
  assert.match(gone.output, /dry-run: winget uninstall -e --id BurntSushi\.ripgrep\.MSVC /);
});

test('toolkit: a running Claude Code leaves its plugins alone from a terminal; from an agent session (CLAUDECODE=1) they go and a step says to restart', { skip: noPwsh }, () => {
  const layout = newLayout('plugin-running');
  const env = { AGENTS_TEST_INSTALLED_PACKAGES: 'plugin:feature-dev@claude-plugins-official', AGENTS_TEST_RUNNING_PROCESSES: 'claude' };
  const args = ['-Clients', 'claude', '-Parts', 'toolkit', '-Tools', 'feature-dev', '-DryRun'];
  const terminal = uninstall(layout, args, { ...env, CLAUDECODE: '' });
  assert.equal(terminal.status, 1, terminal.output);
  assert.match(terminal.output, /issue: claude: it is running \(claude\), so its plugins stayed/);
  assert.doesNotMatch(terminal.output, /dry-run: claude plugin uninstall/);
  const agent = uninstall(layout, args, { ...env, CLAUDECODE: '1' });
  assert.equal(agent.status, 0, agent.output);
  assert.match(agent.output, /dry-run: claude plugin uninstall feature-dev@claude-plugins-official/);
  assert.doesNotMatch(agent.output, /its plugins were removed while it runs/, 'a dry run removed nothing');
  const idle = uninstall(layout, args, { AGENTS_TEST_INSTALLED_PACKAGES: env.AGENTS_TEST_INSTALLED_PACKAGES, CLAUDECODE: '' });
  assert.equal(idle.status, 0, idle.output);
  assert.match(idle.output, /dry-run: claude plugin uninstall/);
});

test('a changed file that the config still names is counted once in the kept count', { skip: noPwsh }, () => {
  const layout = newLayout('changed-named');
  install(layout, 'claude');
  const changedFile = path.join(layout.claude, 'scripts', 'heavy.mjs');
  fs.appendFileSync(changedFile, '// my change\n');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), model: 'my-own-model', env: { ...readJson(settingsPath).env, MY_HEAVY: changedFile } });
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /claude: 2 file\(s\) and config value\(s\) changed on this PC stayed/);
  assert.doesNotMatch(result.output, /kept \(a kept config value names it\): .*heavy\.mjs/, 'listed once, as changed');
});

test('a file only the PC\'s own config names stays, and -RemoveChanged says it cannot take it', { skip: noPwsh }, () => {
  const layout = newLayout('own-named');
  install(layout, 'claude');
  const namedFile = path.join(layout.claude, 'scripts', 'heavy.mjs');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), env: { ...readJson(settingsPath).env, MY_HEAVY: namedFile } });
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup', '-RemoveChanged']);
  assert.equal(result.status, 0, result.output);
  assert.ok(fs.existsSync(namedFile));
  assert.match(result.output, /- claude: 1 file\(s\) stayed because your own config names them \(-RemoveChanged cannot take them\)/);
  assert.match(result.output, /^kept \(a kept config value names it\): .*heavy\.mjs/m, result.output);
  assert.match(result.output, /^kept \(a kept script of the set-up loads them\): \d+ file\(s\)/m);
  const ran = spawnSync(process.execPath, [namedFile], { encoding: 'utf8', env: scratchEnv(layout) });
  assert.doesNotMatch(ran.stderr, /Cannot find module|ERR_MODULE_NOT_FOUND/, ran.stderr);
  assert.match(`${ran.stdout}${ran.stderr}`, /usage/i);
});

test('a file only the PC\'s own config names is a step on the first run too, without -RemoveChanged', { skip: noPwsh }, () => {
  const layout = newLayout('own-named-first');
  install(layout, 'claude');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), env: { ...readJson(settingsPath).env, MY_HEAVY: path.join(layout.claude, 'scripts', 'heavy.mjs') } });
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /- claude: 1 file\(s\) stayed because your own config names them \(-RemoveChanged cannot take them\)/);
  assert.doesNotMatch(result.output, /run uninstall\.ps1 again with -RemoveChanged/);
});

test('without Node on PATH the set-up issue names uninstall.ps1, not install.ps1', { skip: noPwsh }, () => {
  const layout = newLayout('no-node');
  install(layout, 'claude');
  const nodeFree = (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(folder => folder && !fs.existsSync(path.join(folder, 'node.exe')) && !fs.existsSync(path.join(folder, 'node.cmd')));
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'setup'], { PATH: [layout.bin, ...nodeFree].join(path.delimiter) });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: claude: node is not on PATH, so the tree could not be rendered; install Node, then run uninstall\.ps1 again/);
  assert.doesNotMatch(result.output, /\binstall\.ps1 again/);
  assert.match(result.output, /once the cause above is fixed, run uninstall\.ps1 -Clients claude -Parts setup again/);
});

test('a client program that does not start after the uninstall is an issue and exit 1; one that starts is ok', { skip: noPwsh }, () => {
  const layout = newLayout('start-check');
  install(layout, 'codex');
  const stub = path.join(layout.bin, 'codex.cmd');
  const backup = path.join(layout.codex, 'config.toml.bak-20260101-120000-000-1234');
  fs.writeFileSync(backup, 'x');
  fs.writeFileSync(stub, '@echo off\r\nexit /b 1\r\n');
  const failing = uninstall(layout, ['-Clients', 'codex', '-Parts', 'backups']);
  assert.equal(failing.status, 1, failing.output);
  assert.match(failing.output, /issue: codex: `codex --version` failed after the uninstall/);
  fs.writeFileSync(backup, 'x');
  fs.writeFileSync(stub, '@echo off\r\necho codex 1.0\r\nexit /b 0\r\n');
  const working = uninstall(layout, ['-Clients', 'codex', '-Parts', 'backups']);
  assert.equal(working.status, 0, working.output);
  assert.match(working.output, /ok: every client's config reads and names no removed file, and the programs that stay start/);
});

test('a config that names a removed file is an issue, for a loose file and for a file below a removed folder', { skip: noPwsh }, () => {
  const layout = newLayout('names-removed');
  install(layout, 'claude');
  const backup = path.join(layout.claude, 'settings.json.bak-20260101-120000-000-1234');
  fs.writeFileSync(backup, '{}\n');
  const tempFile = path.join(layout.temp, 'claude', 'logs', 'run.log');
  fs.mkdirSync(path.dirname(tempFile), { recursive: true });
  fs.writeFileSync(tempFile, 'x');
  const settingsPath = path.join(layout.claude, 'settings.json');
  writeJson(settingsPath, { ...readJson(settingsPath), env: { ...readJson(settingsPath).env, MY_BACKUP: backup } });
  const loose = uninstall(layout, ['-Clients', 'claude', '-Parts', 'backups']);
  assert.equal(loose.status, 1, loose.output);
  assert.match(loose.output, /issue: claude: settings\.json still names .*settings\.json\.bak-20260101-120000-000-1234, which this run removed/);
  writeJson(settingsPath, { ...readJson(settingsPath), env: { MY_LOG: tempFile } });
  const inFolder = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp']);
  assert.equal(inFolder.status, 1, inFolder.output);
  assert.match(inFolder.output, /issue: claude: settings\.json still names .*logs.run\.log, which this run removed/);
});

test('a folder larger than the Recycle Bin is not handed to the shell: an issue names the sizes, the folder stays', { skip: noPwsh }, () => {
  const layout = newLayout('too-big');
  const tempFile = path.join(layout.temp, 'claude', 'big.bin');
  fs.mkdirSync(path.dirname(tempFile), { recursive: true });
  fs.writeFileSync(tempFile, Buffer.alloc(2 * 1024 * 1024));
  const refused = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '1' });
  assert.equal(refused.status, 1, refused.output);
  assert.match(refused.output, /issue: temp folder: .* is larger than the Recycle Bin \(2 MB > 1 MB\)/);
  assert.ok(fs.existsSync(tempFile), 'nothing was deleted for good');
  assert.match(refused.output, /raise the Recycle Bin size of that drive, or delete it by hand/);
  assert.doesNotMatch(refused.output, /empty the Recycle Bin/);
  const off = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '0' });
  assert.equal(off.status, 1, off.output);
  assert.match(off.output, /issue: temp folder: .* cannot go to the Recycle Bin \(it is turned off for that drive/);
  assert.ok(fs.existsSync(tempFile), 'a drive without a bin: nothing was deleted for good');
  const fits = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp'], { AGENTS_TEST_RECYCLE_CAPACITY_MB: '100' });
  assert.equal(fits.status, 0, fits.output);
  assert.ok(!fs.existsSync(tempFile));
});

test('a temp folder with 20,000 files is checked in seconds (the config check is not quadratic in the file count)', { skip: noPwsh }, () => {
  const layout = newLayout('many-files');
  const folder = path.join(layout.temp, 'claude', 'cache');
  fs.mkdirSync(folder, { recursive: true });
  for (let index = 0; index < 20000; index++) fs.writeFileSync(path.join(folder, `file-${index}.tmp`), '');
  const started = Date.now();
  const result = uninstall(layout, ['-Clients', 'claude', '-Parts', 'temp']);
  const seconds = (Date.now() - started) / 1000;
  assert.equal(result.status, 0, result.output);
  assert.ok(!fs.existsSync(path.join(layout.temp, 'claude')));
  assert.ok(seconds < 30, `took ${seconds} s`);
});

test('-Keep takes a program that is only outside the chosen parts or clients (R4-DIFF7-05)', { skip: noPwsh }, () => {
  const layout = newLayout('keep-outside');
  const result = uninstall(layout, ['-Clients', 'codex', '-Parts', 'app', '-Keep', 'claude-desktop', '-DryRun'],
    { AGENTS_TEST_INSTALLED_PACKAGES: 'Anthropic.Claude,9NT1R1C2HH7J' });
  assert.equal(result.status, 0, result.output);
});

test('console: -Parts toolkit without -Tools opens the toolkit menu; the refusal is for a run that is not interactive (R4-INREMOVE-10)', () => {
  assert.match(readText(UNINSTALL), /elseif \(\$keepNames\.Count -eq 0 -and \(Test-InteractiveConsole\)\) \{ \$picked = @\(Read-ItemPick @\(\) \$candidates \$ownedNames\) \}\r?\n[^\n]*AllPartsAsked[^\n]*\r?\n\s*else \{ throw '-Parts toolkit needs/);
});

test('a failed winget command is reported with the end of its output (R4-INREMOVE-15)', { skip: noPwsh }, () => {
  const layout = newLayout('text-tail');
  const result = runRemoveFunctions(layout, ["$tail = Get-TextTail ('a' * 300 + 'b' * 199 + 'c ')", '"$($tail.Length) $($tail.EndsWith("bc")) $($tail[0])"', "Get-TextTail 'short '"]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^200 True b\r?\nshort\r?$/m);
  assert.match(readText(UNINSTALL), /\$reason = if \(\$Program -eq 'winget'\) \{ Get-TextTail \$text \}/);
});
