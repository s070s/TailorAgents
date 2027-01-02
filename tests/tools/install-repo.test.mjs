// tools/install-repo.mjs: the set-up inside a repo, for cloud sessions, in scratch repos and scratch homes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { choosePart, commitRepo, removePcCopies, removeRepo } from '../../tools/install-repo.mjs';
import { filterGuideTable, helperFacts } from '../../tools/repo-clients.mjs';
import { cloudHooks, mergeSettings } from '../../tools/repo-settings.mjs';
import { REPO_DIR, hookEnvironment } from '../support/rendered-clients.mjs';
import { LOCK, PACKS, git, makeRepo } from '../support/scratch-repo.mjs';

// A hook as Claude Code starts it from the repo's settings.json.
function runHook(repo, hookFile, input, environment) {
  const env = hookEnvironment(repo.root, {
    HOME: repo.homeDir, USERPROFILE: repo.homeDir, CLAUDE_CONFIG_DIR: null, CLAUDE_CODE_REMOTE: null, COPILOT_CLI: null, CLAUDE_PROJECT_DIR: repo.repoDir, ...environment,
  });
  const script = `require(${JSON.stringify(path.join(repo.repoDir, '.claude', 'hooks', 'cloud-hook.cjs'))})`;
  return spawnSync(process.execPath, ['-e', script, hookFile], { cwd: repo.repoDir, env, input: JSON.stringify({ cwd: repo.repoDir, session_id: 'test', ...input }), encoding: 'utf8' });
}

test('every pack installs: each name it lists exists', () => {
  const repo = makeRepo({ packs: Object.keys(PACKS), setup: { NODE_MAJOR: '24', GODOT_VERSION: '4.7.2' } });
  const result = repo.install();
  assert.deepEqual(result.kept, []);
  for (const pack of Object.values(PACKS)) {
    for (const skill of pack.skills ?? []) assert.ok(repo.has(`.claude/skills/${skill}/SKILL.md`), skill);
    for (const agent of pack.agents ?? []) assert.ok(repo.has(`.claude/agents/${agent}.md`), agent);
  }
});

test('a repo gets the parts of its packs and no others', () => {
  const repo = makeRepo({ packs: ['core', 'dotnet'], without: ['tdd'] });
  repo.install();
  assert.ok(repo.has('.claude/rules/csharp.md'));
  assert.ok(repo.has('.claude/skills/tech-guides/software/csharp-dotnet.md'));
  assert.ok(!repo.has('.claude/skills/tech-guides/games/godot.md'));
  assert.ok(!repo.has('.claude/skills/game-dev'));
  assert.ok(!repo.has('.claude/skills/tdd'));
  assert.ok(!repo.has('.claude/agents/media-maker.md'));
  const guideTable = repo.read('.claude/skills/tech-guides/SKILL.md');
  assert.match(guideTable, /csharp-dotnet\.md/);
  assert.doesNotMatch(guideTable, /godot\.md|## Video games/);
  assert.ok(JSON.parse(repo.read('.mcp.json')).mcpServers['microsoft-learn']);
});

test('the installed texts name no folder of the PC and hold no open slot', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const rules = repo.read('.claude/rules/tailor-agents.md');
  assert.match(rules, /^# How these rules apply in this repo/);
  assert.doesNotMatch(rules, /\$env:TEMP|~\/\.claude\/(rules|agents)\//);
  assert.ok(!repo.has('.claude/project/README.md'), 'a repo may keep its own records in .claude/project');
  assert.ok(repo.has('.claude/tailor-agents/project/task-template.jsonc'));
});

test('a wrong name in the choice stops the install before anything is written', () => {
  for (const config of [{ packs: ['dotnett'] }, { packs: ['core'], skills: ['no-such-skill'] }, { pack: ['core'] }, { packs: ['node'], setup: { NODE_MAJOR: '24; rm x' } }]) {
    const repo = makeRepo(config);
    assert.throws(() => repo.install(), /tailor-agents\.json/);
    assert.ok(!repo.has(LOCK));
  }
});

test('a second run changes nothing; an update keeps what the repo changed and removes what is no longer chosen', () => {
  const repo = makeRepo({ packs: ['core', 'game'] });
  repo.install();
  git(repo.repoDir, 'add', '-A');
  assert.equal(repo.install().written, 0);
  assert.equal(git(repo.repoDir, 'diff', '--name-only'), '');

  const changed = '.claude/skills/orient/SKILL.md';
  fs.appendFileSync(path.join(repo.repoDir, changed), 'own line\n');
  fs.writeFileSync(path.join(repo.repoDir, '.claude/tailor-agents.json'), JSON.stringify({ packs: ['core'] }));
  const result = repo.install();
  assert.deepEqual(result.kept, [changed]);
  assert.match(repo.read(changed), /own line/);
  assert.ok(!repo.has('.claude/skills/game-dev'), 'its files and its folder are gone');
  assert.deepEqual(repo.install().kept, [changed], 'the changed file stays known');
});

test('the hashes of the lock do not look like keys to a secret scanner', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  for (const hash of Object.values(JSON.parse(repo.read(LOCK)).files)) assert.match(hash, /^sha256:[0-9a-f]{64}$/);
});

test('CRLF from a checkout is no change', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const file = path.join(repo.repoDir, '.claude/skills/orient/SKILL.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
  assert.deepEqual(repo.install().kept, []);
});

test('a file the repo already has under that name is kept', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.claude/agents/tester.md': 'own tester\n' });
  assert.deepEqual(repo.install().kept, ['.claude/agents/tester.md']);
  assert.equal(repo.read('.claude/agents/tester.md'), 'own tester\n');
});

