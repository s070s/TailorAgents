# TailorAgents - specification pointer

The repo is its own specification: `README.md` (install on a new or existing PC, per client, what is verified), `.agents/project/DESIGN.md` (layout, isolation, guard design, accepted gaps), `AGENTS.md` (how to test and commit) and `docs/CLIENT-FACTS.md` (each client fact with its source and date probed). The repo's own `.agents/project/` also keeps its earlier build tasks (T0-T18, done).

## Layout in one paragraph
`core/` holds the rules text, every skill once, the guard hooks (`core/hooks/cc/`, Claude's hook protocol as the neutral protocol), `core/policy/shell-policy.json`, scripts (heavy, land, tasks, workflow, browser-gate) and the toolkit inventory. `clients/<claude|opencode|copilot|codex>/` hold each client's manifest, `client.json` (runtime data the hooks read), `phrases.json` (wording for the rules' named slots), client-only files (native config, adapters) and its `install.ps1`. `tools/render.mjs` renders core + client into a staging tree; `install.ps1 -Clients <list>` installs it into that client's own config folder; `sync.ps1 -Client <c>` pulls back native config only.

## Isolation
Every rendered tree names only its own config folder and temp folder (`%TEMP%\claude`, `opencode`, `copilot`, `codex`). The guards refuse commands, reads and edits that reach another client's folders (`foreign.js`, `client.json.foreignRoots`). Static, dynamic and process-scope tests in `tests/isolation/` enforce it.

## Open work
See `TASKS.md`. The audits are done and their files removed (git history, commit 2594715d): the first audit's item → finding map is `docs/audit/registry.md` there, each finding's file:line evidence and its verifier verdict `docs/audit/A<n>.md` (ids like `A1-03`). Line numbers date from 05d8872 and may have moved: find the code by symbol name.
