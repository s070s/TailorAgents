# Merge, land, clean up, report

Steps 1-3 (overview, choice, plan and the user's yes) are in `SKILL.md`.

## 4. Merge
The target gets only a checked result: merge on a branch of its own first.
1. `node "{{agents:skills-dir}}/parallel-helpers/scripts/worktree.mjs" add --repo <repo> --name <repo>-wt-merge --branch merge/<yyyy-mm-dd> --base <target>`, adding `--node-modules copy` when `<repo>/node_modules` exists; else install the dependencies there as the project's docs or profile say. Then run the build and the related tests once, before the first merge: red here is the target's own state, not a branch's.
2. For each branch, in the plan's order: `git merge --no-ff --no-commit <branch>` in that worktree, for the branch and commit the plan names (`origin/<name>` when it is only remote).
3. A conflict: read `references/conflicts.md` and follow the way the user chose. Not sure: ask, and leave the files as they are.
4. Before each commit run the build and the related tests: those of the branch's files and of the code it touches. (Two
   branches that each merge cleanly can still break each other, so test after every merge.)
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
Only branches the plan names for deletion and that read `merged` (or `squash-merged` where a step says so) in the overview
of step 5, local and remote:
1. With a worktree: `worktree.mjs remove --repo <repo> --name <folder> --branch <branch> --base <target>`. It refuses unsaved
   files; report its reason and never add `--force` on your own.
2. Local without one: `git branch -d <branch>`. `-D` only for a branch that reads `squash-merged` and that the plan names.
3. Remote: `git push <remote> --delete <branch>`, only when `git merge-base --is-ancestor <remote>/<branch> <remote>/<target>`
   succeeds after a fresh fetch: someone may have pushed to it meanwhile. Target not pushed: the remote branches stay.
4. A branch that was not merged stays, local and remote.

## 7. Report and stop
- Report: examined, chosen, merged and skipped branches (why), conflicts and decisions, build, tests, review, deleted
  branches with their last commit id (`git branch <name> <id>` brings one back), what is still open.
- A squash-merged remote branch stays (the check of step 6 fails): name it with `git push <remote> --delete <branch>`.
- Update the saved plan: what landed, what is left with branch and commit, open questions, how to run the checks.
- Then stop. No other development work, even when a skipped branch looks easy to finish.