test('each helper gets the facts of the project profile that are for it', () => {
  const profile = '# Profile\n\n## For every helper\n\nTests: `npm test`.\n\n## People\n\nprivate\n\n## For tester\n\nNo e2e.\n';
  assert.equal(helperFacts(profile, 'tester'), 'Tests: `npm test`.\n\nNo e2e.');
  const repo = makeRepo({ packs: ['core'] }, { '.claude/project-profile.md': profile });
  repo.install();
  assert.match(repo.read('.claude/agents/tester.md'), /## This repo\n\nTests: `npm test`\.\n\nNo e2e\.\n$/);
  assert.doesNotMatch(repo.read('.claude/agents/reviewer.md'), /No e2e|private/);
});

test('settings: the repo keeps its own keys, deny rules and hooks; ours are not doubled', () => {
  const source = { env: { CI: 'true', PAGER: 'cat' }, attribution: { commit: '' }, outputStyle: 'Concise', model: 'x', permissions: { allow: ['Bash'], deny: ['A'] },
    hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "~/.claude/hooks/cc/stop.js"', timeout: 20 }] }], SessionEnd: [{ hooks: [{ type: 'command', command: 'node "~/.claude/hooks/cc/sweep.js"' }] }] } };
  const own = { env: { CI: 'false' }, permissions: { allow: ['Read'], deny: ['B'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'own' }] }] } };
  const once = mergeSettings(own, source, false);
  assert.deepEqual(mergeSettings(once, source, false), once);
  assert.deepEqual(once.env, { CI: 'false', PAGER: 'cat' });
  assert.deepEqual(once.permissions, { allow: ['Read'], deny: ['B', 'A'] });
  assert.equal(once.hooks.Stop.length, 2);
  assert.equal(once.hooks.SessionEnd, undefined);
  assert.equal(once.model, undefined);
});

