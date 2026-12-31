# Split staged changes into commits

SKILL.md "Rules for every mode" apply.

1. Stage everything that belongs to the job (`git add <paths>`), then `node "{{agents:skills-dir}}/git-history-ops/scripts/split-staged.mjs" plan`. It refuses outside a repo, with nothing staged, in a merge or rebase, or on a detached HEAD; it makes `backup/<date>-split`, saves the staged diff, and prints one numbered line per hunk (file and hunk header; a binary file or mode change is one line).
2. Group the numbers by feature or reason (read the hunks with `git diff --cached`, before or after the plan: it leaves them staged). A rename is a delete and an add: put both in one group.
3. For each group, in a sensible order (foundations first): `node "{{agents:skills-dir}}/git-history-ops/scripts/split-staged.mjs" commit --ids 1,3-4 --message "<one sentence in the repo's style>"`. Take the style from `git log --oneline -n 10`. Check each time: it prints the new sha and what is left. A commit that fails (a hook says no) puts the staging back and prints the hook's output: fix the cause and repeat the same call. Slow hooks: give the call a time limit that covers them.
4. When it prints `all hunks committed`: `git status -sb` is clean and `git diff <backup>` shows the whole change, nothing missing. Run the project's build or tests once if the order could break the middle commits.

Without the script, for whole files only: unstage with `git restore --staged .` (index only, the files stay), then `git add <paths>` and `git commit -m` per group.
