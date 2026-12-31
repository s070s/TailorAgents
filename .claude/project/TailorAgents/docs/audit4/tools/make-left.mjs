// make-left.mjs <chain>: packet <chain>-left with the "should" points of each packet's last review round; prints the args entry for fix.js
import fs from 'node:fs'; const W='/home/user/a4/work',ch=process.argv[2]; const dir=fs.readdirSync(`${W}/fix`); const read=f=>JSON.parse(fs.readFileSync(`${W}/fix/${f}`));
const packs=dir.filter(f=>f.startsWith(ch+'-')&&f.endsWith('.packet.json')&&!f.includes('-left.')).map(f=>f.slice(0,-12)); const pts=[],needs=[]; let first;
for(const p of packs){first??=read(`${p}.packet.json`);const by={};for(const f of dir){const m=f.startsWith(p+'.r')&&/\.r(\d+)([ab])\.review\.json$/.exec(f);if(m)(by[m[2]]??=[]).push([+m[1],f])}
  const top=Math.max(...Object.values(by).flat().map(x=>x[0])); for(const l of Object.values(by)){l.sort((a,b)=>a[0]-b[0]);const [n,f]=l.at(-1);if(n===top||(top===1))for(const i of read(f).issues)pts.push({from:f,task:i.task,severity:i.severity,place:i.place})}
  if(fs.existsSync(`${W}/fix/${p}.json`))for(const x of read(`${p}.json`).needs_files??[])needs.push(`${p}: ${typeof x==='string'?x:JSON.stringify(x)}`)}
const plan=JSON.parse(fs.readFileSync(`${W}/taskplan.json`)).flatMap(p=>p.tasks); const ids=[...new Set(pts.map(p=>p.task))];
const id=`${ch}-left`; fs.writeFileSync(`${W}/fix/${id}.packet.json`,JSON.stringify({packet:id,clone:first.clone,base:first.base,two_reviewers:false,files:fs.readFileSync(`${W}/fix/${ch}.files`,'utf8').trim().split('\n'),tied_files:first.tied_files,points:pts,named_by_the_fixers:needs,tasks:ids.map(t=>{const x=plan.find(x=>x.task===t);return{task:t,severity:x?.severity,findings:x?.findings}})},null,1));
console.log(JSON.stringify({chain:ch,points:pts.length,packets:[{id,two:false}]}));
