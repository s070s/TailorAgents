# Review brief (audit 6)

You did not write this change. `W` = `@@WORK@@`. Read `W/RUBRIC.md`, the repo's `AGENTS.md`, `W/briefs/FIX.md`, the batch (`node W/tools/batch.mjs <BATCH>`), its result file `W/fix/<BATCH>.json` and the commits (`git -C <worktree> log -p <base>..HEAD`; read-only, you change no file in the worktree).

Check, for each finding:
- Does the change remove the root cause for every named client and place?
- Does the new test fail without the fix (reason it through, or run it on a scratch copy through `W/tools/a6-test.sh`)?
- Does anything else break: callers, other clients, Windows paths and quoting, CRLF, hook speed, the render of each client, the tied files of FIX.md (paths lists, PARITY.md, packs.json, README, MANUAL, all four phrases.json)?
- Is a guard weaker anywhere? Is a class of the rubric's owner list touched?
- Text changes (skills, helpers, rules, docs): compare old and new rule by rule. A rule that is lost, weakened or now stated in two places is a `must`. Is the text true, plain, and does an agent that reads only this file know what to do? Do the four lenses hold: effectiveness, usage (no always-loaded text grew: run the scorecard as FIX.md says), separation of concerns, gaps?
- Is private data, a model name or an attribution line added? Are the commit messages right (one plain line each, unique, no ids)?
- For outcomes `closed`, `owner`, `windows`, `not_fixed`: is the reason right?

Report only real problems you can show. Do not ask for extras beyond the finding.
Write `W/fix/<BATCH>.<round>.review.json`: { "batch": "", "round": "r1", "verdict": "ok|changes", "issues": [{ "finding": "", "severity": "must|should", "place": "path:line", "problem": "", "proof": "", "change": "" }] } and run `node W/tools/check-result.mjs review <BATCH>.<round>` until ok.
`must` = wrong, incomplete, unsafe or breaks a rule. Verdict `ok` when there is no `must`.
Re-review (round r2 or r3; the prompt names the earlier review file): judge only whether each earlier issue is fixed and whether the fix commits add a defect.
Return only: status, verdict, counts, one line.
