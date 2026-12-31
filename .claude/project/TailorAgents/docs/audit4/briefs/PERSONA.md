# Persona skills brief

Two new TailorAgents skills: `persona-users` and `persona-roles`. The binding specification is section 17 of `/home/user/a4/work/PLAN.md` (items 3 to 10). Owner's words: "One that creates n profiles/personas of valid end users for an app so that they can review and live test the app; one that creates n profiles/personas of professional roles related to this app so that they can work, review, suggest for the application"; "I plan to use them with other skills".

Read first, in `/home/user/a4/wt/audit` (read-only): `AGENTS.md`, `core/skills/skill-authoring/SKILL.md`, two or three small skills with scripts and evals as style models (`core/skills/tdd`, `core/skills/source-verified-research`, `core/skills/project-docs`), the skills named in the two tables (their descriptions and safety rules), `core/project/README.md`. Slots like `{{agents:...}}` are filled per client; use only slots that exist in all four `clients/*/phrases.json`.
Limits of `/home/user/a4/work/RUBRIC.md` apply. Plain words; no model names; neutral examples.

A complete draft holds, below the given folder:
- `persona-users/SKILL.md`, `persona-users/assets/`, `persona-users/references/`, `persona-users/evals/evals.json`, `persona-users/scripts/persona-check.mjs` (Node 24, no packages, Windows and Linux paths, CRLF safe)
- `persona-roles/SKILL.md`, `persona-roles/assets/`, `persona-roles/references/`, `persona-roles/evals/evals.json`
- `persona-skills.test.mjs` (goes to tests/skills/, uses tests/support/rendered-clients.mjs)
- `NOTES.md`: the two descriptions with their lengths, choices made, open doubts.
How `persona-roles` finds the shared script on every client is part of the design: check how existing skills call a script of another skill.
Descriptions: short (aim at 130 characters or less each), with the trigger words an owner would type and a "Not for" pointer; the description budget is nearly full.
A SKILL.md is read by an agent mid-task: short, ordered steps, no filler. Put templates and long tables in assets and references, loaded only when needed.

Do not use `a4-test.sh` in this phase (a baseline run holds its lock). Write only below `/home/user/a4/scratch/persona/`. Run no `git push`, `gh`, install, uninstall or sync script. No credit to any AI tool in any file.

# Repo steps (after the design)
Clone: `/home/user/a4/wt/chains/persona` (yours alone; push is disabled; a commit hook refuses AI lines). Final design: `/home/user/a4/scratch/persona/final/` with `NOTES.md`. Read the clone's `AGENTS.md` (commit rules, budgets) and `PLAN.md` section 17, items 1, 2 and 11, and section 9 items 2 to 4. The rule above "do not use a4-test.sh" no longer holds: test only through `/home/user/a4/work/tools/a4-test.sh /home/user/a4/wt/chains/persona --name <id> <files>` (start it in the background, wait for `/home/user/a4/logs/<id>.exit`, 75 = busy, try again). `tests/hooks/**` is not needed here.
Decisions of the coordinator: both skills land in ONE commit, after the budget commit. A persona does not run a command line tool by itself (NOTES decision): keep the design.
Failing tests: compare with `/home/user/a4/work/baseline.json` (`fail` = fails here already at the base, not yours).
