// known-linux.mjs <land ndjson>: adds new credential store cases to the baseline's failing list, only when the same form for
// auth.json already fails there (the hook follows a cd only from a drive path, so these cannot pass on Linux).
import fs from 'node:fs';
const F='/home/user/a4/work/baseline.json',B=JSON.parse(fs.readFileSync(F));
const n=s=>s.replace(/test-run-\d+-\w{6}/g,'test-run').replace(/(?<=\/[\w.-]+)-[A-Za-z0-9]{6}(?=\/)/g,'');
const shape=id=>n(id).replace(/\(([^()]*)\) -> 2$/,'').replace(/pre-bash-credentials\/[\w./-]*?(?=["'])/,'DIR').replace(/(auth\.json|service\.json|opencode(-next)?\.db(-wal|-shm)?)/g,'FILE');
const known=new Set(Object.keys(B.fail).filter(k=>/opencode > cases > credential store/.test(k)&&/auth\.json\) -> 2$/.test(k)).map(shape));
let a=0;for(const x of fs.readFileSync(process.argv[2],'utf8').split('\n').filter(Boolean).map(JSON.parse)){const id=n(x.id);
 if(x.status!=='fail'||B.fail[id]||!/opencode > cases > credential store/.test(id)||!known.has(shape(id)))continue;B.fail[id]='Linux: same form as the auth.json case (a cd is followed only from a drive path)';a++}
fs.writeFileSync(F,JSON.stringify(B));console.log('forms',known.size,'added',a);
