// install.ps1 -Repo and uninstall.ps1 -Repo: scratch repos in a scratch home. What tools/install-repo.mjs writes is tested in
// tests/tools/install-repo.test.mjs; here are the parameters, this PC's list, the Git step and the questions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, fileHashes, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runPwsh, scratchEnv, writeJson } from './helpers.mjs';

const INSTALL = path.join(REPO_DIR, 'install.ps1');
const UNINSTALL = path.join(REPO_DIR, 'uninstall.ps1');
const CHOICE = ['.claude', 'tailor-agents.json'];
const LOCK = ['.claude', 'tailor-agents.lock.json'];
const options = { skip: noPwsh };
let scratchRoot;
let homeCount = 0;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

const freshHome = () => newHome(scratchRoot, `home ${homeCount += 1}`);

function git(folder, ...args) {
  const result = spawnSync('git', ['-C', folder, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// A repo with one commit, pushed to a bare remote beside it.
function makeRepo(layout, name, files = { 'App.sln': '' }) {
  const folder = path.join(layout.home, 'repos', name);
  const remote = path.join(layout.home, 'remotes', `${name}.git`);
  fs.mkdirSync(folder, { recursive: true });
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  git(folder, 'init', '-q', '-b', 'main');
  git(folder, 'config', 'user.name', 't');
  git(folder, 'config', 'user.email', 't@example.invalid');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }
  git(folder, 'add', '-A');
  git(folder, 'commit', '-q', '-m', 'start');
  git(folder, 'remote', 'add', 'origin', remote);
  git(folder, 'push', '-q', '-u', 'origin', 'main');
  return folder;
}

const run = (layout, script, ...args) => runPwsh(['-File', script, ...args], scratchEnv(layout));
const listFile = layout => path.join(path.dirname(layout.selection), 'repos.json');
const remoteHead = folder => git(folder, 'ls-remote', 'origin', 'main').slice(0, 40);

// Runs functions of installer/repos.ps1 as in a console, with the answers in order; an unanswered question fails.
function runAsked(layout, answers, command) {
  const script = [
    "$ErrorActionPreference = 'Stop'; Set-StrictMode -Version 3.0",
    `$RepoDir = ${quotePwsh(REPO_DIR)}; $TreeDir = ''; $DryRun = $false; $Timestamp = 'test'; $KnownClients = @('claude', 'opencode', 'copilot', 'codex')`,
    '$Issues = [System.Collections.Generic.List[string]]::new()',
    '$Counts = [ordered]@{ created = 0; replaced = 0; backedUp = 0; unchanged = 0 }',
    ". (Join-Path $RepoDir 'installer\\common.ps1'); . (Join-Path $RepoDir 'installer\\repos.ps1')",
    `$answers = [System.Collections.Queue]::new(@(${answers.map(quotePwsh).join(',')}))`,
    'function Test-InteractiveConsole { $true }',
    'function Read-Host([string]$Prompt) { if ($answers.Count -eq 0) { throw "no answer left for: $Prompt" }; $answer = $answers.Dequeue(); "? $Prompt -> $answer" | Out-Host; $answer }',
    command,
    '$Issues | ForEach-Object { "issue: $_" }',
    'if ($answers.Count -gt 0) { "left over: $($answers -join \',\')" }',
  ].join('\n');
  const file = path.join(layout.temp, 'asked.ps1');
  fs.writeFileSync(file, script);
  return runPwsh(['-File', file], scratchEnv(layout));
}

test('a dry run writes nothing; a real one proposes the parts, is remembered and -Repo all updates it', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'my app');
  const before = fileHashes(folder);
  const dry = run(layout, INSTALL, '-Repo', folder, '-DryRun');
  assert.equal(dry.status, 0, dry.output);
  assert.match(dry.output, /would write \d+ files.*parts: core, dotnet/);
  assert.deepEqual(fileHashes(folder), before);
  assert.ok(!fs.existsSync(listFile(layout)));

  const real = run(layout, INSTALL, '-Repo', folder, '-Workflow', 'test_scope=related,push=auto');
  assert.equal(real.status, 0, real.output);
  assert.match(real.output, /not committed; later: node/);
  assert.deepEqual(readJson(path.join(folder, ...CHOICE)), { packs: ['core', 'dotnet'] });
  assert.equal(readJson(path.join(folder, '.agents', 'project', 'workflow.json')).push, 'auto');
  assert.deepEqual(readJson(listFile(layout)).repos, [folder]);
  assert.ok(!fs.existsSync(layout.claude), 'this PC\'s own set-up is not touched');

  writeJson(listFile(layout), { repos: [folder, path.join(layout.home, 'repos', 'gone')] });
  const all = run(layout, INSTALL, '-Repo', 'all');
  assert.match(all.output, /issue: no folder .*gone/);
  assert.match(all.output, /wrote 0 files, removed 0/);
  assert.equal(all.status, 1);
});

