// install.ps1 -Clients codex against scratch homes: the tree in CODEX_HOME, the skills in ~/.agents/skills, the
// managed blocks of config.toml and AGENTS.md, the hook group in hooks.json, a PC's own Codex set-up kept, a second run
// and a dry run that change nothing. The real ~/.codex and ~/.agents are never read.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseToml } from '../../tools/toml-merge.mjs';
import { REPO_DIR, fileHashes, newHome, newScratchRoot, noPwsh, quotePwsh, readJson, removeScratchRoot, runInstall, runPwsh, scratchEnv, writeJson } from './helpers.mjs';

const INSTRUCTION_START = '<!-- >>> tailor-agents';
const INSTRUCTION_END = '<!-- <<< tailor-agents -->';
const CODEX_INSTRUCTION_LIMIT = 32768;
// left for the PC's own text and a project's AGENTS.md, as in tests/codex/budget.test.mjs
const HEADROOM_BYTES = 8192;

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

// A scratch home with the Codex folders: CODEX_HOME (helpers' scratchEnv sets it to <home>/.codex) and ~/.agents/skills.
function newCodexHome(name) {
  const layout = newHome(scratchRoot, name);
  return { ...layout, codex: path.join(layout.home, '.codex'), skills: path.join(layout.home, '.agents', 'skills') };
}

function installCodex(layout, extraArgs = []) {
  return runInstall(layout, ['-Clients', 'codex', '-Set', 'Essentials', ...extraArgs]);
}

