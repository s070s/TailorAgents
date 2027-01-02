// state.mjs: landed.json + fix/<BATCH>.json -> state.json (registry state per row), win-checks.json (Windows checks per row), open-parts.json (parts a fix left open)
import fs from 'node:fs'; import { execFileSync as x } from 'node:child_process';
const W = '@@WORK@@', M = '@@REPO@@'; const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(`${W}/${f}`, 'utf8')); } catch { return d; } };
const L = rd('landed.json', {}), ids = rd('ids.json', {}); const state = {}, win = {}, open = {}; const STATE = { fixed: 'fixed', closed: 'closed', owner: 'owner', windows: 'windows', not_fixed: 'open' };
for (const [b, l] of Object.entries(L)) { const r = rd(`fix/${b}.json`, null); if (!r) continue;
  const log = x('git', ['-C', M, 'log', '--format=%h\t%s', `${l.before}..${l.after}`], { encoding: 'utf8' }).trim().split('\n').map(s => s.split('\t'));
  for (const f of r.findings) { const rid = ids[f.id]; const hs = (f.commits ?? []).map(s => log.find(([, t]) => t === s)?.[0]).filter(Boolean);
    state[rid] = { state: STATE[f.outcome] ?? 'open', commit: hs.join(' '), note: f.outcome === 'fixed' ? (f.options?.length ? `part left open: ${f.options.join('; ')}` : '') : f.why };
    if (f.outcome === 'fixed' && hs.length !== (f.commits ?? []).length) console.log(`! ${b} ${f.id}: ${(f.commits ?? []).length - hs.length} commit subject(s) not found on the work branch`);
    if (f.windows_checks?.length) win[rid] = { batch: b, checks: f.windows_checks }; if (f.options?.length) open[rid] = { batch: b, outcome: f.outcome, options: f.options }; } }
fs.writeFileSync(`${W}/state.json`, JSON.stringify(state, null, 1)); fs.writeFileSync(`${W}/win-checks.json`, JSON.stringify(win, null, 1)); fs.writeFileSync(`${W}/open-parts.json`, JSON.stringify(open, null, 1));
const c = {}; for (const s of Object.values(state)) c[s.state] = (c[s.state] ?? 0) + 1; console.log('rows with a state:', Object.keys(state).length, JSON.stringify(c), '| windows checks for', Object.keys(win).length, 'rows | open parts', Object.keys(open).length);