// The hook commands as text: one form for every shell, because Copilot CLI reads .claude/settings.json too and starts
// `command` in PowerShell on Windows, without `args` (docs/CLIENT-FACTS.md).
test('a hook starts from its command alone, in every shell', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const handlers = Object.values(JSON.parse(repo.read('.claude/settings.json')).hooks).flat().flatMap(entry => entry.hooks);
  assert.ok(handlers.length > 0);
  for (const handler of handlers) assert.equal(handler.args, undefined);
  const command = handlers.find(handler => handler.command.endsWith(' pre-read.js')).command;
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Read', cwd: repo.repoDir, session_id: 'test', tool_input: { file_path: path.join(repo.repoDir, '.env') } });
  const shells = [['bash', '-c'], ['pwsh', '-NoProfile', '-NonInteractive', '-Command']].filter(([name]) => spawnSync(name, ['--version']).status === 0);
  const environment = { HOME: repo.homeDir, USERPROFILE: repo.homeDir, CLAUDE_CONFIG_DIR: null, CLAUDE_CODE_REMOTE: 'true', COPILOT_CLI: null };
  for (const projectDir of [repo.repoDir, null]) {
    const env = hookEnvironment(repo.root, { ...environment, CLAUDE_PROJECT_DIR: projectDir });
    for (const [name, ...args] of shells) assert.notEqual(spawnSync(name, [...args, command], { cwd: repo.repoDir, env, input }).status, 0, name);
    assert.equal(spawnSync(command, { shell: true, cwd: repo.repoDir, env, input }).status, 2, 'the default shell');
  }
});

test('an update replaces the hooks of an earlier install, which had args', () => {
  const source = { env: {}, permissions: { deny: [] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "~/.claude/hooks/cc/stop.js"' }] }] } };
  const earlier = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/hooks/cloud-hook.cjs', 'stop.js'] }] }] } };
  assert.deepEqual(mergeSettings(earlier, source, false).hooks, cloudHooks(source.hooks, false));
});

test('the hooks do nothing in Copilot CLI, which reads the same settings file', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const result = runHook(repo, 'pre-bash.js', { toolName: 'powershell' }, { CLAUDE_CODE_REMOTE: 'true', COPILOT_CLI: '1' });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});

test('the rules are left out on a PC that has the global ones', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  assert.ok(!repo.has('.claude/settings.local.json'));
  fs.mkdirSync(path.join(repo.homeDir, '.claude'));
  fs.writeFileSync(path.join(repo.homeDir, '.claude', 'CLAUDE.md'), 'rules\n');
  repo.install();
  const [excluded] = JSON.parse(repo.read('.claude/settings.local.json')).claudeMdExcludes;
  assert.ok(excluded.endsWith('repo/.claude/rules/tailor-agents.md'));
});

const configFile = (repo, name) => path.join(repo.homeDir, '.claude', name);

function writeConfigFile(repo, name, text) {
  fs.mkdirSync(path.dirname(configFile(repo, name)), { recursive: true });
  fs.writeFileSync(configFile(repo, name), text);
}

test('on a PC with the global set-up every hook is silent and writes nothing', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  writeConfigFile(repo, 'repo-files.json', '{}');
  for (const hookFile of ['session-start.js', 'pre-bash.js', 'setup']) {
    const result = runHook(repo, hookFile, { tool_name: 'Bash', tool_input: { command: 'git reset --hard' } });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', ''], hookFile);
  }
  assert.deepEqual(fs.readdirSync(path.join(repo.homeDir, '.claude')), ['repo-files.json']);
});

test('on a PC without the global set-up the guards run, and a file of the person is never replaced', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.agents/project/workflow.json': '{"push":"auto"}' });
  repo.install();
  writeConfigFile(repo, 'scripts/heavy.mjs', 'mine\n');
  const start = () => runHook(repo, 'session-start.js', { hook_event_name: 'SessionStart', source: 'startup' });
  const first = start();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /workflow: /);
  assert.equal(fs.readFileSync(configFile(repo, 'scripts/heavy.mjs'), 'utf8'), 'mine\n');
  assert.ok(fs.existsSync(configFile(repo, 'tailor-agents/skills/orient/SKILL.md')));

  // a newer install of the repo updates what the launcher wrote, not what was edited since
  const workflowScript = path.join(repo.repoDir, '.claude', 'scripts', 'workflow.mjs');
  fs.appendFileSync(workflowScript, '// newer\n');
  fs.appendFileSync(configFile(repo, 'hooks/cc/stop.js'), '// edited\n');
  fs.appendFileSync(path.join(repo.repoDir, '.claude', 'hooks', 'cc', 'stop.js'), '// newer\n');
  start();
  assert.match(fs.readFileSync(configFile(repo, 'scripts/workflow.mjs'), 'utf8'), /\/\/ newer\n$/);
  assert.match(fs.readFileSync(configFile(repo, 'hooks/cc/stop.js'), 'utf8'), /\/\/ edited\n$/);

  const refused = runHook(repo, 'pre-read.js', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(repo.repoDir, '.env') } });
  assert.equal(refused.status, 2);
  git(repo.repoDir, 'checkout', '-q', '-b', 'work/one');
  const push = runHook(repo, 'pre-bash.js', { hook_event_name: 'PreToolUse', permission_mode: 'default', tool_name: 'Bash', tool_input: { command: 'git push origin work/one' } });
  assert.ok(push.status !== 0 || push.stdout !== '', 'push=auto without a question is for the cloud only');
});

