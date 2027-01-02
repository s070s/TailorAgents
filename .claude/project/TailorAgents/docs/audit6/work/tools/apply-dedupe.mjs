// apply-dedupe.mjs: dedupe/D*.json -> links.json (duplicates), notes.json (conflict notes per finding), same-fix.json (groups that share a lane)
import fs from 'node:fs'; const W = '@@WORK@@';
const F = new Map(JSON.parse(fs.readFileSync(`${W}/findings.json`, 'utf8')).map(f => [f.id, f]));
const D = [1, 2, 3, 4].map(n => JSON.parse(fs.readFileSync(`${W}/dedupe/D${n}.json`, 'utf8')));
const links = {}; for (const d of D) for (const l of d.links) if (F.has(l.dup) && F.has(l.keep) && !links[l.keep]) links[l.dup] = { keep: l.keep, why: l.why };
const budget = c => /character|description budget|Budget:/i.test(c.why);
const notes = {}; const add = (id, t) => { if (F.has(id)) (notes[id] ??= []).push(t); }; const seen = new Set(); const groups = [];
const DESC = 'Description budget: the skill descriptions of OpenCode and Codex have 7 of 8,000 characters free and other lanes work at the same time. In your batch the sum of all description characters must not grow for any client: pay for added words inside the same description or another description among your files. If that would lose a trigger word, leave the description as it is and put the pointer into the body.';
for (const d of D) for (const c of d.conflicts) { const k = [c.a, c.b].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
  if (budget(c)) { for (const id of [c.a, c.b]) if (!(notes[id] ?? []).includes(DESC)) add(id, DESC); continue; }
  add(c.a, `Conflict with ${c.b} ("${F.get(c.b)?.title}"): ${c.why} How to settle it: ${c.resolve}`); add(c.b, `Conflict with ${c.a} ("${F.get(c.a)?.title}"): ${c.why} How to settle it: ${c.resolve}`); groups.push([c.a, c.b]); }
for (const d of D) for (const s of d.same_fix) { const ids = s.ids.filter(i => F.has(i)); if (ids.length > 9 || /description lines|shared budget/i.test(s.why)) { for (const id of ids) if (!(notes[id] ?? []).includes(DESC)) add(id, DESC); continue; }
  groups.push(ids); for (const id of ids) { const t = `Decide together with ${ids.filter(x => x !== id).join(', ')}: ${s.why}`; if (!(notes[id] ?? []).some(x => x.startsWith('Decide together') && x.includes(s.why.slice(0, 40)))) add(id, t); } }
const extra = (() => { try { return JSON.parse(fs.readFileSync(`${W}/notes-extra.json`, 'utf8')); } catch { return {}; } })(); for (const [id, t] of Object.entries(extra)) add(id, t);
fs.writeFileSync(`${W}/links.json`, JSON.stringify(links, null, 1)); fs.writeFileSync(`${W}/notes.json`, JSON.stringify(Object.fromEntries(Object.entries(notes).map(([k, v]) => [k, v.join('\n')])), null, 1)); fs.writeFileSync(`${W}/same-fix.json`, JSON.stringify(groups, null, 1));
console.log('links', Object.keys(links).length, 'findings with notes', Object.keys(notes).length, 'groups', groups.length);
