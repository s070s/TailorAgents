// handoff.mjs: writes (or rewrites) the audit 6 entry at the top of HANDOFF.md and row 3 of STATUS.md from landed.json, state.json and batches.json
import fs from 'node:fs'; const W = '@@WORK@@', P = '@@REPO@@/.claude/project/TailorAgents'; const rd = f => JSON.parse(fs.readFileSync(`${W}/${f}`, 'utf8'));
const L = rd('landed.json'), S = rd('state.json'), B = rd('batches.json'); const ids = Object.keys(L).sort(); const fixed = Object.values(S).filter(s => s.state === 'fixed').length; const total = Object.keys(B).length, open = Object.keys(B).filter(b => !L[b]);
const cnt = w => open.filter(b => b[0] === w).length;
const entry = `## 2027-01-02: audit 6, stopped after the first fix batches: ${ids.length} of ${total} batches landed on branch claude/brave-ride-lyec0d
- Round 1: 431 verified findings (7 High, 126 Medium, 298 Low). ${fixed} are fixed. Landed: ${ids.join(', ')}. Base commit: e0fc6a5. \`main\` is unchanged and no pull request is open.
- The owner stopped the run at a clean boundary. Everything open is a task: ${open.length} fix batches (High ${cnt('H')}, Medium ${cnt('M')}, Low ${cnt('L')}, owner-approved ${cnt('O')}), \`OAP-AUD6-FOLLOW\`, \`-EVAL\`, \`-R2\` (at most one more audit round), \`-CLOSE\`, and \`OAP-AUD6-WIN\` (12 findings that need Windows, and the checks listed in fixes.md).
- H03 (2 High findings in the guards) was not landed: open points after its third review. Its commits are kept as a patch, with the open points and a proposal: \`docs/audit6/work/fix/H03.open.md\`. Many later batches wait for it.
- Owner's answers to the 8 decisions: 1A 2A 3A 4A 5A 6A 7B 8A. Done: 7. The others are in batches M02 (1, 2), O01 (3 to 6) and L02 (8).
- To go on: \`docs/audit6/work/README.md\` (fill the placeholders, then \`tools/ready.mjs\` lists the batches that can start). Notes for a later audit: \`docs/AUDIT-HOWTO.md\`.
- Intended guard verdict changes, trade-offs, Windows checks and accepted check lines: \`docs/audit6/fixes.md\`. One to know: a search behind a credential command is refused more often, for example \`env | grep ROOT\`.
- Not checked here: anything that runs PowerShell, the installer, a live client, or the guard replay on the owner's transcripts.
- For the owner: add the private CV repo's name and its CV skill's name to \`<git dir>/info/private-names\`. Git history still holds them, one PC name and one CPU model.

`;
const hp = `${P}/HANDOFF.md`; let h = fs.readFileSync(hp, 'utf8'); h = h.replace(/## 2027-01-02: audit 6, stopped[\s\S]*?\n\n(?=## )/, ''); const i = h.indexOf('\n## ') + 1; if (i < 1) throw new Error('no entry'); fs.writeFileSync(hp, h.slice(0, i) + entry + h.slice(i));
const sp = `${P}/docs/audit6/STATUS.md`; let s = fs.readFileSync(sp, 'utf8'); const m = s.match(/\| 3 Fixes and improvements \|[^\n]*\n/); if (!m) throw new Error('row 3');
s = s.replace(m[0], `| 3 Fixes and improvements | stopped by the owner at a clean boundary: ${ids.length} of ${total} batches landed (${fixed} of 431 rows fixed): ${ids.join(', ')}. What landed, the intended guard verdict changes, the Windows checks and the accepted check lines are in \`fixes.md\`. Every open batch is a task \`OAP-AUD6-B-<id>\` (O01: the tasks \`OAP-AUD6-OWN-03\` to \`-06\`); the inputs to go on are in \`work/\` (\`work/README.md\`). |\n`); fs.writeFileSync(sp, s);
console.log(`landed ${ids.length}, open ${open.length}: ${open.join(' ')}`);