// The functions of clients/codex/install.ps1 loaded without an install, with the state they read, then the statements.
function runCodexFunctions(layout, statements, extraEnv = {}) {
  const script = [
    "$ErrorActionPreference = 'Stop'", `$RepoDir = ${quotePwsh(REPO_DIR)}`, `$ConfigDir = ${quotePwsh(layout.codex)}`, '$DryRun = $false',
    '$Issues = [System.Collections.Generic.List[string]]::new()', '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    '$RemovedFiles = [System.Collections.Generic.List[string]]::new()', '$ClientOptions = [ordered]@{ CodexAgentModel = @() }',
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'common.ps1'))}`, `. ${quotePwsh(path.join(REPO_DIR, 'clients', 'codex', 'install.ps1'))}`,
    ...statements, '$Issues | ForEach-Object { "issue: $_" }', '$ManualSteps | ForEach-Object { "step: $_" }',
  ].join('\n');
  const result = runPwsh(['-Command', script], scratchEnv(layout, extraEnv));
  assert.equal(result.status, 0, result.output);
  return result.output;
}

// winget's package folder of the Codex CLI in a scratch home, with the given files (name -> text).
function newCodexPackage(layout, files) {
  const folder = path.join(layout.localAppData, 'Microsoft', 'WinGet', 'Packages', 'OpenAI.Codex_Microsoft.Winget.Source_8wekyb3d8bbwe');
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), text);
  return folder;
}

const forward = text => text.replace(/\\/g, '/');
const readText = filePath => fs.readFileSync(filePath, 'utf8');
const codexHashes = layout => ({ codex: fileHashes(layout.codex), skills: fileHashes(layout.skills) });

test('install codex puts the tree into CODEX_HOME and the skills into ~/.agents/skills', { skip: noPwsh }, () => {
  const layout = newCodexHome('fresh');
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  for (const relative of ['AGENTS.md', 'config.toml', 'hooks.json', 'hooks/codex-adapter.mjs', 'hooks/codex-asks.mjs', 'hooks/cc/pre-bash.js',
    'hooks/cc/patch.js', 'hooks/cc/client.json', 'rules/tailor-agents.rules', 'rules/machine.md', 'agents/reviewer.toml', 'scripts/heavy.mjs',
    'project/README.md', 'pc-profile.json', 'repo-files.json']) {
    assert.ok(fs.existsSync(path.join(layout.codex, ...relative.split('/'))), relative);
  }
  for (const relative of ['finish-checklist/SKILL.md', 'rules-tests/SKILL.md', 'fresh-pc-setup/inventory.json', 'repo-files.json']) {
    assert.ok(fs.existsSync(path.join(layout.skills, ...relative.split('/'))), `~/.agents/skills/${relative}`);
  }
  for (const stays of ['skills', 'codex-hooks.json', 'codex.meta.json', '.rendered', 'auth.json']) assert.ok(!fs.existsSync(path.join(layout.codex, stays)), stays);
  for (const other of [layout.claude, layout.opencode, path.join(layout.home, '.copilot')]) assert.ok(!fs.existsSync(other), `nothing of another client: ${other}`);
  assert.ok(fs.existsSync(path.join(layout.temp, 'codex', 'browser-profiles')));
  assert.match(result.output, /run `\/hooks` and approve the TailorAgents hooks/);
  assert.match(result.output, /sign in with ChatGPT/);
});

test('install codex writes the managed config.toml block, the hook group and the AGENTS.md block with this PC\'s machine rules', { skip: noPwsh }, () => {
  const layout = newCodexHome('content');
  assert.equal(installCodex(layout).status, 0);
  const config = parseToml(readText(path.join(layout.codex, 'config.toml'))).data;
  assert.deepEqual(Object.keys(config.agents).sort(), ['finance-analyst', 'implementer', 'legal-reviewer', 'media-maker', 'planner', 'releaser', 'researcher', 'reviewer', 'searcher', 'security-reviewer', 'tester', 'writer']);
  assert.equal(config.agents.reviewer.config_file, 'agents/reviewer.toml');
  assert.deepEqual(Object.keys(config.mcp_servers), ['playwright'], 'only the essential inventory server; microsoft-docs is optional');
  assert.equal(config.mcp_servers.playwright.enabled, false);
  assert.deepEqual(config.sandbox_workspace_write.writable_roots,
    [forward(path.join(layout.temp, 'codex')), `${forward(layout.codex)}/projects`]);
  assert.equal(config.features.omit_skill_descriptions, false);
  const role = parseToml(readText(path.join(layout.codex, 'agents', 'reviewer.toml'))).data;
  assert.equal(role.model_reasoning_effort, 'high');
  assert.match(role.developer_instructions, /\S/);

  const hooks = readJson(path.join(layout.codex, 'hooks.json'));
  assert.deepEqual(Object.keys(hooks.hooks).sort(), ['PermissionRequest', 'PostToolUse', 'PreCompact', 'PreToolUse', 'SessionEnd', 'SessionStart', 'Stop', 'UserPromptSubmit']);
  const command = hooks.hooks.PreToolUse[0].hooks[0].command;
  assert.ok(command.startsWith(`$env:NODE_OPTIONS = $null; node '${forward(layout.codex)}/hooks/codex-adapter.mjs' pre-tool; if (-not $?) {`), command);
  assert.ok(hooks.hooks.SessionEnd[0].hooks[0].timeout <= 3, 'Codex waits at most 3 s at session end');

  const instructions = readText(path.join(layout.codex, 'AGENTS.md'));
  assert.ok(instructions.startsWith(INSTRUCTION_START), instructions.slice(0, 80));
  assert.ok(instructions.trimEnd().endsWith(INSTRUCTION_END));
  assert.match(instructions, /^# This PC$/m, 'machine rules inline');
  assert.match(instructions, /Heavy slots: \d+ /);
  const installedBytes = Buffer.byteLength(instructions);
  assert.ok(installedBytes <= CODEX_INSTRUCTION_LIMIT - HEADROOM_BYTES, `the installed block is ${installedBytes} of ${CODEX_INSTRUCTION_LIMIT - HEADROOM_BYTES} bytes`);
  assert.match(readText(path.join(layout.codex, 'rules', 'tailor-agents.rules')), /^prefix_rule\(pattern = \["git","push"\], decision = "prompt"/m);
});

const USER_CONFIG = [
  '# my Codex settings', 'model = "my-model"', 'approval_policy = "on-request"', '',
  '# my own server', '[mcp_servers.mine]', 'command = "my-server" # why', '', '[profiles.fast]', 'model = "fast-model"', '',
].join('\r\n');
const USER_HOOKS = { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node my-hook.mjs' }] }], Notification: [{ hooks: [{ type: 'command', command: 'echo hi' }] }] } };
const USER_INSTRUCTIONS = '# My own rules\n\n- Keep this line.\n';

test('install codex names the key to set where the PC\'s own [features] table keeps the repo\'s one out', { skip: noPwsh }, () => {
  const layout = newCodexHome('own-features');
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), '[features]\nmulti_agent = true\n');
  const first = installCodex(layout);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /set `omit_skill_descriptions = false` under \[features\]/);

  const configPath = path.join(layout.codex, 'config.toml');
  fs.writeFileSync(configPath, readText(configPath).replace('multi_agent = true', 'multi_agent = true\nomit_skill_descriptions = false'));
  assert.doesNotMatch(installCodex(layout).output, /under \[features\]/);
});

test('install codex over an existing set-up keeps the PC\'s keys, servers, profiles, hooks, AGENTS.md text and skills; a second run changes nothing', { skip: noPwsh }, () => {
  const layout = newCodexHome('existing');
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), `﻿${USER_CONFIG}`);
  writeJson(path.join(layout.codex, 'hooks.json'), USER_HOOKS);
  fs.writeFileSync(path.join(layout.codex, 'AGENTS.md'), USER_INSTRUCTIONS);
  fs.writeFileSync(path.join(layout.codex, 'auth.json'), '{"note":"scratch sign-in stand-in"}');
  const ownSkill = path.join(layout.skills, 'my-skill', 'SKILL.md');
  fs.mkdirSync(path.dirname(ownSkill), { recursive: true });
  fs.writeFileSync(ownSkill, '---\nname: my-skill\ndescription: mine\n---\n');

  const first = installCodex(layout);
  assert.equal(first.status, 0, first.output);
  const configText = readText(path.join(layout.codex, 'config.toml'));
  assert.ok(configText.startsWith(`﻿# my Codex settings\r\nmodel = "my-model"\r\n`), 'BOM, CRLF and the root keys stay first');
  assert.ok(configText.includes('[mcp_servers.mine]\r\ncommand = "my-server" # why\r\n'), 'the PC\'s table and comment stay');
  const config = parseToml(configText.replace(/^﻿/, '')).data;
  assert.equal(config.model, 'my-model');
  assert.equal(config.profiles.fast.model, 'fast-model');
  assert.deepEqual(Object.keys(config.mcp_servers).sort(), ['mine', 'playwright']);
  assert.ok(fs.readdirSync(layout.codex).some(name => name.startsWith('config.toml.bak-')), 'the changed config.toml was backed up');

  const hooks = readJson(path.join(layout.codex, 'hooks.json'));
  assert.equal(hooks.hooks.PreToolUse.length, 2);
  assert.equal(hooks.hooks.PreToolUse[0].hooks[0].command, 'node my-hook.mjs', 'the PC\'s group keeps its place');
  assert.match(hooks.hooks.PreToolUse[1].hooks[0].command, /codex-adapter\.mjs' pre-tool;/);
  assert.deepEqual(hooks.hooks.Notification, USER_HOOKS.hooks.Notification);

  const instructions = readText(path.join(layout.codex, 'AGENTS.md'));
  assert.ok(instructions.startsWith(INSTRUCTION_START));
  assert.ok(instructions.endsWith(`${INSTRUCTION_END}\n\n${USER_INSTRUCTIONS}`), 'the PC\'s text follows the block');
  assert.equal(readText(ownSkill), '---\nname: my-skill\ndescription: mine\n---\n');
  assert.ok(fs.existsSync(path.join(layout.codex, 'auth.json')));

  const before = codexHashes(layout);
  const second = installCodex(layout);
  assert.equal(second.status, 0, second.output);
  assert.deepEqual(codexHashes(layout), before, 'a second run writes nothing');
  assert.match(second.output, /unchanged: config\.toml/);
  assert.match(second.output, /unchanged: hooks\.json/);
  assert.match(second.output, /unchanged: AGENTS\.md/);
});

