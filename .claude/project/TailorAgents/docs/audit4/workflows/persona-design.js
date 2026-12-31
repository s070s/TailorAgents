export const meta = {
  name: 'a4-persona-design',
  description: 'Persona skills: three drafts, three judges, one final design (outside both repos)',
  phases: [{ title: 'Draft' }, { title: 'Judge' }, { title: 'Final' }],
}
const O = { model: 'opus', effort: 'high' }
const S = { type: 'object', required: ['status', 'note'], properties: { status: { enum: ['done', 'failed'] }, note: { type: 'string' } } }
const D = '/home/user/a4/scratch/persona', B = 'Follow the brief /home/user/a4/work/briefs/PERSONA.md.'
const lenses = [['a', 'Trigger first: the skill loads when it should and only then; an owner\'s short request leads straight to the right output; few steps.'], ['b', 'Evidence first: personas are valid because the app\'s own material supports them; sources and "assumed" marks are easy to give and to check.'], ['c', 'Safety and hand-over first: the profiles work smoothly with the other skills, and no persona can cause harm, spam, false reviews or false authority.']]
async function go(p, o) { for (let i = 0; i < 2; i++) { const r = await agent(p, { ...O, ...o, schema: S }).catch(() => null); if (r && r.status === 'done') return r } return null }
const drafts = (await parallel(lenses.map(([k, l]) => () => go(`${B} Write one complete draft of both skills into ${D}/draft-${k}/. Your angle: ${l} Try the check script on sample profiles you write to ${D}/draft-${k}/sample/ (run it with /opt/node24/bin/node).`, { label: `draft ${k}`, phase: 'Draft' }).then(r => r && k)))).filter(Boolean)
if (drafts.length < 2) return { failed: 'fewer than two drafts' }
const J = [['use', 'You are the owner\'s agent: act out three real requests with each draft (a web shop, a command line tool, a game) and see where it stalls, misleads or bloats.'], ['spec', 'Check each draft line by line against PLAN.md section 17 and skill-authoring: missing, wrong, extra, too long.'], ['risk', 'Look for harm and falsehood: unsafe test steps, real people, fake reviews, false professional authority, wrong claims about other skills, script bugs (run it with bad input), Windows traps.']]
const judged = (await parallel(J.map(([k, l]) => () => go(`${B} You are a judge, you write no draft. Drafts: ${drafts.map(d => `${D}/draft-${d}`).join(', ')}. ${l} Write ${D}/judge-${k}.md: a score from 1 to 10 per draft and skill, the best parts to keep (file and heading), and every defect to fix with its place.`, { label: `judge ${k}`, phase: 'Judge' })))).filter(Boolean)
const f = await go(`${B} Write the final design of both skills into ${D}/final/. Read all drafts (${drafts.map(d => `${D}/draft-${d}`).join(', ')}) and judge files ${D}/judge-*.md. Start from the best draft, take over the best parts of the others, fix every defect the judges proved. Same names, same contract and same wording in both skills. Run the check script on good and bad samples. Finish with ${D}/final/NOTES.md.`, { label: 'final design', phase: 'Final' })
return { drafts, judges: judged.length, final: f }
