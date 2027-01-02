// round-start.mjs <wave> <round>: one worktree and branch per batch of the round, from the tip of the work branch; prints the batch list as JSON for the workflow.
import fs from 'node:fs'; import { execFileSync as x } from 'node:child_process';
const W = '@@WORK@@', M = '@@REPO@@'; const [wave, round, ...only] = process.argv.slice(2);
const B = JSON.parse(fs.readFileSync(`${W}/batches.json`, 'utf8')); const git = (...a) => x('git', ['-C', M, ...a], { encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) { console.error('the main checkout is not clean'); process.exit(2); }
const tip = git('rev-parse', 'HEAD'); const out = [];
for (const [id, b] of Object.entries(B)) { if (b.wave !== wave || b.round !== +round || (only.length && !only.includes(id))) continue;
  if (!fs.existsSync(b.worktree)) git('worktree', 'add', '-q', '-b', b.branch, b.worktree, tip);
  b.base = b.base || tip; out.push({ id, risky: !!b.risky, worktree: b.worktree, n: b.findings.length }); }
fs.writeFileSync(`${W}/batches.json`, JSON.stringify(B, null, 1)); fs.mkdirSync(`${W}/fix`, { recursive: true }); console.log(JSON.stringify(out));