test('-Git Commit commits the set-up of several repos and never pushes', options, () => {
  const layout = freshHome();
  const folders = ['one', 'two'].map(name => makeRepo(layout, name));
  const heads = folders.map(remoteHead);
  fs.writeFileSync(path.join(folders[0], 'App.sln'), 'being edited\n');
  const result = run(layout, INSTALL, '-Repo', folders.join(','), '-Packs', 'python', '-Clients', 'claude,codex', '-Git', 'Commit');
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(readJson(path.join(folders[0], ...CHOICE)).clients, ['claude', 'codex']);
  assert.equal(git(folders[0], 'status', '--porcelain'), ' M App.sln\n');
  assert.equal(git(folders[1], 'status', '--porcelain'), '');
  assert.deepEqual(readJson(path.join(folders[1], ...CHOICE)).packs, ['core', 'python']);
  assert.deepEqual(folders.map(remoteHead), heads);
});

test('wrong parameters and folders stop before anything is written', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one');
  const before = fileHashes(folder);
  fs.mkdirSync(path.join(folder, 'inner'));
  for (const [args, message] of [
    [['-Repo', path.join(folder, 'inner')], /not the top folder of a Git repo/],
    [['-Repo', path.join(folder, 'missing')], /no folder/],
    [['-Scope', 'Repo'], /needs -Repo/],
    [['-Scope', 'Pc', '-Repo', folder], /-Repo goes with/],
    [['-Clients', 'claude', '-Packs', 'dotnet'], /go with -Repo/],
    [['-Repo', folder, '-Clients', 'cursor'], /no client cursor/],
    [['-Repo', folder, '-Git', 'Ask'], /needs a console/],
    [['-Repo', folder, '-Packs', 'dotnett'], /no pack dotnett/],
    [['-Repo', folder, '-Workflow', 'push=maybe'], /workflow settings/],
    [['-Repo', REPO_DIR], /not inside the scratch home/],
  ]) {
    const result = run(layout, INSTALL, ...args);
    assert.notEqual(result.status, 0, args.join(' '));
    assert.match(result.output.replace(/\s*\r?\n\s*\|?\s*/g, ' '), message);
  }
  assert.deepEqual(fileHashes(folder), before);
  assert.match(run(layout, UNINSTALL, '-Repo', folder, '-Clients', 'claude').output, /-Repo goes alone/);
});

test('both: this PC and a repo in one run', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one');
  const result = run(layout, INSTALL, '-Scope', 'Both', '-Clients', 'claude', '-Repo', folder, '-SkipToolkit', '-SkipPlugins', '-SkipApp');
  assert.equal(result.status, 0, result.output);
  assert.ok(fs.existsSync(path.join(layout.claude, 'repo-files.json')));
  assert.ok(fs.existsSync(path.join(folder, ...LOCK)));
});

