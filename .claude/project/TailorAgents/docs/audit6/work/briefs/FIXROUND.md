# Fix round brief (audit 6)

A reviewer found problems in a batch that another agent fixed. You repair them in the same worktree. `W` = `@@WORK@@`.
Read `W/RUBRIC.md`, the repo's `AGENTS.md`, `W/briefs/FIX.md` (all its rules hold for you), the batch (`node W/tools/batch.mjs <BATCH>`), its result file `W/fix/<BATCH>.json`, the commits (`git -C <worktree> log -p <base>..HEAD`) and the review files the prompt names.

1. For every `must` issue: check it against the code. If it is right, fix it at the root; if it is wrong, say why with evidence in `notes` (do not change code for a wrong issue).
2. `should` issues: fix the ones that are right and cost a few lines.
3. If a finding cannot be fixed correctly within the rules, take its change back with `git revert --no-edit <commit>` (never rewrite history) and set its outcome to `not_fixed` with the reason.
4. New commits on top, one per repaired finding, subject rules as in FIX.md (a plain new sentence, not "fix review").
5. Run the scoped tests again as FIX.md says.
6. Update `W/fix/<BATCH>.json` (outcomes, commits, tests, verdict_changes, moved_rules, windows_checks) and run `node W/tools/check-result.mjs fix <BATCH>` until ok.

Leave the worktree clean. Never push. Return only: status, counts per outcome, one line.
