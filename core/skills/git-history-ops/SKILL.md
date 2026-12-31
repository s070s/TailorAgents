---
name: git-history-ops
description: Split staged changes, trial-merge a branch or repo, merge repos. Not for merging branches (branch-merge).
---

# Git history ops

Reshape history without prompts. Needs git 2.38 or later (`git --version`).

Not for: everyday low-output commands (skill git-gh); choosing, merging, collapsing or deleting branches (skill branch-merge); parallel item merges with review and a merge lock (skill worktree-item-pipeline).

## Rules for every mode
1. Backup first: `git branch backup/<yyyy-mm-dd>-<what> HEAD` (a tag does for a detached HEAD), then print the way back (using it is ask-first; both keep uncommitted edits): after a split `git reset --soft backup/<...>` (undoes the commits and stages their changes again; hunks not committed yet stay in the work tree and in the saved `all.patch`), after a merge `git reset --keep backup/<...>` (refuses and changes nothing when a file the merge changed has local edits: report that). Check with `git rev-parse --verify backup/<...>`; keep it until the owner says it can go.
2. Clean state: `git status -sb` shows no unrelated changes, no merge or rebase in progress. Never stash, reset, `checkout --` or clean changes this session did not make.
3. Ask first (global rules): force push, reset, branch delete, rewriting pushed commits (`git branch -r --contains <sha>` lists remotes that have it), merging into main, a shared or another person's branch. Say what and why, wait for the answer. The modes below only add commits or merges on the branch the owner named.
4. Non-interactive only: no `git add -p`, `-i`, `rebase -i` (they hang an agent), no editor (`-m`, `--no-edit`). Names with spaces or non-ASCII letters: quote every path, use `-c core.quotePath=false` to read them. Never `git archive | tar` on Windows.

## Split staged changes into commits
To split a staged change (by hunk with `scripts/split-staged.mjs`, or by whole files), read `references/split-staged.md`.

## Trial merge (no change to files or index)
- A branch: `git merge-tree --write-tree --name-only <target> <branch>`. Exit 0 = clean (first line is the result tree), exit 1 = conflicts: the lines after the tree id, up to the blank line, are the conflicted files. Report them; nothing in the work tree moved.
- Another repo: `git remote add trial-<name> <path-or-url>`, `git fetch --no-tags trial-<name>`, `git merge-tree --write-tree --name-only --allow-unrelated-histories HEAD trial-<name>/<branch>`, then `git remote remove trial-<name>`. If the repo will go under a subfolder, the only clash is an existing folder of that name: `git ls-tree -d HEAD <folder>`.

## Merge another repo (with its history)
1. Back up (rule 1), clean state, run the trial merge above and read its file list.
2. Add the remote and fetch as in the trial (name it after the repo, not `trial-`).
3. At the repo root:
   - Same folder level: `git merge --no-commit --no-ff --allow-unrelated-histories <remote>/<branch>`.
   - Under a subfolder: `git merge -s ours --no-commit --allow-unrelated-histories <remote>/<branch>`, then `git read-tree --prefix=<folder>/ -u <remote>/<branch>` (`<folder>` must be new: `git ls-tree -d HEAD <folder>` prints nothing. read-tree stops only on a path both sides have, else it mixes their files). Later merges from that remote use `-X subtree=<folder>`.
4. Conflicts: `git diff --name-only --diff-filter=U`; resolve each as `references/conflicts.md` of skill branch-merge says, keeping both intents, then `git add <file>`.
5. Build and test while the merge is open (`git merge --abort` returns to the backup state if it cannot be fixed). Only then `git commit -m "<one sentence>"`. `git remote remove <remote>` when the owner does not want it kept.
