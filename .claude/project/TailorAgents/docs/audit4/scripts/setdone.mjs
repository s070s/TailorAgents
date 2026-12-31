import { spawnSync } from 'node:child_process';import fs from 'node:fs';
const [sha,note,...groups]=process.argv.slice(2);let ok=0;const bad=[];
for(const g of groups){const m=g.match(/^(.*-)(\d\d.*)$/);for(const n of m[2].split(',')){const id='OAP-AUD4-'+m[1]+n;const p=spawnSync(process.execPath,['tools/tasks.mjs','set','TailorAgents',id,'done','--commit',sha,'--note',note],{encoding:'utf8'});if(p.status===0)ok++;else bad.push(id+': '+(p.stderr||p.stdout).trim().slice(0,120))}}
console.log('set',ok,bad.join('\n'));