test('install codex names a reset config.toml value and its backup, never the value; a dry run names no backup', { skip: noPwsh }, () => {
  const layout = newCodexHome('reset');
  assert.equal(installCodex(layout).status, 0);
  const configPath = path.join(layout.codex, 'config.toml');
  fs.writeFileSync(configPath, readText(configPath).replace('set = { CI = "true",', 'set = { CI = "not-to-be-printed",'));
  const dryRun = installCodex(layout, ['-DryRun']);
  assert.match(dryRun.output, /note: config\.toml: shell_environment_policy\.set\.CI reset to the repo value/);
  assert.doesNotMatch(dryRun.output, /the values before the reset are in/);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(dryRun.output + result.output, /not-to-be-printed/);
  const backup = /note: the values before the reset are in (.*config\.toml\.bak-\S+)/.exec(result.output);
  assert.ok(backup, result.output);
  assert.match(readText(backup[1].trim()), /not-to-be-printed/);
});

test('install codex keeps the hook group in place when Codex appended its trust tables inside the config block', { skip: noPwsh }, () => {
  const layout = newCodexHome('trust');
  assert.equal(installCodex(layout).status, 0);
  const configPath = path.join(layout.codex, 'config.toml');
  const trust = `[hooks.state."${forward(layout.codex)}/hooks.json:pre_tool_use:0:0"]\ntrusted_hash = "abc"\n`;
  fs.writeFileSync(configPath, readText(configPath).replace('# <<< tailor-agents', `${trust}# <<< tailor-agents`));
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const text = readText(configPath);
  assert.ok(text.indexOf('[hooks.state.') > text.indexOf('# <<< tailor-agents'), 'moved below the block');
  assert.equal(parseToml(text).data.hooks.state[`${forward(layout.codex)}/hooks.json:pre_tool_use:0:0`].trusted_hash, 'abc');
  assert.match(result.output, /moved below it/);
});

test('install codex says which guard hooks Codex has no trust entry for, and finds them once config.toml holds one each', { skip: noPwsh }, () => {
  const layout = newCodexHome('trust-state');
  const first = installCodex(layout);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /not trusted yet: the guard hooks of SessionStart, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, PreCompact, Stop, SessionEnd/);
  const configPath = path.join(layout.codex, 'config.toml');
  const hooksPath = path.join(layout.codex, 'hooks.json').replace(/\\/g, '\\\\');
  const events = ['session_start', 'user_prompt_submit', 'pre_tool_use', 'permission_request', 'post_tool_use', 'pre_compact', 'stop', 'session_end'];
  const trust = events.map(event => `[hooks.state."${hooksPath}:${event}:0:0"]\ntrusted_hash = "sha256:x"\n`).join('\n');
  fs.writeFileSync(configPath, `${readText(configPath)}\n${trust}`);
  const second = installCodex(layout);
  assert.equal(second.status, 0, second.output);
  assert.match(second.output, /trust entries found: config\.toml holds a Codex trust entry for every guard hook/);
  assert.match(second.output, /run `\/hooks` and approve the TailorAgents hooks/, 'the manual step stays');
});

test('install codex keeps the PC\'s handlers in this repo\'s hook group and the BOM and CRLF line ends of its AGENTS.md', { skip: noPwsh }, () => {
  const layout = newCodexHome('layout');
  assert.equal(installCodex(layout).status, 0);
  const hooksPath = path.join(layout.codex, 'hooks.json');
  const hooks = readJson(hooksPath);
  hooks.hooks.PreToolUse[0].hooks.push({ type: 'command', command: 'node my-extra.mjs' });
  writeJson(hooksPath, hooks);
  const instructionsPath = path.join(layout.codex, 'AGENTS.md');
  fs.writeFileSync(instructionsPath, `﻿${readText(instructionsPath).replace(/\n/g, '\r\n')}\r\n# Mine\r\n`);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const handlers = readJson(hooksPath).hooks.PreToolUse[0].hooks;
  assert.deepEqual(handlers.map(handler => /codex-adapter\.mjs/.test(handler.command) ? 'ours' : handler.command), ['ours', 'node my-extra.mjs']);
  const instructions = readText(instructionsPath);
  assert.ok(instructions.startsWith(`﻿${INSTRUCTION_START}`), 'the BOM stays');
  assert.ok(!/[^\r]\n/.test(instructions), 'every line ends with CRLF');
  assert.ok(instructions.endsWith(`${INSTRUCTION_END}\r\n\r\n# Mine\r\n`));
  assert.match(result.output, /unchanged: AGENTS\.md/);
});

test('install codex keeps each line end of the PC\'s own text in AGENTS.md and config.toml when the file mixes them', { skip: noPwsh }, () => {
  const layout = newCodexHome('mixed-line-ends');
  assert.equal(installCodex(layout).status, 0);
  const instructionsPath = path.join(layout.codex, 'AGENTS.md');
  const configPath = path.join(layout.codex, 'config.toml');
  // the installed block has LF line ends; the PC's own text below it has CRLF ones
  const instructions = `${readText(instructionsPath)}\r\n# Mine\r\nkept as it is\r\n`;
  const config = `${readText(configPath)}\r\n[profiles.mine]\r\nmodel = "x"\r\n`;
  fs.writeFileSync(instructionsPath, instructions);
  fs.writeFileSync(configPath, config);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  assert.equal(readText(instructionsPath), instructions);
  assert.equal(readText(configPath), config);
  assert.match(result.output, /unchanged: AGENTS\.md/);
});

