// baseline.mjs <load-run name or -> <run> <run> <run>  -> baseline.json, baseline.md
import fs from 'node:fs'; const W='/home/user/a4/work', L='/home/user/a4/logs'; const [load,...runs]=process.argv.slice(2);
const rd=n=>new Map(fs.readFileSync(`${L}/${n}.ndjson`,'utf8').split('\n').filter(Boolean).map(l=>{const x=JSON.parse(l);x.id=x.id.replace(/test-run-\d+-\w{6}/g,"test-run").replace(/(?<=\/[\w.-]+)-[A-Za-z0-9]{6}(?=\/)/g,"");return[x.id,x]}));
const R=runs.map(rd), ids=new Set(R.flatMap(m=>[...m.keys()])); const B={commit:'7616908',node:'v24.24.0',wrapper:3,gate:[],skip:[],fail:{},unstable:{},load:[]};
for(const id of ids){const s=R.map(m=>m.get(id)?.status??'missing'); if(s.every(x=>x==='pass'))B.gate.push(id); else if(s.every(x=>x==='skip'))B.skip.push(id); else if(s.every(x=>x==='fail'))B.fail[id]=R[0].get(id).error?.slice(0,200)??''; else B.unstable[id]=s.join(',')}
if(load!=='-'){const m=rd(load);B.load=B.gate.filter(id=>m.get(id)?.status!=='pass')}
fs.writeFileSync(`${W}/baseline.json`,JSON.stringify(B,null,0).replace(/","/g,'",\n"'));
const dir=id=>id.split(' > ')[0].split('/').slice(0,-1).join('/')||'tests'; const T={}; const add=(id,k)=>{(T[dir(id)]??={gate:0,skip:0,fail:0,unstable:0})[k]++};
B.gate.forEach(i=>add(i,'gate'));B.skip.forEach(i=>add(i,'skip'));Object.keys(B.fail).forEach(i=>add(i,'fail'));Object.keys(B.unstable).forEach(i=>add(i,'unstable'));
const took=runs.map(n=>/v\d+, (\d+) s/.exec(fs.readFileSync(`${L}/${n}.log`,'utf8'))?.[1]);
fs.writeFileSync(`${W}/baseline-table.md`,`Commit 7616908, Node v24.24.0, wrapper v3, run times ${took.join(', ')} s, 3 test files at once.\n\n| Test folder | In the gate | Skipped | Fails here | Unstable |\n|---|---|---|---|---|\n${Object.entries(T).sort().map(([d,x])=>`| ${d} | ${x.gate} | ${x.skip} | ${x.fail} | ${x.unstable} |`).join('\n')}\n| All | ${B.gate.length} | ${B.skip.length} | ${Object.keys(B.fail).length} | ${Object.keys(B.unstable).length} |\n`);
console.log(fs.readFileSync(`${W}/baseline-table.md`,'utf8'));console.log('unstable',B.unstable,'load-sensitive',B.load);
