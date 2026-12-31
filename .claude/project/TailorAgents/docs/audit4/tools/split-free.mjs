// split-free.mjs <parent,...> <chain,...>: tasks of the parents that share no file with those chains' packets (free) and the others
import fs from 'node:fs';const W='/home/user/a4/work';const [ps,cs]=process.argv.slice(2).map(x=>x.split(','));
const plan=JSON.parse(fs.readFileSync(`${W}/taskplan.json`)),F=new Map(JSON.parse(fs.readFileSync(`${W}/findings.json`)).map(f=>[f.id,f]));
const busy=new Set(cs.flatMap(c=>fs.readFileSync(`${W}/fix/${c}.files`,'utf8').trim().split('\n')).filter(f=>!/pre-bash\.cases|render-fresh|PARITY|phrases\.json/.test(f)));
const free=[],rest=[];for(const p of ps)for(const t of plan.find(x=>x.parent===p).tasks){const fl=t.findings.flatMap(x=>{const f=F.get(x);return[...(f.fix_files??[]),...f.location]}).map(p=>p.replace(/ \(new\)$/,'').replace(/:\d.*$/,''));(fl.some(f=>busy.has(f))?rest:free).push(t.task)}
console.log(JSON.stringify({free:free.join(','),rest:rest.join(','),n:[free.length,rest.length]}));
