// set-done.mjs [--ref <ref>] [--write]  sets every task done in handoffs whose fix commits are all on <ref> (default origin/main).
// Coordinator only, after a push. A task that a packet not yet on <ref> still works on is left open. Without --write: a list only.
import fs from 'node:fs'; import { execFileSync as x } from 'node:child_process';
const a=process.argv.slice(2), ref=a.includes('--ref')?a[a.indexOf('--ref')+1]:'origin/main', write=a.includes('--write');
const M='/home/user/tailoragents', F='/home/user/a4/work/fix', H='/home/user/handoffs', N='/opt/node24/bin/node';
const by=new Map(); for(const l of x('git',['-C',M,'log','--reverse','--format=%h%x09%s','--abbrev=7',`7616908..${ref}`],{encoding:'utf8'}).trim().split('\n')){const [h,s]=l.split('\t'); if(!by.has(s))by.set(s,h)}
const T=new Map(); for(const f of fs.readdirSync(F).filter(f=>/^[\w-]+\.json$/.test(f)).sort()) for(const t of JSON.parse(fs.readFileSync(`${F}/${f}`)).tasks??[]){ if(!T.has(t.task))T.set(t.task,[]); T.get(t.task).push({f,...t}) }
const go=[],wait=[]; let already=0;
for(const [id,rs] of T){ if(fs.existsSync(`${H}/TailorAgents/tasks/done/${id}.json`)){already++;continue} if(!fs.existsSync(`${H}/TailorAgents/tasks/${id}.json`)){wait.push([id,'no task file']);continue}
  const odd=rs.find(r=>!['fixed','closed'].includes(r.outcome)); if(odd){wait.push([id,`${odd.outcome} in ${odd.f}`]);continue}
  const c=rs.flatMap(r=>r.commits??[]), miss=c.filter(s=>!by.has(s)); if(miss.length){wait.push([id,`not on ${ref}: ${miss[0]}`]);continue}
  const h=[...new Set(c.map(s=>by.get(s)))]; if(!h.length&&!rs.some(r=>r.outcome==='closed')){wait.push([id,'fixed without a commit']);continue}
  const win=rs.some(r=>(r.windows_checks??[]).length);
  const note=[h.length?'':`closed without a change: ${String(rs.find(r=>r.outcome==='closed').why??'').slice(0,300)}`,h.length>1?`more commits: ${h.slice(1).join(', ')}`:'',win?'Windows check open: docs/audit4/windows-checks.md':''].filter(Boolean).join('; ').replace(/\{\{/g,'{ {');
  go.push([id,h[0],note]) }
console.log(`ready ${go.length}, already done ${already}, open ${wait.length}`); for(const w of wait)console.log('open',...w);
if(write)for(const [id,h,note] of go){ x(N,['tools/tasks.mjs','set','TailorAgents',id,'done',...(h?['--commit',h]:[]),...(note?['--note',note]:[]),'--no-root'],{cwd:H,stdio:['ignore','ignore','inherit']}) }
else console.log(go.slice(0,4),go.filter(g=>!g[1]));
