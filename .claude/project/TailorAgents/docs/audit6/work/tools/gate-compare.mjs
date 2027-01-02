// gate-compare.mjs <run name> [--scoped] [renamed.json] -> exit 0 when every gated test (of the files that ran, with --scoped) passed.
// renamed.json: { "<old id>": "<new id>" | "removed: reason" }
import fs from 'node:fs'; const W = '@@WORK@@'; const a = process.argv.slice(2); const run = a[0], scoped = a.includes('--scoped'), ren = a.find(x => x.endsWith('.json'));
const B = JSON.parse(fs.readFileSync(`${W}/baseline.json`)); const norm = id => id.replace(/test-run-\d+-\w{6}/g, 'test-run').replace(/(?<=\/[\w.-]+)-[A-Za-z0-9]{6}(?=\/)/g, '');
const m = new Map(fs.readFileSync(`${W}/logs/${run}.ndjson`, 'utf8').split('\n').filter(Boolean).map(l => { const x = JSON.parse(l); x.id = norm(x.id); return [x.id, x]; })); const N = ren && fs.existsSync(ren) ? JSON.parse(fs.readFileSync(ren)) : {};
const ranFiles = new Set([...m.keys()].map(id => id.split(' > ')[0])); const inScope = id => !scoped || ranFiles.has(id.split(' > ')[0]);
const bad = [], gone = []; for (const id of B.gate.filter(inScope)) { const t = m.get(id) ?? (N[id] && !N[id].startsWith('removed:') ? m.get(N[id]) : undefined); if (!t) { if (!N[id]?.startsWith('removed:')) gone.push(id); } else if (t.status !== 'pass') bad.push([id, t.status, (t.error ?? '').slice(0, 200)]); }
const known = new Set([...B.gate, ...B.skip, ...Object.keys(B.fail), ...Object.keys(B.unstable)]); const news = [...m.values()].filter(x => !known.has(x.id)); const nf = news.filter(x => x.status === 'fail');
const kf = `${W}/known-linux-skips.json`, K = fs.existsSync(kf) ? JSON.parse(fs.readFileSync(kf)) : {}; const was = B.skip.filter(id => m.get(id)?.status === 'fail' && !K[id]);
const better = Object.keys(B.fail).filter(id => m.get(id)?.status === 'pass').length;
console.log(`gated ${B.gate.filter(inScope).length}${scoped ? ' (files that ran)' : ''}: failed ${bad.length}, missing ${gone.length}; new tests ${news.length} (fail ${nf.length}, skip ${news.filter(x => x.status === 'skip').length}); failing at the base and passing now ${better}`);
for (const b of bad.slice(0, 60)) console.log('FAILED', b.join(' | ')); for (const g of gone.slice(0, 60)) console.log('MISSING', g); for (const x of nf.slice(0, 60)) console.log('NEW FAILS', x.id, '|', (x.error ?? '').slice(0, 200));
const all = [...m.values()]; console.log(`all ${all.length}: pass ${all.filter(x => x.status === 'pass').length}, skip ${all.filter(x => x.status === 'skip').length}, fail ${all.filter(x => x.status === 'fail').length}; skipped at the base and failing now ${was.length}`); for (const id of was.slice(0, 40)) console.log('WAS SKIPPED, FAILS', id, '|', (m.get(id).error ?? '').slice(0, 200));
const ok = !(bad.length || gone.length || nf.length || was.length); console.log(ok ? 'GATE PASSED' : 'GATE FAILED'); process.exit(ok ? 0 : 1);
