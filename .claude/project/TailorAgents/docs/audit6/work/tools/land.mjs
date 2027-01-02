// land.mjs <BATCH> [--dry]: checks one finished batch and picks its commits onto the work branch in the main checkout. Coordinator only.
import fs from 'node:fs'; import { execFileSync as x, spawnSync } from 'node:child_process';
const W = '@@WORK@@', M = '@@REPO@@'; const id = process.argv[2], dry = process.argv.includes('--dry');
const B = JSON.parse(fs.readFileSync(`${W}/batches.json`, 'utf8')), b = B[id]; if (!b) { console.error('unknown batch'); process.exit(2); }
const git = (dir, ...a) => x('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim(); const P = [];
const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
let r = run('node', [`${W}/tools/check-result.mjs`, 'fix', id]); if (r.status !== 0) P.push('result file: ' + (r.stdout + r.stderr).trim().split('\n').slice(0, 4).join('; '));
const revs = fs.readdirSync(`${W}/fix`).filter(n => n.startsWith(`${id}.r`) && n.endsWith('.review.json')).sort(); const last = {};
for (const n of revs) { const m = /\.r(\d)(b?)\.review\.json$/.exec(n); if (!m) continue; const k = m[2] || 'a'; if (!last[k] || +m[1] > last[k].round) last[k] = { round: +m[1], file: n }; }
if (!last.a) P.push('no review'); if (b.risky && !last.b) P.push('no second review');
for (const v of Object.values(last)) { const j = JSON.parse(fs.readFileSync(`${W}/fix/${v.file}`, 'utf8')); if (j.verdict !== 'ok') P.push(`${v.file}: verdict ${j.verdict} (${j.issues.filter(i => i.severity === 'must').length} must)`); }
if (git(b.worktree, 'status', '--porcelain')) P.push('worktree not clean');
let base = b.base; try { base = fs.readFileSync(`${W}/fix/${id}.base`, 'utf8').trim() || base; } catch {}
const commits = git(b.worktree, 'rev-list', '--reverse', `${base}..HEAD`).split('\n').filter(Boolean);
r = run('node', [`${W}/tools/scan.mjs`, b.worktree, base, 'HEAD']); if (r.status !== 0) P.push('scan: ' + (r.stdout + r.stderr).trim().split('\n').slice(0, 6).join('; '));
r = run('node', [`${W}/tools/guard-check.mjs`, b.worktree, base, 'HEAD', fs.existsSync(`${W}/allowed/${id}.json`) ? `${W}/allowed/${id}.json` : `${W}/allowed-changes.json`]); if (r.status !== 0) P.push('guard check: ' + (r.stdout + r.stderr).trim().split('\n').slice(0, 8).join('; '));
const ps = git(b.worktree, 'diff', '--name-only', `${base}..HEAD`).split('\n').filter(f => /\.ps1$/.test(f)); if (ps.length) { r = run(`${W}/tools/ps-parse.sh`, [b.worktree, ...ps]); if (r.status !== 0) P.push('powershell parse: ' + r.stdout.trim().split('\n').slice(0, 4).join('; ')); }
const res = JSON.parse(fs.readFileSync(`${W}/fix/${id}.json`, 'utf8')); const oc = {}; for (const f of res.findings) oc[f.outcome] = (oc[f.outcome] ?? 0) + 1;
console.log(`${id}: ${commits.length} commits, outcomes ${JSON.stringify(oc)}, needs_files ${res.needs_files.length}`);
if (P.length) { console.log('NOT LANDED:\n  ' + P.join('\n  ')); process.exit(1); }
if (dry || !commits.length) { console.log(dry ? 'dry run: checks ok' : 'nothing to land'); process.exit(0); }
if (git(M, 'status', '--porcelain')) { console.log('NOT LANDED: the main checkout is not clean'); process.exit(1); }
const before = git(M, 'rev-parse', 'HEAD'); r = spawnSync('git', ['-C', M, 'cherry-pick', '--allow-empty', ...commits], { encoding: 'utf8' });
if (r.status !== 0) { console.log('CONFLICT while picking:\n' + (r.stdout + r.stderr).trim().split('\n').slice(-12).join('\n') + `\n(main checkout left in the pick; before: ${before})`); process.exit(3); }
const L = (() => { try { return JSON.parse(fs.readFileSync(`${W}/landed.json`, 'utf8')); } catch { return {}; } })(); L[id] = { before, after: git(M, 'rev-parse', 'HEAD'), commits: commits.length }; fs.writeFileSync(`${W}/landed.json`, JSON.stringify(L, null, 1));
console.log(`landed ${id}: ${before.slice(0, 7)}..${L[id].after.slice(0, 7)}`);
