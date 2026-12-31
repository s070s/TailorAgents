export const meta = {
  name: 'a4-audit',
  description: 'Audit 4: one auditor per unit or sweep, then one verifier per auditor (read-only on the code)',
  phases: [{ title: 'Probe' }, { title: 'Audit' }, { title: 'Verify' }],
}
const O = { model: 'opus', effort: 'high' }
const S = { type: 'object', additionalProperties: false, required: ['status', 'counts', 'note'], properties: { status: { enum: ['done', 'failed'] }, counts: { type: 'string' }, note: { type: 'string' } } }
const W = '/home/user/a4/work'
let dead = 0, halted = false
const done = [], failed = []
async function run(prompt, label, phase) {
  for (let t = 0; t < 2; t++) {
    if (halted) return null
    const r = await agent(prompt, { ...O, label: t ? `${label} again` : label, phase, schema: S }).catch(() => null)
    if (r && r.status === 'done') { dead = 0; return r }
    if (!r) { dead++; if (dead >= 3) { halted = true; log('three dead agents in a row: halted') } }
  }
  return null
}
phase('Probe')
const p = await agent('Reply with the exact model id you run on, as your environment text states it. Do nothing else.', { ...O, label: 'model probe', phase: 'Probe', schema: { type: 'object', required: ['model'], properties: { model: { type: 'string' } } } })
if (!p || !/opus-5-6/.test(p.model)) return { halted: true, reason: `model probe: ${p && p.model}` }
await pipeline(args.units,
  async u => args.verifyOnly ? { status: 'done', counts: '', note: '' } : run(`${args.brief || `Follow the brief ${W}/briefs/BRIEF.md.`} Your unit is ${u}. ${args.note || ''}`, `audit ${u}`, 'Audit'),
  async (a, u) => {
    if (!a) { failed.push(`audit ${u}`); return null }
    const v = await run(`Follow the brief ${W}/briefs/VERIFY.md. Your unit is ${u}. ${args.verifyNote || ''}`, `verify ${u}`, 'Verify')
    if (!v) { failed.push(`verify ${u}`); return null }
    done.push(u); log(`${u}: ${v.counts}`); return true
  })
return { halted, model: p.model, done, failed }
