// make-batches.mjs <wave: H|M|L> [--write]: registry.json -> the fix batches of one wave (batches.json gets the wave's entries with --write).
// A batch = up to CAP findings for one fix agent in its own worktree. Batches of one round share no code file and no decision group,
// so they run side by side; the coordinator lands a round before the next one starts from the new tip.
// Shared files (tests, docs, phrases, lists) do not separate batches: two batches may touch them at different places.
import fs from 'node:fs';
const W = '@@WORK@@'; const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const wave = process.argv[2]; const CAP = { H: 4, M: 7, L: 10 }[wave]; if (!CAP) { console.error('usage: make-batches.mjs H|M|L [--write]'); process.exit(2); }
const R = rd(`${W}/registry.json`, null); if (!R) { console.error('no registry.json'); process.exit(2); }
const same = rd(`${W}/same-fix.json`, []); const over = rd(`${W}/wave-override.json`, {}); // { "<source id>": "H|M|L" }
const waveOf = r => over[r.source] ?? ({ Critical: 'H', High: 'H', Medium: 'M', Low: 'L', Info: 'L' })[r.severity];
const rows = R.filter(r => waveOf(r) === wave && ['fix-here', 'fix-here-win'].includes(r.route) && r.state === 'open');
const shared = f => /^(tests|docs)\//.test(f) || /^(README|AGENTS|CLAUDE)\.md$/.test(f) || /^\.agents\//.test(f) || /^\.claude\//.test(f) || /^clients\/[^/]+\/phrases\.json$/.test(f) || /packs\.json$/.test(f) || /SKILLS-INDEX\.md$/.test(f);
const inWave = new Set(rows.map(r => r.source)); const K = new Map(rows.map(r => { const own = r.fix_files.filter(f => !shared(f)); return [r.source, new Set(own.length ? own : r.fix_files)]; }));
same.forEach((g, i) => { const m = g.filter(id => inWave.has(id)); if (m.length > 1) for (const id of m) K.get(id).add(`group:${i}`); });
const count = {}; for (const s of K.values()) for (const f of s) count[f] = (count[f] ?? 0) + 1;
const primary = r => { const fs_ = [...K.get(r.source)].sort((a, b) => count[b] - count[a] || a.localeCompare(b)); return count[fs_[0]] > 1 ? fs_[0] : `unit:${r.unit}`; };
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Info']; const ord = (a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || a.source.localeCompare(b.source);
const buckets = new Map(); for (const r of rows) { const p = primary(r); if (!buckets.has(p)) buckets.set(p, []); buckets.get(p).push(r); }
const chunks = []; const small = [];
for (const [p, b] of buckets) { b.sort(ord); if (b.length >= CAP) { const n = Math.ceil(b.length / CAP), size = Math.ceil(b.length / n); for (let i = 0; i < b.length; i += size) chunks.push(b.slice(i, i + size)); } else small.push({ p, b, unit: b[0].unit }); }
small.sort((a, b) => a.unit.localeCompare(b.unit) || a.p.localeCompare(b.p));
let cur = []; for (const s of small) { if (cur.length && (cur.length + s.b.length > CAP || (cur[0].unit !== s.unit && cur.length > CAP / 2))) { chunks.push(cur); cur = []; } cur.push(...s.b); } if (cur.length) chunks.push(cur);
const keys = c => new Set(c.flatMap(r => [...K.get(r.source)])); const top = c => Math.min(...c.map(r => SEV.indexOf(r.severity)));
const list = chunks.map(c => ({ c, k: keys(c) })).sort((a, b) => top(a.c) - top(b.c) || b.k.size - a.k.size || a.c[0].source.localeCompare(b.c[0].source));
const rounds = []; for (const x of list) { let r = 0; while (rounds[r]?.some(y => [...x.k].some(f => y.k.has(f)))) r++; (rounds[r] ??= []).push(x); x.round = r + 1; }
const out = {}; let n = 0; const pad = x => String(x).padStart(2, '0');
rounds.forEach((rs, ri) => rs.forEach(x => { const id = `${wave}${pad(++n)}`; const c = x.c;
  out[id] = { wave, round: ri + 1, worktree: `${W}/wt/${id}`, branch: `a6/${id}`, base: '', files: [...new Set(c.flatMap(r => r.fix_files))].sort(), findings: c.map(r => r.source), registry: c.map(r => r.rid),
    risky: c.some(r => r.fix_files.some(f => /^core\/hooks\/|^core\/policy\/|adapter|\.ps1$|^tools\/repo-launcher\/|^clients\/[^/]+\/repo\/.*\.(c?js|mjs)$/.test(f))), note: '' }; }));
console.log(`wave ${wave}: ${rows.length} findings, ${n} batches in ${rounds.length} rounds (${rounds.map(r => r.length).join(', ')}); risky ${Object.values(out).filter(b => b.risky).length}`);
for (const [id, b] of Object.entries(out)) console.log(id, `round ${b.round}`, b.findings.length, b.risky ? 'risky' : '-', '|', b.files.filter(f => !shared(f)).slice(0, 5).join(' '));
const sh = {}; for (const b of Object.values(out)) for (const f of b.files.filter(shared)) ((sh[b.round] ??= {})[f] ??= []).push(1);
console.log('shared files touched by several batches of one round:', Object.entries(sh).map(([r, m]) => `round ${r}: ` + (Object.entries(m).filter(([, a]) => a.length > 1).map(([f, a]) => `${f}(${a.length})`).join(' ') || 'none')).join(' | '));
if (process.argv.includes('--write')) { const B = rd(`${W}/batches.json`, {}); for (const k of Object.keys(B)) if (B[k].wave === wave) delete B[k]; Object.assign(B, out); fs.writeFileSync(`${W}/batches.json`, JSON.stringify(B, null, 1)); console.log('wrote batches.json'); }
