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

A branch that reads `squash-merged`: merging it would change nothing, but its commits are not in the target, so
`git branch -d` refuses it. One whose lines were changed again in the target shows as open: read its diff before you call it lost work.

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
5. A local branch that lacks commits of its remote copy (the overview says so): with none of its own (+0), take
   `<remote>/<branch>`, else ask. The plan names that commit.

## 3. Plan
Show it before anything is merged, then wait for the yes. Only when the request itself names the branch, the target and the
merge, and the overview shows no conflict and no open point, is the plan one line that needs no further yes (a deletion
the request does not name still does):

`| # | Branch and commit | Why | Readiness | Risks | Delete after (local, remote) |`

Above it: the target, how conflicts are handled, which build and tests run, and whether the result is pushed. Below it: the
branches left out, each with its reason. Risks name predicted conflicts, open points of the evidence, uncommitted files (they
are not merged), and `brings <branch> too`: that other branch then needs its own yes.
The yes covers exactly this table, the deletions in it included. A branch that got new commits after the yes goes back to step 2.
Write names and commits in the plan, never numbers (they change between runs).
Save the plan where the work is tracked (skill program-ledger, or the project's `wip.md`), so a new session can go on from it.

## Steps 4-7: merge, land, clean up, report
After the yes (a clean-up-only job needs it too: its plan is the list of branches to delete, local and remote) -> `references/merge-and-clean-up.md`: "4. Merge", "5. Land and check",
"6. Clean up", "7. Report and stop". Never force a push. Delete only what the plan names and the overview reads as `merged` (or `squash-merged`, as "6. Clean up" says).
