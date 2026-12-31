// node check-result.mjs audit|verify|fix|review <id>  -> "ok" or a list of problems (exit 1)
import fs from 'node:fs'; import path from 'node:path';
const W = '/home/user/a4/work'; const [kind, id] = process.argv.slice(2); const P = [];
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { P.push(`${f}: ${e.message}`); return null; } };
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Info'], ROUTE = ['fix-here', 'fix-here-win', 'win-session', 'owner'], CL = ['claude', 'opencode', 'copilot', 'codex'];
const paths = read(`${W}/tools/paths.json`); const tree = process.env.A4_TREE || paths.audit;
const str = (o, k, w) => { if (typeof o[k] !== 'string' || !o[k].trim()) P.push(`${w}: ${k} is empty`); };
export function finding(f, unit, w) {
  if (!new RegExp(`^R[45]-${unit}-V?\\d+$`).test(f.id ?? '')) P.push(`${w}: bad id ${f.id}`);
  for (const k of ['area', 'area_name', 'reason', 'title', 'symbol', 'evidence', 'scenario', 'root_cause', 'fix', 'fix_skill', 'test_idea']) str(f, k, w);
  if (!SEV.includes(f.severity)) P.push(`${w}: bad severity ${f.severity}`);
  if (!Array.isArray(f.location) || !f.location.length) P.push(`${w}: no location`);
  else for (const l of f.location) { const m = /^(.+?):(\d+)/.exec(l); if (!m) { P.push(`${w}: location "${l}" is not path:line`); continue; }
    const p = path.join(tree, m[1]); if (!fs.existsSync(p)) P.push(`${w}: ${m[1]} does not exist`); else if (+m[2] > fs.readFileSync(p, 'utf8').split('\n').length) P.push(`${w}: ${l} is past the end`); }
  if (!Array.isArray(f.fix_files) || (!f.fix_files.length && f.severity !== 'Info')) P.push(`${w}: fix_files missing`);
  if (!Array.isArray(f.clients) || !f.clients.length || f.clients.some(c => !CL.includes(c))) P.push(`${w}: clients must be a list of ${CL}`);
  for (const k of ['windows_only', 'verified_live']) if (typeof f[k] !== 'boolean') P.push(`${w}: ${k} must be true or false`);
}
if (kind === 'audit') {
  const r = read(`${W}/raw/${id}.audit.json`), units = read(`${W}/units.json`);
  if (r) { if (r.unit !== id) P.push('unit differs'); const u = units?.[process.env.A4_UNIT_AS ?? id];
    for (const k of ['read_full', 'read_part', 'not_read', 'seeds', 'findings']) if (!Array.isArray(r[k])) P.push(`${k} must be a list`);
    if (!P.length) { const known = new Set([...r.read_full, ...r.read_part.map(x => x.path), ...r.not_read.map(x => x.path)].map(x => String(x).replace(/:\d.*$/, '')));
      for (const f of u?.files ?? []) if (!known.has(f.replace(/:\d.*$/, ''))) P.push(`file not accounted for: ${f}`);
      const ids = new Set(); for (const [i, f] of r.findings.entries()) { finding(f, id, `finding ${i + 1}`); if (ids.has(f.id)) P.push(`${f.id} twice`); ids.add(f.id); } } }
} else if (kind === 'verify') {
  const a = read(`${W}/raw/${id}.audit.json`), r = read(`${W}/raw/${id}.verify.json`);
  if (a && r) { const V = new Map((r.verdicts ?? []).map(v => [v.id, v])); for (const f of a.findings) { const v = V.get(f.id); if (!v) { P.push(`no verdict for ${f.id}`); continue; }
      if (!['confirmed', 'severity_changed', 'wrong', 'duplicate', 'unverified'].includes(v.verdict)) P.push(`${f.id}: bad verdict`); str(v, 'why', f.id);
      if (v.verdict === 'severity_changed' && !SEV.includes(v.severity)) P.push(`${f.id}: severity missing`);
      if (v.verdict === 'duplicate' && !a.findings.some(x => x.id === v.duplicate_of && x.id !== f.id)) P.push(`${f.id}: duplicate_of must name another id of this unit`);
      if (['confirmed', 'severity_changed', 'unverified'].includes(v.verdict) && !ROUTE.includes(v.route)) P.push(`${f.id}: route missing`);
      if (v.verdict === 'unverified') str(v, 'settles', f.id); }
    for (const f of r.new_findings ?? []) { finding(f, id, f.id); if (!ROUTE.includes(f.route)) P.push(`${f.id}: a new finding needs a route`); } }
} else if (kind === 'fix') {
  const r = read(`${W}/fix/${id}.json`), p = read(`${W}/fix/${id}.packet.json`);
  if (r && p) { const T = new Map((r.tasks ?? []).map(t => [t.task, t])); for (const t of p.tasks) { const x = T.get(t.task); if (!x) { P.push(`no result for ${t.task}`); continue; }
      if (!['fixed', 'closed', 'owner', 'windows', 'not_fixed'].includes(x.outcome)) P.push(`${t.task}: bad outcome`); str(x, 'why', t.task);
      if (x.outcome === 'fixed' && !x.commits?.length) P.push(`${t.task}: no commit subject`); if (x.outcome === 'owner' && !x.options?.length) P.push(`${t.task}: options missing`);
      if (x.outcome === 'windows' && x.patch && !fs.existsSync(x.patch)) P.push(`${t.task}: patch file missing`); } }
} else if (kind === 'review') {
  const r = read(`${W}/fix/${id}.review.json`); if (r) { if (!['ok', 'changes'].includes(r.verdict)) P.push('bad verdict'); if (!Array.isArray(r.issues)) P.push('issues must be a list');
    else { for (const [i, x] of r.issues.entries()) { for (const k of ['task', 'place', 'problem', 'proof', 'change']) str(x, k, `issue ${i + 1}`); if (!['must', 'should'].includes(x.severity)) P.push(`issue ${i + 1}: severity`); }
      if ((r.verdict === 'ok') === r.issues.some(x => x.severity === 'must')) P.push('verdict and must-issues disagree'); } }
} else P.push('kind must be audit, verify, fix or review');
console.log(P.length ? P.slice(0, 40).join('\n') : 'ok'); process.exit(P.length ? 1 : 0);
