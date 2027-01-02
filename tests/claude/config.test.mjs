// Checks the Claude Code native config of a scratch render of the claude tree against the shared hooks and skills:
// settings.json hook timeouts equal lib.js's time budgets, it has no ask rules, it allows every Bash and PowerShell command and still denies the destructive git forms, its deny rules leave the read-only git stash forms to
// pre-bash and refuse reads of the usual .env files, every hook command runs an installed script, the matchers run pre-bash,
// pre-edit-write and pre-read (MCP tools included) for the tools they guard, and the Claude-only Workflow script
// of worktree-item-pipeline (item-pipeline.js) sets model and effort on every agent call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { matcherMatches } from '../support/hook-matcher.mjs';
import { renderClients } from '../support/rendered-clients.mjs';
import { readFrontmatter } from '../support/tree-files.mjs';

const TREE_DIR = renderClients(['claude'])[0].treeDir;
const SETTINGS = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'settings.json'), 'utf8'));
const lib = createRequire(import.meta.url)(path.join(TREE_DIR, 'hooks', 'cc', 'lib.js'));
const SKILLS_DIR = path.join(TREE_DIR, 'skills');
const ITEM_PIPELINE = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'item-pipeline.js');
const SECOND_MS = 1000;
// the example files of the one list the guards use (secrets.js)
const ENV_TEMPLATES = [...createRequire(import.meta.url)(path.join(TREE_DIR, 'hooks', 'cc', 'secrets.js')).ENV_TEMPLATES];
const SESSION_FOLDER = 'C:/p';
// the session's folder, a folder below it, another project and another drive
const READ_FOLDERS = [SESSION_FOLDER, `${SESSION_FOLDER}/sub`, 'C:/other', 'D:/elsewhere/project'];

// [script and mode flags, timeout in ms] of every hook command in settings.json
function settingsHookTimeouts() {
  const timeouts = [];
  for (const groups of Object.values(SETTINGS.hooks)) {
    for (const group of groups) {
      for (const hook of group.hooks) {
        const match = /hooks\/cc\/([\w-]+\.js)"?((?:\s+--[\w-]+)*)/.exec(hook.command);
        assert.ok(match, `a hook command this test can read: ${hook.command}`);
        const modes = match[2].trim().split(/\s+/).filter(Boolean);
        timeouts.push([[match[1], ...modes].join(' '), hook.timeout * SECOND_MS]);
      }
    }
  }
  return timeouts;
}

test('every hook in settings.json has a time budget in lib.js equal to its timeout', () => {
  assert.ok(lib.HOOK_TIME_BUDGETS_MS, 'lib.js names the time budget of each hook');
  for (const [key, timeoutMs] of settingsHookTimeouts()) {
    assert.equal(lib.HOOK_TIME_BUDGETS_MS[key], timeoutMs, key);
  }
});

const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// True when a permission rule such as Bash(git stash:*) or PowerShell(git stash *) covers the command:
// `:*` at the end is a prefix rule, `*` stands for any text.
function ruleMatches(rule, tool, command) {
  const match = /^(\w+)\((.*)\)$/.exec(rule);
  if (!match || match[1] !== tool) return false;
  const pattern = match[2].replace(/:\*$/, '*');
  return new RegExp(`^${pattern.split('*').map(escapeRegex).join('.*')}$`).test(command);
}

// A top-level effortLevel is ignored by the newer models, and one per model would overwrite the level a user saved with /effort.
test('settings.json sets no effort level, so the level a user chose with /effort stays', () => {
  assert.equal(Object.hasOwn(SETTINGS, 'effortLevel'), false);
  for (const [model, settings] of Object.entries(SETTINGS.modelSettings)) assert.equal(Object.hasOwn(settings, 'effortLevel'), false, model);
});

// A plug-in that is switched on adds its skills, commands and agents to every session of every project.
const PLUGINS_ON_EVERYWHERE = {
  'feature-dev@claude-plugins-official': 'essential: code explorer, architect and reviewer agents',
  'skill-creator@claude-plugins-official': 'chosen by group: writing and testing own skills',
  'preset-cli-skills@claude-plugins-official': 'chosen by group: preset CLI skills',
  'frontend-design@claude-plugins-official': 'chosen by group: web UI design',
  'superdesign@claude-plugins-official': 'chosen by group: UI mock-ups',
  'playground@claude-plugins-official': 'chosen by group: HTML playgrounds',
};

