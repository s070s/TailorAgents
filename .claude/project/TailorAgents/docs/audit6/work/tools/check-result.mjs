// node check-result.mjs audit|verify <UNIT>  -> "ok" or a list of problems (exit 1)
import fs from 'node:fs'; import path from 'node:path';
const W = '@@WORK@@'; const [kind, id] = process.argv.slice(2); const P = [];
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { P.push(`${f}: ${e.message}`); return null; } };
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Info'], ROUTE = ['fix-here', 'fix-here-win', 'win-session', 'owner'], CL = ['claude', 'opencode', 'copilot', 'codex'];
const LENS = ['defect', 'effectiveness', 'usage', 'separation', 'gap'];
const tree = process.env.A6_TREE || `${W}/wt/audit`;
const str = (o, k, w) => { if (typeof o[k] !== 'string' || !o[k].trim()) P.push(`${w}: ${k} is empty`); };
function finding(f, unit, w) {
  if (!new RegExp(`^R6-${unit}-V?\\d+$`).test(f.id ?? '')) P.push(`${w}: bad id ${f.id} (want R6-${unit}-01)`);
  for (const k of ['area', 'area_name', 'reason', 'title', 'symbol', 'evidence', 'scenario', 'root_cause', 'fix', 'fix_skill', 'test_idea']) str(f, k, w);
  if (!SEV.includes(f.severity)) P.push(`${w}: bad severity ${f.severity}`);
  if (!LENS.includes(f.lens)) P.push(`${w}: lens must be one of ${LENS}`);
  if (typeof f.structural !== 'boolean') P.push(`${w}: structural must be true or false`);
  if (f.structural === true) str(f, 'fix_without_structure', w);
  if (!Array.isArray(f.location) || !f.location.length) P.push(`${w}: no location`);
  else for (const l of f.location) { const m = /^(.+?):(\d+)/.exec(l); if (!m) { P.push(`${w}: location "${l}" is not path:line`); continue; }
    const p = path.join(tree, m[1]); if (!fs.existsSync(p)) P.push(`${w}: ${m[1]} does not exist (paths are relative to the tree)`); else if (+m[2] > fs.readFileSync(p, 'utf8').split('\n').length) P.push(`${w}: ${l} is past the end`); }
  if (!Array.isArray(f.fix_files) || (!f.fix_files.length && f.severity !== 'Info')) P.push(`${w}: fix_files missing`);
  if (!Array.isArray(f.clients) || !f.clients.length || f.clients.some(c => !CL.includes(c))) P.push(`${w}: clients must be a list of ${CL}`);
  for (const k of ['windows_only', 'verified_live']) if (typeof f[k] !== 'boolean') P.push(`${w}: ${k} must be true or false`);
}
if (kind === 'audit') {
  const r = read(`${W}/results/${id}.audit.json`), units = read(`${W}/units.json`);
  if (r) { if (r.unit !== id) P.push('unit differs'); const u = units?.[id]; if (!u) P.push(`unknown unit ${id}`);
    for (const k of ['read_full', 'read_part', 'not_read', 'seeds', 'items', 'findings']) if (!Array.isArray(r[k])) P.push(`${k} must be a list`);
    if (!P.length) { const known = new Set([...r.read_full, ...r.read_part.map(x => x.path), ...r.not_read.map(x => x.path)].map(x => String(x).replace(/ \(.*$/, '').replace(/:\d.*$/, '')));
      for (const f of u.files) if (!known.has(f)) P.push(`file not accounted for in read_full, read_part or not_read: ${f}`);
      if (['skills', 'helpers'].includes(u.kind) && !r.items.length) P.push('items is empty: one row per skill or helper of the unit');
      for (const [i, it] of r.items.entries()) { str(it, 'name', `item ${i + 1}`); if (!['ok', 'weak'].includes(it.trigger)) P.push(`item ${it.name}: trigger ok|weak`); if (!['ok', 'weak'].includes(it.steps)) P.push(`item ${it.name}: steps ok|weak`);
        if (!['yes', 'no', 'n/a'].includes(it.gotchas)) P.push(`item ${it.name}: gotchas yes|no|n/a`); if (!['ok', 'missing', 'n/a'].includes(it.pointer)) P.push(`item ${it.name}: pointer ok|missing|n/a`); if (!Array.isArray(it.overlaps)) P.push(`item ${it.name}: overlaps must be a list`); }
      const ids = new Set(); for (const [i, f] of r.findings.entries()) { finding(f, id, `finding ${i + 1}`); if (ids.has(f.id)) P.push(`${f.id} twice`); ids.add(f.id); } } }
} else if (kind === 'verify') {
  const a = read(`${W}/results/${id}.audit.json`), r = read(`${W}/results/${id}.verify.json`);
  if (a && r) { const V = new Map((r.verdicts ?? []).map(v => [v.id, v])); for (const f of a.findings) { const v = V.get(f.id); if (!v) { P.push(`no verdict for ${f.id}`); continue; }
      if (!['confirmed', 'severity_changed', 'wrong', 'duplicate', 'unverified'].includes(v.verdict)) P.push(`${f.id}: bad verdict`); str(v, 'why', f.id);
      if (['confirmed', 'severity_changed', 'unverified'].includes(v.verdict) && !SEV.includes(v.severity)) P.push(`${f.id}: severity (the final one) missing`);
      if (v.verdict === 'duplicate') str(v, 'duplicate_of', f.id);
      if (['confirmed', 'severity_changed', 'unverified'].includes(v.verdict) && !ROUTE.includes(v.route)) P.push(`${f.id}: route missing`);
      if (v.verdict === 'unverified') str(v, 'settles', f.id); }
    if (!Array.isArray(r.new_findings)) P.push('new_findings must be a list');
    else for (const f of r.new_findings) { finding(f, id, f.id); if (!/-V\d+$/.test(f.id ?? '')) P.push(`${f.id}: a verifier's id ends in -V1, -V2`); if (!ROUTE.includes(f.route)) P.push(`${f.id}: a new finding needs a route`); } }
} else if (kind === 'fix') {
  const r = read(`${W}/fix/${id}.json`), B = read(`${W}/batches.json`), b = B?.[id];
  if (r && !b) P.push(`unknown batch ${id}`);
  if (r && b) { const T = new Map((r.findings ?? []).map(t => [t.id, t])); for (const fid of b.findings) { const x = T.get(fid); if (!x) { P.push(`no result for ${fid}`); continue; }
      if (!['fixed', 'closed', 'owner', 'windows', 'not_fixed'].includes(x.outcome)) P.push(`${fid}: bad outcome`); str(x, 'why', fid);
      if (x.outcome === 'fixed' && !x.commits?.length) P.push(`${fid}: no commit subject`); if (x.outcome === 'owner' && !x.options?.length) P.push(`${fid}: options missing`); }
    for (const k of ['changed_skills', 'needs_files']) if (!Array.isArray(r[k])) P.push(`${k} must be a list`); }
} else if (kind === 'review') {
  const r = read(`${W}/fix/${id}.review.json`); if (r) { if (!['ok', 'changes'].includes(r.verdict)) P.push('bad verdict'); if (!Array.isArray(r.issues)) P.push('issues must be a list');
    else { for (const [i, x] of r.issues.entries()) { for (const k of ['finding', 'place', 'problem', 'proof', 'change']) str(x, k, `issue ${i + 1}`); if (!['must', 'should'].includes(x.severity)) P.push(`issue ${i + 1}: severity must|should`); }
      if ((r.verdict === 'ok') === r.issues.some(x => x.severity === 'must')) P.push('verdict and must-issues disagree'); } }
} else P.push('kind must be audit, verify, fix or review');
console.log(P.length ? P.slice(0, 40).join('\n') : 'ok'); process.exit(P.length ? 1 : 0);
