# Resolving a merge conflict

Read this when a merge of skill branch-merge, a stop or another skill's merge leaves conflicts.

## Understand first
1. `git diff --name-only --diff-filter=U` lists the files.
2. Per file read both sides and where they started: `git show :1:<file>` (before both), `:2:<file>` (target), `:3:<file>` (branch).
3. Read why each side changed it: `git log --oneline <target>...<branch> -- <file>`, and the task or the review when a commit names one.
4. Find what depends on it: search the callers of each changed function, type, key or route (skill find-and-search). A caller that
   merged cleanly can still expect the old form.

Say in one sentence per side what it wanted. You cannot: that is a conflict to ask about.

## Resolve, the way the user chose
- **Keep all features** (default): the result does what both sides wanted. Both built the same thing: keep one, and move the
  callers of the other to it.
- **By intended behaviour**: the requirement, task or test says which behaviour is right; the other side is adapted to it.
- **One branch has priority**: where both cannot hold, that branch wins. The rest of the other side stays.

In every way:
- Never take one whole side unread (`--ours`, `--theirs`, `-X ours`). Never drop a change without writing down what it did.
- Lists that only grow (test lists, logs): the keep-both script of skill git-gh.
- Generated files and lockfiles: make them again with the project's own command.
- Moved or deleted on one side, changed on the other: carry the change to the new place, or ask when the code is gone.

Then `git diff` shows no conflict marks, `git add <file>` for each one, and the build and the tests of both sides run.

## Not sure
Leave the conflicted files as git wrote them and ask: the file, what each side wants, what is lost either way, your suggestion.
Independent branches of the plan can go on only in another worktree; this merge waits. The user is away or the session must end:
`git merge --abort`, the branch stays unmerged, and the notes say why.