test('every plugin of the inventory is off unless the short list gives a reason to have it on', () => {
  const inventory = JSON.parse(fs.readFileSync(path.join(SKILLS_DIR, 'fresh-pc-setup', 'inventory.json'), 'utf8'));
  const installed = JSON.parse(fs.readFileSync(path.join(TREE_DIR, 'plugins.json'), 'utf8')).plugins;
  for (const plugin of inventory.plugins) {
    const on = Object.hasOwn(PLUGINS_ON_EVERYWHERE, plugin.id);
    assert.equal(plugin.enabled !== false, on, `${plugin.id} in inventory.json`);
    if (Object.hasOwn(SETTINGS.enabledPlugins, plugin.id)) assert.equal(SETTINGS.enabledPlugins[plugin.id], on, `${plugin.id} in settings.json`);
    const listed = installed.find(entry => entry.id === plugin.id);
    if (listed) assert.equal(listed.enabled, on, `${plugin.id} in plugins.json`);
  }
});

// Without onFailure a guard that times out or cannot start lets the call through.
test('every PreToolUse hook of settings.json refuses the call when it cannot run, and no other event has the key', () => {
  for (const [eventName, groups] of Object.entries(SETTINGS.hooks)) {
    for (const hook of groups.flatMap(group => group.hooks)) {
      assert.equal(hook.onFailure, eventName === 'PreToolUse' ? 'block' : undefined, `${eventName}: ${hook.command}`);
    }
  }
});

test('settings.json has no permissions.ask (pre-bash.js asks instead)', () => {
  assert.equal(Object.prototype.hasOwnProperty.call(SETTINGS.permissions || {}, 'ask'), false);
});

test('settings.json allows every shell command (pre-bash.js asks and refuses instead), and still denies the destructive git forms', () => {
  // a rule that is only the tool name covers every command of that tool (Bash rules cover Monitor commands too); the
  // narrow rules stay for auto mode, which drops broad shell rules
  for (const tool of ['Bash', 'PowerShell']) {
    assert.ok(SETTINGS.permissions.allow.includes(tool), `allow has ${tool}`);
    assert.ok(SETTINGS.permissions.deny.some(rule => ruleMatches(rule, tool, 'git reset --hard HEAD')), `${tool} git reset --hard stays denied`);
  }
  assert.ok(SETTINGS.permissions.allow.includes('Bash(rg *)'), 'the narrow rules stay');
});

test('settings.json deny rules leave the read-only git stash list and show to the hook', () => {
  const denyRules = SETTINGS.permissions.deny;
  for (const tool of ['Bash', 'PowerShell']) {
    for (const command of ['git stash list', 'git stash show -p']) {
      const denying = denyRules.filter(rule => ruleMatches(rule, tool, command));
      assert.deepEqual(denying, [], `${tool} ${command}`);
    }
  }
});

// A Read rule's pattern: `//` anchors it at the file system root, without it the rule covers the session's folder only
// (code.claude.com/docs/en/permissions). `**/` also matches no folder, `*` stays inside a name.
function readRuleCovers(rule, filePath) {
  const match = /^Read\((.*)\)$/.exec(rule);
  if (!match) return false;
  const anchored = match[1].startsWith('//');
  if (!anchored && !filePath.startsWith(`${SESSION_FOLDER}/`)) return false;
  const pattern = anchored ? match[1].slice(2) : match[1];
  const target = anchored ? filePath : filePath.slice(SESSION_FOLDER.length + 1);
  const source = pattern.split('**/').map(part => part.split('*').map(escapeRegex).join('[^/]*')).join('(?:.*/)?');
  return new RegExp(`^${source}$`).test(target);
}

