// make-packets.mjs <chain name> <findings per packet> <parent id>[,<parent id>...] [--only task,task]  -> fix/<chain>-pN.packet.json; prints the ids
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const W='/home/user/a4/work'; const [chain,size,parents]=process.argv.slice(2); const oi=process.argv.indexOf('--only'); const only=oi>0?new Set(process.argv[oi+1].split(',')):null;
const plan=JSON.parse(fs.readFileSync(`${W}/taskplan.json`)), F=new Map(JSON.parse(fs.readFileSync(`${W}/findings.json`)).map(f=>[f.id,f])); const clone=`/home/user/a4/wt/chains/${chain}`;
const tasks=parents.split(',').flatMap(p=>{const x=plan.find(x=>x.parent===p);if(!x)throw new Error(`no parent ${p}`);return x.tasks.map(t=>({...t,area:x.area}))}).filter(t=>!only||only.has(t.task));
const TIED=['tests/core/pre-bash.cases.json','tests/render-fresh/claude.paths.txt','tests/render-fresh/opencode.paths.txt','tests/render-fresh/copilot.paths.txt','tests/render-fresh/codex.paths.txt','docs/PARITY.md','clients/claude/phrases.json','clients/opencode/phrases.json','clients/copilot/phrases.json','clients/codex/phrases.json'];
const order=tasks.map((t,i)=>({t,i,f:F.get(t.findings[0]).fix_files?.[0]??''})); order.sort((a,b)=>(a.t.severity===b.t.severity?0:['Critical','High','Medium','Low'].indexOf(a.t.severity)-['Critical','High','Medium','Low'].indexOf(b.t.severity))||(a.f<b.f?-1:a.f>b.f?1:a.i-b.i));
const packs=[];let cur=[],n=0;for(const {t} of order){if(cur.length&&n+t.findings.length>+size){packs.push(cur);cur=[];n=0}cur.push(t);n+=t.findings.length}if(cur.length)packs.push(cur);
const ids=[],all=new Set(TIED);
packs.forEach((ts,i)=>{const id=`${chain}-p${i+1}`;const fl=new Set();for(const t of ts)for(const x of t.findings){const f=F.get(x);for(const p of [...(f.fix_files??[]),...f.location.map(l=>l.replace(/:\d.*$/,''))])fl.add(p.replace(/ \(new\)$/,'').replace(/:\d.*$/,''))}
  fl.forEach(p=>all.add(p)); const guard=ts.some(t=>['GUARD','ADAPT','HOOKS','INST'].includes(t.area))||[...fl].some(p=>/\.ps1$|core\/hooks|adapter|guard-core/.test(p));
  fs.writeFileSync(`${W}/fix/${id}.packet.json`,JSON.stringify({packet:id,clone,base:fs.readFileSync(`${clone}/.git/a4-base`,'utf8').trim(),two_reviewers:guard,files:[...fl].sort(),tied_files:TIED,tasks:ts.map(t=>({task:t.task,severity:t.severity,findings:t.findings}))},null,1)); ids.push({id,two:guard})});
fs.writeFileSync(`${W}/fix/${chain}.files`,[...all].sort().join('\n')+'\n'); console.log(JSON.stringify({chain,packets:ids}));
