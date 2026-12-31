# Handover w3-scripts-p3

`.agents/project/DESIGN.md`, the line that starts "- `land.mjs` lock, done in T8:". Before "Test: `tests/scripts/land.test.mjs`" add:

> `merge_item.sh` (worktree-item-pipeline) keeps its own `merge_item.lock` beside it: each script takes its own lock, then looks at the other's and gives its own back while that one is held, never taking the other's over. A Git Bash pid means nothing to Node, so `lock.sh` writes the Windows pid as a third number in `owner`; `merge_item.sh` looks the pid of `owner.json` up in `ps -W`.

Why: both scripts merge into the same main checkout, and the line describes only one of the two locks.
