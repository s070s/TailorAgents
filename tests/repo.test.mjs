// Static checks of every client's scratch render (tests/support/rendered-clients.mjs): JSON files parse, skills have
// frontmatter within the description budget, the tech guides are complete and well formed, the toolkit inventory is
// consistent, and every hook and plugin script compiles. Client-only checks of the native config live in
// tests/<client>/config.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { ALL_CLIENTS, REPO_DIR, describeEachClient } from './support/rendered-clients.mjs';
import { filesUnder, readFrontmatter, readJson, skillFiles } from './support/tree-files.mjs';
import { readManifest } from '../tools/render.mjs';

// Every client lists every skill description in its context; the sum stays within this budget.
const DESCRIPTION_BUDGET_CHARS = 8000;
const DESCRIPTION_WARN_SHARE = 0.95;
const CHECK_TIMEOUT_MS = 30000;
// extension and content hash of a script -> the result of its node --check, shared by the renders of every client
const CHECKED_SCRIPTS = new Map();
// a Workflow template (top-level return and export): the Workflow tool runs it, node --check cannot read it
const UNCHECKABLE_SCRIPT = 'skills/worktree-item-pipeline/scripts/item-pipeline.js';
const GUIDE_HEADINGS = ['## Correctness', '## Performance', '## Security', '## Errors and causes', '## Bad practices', '## Edge cases', '## Verify'];
const MAX_GUIDE_LINES = 250;
const RULE_SECTIONS = ['## Correctness', '## Performance', '## Security', '## Edge cases'];
// Clients whose rules run long jobs in one foreground call (OpenCode does not use its background shells: the stop guard
// cannot track them).
const FOREGROUND_ONLY_CLIENTS = ['opencode'];
// Clients whose guards refuse a removal command instead of asking (Copilot cannot show a hook's question; Codex refuses
// every wrapped form such as `cmd /c rd`).
const REMOVAL_REFUSED_CLIENTS = ['copilot', 'codex'];
// The repo is public: a home folder written out (C:\Users\<name> with single, doubled or forward slashes, /c/Users/<name>,
// or the C--Users-<name> project slug) may only carry one of these made-up account names, or no name (<user>, $env:...).
const WRITTEN_HOME = /(?<![a-z0-9])[a-z](?::[\\/]+|--|(?<=\/[a-z])\/)users(?:[\\/]+|-)([a-z0-9_][^\\/\s"'`|),;:-]*)/gi;
const NEUTRAL_ACCOUNTS = ['me', 'x', 'test', 'longse~1', 'runner~1'];
// Names of private projects, clients, people and places, one per line (# starts a comment); kept outside the tracked files.
const PRIVATE_NAMES_FILE = 'info/private-names';
// Hardware and network name of a real PC: a CPU model (also one that ends in a letter and a digit) and the name Windows
// gives a PC on its own, 15 characters in all.
const CPU_MODEL = /\bi[3579]-\d{4,5}[A-Z]*\d*\b|\bRyzen \d/;
const DEFAULT_PC_NAME = /\b(?:DESKTOP-[A-Z0-9]{7}|LAPTOP-[A-Z0-9]{8})\b/;

function trackedFiles() {
  const listing = spawnSync('git', ['-C', REPO_DIR, 'ls-files', '-z'], { encoding: 'utf8', timeout: CHECK_TIMEOUT_MS });
  assert.equal(listing.status, 0, `git ls-files failed: ${listing.stderr}`);
  return listing.stdout.split('\0').filter(name => name !== '' && fs.existsSync(path.join(REPO_DIR, name)));
}

test('the task template names only verification methods tasks.mjs accepts', () => {
  const read = (...parts) => fs.readFileSync(path.join(REPO_DIR, 'core', ...parts), 'utf8');
  const accepted = JSON.parse(/const VERIFICATION_METHODS = (\[[^\]]*\])/.exec(read('scripts', 'tasks.mjs'))[1]);
  // the example lists stand in the comment lines right above each "verification_method"
  const comments = [...read('project', 'task-template.jsonc').matchAll(/\/\/ Examples: ((?:.*\r?\n\s*\/\/)*.*)\r?\n\s*"verification_method"/g)];
  assert.equal(comments.length, 2);
  for (const [, list] of comments) {
    const names = list.replace(/\/\/|\.\s*$/g, ' ').split(',').map(name => name.trim()).filter(Boolean);
    assert.deepEqual(names.filter(name => !accepted.includes(name)), []);
  }
});

// skill-authoring's eval rule, on the source files
test('every skill evals.json has the form and at least three scenarios', () => {
  const MINIMUM_SCENARIOS = 3;
  const skillsDir = path.join(REPO_DIR, 'core', 'skills');
  const withEvals = fs.readdirSync(skillsDir).filter(name => fs.existsSync(path.join(skillsDir, name, 'evals', 'evals.json')));
  assert.ok(withEvals.length > 0);
  for (const name of withEvals) {
    const { skill_name: skillName, evals } = readJson(path.join(skillsDir, name, 'evals', 'evals.json'));
    assert.equal(skillName, name);
    assert.ok(evals.length >= MINIMUM_SCENARIOS, `${name}: ${evals.length} scenario(s)`);
    for (const scenario of evals) assert.ok(scenario.id && scenario.prompt && scenario.expected_output && scenario.assertions?.length, `${name}: scenario ${scenario.id}`);
  }
});

// README is the map of the repo: a new skill, installer file or tool needs its row
test('the README tables name every skill and every file of installer/ and tools/', () => {
  const lines = readLines(path.join(REPO_DIR, 'README.md'));
  const tableAfter = heading => {
    const start = lines.findIndex(line => line.startsWith(heading));
    assert.ok(start >= 0, `README has no line "${heading}"`);
    const first = lines.findIndex((line, index) => index > start && line.startsWith('|'));
    const end = lines.findIndex((line, index) => index > first && !line.startsWith('|'));
    return lines.slice(first, end).join('\n');
  };
  const tracked = trackedFiles();
  const namesUnder = folder => [...new Set(tracked.filter(name => name.startsWith(`${folder}/`)).map(name => name.slice(folder.length + 1).split('/')[0]))];
  const skills = namesUnder('core/skills').filter(name => name !== 'SKILLS-INDEX.md');
  const skillTable = tableAfter('Skills (`core/skills/');
  assert.deepEqual(skills.filter(name => !skillTable.includes(`\`${name}\``)), []);
  const fileTable = tableAfter('### `installer/` and `tools/`');
  const files = ['installer', 'tools'].flatMap(folder => namesUnder(folder).map(name => `${folder}/${name}`));
  assert.deepEqual(files.filter(name => !fileTable.includes(name)), []);
});

// a review of work nobody did through the implementer (a docs change, the main session's own diff) has no table
test('the reviewer checks an evidence table when its brief holds one, and says when an implementer\'s is missing', () => {
  const reviewer = fs.readFileSync(path.join(REPO_DIR, 'core', 'agents', 'reviewer.md'), 'utf8');
  assert.match(reviewer, /when the brief holds an implementer's evidence table, check it first/);
  assert.match(reviewer, /when an implementer did the work and the brief has no table, say so in one line/);
});

test('every tracked JSON file parses', () => {
  const names = trackedFiles().filter(name => name.endsWith('.json'));
  assert.ok(names.length > 0, 'the repo tracks JSON files');
  for (const name of names) {
    const text = fs.readFileSync(path.join(REPO_DIR, name), 'utf8');
    // a source with slots is JSON only once rendered; the render test parses it then
    if (text.includes('{{agents:')) continue;
    assert.doesNotThrow(() => readJson(path.join(REPO_DIR, name)), `${name} does not parse`);
  }
});

test('no tracked file outside tests/ writes out the home folder of a real account', () => {
  const accountsIn = text => [...text.matchAll(WRITTEN_HOME)].map(match => match[1].toLowerCase());
  assert.deepEqual(accountsIn('C:\\Users\\jo C:\\\\Users\\\\jo c:/users/jo /c/Users/jo C--Users-jo-Desktop <C:/Users/<user>> /api/users/1'),
    ['jo', 'jo', 'jo', 'jo', 'jo'], 'every way to write the folder is read');
  const files = trackedFiles().filter(name => !name.startsWith('tests/'));
  assert.ok(files.length > 0);
  const found = files.filter(name => accountsIn(fs.readFileSync(path.join(REPO_DIR, name), 'utf8')).some(account => !NEUTRAL_ACCOUNTS.includes(account)));
  assert.deepEqual(found, [], 'write C:\\Users\\me instead');
});

test('skills ship only invented example adapters, and no skill or client file names the GitHub owner or a CPU model', () => {
  const files = trackedFiles();
  const adapters = files.filter(name => /^core\/skills\/[^/]+\/adapters\//.test(name));
  assert.deepEqual(adapters.filter(name => !/\/adapters\/example-[a-z-]+\.md$/.test(name)), [], 'project facts go into the project profile of that project');
  const shipped = files.filter(name => /^(core|clients)\//.test(name));
  const personal = new RegExp(`github\\.com\\/s070s|\\bs070s\\/|${CPU_MODEL.source}`);
  assert.deepEqual(shipped.filter(name => personal.test(fs.readFileSync(path.join(REPO_DIR, name), 'utf8'))), []);
});

// the project records under .claude/project are public too
test('no tracked file outside tests/ names a CPU model or the network name Windows gave a PC', () => {
  for (const sample of ['a laptop with an i7-1234X5', 'i5-12345K, 8 GB', 'Ryzen 9']) assert.match(sample, CPU_MODEL);
  for (const sample of ['DESKTOP-ABC1234 is off', 'LAPTOP-9Z8Y7X6W']) assert.match(sample, DEFAULT_PC_NAME);
  for (const sample of ['desktop-app-1', 'DESKTOP-WINDOW', 'DESKTOP-9Z8Y7X6W', 'LAPTOP-9Z8Y7X6']) assert.doesNotMatch(sample, DEFAULT_PC_NAME);
  const found = [];
  for (const name of trackedFiles().filter(file => !file.startsWith('tests/'))) {
    const text = fs.readFileSync(path.join(REPO_DIR, name), 'utf8');
    for (const pattern of [CPU_MODEL, DEFAULT_PC_NAME]) if (pattern.test(text)) found.push(name);
  }
  assert.deepEqual(found, [], 'write the PC by what it is (cores, RAM, "the owner\'s PC")');
});

test('no tracked file holds a name of the private-names list of this clone', t => {
  const gitDir = spawnSync('git', ['-C', REPO_DIR, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8', timeout: CHECK_TIMEOUT_MS });
  assert.equal(gitDir.status, 0, gitDir.stderr);
  const listFile = path.join(gitDir.stdout.trim(), PRIVATE_NAMES_FILE);
  if (!fs.existsSync(listFile)) return t.skip(`no ${PRIVATE_NAMES_FILE} in the git folder of this clone`);
  const names = readLines(listFile).map(line => line.trim().toLowerCase()).filter(line => line !== '' && !line.startsWith('#'));
  assert.ok(names.length > 0, 'the list holds a name');
  const found = [];
  for (const name of trackedFiles()) {
    const text = `${name}\n${fs.readFileSync(path.join(REPO_DIR, name), 'utf8')}`.toLowerCase();
    // the position in the list, not the name: test logs get shared
    names.forEach((privateName, index) => { if (text.includes(privateName)) found.push(`${name}: name ${index + 1} of the list`); });
  }
  assert.deepEqual(found, []);
});

function relativeLinks(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(match => match[1]).filter(target => !/^[a-z]+:/i.test(target) && !target.startsWith('#'));
}

function readLines(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');
}

describeEachClient(ALL_CLIENTS, target => {
  const SKILLS_DIR = path.join(target.treeDir, 'skills');
  const TECH_GUIDES_DIR = path.join(SKILLS_DIR, 'tech-guides');
  const label = filePath => path.relative(target.treeDir, filePath);
  const guideFiles = () => filesUnder(TECH_GUIDES_DIR, '.md').filter(filePath => path.dirname(filePath) !== TECH_GUIDES_DIR);

  test('every JSON file of the render parses', () => {
    const files = filesUnder(target.treeDir, '.json');
    assert.ok(files.length > 0);
    for (const filePath of files) {
      assert.doesNotThrow(() => readJson(filePath), `${label(filePath)} does not parse`);
    }
  });

  test('every skill has frontmatter with a name and a description', () => {
    const files = skillFiles(SKILLS_DIR);
    assert.ok(files.length > 0);
    for (const filePath of files) {
      const fields = readFrontmatter(filePath);
      assert.ok(fields, `${label(filePath)} has no frontmatter`);
      assert.ok(fields.name, `${label(filePath)} has no name`);
      assert.ok(fields.description, `${label(filePath)} has no description`);
    }
  });

  // The 8000 is this repo's own ceiling on the descriptions alone; each client's documented skill-listing budget, or
  // that none was found, is in docs/CLIENT-FACTS.md ("Skill-listing budget"). What a client lists each session is
  // name + description, so that size and the headroom are printed on every run, with a warning above 95 % of the
  // ceiling; the assertion stays on the descriptions.
  test(`skill descriptions together stay within ${DESCRIPTION_BUDGET_CHARS} characters`, t => {
    const fieldsOfSkills = skillFiles(SKILLS_DIR).map(filePath => readFrontmatter(filePath) || {});
    const total = fieldsOfSkills.reduce((sum, fields) => sum + (fields.description || '').length, 0);
    // Claude Code lists a skill as "- name: description" and its budget counts the names too (CLIENT-FACTS)
    const listed = fieldsOfSkills.reduce((sum, fields) => sum + `- ${fields.name}: ${fields.description}\n`.length, 0);
    const warning = total > DESCRIPTION_BUDGET_CHARS * DESCRIPTION_WARN_SHARE ? ' WARNING: above 95 % of the budget' : '';
    t.diagnostic(`${target.id}: descriptions ${total} of ${DESCRIPTION_BUDGET_CHARS} characters (${DESCRIPTION_BUDGET_CHARS - total} left), as list lines ${listed}${target.id === 'claude' ? ' (Claude Code: 8000 for a 200K window)' : ''}${warning}`);
    assert.ok(total <= DESCRIPTION_BUDGET_CHARS, `descriptions total ${total} characters`);
  });

  // uv is an essential tool, CPython an optional one: on a PC without it `python` is missing or only the Store alias.
  test('skills: every text and script header that starts a Python script does it with uv run', () => {
    const plainPython = /(?<!uv run [^`\n]*)\bpython3?(?:\.exe)? (?:-\S+ (?:utf8 )?)*"?[^\s"`]+\.py\b/;
    const problems = [];
    for (const filePath of [...filesUnder(SKILLS_DIR, '.md'), ...filesUnder(SKILLS_DIR, '.py')].filter(name => !name.startsWith(TECH_GUIDES_DIR + path.sep))) {
      readLines(filePath).forEach((line, index) => {
        if (plainPython.test(line)) problems.push(`${label(filePath)}:${index + 1}`);
      });
    }
    assert.deepEqual(problems, []);
  });

  // Collects every problem before failing, so one run lists them all.
  test('tech-guides: every relative link resolves, every guide is indexed and has the required headings', () => {
    const problems = [];
    for (const filePath of filesUnder(TECH_GUIDES_DIR, '.md')) {
      for (const linkTarget of relativeLinks(filePath)) {
        const resolved = path.resolve(path.dirname(filePath), linkTarget.split('#')[0]);
        if (!fs.existsSync(resolved)) problems.push(`${label(filePath)} links to missing ${linkTarget}`);
      }
    }
    const indexed = new Set(relativeLinks(path.join(TECH_GUIDES_DIR, 'SKILL.md')).map(linkTarget => path.resolve(TECH_GUIDES_DIR, linkTarget)));
    const guides = guideFiles();
    assert.ok(guides.length > 0);
    for (const filePath of guides) {
      if (!indexed.has(filePath)) problems.push(`${label(filePath)} is not linked from SKILL.md`);
      const headings = readLines(filePath).filter(line => line.startsWith('## '));
      if (headings.join('|') !== GUIDE_HEADINGS.join('|')) problems.push(`${label(filePath)}: ## headings are ${headings.join(', ')}; need exactly ${GUIDE_HEADINGS.join(', ')}`);
    }
    assert.deepEqual(problems, []);
  });

  test(`tech-guides: every guide has at most ${MAX_GUIDE_LINES} lines`, () => {
    const tooLong = guideFiles().filter(filePath => readLines(filePath).length > MAX_GUIDE_LINES)
      .map(filePath => `${label(filePath)}: ${readLines(filePath).length} lines`);
    assert.deepEqual(tooLong, []);
  });

  // A | inside a table cell, even inside backticks, starts a new column unless it is written \|.
  test('tech-guides: every row of a table has as many columns as the table before it, so no | is left unescaped in a cell', () => {
    const problems = [];
    for (const filePath of guideFiles()) {
      let expectedColumns = 0;
      readLines(filePath).forEach((line, index) => {
        if (!line.startsWith('|')) {
          expectedColumns = 0;
          return;
        }
        const columns = line.split(/(?<!\\)\|/).length;
        if (expectedColumns === 0) expectedColumns = columns;
        if (columns !== expectedColumns) problems.push(`${label(filePath)}:${index + 1} has ${columns - 1} pipes, the table header has ${expectedColumns - 1}`);
      });
    }
    assert.deepEqual(problems, []);
  });

  // A bullet may continue on indented lines; its source link can sit on the last one.
  // The source is an https link, inline or reference-style (`[text][label]` with a `[label]: https://...` line in the same guide).
  test('tech-guides: every rule bullet in the rule sections has an https source link and every reference label is defined', () => {
    const problems = [];
    for (const filePath of guideFiles()) {
      const definedLabels = new Set([...fs.readFileSync(filePath, 'utf8').matchAll(/^\[([^\]]+)\]:\s*https?:\/\/\S+\s*$/gm)].map(match => match[1].toLowerCase()));
      const usedLabels = text => [...text.replace(/`[^`]*`/g, '').matchAll(/\[[^\]]+\]\[([^\]]+)\]/g)].map(match => match[1].toLowerCase());
      const hasSource = text => /\]\(https?:\/\/[^)\s]+\)/.test(text) || usedLabels(text).some(labelName => definedLabels.has(labelName));
      // A pointer bullet only links to another guide (relative .md links), as guide-format.md asks for rules a cross-cutting guide holds.
      const isPointer = text => /\]\((?!https?:)[^)\s]+\.md[^)\s]*\)/.test(text) && !/\]\(https?:/.test(text);
      readLines(filePath).forEach((line, index) => {
        for (const labelName of usedLabels(line)) {
          if (!definedLabels.has(labelName)) problems.push(`${label(filePath)}:${index + 1} uses the undefined link label [${labelName}]`);
        }
      });
      let inRuleSection = false;
      let bullet = null;
      const closeBullet = () => {
        if (bullet && !hasSource(bullet.text) && !isPointer(bullet.text)) problems.push(`${label(filePath)}:${bullet.lineNumber} has no https source link`);
        bullet = null;
      };
      readLines(filePath).forEach((line, index) => {
        if (line.startsWith('## ')) {
          closeBullet();
          inRuleSection = RULE_SECTIONS.includes(line.trim());
        } else if (inRuleSection && line.startsWith('- ')) {
          closeBullet();
          bullet = { lineNumber: index + 1, text: line };
        } else if (bullet && /^\s+\S/.test(line)) {
          bullet.text += ` ${line.trim()}`;
        } else {
          closeBullet();
        }
      });
      closeBullet();
    }
    assert.deepEqual(problems, []);
  });

  test('inventory.json: unique ids, and every needs, with and group reference exists', () => {
    const inventory = readJson(path.join(SKILLS_DIR, 'fresh-pc-setup', 'inventory.json'));
    // Claude's inventory lists plugins, the other clients' list MCP servers
    const items = [...inventory.tools, ...(inventory.plugins ?? []), ...(inventory.mcp ?? [])];
    const ids = items.map(item => item.id);
    assert.deepEqual(ids.filter((id, index) => ids.indexOf(id) !== index), [], 'duplicate item ids');
    const groupIds = inventory.groups.map(group => group.id);
    assert.deepEqual(groupIds.filter((id, index) => groupIds.indexOf(id) !== index), [], 'duplicate group ids');
    // items are referenced by id, plugins by their short name (the part before @), as inventory.ps1 does;
    // needs is one name or a list of names
    const names = new Set(items.map(item => item.id.split('@')[0]));
    for (const item of items) {
      for (const needed of [].concat(item.needs || [], item.with || [])) {
        assert.ok(names.has(needed), `${item.id} needs unknown item ${needed}`);
      }
      for (const group of item.groups || []) assert.ok(groupIds.includes(group), `${item.id} names unknown group ${group}`);
    }
  });

  // The installers leave out the optional servers a PC did not choose, so the skill must not promise one.
  test('fresh-pc-setup names the MCP servers every PC gets and those only a PC that chose them has', () => {
    const servers = readJson(path.join(SKILLS_DIR, 'fresh-pc-setup', 'inventory.json')).mcp ?? [];
    const idsOf = tier => servers.filter(server => server.tier === tier).map(server => server.id).sort();
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'fresh-pc-setup', 'SKILL.md'), 'utf8');
    if (servers.length === 0) {
      assert.match(skill, /plugins likewise: installed but disabled at user scope/);
      return;
    }
    const [, essential, optional] = /install\.ps1 adds to [^\n]*?, (\S+) and those of ([^\n]+?) this PC chose/.exec(skill) ?? [];
    assert.deepEqual([essential], idsOf('essential'));
    assert.deepEqual(optional.split(/, | and /).sort(), idsOf('optional'));
    assert.match(skill, /-Optional` replaces this PC's whole choice\), or write the whole (table|server entry)/);
  });

  test('every hook, plugin, skill and tool script passes node --check', () => {
    const folders = ['hooks', 'plugins', 'skills', 'scripts'].map(name => path.join(target.treeDir, name)).filter(folder => fs.existsSync(folder));
    const scripts = folders.flatMap(folder => [...filesUnder(folder, '.js'), ...filesUnder(folder, '.mjs')]);
    const exception = path.join(target.treeDir, UNCHECKABLE_SCRIPT);
    const files = scripts.filter(filePath => path.resolve(filePath) !== path.resolve(exception));
    // only Claude's render holds the template
    if (target.id === 'claude') assert.equal(scripts.length - files.length, 1, `${UNCHECKABLE_SCRIPT} is gone: drop the exception`);
    assert.ok(files.length > 0);
    for (const filePath of files) {
      // The shared hook files are byte-identical in every render, and no render has a package.json: one check per
      // distinct content and extension (the extension decides CommonJS or ES module) gives the same verdict.
      const key = `${path.extname(filePath)}:${crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')}`;
      if (!CHECKED_SCRIPTS.has(key)) {
        const result = spawnSync(process.execPath, ['--check', filePath], { encoding: 'utf8', timeout: CHECK_TIMEOUT_MS });
        CHECKED_SCRIPTS.set(key, { status: result.status, stderr: result.stderr });
      }
      const checked = CHECKED_SCRIPTS.get(key);
      assert.equal(checked.status, 0, `${label(filePath)}: ${checked.stderr}`);
    }
  });

  const rulesText = () => fs.readFileSync(path.join(target.treeDir, readManifest(target.id).targets['rules/global.md']), 'utf8');
  const agentTexts = () => {
    const files = filesUnder(path.join(target.treeDir, 'agents'), '');
    return new Map(files.map(filePath => [path.basename(filePath), fs.readFileSync(filePath, 'utf8')]));
  };

  test('the implementer waits for long runs the way this client runs them', () => {
    const implementer = [...agentTexts()].find(([name]) => name.startsWith('implementer.'));
    assert.ok(implementer, 'no implementer agent file');
    if (FOREGROUND_ONLY_CLIENTS.includes(target.id)) {
      assert.doesNotMatch(implementer[1], /completion notice|background run/);
      assert.match(implementer[1], /one foreground `heavy\.mjs` call/);
    } else {
      assert.match(implementer[1], /never in a sleep or polling loop/);
    }
    // Codex's shell call has no timeout: it hands back a running job after 30 s (docs/CLIENT-FACTS.md, Codex "Long shell calls")
    if (target.id === 'codex') {
      const waiting = /returns after at most 30 s[^\n]*`write_stdin`/;
      assert.match(implementer[1], waiting);
      assert.match(rulesText(), waiting);
      assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'rules-tests', 'SKILL.md'), 'utf8'), waiting);
      for (const filePath of filesUnder(target.treeDir, '')) {
        assert.doesNotMatch(fs.readFileSync(filePath, 'utf8'), /no background mode|whose timeout covers|shell tool (waits for|cannot keep)/, label(filePath));
      }
    }
  });

  // An agent never sees the `workflow:` line, so the brief has to carry its test keys and the agent has to follow them.
  test('the brief carries the workflow test keys, and the implementer runs no full suite or single test on its own account', () => {
    const [, implementer] = [...agentTexts()].find(([name]) => name.startsWith('implementer.'));
    assert.match(rulesText(), /^- Brief fully [^\n]*`tests` and `test_\*` keys of the `workflow:` line/m);
    assert.match(implementer, /as the brief's test keys say \(`tests`, `test_each_task`, `test_end`, `test_scope`, `test_gate`\)/);
    assert.match(implementer, /full suite or e2e only when the brief asks for that run/);
    assert.match(implementer, /With `test_each_task=on` run each new or changed test at once/);
    assert.doesNotMatch(implementer, /final check run and run the full suite and e2e/);
  });

  test('no agent description offers reviews to the implementer, and the reviewer answers a non-review brief directly', () => {
    const files = [...agentTexts().values()];
    const codexConfig = path.join(target.treeDir, 'config.toml');
    if (fs.existsSync(codexConfig)) files.push(fs.readFileSync(codexConfig, 'utf8'));
    for (const text of files) assert.doesNotMatch(text, /single-file reviews/);
    const reviewer = [...agentTexts()].find(([name]) => name.startsWith('reviewer.'));
    assert.match(reviewer[1], /instead of a review gets a direct answer/);
  });

  test('the rules file names only this client\'s tools and steps', () => {
    const text = rulesText();
    assert.doesNotMatch(text, /session's task list/);
    // Codex offers update_plan only when config.toml turns it on (docs/CLIENT-FACTS.md, Codex "Plan tool")
    if (/`update_plan`/.test(text) && !/^\[tools\.update_plan\]/m.test(fs.readFileSync(path.join(target.treeDir, 'config.toml'), 'utf8'))) {
      assert.match(text, /`update_plan` if offered, else a numbered list in chat/);
    }
    if (target.id !== 'claude') assert.doesNotMatch(text, /TaskStop/);
    // a lone $ opens cmd.exe on Windows (docs/CLIENT-FACTS.md, Copilot "User's own shell at the prompt")
    if (target.id === 'copilot') assert.match(text, /`! <command>` at the Copilot prompt runs it in PowerShell; a lone `\$` opens cmd\.exe: type `pwsh` first/);
    // where the guards refuse every removal, the rules hand the reserved-name recipe to the user instead of running it
    // (rd removes only folders, so a file named nul needs the del form)
    const recipe = /folder `cmd \/c rd \/s \/q "\\\\\?\\<full path>"`, file `cmd \/c del \/f \/q` with the same path\)/.source;
    if (REMOVAL_REFUSED_CLIENTS.includes(target.id)) assert.match(text, new RegExp(`give the exact command \\(${recipe} for me to run`));
    else assert.match(text, new RegExp(`remove it at once \\(pwsh: ${recipe} and tell me`));
  });

  test('the rules let a started process run until the session ends, but stop helpers and a subagent\'s processes before the report', () => {
    // a server the owner is to look at must outlive the report that points to it
    assert.match(rulesText(), /before the session ends \(helpers, load generators and a subagent's: before the report\) stop every process you started, children included/);
  });

  test('the secrets rule names the example files that secrets.js lets through', () => {
    const secrets = createRequire(import.meta.url)(path.join(target.treeDir, 'hooks', 'cc', 'secrets.js'));
    const line = rulesText().split('\n').find(text => text.includes('Secrets: never read'));
    for (const name of secrets.ENV_TEMPLATES) assert.ok(line.includes(`\`${name}\``), `${name} in: ${line}`);
  });

  test('the C# and justfile rules reach the client, as a rule file or inline in the rules file', () => {
    const texts = filesUnder(target.treeDir, '.md').map(filePath => fs.readFileSync(filePath, 'utf8'));
    assert.ok(texts.some(text => text.includes('`roslynator analyze <sln|csproj> -v m`')), 'no C# rule');
    assert.ok(texts.some(text => text.includes('set windows-shell := ["pwsh"')), 'no justfile rule');
  });
});

// The numbers of the lines with a skip option that gives no reason: its value, strings and bracketed parts left out, is
// a comparison or a negation with no && or ? behind it. A name or a call (noPwsh, noBash()) holds its text elsewhere.
function bareSkips(text) {
  const found = [];
  for (const option of text.matchAll(/\bskip:\s*/g)) {
    let value = '';
    let depth = 0;
    let quote = null;
    for (let index = option.index + option[0].length; index < text.length; index += 1) {
      const char = text[index];
      if (quote) {
        if (char === '\\') index += 1;
        else if (char === quote) quote = null;
      } else if ('\'"`'.includes(char)) quote = char;
      else if (depth === 0 && (char === ',' || char === '}')) break;
      else if ('([{'.includes(char)) depth += 1;
      else if (')]}'.includes(char)) depth -= 1;
      else if (depth === 0) value += char;
    }
    if (/^!|[!=]==?|[<>]/.test(value) && !/&&|\?/.test(value)) found.push(text.slice(0, option.index).split('\n').length);
  }
  return found;
}

test('no skip option is a bare condition, so a run says why a test was skipped', () => {
  const bare = trackedFiles().filter(name => name.startsWith('tests/') && name.endsWith('.mjs'))
    .flatMap(file => bareSkips(fs.readFileSync(path.join(REPO_DIR, file), 'utf8')).map(line => `${file}:${line}`));
  assert.deepEqual(bare, [], 'write { skip' + ': condition && \'reason\' }');
});

test('the skip check flags a comparison or a negation without a reason, and no named or explained one', () => {
  const inTest = value => `test('a', { skip${':'} ${value} }, () => {});`;
  for (const value of ["process.platform !== 'win32'", '!hasAlias(\'a.exe\')', '!client.quickSweep', '!(a && b)', 'count < 2']) {
    assert.deepEqual(bareSkips(inTest(value)), [1], value);
  }
  for (const value of ['noPwsh', 'noBash()', "process.platform !== 'win32' && 'Windows only'", "!hasAlias('a.exe') && 'no alias here'",
    "ready ? false : 'not ready'", "spawnSync('bash', ['-c', 'true']).status !== 0 && 'needs bash'"]) {
    assert.deepEqual(bareSkips(inTest(value)), [], value);
  }
});

// The numbers of the lines where a test body (test, it or an alias such as fullTest) returns, on one line or as the only
// statement of a block, before its first assertion and without t.skip.
function silentReturns(text) {
  // the line itself, or a helper on the line before that was handed the test context
  const skips = line => /skip|\(t[,)]/.test(line);
  const lines = text.split(/\r?\n/);
  const found = [];
  // indent of the body of the test being read; null outside one, and after its first assertion
  let bodyIndent = null;
  for (const [index, line] of lines.entries()) {
    const opening = line.match(/^(\s*)(?:it|\w*[tT]est)\(.*=> \{$/);
    if (opening) { bodyIndent = `${opening[1]}  `; continue; }
    if (/assert|checkResult/.test(line)) { bodyIndent = null; continue; }
    if (bodyIndent === null || !line.startsWith(`${bodyIndent}if (`)) continue;
    const returnsAlone = line.endsWith('{') && /^\s*return;/.test(lines[index + 1] ?? '');
    if ((/\) return;/.test(line) || returnsAlone) && !skips(line) && !skips(lines[index - 1])) found.push(index + 1);
  }
  return found;
}

// A plain return ends a node test as passed: a test whose tool is missing says t.skip instead.
test('no test body returns early, before its first assertion, without t.skip (R4-SWTESTS-08)', () => {
  const silent = trackedFiles().filter(name => name.startsWith('tests/') && name.endsWith('.test.mjs'))
    .flatMap(file => silentReturns(fs.readFileSync(path.join(REPO_DIR, file), 'utf8')).map(line => `${file}:${line}`));
  assert.deepEqual(silent, []);
});

test('the early-return check reads test aliases and a block that only returns (R5-CLI-07)', () => {
  const body = (opening, ...lines) => [opening, ...lines.map(line => `  ${line}`), '  assert.ok(true);', '});'].join('\n');
  for (const opening of ['test(\'a\', () => {', 'it(\'a\', () => {', 'fullTest(\'a\', { timeout: 1 }, async () => {', 'browserTest(\'a\', () => {']) {
    assert.deepEqual(silentReturns(body(opening, 'if (!tool) return;')), [2], opening);
    assert.deepEqual(silentReturns(body(opening, 'if (!tool) {', '  return;', '}')), [2], opening);
    assert.deepEqual(silentReturns(body(opening, 'if (!tool) return t.skip(\'no tool\');')), [], opening);
    assert.deepEqual(silentReturns(body(opening, 'if (!tool) {', '  t.skip(\'no tool\');', '  return;', '}')), [], opening);
    assert.deepEqual(silentReturns(body(opening, 'assert.ok(first);', 'if (!tool) return;')), [], opening);
  }
});
