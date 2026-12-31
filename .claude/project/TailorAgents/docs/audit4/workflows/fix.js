export const meta = { name: 'a4-fix', description: 'Audit 4 fixes: per chain one packet after the other: fix, review, fix round (local clones only)', phases: [{ title: 'Probe' }, { title: 'Fix' }, { title: 'Review' }, { title: 'Fix round' }] }
const O = { model: 'opus', effort: 'high' }, W = '/home/user/a4/work'
const S = { type: 'object', required: ['status', 'counts', 'note'], properties: { status: { enum: ['done', 'failed'] }, counts: { type: 'string' }, note: { type: 'string' } } }
const V = { type: 'object', required: ['status', 'verdict', 'note'], properties: { status: { enum: ['done', 'failed'] }, verdict: { enum: ['ok', 'changes'] }, note: { type: 'string' } } }
let dead = 0, halted = false
async function run(p, label, phase, schema = S) { for (let i = 0; i < 2; i++) { if (halted) return null; const r = await agent(i ? `${p} An earlier agent stopped in the middle: look at the clone's state first (git status, git log) and go on from there.` : p, { ...O, label: i ? `${label} again` : label, phase, schema }).catch(() => null); if (r && r.status === 'done') { dead = 0; return r } if (!r && ++dead >= 3) { halted = true; log('three dead agents in a row: halted') } } return null }
phase('Probe')
const p0 = await agent('Reply with the exact model id you run on, as your environment text states it. Do nothing else.', { ...O, label: 'model probe', phase: 'Probe', schema: { type: 'object', required: ['model'], properties: { model: { type: 'string' } } } })
if (!p0 || !/opus-5-6/.test(p0.model)) return { halted: true, reason: `model probe: ${p0 && p0.model}` }
const out = {}
await parallel(args.chains.map(c => async () => {
  for (const { id, two } of c.packets) {
    const o = (out[id] = { fix: null, reviews: [], open: false })
    const f = await run(`Follow the brief ${W}/briefs/FIX.md. Your packet file is ${W}/fix/${id}.packet.json. ${args.note || ''}`, `fix ${id}`, 'Fix')
    o.fix = f ? f.counts : 'failed'
    if (!f) { if (halted) return; continue }
    let who = two ? ['a', 'b'] : ['a']
    for (let round = 1; round <= 3; round++) {
      const rv = await parallel(who.map(k => () => run(`Follow the brief ${W}/briefs/REVIEW.md. Packet file ${W}/fix/${id}.packet.json, result file ${W}/fix/${id}.json. Your round name is r${round}${k} (review id ${id}.r${round}${k}). ${k === 'b' ? 'You are the second reviewer: look hardest at regressions, ordinary commands that would now be refused or let through, Windows behaviour, and the other clients.' : ''} ${round > 1 ? `Earlier rounds: ${W}/fix/${id}.r*.review.json; check that each must issue is solved and that the fix round broke nothing.` : ''} The packet's commits are those of the tasks in the result file (find them by subject line; other commits in the clone belong to other packets).`, `review ${id} r${round}${k}`, 'Review', V)))
      const bad = rv.map((r, i) => (r ? (r.verdict === 'changes' ? who[i] : null) : 'dead')).filter(Boolean)
      o.reviews.push(rv.map(r => (r ? r.verdict : 'dead')).join('/'))
      if (!bad.length) break
      if (round === 3 || halted) { o.open = true; break }
      const g = await run(`Follow the brief ${W}/briefs/FIX.md for a FIX ROUND of packet ${W}/fix/${id}.packet.json. Read the review files ${W}/fix/${id}.r${round}*.review.json. Solve every must issue at its cause, and each should issue that is right and small; if an issue is wrong, prove it in the result file. New commits with their own plain subject (amend nothing). A task that cannot be solved now: take its commits out with git revert, outcome not_fixed with the reason. Update ${W}/fix/${id}.json (add the new subjects to the commits of their task) and run the check script until ok.`, `fix round ${round} ${id}`, 'Fix round')
      if (!g) { o.open = true; break }
    }
    log(`${id}: ${o.fix}; reviews ${o.reviews.join(', ')}${o.open ? '; OPEN' : ''}`)
  }
}))
return { halted, packets: out }
