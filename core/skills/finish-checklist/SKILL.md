---
name: finish-checklist
description: "Final checks before reporting: lint, build, scoped tests, live-check, commit. Use at the end of every task."
---

"Tests" = {{agents:finish-checklist-1}} it before running tests.
Finish in this order (keys: the `workflow:` line):

1. Re-read the original request and confirm every part is done.
2. `docs=on` (default): README and docs updated in the same change; `off`: only those the task names.
3. The checks that cover what changed, scaled to the change (text or docs only → formatter, and the tests that name or read the changed files; one module → build and its tests; runtime behavior → live-check), all run in this session: formatter/linter `--fix` on changed files, build, tests written as `tests` says and run as `test_each_task` says (Tests), live-check when runtime behavior changed (web: Playwright MCP{{agents:finish-checklist-2}}; Lighthouse only when I ask or the task is page performance; desktop: terminator MCP). Fix new errors/warnings (compiler, debugger, output, node/config). Every issue found during the work (caused by it or not) is fixed and re-checked, so the report has no issues or follow-up list.
4. The review as `review` says, done and its findings fixed (`off`: none; `self`: your own diff; `sized`: `node "{{agents:config-dir-home}}/scripts/workflow.mjs" review-kind --config-dir "{{agents:config-dir-home}}"` names self or agent; `agent`/`strict`: the `reviewer`). After commits with `review_at=end` or `flow=batch` it covers the whole range: `review-kind … --base <commit before the first task>`, since without `--base` only uncommitted changes count. With `review_at=push` it is step 8's.
5. Commit as `commit` says (Git; `ask`: ask first; `off`: leave it uncommitted). `test_gate=commit`: the whole suite passes before it (with `commit=off`: once here).
6. The audits of `audit_rounds` (`off` or not in the `workflow:` line: no audit starts, otherwise, when the task changed files: skill audit, section "Audits that start by themselves" of its `references/rounds.md`, now, before the report); their fixes are committed as step 5 says.
7. `test_end=on`, after the last task: one run on the final tree, after the last commit, as `test_scope` says.
8. Push (skill gated-ship) as `push` says (`auto`: a normal push of the current branch to its upstream, but force, main or a shared branch stays ask-first; `ask`: after my yes; `never`: none). Before it, once here also with `push=never`: the push review (`review_push`; `review_at=push`: `--base "$(git merge-base HEAD <upstream>)"`; `review=off`: none), its findings fixed and committed as step 5 says, then `test_gate=push` (the whole suite on that exact tree). A fix after step 7 → commit, then step 7 again.
9. Stop every process this session started (servers, watchers, test runners, browsers).
10. Delete the `wip` memory, then report.

Done/passed means this session's tool output showed it (a `heavy.mjs --cache` hit names the tree and time of the pass it reprints: it counts as run; report it as cached); a check you could not run → name it and why, never report it as passed.