test('in a cloud session the start puts the scripts into the config dir and shows the repo\'s workflow', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.agents/project/workflow.json': '{"push":"auto"}' });
  repo.install();
  const result = runHook(repo, 'session-start.js', { hook_event_name: 'SessionStart', source: 'startup' }, { CLAUDE_CODE_REMOTE: 'true' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /workflow: .*push=auto/);
  assert.doesNotMatch(result.stdout, /pc-profile|install\.ps1/);
  assert.ok(fs.existsSync(path.join(repo.homeDir, '.claude', 'scripts', 'heavy.mjs')));
  assert.ok(fs.existsSync(path.join(repo.homeDir, '.claude', 'project', 'task-template.jsonc')));
  assert.ok(fs.existsSync(path.join(repo.homeDir, '.claude', 'tailor-agents', 'skills', 'orient', 'SKILL.md')));
  const again = runHook(repo, 'session-start.js', { hook_event_name: 'SessionStart', source: 'resume' }, { CLAUDE_CODE_REMOTE: 'true' });
  assert.doesNotMatch(again.stdout, /could not be put/);
});

test('in a cloud session the guards refuse what they refuse on a PC', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const cloud = { CLAUDE_CODE_REMOTE: 'true' };
  const refused = runHook(repo, 'pre-read.js', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(repo.repoDir, '.env') } }, cloud);
  assert.equal(refused.status, 2);
  const allowed = runHook(repo, 'pre-read.js', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(repo.repoDir, 'README.md') } }, cloud);
  assert.equal(allowed.status, 0, allowed.stderr);
});

test('the hooks run in a repo whose package.json says "type": "module"', () => {
  const repo = makeRepo({ packs: ['core'] }, { 'package.json': '{"type":"module"}' });
  repo.install();
  const result = runHook(repo, 'session-start.js', { hook_event_name: 'SessionStart', source: 'startup' }, { CLAUDE_CODE_REMOTE: 'true' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /workflow: /);
});

test('push=auto: only a plain push of the own working branch needs no question', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.agents/project/workflow.json': '{"push":"auto"}' });
  repo.install();
  git(repo.repoDir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'start');
  const asks = (command, input = {}) => {
    const result = runHook(repo, 'pre-bash.js', { hook_event_name: 'PreToolUse', permission_mode: 'default', tool_name: 'Bash', tool_input: { command }, ...input }, { CLAUDE_CODE_REMOTE: 'true' });
    return result.status !== 0 || result.stdout !== '';
  };
  assert.ok(asks('git push origin main'), 'the main branch');
  git(repo.repoDir, 'checkout', '-q', '-b', 'work/one');
  assert.ok(!asks('git push -u origin work/one'));
  assert.ok(!asks('git status -sb'));
  for (const command of ['git push', 'git push origin main', 'git push origin heads/main', 'git push origin work/one:main', 'git push --force origin work/one',
    'git push origin +work/one', 'git push origin work/two', 'git push other work/one', 'git push origin work/one && git push origin main']) assert.ok(asks(command), command);
  assert.ok(asks('git push origin work/one', { permission_mode: 'plan' }), 'plan mode');
  fs.writeFileSync(path.join(repo.repoDir, '.agents/project/workflow.json'), '{"push":"ask"}');
  assert.ok(asks('git push origin work/one'), 'push=ask');
});

