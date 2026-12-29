// install.ps1's own bookkeeping against scratch homes: the backups it keeps, the records it reads back (repo-files.json,
// selection.json), the steps it prints and the commands it writes into Claude's settings.json.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { INSTALL, PWSH_ARGS, REPO_DIR, SCRIPT_TIMEOUT_MS, SYNC, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson, writeTree } from './helpers.mjs';

const RULE_FILE = 'rules/tests.md';
const RETIRED_FILE = 'skills/retired-example/SKILL.md';
const RESTART_STEP = /quit Claude Desktop completely/;

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

const installClaude = (layout, extraArgs = []) => runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', ...extraArgs]);
const sha256 = text => crypto.createHash('sha256').update(text).digest('hex').toUpperCase();
const backupsOf = (directory, name) => fs.readdirSync(directory).filter(entry => entry.startsWith(`${name}.bak-`));

test('a repo file the PC changed is backed up once per edit, and every backup of an edit is kept (RR-INST-02)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'backup-newest');
  assert.equal(installClaude(layout).status, 0);
  const ruleFile = path.join(layout.claude, ...RULE_FILE.split('/'));
  const directory = path.dirname(ruleFile);
  for (const round of [1, 2, 3]) {
    fs.writeFileSync(ruleFile, `edited on this PC, round ${round}\n`);
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    const backups = backupsOf(directory, 'tests.md');
    assert.equal(backups.length, round, `round ${round}: ${backups.join(', ')}`);
  }
  const untouched = installClaude(layout);
  assert.deepEqual(backupsOf(directory, 'tests.md').length, 3, 'a run that changes nothing makes no backup');
  assert.match(untouched.output, /summary \(claude\): 0 created, 0 replaced/);
});

test('a second run asks for no restart; a run that only merges settings.json counts the merge and asks again', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'restart-step');
  const first = installClaude(layout);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, RESTART_STEP, 'a first run changed files');
  const second = installClaude(layout);
  assert.match(second.output, /summary \(claude\): 0 created, 0 replaced( \(0 backed up as [^)]*\))?, 0 merged, \d+ unchanged/);
  assert.doesNotMatch(second.output, RESTART_STEP, 'nothing changed, so nothing to restart');
  assert.match(second.output, /sign in: `claude`.*skip this when you are signed in already/, 'the other steps stay');

  const settingsPath = path.join(layout.claude, 'settings.json');
  const settings = readJson(settingsPath);
  delete settings.permissions;
  writeJson(settingsPath, settings);
  const merged = installClaude(layout);
  assert.match(merged.output, /summary \(claude\): 0 created, 0 replaced( \(0 backed up as [^)]*\))?, 1 merged, /);
  assert.match(merged.output, RESTART_STEP, 'a merge changed the config');
});

test('a run that only removes a file the repo dropped counts it and asks for a restart; a dry run counts it too', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'restart-on-removal');
  assert.equal(installClaude(layout).status, 0);
  const goneFile = path.join(layout.claude, ...RETIRED_FILE.split('/'));
  fs.mkdirSync(path.dirname(goneFile), { recursive: true });
  fs.writeFileSync(goneFile, 'what the repo once had\n');
  const recordPath = path.join(layout.claude, 'repo-files.json');
  writeJson(recordPath, { ...readJson(recordPath), [RETIRED_FILE.replaceAll('/', '\\')]: sha256('what the repo once had\n') });
  for (const extraArgs of [['-DryRun'], []]) {
    const result = installClaude(layout, extraArgs);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /summary \(claude\): 0 created, 0 replaced( \(0 backed up as [^)]*\))?, 0 merged, \d+ unchanged, 1 removed/);
    assert.match(result.output, RESTART_STEP, 'running sessions still hold the removed text');
    // a dry run makes no backup and names none (R4-SWOWNER-05)
    assert.equal(/backed up as/.test(result.output), extraArgs.length === 0, result.output);
  }
  assert.ok(!fs.existsSync(goneFile), 'the file went to its backup');
  const after = installClaude(layout);
  assert.match(after.output, /\d+ unchanged, 0 removed/);
  assert.doesNotMatch(after.output, RESTART_STEP);
});

