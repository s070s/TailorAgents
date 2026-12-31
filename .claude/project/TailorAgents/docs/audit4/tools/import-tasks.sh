#!/usr/bin/env bash
# import-tasks.sh: imports scratch/rows into handoffs (coordinator only, once per plan)
set -euo pipefail; cd /home/user/handoffs; N=/opt/node24/bin/node; R=/home/user/a4/scratch/rows
$N - <<'JS'
const fs=require('fs'),R='/home/user/a4/scratch/rows';const have=new Set([...fs.readdirSync('TailorAgents/tasks'),...fs.readdirSync('TailorAgents/tasks/done')].map(f=>f.replace(/\.json$/,'')));const P=[];const imp=JSON.parse(fs.readFileSync(`${R}/imports.json`));const ids=new Set();
const chk=(r,parent)=>{if(have.has(r.id)||ids.has(r.id))P.push(`id used: ${r.id}`);ids.add(r.id);if(parent&&!r.id.startsWith(parent))P.push(`${r.id} not below ${parent}`);for(const k of ['title','objective','source_ref'])if(!r[k]?.trim())P.push(`${r.id}: ${k} empty`);if(!r.fr?.length||!r.ac?.length||!r.files?.length)P.push(`${r.id}: fr, ac or files empty`);if(!parent&&!(r.order>860))P.push(`${r.id}: order`);for(const f of r.files??[])if(!/ \(new\)$/.test(f.path)&&!fs.existsSync(`/home/user/a4/wt/audit/${f.path}`))P.push(`${r.id}: file ${f.path}`);if(/\[FILL|undefined|\bNaN\b/.test(JSON.stringify(r).replace(/\[FILL: ?\.\.\.\]|"[^"]*undefined[^"]*"/g,'')))P.push(`${r.id}: placeholder`)};
for(const r of imp)chk(r);for(const f of fs.readdirSync(R).filter(f=>f.startsWith('split-')))for(const r of JSON.parse(fs.readFileSync(`${R}/${f}`))){if('order'in r)P.push(`${r.id} has an order`);chk(r,f.slice(6,-5))}
console.log(P.length?P.slice(0,30).join('\n'):`rows ok: ${ids.size}`);process.exit(P.length?1:0)
JS
[ "${1:-}" = --check ] && exit 0
$N tools/tasks.mjs import TailorAgents $R/imports.json --no-root | tail -2
for f in $R/split-*.json; do p=$(basename "$f" .json); $N tools/tasks.mjs split TailorAgents "${p#split-}" "$f" --no-root | tail -1; done
$N tools/tasks.mjs check TailorAgents | tail -3
