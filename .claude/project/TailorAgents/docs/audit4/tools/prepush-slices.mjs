import {execFileSync as x} from 'node:child_process';import fs from 'node:fs';
const M='/home/user/tailoragents',base=x('git',['-C',M,'rev-parse','origin/main'],{encoding:'utf8'}).trim(),head=x('git',['-C',M,'rev-parse','refs/heads/main'],{encoding:'utf8'}).trim(),D='/home/user/a4/work/prepush';
fs.mkdirSync(D,{recursive:true});for(const f of fs.readdirSync(D))if(/^slice/.test(f))fs.rmSync(`${D}/${f}`);
const g=(...a)=>x('git',['-C',M,...a],{encoding:'utf8',maxBuffer:1<<28});
const rows=g('diff','--no-renames','--numstat',base,head).trim().split('\n').map(l=>{const [a,b,f]=l.split('\t');return{f,n:(+a||0)+(+b||0)}});
const key=f=>/pre-bash\.js$/.test(f)?'0':/^core\/hooks|^clients|^core\/(?!skills|scripts|hooks)/.test(f)?'1'+f:/^tests\/(hooks|core\/pre-bash|opencode|codex|copilot)/.test(f)?'2'+f:/^core\/scripts|^tests\/scripts|^tests\/core\/tasks/.test(f)?'3'+f:/^core\/skills\/re-|^tests\/core/.test(f)?'4'+f:/^core\/skills/.test(f)?'5'+f:/^tests\/skills/.test(f)?'6'+f:'7'+f;
rows.sort((a,b)=>key(a.f)<key(b.f)?-1:1);
const S=[];let cur=null;const open=()=>S.push(cur={files:[],n:0,t:''});
for(const r of rows){const d=g('diff','--no-renames','-U6',base,head,'--',r.f);
 if(r.n>1500){const h=d.split(/^(?=@@ )/m),hd=h.shift();open();for(const k of h){const c=(k.match(/^[-+]/gm)||[]).length;if(cur.n+c>1480&&cur.n)open();if(!cur.t){cur.t=hd;cur.files.push(r.f+' (part)')}cur.t+=k;cur.n+=c}cur=null;continue}
 if(!cur||cur.n+r.n>1480)open();cur.files.push(r.f);cur.n+=r.n;cur.t+=d}
S.forEach((s,i)=>{const id=`slice${String(i+1).padStart(2,'0')}`;fs.writeFileSync(`${D}/${id}.diff`,s.t);console.log(id,s.n,s.files.length,s.files.slice(0,3).join(' '),'...',s.files.at(-1))});