function assertReadDenied(names) {
  for (const filePath of names.flatMap(name => READ_FOLDERS.map(folder => `${folder}/${name}`))) {
    assert.ok(SETTINGS.permissions.deny.some(rule => readRuleCovers(rule, filePath)), filePath);
  }
}

function assertReadAllowed(names) {
  for (const filePath of names.flatMap(name => READ_FOLDERS.map(folder => `${folder}/${name}`))) {
    assert.deepEqual(SETTINGS.permissions.deny.filter(rule => readRuleCovers(rule, filePath)), [], filePath);
  }
}

test('a Read rule without // covers no file outside the session folder', () => {
  assert.ok(readRuleCovers('Read(**/.env)', `${SESSION_FOLDER}/sub/.env`));
  assert.ok(!readRuleCovers('Read(**/.env)', 'C:/other/.env'));
});

test('settings.json deny rules refuse a Read of the usual .env files on the whole PC and leave the templates readable', () => {
  assertReadDenied(['.env', '.env.local', '.env.development.local', '.env.development', '.env.production', '.env.test',
    '.env.staging', '.envrc']);
  assert.equal(ENV_TEMPLATES.length, 4);
  assertReadAllowed(ENV_TEMPLATES);
});

test('settings.json names every Read deny rule from the file system root', () => {
  const reads = SETTINGS.permissions.deny.filter(rule => rule.startsWith('Read('));
  assert.deepEqual(reads.filter(rule => !rule.startsWith('Read(//**/')), []);
});

function preToolGroupRunning(script) {
  return SETTINGS.hooks.PreToolUse.find(entry => entry.hooks.some(hook => hook.command.includes(script)));
}

test('settings.json runs pre-edit-write.js for NotebookEdit too', () => {
  const group = preToolGroupRunning('pre-edit-write.js');
  assert.ok(group.matcher.split('|').includes('NotebookEdit'), group.matcher);
});

test('settings.json runs pre-read.js for Read, Glob and Grep', () => {
  const group = preToolGroupRunning('pre-read.js');
  assert.ok(group, 'no PreToolUse entry runs pre-read.js');
  assert.deepEqual(group.matcher.split('|').sort(), ['Glob', 'Grep', 'Read']);
});

function preToolScriptsFor(toolName) {
  return SETTINGS.hooks.PreToolUse.filter(entry => matcherMatches(entry.matcher || '', toolName))
    .flatMap(entry => entry.hooks.map(hook => /hooks\/cc\/([\w-]+\.js)/.exec(hook.command)[1]));
}

test('every hook command in settings.json runs a script the tree installs', () => {
  for (const groups of Object.values(SETTINGS.hooks)) {
    for (const hook of groups.flatMap(group => group.hooks)) {
      const script = /<CFG>\/(hooks\/cc\/[\w-]+\.js)"/.exec(hook.command);
      assert.ok(script, `a command that runs <CFG>/hooks/cc/<script>: ${hook.command}`);
      assert.ok(fs.existsSync(path.join(TREE_DIR, ...script[1].split('/'))), script[1]);
    }
  }
});

test('settings.json runs each guard for exactly the tools it guards', () => {
  // Monitor runs tool_input.command in a shell; before Claude Code 2.1.314 a Bash matcher does not cover it
  for (const tool of ['Bash', 'PowerShell', 'Monitor']) assert.ok(preToolScriptsFor(tool).includes('pre-bash.js'), tool);
  for (const tool of ['Edit', 'MultiEdit', 'Write', 'NotebookEdit']) assert.ok(preToolScriptsFor(tool).includes('pre-edit-write.js'), tool);
  // MCP tools (plugin servers too) carry paths and folders as well: pre-read checks each text of their input
  for (const tool of ['Read', 'Glob', 'Grep', 'mcp__docs__update', 'mcp__plugin_playwright_playwright__browser_navigate']) {
    assert.ok(preToolScriptsFor(tool).includes('pre-read.js'), tool);
  }
  for (const tool of ['Bash', 'Edit', 'Agent', 'WebFetch', 'my_mcp__x']) assert.ok(!preToolScriptsFor(tool).includes('pre-read.js'), tool);
});

