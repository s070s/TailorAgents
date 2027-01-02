// records.mjs: registry.json + batches.json -> rows-batches.json (task rows for tasks.mjs import) and docs/audit6/proposal.md
import fs from 'node:fs';
const W = '@@WORK@@', REPO = '@@REPO@@', D = `${REPO}/.claude/project/TailorAgents/docs/audit6`;
const R = JSON.parse(fs.readFileSync(`${W}/registry.json`, 'utf8')), B = JSON.parse(fs.readFileSync(`${W}/batches.json`, 'utf8')); const by = new Map(R.map(r => [r.source, r]));
const c = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 3).trimEnd() + '...' : s; };
const exists = f => fs.existsSync(`${REPO}/${f}`);
const rows = []; let order = 7000;
const waveName = { H: 'High', M: 'Medium', L: 'Low' };
for (const [id, b] of Object.entries(B)) { if (id.startsWith('O')) continue; const fs_ = b.findings.map(s => by.get(s)); order += 10;
  rows.push({ id: `OAP-AUD6-B-${id}`, title: `Audit 6 fix batch ${id}: ${fs_.length} ${waveName[b.wave]} findings (round ${b.round})`, order,
    objective: `Fix the registry rows ${b.registry.join(', ')} of docs/audit6/registry.md at their root cause, one commit per row, each with its test or guard case where one can run; a row that is wrong is closed with the evidence.`,
    status: 'todo', source_type: 'other', source_ref: `.claude/project/TailorAgents/docs/audit6/registry.md rows ${b.registry[0]} to ${b.registry.at(-1)} (batch ${id})`, depends_on: [], blocked_by: [], owner_required: false,
    files: b.files.filter(exists).slice(0, 14).map(p => ({ path: p, purpose: 'named by a finding of this batch' })),
    fr: fs_.map(r => `${r.rid} (${r.severity}, ${r.lens}): ${c(r.title, 180)}`),
    br: ['Nothing of docs/audit6/PLAN.md section 10 changes without the owner', 'No always-loaded text grows; no budget, ceiling or time-out is raised'],
    guidance: [`Fix wave ${waveName[b.wave]}, round ${b.round}: batches of one round share no code file.`, ...(b.risky ? ['Touches guards, adapters, the repo launcher or PowerShell: two reviewers.'] : [])],
    ac: [{ description: 'Every row of the batch is fixed with a commit, or closed, or handed to the owner or the Windows task with its reason, and the registry says which', verification_method: 'source_inspection', requirement_ids: ['FR-001'] },
      { description: 'The tests of the changed files pass and no test of the baseline gate set fails', verification_method: 'integration_test', requirement_ids: ['FR-001'] }],
    commands: [{ command: 'node tools/run-tests.mjs', purpose: 'full suite at the wave gate', required: true }], allow_deletion: false, allowed_packages: [] }); }
// Windows task
const win = R.filter(r => r.route === 'win-session');
rows.push({ id: 'OAP-AUD6-WIN', title: `Audit 6: ${win.length} findings that need a Windows session, and the Windows checks of the fixes`, order: 7900,
  objective: 'On a Windows PC: fix the registry rows routed win-session (installer, uninstall and sync logic that deletes, moves or overwrites files on the PC) and run the checks listed for the rows fixed without a Windows run.',
  status: 'blocked_owner', source_type: 'other', source_ref: '.claude/project/TailorAgents/docs/audit6/registry.md, route win-session and fix-here-win', depends_on: [], blocked_by: [], owner_required: true,
  human: { reason: 'The audit ran in a Linux cloud session: PowerShell code, the installer and the live clients cannot run there.', action_required: 'Start a session on the Windows PC and work this task.', resume_condition: 'A session on Windows 11 with the repo and the four clients.' },
  files: [{ path: '.claude/project/TailorAgents/docs/audit6/registry.md', purpose: 'the rows' }],
  fr: win.map(r => `${r.rid} (${r.severity}): ${c(r.title, 180)}`), guidance: ['The checks of rows fixed here without a Windows run are added to docs/audit6/STATUS.md when their batch lands.'],
  ac: [{ description: 'Every row routed win-session is fixed with a test in tests/install, or closed with the evidence', verification_method: 'integration_test', requirement_ids: ['FR-001'] }], commands: [{ command: 'node tools/run-tests.mjs', purpose: 'full suite on Windows', required: true }], allow_deletion: false, allowed_packages: [] });
