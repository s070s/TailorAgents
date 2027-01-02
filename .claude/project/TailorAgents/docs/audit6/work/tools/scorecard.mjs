// node scorecard.mjs <tree> <out.json> [<baseline.json>] -> numbers for the four measures; with a baseline also prints the change.
// Usage: bytes each client loads every session and per skill. Effectiveness: mechanical checklist per skill.
// Separation and gaps are counted from the registry (open rows per lens) by the coordinator, not here.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [tree, out, basePath] = process.argv.slice(2);
const { renderClient } = await import(pathToFileURL(path.join(tree, 'tools/render.mjs')).href);
const RULES = { claude: 'CLAUDE.md', opencode: 'AGENTS.md', copilot: 'instructions/tailor-agents.instructions.md', codex: 'AGENTS.md' };
const fm = text => { const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text); const o = {}; if (m) for (const l of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(l); if (k) o[k[1]] = k[2].replace(/^"(.*)"$/, '$1'); } return o; };
const S = { clients: {}, skills: {}, helpers: {} };
for (const c of Object.keys(RULES)) {
  const r = renderClient(c); const txt = k => r.get(k)?.toString('utf8') ?? '';
  const skillKeys = [...r.keys()].filter(k => /^skills\/[^/]+\/SKILL\.md$/.test(k));
  let desc = 0, listed = 0, bodies = 0; for (const k of skillKeys) { const f = fm(txt(k)); desc += (f.description ?? '').length; listed += `- ${f.name ?? k.split('/')[1]}: ${f.description ?? ''}\n`.length; bodies += Buffer.byteLength(txt(k)); }
  const agentKeys = [...r.keys()].filter(k => /^agents\/[^/]+\.(md|toml)$/.test(k)); let agentBytes = 0, agentDesc = 0;
  for (const k of agentKeys) { const t = txt(k); agentBytes += Buffer.byteLength(t); const d = k.endsWith('.toml') ? (/^description\s*=\s*"(.*)"$/m.exec(t)?.[1] ?? '') : (fm(t).description ?? ''); agentDesc += d.length; }
  const rules = Buffer.byteLength(txt(RULES[c]));
  S.clients[c] = { files: r.size, rules_bytes: rules, skills: skillKeys.length, skill_description_chars: desc, skill_list_chars: listed, skill_bodies_bytes: bodies, helpers: agentKeys.length, helper_description_chars: agentDesc, helper_files_bytes: agentBytes,
    every_session_bytes: rules + listed + agentDesc, all_files_bytes: [...r.values()].reduce((n, v) => n + v.length, 0) };
}
const SK = path.join(tree, 'core/skills');
for (const name of fs.readdirSync(SK).sort()) { const p = path.join(SK, name, 'SKILL.md'); if (!fs.existsSync(p)) continue; const t = fs.readFileSync(p, 'utf8'); const f = fm(t);
  const all = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); e.isDirectory() ? walk(q) : all.push(q); } })(path.join(SK, name));
  let evals = 0; try { evals = JSON.parse(fs.readFileSync(path.join(SK, name, 'evals/evals.json'), 'utf8')).evals.length; } catch { /* none */ }
  const scripts = all.filter(q => /\.(mjs|js|cjs|py|ps1|sh)$/.test(q)).length;
  S.skills[name] = { skill_md_bytes: Buffer.byteLength(t), lines: t.split('\n').length, description_chars: (f.description ?? '').length, other_files: all.length - 1, other_bytes: all.reduce((n, q) => n + fs.statSync(q).size, 0) - Buffer.byteLength(t),
    evals, scripts, gotchas: /^#+\s.*(gotcha|mistake|trap|pitfall)/im.test(t), not_for_in_description: /\bNot for\b/.test(f.description ?? ''), trigger_first: /^(Use |Only |.{0,60}\b(Use when|Use for|Use before|Use to|Use at|Use on)\b)/.test(f.description ?? '') };
}
for (const fn of fs.readdirSync(path.join(tree, 'core/agents')).sort()) { const t = fs.readFileSync(path.join(tree, 'core/agents', fn), 'utf8'); S.helpers[fn.replace(/\.md$/, '')] = { body_bytes: Buffer.byteLength(t) }; }
const sk = Object.values(S.skills);
S.totals = { skills: sk.length, skill_md_bytes: sk.reduce((n, x) => n + x.skill_md_bytes, 0), description_chars: sk.reduce((n, x) => n + x.description_chars, 0), skills_with_3_evals: sk.filter(x => x.evals >= 3).length, skills_without_evals: sk.filter(x => !x.evals).length,
  skills_with_gotchas: sk.filter(x => x.gotchas).length, skills_with_not_for: sk.filter(x => x.not_for_in_description).length, helper_body_bytes: Object.values(S.helpers).reduce((n, x) => n + x.body_bytes, 0) };
fs.writeFileSync(out, JSON.stringify(S, null, 1));
const B = basePath ? JSON.parse(fs.readFileSync(basePath, 'utf8')) : null; const d = (a, b) => B ? ` (${a - b >= 0 ? '+' : ''}${a - b})` : '';
console.log('| Client | Rules file B | Skill list chars | Helper descriptions chars | Every session B | Skill bodies B | Helper files B |\n|---|---|---|---|---|---|---|');
for (const [c, x] of Object.entries(S.clients)) { const b = B?.clients[c] ?? {}; console.log(`| ${c} | ${x.rules_bytes}${d(x.rules_bytes, b.rules_bytes)} | ${x.skill_list_chars}${d(x.skill_list_chars, b.skill_list_chars)} | ${x.helper_description_chars}${d(x.helper_description_chars, b.helper_description_chars)} | ${x.every_session_bytes}${d(x.every_session_bytes, b.every_session_bytes)} | ${x.skill_bodies_bytes}${d(x.skill_bodies_bytes, b.skill_bodies_bytes)} | ${x.helper_files_bytes}${d(x.helper_files_bytes, b.helper_files_bytes)} |`); }
console.log('\n| Total | Value |\n|---|---|'); for (const [k, v] of Object.entries(S.totals)) console.log(`| ${k} | ${v}${d(v, B?.totals[k])} |`);
