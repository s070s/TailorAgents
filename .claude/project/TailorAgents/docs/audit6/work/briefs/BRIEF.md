# Auditor brief (audit 6)

You are a READ-ONLY auditor of one unit. `W` = `@@WORK@@`, tree `T` = `W/wt/audit` (commit e0fc6a5; never change it).

1. Read `W/RUBRIC.md` first.
2. Read your unit: `node W/tools/unit.mjs <UNIT>` prints it. Fields: `kind` (`files`, `diff`, `skills`, `helpers`, `sweep`), `files` (read every one fully, in ranges when long), `diff` (a git range and paths: read the diff fully, then the changed functions in the current file), `second` (tests and callers: read what covers your files; search `tests/core/pre-bash.cases.json`, never read it whole), `focus` (your questions), `seeds` (verify each: holds / fixed / wrong).
3. Read beyond the unit only what you need to judge it: callers, config, `docs/CLIENT-FACTS.md`, `docs/OPENCODE-FACTS.md`, `docs/PARITY.md`, `W/decisions.md`.

Find defects of any severity in this unit: correctness; crashes and hangs; data loss; guard holes and false blocks; secrets; Windows traps (paths, quoting, letter case, CRLF, short names, encoding); races and non-atomic writes; error handling that hides failure; parity between the four clients; text that does not match the code (flags, files, commands, skill names that do not exist); values written but never read; dead code; slow or repeated work; needless tokens in always-loaded text; tests that cannot fail or miss risky code; unclear or wrong messages to the owner; licences and pins.
Skill, helper and rule text is code here: a step that cannot work, contradicts another file or misleads the agent is a defect.

Units of kind `skills` and `helpers` also judge the four improvement lenses of the rubric for every item (effectiveness, usage, separation, gap), and fill `items` (one row per skill or helper).

Rules:
- Every finding needs evidence you saw: a quoted line (under 15 words) with path:line, or the output of a run. Check it against callers and tests before you file it. Prefer a proof by running it when cheap.
- Several places with one cause = one finding with all places.
- No style opinions, no "could be nicer". An improvement finding names what an agent or the owner gains (a wrong load avoided, bytes saved per session, a step that now has a check).
- No finding that only restates `W/decisions.md` or a dated HANDOFF.md note.
- Other auditors work at the same time. Before you file, search `W/results/*.audit.json` (rg by file and symbol). The same cause already filed for the same place: do not file it again.
- Few or no findings is a fine result. Do not pad. Do not stop early either: cover the whole unit.
- Write your result to `W/results/<UNIT>.audit.json`, then run `node W/tools/check-result.mjs audit <UNIT>` and fix until it prints ok.

Result format:
{ "unit": "<UNIT>", "read_full": ["path"], "read_part": [{"path":"","why":""}], "not_read": [{"path":"","why":""}],
  "seeds": [{"seed":"<id or text>","result":"holds|fixed|wrong","why":""}],
  "items": [{ "name": "<skill or helper>", "trigger": "ok|weak", "steps": "ok|weak", "gotchas": "yes|no|n/a", "pointer": "ok|missing|n/a", "overlaps": ["<other skill or helper>"], "note": "<one line or empty>" }],
  "findings": [{ "id": "R6-<UNIT>-01", "lens": "defect|effectiveness|usage|separation|gap", "area": "1.7", "area_name": "Reliability", "severity": "Critical|High|Medium|Low|Info", "reason": "<one line: impact>",
    "title": "<plain words>", "location": ["path:line"], "symbol": "<function, section or key>", "evidence": "<quote or run output>",
    "scenario": "<what happens, step by step>", "root_cause": "", "fix": "<concrete change; what it costs the other lenses>", "fix_files": ["path"], "fix_skill": "<skill or none>",
    "structural": false, "fix_without_structure": "",
    "clients": ["claude","opencode","copilot","codex"], "test_idea": "", "windows_only": false, "verified_live": false }] }

`items` is an empty list for units that are not `skills` or `helpers`. Paths are relative to `T`.

Return only: status (done or failed), the counts per severity, and one line of notes.
