// refail.mjs <failures text>: runs the failed tests again by name, one file after the other
import fs from 'node:fs';import { spawnSync } from 'node:child_process';
const lines=fs.readFileSync(process.argv[2],'utf8').split(/\r?\n/);const files=new Map();let file=null;
for(const line of lines){const at=/^test at ([^:]+):/.exec(line);if(at){file=at[1].replaceAll('\\','/');continue}
 const failed=/^✖ (.*) \([\d.]+ms\)$/.exec(line);if(failed&&file){if(!files.has(file))files.set(file,[]);files.get(file).push(failed[1]);file=null}}
for(const [f,names] of files){const args=['--test',...names.map(n=>'--test-name-pattern='+n.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&')),f];
 const started=Date.now();const r=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:1e9});
 const text=r.stdout;console.log(f,names.length,'names',text.match(/^. pass \d+/m)?.[0],text.match(/^. fail \d+/m)?.[0],Math.round((Date.now()-started)/1000)+'s');
 const bad=text.split('failing tests:')[1];if(bad)console.log(bad.split('\n').filter(l=>/^✖|Error \[/.test(l)).join('\n').slice(0,1500));}