test('steps collected before a client\'s install throws still print, and the failure is reported after them', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'steps-on-throw');
  assert.equal(installClaude(layout).status, 0);
  const goneFile = path.join(layout.claude, ...RETIRED_FILE.split('/'));
  fs.mkdirSync(path.dirname(goneFile), { recursive: true });
  fs.writeFileSync(goneFile, 'changed here\n');
  const recordPath = path.join(layout.claude, 'repo-files.json');
  writeJson(recordPath, { ...readJson(recordPath), [RETIRED_FILE.replaceAll('/', '\\')]: sha256('what the repo once had\n') });
  // a pc-profile.json that cannot be written makes the PC files throw after the retired files added their step
  fs.rmSync(path.join(layout.claude, 'pc-profile.json'));
  fs.mkdirSync(path.join(layout.claude, 'pc-profile.json'));
  const result = installClaude(layout);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: claude: install stopped: /);
  const steps = result.output.slice(result.output.indexOf('--- steps only you can do (claude)'));
  assert.ok(steps.includes(`- ${goneFile} was removed from the repo but changed on this PC, so it stayed`), steps);
});

test('a Codex skill the repo dropped is named where it lies: the full path below ~/.agents/skills in the step, skills\\ in the removed line', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-codex-skill');
  const installCodex = () => runInstall(layout, ['-Clients', 'codex', '-Set', 'Essentials']);
  assert.equal(installCodex().status, 0);
  const changed = path.join(layout.agentsSkills, 'retired-changed', 'SKILL.md');
  const unchanged = path.join(layout.agentsSkills, 'retired-unchanged', 'SKILL.md');
  for (const filePath of [changed, unchanged]) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, filePath === changed ? 'changed here\n' : 'what the repo once had\n');
  }
  const recordPath = path.join(layout.agentsSkills, 'repo-files.json');
  const repoHash = sha256('what the repo once had\n');
  writeJson(recordPath, { ...readJson(recordPath), 'retired-changed\\SKILL.md': repoHash, 'retired-unchanged\\SKILL.md': repoHash });
  const result = installCodex();
  assert.equal(result.status, 0, result.output);
  assert.ok(result.output.includes(`- ${changed} was removed from the repo but changed on this PC, so it stayed`), result.output);
  assert.match(result.output, /^removed \(backed up\): skills\\retired-unchanged\\SKILL\.md\r?$/m);
});

test('a retired repo file that changed on this PC keeps its record: the step comes back each run', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retired-changed');
  assert.equal(installClaude(layout).status, 0);
  const goneFile = path.join(layout.claude, ...RETIRED_FILE.split('/'));
  fs.mkdirSync(path.dirname(goneFile), { recursive: true });
  fs.writeFileSync(goneFile, 'changed here\n');
  const recordPath = path.join(layout.claude, 'repo-files.json');
  const recordedKey = RETIRED_FILE.replaceAll('/', '\\');
  const recordedHash = sha256('what the repo once had\n');
  writeJson(recordPath, { ...readJson(recordPath), [recordedKey]: recordedHash });
  for (const run of [1, 2]) {
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /was removed from the repo but changed on this PC, so it stayed/, `run ${run}`);
    assert.equal(readJson(recordPath)[recordedKey], recordedHash, `run ${run}: the record still lists the file`);
    assert.equal(fs.readFileSync(goneFile, 'utf8'), 'changed here\n');
  }
  fs.rmSync(goneFile);
  assert.doesNotMatch(installClaude(layout).output, /was removed from the repo/);
  assert.ok(!(recordedKey in readJson(recordPath)), 'the record drops a file that is gone');
});

test('repo-files.json holds each installed file\'s real SHA-256', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'record-hashes');
  assert.equal(installClaude(layout).status, 0);
  const record = readJson(path.join(layout.claude, 'repo-files.json'));
  const entries = Object.entries(record);
  assert.ok(entries.length > 50, `${entries.length} entries`);
  for (const [relative, hash] of entries) {
    const text = fs.readFileSync(path.join(layout.claude, ...relative.split('\\')));
    assert.equal(hash, crypto.createHash('sha256').update(text).digest('hex').toUpperCase(), relative);
  }
});

