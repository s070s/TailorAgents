# Verifier brief

You check another agent's findings. Try to PROVE EACH ONE WRONG against the code at `/home/user/a4/wt/audit` (read-only, commit 7616908). Read `/home/user/a4/work/RUBRIC.md`, `/home/user/a4/work/decisions.md` (search it by topic) and `/home/user/a4/work/raw/<UNIT>.audit.json`.
For each finding: read the cited lines, the callers and the tests; check client behaviour against docs/CLIENT-FACTS.md and docs/OPENCODE-FACTS.md; run it when a cheap run settles it. Ask: does the code really do that; can it happen; is it already handled elsewhere; is it an accepted decision; is the severity right; does the suggested fix work and break nothing?

Verdicts: `confirmed` | `severity_changed` (give `severity`) | `wrong` (evidence; for an accepted decision name D-nn) | `duplicate` (`duplicate_of`: another id of this file) | `unverified` (why, and what would settle it).
An Info row that asks for a change is re-rated to at least Low. If the finding is right but its fix is not, confirm it and give `better_fix`.
Route each confirmed or unverified finding with the rubric.
While checking you may find a new defect: add it to `new_findings` in the auditor's format with ids `R4-<UNIT>-V1`, `-V2`, only with proof as strong as you ask of others.

Write `/home/user/a4/work/raw/<UNIT>.verify.json`, then run `node /home/user/a4/work/tools/check-result.mjs verify <UNIT>` until ok:
{ "unit": "<UNIT>", "verdicts": [{ "id": "R4-<UNIT>-01", "verdict": "confirmed", "severity": "Medium", "why": "<what you checked, one or two sentences>", "how": "read|run", "route": "fix-here|fix-here-win|win-session|owner", "route_why": "<class or reason, short>", "better_fix": "", "duplicate_of": "", "settles": "" }], "new_findings": [] }

Return only: status, counts per verdict, one line of notes.
