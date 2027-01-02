// node unit.mjs <UNIT> -> prints the unit as JSON (files with sizes), or the list of unit ids
import fs from 'node:fs';
const W = '@@WORK@@'; const U = JSON.parse(fs.readFileSync(`${W}/units.json`, 'utf8')); const id = process.argv[2];
if (!id || !U[id]) { console.log(Object.keys(U).join(' ')); process.exit(id ? 1 : 0); }
const u = U[id]; const T = `${W}/wt/audit`;
console.log(JSON.stringify({ unit: id, kind: u.kind, brief: u.kind === 'sweep' ? `${W}/briefs/SWEEP.md` : `${W}/briefs/BRIEF.md`, tree: T,
  files: u.files.map(f => `${f} (${fs.statSync(`${T}/${f}`).size} B)`), diff: u.diff ? { ...u.diff, how: `git -C ${T} diff ${u.diff.range} -- ${u.diff.paths.join(' ')}` } : null, second: u.second, focus: u.focus, seeds: u.seeds }, null, 1));