test('item-pipeline.js asks for no attribution trailer and prescribes rg -uu', () => {
  const text = fs.readFileSync(ITEM_PIPELINE, 'utf8');
  assert.doesNotMatch(text, /TRAILER/);
  assert.match(text, /rg -uu/);
});

// The CLAUDE.md Agents rule: every agent call sets model and effort; whoever reviews or merges into main runs on
// Opus + high at least.
test('every agent() call in item-pipeline.js sets model and effort, review and integrate on Opus + high', () => {
  const text = fs.readFileSync(ITEM_PIPELINE, 'utf8');
  const literal = /const MODELS = (\{[\s\S]*?\n\})/.exec(text);
  assert.ok(literal, 'item-pipeline.js has no MODELS table');
  const models = new Function(`return ${literal[1]}`)();
  for (const [stage, choice] of Object.entries(models)) {
    assert.ok(choice.model && choice.effort, `MODELS.${stage} needs both model and effort`);
  }
  for (const stage of ['review', 'integrate']) assert.deepEqual(models[stage], { model: 'opus', effort: 'high' });
  const calls = text.split('\n').filter(line => /\bagent\(/.test(line) && !line.trimStart().startsWith('//'));
  assert.equal(calls.length, 5, 'expected the impl, resume, review, fix and integrate calls');
  for (const call of calls) {
    const stage = /\.\.\.MODELS\.(\w+)/.exec(call);
    assert.ok(stage && models[stage[1]], `agent() call without a MODELS entry: ${call.trim()}`);
  }
  const reference = fs.readFileSync(path.join(SKILLS_DIR, 'parallel-helpers', 'reference.md'), 'utf8');
  assert.match(reference, /Agent call:[^\n]*both `model` and `effort`/);
});

// The Agents rule: a defined agent fixes its model and effort, and the read-only agents get no tool that writes.
const AGENT_SETTINGS = {
  implementer: { model: 'sonnet', effort: 'medium', writes: true },
  reviewer: { model: 'opus', effort: 'high', writes: false },
  searcher: { model: 'haiku', effort: 'low', writes: false },
  researcher: { model: 'sonnet', effort: 'medium', writes: false },
  planner: { model: 'opus', effort: 'high', writes: false },
  writer: { model: 'sonnet', effort: 'medium', writes: true },
  'media-maker': { model: 'sonnet', effort: 'medium', writes: true },
  tester: { model: 'sonnet', effort: 'medium', writes: true },
  'security-reviewer': { model: 'opus', effort: 'high', writes: false },
  'legal-reviewer': { model: 'opus', effort: 'high', writes: false },
  releaser: { model: 'opus', effort: 'high', writes: false },
  'finance-analyst': { model: 'sonnet', effort: 'high', writes: false },
};
const WRITE_TOOLS = ['Edit', 'Write', 'NotebookEdit', 'MultiEdit'];

test('the defined agents fix their model and effort, and the reviewer and searcher have no tool that writes', () => {
  for (const [name, expected] of Object.entries(AGENT_SETTINGS)) {
    const fields = readFrontmatter(path.join(TREE_DIR, 'agents', `${name}.md`));
    assert.ok(fields, `${name}.md has frontmatter`);
    assert.equal(fields.name, name);
    assert.equal(fields.model, expected.model, `${name} model`);
    assert.equal(fields.effort, expected.effort, `${name} effort`);
    const tools = fields.tools.split(',').map(tool => tool.trim());
    const writing = tools.filter(tool => WRITE_TOOLS.includes(tool));
    assert.equal(writing.length > 0, expected.writes, `${name} write tools: ${writing.join(', ') || '(none)'}`);
  }
});

// CLCFG-13: the legacy `:*` spelling of a prefix rule is not used any more; `x *` is the one spelling.
// The rules tell a coding agent to load skills, and the implementer to stop its background commands.
test('the implementer and the reviewer may load a skill, and the implementer may stop its background tasks', () => {
  const toolsOf = name => readFrontmatter(path.join(TREE_DIR, 'agents', `${name}.md`)).tools.split(',').map(tool => tool.trim());
  for (const name of ['implementer', 'reviewer']) assert.ok(toolsOf(name).includes('Skill'), name);
  assert.ok(toolsOf('implementer').includes('TaskStop'));
});

test('only the searcher starts without the rules files, and its own text names the search area and the secret files', () => {
  const fieldsOf = name => readFrontmatter(path.join(TREE_DIR, 'agents', `${name}.md`));
  assert.equal(String(fieldsOf('searcher').omitClaudeMd), 'true');
  for (const name of ['implementer', 'reviewer']) assert.equal(fieldsOf(name).omitClaudeMd, undefined, name);
  const body = fs.readFileSync(path.join(TREE_DIR, 'agents', 'searcher.md'), 'utf8');
  assert.match(body, /never a drive root/);
  assert.match(body, /secret files/);
  assert.match(body, /`\.env\*`/);
  assert.match(fs.readFileSync(path.join(TREE_DIR, 'CLAUDE.md'), 'utf8'), /searcher starts without the global and project rules/i);
});

test('settings.json spells every prefix rule with ` *`, never with the legacy `:*`', () => {
  const rules = [...SETTINGS.permissions.allow, ...SETTINGS.permissions.deny];
  assert.deepEqual(rules.filter(rule => /:\*\)$/.test(rule)), []);
});

