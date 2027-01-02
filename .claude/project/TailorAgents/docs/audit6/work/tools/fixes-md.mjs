// fixes-md.mjs: landed.json + fix/*.json + accepted.md -> docs/audit6/fixes.md (landed batches, guard verdict changes, Windows checks, open parts, accepted check lines)
import fs from 'node:fs'; import { execFileSync as x } from 'node:child_process';
const W = '@@WORK@@', M = '@@REPO@@', D = `${M}/.claude/project/TailorAgents/docs/audit6`; const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(`${W}/${f}`, 'utf8')); } catch { return d; } };
const L = rd('landed.json', {}), ids = rd('ids.json', {}), B = rd('batches.json', {}); const git = (...a) => x('git', ['-C', M, ...a], { encoding: 'utf8' }).trim();
const cell = s => String(s ?? '').replace(/\/tmp\/claude-0\/s\/\d+\/scratchpad\/a6\/(wt\/[A-Z0-9]+\/)?/g, '<work>/').replace(/\/mnt\/a4\/(repo\/)?/g, '<trial>/').replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim();
const rows = [], verdicts = [], win = [], open = [], outside = [];
for (const [b, l] of Object.entries(L)) { const r = rd(`fix/${b}.json`, null); if (!r) continue; const reviews = fs.readdirSync(`${W}/fix`).filter(f => f.startsWith(`${b}.r`) && f.endsWith('.review.json')).length;
  rows.push(`| ${b} | ${r.findings.map(f => ids[f.id]).join(', ')} | \`${git('rev-parse', '--short', l.before)}..${git('rev-parse', '--short', l.after)}\` | ${l.commits} | ${reviews} | ${B[b].risky ? 'yes' : 'no'} |`);
  for (const f of r.findings) { const rid = ids[f.id]; for (const v of f.verdict_changes ?? []) verdicts.push(`- ${rid} (${b}): ${cell(v)}`); for (const c of f.windows_checks ?? []) win.push(`- ${rid} (${b}): ${cell(c)}`);
    for (const o of f.options ?? []) open.push(`- ${rid} (${b}, ${f.outcome}): ${cell(o)}`); if (f.tradeoffs) outside.push(`- ${rid} (${b}): ${cell(f.tradeoffs)}`); } }
const base = 'e0fc6a5'; const ps = git('diff', '--name-only', `${base}..HEAD`, '--', '*.ps1').split('\n').filter(Boolean);
const acc = (() => { try { return fs.readFileSync(`${W}/accepted.md`, 'utf8').split('\n').filter(l => l.startsWith('- ')).join('\n'); } catch { return ''; } })();
const md = `# Audit 6: fixes landed on the work branch

Written by the coordinator after each landing. Row ids are those of \`registry.md\`.

## Landed batches

| Batch | Rows | Commits | Count | Reviews | Two reviewers |
|---|---|---|---|---|---|
${rows.join('\n')}

## Intended guard verdict changes

Each line is a command form whose verdict a fix changed on purpose (from the fix agent's result, checked by the reviewers).

${verdicts.join('\n') || '- none'}

## Costs and trade-offs the fixes name

${outside.join('\n') || '- none'}

## Checks to run on Windows (task OAP-AUD6-WIN)

${win.join('\n') || '- none'}

## PowerShell files changed without a Windows run (parse check only)

${ps.map(f => `- \`${f}\``).join('\n') || '- none'}

## Parts a fix left open

${open.join('\n') || '- none'}

## Accepted lines of the guard check and the scan

${acc || '- none'}
`;
fs.writeFileSync(`${D}/fixes.md`, md); console.log('fixes.md', md.length, 'bytes; batches', rows.length, 'verdict lines', verdicts.length, 'windows checks', win.length, 'ps1', ps.length);
