---
name: worktree-item-pipeline
description: Build several independent items (bugs, plan items) in parallel, each in its own git worktree.
---

# Worktree item pipeline

Per item: **implement** in an isolated worktree -> **adversarial review** (fresh reviewer, one review and at most one re-review) -> **integrate** (rebase, rebuild caches, run the right tests, locked merge, cleanup). Items stream independently: one item can merge while another is still in review. Main moves under every integrator, so the merge is optimistic: rebase and test outside a lock, move the pointer inside it, retry when main moved.

**Adapter:** `adapters/<project>.md` (main checkout, spec locator, hot-spot files, merge style, cache rebuild, test discovery). Test commands and the verdict rule come from `gate-and-ci-verdict/adapters/<project>.md`. Without adapters, discover both and write them into the project's own {{agents:project-profile}}, never into this skill's folder, before the first batch. A {{agents:project-profile}} found by walking up from the working directory (the profile used by parallel-helpers / gated-ship; it may sit above the repo, at the workspace root), when present, is a second source for the same facts: read it before asking.

Relation to `parallel-helpers`: that skill splits one job into helpers and the lead merges them in a fixed order at the end. Use this one when items arrive in batches over a long program, each needs its own adversarial review, and several integrators merge concurrently as soon as each item is approved.

## Batch sizing

- At most 3 items per workflow, at most 4 in flight overall, sized to CPU: agents per workflow <= cores - 2. On a 6-core machine ~16 concurrent test processes saturated the CPU and flakes rose (2026-10-07). Agents that build or test never exceed this PC's heavy-job slots (its machine profile) either: the lower limit wins, so with 2 slots, 2 items build and test at once and the others wait, review or merge.
- Items in flight touch **disjoint files**. Items sharing a hot-spot file (adapter list) are serialized: the later one starts after the earlier one merges ("Conflicts/waits" line in its spec).
- Commit shared prerequisites to main **before** fan-out: a worktree sees only committed state (5 agents stalled on an uncommitted helper, 2026-08-16).
- Multi-agent workflows need the user's opt-in; take a usage reading first (`usage-pacing-and-stable-stop`).

## Item brief (every agent prompt carries it)

Spec location (one block, not the whole plan) and "verify every claim against current code; report `stale`/`wrong` with evidence rather than build what is not broken"; batch-mates and the hot spots they share; items merged recently that touched the same area; **"start every shell command with `cd <worktree> &&`"** (a `cd` that applied only to a background job ran suites in the main checkout for an hour); **"run commands in the foreground and do not end your turn until `git status` is clean"** (subagents get no background notifications: two agents ended with 38 files uncommitted); "search gitignored folders with `rg -uu` (the {{agents:tool-grep}} tool and plain `rg` skip them; recursive `grep` is blocked)"; never edit the plan or ledger; never merge or push; commits carry no AI attribution (no `Co-Authored-By` or "Generated with" lines: the {{agents:instruction-file}} Git rule).

## Stages

**Implement** (isolated worktree). A subagent tool that does not create the worktree starts the agent in the main checkout: then the coordinator runs `node "{{agents:skills-dir}}/parallel-helpers/scripts/worktree.mjs" add --repo <MAIN> --name <wt> --branch <br>` before each launch (`--node-modules` per the adapter) and gives path and branch in the brief. The implementer first runs `cd <wt> && git rev-parse --git-dir`: `.git` means the main checkout, so it stops with `blocked`. Then: report branch and path; `git merge --ff-only main` first (worktrees can be created from a stale commit) and verify `HEAD == main`; rebuild caches; write the regression test first and record the red run (real producer into real consumer: see `wired-one-end-hunter`); fix at the root; green in every mode; run every test that references a changed file or class; atomic commits with explicit `git add` paths. Return a structured report: branch, path, status `done|stale|wrong|blocked`, commits, red runs, green runs, tests to rerun, deviations, open concerns, and the **evidence table** (one row per requirement and acceptance criterion: claim | evidence | measured or predicted) with a "Not verified" list. A claim with no evidence is verified before the report or listed there: an untested central claim failed a whole review round (2026-11-10).

Every agent call {{agents:worktree-item-pipeline-1}}): implement and fix {{agents:worktree-item-pipeline-2}}.

**Review** (fresh agent, no edits, no commits; the coordinator pastes the implementer's evidence table into the review brief, since a reviewer cannot see the implementer's reply): check the evidence table first (a row per requirement, each citation really shows its claim), then read `git diff main...HEAD` and the spec; hunt for masked symptoms and missed sibling sites, unmet requirements, one-ended wiring, caller regressions, lifecycle/order bugs, tests that would pass without the fix, missing red evidence, new warnings, duplication, staged machine-local files, missing docs. It runs only the tests the implementer did not pass on this commit, through `heavy.mjs --cache` (a pass of the same commit is reprinted, not rerun). The one review reads everything and reports every finding at once. Approve unless a blocker or major remains; minors alone are an approval whose minors the integrator fixes first, together with any late problem the approval lists, every severity. Not approved -> one fix round in the same worktree (new commits, no history rewrite, final run through `heavy.mjs --cache`) covering every finding of every severity; the coordinator checks it (the affected tests, its own diff check). A re-review of the earlier findings and the fix diff only runs when a blocker or major was fixed, at most once (a late problem in untouched code blocks only as a blocker; narrow fixes: the {{agents:instruction-file}} Agents rule on fresh vs resumed agents); a non-approval there stops the item as `not_approved`. A reviewer that died leaves `review_failed` (review again), an integrator that died `integrate_failed` (check first whether main already holds the branch), a fix round that did not finish the fix agent's status. That is usually a design fork: decide it (D-row) and relaunch with one more fix round.

