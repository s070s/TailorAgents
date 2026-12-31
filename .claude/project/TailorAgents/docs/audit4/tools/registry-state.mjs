// registry-state.mjs  Adds or refreshes the column "State" of registry.md from the task files in handoffs, and writes registry-state.json (counts). Coordinator only.
import fs from 'node:fs'; const W='/home/user/a4/work',T='/home/user/handoffs/TailorAgents/tasks',read=f=>JSON.parse(fs.readFileSync(f));
const fixed=new Map(); for(const f of fs.readdirSync(`${W}/fix`).filter(f=>/^[\w-]+\.json$/.test(f)))for(const t of read(`${W}/fix/${f}`).tasks??[])fixed.set(t.task,t.outcome);
const state=id=>{if(!id)return 'no action';const d=`${T}/done/${id}.json`,o=`${T}/${id}.json`;
 if(fs.existsSync(d)){const g=read(d).tracking,c=g.done_commit;if(/WINFIX-28/.test(g.execution_history.resume_note??''))return 'open: OAP-AUD4-WINFIX-28';return fixed.get(id)==='closed'&&!c?'closed without a change':c?`fixed ${c}`:'closed without a change'}
 if(fs.existsSync(o)){const g=read(o).tracking;return g.status==='blocked_owner'?'open: owner decision':/WINFIX/.test(id)?'open: Windows PC':/patches\/guard/.test(g.execution_history.resume_note??'')?'open: patch saved':'open'}return 'task missing'};
const count={},bySev={}; let inTable=false; const out=fs.readFileSync(`${W}/registry.md`,'utf8').split('\n').map(l=>{
 if(/^\| ID \| Severity /.test(l)){inTable=true;return l.replace(/ \| State \|$/,' |')+' State |'} if(inTable&&/^\|---/.test(l))return '|---|---|---|---|---|---|---|---|---|'; if(!inTable||!/^\| R4-/.test(l))return l;
 const c=l.split(/(?<!\\)\|/).map(s=>s.trim()); const id=/OAP-[A-Z0-9-]+/.exec(c[8]??'')?.[0]; const s=state(id); const k=s.replace(/ [0-9a-f]{7}$/,''); if(!/duplicate/.test(c[6])){count[k]=(count[k]??0)+1;(bySev[c[2]]??={})[k]=(bySev[c[2]][k]??0)+1} return `| ${c.slice(1,9).join(' | ')} | ${s} |`});
fs.writeFileSync(`${W}/registry.md`,out.join('\n')); fs.writeFileSync(`${W}/registry-state.json`,JSON.stringify({count,bySev},null,1)+'\n'); console.log(count,bySev);
