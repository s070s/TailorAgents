import fs from 'node:fs';
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const n = {}; for (const r of rows) n[r.status] = (n[r.status] ?? 0) + 1;
console.log(`tests ${rows.length}: ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const r of rows.filter(r => r.status === 'fail').slice(0, 40)) console.log(`FAIL ${r.id.slice(0, 260)}\n     ${(r.error ?? '').replace(/\s+/g, ' ').slice(0, 260)}`);
