// Checks the script of the clarify-form skill that gathers a project's open decisions (open-decisions.mjs) on an invented
// project in the scratch folder: every marked decision once, with its source and what waits for it, none that is
// answered, and after the answers what they unblocked. The logic is the same in every render, so it runs on one client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { FULL_RUN_CLIENT, SCRATCH_BASE, describeEachClient, hookEnvironment } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 60000;

function writeText(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

function task(id, status, extra = {}) {
  const { reason = null, action = null, objective = `Objective of ${id}`, dependsOn = [] } = extra;
  return {
    task_id: id,
    tracking: {
      status, owner_required: status === 'blocked_owner', depends_on: dependsOn,
      human_intervention: { required: status === 'blocked_owner', reason, action_required: action, resume_condition: reason && 'the owner answered' },
    },
    task: { title: `Title of ${id}`, objective },
  };
}

const REQUIREMENTS = [
  '# Requirements', '', '## Assumptions', '- A-001: prices hold no tax', '',
  '## Open questions',
  '- Q-001: How long are orders kept? It decides the size of the disk. The owner answers.',
  '- Q-002: Which currencies? Answered 2026-12-01: euro only.',
  '- ~~Q-003: Is there a guest order?~~',
  '- Q-004: Who may delete an order?',
  '  It changes the rights of the staff page.', '',
  '## Later', '- nothing here is open', '',
].join('\n');

const DESIGN = [
  '# Design', '',
  'The mail service is OPEN: our own server or a provider?', '',
  'The word `TBD` in code is no mark, and open questions in prose are none either.', '',
  '```', 'TBD: not in a code block', '```', '',
  '## Open decisions', '',
  '| ID | Question | Answer |', '|---|---|---|',
  '| Q-001 | How long are orders kept? | |',
  '| Q-005 | Dark mode? | decided (2026-12-02): yes |',
  '| Q-006 | Which logo? | |', '',
].join('\n');

const REGISTRY = [
  '# Audit', '',
  '| ID | Severity | Title | Route |', '|---|---|---|---|',
  '| AUD-001 | high | Sum is wrong | now |',
  '| AUD-002 | medium | Old backups are kept for ever | owner decision |', '',
].join('\n');

const LEDGER = [
  '# Move - ledger', '',
  '- 2026-12-10 10:00 local. P-3 blocked (owner): which host gets the files?',
  '  RESUME: P-4.', '',
].join('\n');

describeEachClient([FULL_RUN_CLIENT], target => {
  const SCRIPT = path.join(target.treeDir, 'skills', 'clarify-form', 'scripts', 'open-decisions.mjs');

  function makeProject() {
    const root = path.join(SCRATCH_BASE, `decisions-${crypto.randomBytes(5).toString('hex')}`, 'my shop');
    const agents = path.join(root, '.agents', 'project');
    const tasks = [
      task('S-1', 'blocked_owner', { reason: 'Waits for Q-004', action: 'Say who may delete an order' }),
      task('S-2', 'blocked_owner', { reason: 'Two payment providers fit', action: 'Pick the payment provider' }),
      task('S-3', 'todo', { objective: 'Delete old orders (Q-001)' }),
      task('S-4', 'todo', { dependsOn: ['S-2'] }),
      task('S-5', 'done', { objective: 'Was about Q-001' }),
    ];
    for (const item of tasks) writeText(path.join(agents, 'tasks', `${item.task_id}.json`), JSON.stringify(item));
    writeText(path.join(agents, 'REQUIREMENTS.md'), REQUIREMENTS);
    writeText(path.join(agents, 'audit-2026-12-05.md'), REGISTRY);
    writeText(path.join(agents, 'archive', 'OLD.md'), '## Open questions\n- Q-099: long gone?\n');
    writeText(path.join(root, 'docs', 'DESIGN.md'), DESIGN);
    writeText(path.join(root, 'plans', 'move.ledger.md'), LEDGER);
    return { root, agents, ledger: path.join(root, 'plans', 'move.ledger.md') };
  }

  function projectWith(files) {
    const root = path.join(SCRATCH_BASE, `decisions-${crypto.randomBytes(5).toString('hex')}`, 'my shop');
    fs.mkdirSync(root, { recursive: true });
    for (const [name, text] of Object.entries(files)) writeText(path.join(root, name), text);
    return { root };
  }

  const idsOf = decisions => decisions.map(item => item.id).sort();

  function run(project, args = []) {
    const env = hookEnvironment(path.dirname(project.root));
    return spawnSync(process.execPath, [SCRIPT, '--repo', project.root, ...args], { cwd: project.root, env, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  function gather(project, args = []) {
    const result = run(project, ['--json', ...args]);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).decisions;
  }

  test('collecting open decisions is a trigger of this skill alone, and its marks are the ones the script reads', () => {
    const skillsDir = path.join(target.treeDir, 'skills');
    const files = fs.readdirSync(skillsDir).map(name => path.join(skillsDir, name, 'SKILL.md')).filter(file => fs.existsSync(file));
    const owners = files.filter(file => /^description: .*open decisions/m.test(fs.readFileSync(file, 'utf8')));
    assert.deepEqual(owners.map(file => path.basename(path.dirname(file))), ['clarify-form']);
    // the text the skill writes behind an answered entry is one the script takes as answered
    const project = makeProject();
    writeText(path.join(project.root, 'docs', 'DESIGN.md'), '## Open decisions\n- Q-006: Which logo? Answered 2026-12-10: the round one\n');
    assert.ok(!gather(project).some(decision => decision.id === 'Q-006'));
  });

  test('every marked decision once, with its sources and what waits for it, none that is answered', () => {
    const project = makeProject();
    const decisions = gather(project, ['--file', project.ledger]);
    const byId = Object.fromEntries(decisions.map(item => [item.id ?? item.text, item]));
    assert.deepEqual(Object.keys(byId).sort(), [
      'AUD-002', 'P-3', 'Q-001', 'Q-004', 'Q-006', 'S-2', 'The mail service is OPEN: our own server or a provider?',
    ].sort());
    assert.deepEqual(byId['Q-001'].sources, ['.agents/project/REQUIREMENTS.md:7', 'docs/DESIGN.md:15']);
    assert.deepEqual(byId['Q-001'].waits, ['S-3']);
    // the task that waits for Q-004 is not a second decision
    assert.deepEqual(byId['Q-004'].waits, ['S-1']);
    assert.match(byId['Q-004'].text, /Who may delete an order\? It changes the rights/);
    assert.deepEqual([byId['S-2'].sources, byId['S-2'].waits], [['.agents/project/tasks/S-2.json'], ['S-2', 'S-4']]);
    assert.match(byId['S-2'].text, /Two payment providers fit.*Pick the payment provider/);
    assert.deepEqual(byId['P-3'].sources, ['plans/move.ledger.md:3']);
  });

  test('two questions with one Q- number stay two; the same question in two places stays one', () => {
    const project = projectWith({
      '.agents/project/REQUIREMENTS.md': '## Open questions\n- Q-001: How long are orders kept?\n',
      '.agents/project/SPEC.md': '## Open questions\n- Q-001: Which payment provider do we use?\n',
      '.agents/project/STACK-EVALUATION.md': '## Open questions\n- Q-001: How long are the orders kept for?\n',
      'docs/DESIGN.md': '## Open questions\n- ~~Q-001: How are orders paid?~~\n',
    });
    const decisions = gather(project);
    assert.deepEqual(decisions.map(item => [item.id, item.sources.length, item.otherWords]), [['Q-001', 2, true], ['Q-001', 1, true]]);
    assert.match(decisions[1].text, /payment provider/);
    assert.match(run(project).stdout, /^ {3}same ID, other words: one question or two\?$/m);
    const earlier = path.join(path.dirname(project.root), 'decisions.json');
    fs.writeFileSync(earlier, run(project, ['--json']).stdout);
    const requirements = path.join(project.root, '.agents', 'project', 'REQUIREMENTS.md');
    fs.appendFileSync(requirements, '  Answered 2026-12-10: two years.\n');
    const { stdout } = run(project, ['--since', earlier]);
    assert.match(stdout, /^answered now: Q-001 \(\.agents\/project\/REQUIREMENTS\.md:2\)$/m);
    assert.match(stdout, /^1 open decisions/m);
  });

  test('only the question tells two entries with one Q- number apart, not why it matters or who answers', () => {
    const table = question => `## Open questions\n| ID | Question | Why it matters | Who answers |\n|---|---|---|---|\n| Q-001 | ${question} | blocks the price page | owner |\n`;
    const rows = projectWith({ 'docs/A.md': table('Which tax rate?'), 'docs/B.md': table('Which currency?') });
    const earlier = path.join(path.dirname(rows.root), 'decisions.json');
    fs.writeFileSync(earlier, run(rows, ['--json']).stdout);
    assert.equal(gather(rows).length, 2);
    writeText(path.join(rows.root, 'docs', 'A.md'), table('Which tax rate? Answered 2026-12-10: 19 percent.'));
    assert.match(run(rows, ['--since', earlier]).stdout, /^answered now: Q-001 \(docs\/A\.md:4\)$/m);
    const items = projectWith({
      'docs/A.md': '## Open questions\n- Q-002: Which host? It changes the monthly cost. The owner answers.\n',
      'docs/B.md': '## Open questions\n- Q-002: Which database? It changes the monthly cost. The owner answers. Answered 2026-12-01: SQLite\n',
    });
    assert.deepEqual(gather(items).map(item => item.sources), [['docs/A.md:2']]);
    // a question of small words only is compared with all its text
    const plain = projectWith({
      'docs/A.md': '## Open questions\n- Q-003: How do we do it? The export of orders.\n',
      'docs/B.md': '## Open questions\n- Q-003: How do we do it? The login of staff.\n',
    });
    assert.equal(gather(plain).length, 2);
  });

  test('an assumption is no open question, and a bold line "Open questions" heads a section', () => {
    const project = projectWith({
      '.agents/project/CONVENTIONS.md': '# Conventions\n\n**Open questions**\n- Q-004: Tabs or spaces?\n\n**Naming**\n- camel case\n',
      '.agents/project/REQUIREMENTS.md': '## 6. Assumptions and open questions\n- A-001: prices hold no tax\n- Q-002: Which tax rate?\n\n| ID | Assumption |\n|---|---|\n| A-002 | one shop |\n',
    });
    assert.deepEqual(idsOf(gather(project)), ['Q-002', 'Q-004']);
    // A-<n> can also be the ID of a ledger item or of an audit finding, which the owner is asked about
    const owned = projectWith({
      'wip.md': '- A-7 blocked (owner): which host gets the files?\n',
      'docs/register.md': '| ID | Title | Route |\n|---|---|---|\n| A-9 | Delete the old table? | owner |\n',
    });
    assert.deepEqual(idsOf(gather(owned)), ['A-7', 'A-9']);
  });

  test('a design written from the template of system-design lists its question, not its risks', () => {
    const template = fs.readFileSync(path.join(target.treeDir, 'skills', 'system-design', 'references', 'design-template.md'), 'utf8');
    const full = template.split('```markdown\n')[2].split('\n```')[0];
    const design = full.split('\n').flatMap(line => [
      line,
      ...(/^## .*risks/i.test(line) ? ['| Risk | Effect | What reduces it |', '|---|---|---|', '| The mail service is slow | late mails | retry |'] : []),
      ...(/^## .*open questions/i.test(line) ? ['', '- Q-002: Which host? The owner answers.'] : []),
    ]).filter(line => !line.startsWith('<')).join('\n');
    assert.deepEqual(idsOf(gather(projectWith({ '.agents/project/DESIGN.md': design }))), ['Q-002']);
  });

  test('a placeholder answer and an answer word inside a question leave it open', () => {
    const rows = [['Q-001', ''], ['Q-002', '-'], ['Q-003', 'TBD'], ['Q-004', 'open'], ['Q-005', 'decided (2026-12-02): yes'], ['Q-006', 'none yet'], ['Q-007', '?']];
    const project = projectWith({
      'docs/DESIGN.md': [
        '## Open decisions', '', '| ID | Question | Answer |', '|---|---|---|', ...rows.map(([id, answer]) => `| ${id} | What now? | ${answer} |`), '',
        '## Open questions',
        '- Q-010: Not yet decided: euro or dollar?',
        '- Q-011: How should a dispute be resolved: refund or voucher?',
        '- Q-012: Which columns are dropped: notes or tags?',
        '- Q-013: Which host? Answered 2026-12-01: ours.',
        '- Q-014: Who reads it? **Answered:** admins',
        '- Q-015: Who signs it? - decided: the owner',
        '- Q-016: Which port? (resolved: 80)',
        '- Q-017: Which key? Not decided: maybe later.',
        '- Q-018: Which path?', '  Decided: the short one.',
        '- Q-019: answered: yes', '',
        '## Open decisions of the page', '', '| ID | Decision |', '|---|---|', '| Q-020 | Which colour? |', '',
        '## Open decisions of the shop', '', '| ID | Topic | Decision |', '|---|---|---|', '| Q-021 | Colour | blue |', '',
      ].join('\n'),
    });
    assert.deepEqual(idsOf(gather(project)), ['Q-001', 'Q-002', 'Q-003', 'Q-004', 'Q-006', 'Q-007', 'Q-010', 'Q-011', 'Q-012', 'Q-017', 'Q-020']);
  });

  test('a ledger entry is read item by item: each blocked one is listed with its own text', () => {
    const entry = text => `- 2026-12-10 10:00 local. ${text}\n  RESUME: P-4.\n`;
    const dropped = projectWith({ 'wip.md': entry('P-2 dropped (D-12). P-3 blocked (owner): which host gets the files?') });
    assert.deepEqual(gather(dropped).map(item => [item.id, item.text]), [['P-3', 'P-3 blocked (owner): which host gets the files?']]);
    const two = projectWith({ 'wip.md': entry('P-3 blocked (owner): which host? P-5 blocked (owner): is the re-run done? Decisions: D-13.\n  OWNER (10:00, verbatim): "dropped: nothing"') });
    assert.deepEqual(gather(two).map(item => item.text), ['P-3 blocked (owner): which host?', 'P-5 blocked (owner): is the re-run done?']);
    const closed = projectWith({ 'wip.md': [
      '- [x] P-1 blocked (owner): which name?', '- ~~2026-12-09. P-2 blocked (owner): which logo? Decisions: D-1.~~',
      '- P-3 blocked (owner): Answered: the round one', '- P-4 blocked (owner): which day?', '',
    ].join('\n') });
    assert.deepEqual(idsOf(gather(closed)), ['P-4']);
  });

  test('in a ledger the newest state of an item counts, and a blocked row of the in-flight table is open', () => {
    const project = projectWith({
      'plans/shop.ledger.md': [
        '# Shop - ledger', '', '## In flight', '',
        '| Task | Worktree | Branch | Agent (role, id) | State | Next step |', '|---|---|---|---|---|---|',
        '| P-7 | ../shop-p-7 | p-7 | implementer a1 | blocked (owner) | ask |',
        '| P-8 | ../shop-p-8 | p-8 | implementer a2 | building | review |', '',
        '## Entries', '',
        '- 2026-12-12 09:00 local. P-11 blocked, owner reminded; P-12 blocked by the owner decision on the host.',
        '  OWNER (08:00, verbatim): "I want P-10 done this week" -> interpreted as: P-10 first.', '  RESUME: P-13 todo once the owner answered.',
        '- 2026-12-11 09:00 local. The owner answered P-3. Decisions: D-12. P-3 in-progress.', '  RESUME: P-3.',
        '- 2026-12-10 10:00 local. P-3 blocked (owner): which host gets the files? P-4 blocked (owner): which price?', '  RESUME: P-4.',
        '- 2026-12-09 10:00 local. P-4 todo; P-5 MERGED abc1234; P-6 blocked (owner): which name? Decisions: D-11. P-9 blocked (owner): which day?', '  RESUME: P-6.',
        '- 2026-12-08 10:00 local. P-5 blocked (owner): which logo?', '  RESUME: P-5.',
        '- 2026-12-07 10:00 local. P-10 blocked (owner): which disk? P-11 blocked (owner): which key? P-12 blocked (owner): which port? P-13 blocked (owner): which user?', '',
        '## Batches', '', '| Batch | Items | Workflow run | Result |', '|---|---|---|---|',
        '| 1 | P-3, P-14 | w1 | P-3 blocked (owner): which host? P-14 blocked (owner): which bucket? |', '',
      ].join('\n'),
    });
    const decisions = gather(project, ['--file', path.join(project.root, 'plans', 'shop.ledger.md')]);
    assert.deepEqual(idsOf(decisions), ['P-10', 'P-11', 'P-12', 'P-13', 'P-14', 'P-4', 'P-6', 'P-7', 'P-9']);
    assert.equal(decisions.find(item => item.id === 'P-14').text, 'P-14 blocked (owner): which bucket?');
    assert.match(decisions.find(item => item.id === 'P-4').text, /^P-4 blocked \(owner\): which price\?$/);
  });

  test('a blocked item written into a table cell is listed, unless the row holds an answer', () => {
    const project = projectWith({ 'wip.md': [
      '| Task | State | Next step | Answer |', '|---|---|---|---|',
      '| P-2 | building | P-3 blocked (owner): which host? | |',
      '| P-4 | building | P-5 blocked (owner): which price? | ten |',
      '| P-6 | blocked (owner) | then P-8 blocked (owner): which disk? | |', '',
    ].join('\n') });
    assert.deepEqual(idsOf(gather(project)), ['P-3', 'P-6', 'P-8']);
  });

  test('the list is short, and says so when nothing is open', () => {
    const project = makeProject();
    const { stdout } = run(project);
    assert.match(stdout, /^6 open decisions/);
    assert.match(stdout, /^\d\. Q-001: .*\n {3}source: \.agents\/project\/REQUIREMENTS\.md:7, docs\/DESIGN\.md:15; waits: S-3$/m);
    fs.rmSync(path.join(project.root, 'docs'), { recursive: true });
    fs.rmSync(project.agents, { recursive: true });
    assert.match(run(project).stdout, /^no open decisions/);
  });

  test('after the answers it names the answered decisions and the tasks they unblock', () => {
    const project = makeProject();
    const earlier = path.join(path.dirname(project.root), 'decisions.json');
    fs.writeFileSync(earlier, run(project, ['--json']).stdout);
    const requirements = path.join(project.agents, 'REQUIREMENTS.md');
    // answered in one of its two places is answered
    fs.writeFileSync(requirements, REQUIREMENTS.replace('The owner answers.', 'The owner answers. Answered 2026-12-10: two years (from the invoice date).'));
    const providers = task('S-2', 'todo');
    fs.writeFileSync(path.join(project.agents, 'tasks', 'S-2.json'), JSON.stringify(providers));
    const { stdout } = run(project, ['--since', earlier]);
    assert.match(stdout, /^answered now: Q-001, S-2$/m);
    assert.match(stdout, /^unblocked now: S-3, S-2, S-4 \(after S-2\)$/m);
    assert.match(stdout, /^4 open decisions/m);
  });

  test('it changes nothing and refuses a wrong option in one line', () => {
    const project = makeProject();
    const listing = () => fs.readdirSync(project.root, { recursive: true }).sort();
    const before = listing();
    run(project);
    assert.deepEqual(listing(), before);
    for (const args of [['--nothing'], ['--file', 'missing.md'], ['--since', project.ledger]]) {
      const result = run(project, args);
      assert.equal(result.status, 2, args.join(' '));
      assert.match(result.stderr, /^open-decisions: [^\n]+\n$/);
    }
  });
});