// Codex's 32 KiB cap counts a project's instruction files, not the global one (docs/CLIENT-FACTS.md)
test('install codex raises no issue for a global AGENTS.md above 32 KiB', { skip: noPwsh }, () => {
  const layout = newCodexHome('large-instructions');
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'AGENTS.md'), `# Mine\n${'kept as it is\n'.repeat(3000)}`);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /project_doc_max_bytes/);
});

test('install codex keeps the PC\'s inline agents table and leaves the repo\'s agent tables out', { skip: noPwsh }, () => {
  const layout = newCodexHome('inline-agents');
  fs.mkdirSync(layout.codex, { recursive: true });
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), 'agents = { max_threads = 4 }\n');
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const config = parseToml(readText(path.join(layout.codex, 'config.toml'))).data;
  assert.deepEqual({ ...config.agents }, { max_threads: 4n });
  assert.ok('playwright' in config.mcp_servers, 'the other block tables are written');
});

test('install codex keeps the model line of a PC\'s role file when it rewrites the file (Z12-03)', { skip: noPwsh }, () => {
  const layout = newCodexHome('role-model');
  assert.equal(installCodex(layout).status, 0);
  const rolePath = path.join(layout.codex, 'agents', 'searcher.toml');
  assert.match(readText(rolePath), /\S/);
  assert.doesNotMatch(readText(rolePath), /^model = /m);
  fs.writeFileSync(rolePath, `model = "x"\n${readText(rolePath)}`);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const role = parseToml(readText(rolePath)).data;
  assert.equal(role.model, 'x');
  assert.equal(role.model_reasoning_effort, 'low');
  assert.match(result.output, /kept: the model line of agents\/searcher\.toml/);
  assert.match(result.output, /agents\/implementer\.toml, agents\/reviewer\.toml/);
  const again = installCodex(layout);
  assert.equal(parseToml(readText(rolePath)).data.model, 'x', again.output);
});

// OXPCFG-05: the role files fixed only the effort, so every role ran the session's model.
test('install codex -CodexAgentModel writes model = "<id>" into the role files, replaces a model line already there, and keeps the others', { skip: noPwsh }, () => {
  const layout = newCodexHome('agent-model');
  const first = installCodex(layout, ['-CodexAgentModel', 'searcher=gpt-small,reviewer=gpt-big']);
  assert.equal(first.status, 0, first.output);
  const roleOf = name => parseToml(readText(path.join(layout.codex, 'agents', `${name}.toml`))).data;
  assert.equal(roleOf('searcher').model, 'gpt-small');
  assert.equal(roleOf('searcher').model_reasoning_effort, 'low');
  assert.equal(roleOf('reviewer').model, 'gpt-big');
  assert.equal(roleOf('implementer').model, undefined);
  assert.match(first.output, /set: the model line of agents\/searcher\.toml/);
  assert.match(first.output, /-CodexAgentModel <role>=<model id>/);
  // without the option the next install keeps the lines; a new value replaces the old one (one line, not two)
  const again = installCodex(layout);
  assert.equal(again.status, 0, again.output);
  assert.equal(roleOf('searcher').model, 'gpt-small');
  const changed = installCodex(layout, ['-CodexAgentModel', 'searcher=gpt-other']);
  assert.equal(changed.status, 0, changed.output);
  assert.equal(roleOf('searcher').model, 'gpt-other');
  assert.equal(readText(path.join(layout.codex, 'agents', 'searcher.toml')).match(/^model = /gm).length, 1);
  assert.equal(roleOf('reviewer').model, 'gpt-big');
});

test('install codex -CodexAgentModel refuses an unknown role and a model id that could break the TOML, before writing anything', { skip: noPwsh }, () => {
  const layout = newCodexHome('agent-model-bad');
  const typo = installCodex(layout, ['-CodexAgentModel', 'reviwer=gpt-big']);
  assert.notEqual(typo.status, 0);
  assert.match(typo.output, /-CodexAgentModel names role 'reviwer'/);
  const quote = installCodex(layout, ['-CodexAgentModel', 'searcher=x"y']);
  assert.notEqual(quote.status, 0);
  assert.match(quote.output, /must be a model id/);
  assert.ok(!fs.existsSync(path.join(layout.codex, 'agents')), 'nothing was written');
});

// -AgentModel is the OpenCode option (provider/model#variant): Codex ignores it beside OpenCode, so one command can
// install both clients; without OpenCode it would be lost without a word.
test('install refuses an option whose client is not among -Clients, and Codex writes no line for -AgentModel (R4-G2ININSTALL-08)', { skip: noPwsh }, () => {
  const layout = newCodexHome('agent-model-opencode-value');
  for (const option of [['-AgentModel', 'searcher=x/y'], ['-Model', 'x/y']]) {
    const refused = installCodex(layout, option);
    assert.notEqual(refused.status, 0, refused.output);
    assert.match(refused.output, /-CodexAgentModel/);
    assert.ok(!fs.existsSync(layout.codex) || Object.keys(fileHashes(layout.codex)).length === 0, 'nothing was written');
    assert.ok(!fs.existsSync(layout.selection), 'nor the selection');
  }
  const other = runInstall(layout, ['-Clients', 'claude', '-CodexAgentModel', 'searcher=gpt-small']);
  assert.notEqual(other.status, 0, other.output);
  assert.match(other.output, /-CodexAgentModel is a Codex option/);
  const both = runInstall(layout, ['-Clients', 'codex,opencode', '-Set', 'Essentials', '-AgentModel', 'searcher=anthropic/x#high,build=p/m']);
  assert.equal(both.status, 0, both.output);
  assert.equal(parseToml(readText(path.join(layout.codex, 'agents', 'searcher.toml'))).data.model, undefined);
});