test('a broken repo-files.json is reported with its path, set aside, and the run goes on', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'broken-record');
  assert.equal(installClaude(layout).status, 0);
  const recordPath = path.join(layout.claude, 'repo-files.json');
  fs.writeFileSync(recordPath, '{"a": "AB');
  fs.rmSync(path.join(layout.claude, 'pc-profile.json'));
  const result = installClaude(layout);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, new RegExp(`issue: .*repo-files\\.json is not valid JSON .* set aside as .*repo-files\\.json\\.broken-.* and written anew; files the repo dropped before this run are no longer known`));
  assert.ok(fs.readdirSync(layout.claude).some(name => name.startsWith('repo-files.json.broken-')));
  assert.ok(fs.existsSync(path.join(layout.claude, 'pc-profile.json')), 'the later steps ran');
  assert.ok(Object.keys(readJson(recordPath)).length > 50, 'a valid record was written anew');
});

test('a broken selection.json is reported with its path, set aside, and the install goes on with the essentials', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'broken-selection');
  assert.equal(installClaude(layout).status, 0);
  fs.writeFileSync(layout.selection, '{"chosen": ["AB');
  const result = runInstall(layout, ['-Clients', 'claude']);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /issue: .*selection\.json is not valid JSON .* set aside as .*selection\.json\.broken-/);
  assert.deepEqual(readJson(layout.selection).chosen, [], 'selection.json is written anew');
  assert.match(result.output, /--- summary \(claude\)/);
});

test('-RuntimeVersion is saved in selection.json and pc-profile.json, and a later run without it keeps it', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'runtime-version');
  const first = installClaude(layout);
  assert.equal(first.status, 0, first.output);
  assert.equal(readJson(layout.selection).runtimeVersion, 'Lts', 'LTS is the default');
  const latest = installClaude(layout, ['-RuntimeVersion', 'Latest']);
  assert.equal(latest.status, 0, latest.output);
  assert.match(latest.output, /^--- runtime versions: newest release$/m);
  assert.equal(readJson(layout.selection).runtimeVersion, 'Latest');
  assert.equal(readJson(path.join(layout.claude, 'pc-profile.json')).selection.runtimeVersion, 'Latest');
  const kept = installClaude(layout);
  assert.equal(kept.status, 0, kept.output);
  assert.equal(readJson(layout.selection).runtimeVersion, 'Latest', 'the last choice stays');
  const refused = installClaude(layout, ['-RuntimeVersion', 'Newest']);
  assert.notEqual(refused.status, 0, refused.output);
});

test('the closing steps name every temp folder on one antivirus line', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'one-antivirus-line');
  // a toolchain folder this PC has is named, one it lacks is not
  fs.mkdirSync(path.join(layout.home, '.cargo'), { recursive: true });
  const result = runInstall(layout, ['-Clients', 'all', '-Set', 'Essentials', '-DryRun']);
  assert.equal(result.status, 0, result.output);
  const lines = result.output.split(/\r?\n/).filter(line => line.includes('optional antivirus exclusion'));
  assert.equal(lines.length, 1, lines.join('\n'));
  for (const client of ['claude', 'opencode', 'copilot', 'codex']) assert.ok(lines[0].includes(path.join(layout.temp, client)), `${client}: ${lines[0]}`);
  assert.ok(lines[0].includes(path.join(layout.home, '.cargo')), lines[0]);
  assert.ok(!lines[0].includes('.rustup') && !lines[0].includes('and the toolchain folders'), lines[0]);
});