// CLCFG-08: the deny backstop refuses the forcing forms of git clean only; the read-only dry run stays with pre-bash.
test('settings.json deny rules refuse git clean -f forms and leave the dry run alone', () => {
  const denyRules = SETTINGS.permissions.deny;
  for (const tool of ['Bash', 'PowerShell']) {
    for (const command of ['git clean -fd', 'git clean -xdf', 'git clean --force -d', 'git clean -d -f']) {
      assert.ok(denyRules.some(rule => ruleMatches(rule, tool, command)), `${tool} ${command}`);
    }
    for (const command of ['git clean -n', 'git clean --dry-run -d', 'git clean -nd']) {
      assert.deepEqual(denyRules.filter(rule => ruleMatches(rule, tool, command)), [], `${tool} ${command}`);
    }
  }
});

// CLCFG-09: the Read deny backstop (hook down) names the other .env.<name> files secrets.js refuses, but no template.
test('settings.json deny rules refuse a Read of the other .env.<name> files secrets.js refuses', () => {
  assertReadDenied(['.env.dev', '.env.prod', '.env.qa', '.env.ci', '.env.stage', '.env.preview']);
});

// SECRETS-06: the Read deny backstop names the key containers and credential stores secrets.js refuses by name.
test('settings.json deny rules refuse a Read of key containers and credential stores, not of a project auth.json', () => {
  assertReadDenied(['server.pfx', 'client.p12', 'putty.ppk', '.git-credentials', '.credentials.json', 'mcp-auth.json', 'id_ed25519']);
  assertReadAllowed(['auth.json', 'credentials.json', 'pfx.md']);
});

// CLCFG-02..06: the Workflow template.
test('item-pipeline.js names the config dir by its slot, reviews as the reviewer agent and runs tests in a heavy slot', () => {
  // the source, not the render: the render fills the slot with the config dir
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'clients', 'claude', 'files', 'skills', 'worktree-item-pipeline', 'scripts', 'item-pipeline.js'), 'utf8');
  assert.doesNotMatch(source, /~\/\.claude/, 'a literal config dir');
  assert.match(source, /\{\{agents:config-dir\}\}\/scripts\/heavy\.mjs --cache/);
  const text = fs.readFileSync(ITEM_PIPELINE, 'utf8');
  const reviewCall = text.split('\n').find(line => /agent\(reviewPrompt/.test(line));
  assert.match(reviewCall, /agentType: 'reviewer'/);
  assert.match(text, /const PAR = `[^`]*heavy\.mjs -- bash "\$\{A\.SKILL_SCRIPTS\}\/par_run\.sh"/);
  assert.match(text, /exit 75 = no heavy slot/);
  assert.match(text, /oldest first, the last one is HEAD/);
  assert.match(text, /skip this step: the reviewed tree is the merged tree/);
});

