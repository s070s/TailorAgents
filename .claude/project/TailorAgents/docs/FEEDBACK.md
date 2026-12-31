# Agentic-work feedback (2026-11-17)

First seen in the site-engine session. The owner wants **holistic fixes that impact any kind of work** (any project, stack or task type) in all four clients' rules, skills, hooks and scripts, not a site-engine-specific patch. Each fix is phrased and tested as a general rule; the site-engine details are only examples.

1. Stale background shells (wait loops) outlive their agent and fire late notices. Partly done in F26 (pre-bash refuses unbounded background wait loops; rules say wait for the completion notice and stop leftover child processes by PID). Still to do: a SubagentStop/Stop hook kills an agent's background shells by PID tree; sweep lists long-lived loop shells under this client's PID.
2. A gate run (full check, e2e, any landing check) was lost to heavy.mjs exit 75 after 300 s. Fix: gates get queue priority or a longer wait; scoped runs yield; print the queue position.
3. Scoped tests miss tests that read changed files indirectly (golden/byte-identity, docs tests, fixtures). Fix (test-impact rule): for any changed file, also run every test that names or reads it (`rg -l <name> --glob '*.test.*'`) and the identity/golden tests of whatever is generated from it.
4. A test file outside the runner's globs never runs. Fix: a rule/brief line plus a check that every test file matches the runner's patterns.
5. A size/time budget at 99.99 % was found only at integration. Fix: warn above about 95 % of any budget; briefs that touch budgeted output run the budget check.
6. A new test step was not run before the gate; an assertion matched a bare token. Fix: run each new test at once (filter to it); assert exact expected strings.
7. Brief drift (nonexistent commands, wrong line numbers). Fix: briefs take commands from the project profile/CLAUDE.md and use symbol names as anchors.
8. Windows: `$HOME/...` under `MSYS_NO_PATHCONV=1` becomes `C:\c\Users` (skill text must say use `C:/Users/<user>/...`); the pre-bash redirect block is too broad (it blocked writes to a work folder outside any repo; it should block repo files only); prefer `run_in_background` over `&`; browser pane: `about:blank` is refused and closing the last tab closes the pane, so park on `data:,`.
9. The stop hook's "wip exists" / "uncommitted changes" checks fire every turn while background tasks or agents run (about 10 filler replies per session). Fix: skip those checks while this session has running background tasks or agents.
10. wip.md grew to 244 lines with 3-5 KB lines. Fix: enforce an in-place in-flight table, about 300 characters per entry, archive done rows.
11. The Write tool makes LF files in CRLF repos. Fix: PostToolUse normalizes new files to the repo's line endings (a neighbour's `git ls-files --eol`), or advise `.gitattributes`.

Speed (owner, 2026-11-18). Measured in the other session (190 h): reviews about 41 h (273 reviewer runs) plus fix and re-review rounds; heavy test runs 63 h in 4 days with 27 % failed runs; one 25-min full suite ran 19 times and one 4-min suite 101 times; subagents spent about 40 h in 2-min foreground polling loops; some background wait loops ran 14-43 h. The owner chose:

12. Reviews: one reviewer pass per task. The main session checks the fix round itself (tests plus its own diff check). A re-review runs only when a Critical or High finding was fixed, and at most once.
13. Tests: the full suite and e2e run once per landing, on the final commit. Before that, run only the tests the change affects (#3) and rerun only failed files. After a failure, read the log and fix the cause before running again; never rerun an unchanged tree. The implementer, the reviewer and the gate share one `--cache` pass, and a reviewer never reruns a suite already passed on the same commit.
14. Polling: pre-bash refuses sleep-based foreground wait loops on every client (`until`/`while`/`for` + `sleep`, `tail -f`); run the job in the background and wait for its notice, or make one bounded check.
15. Order: these come first inside OAP-FB-01, right after #9 and #1.

Keep: heavy.mjs `--cache` reuse across implementer and reviewer; an integration branch plus one full gate before one `--no-ff` merge; re-reviews on the fix diff plus the earlier findings only.
