// The set-up inside a repo for GitHub Copilot, OpenCode and OpenAI Codex (tools/repo-clients.mjs, tools/repo-launcher):
// scratch repos and scratch homes; each client's own hook lines are run as that client runs them, without the client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { commitRepo, removePcCopies, removeRepo } from '../../tools/install-repo.mjs';
import { parseToml } from '../../tools/toml-merge.mjs';
import { hookEnvironment } from '../support/rendered-clients.mjs';
import { LOCK, PACKS, git, makeRepo } from '../support/scratch-repo.mjs';

const ALL = ['claude', 'copilot', 'opencode', 'codex'];
const CONFIG_DIRS = { copilot: '.copilot', opencode: '.config/opencode', codex: '.codex' };
const SECRET_FILE = `.${'env'}`;
const files = folder => (fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()) : []);

function environmentOf(repo, extra = {}) {
  return hookEnvironment(repo.root, {
    // a sweep these starts may begin stops nothing on this PC; a resumed session starts none, so none holds the scratch home
    AGENT_SWEEP_DRY: '1',
    HOME: repo.homeDir, USERPROFILE: repo.homeDir, COPILOT_HOME: null, CODEX_HOME: null, XDG_CONFIG_HOME: null, CLAUDE_CONFIG_DIR: null, ...extra,
  });
}

// One hook line as Copilot or Codex starts it.
function runLine(repo, shell, line, input) {
  const args = shell === 'bash' ? ['-c', line] : ['-NoProfile', '-NonInteractive', '-Command', line];
  return spawnSync(shell, args, { cwd: repo.repoDir, env: environmentOf(repo), input: JSON.stringify({ cwd: repo.repoDir, session_id: 'test', ...input }), encoding: 'utf8' });
}

const copilotLine = (repo, event, shell) => JSON.parse(repo.read('.github/hooks/tailor-agents.json')).hooks[event][0][shell];
const codexLine = (repo, event) => JSON.parse(repo.read('.codex/hooks.json')).hooks[event][0].hooks[0].command;
const SHELL_CALL = command => ({ tool_name: 'Bash', tool_input: { command } });

test('without a choice of clients a repo gets Claude Code only; each other client brings its own folders', () => {
  const repo = makeRepo({ packs: ['core'] });
  assert.deepEqual(repo.install().clients, ['claude']);
  for (const name of ['.github', '.opencode', '.codex', '.agents', 'AGENTS.md']) assert.ok(!repo.has(name), name);
  assert.deepEqual(repo.install({ clients: ['all'] }).clients, ALL);
  for (const folder of ['.github/skills', '.opencode/skills', '.agents/skills']) assert.ok(repo.has(`${folder}/orient/SKILL.md`), folder);
  for (const helper of ['.github/agents/reviewer.agent.md', '.opencode/agents/reviewer.md', '.codex/agents/reviewer.toml']) assert.ok(repo.has(helper), helper);
  assert.equal(repo.install().written, 0);
  repo.install({ clients: ['copilot'] });
  for (const name of ['.claude/skills', '.claude/settings.json', '.opencode', '.codex', '.agents', 'AGENTS.md']) assert.ok(!repo.has(name), name);
  assert.throws(() => repo.install({ clients: ['cursor'] }), /no client cursor/);
});