test('install codex -DryRun writes nothing in a fresh home or over an existing set-up', { skip: noPwsh }, () => {
  const fresh = newCodexHome('dry-fresh');
  const result = installCodex(fresh, ['-DryRun']);
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(codexHashes(fresh), { codex: {}, skills: {} });
  assert.match(result.output, /would create: config\.toml/);
  const existing = newCodexHome('dry-existing');
  fs.mkdirSync(existing.codex, { recursive: true });
  fs.writeFileSync(path.join(existing.codex, 'config.toml'), USER_CONFIG);
  fs.writeFileSync(path.join(existing.codex, 'AGENTS.md'), USER_INSTRUCTIONS);
  const before = codexHashes(existing);
  const dry = installCodex(existing, ['-DryRun']);
  assert.equal(dry.status, 0, dry.output);
  assert.deepEqual(codexHashes(existing), before);
  assert.match(dry.output, /would merge \(live file differs\): config\.toml/);
});

test('install codex leaves an unreadable config.toml and a broken AGENTS.md block alone, and names AGENTS.override.md', { skip: noPwsh }, () => {
  const layout = newCodexHome('broken');
  fs.mkdirSync(layout.codex, { recursive: true });
  const brokenConfig = 'model = "unterminated\n';
  const brokenInstructions = `${INSTRUCTION_START} x -->\nmine\n`;
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), brokenConfig);
  fs.writeFileSync(path.join(layout.codex, 'AGENTS.md'), brokenInstructions);
  fs.writeFileSync(path.join(layout.codex, 'AGENTS.override.md'), 'override\n');
  fs.writeFileSync(path.join(layout.codex, 'hooks.json'), '[]\n');
  const result = installCodex(layout);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /config\.toml was left alone: it is not valid TOML/);
  assert.match(result.output, /AGENTS\.md on this PC has a broken tailor-agents block/);
  assert.match(result.output, /hooks\.json on this PC is not a JSON object with a "hooks" object/);
  assert.equal(readText(path.join(layout.codex, 'hooks.json')), '[]\n');
  assert.match(result.output, /AGENTS\.override\.md in .* replaces AGENTS\.md/);
  assert.equal(readText(path.join(layout.codex, 'config.toml')), brokenConfig);
  assert.equal(readText(path.join(layout.codex, 'AGENTS.md')), brokenInstructions);
});

// pwsh by full path: the Codex CLI test runs with a PATH of only its own folders
function pwshPath() {
  for (const folder of (process.env.PATH || process.env.Path || '').split(path.delimiter)) {
    const candidate = path.join(folder, 'pwsh.exe');
    if (folder && fs.lstatSync(candidate, { throwIfNoEntry: false })) return candidate;
  }
  return 'pwsh';
}

// winget without the right to make symbolic links puts its package folder on PATH, where the program keeps its build
// name: the step links codex.exe to it, and links again once winget has replaced the program (seen 2026-11-19).
test('install codex links codex.exe to the build-named program of winget\'s package folder, again after an upgrade', { skip: noPwsh }, () => {
  const layout = newCodexHome('winget-cli');
  const packageFolder = path.join(layout.localAppData, 'Microsoft', 'WinGet', 'Packages', 'OpenAI.Codex_Microsoft.Winget.Source_8wekyb3d8bbwe');
  fs.mkdirSync(packageFolder, { recursive: true });
  const system32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const program = path.join(packageFolder, 'codex-x86_64-pc-windows-msvc.exe');
  const link = path.join(packageFolder, 'codex.exe');
  // any small programs stand in for two Codex builds
  fs.copyFileSync(path.join(system32, 'whoami.exe'), program);
  const extraEnv = { PATH: `${packageFolder};${layout.bin};${path.dirname(process.execPath)};${system32}` };
  const run = extra => runInstall(layout, ['-Clients', 'codex', '-Set', 'Essentials', '-SkipToolkit', '-SkipPlugins', ...extra], { keepSteps: true, extraEnv, pwsh: pwshPath() });

  const dry = run(['-DryRun']);
  assert.equal(dry.status, 0, dry.output);
  assert.match(dry.output, /^dry-run: hard link .*\\codex\.exe to codex-x86_64-pc-windows-msvc\.exe\r?$/m);
  assert.match(dry.output, /^present: Codex CLI \(.*\\codex-x86_64-pc-windows-msvc\.exe\)\r?$/m);
  assert.doesNotMatch(dry.output, /winget install -e --id OpenAI\.Codex\r?$/m, 'the CLI is present; the Codex app line is the desktop step');
  assert.equal(fs.existsSync(link), false, 'a dry run makes no link');

  // a hard link: one file under two names
  const assertLinkedTo = target => {
    assert.equal(fs.statSync(link).nlink, 2);
    assert.ok(fs.readFileSync(link).equals(fs.readFileSync(target)), 'codex.exe holds the program');
  };
  const first = run([]);
  assert.equal(first.status, 0, first.output);
  assert.match(first.output, /^linked: .*\\codex\.exe \(winget kept the build name codex-x86_64-pc-windows-msvc\.exe\)\r?$/m);
  assert.match(first.output, /^present: codex \(.*\\codex\.exe\)\r?$/m);
  assert.match(first.output, /after each `winget upgrade OpenAI\.Codex` run install\.ps1 -Clients codex again/);
  assertLinkedTo(program);

  const again = run([]);
  assert.equal(again.status, 0, again.output);
  assert.doesNotMatch(again.output, /^linked: /m);
  assert.match(again.output, /^present: codex \(/m);

  // winget's upgrade writes a new program file; the old link still holds the old build
  fs.rmSync(program);
  fs.copyFileSync(path.join(system32, 'hostname.exe'), program);
  const upgraded = run([]);
  assert.equal(upgraded.status, 0, upgraded.output);
  assert.match(upgraded.output, /^linked: /m);
  assertLinkedTo(program);

  // the package's codex-package.json names its entrypoint, whatever its name
  const named = path.join(packageFolder, 'codex-next.exe');
  fs.copyFileSync(path.join(system32, 'whoami.exe'), named);
  fs.writeFileSync(path.join(packageFolder, 'codex-package.json'), JSON.stringify({ layoutVersion: 1, entrypoint: 'codex-next.exe' }));
  const described = run([]);
  assert.equal(described.status, 0, described.output);
  assert.match(described.output, /^linked: .*\\codex\.exe \(winget kept the build name codex-next\.exe\)\r?$/m);
  assertLinkedTo(named);
});

test('the codex link step leaves a program that is itself called codex.exe alone (R4-INCODEX-05)', { skip: noPwsh }, () => {
  const layout = newCodexHome('link-own-name');
  const folder = newCodexPackage(layout, { 'codex.exe': 'the program', 'codex-package.json': JSON.stringify({ entrypoint: 'codex.exe' }) });
  const output = runCodexFunctions(layout, ['Sync-CodexCommand']);
  assert.equal(readText(path.join(folder, 'codex.exe')), 'the program');
  assert.doesNotMatch(output, /issue:|linked:|step:/);
});

test('the codex link step keeps the old codex.exe when the new link cannot be made (R4-INCODEX-05)', { skip: noPwsh }, () => {
  const layout = newCodexHome('link-fails');
  const folder = newCodexPackage(layout, { 'codex.exe': 'old build', 'codex-x86_64-pc-windows-msvc.exe': 'new build' });
  const output = runCodexFunctions(layout, ['function New-Item { throw "no link here" }', 'Sync-CodexCommand']);
  assert.match(output, /issue: could not link .*no link here/);
  assert.equal(readText(path.join(folder, 'codex.exe')), 'old build');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['codex-x86_64-pc-windows-msvc.exe', 'codex.exe']);
  assert.match(runCodexFunctions(layout, ['Sync-CodexCommand']), /linked: /);
  assert.equal(readText(path.join(folder, 'codex.exe')), 'new build');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['codex-x86_64-pc-windows-msvc.exe', 'codex.exe']);
});