test('uninstall.ps1 -Repo takes the set-up out, keeps the repo\'s own files and forgets the repo', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one', { 'App.sln': '', '.claude/project-profile.md': '# Facts\n' });
  const before = git(folder, 'ls-files');
  run(layout, INSTALL, '-Repo', folder, '-Git', 'Commit');
  const dry = run(layout, UNINSTALL, '-Repo', 'all', '-DryRun');
  assert.match(dry.output, /would remove \d+ files/);
  assert.ok(fs.existsSync(path.join(folder, ...LOCK)));
  const result = run(layout, UNINSTALL, '-Repo', 'all', '-Git', 'Commit');
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /kept \(the repo's own\): \.claude\/project-profile\.md/);
  assert.equal(git(folder, 'ls-files'), before);
  assert.equal(git(folder, 'status', '--porcelain'), '');
  assert.deepEqual(readJson(listFile(layout)).repos, []);

  writeJson(listFile(layout), { repos: [path.join(layout.home, 'gone')] });
  assert.equal(run(layout, UNINSTALL, '-Repo', path.join(layout.home, 'gone')).status, 0);
  assert.deepEqual(readJson(listFile(layout)).repos, []);
});

test('console: the scope, the repo, its parts, the workflow, then commit and push', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one');
  const command = "if ((Resolve-InstallScope '' @() $false) -ne 'Repo') { throw 'scope' }; Install-RepoSet @(Read-RepoChoice) @() @() @() ''";
  const result = runAsked(layout, ['2', 'nowhere', folder, '2', 'cursor', 'claude copilot', 'dotnett', 'dotnet, web', 'y', 'y'], command);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /found dotnet \(App\.sln\)/);
  assert.match(result.output, /no part dotnett/);
  assert.match(result.output, /no assistant cursor/);
  assert.ok(fs.existsSync(path.join(folder, '.github', 'hooks', 'tailor-agents.json')));
  assert.match(result.output, /pushed to origin\/main/);
  assert.doesNotMatch(result.output, /left over|issue:/);
  assert.deepEqual(readJson(path.join(folder, ...CHOICE)).packs, ['core', 'dotnet', 'web']);
  assert.equal(readJson(path.join(folder, '.agents', 'project', 'workflow.json')).test_scope, 'related');
  assert.equal(remoteHead(folder), git(folder, 'rev-parse', 'HEAD').trim());
});

test('console: a push names other commits, and a live site asks for the repo\'s name', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'site');
  const head = remoteHead(folder);
  git(folder, 'commit', '-q', '--allow-empty', '-m', 'not pushed yet');
  writeJson(path.join(folder, ...CHOICE), { packs: ['core'], pushDeploys: true });
  const command = `Install-RepoSet @(${quotePwsh(folder)}) @() @() @('push=auto') ''`;
  const refused = runAsked(layout, ['y', 'y'], command);
  assert.match(refused.output, /also holds 1 earlier commit[\s\S]*not pushed yet/);
  assert.match(refused.output, /REDEPLOYS THE LIVE SITE/);
  assert.match(refused.output, /not pushed; later/);
  assert.equal(remoteHead(folder), head);

  fs.appendFileSync(path.join(folder, ...CHOICE), ' ');
  const pushed = runAsked(layout, ['y', 'site'], command);
  assert.match(pushed.output, /pushed to origin\/main/);
  assert.notEqual(remoteHead(folder), head);
});

test('console: own edits in a shared file are never committed', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one', { 'App.sln': '', '.claude/settings.json': '{}' });
  fs.writeFileSync(path.join(folder, '.claude', 'settings.json'), '{"env":{"MINE":"1"}}');
  const result = runAsked(layout, ['1'], `Install-RepoSet @(${quotePwsh(folder)}) @('claude') @('core') @() ''`);
  assert.match(result.output, /not committed, \.claude\/settings\.json also holds changes of your own/);
  assert.equal(git(folder, 'rev-list', '--count', 'HEAD').trim(), '1');
});

test('in a desktop app\'s own container a repo installs, and the list is left alone', options, () => {
  const layout = freshHome();
  const folder = makeRepo(layout, 'one');
  const name = /\$PackagedTestVariable = '(\w+)'/.exec(fs.readFileSync(path.join(REPO_DIR, 'installer', 'common.ps1'), 'utf8'))[1];
  const result = runPwsh(['-File', INSTALL, '-Repo', folder], scratchEnv(layout, { [name]: '1' }));
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /the list for -Repo all was not changed/);
  assert.ok(!fs.existsSync(listFile(layout)));
});