**Integrate** (one agent per approved item; full protocol in `references/integrator-protocol.md`):
1. First fix the review's problem list (new commits, rerun the tests they touch); then clean `git status`; `git rebase main`; resolve conflicts keeping **both** intents. Same behaviour implemented twice -> keep one. Doc conflicts: keep both, renumber, fix counts once at the end. Generated files (translations, lockfiles, caches; the task list `TASKS.md` and `tasks/index.json`: `tasks.mjs build`): regenerate, never hand-merge. A genuine design collision -> `git rebase --abort`, status `needs_owner`.
2. Rebuild caches **before** any test (a rebase brings new classes; stale caches made debug-mode tests hang to their timeout).
3. Tests: NEW (added by the branch) in every mode + TOUCHED (any test mentioning a changed file or class) + the implementer's list.
4. A red test: rerun it alone 3 times. All green, and the branch changes neither the test nor code it covers = load flake (record). A test that main does not have is not run there: 10 runs on the branch when the 3 reruns were green, any red alone = regression, all green = load flake (record). Any other test: run it on main in a detached worktree and on the branch, 10 times each unless all 3 reruns were red: red on main too (the test itself ran and failed there) = pre-existing (record, do not fix); red only on the branch, a red rerun included = regression: fix at the root, new commit; green on both and in all 3 reruns = load flake (record). Never weaken an assertion.
5. Merge only via `scripts/merge_item.sh` (exit 0 merged; 12 main moved -> rebase, rebuild, rerun NEW + tests touched by the new main commits, retry; 11 branch or base missing -> no retry, report it; 10 not a fast-forward, or MERGE_RACE (the no-ff merge landed but main had moved under it: check main by hand, do not retry); 13 machine-local hunk failed to re-apply; 14 LOCK_TIMEOUT: the merge lock stayed held, the printed line names its holder: check that holder, wait, retry, never delete a lock whose pid lives).
6. After a verified merge (`git log main` shows the tip), as a separate command: `cd <MAIN> && node "{{agents:skills-dir}}/parallel-helpers/scripts/worktree.mjs" remove --repo <MAIN> --name <wt> --branch <br>` (unlinks junctions first, prunes, deletes only a merged branch; no `--force`: if it refuses, report its reason). Not with git's own commands: it is not proven that they leave the target of a junction alone, and the branch delete is a question that a subagent cannot answer. **Never chain the clean-up after a merge that can fail**: a branch was lost that way (recovered with `git fsck --lost-found`; unreachable commits survive until gc, ~2 weeks).

## Coordinator duties

- After each merge, run the **union of tests touched by every item merged since the last gate**: branches that pass alone break together (one item removed a function another item still called, 2026-10-07; five such fix commits in the F&C program).
- Re-verify self-reports: `git log --oneline main`, rerun the item's new test on merged main. Agent reports are data, not truth.
- Record each result in the ledger (SHAs, rounds, flakes, decisions, follow-ups). {{agents:worktree-item-pipeline-4}}
- Run gates in a detached worktree, never in the main checkout (`gate-and-ci-verdict`).

## Tools

Script paths: `{{agents:skills-dir}}/worktree-item-pipeline/scripts/<file>`. {{agents:posix-script}} `merge_item.sh` takes seconds and needs no heavy slot; `par_run.sh` runs tests, so start it through `heavy.mjs` (no `--cache`): `node "{{agents:config-dir-home}}/scripts/heavy.mjs" -- bash "{{agents:skills-dir}}/worktree-item-pipeline/scripts/par_run.sh" <worktree> <P> <outfile> '<template>' <keys>`.

| File | Use |
|---|---|
| `scripts/merge_item.sh` | locked, optimistic merge of one rebased branch into the main checkout (env `MAIN`, `LOCAL_FILES`, `MERGE_STYLE=ff|no-ff`, `MERGE_MESSAGE` = the no-ff commit message; `LOCAL_FILES` is newline-separated, one path per line, names with spaces are fine, and a space-separated list is read as one path) |
| `scripts/lock.sh` | sourced by both scripts: the lock folder records its holder's pid and start time; a lock is taken over when that pid is gone (or by age), a waiter says who holds it every 30 s, and gives up after `MERGE_LOCK_WAIT` / `PAR_LOCK_WAIT` seconds (`merge_item.sh` exit 14, `par_run.sh` line `rc=75`) |
| `scripts/par_run.sh` | run N test commands in parallel in a worktree with per-test locks; refuses the main checkout, and a separate clone (exit 2; `PAR_ALLOW_MAIN=1` overrides); `{}` is replaced by the key as one quoted argument (write `{}` without quotes), and log and lock names carry a checksum of the key; exit 0 only when every key is green, 1 when one is red or has no result (`rc=missing`) |
| {{agents:worktree-item-pipeline-3}} |
| `references/integrator-protocol.md` | the integrator's full steps and report schema |
| `references/recovery.md` | broken/stale/locked worktrees, lost branches, uncommitted agent work, orphan processes, journals |

## Common mistakes

| Mistake | Fix |
|---|---|
| Tests run before rebase | rebase, rebuild caches, then test |
| "Each branch was green" | union of touched tests after each merge |
| Merge inside a long-held lock | lock only the pointer move; tests outside |
| Trusting "done" | re-run the new test on merged main |
| Reviewer that only reads the diff | the reviewer runs the tests the implementer did not pass on this commit (`heavy.mjs --cache`); say so whenever you describe or launch the pipeline |
| Asking "go?" after the user said to run it | an explicit request to run the batch is the opt-in; take the usage reading and launch |
| Hand-merged generated file | regenerate |
| Clean-up chained after the merge | separate step after verifying the merge |

Outside an item: choosing, merging or collapsing branches: skill `branch-merge`; trial merges and merging another repo: skill `git-history-ops`.
