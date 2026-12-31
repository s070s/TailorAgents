# Handover w2-skrun-p3

## core/skills/session-closeout/SKILL.md, step 3 (the file is in the list of packet w2-skrun-p4, not of p3)

1. The bullet "SAFE-TO-REMOVE worktrees". Replace `(it refuses uncommitted work, a locked worktree,` with
   `(leave out --branch for a detached one; it refuses uncommitted work, git-ignored files that exist nowhere else, a locked worktree, one with another worktree inside,`
   Why: OAP-AUD4-W2-SKRUN-14 lets a clean detached worktree come out SAFE-TO-REMOVE, and OAP-AUD4-W2-SKRUN-12 added the two refusals.
2. The bullet "without those scripts". Replace `(no --force; a refusal means uncommitted work — report it)` with
   `(no --force; a refusal means uncommitted work — report it; it deletes git-ignored files without a word: read git -C <wt> status --porcelain --ignored first)`
   Why: plain git worktree remove has the gap that OAP-AUD4-W2-SKRUN-12 closed in worktree.mjs.

## core/skills/worktree-item-pipeline/references/recovery.md, table row 1 (in no list of this chain's packet)

Replace `--force` only with the user's OK for the listed dirty files` with `--force` only with the user's OK for the listed dirty and ignored files`.
Why: worktree.mjs remove now lists both, and --force deletes both.