// Runs the template body with stand-ins for the Workflow tool's args, agent() and pipeline().
function runTemplate({ args, agent, filledAdapter }) {
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  let body = fs.readFileSync(ITEM_PIPELINE, 'utf8').replace(/^export const meta = /m, 'const meta = ');
  if (filledAdapter) body = body.replace(/^const ADAPTER = \{[\s\S]*?\n\}/m, "const ADAPTER = new Proxy({}, { get: () => 'filled' })");
  // pipeline(): each item through its three stages in order
  const pipeline = async (items, implementStage, reviewStage, integrateStage) => {
    const results = [];
    for (const item of items) results.push(await integrateStage(await reviewStage(await implementStage(item), item), item));
    return results;
  };
  return new AsyncFunction('args', 'agent', 'pipeline', body)(args, agent, pipeline);
}

test('item-pipeline.js stops with the unfilled ADAPTER fields before any agent starts', async () => {
  let agentCalls = 0;
  await assert.rejects(runTemplate({ args: [{ id: 'X' }], agent: async () => { agentCalls += 1; } }),
    /fill ADAPTER: PROJECT, MAIN, SKILL_SCRIPTS, BOOTSTRAP, CACHE_REBUILD, TEST_ONE, MERGE_ENV, TESTS_NEW, TESTS_TOUCHED, EXTRA_RULES, SPEC, VERDICT, WORKFLOW_KEYS/);
  assert.equal(agentCalls, 0);
});

test('item-pipeline.js gives every agent the test keys of the workflow line and says they win', async () => {
  const prompts = {};
  // the first review rejects, so a fix round runs and its prompt is checked too
  const major = { severity: 'major', where: 'x', description: 'd', required_fix: 'f' };
  const reviews = [{ approve: false, problems: [major] }, { approve: true, problems: [] }];
  const agent = async (prompt, { phase }) => {
    prompts[phase] = prompt;
    if (phase === 'Review') return { ...reviews.shift(), tests_rerun: [], summary: '' };
    if (phase === 'Integrate') return { merged: true, status: 'merged', conflicts_resolved: [], flakes: [], preexisting_failures: [], summary: '' };
    return { worktree_path: 'wt', branch: 'b', status: 'done', commits: [], red_runs: [], green_runs: [], tests_to_rerun: [], deviations: '', open_concerns: '', evidence: [], not_verified: [] };
  };
  await runTemplate({ args: [{ id: 'X', title: 't' }], agent, filledAdapter: true });
  for (const phase of ['Implement', 'Review', 'Fix', 'Integrate']) {
    assert.match(prompts[phase], /keys of the `workflow:` line with their values\): filled\. /, phase);
    assert.match(prompts[phase], /A key set here wins over the METHOD, review and fix texts /, phase);
    assert.match(prompts[phase], /tests=off: write no new test and demand no test and no red run/, phase);
  }
  assert.match(prompts.Implement, /write the regression test FIRST and record its red run \(unless TEST SETTINGS say otherwise\)/);
  assert.match(prompts.Review, /lack red evidence \(unless TEST SETTINGS say otherwise\)/);
  assert.match(prompts.Fix, /red-then-green for missed defects \(unless TEST SETTINGS say otherwise\)/);
});

test('item-pipeline.js hands the coordinator what a not-approved item needs to be resumed', async () => {
  const impl = { worktree_path: '/w', branch: 'b', status: 'done', commits: [{ sha: 'abc', subject: 's' }], open_concerns: '' };
  const review = { approve: false, problems: [{ severity: 'major', where: 'x', description: 'd', required_fix: 'f' }], tests_rerun: [], summary: 'no' };
  const agent = async (prompt, options) => (options.phase === 'Review' ? review : impl);
  const [result] = await runTemplate({ args: [{ id: 'A', title: 't' }], agent, filledAdapter: true });
  assert.equal(result.status, 'not_approved');
  assert.deepEqual(result.resume.review, review);
  assert.equal(result.resume.impl.branch, 'b');
  assert.equal(result.evidence, undefined);
});

