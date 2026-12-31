// Joins the audit result files -> findings.json, coverage and missing work. Usage: build.mjs [--groups]
import fs from 'node:fs'; import path from 'node:path';
const W='/home/user/a4/work', T='/home/user/a4/wt/audit'; const rd=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return null}};
const U=rd(`${W}/units.json`), links=Object.assign({},...fs.readdirSync(`${W}/raw`).filter(f=>/^links-.*\.json$/.test(f)).map(f=>rd(`${W}/raw/${f}`)??{})); const SEV=['Critical','High','Medium','Low','Info'];
for(const f of fs.readdirSync(`${W}/raw`)){const m=/^(G\d[A-Z0-9]+)\.audit\.json$/.exec(f);if(m&&!U[m[1]])U[m[1]]={files:[],again:true}}
const F=[], miss={audit:[],verify:[],verdicts:[],files:[]}, seedOpen=[];
for(const [u,def] of Object.entries(U)){
  const a=rd(`${W}/raw/${u}.audit.json`); if(!a){miss.audit.push(u);continue}
  const v=rd(`${W}/raw/${u}.verify.json`); if(!v)miss.verify.push(u);
  const base=f=>f.replace(/:\d.*$/,''); const full=new Set((a.read_full??[]).map(base));
  const nf=def.files.filter(f=>!full.has(base(f))); if(nf.length)miss.files.push({unit:u,files:nf});
  const vd=new Map((v?.verdicts??[]).map(x=>[x.id,x]));
  for(const f of a.findings??[]){const x=vd.get(f.id); if(v&&!x)miss.verdicts.push(f.id);
    F.push({...f,unit:u,raw_severity:f.severity,severity:x?.verdict==='severity_changed'||x?.severity?x.severity||f.severity:f.severity,verdict:x?.verdict??'none',route:x?.route??'',route_why:x?.route_why??'',why:x?.why??'',better_fix:x?.better_fix??'',duplicate_of:x?.duplicate_of??'',settles:x?.settles??''})}
  for(const f of v?.new_findings??[])F.push({...f,unit:u,raw_severity:f.severity,verdict:f.verdict??'none',route:f.route??'',by_verifier:true});
}
const ex=Object.assign({},...fs.readdirSync(`${W}/raw`).filter(f=>/^extra-.*\.json$/.test(f)).sort().map(f=>rd(`${W}/raw/${f}`)??{})); for(const f of F)if(ex[f.id])Object.assign(f,ex[f.id]);
const byId=new Map(F.map(f=>[f.id,f])); for(const [dup,l] of Object.entries(links)){const f=byId.get(dup);if(f&&f.verdict!=='wrong'){f.verdict='duplicate';f.duplicate_of=l.keep;f.why=l.why}}
for(const f of F.filter(f=>f.verdict==='duplicate')){let k=byId.get(f.duplicate_of);const seen=new Set();while(k&&k.verdict==='duplicate'&&!seen.has(k.id)){seen.add(k.id);k=byId.get(k.duplicate_of)}if(!k){f.bad_link=true;continue}f.duplicate_of=k.id;(k.covers??=[]).push(f.id);k.location=[...new Set([...(k.location??[]),...(f.location??[])])];if(SEV.indexOf(f.severity)<SEV.indexOf(k.severity)&&f.verdict!=='wrong')k.severity=f.severity}
const live=F.filter(f=>['confirmed','severity_changed','unverified'].includes(f.verdict));
fs.writeFileSync(`${W}/findings.json`,JSON.stringify(F,null,1));
const t=(a,k)=>{const m={};for(const x of a)m[x[k]||'-']=(m[x[k]||'-']??0)+1;return JSON.stringify(m)};
console.log('units',Object.keys(U).length,'audited',Object.keys(U).length-miss.audit.length,'raw findings',F.length);
console.log('verdict',t(F,'verdict')); console.log('live',live.length,'severity',t(live,'severity'),'route',t(live,'route'));
console.log('missing audit:',miss.audit.join(' ')||'none'); console.log('missing verify:',miss.verify.join(' ')||'none'); console.log('no verdict:',miss.verdicts.join(' ')||'none','| verifier findings to check:',F.filter(f=>f.verdict==='none'&&f.by_verifier).map(f=>f.id).join(' ')||'none'); console.log('not read fully:',miss.files.map(m=>`${m.unit}(${m.files.join(',')})`).join(' ')||'none'); console.log('bad links:',F.filter(f=>f.bad_link).map(f=>f.id).join(' ')||'none');
if(process.argv.includes('--groups')){const g={};for(const f of live)for(const p of new Set([...(f.fix_files??[]),...(f.location??[]).map(l=>l.replace(/:\d.*$/,''))]))(g[p]??=[]).push(f.id);
  const par=new Map(live.map(f=>[f.id,f.id])); fs.writeFileSync(`${W}/groups.json`,JSON.stringify(Object.fromEntries(Object.entries(g).filter(([,a])=>a.length>1).sort((a,b)=>b[1].length-a[1].length)),null,1));console.log('files with more than one finding:',Object.values(g).filter(a=>a.length>1).length)}
