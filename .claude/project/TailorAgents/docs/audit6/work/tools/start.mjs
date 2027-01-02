// start.mjs <ids...>: worktrees for the named batches (round-start per wave and round) -> prints the workflow args
import fs from 'node:fs'; import { execFileSync as x } from 'node:child_process'; const W = '@@WORK@@'; const idsIn = process.argv.slice(2);
const B = JSON.parse(fs.readFileSync(`${W}/batches.json`, 'utf8')); const groups = {}; for (const id of idsIn) { const b = B[id]; if (!b) throw new Error(`no batch ${id}`); (groups[`${b.wave} ${b.round}`] ??= []).push(id); }
const out = []; for (const [k, ids] of Object.entries(groups)) out.push(...JSON.parse(x('/opt/node24/bin/node', [`${W}/tools/round-start.mjs`, ...k.split(' '), ...ids], { encoding: 'utf8' })));
console.log(JSON.stringify({ lanes: Math.min(4, out.length + 1), batches: out.map(({ id, risky, worktree }) => ({ id, risky, worktree })) }));
