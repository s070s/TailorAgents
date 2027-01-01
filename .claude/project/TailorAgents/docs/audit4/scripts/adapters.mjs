import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
// Argument: the folder with <skill>/adapters/*.md (HANDOFF.md, 2026-12-29 17:45, line "Laptop").
const from=process.argv[2];if(!from){console.error('usage: node adapters.mjs <skills folder>');process.exit(2)}
const to=path.join(os.homedir(),'.claude/skills');let n=0,missing=0;
for(const s of fs.readdirSync(from)){const d=path.join(from,s,'adapters');if(!fs.existsSync(d))continue;if(!fs.existsSync(path.join(to,s))){console.log('no skill',s);continue}
fs.mkdirSync(path.join(to,s,'adapters'),{recursive:true});for(const f of fs.readdirSync(d)){const t=path.join(to,s,'adapters',f);if(!fs.existsSync(t)){fs.copyFileSync(path.join(d,f),t);n++}else missing++}}
console.log('copied',n,'already there',missing);
