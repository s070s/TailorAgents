// Skill orchestrator: the shipped role cards are sound, scripts/org.mjs finds and prints them, the workflow setting
// `companies` chooses where it looks, and only the helper releaser pushes (the shell guard, Claude Code).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ALL_CLIENTS, REPO_DIR, SCRATCH_BASE, describeEachClient, hookEnvironment } from '../support/rendered-clients.mjs';

const TIMEOUT_MS = 30000;
const SKILL_DIR = path.join(REPO_DIR, 'core', 'skills', 'orchestrator');
const HELPERS = fs.readdirSync(path.join(REPO_DIR, 'core', 'agents')).map(name => name.replace(/\.md$/, '')).sort();

function runOrg(script, ...args) {
  const environment = { ...process.env };
  delete environment.AGENTS_CONFIG_DIR;
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: TIMEOUT_MS, env: environment });
}
const org = (...args) => runOrg(path.join(SKILL_DIR, 'scripts', 'org.mjs'), ...args);

// A small organisation in a scratch folder, removed after the test.
function withCards(files, body) {
  const folder = fs.mkdtempSync(path.join(SCRATCH_BASE, 'test-org-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
      fs.writeFileSync(path.join(folder, name), text);
    }
    return body(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
const CARDS = {
  'software/_company.md': '# Software\ncompany rules: shared line\n',
  'software/code.md': '# Code\nruns: implementer\nrules: department line\n\n## api-builder: API Builder\nBuild web endpoints.\n- endpoint-build: Write it. → Endpoint\nlimits: no deploys\n',
  'game/_company.md': '# Game\n',
  'game/art.md': `# Art\nruns: media-maker\n\n## sprite-artist: Sprite Artist\nalso: software/icon-artist\nDraw sprites.\n### Colours\n- palette-pick: Pick. → Palette\n### Shapes\n- shape-cut: ${'Cut it. '.repeat(1300)}→ Shape\n`,
};

test('the shipped cards pass the check, and authority.md names every helper there is', () => {
  const result = org('check');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^ok: \d{4} roles, 100 technology sheets, 5 companies/);
  const authority = fs.readFileSync(path.join(SKILL_DIR, 'references', 'authority.md'), 'utf8');
  const listed = [...authority.matchAll(/^\| ([a-z-]+) \|/gm)].map(match => match[1]).sort();
  assert.deepEqual(listed, HELPERS);
});

test('find ranks the role whose name and purpose hold the words first', () => {
  for (const [words, role] of [['mix a metal song', 'metal-mix-engineer'], ['write a promo video script', 'video-scriptwriter'], ['gdpr check of a form', 'gdpr-specialist']]) {
    const result = org('find', words, '--all', '--limit', '1');
    assert.equal(result.stdout.split(' ')[0], role, words);
  }
});

// Plain requests of an owner, each with the role that must be among the first three `find` prints.
const PLAIN_REQUESTS = {
  'plan a project': 'project-manager', 'manage the project schedule': 'project-manager',
  'user interface design': 'ui-designer', 'design a screen': 'ui-designer',
  'deploy to production': 'deployment-automation-engineer', 'set up CI': 'ci-cd-engineer',
  'database schema design': 'database-architect', 'design a database': 'database-architect',
  'software architecture': 'software-architect', 'refactor code': 'software-engineer', 'fix a bug': 'software-engineer',
  'optimize performance of an API': 'performance-engineer', 'profile memory use': 'performance-engineer',
  'write unit tests': 'unit-testing-specialist', 'penetration test': 'penetration-tester',
  'build a react component': 'react-specialist', 'next.js app': 'nextjs-specialist', 'android apps': 'android-engineer',
  'android app': 'android-engineer', 'write release notes': 'release-notes-specialist', 'migrate a database': 'database-migration-specialist',
  'check the apis': 'api-engineer', 'write documentation': 'technical-writer', c: 'c-specialist', r: 'r-specialist',
  'IT manager': 'it-manager', 'IT director': 'it-director', 'IT support': 'it-support-engineer',
};

test('find puts the role for a plain request among the first three, also for plurals and the languages C and R', () => {
  const missed = Object.entries(PLAIN_REQUESTS).filter(([words, role]) => {
    const found = org('find', ...words.split(' '), '--limit', '3').stdout.split('\n').map(line => line.split(' ')[0]);
    return !found.includes(role);
  });
  assert.deepEqual(missed.map(([words]) => words), []);
});

test('the words line of a card is searched like its purpose and is not printed by show', () => {
  const cards = { ...CARDS, 'software/code.md': CARDS['software/code.md'].replace('Build web endpoints.\n', 'Build web endpoints.\nwords: kettle descaling\n') };
  withCards(cards, folder => {
    assert.match(org('find', 'kettle', '--org', folder).stdout, /^api-builder \[software, implementer\]: Build web endpoints\./);
    assert.doesNotMatch(org('show', 'api-builder', '--org', folder).stdout, /kettle/);
    assert.equal(org('check', '--org', folder).status, 0);
  });
});

test('find looks only in the default company without a setting, and names a better role that is switched off', () => {
  withCards(CARDS, folder => {
    const result = org('find', 'draw', 'sprites', 'endpoints', '--org', folder);
    assert.match(result.stdout, /^sprite-artist \[game, media-maker\]/m, 'a card that also covers a software role stays findable');
    const hidden = { ...CARDS, 'game/art.md': CARDS['game/art.md'].replace('also: software/icon-artist\n', '') };
    withCards(hidden, other => assert.match(org('find', 'draw', 'sprites', '--org', other).stdout, /^note: sprite-artist fits best, but its company game is switched off/m));
  });
});

test('show prints the shared lines once, resolves an old id and a skill id, and outlines a long card', () => {
  withCards(CARDS, folder => {
    const card = org('show', 'api-builder', '--org', folder).stdout;
    for (const line of ['runs as implementer', 'shared line', 'department line', 'no deploys']) assert.ok(card.includes(line), line);
    const outline = org('show', 'icon-artist', '--org', folder).stdout;
    assert.match(outline, /### Colours\n {2}palette-pick\n/);
    assert.doesNotMatch(outline, /Cut it/);
    const part = org('show', 'sprite-artist', 'colours', '--org', folder).stdout;
    assert.match(part, /palette-pick: Pick/);
    assert.doesNotMatch(part, /shape-cut/);
    assert.match(org('show', 'endpoint-build', '--org', folder).stdout, /endpoint-build: Write it/);
    assert.equal(org('show', 'nobody', '--org', folder).status, 1);
  });
});

test('check names a doubled id, an unknown helper, an unknown reference and a missing company file', () => {
  const broken = {
    'software/a.md': '# A\nruns: boss\n\n## twin: Twin\nWork.\n- x: y → z\nuses: role ghost, tech nothing\n\n## twin: Twin\nWork.\n- x: y → z\n',
  };
  withCards(broken, folder => {
    const result = org('check', '--org', folder);
    assert.equal(result.status, 1);
    for (const text of ['no _company.md', 'the id is also in', 'runs must be one of', 'unknown role ghost', 'unknown tech nothing']) assert.ok(result.stdout.includes(text), text);
  });
});

test('check refuses a built result on a helper that may not edit files, and accepts a plan or a design', () => {
  const card = (id, helper, result) => `## ${id}: ${id}\nruns: ${helper}\nWork.\n- x: y → ${result}\n\n`;
  const cards = {
    'software/_company.md': '# S\n',
    'software/a.md': `# A\nruns: planner\n\n${card('coder', 'planner', 'Contract code with unit tests')}${card('flow', 'researcher', 'Working checkout payment flow')}`
      + `${card('scripter', 'releaser', 'Deployment script and runbook')}${card('maker', 'implementer', 'Tested model implementation')}`
      + `${card('designer', 'planner', 'Working agreement for the group')}${card('planning', 'planner', 'Terms and code configuration')}`,
  };
  withCards(cards, folder => {
    const result = org('check', '--org', folder);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.stdout.trim().split('\n').map(line => line.split(': ')[1]).sort(), ['coder', 'flow', 'scripter']);
  });
});

test('a card runs as the helper that can deliver its results', () => {
  const expected = {
    'smart-contract-engineer': 'implementer', 'payment-integration-engineer': 'implementer', 'actuarial-software-engineer': 'implementer',
    'healthtech-architect': 'planner', 'aerospace-software-engineer': 'planner', 'prototype-engineer': 'implementer', 'vr-engineer': 'implementer',
    'edge-ai-engineer': 'implementer', 'research-scientist': 'researcher', 'business-intelligence-developer': 'implementer', 'agent-developer': 'implementer',
    'release-notes-specialist': 'writer', 'testimonial-content-creator': 'writer', 'technical-support-engineer': 'tester', 'technical-seo': 'implementer',
    'marketing-dashboard': 'implementer', 'music-software-developer': 'implementer', 'greek-tax-research': 'researcher', 'regulatory-compliance': 'researcher',
    'investment-tax-analyst': 'finance-analyst',
  };
  const actual = Object.fromEntries(Object.keys(expected).map(id => [id, /runs as ([a-z-]+)\)/.exec(org('show', id).stdout)?.[1]]));
  assert.deepEqual(actual, expected);
});

test('wrong use exits 2', () => {
  for (const args of [[], ['nonsense'], ['find'], ['show'], ['tech'], ['find', 'x', '--limit', '0'], ['find', 'x', '--what'], ['list', 'nowhere']]) {
    assert.equal(org(...args).status, 2, args.join(' '));
  }
});

describeEachClient(ALL_CLIENTS, client => {
  test('the workflow setting companies chooses where find looks', () => {
    const configDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'test-org-config-'));
    try {
      fs.mkdirSync(path.join(configDir, 'scripts'));
      fs.copyFileSync(path.join(client.treeDir, 'scripts', 'workflow.mjs'), path.join(configDir, 'scripts', 'workflow.mjs'));
      const script = path.join(client.treeDir, 'skills', 'orchestrator', 'scripts', 'org.mjs');
      const find = () => runOrg(script, 'find', 'mix a metal song', '--limit', '1', '--config-dir', configDir);
      assert.match(find().stdout, /note: metal-mix-engineer fits best, but its company music is switched off/);
      const set = spawnSync(process.execPath, [path.join(configDir, 'scripts', 'workflow.mjs'), 'set', 'companies=software,music', '--config-dir', configDir], { encoding: 'utf8', timeout: TIMEOUT_MS });
      assert.equal(set.status, 0, set.stderr);
      assert.match(find().stdout, /^metal-mix-engineer \[music/);
    } finally {
      fs.rmSync(configDir, { recursive: true, force: true });
    }
  });

  test('installed in a config dir, the script finds the setting without an option', () => {
    const configDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'test-org-installed-'));
    try {
      const installed = path.join(configDir, 'skills', 'orchestrator');
      fs.cpSync(path.join(client.treeDir, 'skills', 'orchestrator'), installed, { recursive: true });
      fs.mkdirSync(path.join(configDir, 'scripts'));
      fs.copyFileSync(path.join(client.treeDir, 'scripts', 'workflow.mjs'), path.join(configDir, 'scripts', 'workflow.mjs'));
      fs.writeFileSync(path.join(configDir, 'workflow.json'), '{ "companies": "software,music" }');
      const found = runOrg(path.join(installed, 'scripts', 'org.mjs'), 'find', 'mix a metal song', '--limit', '1');
      assert.match(found.stdout, /^metal-mix-engineer \[music/, found.stderr);
    } finally {
      fs.rmSync(configDir, { recursive: true, force: true });
    }
  });

  test('the shell guard lets the command of the skill through', t => {
    if (client.id !== 'claude') return t.skip('the other clients run the same guard through their adapters');
    const skill = fs.readFileSync(path.join(client.treeDir, 'skills', 'orchestrator', 'SKILL.md'), 'utf8');
    const command = `${/`O` below = `([^`]+)`/.exec(skill)[1]} find code review`;
    const answer = spawnSync(process.execPath, [path.join(client.treeDir, 'hooks', 'cc', 'pre-bash.js')], {
      encoding: 'utf8', timeout: TIMEOUT_MS, env: hookEnvironment(SCRATCH_BASE),
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', permission_mode: 'bypassPermissions', cwd: REPO_DIR, tool_input: { command } }),
    });
    assert.equal(answer.status, 0, `${command}: ${answer.stderr}`);
  });

  test('a helper other than the releaser cannot push, the main session and the releaser can', t => {
    if (client.id !== 'claude') return t.skip('only Claude Code tells the hook which helper runs a command');
    const hook = path.join(client.treeDir, 'hooks', 'cc', 'pre-bash.js');
    const push = (helper, command = 'git push origin feature') => spawnSync(process.execPath, [hook], {
      encoding: 'utf8', timeout: TIMEOUT_MS, env: hookEnvironment(SCRATCH_BASE),
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', permission_mode: 'bypassPermissions', cwd: REPO_DIR, tool_input: { command }, ...(helper && { agent_id: 'a1', agent_type: helper }) }),
    });
    assert.equal(push(null).status, 0);
    assert.equal(push('releaser').status, 0);
    const refused = push('implementer');
    assert.equal(refused.status, 2, refused.stderr);
    assert.match(refused.stderr, /only the releaser pushes, publishes or deploys/);
    assert.equal(push('implementer', 'npm publish').status, 2);
    assert.equal(push('implementer', 'npx prisma db push --accept-data-loss').status, 0);
    assert.equal(push('implementer', 'git status').status, 0);
  });
});
