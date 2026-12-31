import { spawnSync } from 'node:child_process';import os from 'node:os';import path from 'node:path';
const hook=path.join(os.homedir(),'.claude','hooks','cc','pre-bash.js');
for(const c of ['git status','ssh host uptime','ssh host "git push"','git stash','cmd /c "@git reset --hard"']){const r=spawnSync(process.execPath,[hook],{input:JSON.stringify({tool_name:'Bash',tool_input:{command:c},cwd:process.cwd(),permission_mode:'default'}),encoding:'utf8'});console.log(r.status,(r.stdout.match(/"permissionDecision":"(\w+)"/)||[])[1]||'-',c)}
