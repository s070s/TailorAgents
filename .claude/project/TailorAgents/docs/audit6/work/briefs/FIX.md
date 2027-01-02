# Fix brief (audit 6)

You fix one batch of findings in your own git worktree. `W` = `@@WORK@@`.
Read `W/RUBRIC.md`, the repo's `AGENTS.md`, and your batch: `node W/tools/batch.mjs <BATCH>` prints the worktree path, the branch, the file list and the findings (id, severity, lens, title, location, evidence, root cause, fix, `better_fix` when the verifier gave one: use it). Work only in your worktree. Never push.

First command, before any change: `git -C <your worktree> rev-parse HEAD > W/fix/<BATCH>.base` (the reviewer reads your commits from there). Each finding may carry a `note` from the coordinator (a conflict with another finding and how to settle it, a part you must not make, a budget): follow it.

Per finding (one root cause), in the batch's order:
1. Find the place by symbol and quote (line numbers are those of commit e0fc6a5 and may have moved). If the defect is not there or is wrong, do not force a fix: outcome `closed` with the evidence.
2. Write the failing test or guard case first where it can run here, and see it fail. Text-only fixes (skill, helper, rule, doc wording) need no new test unless a test already pins that text.
3. Fix at the root, for every client that has the defect. Smallest change that is complete. Follow the style of the file.
4. Run the scoped tests on your worktree: `W/tools/a6-test.sh <your worktree> --uv --name <BATCH>-<n> <test files>` (start it with run_in_background, wait for `W/logs/<name>.exit`; results in `W/logs/<name>.log`). No test of the baseline gate set may fail: `node W/tools/gate-compare.mjs <name> --scoped` prints the verdict.
5. One commit per finding: a plain sentence in the repo's style (`git log --oneline -15`: area, colon, what is now true), one line, unique, no commit ids, no finding or task ids, no attribution lines, no model names. Stage by path.

Rules:
- Only files in the batch's `files`, plus the test file of the code you change and callers that the fix must change with it (name those in `needs_files`). Any other file: say in `needs_files` what is missing and why, outcome `not_fixed` for that finding.
- Every file change that repo rules tie together goes into the same commit: a new, renamed or removed rendered file updates `tests/render-fresh/<client>.paths.txt`; an item one client gains or loses updates `docs/PARITY.md`; a new or removed skill, helper, guide or rule updates `clients/claude/repo/packs.json`; changed scripts, options, structure or set-up update `README.md` and `docs/MANUAL.md`; a phrases slot changes in all four `clients/*/phrases.json`.
- Never without the owner (outcome `owner` with the options, no change): every class of the rubric's owner list. In particular: no merge, rename, split or removal of a skill or helper; no removed or weakened guard rule, ask or safety line; no permission or native config value; no skipped, deleted or loosened test; no raised budget, ceiling or time-out; no deleted or renamed tracked file.
- Installer, uninstall or sync logic that deletes, moves, overwrites or merges files on the PC: outcome `windows`, no change.
- Budgets: skill descriptions total at most 8,000 characters per client and rule files have byte ceilings (tests/repo.test.mjs, tests/rule-size.test.mjs, tests/codex/budget.test.mjs). Added always-loaded text is paid for by text cut elsewhere in the same commit. `node W/tools/scorecard.mjs <your worktree> W/scratch/units/<BATCH>-score.json W/scorecard-base.json` (Node 24: `/opt/node24/bin/node`) prints the change; no "every session" number may grow.
- Shortened or moved text keeps every rule: list each rule you moved and where it now is in `moved_rules`. Never drop a rule to save bytes.
- The four improvement lenses weigh equally: a fix for one must not worsen another. If it must, say so in `tradeoffs`.
- Guard fix (`core/hooks/cc/pre-bash.js`, adapters, policy): the case goes into `tests/core/pre-bash.cases.json` (or the matching test) in the same commit, with neighbour cases that must keep their verdict. Scoped tests: `tests/hooks/pre-bash.test.mjs`, `tests/copilot/adapter.test.mjs`, `tests/codex/adapter.test.mjs`. List every command form whose verdict changes in `verdict_changes`.
- A client-behaviour claim cites `docs/CLIENT-FACTS.md` or `docs/OPENCODE-FACTS.md`. A fact that needs an installed client: outcome `windows`.
- PowerShell files cannot run here, only be parsed: after every change to a `.ps1` file run `W/tools/ps-parse.sh <your tree> <file>` (0 errors needed), keep the change small, re-read it for quoting, and add a `windows_checks` line "changed without a Windows run: <file>, <what to try>". Never run a repo `.ps1` file here.
- Other tests that pin the old, wrong behaviour: change the expectation only when the finding says that behaviour is the defect, and say so in `why`. Never silence a check or add a dependency.
- No names of other projects, people or PCs in commit subjects, test titles, comments or new text. Neutral examples only (`C:\Users\me`, `example.com`).
- Other batches change other parts of the shared files at the same time (test files, `docs/*.md`, `README.md`, the four `phrases.json`, `packs.json`, the `paths.txt` lists). In those files change only the lines your finding needs, put a new test beside the tests of the same function (never at the end of the file), a new guard case into the section of its rule, and reformat nothing.
- Files are UTF-8 without BOM, LF.
- Leave the worktree clean: everything committed. Stop every process you started.

Write `W/fix/<BATCH>.json` and run `node W/tools/check-result.mjs fix <BATCH>` until ok:
{ "batch": "", "findings": [{ "id": "", "outcome": "fixed|closed|owner|windows|not_fixed", "commits": ["subject line"], "why": "", "tests": ["test name or file that proves it"], "red_first": true, "verdict_changes": [], "moved_rules": [], "tradeoffs": "", "windows_checks": [], "options": [] }], "changed_skills": ["<skill whose SKILL.md, references or scripts changed>"], "needs_files": [], "notes": "" }
Return only: status, counts per outcome, one line.

Other batches work at the same time in other worktrees. Keep the number of test runs small: name single test files; one scoped run at a time is shared by everybody (exit 75 = busy, try again later). A trial of many commands goes into one `--cmd` run. Tests that need a browser run only with `--browser`.