test('every pack installs for every client, and no text names a folder of the PC or holds an open slot', () => {
  const repo = makeRepo({ packs: Object.keys(PACKS), clients: ALL, setup: { NODE_MAJOR: '24', GODOT_VERSION: '4.7.2' } });
  assert.deepEqual(repo.install().kept, []);
  for (const folder of ['.github', '.opencode', '.codex', '.agents']) {
    for (const entry of files(path.join(repo.repoDir, folder))) {
      const name = path.join(entry.parentPath, entry.name);
      const text = fs.readFileSync(name, 'utf8');
      assert.doesNotMatch(text, /\{\{agents:|<CFG>|<TEMP>/, name);
      if (/\.(md|toml)$/.test(name)) assert.doesNotMatch(text, /\$env:TEMP\\(copilot|opencode|codex)|~\/\.(copilot|config\/opencode|codex)\/(agents|instructions)\//, name);
    }
  }
});

test('a repo gets the chosen parts only, and its helpers the facts of the profile', () => {
  const repo = makeRepo({ packs: ['core', 'dotnet'], without: ['tdd'], clients: ALL }, { '.claude/project-profile.md': "## For reviewer\n\nRun `just check`; '''quoted'''.\n" });
  repo.install();
  for (const folder of ['.github/skills', '.opencode/skills', '.agents/skills']) {
    assert.ok(!repo.has(`${folder}/tdd`) && !repo.has(`${folder}/game-dev`), folder);
    assert.ok(repo.has(`${folder}/tech-guides/software/csharp-dotnet.md`) && !repo.has(`${folder}/tech-guides/games/godot.md`), folder);
    assert.doesNotMatch(repo.read(`${folder}/tech-guides/SKILL.md`), /godot\.md/);
  }
  assert.ok(repo.has('.github/instructions/csharp.instructions.md') && !repo.has('.github/instructions/justfile.instructions.md'));
  for (const helper of ['.github/agents/reviewer.agent.md', '.opencode/agents/reviewer.md', '.codex/agents/reviewer.toml']) assert.match(repo.read(helper), /## This repo\n\nRun `just check`/);
  assert.match(parseToml(repo.read('.codex/agents/reviewer.toml')).data.developer_instructions, /```quoted```/);
  assert.doesNotMatch(repo.read('.codex/agents/planner.toml'), /## This repo/);
});

test('each client finds its rules, and the documentation servers in its own form', () => {
  const repo = makeRepo({ packs: ['core', 'dotnet'], clients: ALL });
  repo.install();
  assert.match(repo.read('.github/instructions/tailor-agents.instructions.md'), /^---\napplyTo: "\*\*"\n---\n+# How these rules apply in this repo/);
  const opencode = JSON.parse(repo.read('.opencode/opencode.json'));
  assert.ok(repo.has(opencode.instructions[0]));
  assert.deepEqual(opencode.mcp.servers['microsoft-learn'], { type: 'remote', url: 'https://learn.microsoft.com/api/mcp' });
  const codex = parseToml(repo.read('.codex/config.toml')).data;
  assert.equal(codex.mcp_servers['microsoft-learn'].url, 'https://learn.microsoft.com/api/mcp');
  for (const helper of Object.values(codex.agents)) assert.ok(repo.has(`.codex/${helper.config_file}`), helper.config_file);
  assert.deepEqual(Object.keys(codex.agents).toSorted(), files(path.join(repo.repoDir, '.codex/agents')).map(entry => path.basename(entry.name, '.toml')).toSorted());
  assert.ok(repo.has(/`(\.codex\/[^`]+)`/.exec(repo.read('AGENTS.md'))[1]));
});

test('AGENTS.md keeps its text and line ends; a removal leaves every file of the repo as it was', () => {
  const own = { 'AGENTS.md': '# Mine\r\n\r\nText\r\n', '.github/copilot-instructions.md': 'mine\n', '.claude/project-profile.md': '# Facts\n' };
  const repo = makeRepo({ packs: ['core'] }, own);
  fs.rmSync(path.join(repo.repoDir, '.claude/tailor-agents.json'));
  git(repo.repoDir, 'config', 'core.autocrlf', 'false');
  repo.commitAll();
  repo.install({ packs: ['core', 'dotnet'], clients: ['all'] });
  assert.ok(repo.read('AGENTS.md').startsWith(`${own['AGENTS.md']}\r\n<!-- >>> tailor-agents`));
  assert.doesNotMatch(repo.read('AGENTS.md'), /[^\r]\n/);
  const installed = repo.read('AGENTS.md');
  repo.install();
  assert.equal(repo.read('AGENTS.md'), installed);
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), '');
  removeRepo(repo.repoDir);
  for (const [name, text] of Object.entries(own)) assert.equal(repo.read(name), text, name);
  assert.ok(commitRepo(repo.repoDir).committed);
  assert.equal(repo.status(), '');
  assert.deepEqual(git(repo.repoDir, 'ls-files').split('\n').filter(Boolean), Object.keys(own).toSorted());
});

test('own text in AGENTS.md that is not committed stops the commit; without Codex the file is not looked at', () => {
  const repo = makeRepo({ packs: ['core'] }, { 'AGENTS.md': '# Mine\n' });
  repo.commitAll();
  fs.appendFileSync(path.join(repo.repoDir, 'AGENTS.md'), 'being written\n');
  assert.equal(repo.install({ clients: ['copilot'] }).commitBlock, null);
  assert.match(repo.install({ clients: ['codex'] }).commitBlock, /AGENTS\.md/);
});

test('a config file of the repo is never replaced, and named', () => {
  const own = { '.codex/config.toml': 'model = "x"\n', '.opencode/opencode.json': '{}', '.codex/hooks.json': '{}' };
  const repo = makeRepo({ packs: ['core'], clients: ALL }, own);
  assert.deepEqual(repo.install().kept.toSorted(), Object.keys(own).toSorted());
  for (const [name, text] of Object.entries(own)) assert.equal(repo.read(name), text);
});

for (const shell of ['bash', 'powershell']) {
  test(`Copilot: the ${shell} hook lines bring the guards along and refuse what they refuse on a PC`, () => {
    const repo = makeRepo({ packs: ['core'], clients: ['copilot'] });
    repo.install();
    const program = shell === 'powershell' ? 'pwsh' : shell;
    const started = runLine(repo, program, copilotLine(repo, 'SessionStart', shell), { source: 'resume' });
    assert.equal(started.status, 0, started.stderr);
    const note = JSON.parse(started.stdout).additionalContext;
    assert.ok(fs.existsSync(/global rules: (.+?) \(read/.exec(note)[1]), note);
    assert.ok(fs.existsSync(path.join(repo.homeDir, '.copilot/tailor-agents/skills/orient/SKILL.md')));
    for (const command of ['git push origin main', `cat ${SECRET_FILE}`]) {
      const refused = JSON.parse(runLine(repo, program, copilotLine(repo, 'PreToolUse', shell), SHELL_CALL(command)).stdout);
      assert.equal(refused.permissionDecision, 'deny', command);
    }
    assert.equal(runLine(repo, program, copilotLine(repo, 'PreToolUse', shell), SHELL_CALL('git status')).stdout, '');
  });
}

test('Codex: the hook lines work from a subfolder; what its rules prompt for is left to them', () => {
  const repo = makeRepo({ packs: ['core'], clients: ['codex'] });
  repo.install();
  const inner = path.join(repo.repoDir, 'inner');
  fs.mkdirSync(inner);
  const run = (command, shell = 'pwsh') => runLine({ ...repo, repoDir: inner }, shell, codexLine(repo, 'PreToolUse'), { ...SHELL_CALL(command), permission_mode: 'default' });
  assert.equal(JSON.parse(run(`cat ${SECRET_FILE}`).stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(JSON.parse(run(`cat ${SECRET_FILE}`, 'bash').stdout).hookSpecificOutput.permissionDecision, 'deny');
  const push = run('git push origin main');
  assert.deepEqual([push.status, push.stdout], [0, ''], 'the rule in .codex/rules prompts for it');
  assert.ok(!fs.existsSync(path.join(repo.homeDir, '.codex/rules')), 'the rules stay in the repo');
});

test('a guard that cannot run refuses the call', () => {
  const repo = makeRepo({ packs: ['core'], clients: ['copilot', 'codex'] });
  repo.install();
  for (const client of ['copilot', 'codex']) {
    const adapter = path.join(repo.homeDir, CONFIG_DIRS[client], 'hooks', `${client}-adapter.mjs`);
    fs.mkdirSync(path.dirname(adapter), { recursive: true });
    fs.writeFileSync(adapter, 'throw new Error("broken");\n');
  }
  assert.equal(JSON.parse(runLine(repo, 'pwsh', copilotLine(repo, 'PreToolUse', 'powershell'), SHELL_CALL('git status')).stdout).permissionDecision, 'deny');
  assert.equal(JSON.parse(runLine(repo, 'pwsh', codexLine(repo, 'PreToolUse'), SHELL_CALL('git status')).stdout).hookSpecificOutput.permissionDecision, 'deny');
});

// A repo with every client on a PC that has the global set-up of each: only repo-files.json says so.
function repoOnSetUpPc() {
  const repo = makeRepo({ packs: ['core', 'node'], clients: ALL });
  repo.install();
  for (const folder of Object.values(CONFIG_DIRS)) {
    fs.mkdirSync(path.join(repo.homeDir, folder), { recursive: true });
    fs.writeFileSync(path.join(repo.homeDir, folder, 'repo-files.json'), '{}');
  }
  return repo;
}

// The session-start lines of Copilot and Codex, as each starts them.
function startSessions(repo) {
  const shell = process.platform === 'win32' ? 'pwsh' : 'bash';
  const lines = [copilotLine(repo, 'SessionStart', shell === 'pwsh' ? 'powershell' : 'bash'), codexLine(repo, 'SessionStart')];
  return lines.map(line => runLine(repo, shell, line, { source: 'resume' }));
}

test('with the global set-up of a client its repo guards are silent; only the scripts its skills name are copied', () => {
  const repo = repoOnSetUpPc();
  for (const result of startSessions(repo)) assert.deepEqual([result.status, result.stdout], [0, ''], result.stderr);
  const plugin = runPlugin(repo);
  assert.deepEqual([plugin.status, plugin.stdout], [0, 'guards: false'], plugin.stderr);
  for (const [skills, configDir] of [['.github/skills', CONFIG_DIRS.copilot], ['.opencode/skills', CONFIG_DIRS.opencode], ['.agents/skills', CONFIG_DIRS.codex]]) {
    const named = new RegExp(`\\$HOME/${configDir.replaceAll('.', '\\.')}/(tailor-agents/skills/[\\w./-]+\\.\\w+)`, 'g');
    const texts = files(path.join(repo.repoDir, skills)).map(entry => fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'));
    const paths = [...new Set(texts.flatMap(text => [...text.matchAll(named)].map(match => match[1])))];
    // a skill may name the script of one the repo did not choose
    const carried = paths.filter(name => fs.existsSync(path.join(repo.repoDir, skills, path.posix.relative('tailor-agents/skills', name))));
    assert.ok(carried.length > 0, skills);
    for (const name of carried) assert.ok(fs.existsSync(path.join(repo.homeDir, configDir, name)), `${configDir}/${name}`);
    const written = files(path.join(repo.homeDir, configDir)).map(entry => path.relative(path.join(repo.homeDir, configDir), path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
    const others = written.filter(name => !name.startsWith('tailor-agents/skills/'));
    assert.deepEqual(others.toSorted(), ['repo-files.json', 'tailor-agents/from-repo.json'], configDir);
  }
  const shell = process.platform === 'win32' ? 'pwsh' : 'bash';
  const silent = [runLine(repo, shell, copilotLine(repo, 'PreToolUse', shell === 'pwsh' ? 'powershell' : 'bash'), SHELL_CALL('git push')), runLine(repo, shell, codexLine(repo, 'PreToolUse'), SHELL_CALL('git push'))];
  for (const result of silent) assert.deepEqual([result.status, result.stdout], [0, ''], result.stderr);
});

test('with the global set-up a skills copy that fails refuses nothing and registers no guard', () => {
  const repo = repoOnSetUpPc();
  // a file where the folder of the copies belongs
  for (const folder of Object.values(CONFIG_DIRS)) fs.writeFileSync(path.join(repo.homeDir, folder, 'tailor-agents'), 'in the way');
  for (const result of startSessions(repo)) {
    assert.deepEqual([result.status, result.stdout], [0, ''], result.stderr);
    assert.match(result.stderr, /could not be copied/);
  }
  const plugin = runPlugin(repo);
  assert.deepEqual([plugin.status, plugin.stdout], [0, 'guards: false'], plugin.stderr);
});

// Loads the plugin file as OpenCode does and says whether it registered anything.
function runPlugin(repo) {
  const script = `const registered = [];
    const recorder = new Proxy(() => {}, { get: (_, key) => (key === 'then' ? undefined : recorder), apply: () => { registered.push(1); return recorder; } });
    const plugin = (await import(${JSON.stringify(pathToFileURL(path.join(repo.repoDir, '.opencode/plugins/tailor-agents.js')).href)})).default;
    await plugin.setup(recorder);
    process.stdout.write('guards: ' + (registered.length > 0));
    process.exit(0);`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: repo.repoDir, env: environmentOf(repo), encoding: 'utf8', timeout: 60000 });
}

test('OpenCode: the plugin brings the guards along and registers them', () => {
  const repo = makeRepo({ packs: ['core'], clients: ['opencode'] });
  repo.install();
  const plugin = runPlugin(repo);
  assert.deepEqual([plugin.status, plugin.stdout], [0, 'guards: true'], plugin.stderr);
  for (const name of ['hooks/guard-core.mjs', 'env.json', 'scripts/heavy.mjs']) assert.ok(fs.existsSync(path.join(repo.homeDir, CONFIG_DIRS.opencode, name)), name);
  const kept = removePcCopies({ homeDir: repo.homeDir });
  assert.ok(kept.removed > 0);
  assert.deepEqual(files(path.join(repo.homeDir, CONFIG_DIRS.opencode)), []);
});

test('the lock names every file of every client', () => {
  const repo = makeRepo({ packs: ['core'], clients: ALL });
  repo.install();
  const { files: locked } = JSON.parse(repo.read(LOCK));
  for (const folder of ['.github', '.opencode', '.codex', '.agents']) {
    for (const entry of files(path.join(repo.repoDir, folder))) {
      const name = path.relative(repo.repoDir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/');
      assert.ok(locked[name], name);
    }
  }
});
