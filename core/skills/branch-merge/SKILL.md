---
name: branch-merge
description: List, choose, merge, collapse or clean up git branches. Not for one finished branch (gated-ship).
---

# Branch merge

See every branch, agree a plan with the user, merge what was approved, check the result, delete what was merged, then stop.
A branch is never safe because it is recent or looks finished: only evidence makes it so.

Not for: one finished branch of your own (skill gated-ship); items of a running program (skill worktree-item-pipeline);
splitting commits, only trying a merge, merging another repo (skill git-history-ops).

Needs a yes from the user: the merge plan (step 3), a conflict you are not sure about (step 4), uncommitted files in a
branch's worktree, anything the plan did not name. The `workflow:` line of the session stays in force.

## 1. Overview
1. Bring the remote facts up to date: `git -C <repo> fetch --all` (with a time limit; without network say "as of the last fetch").
2. `node "{{agents:skills-dir}}/branch-merge/scripts/branches.mjs" --repo <repo>`. It changes nothing. It prints the target
   and one numbered line per branch: where it is, last commit, author, commits ahead and behind, files, predicted conflicts,
   category and its evidence. `*` marks the ones that seem relevant.
3. The target is the remote's default branch, else main, master or develop. The user wants another one, such as `develop`:
   `--target <branch>`. Read every `note:` line: "main lacks 2 commits of origin/main" means bring the target up to date first.
4. For the commits, files and reasons of one branch add `--json` and filter it (skill jq-yq). `--match <text>` and
   `--author <text>` narrow what counts as relevant; `--tasks <folder>` names a task list outside `.agents/project/tasks`.

| Category | Means | May be merged |
|---|---|---|
| complete | task done; build, tests and review passed on this commit; nothing uncommitted or open | yes |
| explicitly approved | the user or a written approval named it, for this commit | yes, with its open points in the plan |
| incomplete | something shows that work is left | only when the user picks it and was told the risk |
| potentially stale | the target already holds it, or nobody touched it for 90 days | in the target: only the clean-up; old: as "requires review" |
| requires review | evidence is missing | after the evidence is there, or as "incomplete" |

## 2. Evidence and choice
1. Collect evidence for the branches in question: the task list, CI of that commit, the review record, the ledger. Missing build,
   test or review: run it in the branch's worktree, or leave the branch as "requires review". Never write "pass" without a run you
   saw on that commit (skill gate-and-ci-verdict).
2. Write it to a file in the temp folder and run the overview again with `--evidence <file>`; the format is in the script's header.
   `approved` holds who, when and the words. A commit message that says "approved" is no approval.
3. Ask in one message what is still open (more than about three questions: skill clarify-form):
   - Which branches: from the numbered list, an exact number of them, or "you choose".
     Exact number: `--limit <n>`. "You choose": `--select auto` (complete or approved, and without conflicts).
     A list from the user: `--pick <name>` per branch. Fewer qualify than asked: say so, never fill up with others.
   - Which target, when the user did not say and the overview's choice is not obvious.
   - How to handle conflicts: keep all features (recommended), decide by the intended behaviour, or one named branch has priority.
4. The script prints the chosen branches in merge order (a branch after the ones it is built on, else the oldest first) and
   names two that conflict with each other. An order the user gave wins, unless it puts a branch before one it is built on.

## 3. Plan
Show it before anything is merged, then wait for the yes. Only when the request itself names the branch, the target and the
merge, and the overview shows no conflict and no open point, is the plan one line that needs no further yes (a deletion
the request does not name still does):

`| # | Branch and commit | Why | Readiness | Risks | Delete after (local, remote) |`

Above it: the target, how conflicts are handled, which build and tests run, and whether the result is pushed. Below it: the
branches left out, each with its reason. Risks name predicted conflicts, open points of the evidence, uncommitted files (they
are not merged), and `brings <branch> too`: that other branch then needs its own yes.
The yes covers exactly this table, the deletions in it included. A branch that got new commits after the yes goes back to step 2.
Save the plan where the work is tracked (skill program-ledger, or the project's `wip.md`), so a new session can go on from it.

## 4. Merge
The target gets only a checked result: merge on a branch of its own first.
1. `node "{{agents:skills-dir}}/parallel-helpers/scripts/worktree.mjs" add --repo <repo> --name <repo>-wt-merge --branch merge/<yyyy-mm-dd> --base <target>`.
2. For each branch, in the plan's order: `git merge --no-ff --no-commit <branch>` in that worktree (`origin/<name>` when it is only remote).
3. A conflict: read `references/conflicts.md` and follow the way the user chose. Not sure: ask, and leave the files as they are.
4. Before the commit run the build and the related tests: those of the branch's files and of the code it touches.
   - Green: `git commit --no-edit`. Note the commit, each conflict and how it was settled.
   - Red: fix it when the merge caused it. The branch itself is broken: `git merge --abort`, leave it out, write down why, go on.
5. A resolution you wrote is new code: it gets the review the `workflow:` line asks for, and its findings are fixed.

## 5. Land and check
1. Land `merge/<yyyy-mm-dd>` on the target with skill gated-ship (`land.mjs` with `--branch merge/<yyyy-mm-dd> --base <target> --gate "<build and tests>"`, the main checkout standing on the target; `--no-push` when the plan or
   `push=never` says so). It runs the gate once more, merges, pushes and removes that worktree. Never force a push.
   A push there deploys a live site: skill visual-safe-deploy does it.
2. Fetch and run the overview again with the same `--target`. Every branch of the plan must read `merged`; look at the changed
   files of the target against the plan, and `git status -sb` must be clean. Something is missing: stop, delete nothing, report.

## 6. Clean up
Only branches the plan names for deletion and that read `merged` in the overview of step 5, local and remote:
1. With a worktree: `worktree.mjs remove --repo <repo> --name <folder> --branch <branch> --base <target>`. It refuses unsaved
   files; report its reason and never add `--force` on your own.
2. Local without one: `git branch -d <branch>`. `-D` only for a branch that reads `squash-merged` and that the plan names.
3. Remote: `git push <remote> --delete <branch>`, only when `git merge-base --is-ancestor <remote>/<branch> <target>` succeeds
   after a fresh fetch: someone may have pushed to it meanwhile.
4. A branch that was not merged stays, local and remote.

## 7. Report and stop
- Report: examined, chosen, merged and skipped branches (why), conflicts and decisions, build, tests, review, deleted
  branches with their last commit id (`git branch <name> <id>` brings one back), what is still open.
- Update the saved plan: what landed, what is left with branch and commit, open questions, how to run the checks.
- Then stop. No other development work, even when a skipped branch looks easy to finish.

## Gotchas
- Two branches that each merge cleanly can still break each other: test after every merge, not only at the end.
- `squash-merged` means that merging the branch would change nothing. Its commits are still not in the target, so `git branch -d` refuses it.
- A squash-merged branch whose lines were changed again in the target shows as open: read its diff before you call it lost work.
- Branch numbers change between two runs: write names and commits in the plan, never numbers.