test('a failing set-up step is named at the session start', { skip: spawnSync('bash', ['-c', 'true']).status !== 0 && 'needs bash' }, () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  const script = path.join(repo.repoDir, '.claude', 'cloud-setup.sh');
  fs.writeFileSync(script, 'echo "SDK missing"\nexit 1\n');
  assert.match(runHook(repo, 'setup', {}, { CLAUDE_CODE_REMOTE: 'true' }).stdout, /set-up incomplete[\s\S]*SDK missing/);
  fs.writeFileSync(script, 'echo fine\n');
  assert.equal(runHook(repo, 'setup', {}, { CLAUDE_CODE_REMOTE: 'true' }).stdout, '');
});

// Git Bash on Windows, never the WSL bash.exe that PATH may find first there.
function findBash() {
  if (process.platform !== 'win32') return spawnSync('bash', ['-c', 'true']).status === 0 ? 'bash' : null;
  const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  const candidate = execPath ? path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe') : '';
  return fs.existsSync(candidate) ? candidate : null;
}
const BASH = findBash();

// Every pack and every client: the set-up script holds all three steps.
function makeRepoWithEveryStep() {
  const repo = makeRepo({ packs: Object.keys(PACKS), clients: ['claude', 'copilot', 'opencode', 'codex'], setup: { NODE_MAJOR: '24', GODOT_VERSION: '4.7.2' } });
  repo.install();
  return repo;
}

test('the set-up script of all packs parses', { skip: !BASH && 'needs bash' }, () => {
  const repo = makeRepoWithEveryStep();
  const script = repo.read('.claude/cloud-setup.sh');
  for (const step of ['setup_node', 'setup_dotnet', 'setup_godot']) assert.match(script, new RegExp(`^${step}$`, 'm'));
  const parsed = spawnSync(BASH, ['-n', '.claude/cloud-setup.sh'], { cwd: repo.repoDir, encoding: 'utf8' });
  assert.equal(parsed.status, 0, parsed.stderr);
});

// The launcher folders hold no script today, so a made-up name asks for their rule. The skills' scripts of the other three
// clients lie outside these folders and have no rule of ours.
test('a checkout keeps LF in every shell script under .claude, and the three launcher folders have the same rule', () => {
  const repo = makeRepoWithEveryStep();
  git(repo.repoDir, 'add', '-A');
  const scripts = git(repo.repoDir, 'ls-files', '--', '.claude/*.sh').split('\n').filter(Boolean);
  assert.ok(scripts.includes('.claude/cloud-setup.sh') && scripts.some(name => name.startsWith('.claude/skills/')), scripts.join(' '));
  const launchers = ['.github', '.opencode', '.codex'].map(folder => `${folder}/tailor-agents/any.sh`);
  for (const line of git(repo.repoDir, 'check-attr', 'eol', '--', ...scripts, ...launchers).split('\n').filter(Boolean)) {
    assert.match(line, /: eol: lf$/);
  }
});