test('uninstall takes a codex.exe that is no link any more after a winget upgrade, never the program itself (R4-INCODEX-14)', { skip: noPwsh }, () => {
  const layout = newCodexHome('link-old-build');
  const folder = newCodexPackage(layout, { 'codex.exe': 'old build', 'codex-x86_64-pc-windows-msvc.exe': 'new build' });
  runCodexFunctions(layout, ['Clear-ClientAppLink']);
  assert.deepEqual(fs.readdirSync(folder), ['codex-x86_64-pc-windows-msvc.exe']);
  const ownName = newCodexHome('link-program-only');
  const ownFolder = newCodexPackage(ownName, { 'codex.exe': 'the program', 'codex-package.json': JSON.stringify({ entrypoint: 'codex.exe' }) });
  runCodexFunctions(ownName, ['Clear-ClientAppLink']);
  assert.ok(fs.existsSync(path.join(ownFolder, 'codex.exe')));
});

test('a role file keeps its model line with CRLF line ends, in single quotes and with a $ in it (R4-INCODEX-04)', { skip: noPwsh }, () => {
  const layout = newCodexHome('role-model-forms');
  const source = path.join(REPO_DIR, 'clients', 'codex', 'files', 'agent-roles', 'searcher.toml');
  const rolePath = path.join(layout.codex, 'agents', 'searcher.toml');
  fs.mkdirSync(path.dirname(rolePath), { recursive: true });
  const carried = roleText => {
    fs.writeFileSync(rolePath, roleText);
    return runCodexFunctions(layout, [`"text: $(ConvertTo-Json (Get-ClientTreeFileText ${quotePwsh(source)} ${quotePwsh(rolePath)}).Text)"`]);
  };
  const textOf = output => JSON.parse(/^text: (.*)$/m.exec(output)[1]);
  for (const line of ['model = "x"', "model = 'x'", "  model = 'x' # costs $1 or $&"]) {
    for (const lineEnd of ['\n', '\r\n']) {
      const text = textOf(carried(`${line}\n${readText(source).replace(/\r\n/g, '\n')}`.replace(/\n/g, lineEnd)));
      assert.ok(text.includes(`${line.trim()}\n`), JSON.stringify(text));
      assert.equal(parseToml(text.replace(/\r\n/g, '\n')).data.model, 'x');
    }
  }
  assert.equal(textOf(carried('[other]\nmodel = "x"\n')), null, 'a model key inside a table is another key');
  assert.match(carried('"model" = "x"\n'), /issue: agents\/searcher\.toml: its model line is not of the form/);
});

