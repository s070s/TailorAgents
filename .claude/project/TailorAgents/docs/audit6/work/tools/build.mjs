// Joins the audit result files -> findings.json, coverage and missing work. Usage: build.mjs [--groups]
// links.json (optional): { "<dup id>": { "keep": "<id>", "why": "" } } cross-unit duplicates judged by the coordinator.
import fs from 'node:fs';
const W = '@@WORK@@'; const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const U = rd(`${W}/units.json`), links = rd(`${W}/links.json`) ?? {}; const SEV = ['Critical', 'High', 'Medium', 'Low', 'Info'];
const F = [], items = [], miss = { audit: [], verify: [], verdicts: [], files: [] };
for (const [u, def] of Object.entries(U)) {
  const a = rd(`${W}/results/${u}.audit.json`); if (!a) { miss.audit.push(u); continue; }
  const v = rd(`${W}/results/${u}.verify.json`); if (!v && (a.findings ?? []).length) miss.verify.push(u);
  const base = f => String(f).replace(/ \(.*$/, '').replace(/:\d.*$/, ''); const full = new Set((a.read_full ?? []).map(base));
  const nf = def.files.filter(f => !full.has(f)); if (nf.length) miss.files.push({ unit: u, files: nf, why: (a.read_part ?? []).concat(a.not_read ?? []).filter(x => nf.includes(base(x.path))).map(x => `${base(x.path)}: ${x.why}`) });
  for (const it of a.items ?? []) items.push({ ...it, unit: u });
  const vd = new Map((v?.verdicts ?? []).map(x => [x.id, x]));
  for (const f of a.findings ?? []) { const x = vd.get(f.id); if (v && !x) miss.verdicts.push(f.id);
    F.push({ ...f, unit: u, raw_severity: f.severity, severity: x?.severity && SEV.includes(x.severity) ? x.severity : f.severity, verdict: x?.verdict ?? 'none', route: x?.route ?? '', route_why: x?.route_why ?? '', why: x?.why ?? '', better_fix: x?.better_fix ?? '', duplicate_of: x?.duplicate_of ?? '', settles: x?.settles ?? '' }); }
  for (const f of v?.new_findings ?? []) F.push({ ...f, unit: u, raw_severity: f.severity, verdict: 'unchecked', route: f.route ?? '', by_verifier: true });
}
const byId = new Map(F.map(f => [f.id, f]));
// second verifiers for the findings the first verifiers added: results/V-*.verify.json, verdicts by id
for (const n of fs.readdirSync(`${W}/results`).filter(n => /^V-[A-Z]\.verify\.json$/.test(n))) for (const x of rd(`${W}/results/${n}`)?.verdicts ?? []) { const f = byId.get(x.id); if (!f || !f.by_verifier) continue;
  f.verdict = x.verdict; if (x.severity && SEV.includes(x.severity)) f.severity = x.severity; f.route = x.route || f.route; f.route_why = x.route_why ?? ''; f.why = x.why ?? ''; f.better_fix = x.better_fix ?? ''; f.duplicate_of = x.duplicate_of ?? ''; f.settles = x.settles ?? ''; } for (const [dup, l] of Object.entries(links)) { const f = byId.get(dup); if (f && f.verdict !== 'wrong') { f.verdict = 'duplicate'; f.duplicate_of = l.keep; f.why = l.why; } }
for (const f of F.filter(f => f.verdict === 'duplicate')) { let k = byId.get(f.duplicate_of); const seen = new Set(); while (k && k.verdict === 'duplicate' && !seen.has(k.id)) { seen.add(k.id); k = byId.get(k.duplicate_of); }
  if (!k) { f.bad_link = true; continue; } f.duplicate_of = k.id; (k.covers ??= []).push(f.id); k.location = [...new Set([...(k.location ?? []), ...(f.location ?? [])])]; if (SEV.indexOf(f.severity) < SEV.indexOf(k.severity)) k.severity = f.severity; }
const NOTES = rd(`${W}/notes.json`) ?? {}; for (const f of F) if (NOTES[f.id]) f.coordinator_note = NOTES[f.id];
const live = F.filter(f => ['confirmed', 'severity_changed', 'unverified', 'unchecked'].includes(f.verdict));
fs.writeFileSync(`${W}/findings.json`, JSON.stringify(F, null, 1)); fs.writeFileSync(`${W}/items.json`, JSON.stringify(items, null, 1));
const t = (a, k) => { const m = {}; for (const x of a) m[x[k] || '-'] = (m[x[k] || '-'] ?? 0) + 1; return JSON.stringify(m); };
console.log('units', Object.keys(U).length, 'audited', Object.keys(U).length - miss.audit.length, 'raw findings', F.length, 'items', items.length);
console.log('verdict', t(F, 'verdict')); console.log('live', live.length, 'severity', t(live, 'severity'), 'route', t(live, 'route'), 'lens', t(live, 'lens'), 'structural', live.filter(f => f.structural).length);
console.log('missing audit:', miss.audit.join(' ') || 'none'); console.log('missing verify:', miss.verify.join(' ') || 'none');
console.log('no verdict:', miss.verdicts.join(' ') || 'none', '| verifier findings (unchecked):', F.filter(f => f.by_verifier).map(f => f.id).join(' ') || 'none');
console.log('not read fully:', miss.files.map(m => `${m.unit}(${m.files.length}: ${m.why.slice(0, 3).join('; ')})`).join('\n  ') || 'none'); console.log('bad links:', F.filter(f => f.bad_link).map(f => `${f.id}->${f.duplicate_of}`).join(' ') || 'none');
if (process.argv.includes('--groups')) { const g = {}; for (const f of live) for (const p of new Set([...(f.fix_files ?? []), ...(f.location ?? []).map(l => l.replace(/:\d.*$/, ''))])) (g[p] ??= []).push(f.id);
  fs.writeFileSync(`${W}/groups.json`, JSON.stringify(Object.fromEntries(Object.entries(g).filter(([, a]) => a.length > 1).sort((a, b) => b[1].length - a[1].length)), null, 1)); console.log('files with more than one finding:', Object.values(g).filter(a => a.length > 1).length); }
