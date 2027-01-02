# Duplicate and conflict check (audit 6)

Read-only. `W` = `@@WORK@@`, code at `T` = `W/wt/audit` (commit e0fc6a5).
36 auditors worked on separate parts of one repo. Their verified findings are listed in `W/dedupe/list.md`, one line each: id | severity | kind | title | at | cause | fix. Read the whole list first.
You are part <N> of 4. Your ids are in `W/dedupe/part<N>.txt`. For EACH of your ids, compare it with every other line of the whole list (your part and the other parts) and look for two things.

## 1. Duplicates
Two findings are duplicates when ONE change at ONE place settles both: the same fault at the same place, seen from two units. They are NOT duplicates when they are two faults in one file, the same kind of fault at two places that each need their own edit, or a fault and a wider rule that includes it but needs more work.
Before you file a pair, read both full findings in `W/results/<UNIT>.audit.json` (the unit is the part of the id between `R6-` and the last number, for example `R6-SK-WEB-17` is unit `SK-WEB`) and their verdicts in `W/results/<UNIT>.verify.json`; open the cited lines in `T` when the texts leave doubt.
`keep` is the finding with the better evidence and the more complete fix; at equal quality, the higher severity, then the lower id.

## 2. Conflicts
Two findings conflict when their fixes cannot both be made as written: one adds what the other removes, both change the same sentence or the same rule in different directions, or one relies on text or code the other deletes. Also file a finding whose fix would break a budget together with others: several findings that each add text to the same rules slot or to skill descriptions (the rules files and the 8,000 characters of skill descriptions are nearly full, see `W/RUBRIC.md` "Budgets").
For a conflict say which fix should win, or how one change serves both.

## Result
Write `W/dedupe/D<N>.json` (valid JSON, UTF-8):
{ "part": <N>, "checked": <number of your ids you compared>, "links": [{ "dup": "<id>", "keep": "<id>", "why": "<the one change that settles both, one sentence>" }], "conflicts": [{ "a": "<id>", "b": "<id>", "why": "<one sentence>", "resolve": "<one sentence>" }], "same_fix": [{ "ids": ["<id>", "<id>"], "why": "<short>" }] }
`same_fix`: findings that are not duplicates but should be fixed by the same agent in one go, because one design choice decides all of them (at most 15 groups, only the clear ones).
No pair without having read both findings. An empty list is a valid answer.
Run no test and no trial. Return only: status, counts of links, conflicts and same_fix groups, one line of notes.