test('a second hook group with the adapter leaves the PC\'s handler in it, and the moved event is named (R4-INCODEX-13)', { skip: noPwsh }, () => {
  const layout = newCodexHome('two-adapter-groups');
  const adapter = { type: 'command', command: 'node codex-adapter.mjs pre-tool-use' };
  const extra = { type: 'command', command: 'node my-extra.mjs' };
  const own = { hooks: [{ type: 'command', command: 'node my-own.mjs' }] };
  const merge = groups => {
    const output = runCodexFunctions(layout, [
      `$live = ${quotePwsh(JSON.stringify({ hooks: { PreToolUse: groups } }))} | ConvertFrom-Json -AsHashtable`,
      `$repo = ${quotePwsh(JSON.stringify({ hooks: { PreToolUse: [{ hooks: [adapter] }] } }))} | ConvertFrom-Json -AsHashtable`,
      '"merged: $(Merge-CodexHook $live $repo | ConvertTo-Json -Depth 20 -Compress)"',
    ]);
    return { output, groups: JSON.parse(/^merged: (.*)$/m.exec(output)[1]).hooks.PreToolUse };
  };
  const two = merge([{ hooks: [adapter] }, { matcher: 'Bash', hooks: [adapter, extra] }, own]);
  assert.deepEqual(two.groups, [{ hooks: [adapter] }, { matcher: 'Bash', hooks: [extra] }, own]);
  assert.match(two.output, /step: Codex: your own hooks of PreToolUse moved in hooks\.json .* approve them again/);
  const copied = merge([{ hooks: [adapter] }, { hooks: [adapter] }, own]);
  assert.deepEqual(copied.groups, [{ hooks: [adapter] }, own]);
  assert.match(copied.output, /step: Codex: your own hooks of PreToolUse moved/);
  const one = merge([own, { hooks: [adapter, extra] }, own]);
  assert.deepEqual(one.groups, [own, { hooks: [adapter, extra] }, own]);
  assert.doesNotMatch(one.output, /step:/);
});

test('install codex leaves an AGENTS.md that is not UTF-8 byte for byte and names it (R4-INCODEX-06)', { skip: noPwsh }, () => {
  const layout = newCodexHome('not-utf8');
  fs.mkdirSync(layout.codex, { recursive: true });
  const instructionsPath = path.join(layout.codex, 'AGENTS.md');
  const ansi = Buffer.from('Regeln f\u00fcr mich\r\n', 'latin1');
  fs.writeFileSync(instructionsPath, ansi);
  const result = installCodex(layout);
  assert.match(result.output, /AGENTS\.md on this PC is not UTF-8, so it was left alone/);
  assert.ok(fs.readFileSync(instructionsPath).equals(ansi));
  const marker = `${INSTRUCTION_START} -->\nx\n${INSTRUCTION_END}\n`;
  for (const [bytes, isRead, hasMarker] of [
    [Buffer.from('\ufeffMine\n', 'utf16le'), false, false], [Buffer.from('Mine\n', 'utf16le'), false, false], [Buffer.from(`\ufeff${marker}`, 'utf16le'), false, true],
    [Buffer.concat([ansi, Buffer.from(marker)]), false, true], [Buffer.from('\ufefff\u00fcr'), true, false], [Buffer.alloc(0), true, false],
  ]) {
    fs.writeFileSync(instructionsPath, bytes);
    const output = runCodexFunctions(layout, [`"read: $($null -ne (Read-CodexInstruction ${quotePwsh(instructionsPath)})) marker: $(Test-CodexMarkerByte ${quotePwsh(instructionsPath)})"`]);
    assert.match(output, new RegExp(`read: ${isRead} marker: ${hasMarker}`, 'i'), bytes.toString('hex'));
  }
});

test('install codex replaces a block whose end marker line was edited and keeps the PC\'s text after it (I5-06)', { skip: noPwsh }, () => {
  const layout = newCodexHome('edited-end-marker');
  assert.equal(installCodex(layout).status, 0);
  const instructionsPath = path.join(layout.codex, 'AGENTS.md');
  fs.writeFileSync(instructionsPath, `${readText(instructionsPath).replace(INSTRUCTION_END, '<!-- <<< tailor-agents (edited) -->')}\n# Mine\n`);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const instructions = readText(instructionsPath);
  assert.ok(instructions.endsWith(`${INSTRUCTION_END}\n\n# Mine\n`), 'the block ends with the repo\'s marker, the PC\'s text follows');
  assert.ok(!instructions.includes('(edited)'));
  assert.equal(instructions.split(INSTRUCTION_START).length, 2, 'one block');
});

// The hook group and the rules went although config.toml, and with it the set-up, stayed.
test('uninstall codex keeps the hook group and the AGENTS.md block when config.toml could not be cleaned (R5-INST-03)', { skip: noPwsh }, () => {
  const layout = newCodexHome('uncleaned-config');
  assert.equal(installCodex(layout).status, 0);
  const configPath = path.join(layout.codex, 'config.toml');
  fs.writeFileSync(configPath, `model = "unterminated\n${readText(configPath)}`);
  const before = ['hooks.json', 'AGENTS.md'].map(name => readText(path.join(layout.codex, name)));
  const result = runPwsh(['-File', path.join(REPO_DIR, 'uninstall.ps1'), '-Clients', 'codex', '-Parts', 'setup'],
    scratchEnv(layout, { AGENTS_UNINSTALL_TRASH_DIR: path.join(scratchRoot, 'uncleaned-trash') }));
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /its set-up files stayed, because its config could not be cleaned/);
  assert.deepEqual(['hooks.json', 'AGENTS.md'].map(name => (fs.existsSync(path.join(layout.codex, name)) ? readText(path.join(layout.codex, name)) : null)), before, result.output);
});

// The block is replaced on every install; the PC's edit was in a backup nobody named and a later run removed.
test('install codex names the backup of an AGENTS.md block edited by hand and keeps it over later installs (R5-INST-07)', { skip: noPwsh }, () => {
  const layout = newCodexHome('edited-block');
  assert.equal(installCodex(layout).status, 0);
  const instructionsPath = path.join(layout.codex, 'AGENTS.md');
  const written = readText(instructionsPath);
  for (const words of ['first edit', 'second edit', 'third edit']) {
    fs.writeFileSync(instructionsPath, written.replace(INSTRUCTION_END, `${words}\n${INSTRUCTION_END}`));
    const result = installCodex(layout);
    assert.equal(result.status, 0, result.output);
    const named = result.output.match(/^note: AGENTS\.md: .*edited inside the tailor-agents block.* is in (AGENTS\.md\.bak-\S+)/m)?.[1];
    assert.ok(named, result.output);
    assert.ok(readText(path.join(layout.codex, named)).includes(words));
  }
  const backups = fs.readdirSync(layout.codex).filter(name => name.startsWith('AGENTS.md.bak-')).map(name => readText(path.join(layout.codex, name)));
  for (const words of ['first edit', 'second edit', 'third edit']) assert.ok(backups.some(text => text.includes(words)), `${words} is still in a backup`);
  assert.doesNotMatch(installCodex(layout).output, /edited inside the tailor-agents block/);
});