test('the console encoding is set inside the try whose finally restores it, so a refusal restores it too', () => {
  const text = fs.readFileSync(INSTALL, 'utf8');
  const tryStart = text.search(/^try \{/m);
  const setAt = text.indexOf('[Console]::OutputEncoding = [Text.UTF8Encoding]');
  const restoreAt = text.indexOf('[Console]::OutputEncoding = $PreviousOutputEncoding');
  const refusalAt = text.indexOf("$requestedClients = @(Get-RequestedClient $Clients)");
  assert.ok(tryStart > 0 && setAt > tryStart && restoreAt > setAt, 'the encoding is set after the try starts and restored after it');
  assert.ok(refusalAt > tryStart, 'every option refusal happens inside the try');
  const bogus = runPwsh(['-File', INSTALL, '-Clients', 'bogus'], scratchEnv(newHome(scratchRoot, 'bogus-client'), { AGENTS_INSTALL_TEST: '1' }));
  assert.equal(bogus.status, 1);
  assert.match(bogus.output, /unknown client/i);
});

test('an empty choice of clients is refused: -Clients with only a comma names no client', { skip: noPwsh }, () => {
  const env = scratchEnv(newHome(scratchRoot, 'lone-comma'));
  for (const args of [[INSTALL, '-Clients', ',', '-DryRun'], [path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', ',', '-Parts', 'setup', '-DryRun']]) {
    const result = runPwsh(['-File', ...args], env);
    assert.equal(result.status, 1, result.output);
    // pwsh wraps its error text at the console width: join the wrapped lines
    assert.match(result.output.replace(/\r?\n\s*\|\s*/g, ' '), /no client named; available: claude, opencode, copilot, codex, all/);
  }
});

test('with an inventory of its own per client, a server of another client\'s inventory is not Copilot\'s to remove', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'inventory-per-client');
  writeJson(path.join(layout.copilot, 'mcp-config.json'), { mcpServers: { github: { type: 'http', url: 'https://example.invalid/mcp' } } });
  writeJson(path.join(layout.copilot, 'settings.json'), { disabledMcpServers: ['github'] });
  const result = runInstall(layout, ['-Clients', 'opencode,copilot', '-Set', 'Essentials']);
  assert.equal(result.status, 0, result.output);
  assert.ok('github' in readJson(path.join(layout.copilot, 'mcp-config.json')).mcpServers, 'the PC\'s own github server stays');
  assert.ok(readJson(path.join(layout.copilot, 'settings.json')).disabledMcpServers.includes('github'));
});

test('Claude\'s hook commands run in Git Bash even when the config dir holds a dollar sign', { skip: noPwsh }, t => {
  const gitExecPath = (spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout || '').trim();
  const bash = gitExecPath ? path.resolve(gitExecPath, '..', '..', '..', 'bin', 'bash.exe') : '';
  if (!bash || !fs.existsSync(bash)) return t.skip('Git Bash is not on this PC');
  const layout = newHome(scratchRoot, 'dollar$home');
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  const settings = readJson(path.join(layout.claude, 'settings.json'));
  const preBash = settings.hooks.PreToolUse.flatMap(entry => entry.hooks).map(handler => handler.command).find(command => command.includes('pre-bash.js'));
  assert.match(preBash, /\\\$home/, `the dollar sign is escaped in ${preBash}`);
  const payload = JSON.stringify({ cwd: layout.home, session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force' } });
  const run = spawnSync(bash, ['-c', preBash], { input: payload, encoding: 'utf8', env: scratchEnv(layout), timeout: SCRIPT_TIMEOUT_MS, cwd: REPO_DIR });
  assert.doesNotMatch(`${run.stdout}${run.stderr}`, /Cannot find module/);
  // the hook ran and asked about the push: with the path unescaped bash fails before node starts (exit 1, no answer)
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.match(run.stdout, /"permissionDecision":"ask"/);
});

// RR-INST-02: a backup that differs from what this installer wrote holds the PC's own edit, so it is never pruned.
test('a backup holding this PC\'s own edit of a repo file survives the next install that replaces the file (RR-INST-02)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'backup-own-edit');
  assert.equal(installClaude(layout).status, 0);
  const ruleFile = path.join(layout.claude, ...RULE_FILE.split('/'));
  const directory = path.dirname(ruleFile);
  const installedText = fs.readFileSync(ruleFile, 'utf8');
  fs.writeFileSync(ruleFile, 'my own edit\n');
  assert.equal(installClaude(layout).status, 0);
  assert.equal(backupsOf(directory, 'tests.md').length, 1, 'the edit is backed up');
  // the record names an older repo text and the file holds it: the next install replaces it and makes no backup of text the installer wrote itself
  const recordPath = path.join(layout.claude, 'repo-files.json');
  writeJson(recordPath, { ...readJson(recordPath), [RULE_FILE.replaceAll('/', '\\')]: sha256('older repo text\n') });
  fs.writeFileSync(ruleFile, 'older repo text\n');
  assert.equal(installClaude(layout).status, 0);
  const backups = backupsOf(directory, 'tests.md').map(name => fs.readFileSync(path.join(directory, name), 'utf8')).sort();
  assert.deepEqual(backups, ['my own edit\n'], 'the own edit stays; the installer\'s own older text gets no backup');
  assert.equal(fs.readFileSync(ruleFile, 'utf8'), installedText);
});

// Range review round 2, item 2: repo text v1..v4 over four installs and no PC edit leaves no pile of backups.
test('four repo changes over four installs with no PC edit leave at most one backup', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'backup-four-versions');
  assert.equal(installClaude(layout).status, 0);
  const ruleFile = path.join(layout.claude, ...RULE_FILE.split('/'));
  const recordPath = path.join(layout.claude, 'repo-files.json');
  for (const version of [1, 2, 3, 4]) {
    // the file holds the installer's own text of an older repo version, as the record says
    const olderText = `repo text v${version}\n`;
    writeJson(recordPath, { ...readJson(recordPath), [RULE_FILE.replaceAll('/', '\\')]: sha256(olderText) });
    fs.writeFileSync(ruleFile, olderText);
    const result = installClaude(layout);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /summary \(claude\): 0 created, 1 replaced \(0 backed up as /, `version ${version}`);
    assert.ok(backupsOf(path.dirname(ruleFile), 'tests.md').length <= 1, `version ${version}: ${backupsOf(path.dirname(ruleFile), 'tests.md').join(', ')}`);
  }
});