// The steps write under /opt, /usr/local and /tmp and call package managers: they run in a copy in which those three
// folders are in a scratch folder, with stand-ins for the programs first on PATH.
test('each set-up step installs what is missing, and a second run installs nothing', { skip: process.platform !== 'linux' && 'the steps are for Linux' }, () => {
  const repo = makeRepoWithEveryStep();
  const machine = path.join(repo.root, 'machine');
  const calls = path.join(machine, 'calls');
  const envFile = path.join(machine, 'env-file');
  for (const folder of ['bin', 'stand-ins', 'tmp', 'usr/local/bin']) fs.mkdirSync(path.join(machine, folder), { recursive: true });
  const program = (name, ...lines) => fs.writeFileSync(path.join(machine, name), ['#!/bin/sh', ...lines, ''].join('\n'), { mode: 0o755 });
  const log = name => `echo "${name} $*" >> "$CALLS"`;
  program('bin/node', 'echo v22.0.0');
  program('bin/npm', log('npm'), 'mkdir -p "$3/node_modules/node/bin"', 'cp "$STAND_INS/node" "$3/node_modules/node/bin/node"');
  program('bin/curl', log('curl'), 'for output; do :; done', 'case "$4" in *dotnet-install.sh) cp "$STAND_INS/dotnet-install" "$output";; *) echo zip > "$output";; esac');
  program('bin/unzip', log('unzip'), 'mkdir -p "$4"', 'cp "$STAND_INS/godot" "$4/Godot_v4.7.2-stable_linux.x86_64"');
  program('bin/apt-get', log('apt-get'), 'exit 1');
  program('bin/dotnet', 'exit 1');
  program('stand-ins/node', 'echo v24.0.0');
  program('stand-ins/godot', 'echo 4.7.2.stable');
  program('stand-ins/dotnet-install', 'mkdir -p "$4"', 'cp "$STAND_INS/dotnet" "$4/dotnet"');
  program('stand-ins/dotnet', 'if [ "$1" = tool ]; then', log('dotnet'), 'mkdir -p "$HOME/.dotnet/tools"', 'cp "$STAND_INS/godot" "$HOME/.dotnet/tools/roslynator"', 'fi');
  const script = path.join(machine, 'cloud-setup.sh');
  fs.writeFileSync(script, repo.read('.claude/cloud-setup.sh').replace(/(?<![\w.])\/(opt|usr\/local|tmp)(?=\/)/g, `${machine}/$1`));
  const env = { PATH: `${path.join(machine, 'bin')}:/usr/bin:/bin`, HOME: repo.homeDir, CLAUDE_ENV_FILE: envFile, CALLS: calls, STAND_INS: path.join(machine, 'stand-ins') };
  const run = () => {
    fs.writeFileSync(calls, '');
    const result = spawnSync('bash', [script], { cwd: repo.repoDir, env, encoding: 'utf8', timeout: 60000 });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean).map(line => line.split(' ')[0]).sort();
  };
  assert.deepEqual(run(), ['curl', 'curl', 'dotnet', 'npm', 'unzip']);
  const exported = fs.readFileSync(envFile, 'utf8');
  for (const line of [`PATH="${machine}/opt/node-24/node_modules/node/bin:$PATH"`, `DOTNET_ROOT="${machine}/usr/local/dotnet"`, `GODOT=${machine}/usr/local/bin/godot`]) {
    assert.ok(exported.includes(`export ${line}\n`), `${line} in ${exported}`);
  }
  assert.deepEqual(run(), []);
});

test('the guide table loses a section without guides and keeps text without links', () => {
  const text = 'Intro\n\n## A\n| [one](a/one.md) | x |\n\n## B\n| [two](b/two.md) | y |\n\nAuthors: [f](guide-format.md)\n';
  const filtered = filterGuideTable(text, new Set(['a/one']));
  assert.match(filtered, /Intro[\s\S]*a\/one/);
  assert.doesNotMatch(filtered, /two/);
});

test('choosing: lists add to the packs, `without` takes away', () => {
  const packs = { p: { skills: ['a', 'c'], setup: ['x'], mcpServers: { docs: {}, other: {} } } };
  const chosen = choosePart({ packs: ['p'], skills: ['b'], without: ['a', 'docs'] }, packs);
  assert.deepEqual([...chosen.skills], ['c', 'b']);
  assert.deepEqual(Object.keys(chosen.mcpServers), ['other']);
  assert.deepEqual(Object.keys(packs.p.mcpServers), ['docs', 'other'], 'the packs stay as they are');
  assert.deepEqual(chosen.setup, ['x']);
});

const CONFIG = '.claude/tailor-agents.json';
const write = (repo, name, text) => fs.writeFileSync(path.join(repo.repoDir, name), text);

