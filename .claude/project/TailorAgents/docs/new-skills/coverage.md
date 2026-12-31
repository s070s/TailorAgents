# The request against the skills (OAP-SKILLS-FINAL, 2026-12-29)

An independent reviewer compared REQUEST.md line by line with the skill texts on `feat/skills`: no gap, 7 lines partly covered, 15 rules with two owners. All 22 were closed in one commit afterwards ("skills and rules: one owner per rule ...").

| Part | Covered by | Partly covered at first, closed by |
|---|---|---|
| 1 progress | progress-report: Steps 1-4, "What the figures mean" | - |
| 2 save and stop | usage-pacing-and-stable-stop: Wrap-up steps 1-8 | older merged branches are listed too and asked about once (step 6) |
| 3 branches | branch-merge: Overview, Evidence and choice, Plan, Merge, Land, Clean up, Report; `references/conflicts.md` | - |
| 4 maintainability | maintainable-code: Before, Existing code, New code, After; `references/principles.md` | the KISS line of the global rules names the skill, so ordinary work finds it |
| 5 system design | system-design: 1-8; `references/decisions.md`, `design-template.md`, `adr-template.md`; `capacity.mjs` | - |
| 6 technology choice | tech-stack-architect: 1-6; `references/areas.md`, `evaluation-template.md` | maturity and cohesion added; more sections for one new technology; the global rules name the skill for a new project or a major new technology |
| 7 performance | performance-engineering: 1-9; `references/topics.md`, `load-and-regression.md`; `compare.mjs` | - |
| 8 map | orient: Map 1-6; `map.mjs`, `assets/map-template.md` | - |
| 9 personas and rounds | audit: `references/rounds.md`; personas from persona-users and persona-roles; `/workflow` key `audit_rounds` (off) | "no issues left" counts low findings too; persona-users points repeated tests to the rounds |
| 10 open decisions | clarify-form: Collect, The form, Write back; `open-decisions.mjs` | - |
| 11 all kinds of tests | test-suite: 1-6; `references/levels.md`, `assets/uat-template.md`; `plan-check.mjs` | - |
| 12 teach me | teach-me: Steps 1-5, The answer, Any level, Pictures, Never cut | - |

One owner per rule after the check:

| Rule | Owner |
|---|---|
| When the stack is chosen (after the spec) | project-spec; project-init only notes it as open |
| Reporting what remains | the global rule, with an exception for a skill's own report step |
| A fault found by a new test is fixed | the global rule; test-suite only reports it when code changes are forbidden |
| Trial merge of a branch | git-history-ops |
| Audits after the fixes | audit: none without a number (owner, 2026-12-28) |
| Data and API lists | project-spec; system-design links to them |
| DESIGN.md, decision records, test plan, repo map | system-design, test-suite, orient; project-docs hands over |
| Push and clean-up on a stop request | usage-pacing-and-stable-stop: the request is the yes |
| "Clean up code" | maintainable-code; code-health lints |
| "Explain this project" | orient |
| Settling a merge conflict | branch-merge, `references/conflicts.md` |
| Which skills change files | `persona-check.mjs` |
| When a shared cache is justified | system-design, `references/decisions.md` |
| "Stop at a clean boundary" | usage-pacing-and-stable-stop |

Live try (Claude skills, fresh agents that saw only the descriptions and then the skill they chose):

| Batch | Right skill | Checks met | Misses caused by a text (fixed) |
|---|---|---|---|
| 1: progress, decisions, teach, branches, stop, map, audit, tests | 35 of 36 | 109 of 126 | 6 |
| 2: maintain, design, stack, performance | 15 of 16 | 47 of 57 | 2 |

Not checked: how Codex, Copilot and OpenCode choose among the skills; no live try was made there. The agents described their steps, they did not run the scripts; the scripts have their own tests.