// RR-INST-03, OAP-AUD4-WINFIX-06: what a run did not apply keeps its old record, so sync.ps1 still refuses over a pull.
test('an install with an issue keeps the old sync-state record of a config it left alone, and records the rest (RR-INST-03)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'issue-keeps-state');
  const install = () => runInstall(layout, ['-Clients', 'copilot', '-Set', 'Essentials']);
  assert.equal(install().status, 0);
  const statePath = path.join(path.dirname(layout.selection), 'sync-state.json');
  const keyOf = name => path.join(REPO_DIR, 'clients', 'copilot', 'files', name).toLowerCase();
  const names = ['settings.json', 'mcp-config.json', 'copilot.meta.json'];
  const recorded = readJson(statePath);
  writeJson(statePath, { ...recorded, ...Object.fromEntries(names.map(name => [keyOf(name), 'OLD'])) });
  fs.writeFileSync(path.join(layout.copilot, 'settings.json'), '{\n  // my notes\n  "model": "opus"\n}\n');
  const result = install();
  assert.match(result.output, /issue: settings\.json on this PC is not plain JSON/);
  const after = readJson(statePath);
  assert.equal(after[keyOf('settings.json')], 'OLD', 'left alone: the old record stays');
  assert.equal(after[keyOf('copilot.meta.json')], 'OLD', 'the meta file goes with the config it describes');
  assert.equal(after[keyOf('mcp-config.json')], recorded[keyOf('mcp-config.json')], 'merged: recorded');
});

