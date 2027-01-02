// ready.mjs [running ids...]: batches that can start now = not landed, not running, and sharing no code file and no decision group
// with any batch that is running or that is not landed and comes before it (wave H, M, L; then round).
import fs from 'node:fs'; const W = '@@WORK@@'; const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(`${W}/${f}`, 'utf8')); } catch { return d; } };
const B = rd('batches.json', {}), L = rd('landed.json', {}), same = rd('same-fix.json', []); const running = new Set(process.argv.slice(2));
const shared = f => /^(tests|docs)\//.test(f) || /^(README|AGENTS|CLAUDE)\.md$/.test(f) || /^\.agents\//.test(f) || /^\.claude\//.test(f) || /^clients\/[^/]+\/phrases\.json$/.test(f) || /packs\.json$/.test(f) || /SKILLS-INDEX\.md$/.test(f);
const keys = b => { const k = new Set(b.files.filter(f => !shared(f))); same.forEach((g, i) => { if (g.some(id => b.findings.includes(id))) k.add(`group:${i}`); }); return k; };
const rank = b => 'HML'.indexOf(b.wave) * 100 + b.round; const K = Object.fromEntries(Object.entries(B).map(([id, b]) => [id, keys(b)]));
const open = Object.keys(B).filter(id => !L[id]); const out = [];
for (const id of open) { if (running.has(id)) continue; const hit = open.filter(o => o !== id && (running.has(o) || rank(B[o]) < rank(B[id])) && [...K[id]].some(f => K[o].has(f)));
  out.push({ id, rank: rank(B[id]), n: B[id].findings.length, risky: !!B[id].risky, waits: hit }); }
out.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
console.log('ready:', out.filter(x => !x.waits.length).map(x => `${x.id}${x.risky ? '*' : ''}(${x.n})`).join(' ')); console.log('waiting:', out.filter(x => x.waits.length).map(x => `${x.id}<-${x.waits.slice(0, 4).join(',')}`).join(' '));
