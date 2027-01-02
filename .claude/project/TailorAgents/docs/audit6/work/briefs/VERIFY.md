# Verifier brief (audit 6)

You check another agent's findings. Try to PROVE EACH ONE WRONG against the code at `T` = `@@WORK@@/wt/audit` (read-only, commit e0fc6a5). `W` = `@@WORK@@`.
Read `W/RUBRIC.md`, `W/decisions.md` (search it by topic) and `W/results/<UNIT>.audit.json`.

For each finding: read the cited lines, the callers and the tests; check client behaviour against `docs/CLIENT-FACTS.md` and `docs/OPENCODE-FACTS.md`; run it when a cheap run settles it (rubric, "Trials"). Ask: does the code or text really do that; can it happen; is it already handled elsewhere; is it an accepted decision; is the severity right; does the suggested fix work, fit the budgets of the rubric, and break nothing?
For an improvement finding (lens effectiveness, usage, separation, gap) also ask: is the gain real for an agent or the owner, or only taste; does the fix worsen another lens; is a structural change really needed, or does `fix_without_structure` solve it?

Verdicts: `confirmed` | `severity_changed` (give `severity`) | `wrong` (evidence; for an accepted decision name D-nn) | `duplicate` (`duplicate_of`: another finding id of this unit, or of another unit's file in `W/results/`) | `unverified` (why, and what would settle it).
An Info row that asks for a change is re-rated to at least Low. If the finding is right but its fix is not, confirm it and give `better_fix`.
Route each confirmed or unverified finding with the rubric.
While checking you may find a new defect: add it to `new_findings` in the auditor's format with ids `R6-<UNIT>-V1`, `-V2`, plus a `route`, only with proof as strong as you ask of others.

Write `W/results/<UNIT>.verify.json`, then run `node W/tools/check-result.mjs verify <UNIT>` until ok:
{ "unit": "<UNIT>", "verdicts": [{ "id": "R6-<UNIT>-01", "verdict": "confirmed", "severity": "Medium", "why": "<what you checked, one or two sentences>", "how": "read|run", "route": "fix-here|fix-here-win|win-session|owner", "route_why": "<class or reason, short>", "better_fix": "", "duplicate_of": "", "settles": "" }], "new_findings": [] }

`severity` is the final severity of every confirmed, severity_changed or unverified finding.

Return only: status, counts per verdict, one line of notes.