test('a retired hook file stays while the config that names it was not rewritten, and goes once it is', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retire-after-merge');
  const hookCommand = name => JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `node "<CFG>/hooks/cc/${name}"` }] }] } });
  const oldTree = writeTree(path.join(scratchRoot, 'retire-old'), { 'hooks/cc/old.js': 'old\n', 'settings.json': hookCommand('old.js') });
  const newTree = writeTree(path.join(scratchRoot, 'retire-new'), { 'hooks/cc/new.js': 'new\n', 'settings.json': hookCommand('new.js') });
  const install = treeDir => runInstall(layout, ['-Clients', 'claude', '-Set', 'Essentials', '-TreeDir', treeDir]);
  const oldHook = path.join(layout.claude, 'hooks', 'cc', 'old.js');
  const recorded = () => Object.keys(readJson(path.join(layout.claude, 'repo-files.json'))).sort();
  assert.equal(install(oldTree).status, 0);
  const settingsPath = path.join(layout.claude, 'settings.json');
  const clean = fs.readFileSync(settingsPath, 'utf8');
  fs.writeFileSync(settingsPath, `// my notes\n${clean}`);

  const refused = install(newTree);
  assert.match(refused.output, /issue: settings\.json on this PC is not plain JSON/);
  assert.ok(fs.existsSync(oldHook), refused.output);
  assert.deepEqual(recorded(), ['hooks\\cc\\new.js', 'hooks\\cc\\old.js']);

  fs.writeFileSync(settingsPath, clean);
  const merged = install(newTree);
  assert.equal(merged.status, 0, merged.output);
  assert.ok(!fs.existsSync(oldHook), merged.output);
  assert.deepEqual(recorded(), ['hooks\\cc\\new.js']);
});

// A plugin OpenCode loads by its place alone would run beside its successor.
test('a retired file of a plugins folder goes even when the config was not rewritten', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'retire-plugin');
  const oldTree = writeTree(path.join(scratchRoot, 'plugin-old'), { 'plugins/old.js': 'old\n', 'opencode.json': '{"model":"a/b"}' });
  const newTree = writeTree(path.join(scratchRoot, 'plugin-new'), { 'plugins/new.js': 'new\n', 'opencode.json': '{"model":"a/c"}' });
  const install = treeDir => runInstall(layout, ['-Clients', 'opencode', '-Set', 'Essentials', '-TreeDir', treeDir]);
  assert.equal(install(oldTree).status, 0);
  fs.writeFileSync(path.join(layout.opencode, 'opencode.json'), '{\n  // my notes\n}\n');
  const refused = install(newTree);
  assert.match(refused.output, /not plain JSON/);
  assert.ok(!fs.existsSync(path.join(layout.opencode, 'plugins', 'old.js')), refused.output);
});

test('relative folders given to sync.ps1 and install.ps1 count from the folder of the prompt, not from where pwsh started', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'relative-folders');
  const prompt = path.join(layout.home, 'prompt');
  writeJson(path.join(prompt, 'live', 'settings.json'), {});
  writeTree(path.join(prompt, 'tree'), { 'rules/from-the-prompt.md': 'a\n' });
  // runPwsh starts pwsh in this repo; the commands run after a change of folder
  const run = command => runPwsh(['-Command', `Set-Location ${quotePwsh(prompt)}; ${command}`], scratchEnv(layout));
  const sync = run(`& ${quotePwsh(SYNC)} -Client claude -ConfigDir live -RepoDir ./other-clone -DryRun`);
  assert.ok(sync.output.includes(`sync ${path.join(prompt, 'live')} -> ${path.join(prompt, 'other-clone', 'clients', 'claude', 'files')} (dry run)`), sync.output);
  const install = run(`& ${quotePwsh(INSTALL)} -Clients claude -Set Essentials -SkipToolkit -SkipPlugins -SkipApp -DryRun -TreeDir ./tree`);
  assert.match(install.output, /^would create: rules\\from-the-prompt\.md\r?$/m);
  for (const empty of ["''", "' '"]) {
    const refused = run(`& ${quotePwsh(SYNC)} -Client claude -ConfigDir live -RepoDir ${empty}`);
    assert.notEqual(refused.status, 0, refused.output);
    assert.match(refused.output, /an empty folder was given/);
  }
  assert.deepEqual(fs.readdirSync(prompt).sort(), ['live', 'tree'], 'an empty -RepoDir writes nothing into the folder of the prompt');
});

