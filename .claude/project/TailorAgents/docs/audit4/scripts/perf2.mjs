import { spawnSync } from 'node:child_process';import { performance } from 'node:perf_hooks';
const S='C:/Users/me/AppData/Local/Temp/claude/a4win/';
const T='claude';const lines=[];for(let i=0;lines.join('\n').length<5000;i++){lines.push(`cd /tmp/${T}/build-${i} && npm run build -- --mode production 2>&1 | head -n 40`,`rg -n --glob '*.ts' "export function step${i}" src/ | head -n 20`,`cat > /tmp/${T}/notes-${i}.md <<'EOF'\n# Step ${i}\nconst value = a > b ? "x" : 'y';\nEOF`,`git -C "${S}win-next" log --oneline -n 5 -- src/step${i}.ts`,`node scripts/check.js --input "data/${i}.json" > /tmp/${T}/check-${i}.txt 2>&1 || echo "failed ${i}"`)}
const chain=j=>{const p=[];while(p.join(j).length<10000)p.push('echo x');return p.join(j)};
const cmds={one:'ls',five:lines.join('\n'),pipe:chain(' | '),semi:chain(' ; ')};
const trees=['rel','win-next','win4'];const times={};
const run=(t,c)=>{const a=performance.now();const r=spawnSync(process.execPath,[S+'perf-'+t+'/hooks/cc/pre-bash.js'],{input:JSON.stringify({tool_name:'Bash',tool_input:{command:c},cwd:S+'win-next',permission_mode:'default'}),encoding:'utf8'});return [performance.now()-a,r.status]};
for(let k=0;k<9;k++)for(const t of trees)for(const c in cmds){const [ms,st]=run(t,cmds[c]);((times[t]??={})[c]??=[]).push(ms);times[t][c].st=st}
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
for(const t of trees)console.log(t,Object.entries(times[t]).map(([c,a])=>`${c} ${med(a).toFixed(0)}ms(${a.st}) x${(med(a)/med(times[t].one)).toFixed(1)}`).join('  '));
