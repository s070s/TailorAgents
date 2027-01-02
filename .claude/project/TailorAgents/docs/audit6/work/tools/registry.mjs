// registry.mjs [--write]: findings.json -> registry.json (+ ids.json, stable R6-nnn ids) and, with --write,
// the registry table in the repo (.claude/project/TailorAgents/docs/audit6/registry.md).
// Optional inputs: batches.json ({ batches: [{ id, findings: [R6-nnn] }] }), state.json ({ "R6-nnn": { state, commit, note } }),
// routes.json ({ "<source id or R6-nnn>": { route, why } }: the coordinator's route where it differs from the verifier's).
import fs from 'node:fs';
const W = '@@WORK@@', REPO = '@@REPO@@';
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const F = rd(`${W}/findings.json`, null); if (!F) { console.error('no findings.json: run build.mjs first'); process.exit(2); }
const ids = rd(`${W}/ids.json`, {}), state = rd(`${W}/state.json`, {}), routes = rd(`${W}/routes.json`, {}), B = rd(`${W}/batches.json`, {});
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Info'];
const live = F.filter(f => ['confirmed', 'severity_changed', 'unverified', 'unchecked'].includes(f.verdict));
live.sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || a.unit.localeCompare(b.unit) || a.id.localeCompare(b.id));
let n = Math.max(0, ...Object.values(ids).map(x => +x.slice(3)));
for (const f of live) if (!ids[f.id]) ids[f.id] = `R6-${String(++n).padStart(3, '0')}`;
fs.writeFileSync(`${W}/ids.json`, JSON.stringify(ids, null, 1));
const batchOf = {}; for (const [bid, b] of Object.entries(B)) for (const id of b.registry ?? []) batchOf[id] = bid;
const R = live.map(f => { const rid = ids[f.id]; const r = routes[rid] ?? routes[f.id]; const st = state[rid] ?? {};
  const route = r?.route ?? f.route ?? (f.windows_only ? 'win-session' : 'fix-here');
  return { rid, source: f.id, covers: f.covers ?? [], unit: f.unit, severity: f.severity, lens: f.lens ?? 'defect', area: `${f.area ?? ''} ${f.area_name ?? ''}`.trim(), title: f.title, location: f.location ?? [], evidence: f.evidence ?? '',
    scenario: f.scenario ?? '', root_cause: f.root_cause ?? '', fix: f.better_fix || f.fix || '', fix_files: f.fix_files ?? [], fix_skill: f.fix_skill ?? '', structural: !!f.structural, fix_without_structure: f.fix_without_structure ?? '',
    clients: f.clients ?? [], test_idea: f.test_idea ?? '', windows_only: !!f.windows_only, verdict: f.verdict, route, route_why: r?.why ?? f.route_why ?? '', verifier_why: f.why ?? '', settles: f.settles ?? '',
    batch: batchOf[rid] ?? '', state: st.state ?? 'open', commit: st.commit ?? '', note: st.note ?? '' }; });
fs.writeFileSync(`${W}/registry.json`, JSON.stringify(R, null, 1));
const cnt = (a, k) => { const m = {}; for (const x of a) m[x[k] || '-'] = (m[x[k] || '-'] ?? 0) + 1; return m; };
const line = m => Object.entries(m).map(([k, v]) => `${k} ${v}`).join(', ');
const bySev = cnt(R, 'severity'), sevLine = SEV.filter(s => bySev[s]).map(s => `${s} ${bySev[s]}`).join(', ');
console.log(`rows ${R.length}: ${sevLine}`); console.log('route:', line(cnt(R, 'route'))); console.log('lens:', line(cnt(R, 'lens'))); console.log('state:', line(cnt(R, 'state')));
console.log('structural:', R.filter(r => r.structural).length, '| verdict:', line(cnt(R, 'verdict')));
if (!process.argv.includes('--write')) process.exit(0);
const cell = (s, max) => { let t = String(s ?? '').replace(/\/mnt\/a4\/(repo\/)?/g, '<trial>/').replace(/\/tmp\/claude-0\/s\/\d+\/scratchpad\/a6\/(wt\/audit\/)?/g, '<work>/').replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim(); if (max && t.length > max) t = t.slice(0, max - 3).trimEnd() + '...'; return t; };
const raw = { total: F.length, ...cnt(F, 'verdict') };
const head = `# Audit 6: registry

One row per verified root cause. Source: audit round results of the units in \`STATUS.md\`; each row was checked by a second agent that tried to prove it wrong.

## Counts

- Raw findings: ${raw.total} (${line(cnt(F, 'verdict'))}).
- Rows after removal of wrong findings and duplicates: ${R.length} (${sevLine}).
- Route: ${line(cnt(R, 'route'))}.
- Kind: ${line(cnt(R, 'lens'))}. Proposals that change the structure (merge, rename, split, removal): ${R.filter(r => r.structural).length}, listed in \`proposal.md\`.
- State: ${line(cnt(R, 'state'))}.

## Columns

- Route: \`fix-here\` = fixed in this run; \`fix-here-win\` = fixed in this run, one check left for Windows; \`win-session\` = needs a Windows session; \`owner\` = needs the owner's decision.
- Kind: defect, effectiveness, usage, separation (of concerns), gap (in capabilities).
- State: open, fixed (with commit), closed (no change needed, with reason), owner, windows.
- "unverified" in the title: the second agent could neither prove nor disprove the finding here.

## Rows

| ID | Severity | Kind | Area | Title | Location and evidence | Root cause | Fix | Route | Batch | State |
|---|---|---|---|---|---|---|---|---|---|---|
`;
const rows = R.map(r => `| ${r.rid} | ${r.severity} | ${r.lens} | ${cell(r.area, 40)} | ${cell(r.title, 200)}${r.covers.length ? ` [${r.covers.length + 1} merged]` : ''}${r.verdict === 'unverified' ? ' (unverified)' : ''}${r.structural ? ' (structure)' : ''} | ${cell(r.location.slice(0, 3).map(l => '`' + l + '`').join(', '), 260)}${r.location.length > 3 ? ` +${r.location.length - 3}` : ''}: ${cell(r.evidence, 200)} | ${cell(r.root_cause, 240)} | ${cell(r.structural && r.fix_without_structure ? r.fix_without_structure : r.fix, 280)} | ${r.route} | ${r.batch || '-'} | ${r.state}${r.commit ? ' ' + r.commit : ''}${r.note ? ': ' + cell(r.note, 160) : ''} |`).join('\n');
const out = `${REPO}/.claude/project/TailorAgents/docs/audit6/registry.md`;
fs.writeFileSync(out, head + rows + '\n'); console.log('wrote', out, fs.statSync(out).size, 'bytes');