// The files all clients share in the data folder (selection.json, clients.json, sync-state.json): PowerShell text that
// loads the common functions, and a run of it beside others.
const stateScript = statements => ["$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0', `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'common.ps1'))}`, ...statements].join('\n');
const stateFileOf = layout => path.join(path.dirname(layout.selection), 'sync-state.json');

test('two runs that record at the same time lose none of each other\'s sync-state entries', { skip: noPwsh }, async () => {
  const layout = newHome(scratchRoot, 'state-parallel');
  const record = name => new Promise(resolve => {
    const child = spawn('pwsh', [...PWSH_ARGS, '-Command', stateScript([`foreach ($number in 1..20) { Save-SyncState ([ordered]@{ "C:\\repo\\${name}-$number.json" = 'text' }) }`])], { env: scratchEnv(layout), stdio: 'ignore' });
    child.on('close', resolve);
  });
  assert.deepEqual(await Promise.all(['one', 'two', 'three'].map(record)), [0, 0, 0]);
  assert.equal(Object.keys(readJson(stateFileOf(layout))).length, 60);
});

test('a run that finds the shared files taken waits, then stops with a message and writes nothing; one whose holder was ended goes on', { skip: noPwsh }, async () => {
  const layout = newHome(scratchRoot, 'state-held');
  writeJson(stateFileOf(layout), { other: 'AA' });
  const save = () => runPwsh(['-Command', stateScript(['$StateLockWaitSeconds = 1', "Save-SyncState ([ordered]@{ 'C:\\repo\\x.json' = 'text' })"])], scratchEnv(layout));
  const holder = spawn('pwsh', [...PWSH_ARGS, '-Command', stateScript(["Invoke-WithStateLock { 'held'; Start-Sleep -Seconds 600 }"])], { env: scratchEnv(layout), stdio: ['ignore', 'pipe', 'inherit'] });
  const ended = new Promise(resolve => holder.on('close', resolve));
  try {
    await new Promise((resolve, reject) => {
      holder.stdout.on('data', chunk => { if (String(chunk).includes('held')) resolve(); });
      ended.then(() => reject(new Error('the holder ended early')));
    });
    const refused = save();
    assert.notEqual(refused.status, 0, refused.output);
    assert.match(refused.output, /another install\.ps1, uninstall\.ps1 or sync\.ps1 run/);
    assert.deepEqual(readJson(stateFileOf(layout)), { other: 'AA' });
  } finally {
    holder.kill();
    await ended;
  }
  const saved = save();
  assert.equal(saved.status, 0, saved.output);
  assert.equal(Object.keys(readJson(stateFileOf(layout))).length, 2);
});

test('a sync-state.json another program holds open is not written over; a broken one is, with a warning', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'state-unreadable');
  const statePath = stateFileOf(layout);
  writeJson(statePath, { other: 'AA' });
  const save = "Save-SyncState ([ordered]@{ 'C:\\repo\\x.json' = 'text' })";
  const busy = runPwsh(['-Command', stateScript([
    '$FileReadWaitMilliseconds = 10', `$held = [IO.File]::Open(${quotePwsh(statePath)}, 'Open', 'ReadWrite', 'None')`,
    `try { ${save}; 'saved' } catch { "refused: $($_.Exception.Message)" }`,
    '"read: $((Read-SyncState 3> $null).Count)"',
    // the installer's own records are no broken JSON either: nothing is set aside
    '$Issues = [System.Collections.Generic.List[string]]::new(); $DryRun = $false; $Timestamp = "test"',
    `try { Read-OwnJsonFile ${quotePwsh(statePath)} } catch { "own record refused, issues=$($Issues.Count)" }`, '$held.Dispose()',
  ])], scratchEnv(layout));
  assert.equal(busy.status, 0, busy.output);
  assert.match(busy.output, /^refused: .*sync-state\.json could not be read and was left as it is/m);
  assert.match(busy.output, /^read: 0\r?$/m);
  assert.match(busy.output, /^own record refused, issues=0\r?$/m);
  assert.deepEqual(readJson(statePath), { other: 'AA' });

  fs.writeFileSync(statePath, '{"a": "AB');
  const broken = runPwsh(['-Command', stateScript([save])], scratchEnv(layout));
  assert.equal(broken.status, 0, broken.output);
  assert.match(broken.output, /WARNING: .*sync-state\.json holds no valid JSON record and is written anew/);
  assert.equal(Object.keys(readJson(statePath)).length, 1);
});

