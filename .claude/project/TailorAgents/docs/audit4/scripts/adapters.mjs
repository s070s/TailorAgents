import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const from='.claude/project/TailorAgents/archive/from-public-repo/skills',to=path.join(os.homedir(),'.claude/skills');let n=0,missing=0;
for(const s of fs.readdirSync(from)){const d=path.join(from,s,'adapters');if(!fs.existsSync(d))continue;if(!fs.existsSync(path.join(to,s))){console.log('no skill',s);continue}
fs.mkdirSync(path.join(to,s,'adapters'),{recursive:true});for(const f of fs.readdirSync(d)){const t=path.join(to,s,'adapters',f);if(!fs.existsSync(t)){fs.copyFileSync(path.join(d,f),t);n++}else missing++}}
console.log('copied',n,'already there',missing);