test('the packs of a run are written to the choice file; auto keeps an earlier choice', () => {
  const repo = makeRepo({}, { 'App.sln': '' });
  fs.rmSync(path.join(repo.repoDir, CONFIG));
  assert.throws(() => repo.install(), /--packs/);
  repo.install({ packs: ['auto'] });
  assert.deepEqual(JSON.parse(repo.read(CONFIG)), { packs: ['core', 'dotnet'] });
  write(repo, CONFIG, JSON.stringify({ packs: ['core'], skills: ['game-dev'] }));
  repo.install({ packs: ['auto'] });
  assert.deepEqual(JSON.parse(repo.read(CONFIG)), { packs: ['core'], skills: ['game-dev'] });
  repo.install({ packs: ['python'] });
  assert.deepEqual(JSON.parse(repo.read(CONFIG)), { packs: ['core', 'python'], skills: ['game-dev'] });
});

test('workflow settings are written by the script that knows them; a wrong one stops the install', () => {
  const repo = makeRepo({ packs: ['core'] });
  assert.throws(() => repo.install({ workflow: ['test_scope=never-heard-of'] }), /workflow settings/);
  assert.ok(!repo.has(LOCK));
  repo.install({ workflow: ['test_scope=related', 'push=auto'] });
  const settings = JSON.parse(repo.read('.agents/project/workflow.json'));
  assert.deepEqual([settings.test_scope, settings.push], ['related', 'auto']);
});

test('an update follows our changed values and never the repo\'s own', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.claude/settings.json': '{"env":{"PAGER":"less"},"permissions":{"deny":["Own"]}}' });
  repo.install();
  const settings = JSON.parse(repo.read('.claude/settings.json'));
  assert.equal(settings.env.PAGER, 'less');
  const lock = JSON.parse(repo.read(LOCK));
  assert.ok(!Object.hasOwn(lock.added.env, 'PAGER'));
  // a value and a rule an earlier version of ours had added
  settings.env.OLD_NAME = '1';
  settings.permissions.deny.push('Old');
  lock.added.env.OLD_NAME = '1';
  lock.added.deny.push('Old');
  write(repo, '.claude/settings.json', JSON.stringify(settings));
  write(repo, LOCK, JSON.stringify(lock));
  repo.install();
  const updated = JSON.parse(repo.read('.claude/settings.json'));
  assert.equal(updated.env.OLD_NAME, undefined);
  assert.ok(!updated.permissions.deny.includes('Old'));
  assert.ok(updated.permissions.deny.includes('Own'));
});

test('a removal leaves exactly the files and values of the repo', () => {
  const own = {
    'README.md': 'x\n', '.claude/settings.json': '{"env":{"PAGER":"less"},"hooks":{"Stop":[{"hooks":[{"type":"command","command":"own"}]}]}}',
    '.mcp.json': '{"mcpServers":{"mine":{"command":"x"}}}', '.claude/project-profile.md': '# Profile\n', '.claude/agents/mine.md': 'mine\n',
  };
  const repo = makeRepo({ packs: ['core', 'dotnet'] }, own);
  fs.mkdirSync(path.join(repo.homeDir, '.claude'));
  fs.writeFileSync(path.join(repo.homeDir, '.claude', 'CLAUDE.md'), 'rules\n');
  fs.rmSync(path.join(repo.repoDir, CONFIG));
  repo.commitAll();
  repo.install({ packs: ['dotnet'] });
  const result = removeRepo(repo.repoDir);
  assert.deepEqual(result.kept, ['.claude/project-profile.md']);
  for (const name of ['.claude/settings.json', '.mcp.json']) {
    assert.deepEqual(JSON.parse(repo.read(name)), JSON.parse(own[name]), name);
    write(repo, name, own[name]);
  }
  assert.equal(repo.status(), '');
  assert.ok(!repo.has('.claude/skills') && !repo.has('.claude/hooks') && !repo.has('.claude/settings.local.json'));
  assert.throws(() => removeRepo(repo.repoDir), /no set-up of TailorAgents/);
});

