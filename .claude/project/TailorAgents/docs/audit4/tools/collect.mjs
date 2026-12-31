// collect.mjs: rebuilds windows-checks.md and verdict-changes.md from windows-checks.head.md and every fix/<packet>.json
import fs from 'node:fs'; const W='/home/user/a4/work'; const h=`${W}/windows-checks.head.md`; if(!fs.existsSync(h)) fs.copyFileSync(`${W}/windows-checks.md`,h);
const esc=s=>String(typeof s==='string'?s:JSON.stringify(s)).replace(/\r?\n/g,' ').replace(/\|/g,'\\|'); const w=[],v=[],c={};
import { execFileSync as X } from 'node:child_process'; const onMain=new Set(X('git',['-C','/home/user/tailoragents','log','--format=%s','7616908..'+(process.argv[2]??'origin/main')],{encoding:'utf8'}).trim().split('\n')); const mark=t=>(t.commits??[]).some(s=>!onMain.has(s))?' (not on main)':'';
for(const f of fs.readdirSync(`${W}/fix`).filter(f=>/^[\w-]+\.json$/.test(f)).sort()){const j=JSON.parse(fs.readFileSync(`${W}/fix/${f}`));for(const t of j.tasks??[]){c[t.outcome]=(c[t.outcome]??0)+1;for(const x of t.windows_checks??[])w.push(`| ${t.task}${mark(t)} | ${esc(x)} |`);for(const x of t.verdict_changes??[])v.push(`| ${t.task}${mark(t)} | ${esc(x)} |`)}}
fs.writeFileSync(`${W}/windows-checks.md`,fs.readFileSync(h,'utf8').trimEnd()+`\n\n## Per fixed task\n\n| Task | Check |\n|---|---|\n${w.join('\n')}\n`);
fs.writeFileSync(`${W}/verdict-changes.md`,`# Intended changes of guard verdicts\n\n| Task | Change |\n|---|---|\n${v.join('\n')}\n`);
console.log(JSON.stringify({outcomes:c,windows_checks:w.length,verdict_changes:v.length}));