test('install codex takes the adapter handler out of an event the repo no longer defines and keeps the PC\'s own hooks (I5-07)', { skip: noPwsh }, () => {
  const layout = newCodexHome('retired-event');
  assert.equal(installCodex(layout).status, 0);
  const hooksPath = path.join(layout.codex, 'hooks.json');
  const hooks = readJson(hooksPath);
  const adapterGroup = hooks.hooks.PreToolUse[0];
  hooks.hooks.Notification = [
    { hooks: [{ type: 'command', command: 'node my-notify.mjs' }] },
    { ...adapterGroup, hooks: [...adapterGroup.hooks, { type: 'command', command: 'node my-extra.mjs' }] },
  ];
  hooks.hooks.Elicitation = [adapterGroup];
  writeJson(hooksPath, hooks);
  const result = installCodex(layout);
  assert.equal(result.status, 0, result.output);
  const merged = readJson(hooksPath).hooks;
  assert.deepEqual(merged.Notification.map(group => group.hooks.map(handler => handler.command)), [['node my-notify.mjs'], ['node my-extra.mjs']]);
  assert.ok(!('Elicitation' in merged), 'an event with only the adapter group goes');
  assert.match(result.output, /your own hooks of Notification moved in hooks\.json .* approve them again/);
});

// RR-AD-04: the role file is installed with its model line, so an install that changes nothing reports no change.
test('install codex twice with a PC\'s own role model line reports no replaced file and no restart step (RR-AD-04)', { skip: noPwsh }, () => {
  const layout = newCodexHome('role-model-stable');
  assert.equal(installCodex(layout, ['-CodexAgentModel', 'searcher=gpt-small']).status, 0);
  const again = installCodex(layout);
  assert.equal(again.status, 0, again.output);
  assert.doesNotMatch(again.output, /replaced: agents\//);
  assert.doesNotMatch(again.output, /quit every running codex session/);
  assert.equal(parseToml(readText(path.join(layout.codex, 'agents', 'searcher.toml'))).data.model, 'gpt-small');
});

test('install codex merges config.toml while Node prints warnings of its own (R4-INCODEX-09)', { skip: noPwsh }, () => {
  const layout = newCodexHome('node-warnings');
  const result = runInstall(layout, ['-Clients', 'codex', '-Set', 'Essentials'], { extraEnv: { NODE_OPTIONS: '--inspect=0' } });
  assert.equal(result.status, 0, result.output);
  assert.doesNotMatch(result.output, /^issue:/m);
  assert.ok(fs.existsSync(path.join(layout.codex, 'hooks.json')), result.output);
  assert.match(readText(path.join(layout.codex, 'config.toml')), /# >>> tailor-agents/);
});

test('install codex asks for a secret by its path, not by its last name anywhere in config.toml (R4-INCODEX-10)', { skip: noPwsh }, () => {
  const layout = newCodexHome('secret-path');
  const treeDir = path.join(scratchRoot, 'secret-path-tree');
  writeJson(path.join(treeDir, 'codex.meta.json'), { secretConfigKeys: ['mcp_servers.playwright.env', 'mcp_servers.my.server.env.KEY'] });
  fs.mkdirSync(layout.codex, { recursive: true });
  const ask = configText => {
    fs.writeFileSync(path.join(layout.codex, 'config.toml'), configText);
    const statements = [`$ClientTree = ${quotePwsh(treeDir)}`, '$ConfigTemplateName = "config.toml"', 'Add-MissingCodexSecretStep'];
    return [...runCodexFunctions(layout, statements).matchAll(/^step: set "([^"]+)"/gm)].map(match => match[1]);
  };
  assert.deepEqual(ask('[mcp_servers.other]\nenv = { KEY = "x" }\n'), ['mcp_servers.playwright.env', 'mcp_servers.my.server.env.KEY']);
  assert.deepEqual(ask('[mcp_servers.playwright]\r\nenv = { A = "1" }\r\n[mcp_servers."my.server".env]\r\nKEY = "x"\r\n'), []);
});

test('install codex reads a trust key whose path holds the other quote mark (R4-INCODEX-12)', { skip: noPwsh }, () => {
  const layout = newCodexHome('trust-quote');
  fs.mkdirSync(layout.codex, { recursive: true });
  const keys = ['[hooks.state."C:/o\'brien/hooks.json:stop:0:0"]', '[hooks.state.\'C:\\a "b"\\hooks.json:pre_tool_use:1:0\']'];
  fs.writeFileSync(path.join(layout.codex, 'config.toml'), keys.join('\n'));
  const output = runCodexFunctions(layout, ['$ConfigTemplateName = "config.toml"', 'Get-CodexTrustKey']);
  assert.deepEqual(output.trim().split(/\r?\n/), ["c:/o'brien/hooks.json:stop:0:0", 'c:/a "b"/hooks.json:pre_tool_use:1:0']);
});

test('install codex: choosing the github server names its token variable as a step, unless it is set (R4-DIFF1-04)', { skip: noPwsh }, () => {
  for (const [value, expected] of [['', true], ['stand-in', false]]) {
    const layout = newCodexHome(`github-token-${expected}`);
    const result = runInstall(layout, ['-Clients', 'codex', '-Optional', 'github'], { extraEnv: { GITHUB_MCP_TOKEN: value } });
    assert.equal(result.status, 0, result.output);
    assert.equal(/to use the github MCP server set the user environment variable/.test(result.output), expected, result.output);
  }
});
