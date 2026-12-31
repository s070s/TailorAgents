// gate-compare.mjs <run name> [renamed.json]  -> exit 0 when every gated test passed. renamed.json: { "<old id>": "<new id>" | "removed: reason" }
import fs from 'node:fs'; const W='/home/user/a4/work'; const [run,ren]=process.argv.slice(2); const B=JSON.parse(fs.readFileSync(`${W}/baseline.json`));
const m=new Map(fs.readFileSync(`/home/user/a4/logs/${run}.ndjson`,'utf8').split('\n').filter(Boolean).map(l=>{const x=JSON.parse(l);x.id=x.id.replace(/test-run-\d+-\w{6}/g,"test-run").replace(/(?<=\/[\w.-]+)-[A-Za-z0-9]{6}(?=\/)/g,"");return[x.id,x]})); const N=ren?JSON.parse(fs.readFileSync(ren)):{};
const bad=[],gone=[]; for(const id of B.gate){const t=m.get(id)??(N[id]&&!N[id].startsWith('removed:')?m.get(N[id]):undefined); if(!t){if(!N[id]?.startsWith('removed:'))gone.push(id)}else if(t.status!=='pass')bad.push([id,t.status,(t.error??'').slice(0,200)])}
const known=new Set([...B.gate,...B.skip,...Object.keys(B.fail),...Object.keys(B.unstable)]); const news=[...m.values()].filter(x=>!known.has(x.id)); const nf=news.filter(x=>x.status==='fail');
// skipped at the base, failing now (uv or a browser is on PATH since 2026-12-27): counts, unless known-linux-skips.json gives the reason
const kf=`${W}/known-linux-skips.json`,K=fs.existsSync(kf)?JSON.parse(fs.readFileSync(kf)):{}; const was=B.skip.filter(id=>m.get(id)?.status==='fail'&&!K[id]);
const better=Object.keys(B.fail).filter(id=>m.get(id)?.status==='pass').length;
console.log(`gated ${B.gate.length}: failed ${bad.length}, missing ${gone.length}; new tests ${news.length} (fail ${nf.length}, skip ${news.filter(x=>x.status==='skip').length}); failing at the base and passing now ${better}`);
for(const b of bad.slice(0,60))console.log('FAILED',b.join(' | ')); for(const g of gone.slice(0,60))console.log('MISSING',g); for(const x of nf.slice(0,60))console.log('NEW FAILS',x.id,'|',(x.error??'').slice(0,200));
const all=[...m.values()];console.log(`all ${all.length}: pass ${all.filter(x=>x.status==='pass').length}, skip ${all.filter(x=>x.status==='skip').length}, fail ${all.filter(x=>x.status==='fail').length}; skipped at the base and failing now ${was.length}`); for(const id of was.slice(0,40))console.log('WAS SKIPPED, FAILS',id,'|',(m.get(id).error??'').slice(0,200));
process.exit(bad.length||gone.length||nf.length||was.length?1:0);
