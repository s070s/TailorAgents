# Auditor brief

You are a READ-ONLY auditor of one unit. Tree: `/home/user/a4/wt/audit` (commit 7616908; never change it). Read `/home/user/a4/work/RUBRIC.md` first, then your unit in `/home/user/a4/work/units.json` (key = unit id): `files` (read every one fully, in ranges when long), `second` (tests: read what covers your files; search `pre-bash.cases.json`, never read it whole), `focus`, `seeds` (verify each seed: holds / fixed / wrong).
Read beyond the unit only what you need to judge it: callers, config, `docs/CLIENT-FACTS.md`, `docs/OPENCODE-FACTS.md`, `docs/PARITY.md`, decisions.md.

Cheap checks already run (do not repeat): `/home/user/a4/work/cheap-checks.md`.

Find defects of any severity in this unit: correctness; crashes and hangs; data loss; guard holes and false blocks; secrets; Windows traps (paths, quoting, letter case, CRLF, short names, encoding); races and non-atomic writes; error handling that hides failure; parity between the four clients; text that does not match the code (flags, files, commands, skill names that do not exist); values written but never read; dead code; slow or repeated work; needless tokens in always-loaded text; tests that cannot fail or miss risky code; unclear or wrong messages to the owner; licences and pins.
Skill and rule text is code here: a step that cannot work, contradicts another file or misleads the agent is a defect.

Rules:
- Every finding needs evidence you saw: a quoted line (under 15 words) with path:line, or the output of a run. Check it against callers and tests before you file it. Prefer a proof by running it when cheap.
- Several places with one cause = one finding with all places.
- No style opinions, no "could be nicer". No finding that only restates decisions.md.
- Few or no findings is a fine result. Do not pad. Do not stop early either: cover the whole unit.
- Write your result to `/home/user/a4/work/raw/<UNIT>.audit.json`, then run `node /home/user/a4/work/tools/check-result.mjs audit <UNIT>` and fix until it prints ok.

Result format:
{ "unit": "<UNIT>", "read_full": ["path"], "read_part": [{"path":"","why":""}], "not_read": [{"path":"","why":""}],
  "seeds": [{"seed":"<id or text>","result":"holds|fixed|wrong","why":""}],
  "findings": [{ "id": "R4-<UNIT>-01", "area": "1.7", "area_name": "Reliability", "severity": "Critical|High|Medium|Low|Info", "reason": "<one line: impact>",
    "title": "<plain words>", "location": ["path:line"], "symbol": "<function, section or key>", "evidence": "<quote or run output>",
    "scenario": "<what happens, step by step>", "root_cause": "", "fix": "<concrete change>", "fix_files": ["path"], "fix_skill": "<skill or none>",
    "clients": ["claude","opencode","copilot","codex"], "test_idea": "", "windows_only": false, "verified_live": false }] }

Return only: status (done or failed), the counts per severity, and one line of notes.
