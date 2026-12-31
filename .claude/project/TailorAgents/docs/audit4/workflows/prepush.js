export const meta = { name: 'a4-prepush', description: 'Audit 4: read-only review of the whole unpublished change before the push', phases: [{ title: 'Review' }] }
const V = { type: 'object', required: ['status', 'verdict', 'note'], properties: { status: { enum: ['done', 'failed'] }, verdict: { enum: ['ok', 'changes'] }, note: { type: 'string' } } }
const W = '/home/user/a4/work'
const r = await parallel(args.slices.map(s => async () => {
  for (let i = 0; i < 2; i++) {
    const x = await agent(`Follow the brief ${W}/briefs/PREPUSH.md. Your slice is ${W}/prepush/${s.id}.diff, your result file ${W}/prepush/${s.id}.review.json. ${s.note || ''}`, { model: 'opus', effort: 'high', label: `review ${s.id}`, phase: 'Review', schema: V }).catch(() => null)
    if (x && x.status === 'done') return { id: s.id, ...x }
  }
  return { id: s.id, status: 'failed' }
}))
return r