test('a render that ends well but left no complete tree is an issue, not a tree to install from', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'render-incomplete');
  const repoDir = path.join(path.dirname(layout.selection), 'repo');
  const render = script => {
    fs.mkdirSync(path.join(repoDir, 'tools'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'tools', 'render.mjs'), script);
    return runPwsh(['-Command', stateScript([
      `$RepoDir = ${quotePwsh(repoDir)}; $StagingDir = ${quotePwsh(path.join(repoDir, 'staging'))}; $TreeDir = ''; $ClientManifest = $null`,
      '$Issues = [System.Collections.Generic.List[string]]::new()', 'function Get-ConfigDirOverride { return $null }',
      '"tree: $(Get-ClientTree \'claude\' \'install.ps1\')"', '$Issues',
    ])], scratchEnv(layout));
  };
  const written = marker => `import fs from 'node:fs'; fs.mkdirSync(process.argv[3], { recursive: true }); fs.writeFileSync(process.argv[3] + '/${marker}', '');`;
  for (const script of ['', written('CLAUDE.md')]) {
    const incomplete = render(script);
    assert.equal(incomplete.status, 0, incomplete.output);
    assert.match(incomplete.output, /^tree: \r?$/m);
    assert.match(incomplete.output, /^claude: render wrote no complete tree to .*tree-claude; run node tools\\render\.mjs claude <output folder> in the repo to see why, then run install\.ps1 again\r?$/m);
  }
  assert.match(render(written('.rendered')).output, /^tree: .*tree-claude\r?$/m);
});

// RR-INST-04: a hard-linked config is written in place, so the link to the other copy stays.
test('Write-Utf8LfFile writes through a hard link instead of replacing it (RR-INST-04)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'hard-link');
  const linked = path.join(layout.home, 'dotfiles.json');
  const config = path.join(layout.home, 'settings.json');
  fs.writeFileSync(linked, 'old\n');
  fs.linkSync(linked, config);
  const script = [
    '$ErrorActionPreference = "Stop"',
    `. '${path.join(REPO_DIR, 'installer', 'common.ps1')}'`,
    `Write-Utf8LfFile '${config}' "new\`r\`nline"`,
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout));
  assert.equal(result.status, 0, result.output);
  assert.equal(fs.readFileSync(linked, 'utf8'), 'new\nline', 'the other name of the file sees the write');
  assert.equal(fs.readFileSync(config, 'utf8'), 'new\nline');
  assert.deepEqual(fs.readdirSync(layout.home).filter(name => name.includes('.tmp-')), [], 'no temp file is left');
});

test('a repo-files.json entry that leads outside the config folder is left alone, named and dropped from the record', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'record-outside');
  assert.equal(installClaude(layout).status, 0);
  const outside = path.join(layout.home, 'outside.txt');
  fs.writeFileSync(outside, 'mine\n');
  const recordPath = path.join(layout.claude, 'repo-files.json');
  writeJson(recordPath, { ...readJson(recordPath), '..\\outside.txt': sha256('mine\n') });
  const result = installClaude(layout);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^- .*repo-files\.json names \.\.\\outside\.txt, which is outside /m);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
  assert.deepEqual(backupsOf(layout.home, 'outside.txt'), []);
  assert.ok(!('..\\outside.txt' in readJson(recordPath)), 'the entry left the record');
});

test('an issue collected before a run stops is still printed (R4-ININSTALL-09)', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'issue-before-stop');
  fs.mkdirSync(path.dirname(layout.selection), { recursive: true });
  fs.writeFileSync(layout.selection, '{ broken');
  const result = installClaude(layout, ['-Optional', 'no-such-tool']);
  assert.notEqual(result.status, 0, result.output);
  assert.match(result.output, /set aside as/);
});
