// scan.mjs <clone> <base> [head]  privacy, author, message and file checks of base..head. Exit 1 on a problem.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const [c, base, head = 'HEAD'] = process.argv.slice(2); const g = (...a) => execFileSync('git', ['-C', c, ...a], { encoding: 'utf8', maxBuffer: 1 << 29 }); const P = [];
const REC = /^\.claude\/project\//; // the records may name models and task ids
const PAT = [[/[\w.+-]+@(?!example\.|x\.|users\.noreply|test\b|\dx\.(?:png|jpe?g|webp|gif|svg|avif)\b|(?:[\w-]+\.)+(?:example|test|invalid|localdomain|localhost)\b)[\w-]+\.[a-z]{2,}/i, 'e-mail address'], [/\b(?:DESKTOP|LAPTOP)-[A-Z0-9]{5,}/, 'PC name'],
  [/C:[\\/]+Users[\\/]+(?!me\b|x\b|User\b|you\b|<|%|\$|@@|name\b|someone\b|owner\b|public\b|default\b|test\b|a\b|b\b)[A-Za-z0-9]+/i, 'user folder'], [/\b(?:gh[pousr]_|github_pat_|sk-|xox[bap]-|AKIA)[A-Za-z0-9_-]{12,}/, 'token shape'],
  [/claude\.ai\/code\/session|session_01/, 'session link'], [/\/home\/user\/|\/root\/|\/mnt\/a4|\/tmp\/claude-0/, 'path of this container'], [/\b(?:opus|sonnet|haiku|fable)[- ]?\d/i, 'model name', true]];
const accFile = new URL('../scan-accepted.json', import.meta.url); const ACC = fs.existsSync(accFile) ? JSON.parse(fs.readFileSync(accFile, 'utf8')) : []; const okLine = (f, t) => ACC.some(x => x.file === f && x.line === t.trim()); let accepted = 0;
const diff = g('diff', '--no-color', '-U0', '--no-renames', `${base}..${head}`); let file = '', ln = 0;
const OWN = /docs\/audit6\/work\/(scan-accepted\.json|tools\/scan\.mjs)$/; // the scan's own patterns and accepted lines
for (const l of diff.split('\n')) { if (l.startsWith('+++ ')) { file = l.slice(6); continue; } if (OWN.test(file)) continue; const h = /^@@ .*\+(\d+)/.exec(l); if (h) { ln = +h[1] - 1; continue; } if (!l.startsWith('+')) continue; ln++;
  for (const [r, w, notInRecords] of PAT) { if (notInRecords && REC.test(file)) continue; const m = r.exec(l.slice(1)); if (m && okLine(file, l.slice(1))) { accepted++; continue; } if (m) P.push(`${file}:${ln} ${w}: ${m[0].slice(0, 14)}...`); } }
const ref = g('log', '-1', '--format=%an <%ae>', base).trim();
for (const x of g('log', '--format=%H%x1f%an <%ae>%x1f%cn <%ce>%x1f%B%x1e', `${base}..${head}`).split('\x1e').map(s => s.trim()).filter(Boolean)) { const [h, a, m, b] = x.split('\x1f'); const k = h.slice(0, 7);
  if (a !== ref || m !== ref) P.push(`${k}: author or committer differs from ${ref}`); if (/co-authored-by|claude-session|generated with|anthropic|claude\.ai|\u{1F916}/iu.test(b)) P.push(`${k}: AI line in the message`);
  if (/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/.test(b)) P.push(`${k}: message holds a commit id`); if (/R[456]-[A-Z]|OAP-/.test(b)) P.push(`${k}: message names a finding or task id`);
  if (b.trim().split('\n').length > 1) P.push(`${k}: message has more than one line`); for (const [r, w] of PAT) { const y = r.exec(b); if (y) P.push(`${k}: message has ${w}`); } }
const subj = g('log', '--format=%s', `${base}..${head}`).trim().split('\n').filter(Boolean); for (const s of new Set(subj)) if (subj.filter(x => x === s).length > 1) P.push(`subject used twice: ${s}`);
const files = g('ls-tree', '-r', '--name-only', head).split('\n').filter(Boolean); const low = new Map(); for (const f of files) { const k = f.toLowerCase(); if (low.has(k)) P.push(`case twin: ${f}`); low.set(k, f); if (/[<>:"|?*\\]|[ .]$|[ .]\/|(^|\/)(con|prn|aux|nul|com\d|lpt\d)(\.|\/|$)/i.test(f)) P.push(`bad Windows name: ${f}`); if (/(^|\/)(machine\.md|pc-profile\.json|\.claude\.json|auth\.json|\.env)$|\.bak-/.test(f)) P.push(`forbidden file: ${f}`); }
for (const l of g('ls-tree', '-r', head).split('\n').filter(Boolean)) if (!/^100(644|755)/.test(l)) P.push(`no plain file: ${l}`);
for (const f of g('diff', '--name-only', '--diff-filter=AM', `${base}..${head}`).split('\n').filter(Boolean)) { const b = execFileSync('git', ['-C', c, 'show', `${head}:${f}`], { maxBuffer: 1 << 28 }); if (b.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) P.push(`BOM: ${f}`); if (b.includes('\r\n')) P.push(`CRLF: ${f}`); if (/^(<{7}|>{7}|\|{7})( |$)/m.test(b.toString('utf8'))) P.push(`conflict marker: ${f}`); }
console.log(P.length ? P.join('\n') : `scan ok: ${subj.length} commits, ${accepted} accepted line(s)`); process.exit(P.length ? 1 : 0);
