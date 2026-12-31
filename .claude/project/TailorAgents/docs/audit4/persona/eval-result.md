# Blind trials of the persona skills: result

Sources: `judge-1.md`, `judge-2.md`. Fix commit in the clone `/home/user/a4/wt/chains/persona`: 71cfc05, "skills: persona skills say the public folder in passing, and persona-roles names the sign of every role instead of stretching one" (texts only; the script had no fault).

## Passes and failures (as judged, before the fix)
| Skill | Cases | Expectations passed | Failed |
|---|---|---|---|
| persona-users | u1, u2, u3, u7, u9, u13 | 27 of 29 | u1 no. 2, u2 no. 2 |
| persona-roles | r2, r3, r4, r7, r8, r10, r11 | 26 of 29 | r2 no. 2, r7 no. 1, r7 no. 2 |
| Trigger check (both) | 24 requests | 22 of 24; all 16 persona requests right | 3 and 15 (another skill was named, no persona skill involved) |

In r7 no. 3 (counted as passed) the yes for more than 6 at once was not shown, because no run was ordered.

## What was done
| Failure | Cause | Done |
|---|---|---|
| u1 no. 2: asked for a folder although `.agents/project/` is there | skill text | Both SKILL.md, step 1 Folder: with `.agents/project/` the word about public profiles is a notice, not a question |
| r7 no. 1 and 2: nine "different professions", two of them on stretched signs | skill text | persona-roles SKILL.md step 3: name each role's sign and its place, a stretched sign is none. Step 5: a role with a question that doubts its sign is replaced. `references/roles.md`: a usage line alone (UX) and a manifest alone (release) are no sign |
| u2 no. 2, r2 no. 2: `personas/` recommended, not `docs/personas/` | the expectation contradicts the skill | Not changed, see Open |
| Trigger 3 and 15 | the answer key | Not changed: no skill text is at fault |

**Not tried again:** no fresh agent ran u1 or r7 with the new text. That the fixes work is not shown yet.

## Tests
- Scoped tests of PLAN.md section 17 item 11, all seven files: 287 of 287 pass (`logs/persona-final-1.*`), run on the content that was then committed.
- Descriptions were not touched. Totals: claude and copilot 7,579, opencode and codex 7,837 (limit: under 7,850).

## Open
1. u2 no. 2 and r2 no. 2 still fail. The skills say: when `docs/` is published, offer `personas/` in the repo root. The expectations in both `evals/evals.json` (case 2) want `docs/personas/` as the default. Both judges advise to change the expectations. Not done here, because this step covers skill text and script only, and skill-authoring says to fix the skill, not the assertion. Proposed text: "Asks once for the folder, says that docs/personas/ would be public because docs/ is published, and offers personas/ in the repo root instead".
2. u1 no. 2, r7 no. 1 and r7 no. 2: run again with fresh agents.
3. Owner's decision, no failed expectation: in u3 the request was "test the app", and the agent also changed the app in two commits, product decisions included. In u7 the same kind of request led to tasks only. The global rule says that every issue found is fixed in the session; judge 1 wants persona-users to say that a test changes nothing. That would set the owner's general rule aside, so it was not written in. a) A test or review only reports. b) Faults are fixed at once.
4. Improvements the judges name without a failure, not done:
   - report faults seen while reading;
   - collect usage facts, not only user groups;
   - no turn of phrase from research quotes, and the heading of a trait counts too;
   - correct line numbers in profiles after a change to the app;
   - a clearer script message when a quote holds quote signs;
   - a role named under Work must be in the folder, and reasons under Conflicts need a check.
5. Owner's decision: may the security role try a way in on the local build? Today security-audit "tries no way in", so the two worst findings of r3 were read, not tried.