test('a removal keeps and names a file the repo changed, and works for an install without a record of its values', () => {
  const repo = makeRepo({ packs: ['core', 'dotnet'] });
  repo.install();
  const { files } = JSON.parse(repo.read(LOCK));
  write(repo, LOCK, JSON.stringify({ files }));
  fs.appendFileSync(path.join(repo.repoDir, '.claude/skills/orient/SKILL.md'), 'own line\n');
  assert.deepEqual(removeRepo(repo.repoDir, { dryRun: true }).kept, ['.claude/skills/orient/SKILL.md']);
  assert.ok(repo.has(LOCK), 'a dry run removes nothing');
  assert.deepEqual(removeRepo(repo.repoDir).kept, ['.claude/skills/orient/SKILL.md']);
  assert.equal(repo.status(), '?? .claude/skills/orient/SKILL.md\n');
});

test('a commit holds the files of the install and nothing else', () => {
  const repo = makeRepo({ packs: ['core'] }, { '.gitignore': '*.cjs\n', 'README.md': 'x\n' });
  repo.commitAll();
  write(repo, 'README.md', 'being edited\n');
  write(repo, 'new.txt', 'mine\n');
  assert.equal(repo.install({ workflow: ['push=auto'] }).commitBlock, null);
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), ' M README.md\n?? new.txt\n');
  const committed = git(repo.repoDir, 'ls-files');
  for (const name of ['.claude/hooks/cloud-hook.cjs', '.agents/project/workflow.json', LOCK]) assert.ok(committed.includes(name), name);
  assert.match(commitRepo(repo.repoDir).reason, /nothing to commit/);

  // an update, then a removal: both commit only what they changed
  const changed = '.claude/skills/orient/SKILL.md';
  fs.appendFileSync(path.join(repo.repoDir, changed), 'own line\n');
  repo.install({ packs: ['game'] });
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), ` M ${changed}\n M README.md\n?? new.txt\n`);
  removeRepo(repo.repoDir);
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), ` M ${changed}\n M README.md\n?? new.txt\n`);
  assert.doesNotMatch(git(repo.repoDir, 'ls-files'), /settings\.json|cloud-hook|lock/);
});

test('a server file that holds nothing of ours is no reason against a commit', () => {
  const own = '{\n  "mcpServers": { "mine": { "command": "node" } }\n}\n';
  const repo = makeRepo({ packs: ['core'] }, { 'README.md': 'x' });
  repo.commitAll();
  fs.writeFileSync(path.join(repo.repoDir, '.mcp.json'), own);
  assert.equal(repo.install().commitBlock, null);
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), '?? .mcp.json\n');
  assert.equal(repo.read('.mcp.json'), own);
});

test('no commit: staged changes, own edits in a shared file, a folder git ignores', () => {
  const staged = makeRepo({ packs: ['core'] }, { 'README.md': 'x\n' });
  staged.commitAll();
  write(staged, 'README.md', 'y\n');
  git(staged.repoDir, 'add', 'README.md');
  staged.install();
  assert.match(commitRepo(staged.repoDir).reason, /staged already \(README\.md\)/);
  assert.equal(git(staged.repoDir, 'diff', '--cached', '--name-only'), 'README.md\n');

  const edited = makeRepo({ packs: ['core'] }, { '.claude/settings.json': '{}' });
  edited.commitAll();
  write(edited, '.claude/settings.json', '{"env":{"MINE":"1"}}');
  assert.match(edited.install().commitBlock, /settings\.json also holds changes of your own/);
  assert.match(edited.install().commitBlock, /settings\.json/, 'a second run still says so');

  const ignored = makeRepo({ packs: ['core'] }, { '.gitignore': '.claude/\n' });
  ignored.install();
  assert.match(commitRepo(ignored.repoDir).reason, /git ignores/);
});

test('the copies on a PC go again, without the ones edited there', () => {
  const repo = makeRepo({ packs: ['core'] });
  repo.install();
  runHook(repo, 'session-start.js', { hook_event_name: 'SessionStart', source: 'startup' });
  fs.appendFileSync(configFile(repo, 'hooks/cc/stop.js'), '// edited\n');
  writeConfigFile(repo, 'mine.txt', 'mine\n');
  assert.deepEqual(removePcCopies({ homeDir: repo.homeDir }).kept, [configFile(repo, 'hooks/cc/stop.js')]);
  assert.deepEqual(fs.readdirSync(configFile(repo, '.')).toSorted(), ['hooks', 'mine.txt']);
});