const DONE_IMPL = { worktree_path: '/w t', branch: 'b', status: 'done', commits: [{ sha: 'abc', subject: 's' }], tests_to_rerun: ['one'], open_concerns: '' };
const APPROVAL = { approve: true, problems: [{ severity: 'minor', where: 'x', description: 'a minor', required_fix: 'f' }], tests_rerun: [], summary: 'yes' };

test('item-pipeline.js reports a dead reviewer as review_failed and resumes it at the review', async () => {
  const agent = async (prompt, options) => (options.phase === 'Review' ? null : DONE_IMPL);
  const [result] = await runTemplate({ args: [{ id: 'C', title: 't' }], agent, filledAdapter: true });
  assert.equal(result.status, 'review_failed');
  assert.equal(result.resume.review, undefined);
  const phases = [];
  const resumed = async (prompt, options) => { phases.push(options.phase); return options.phase === 'Review' ? APPROVAL : { merged: true, status: 'merged' }; };
  await runTemplate({ args: [{ id: 'C', title: 't', resume: result.resume }], agent: resumed, filledAdapter: true });
  assert.deepEqual(phases, ['Review', 'Integrate']);
});

test('item-pipeline.js stops an item whose fix round is blocked and keeps what resumes it', async () => {
  const rejection = { ...APPROVAL, approve: false };
  const phases = [];
  const agent = async (prompt, options) => {
    phases.push(options.phase);
    if (options.phase === 'Review') return rejection;
    return options.phase === 'Fix' ? { ...DONE_IMPL, status: 'blocked' } : DONE_IMPL;
  };
  const [result] = await runTemplate({ args: [{ id: 'D', title: 't' }], agent, filledAdapter: true });
  assert.deepEqual(phases, ['Implement', 'Review', 'Fix']);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.resume.review, rejection);
});

test('item-pipeline.js keeps the minor problems and tests of an item whose integrator died', async () => {
  const agent = async (prompt, options) => ({ Implement: DONE_IMPL, Review: APPROVAL, Integrate: null })[options.phase];
  const [result] = await runTemplate({ args: [{ id: 'E', title: 't' }], agent, filledAdapter: true });
  assert.equal(result.status, 'integrate_failed');
  assert.deepEqual(result.pre, { worktree_path: '/w t', branch: 'b', tests: ['one'], review: APPROVAL });
  let integratorPrompt = '';
  const relaunched = async prompt => { integratorPrompt = prompt; return { merged: true, status: 'merged' }; };
  await runTemplate({ args: [{ id: 'E', title: 't', pre: result.pre }], agent: relaunched, filledAdapter: true });
  assert.match(integratorPrompt, /a minor/);
  assert.match(integratorPrompt, /1\. cd "\/w t";/);
  assert.match(integratorPrompt, /bash "filled\/merge_item\.sh" b \. Give that call a 1200000 ms timeout/);
  assert.match(integratorPrompt, /Exit 14 LOCK_TIMEOUT/);
});

test('item-pipeline.js keeps the evidence and deviations of a stale item', async () => {
  const impl = { worktree_path: '/w', branch: 'b', status: 'stale', commits: [], open_concerns: '', evidence: [{ claim: 'c', evidence: 'e', measured: true }], deviations: 'already fixed', not_verified: [] };
  const [result] = await runTemplate({ args: [{ id: 'B', title: 't' }], agent: async () => impl, filledAdapter: true });
  assert.equal(result.status, 'stale');
  assert.deepEqual(result.evidence.evidence, impl.evidence);
  assert.equal(result.evidence.deviations, 'already fixed');
  assert.equal(result.resume, undefined);
});

// the Read deny backstop for the private key and local settings files, and the start-up report of leftover processes
test('settings.json deny rules refuse a Read of private keys and local settings files, and a start reports leftovers', () => {
  assertReadDenied(['cert.pem', 'server.key', 'mise.local.toml', '.envrc', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ecdsa_sk', 'id_ed25519', 'id_ed25519_sk']);
  const startup = SETTINGS.hooks.SessionStart.find(entry => entry.matcher === 'startup');
  assert.ok(startup && startup.hooks.some(hook => /sweep\.js" --report$/.test(hook.command)), 'sweep.js --report at startup');
});
