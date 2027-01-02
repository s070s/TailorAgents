// export.mjs: the work folder -> <repo>/.claude/project/TailorAgents/docs/audit6/work (inputs a later session needs to go on), with the paths of this container replaced by placeholders.
import fs from 'node:fs'; import path from 'node:path';
const W = '<work>', M = '<repo>', OUT = `${M}/.claude/project/TailorAgents/docs/audit6/work`;
const ITEMS = ['RUBRIC.md', 'decisions.md', 'seeds-round2.md', 'accepted.md', 'gates.md', 'briefs', 'tools', 'fix-round.workflow.js', 'findings.json', 'batches.json', 'notes.json', 'notes-extra.json', 'same-fix.json', 'links.json', 'routes.json', 'owner.json', 'state.json', 'landed.json',
  'ids.json', 'units.json', 'renamed.json', 'known-linux-skips.json', 'allowed-changes.json', 'allowed', 'scan-accepted.json', 'followups.json', 'win-checks.json', 'open-parts.json', 'baseline.json', 'scorecard-base.json', 'fix'];
const swap = s => s.replaceAll(W, '<work>').replace(/\/tmp\/claude-0\/s\/\d+\/scratchpad/g, '<scratch>').replaceAll(M, '<repo>').replace(/\/mnt\/a4/g, '<trial>').replace(/\/root\/\.claude\/projects\/[^\s'"`]+/g, '<session files>').replace(/\/root\//g, '<home>/').replace(/\/home\/user\//g, '<home>/').replace(/\/tmp\/claude-0/g, '<tmp>').replace(/\b(DESKTOP|LAPTOP)-[A-Z0-9]{5,}\b/g, '$1-<name>');
let n = 0, bytes = 0; const put = (src, dst) => { const st = fs.statSync(src); if (st.isDirectory()) { for (const f of fs.readdirSync(src).sort()) put(path.join(src, f), path.join(dst, f)); return; }
  if (/\.(base|py)$/.test(src) || /\.lock$/.test(src)) return; fs.mkdirSync(path.dirname(dst), { recursive: true }); const t = swap(fs.readFileSync(src, 'utf8')); fs.writeFileSync(dst, t.endsWith('\n') ? t : t + '\n'); n++; bytes += t.length; };
fs.rmSync(OUT, { recursive: true, force: true }); for (const i of ITEMS) if (fs.existsSync(`${W}/${i}`)) put(`${W}/${i}`, `${OUT}/${i}`);
fs.copyFileSync(`${W}/work-README.md`, `${OUT}/README.md`); console.log('exported', n + 1, 'files,', Math.round(bytes / 1024), 'KB');