// owner decisions
const OWN = JSON.parse(fs.readFileSync(`${W}/owner.json`, 'utf8')); const ownRows = [];
OWN.forEach((o, i) => { const r = by.get(o.source); const id = `OAP-AUD6-OWN-${String(i + 1).padStart(2, '0')}`; o.id = id; o.rid = r.rid; o.sev = r.severity;
  const chosen = o.answer ? o.options['ABC'.indexOf(o.answer)] : ''; const dep = o.batch && B[o.batch] && !o.batch.startsWith('O') ? [`OAP-AUD6-B-${o.batch}`] : [];
  if (o.answer) { const row = { id, title: `Owner decision (answered ${o.answer}): ${o.title}`, order: 7910 + i * 10, objective: `${o.what} Registry row ${r.rid}. Owner's answer of ${o.answered}: option ${o.answer}) ${chosen}`, status: 'todo', source_type: 'other', source_ref: `.claude/project/TailorAgents/docs/audit6/proposal.md item ${i + 1} (row ${r.rid})`,
    depends_on: dep, blocked_by: [], owner_required: false, files: o.files.filter(exists).map(p => ({ path: p, purpose: `named by option ${o.answer}` })), fr: [`${r.rid}: ${c(r.title, 200)}`],
    guidance: [`Owner's answer of ${o.answered}: option ${o.answer}.`, `Made in fix batch ${o.batch}${dep.length ? ` (task ${dep[0]})` : ' (a batch of its own for the owner-approved changes to permission lists and native config values; it starts after batch M02 has landed)'}.`, ...(o.correction ? [o.correction] : [])],
    ac: [{ description: 'The chosen option is made and tested, or, for an option that keeps things as they are, the gap is recorded in .agents/project/DESIGN.md as accepted', verification_method: 'source_inspection', requirement_ids: ['FR-001'] }], commands: [], allow_deletion: !!o.structural, allowed_packages: [] }; rows.push(row); ownRows.push(row); return; }
  rows.push({ id, title: `Owner decision: ${o.title}`, order: 7910 + i * 10, objective: `${o.what} Registry row ${r.rid}.`, status: 'blocked_owner', source_type: 'other', source_ref: `.claude/project/TailorAgents/docs/audit6/proposal.md item ${i + 1} (row ${r.rid})`,
    depends_on: [], blocked_by: [], owner_required: true, human: { reason: o.why_owner, action_required: `Choose: ${o.options.map((x, j) => `${'ABC'[j]}) ${x}`).join(' ')}`, resume_condition: 'The owner names the option.' },
    files: o.files.filter(exists).map(p => ({ path: p, purpose: 'changed by option A' })), fr: [`${r.rid}: ${c(r.title, 200)}`], guidance: [`Recommended: ${o.recommend}`, ...(o.done_now ? [`Made without the decision: ${o.done_now}`] : [])],
    ac: [{ description: 'The chosen option is made and tested, or the gap is recorded in .agents/project/DESIGN.md as accepted', verification_method: 'source_inspection', requirement_ids: ['FR-001'] }], commands: [], allow_deletion: false, allowed_packages: [] }); });
fs.writeFileSync(`${W}/rows-batches.json`, JSON.stringify(rows, null, 1)); fs.writeFileSync(`${W}/rows-owner.json`, JSON.stringify(ownRows, null, 1));
const md = `# Audit 6: decisions for the owner

These ${OWN.length} changes are not made without your yes (PLAN.md section 10). Everything else in the registry is fixed without them. Each item has its task \`OAP-AUD6-OWN-<nn>\`.${OWN.every(o => o.answer) ? `\n\nAnswered by the owner on ${OWN[0].answered} ("Apply recommended"): ${OWN.map((o, i) => `${i + 1}${o.answer}`).join(', ')}. The column "Answer" holds the option and the fix batch that makes it.` : ''}

| No | Row | Severity | What | Why it is your decision | Options | Recommended | Answer | Effect on the four measures |
|---|---|---|---|---|---|---|---|---|
${OWN.map((o, i) => `| ${i + 1} | ${o.rid} | ${o.sev} | ${o.what}${o.done_now ? ` Made without the decision: ${o.done_now}` : ''} | ${o.why_owner} | ${o.options.map((x, j) => `${'ABC'[j]}) ${x}`).join('<br>')} | ${o.recommend} | ${o.answer ? `${o.answer} (batch ${o.batch})` : 'open'} | ${o.effect} |`).join('\n')}

## Structure changes (merge, rename, split, removal of a skill or helper)

Round 1 proposes one: item ${OWN.findIndex(o => o.structural) + 1}.${OWN.find(o => o.structural)?.correction ? ' ' + OWN.find(o => o.structural).correction : ''} The auditors settled every other overlap with a pointer on both sides ("Not for X (skill Y)") instead of a merge.
`;
fs.writeFileSync(`${D}/proposal.md`, md); console.log('rows', rows.length, 'proposal bytes', md.length);
