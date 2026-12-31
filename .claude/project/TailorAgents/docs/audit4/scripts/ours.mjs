import fs from 'node:fs';import { execFileSync } from 'node:child_process';
for(const f of process.argv.slice(2)){fs.writeFileSync(f,execFileSync('git',['show',':2:'+f],{maxBuffer:1e9}));execFileSync('git',['add',f]);}
