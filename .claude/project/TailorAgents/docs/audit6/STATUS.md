# Audit 6: status

Plan: `PLAN.md`. Task: `OAP-AUD6-AUDIT`. Base commit `e0fc6a5`, branch `claude/brave-ride-lyec0d`.

## State (2027-01-02)
| Phase | State |
|---|---|
| 0 Set-up and baseline | done: two full test runs with the same result, scorecard baseline, cheap checks |
| 1 Audit round 1 | done: 36 auditors, 36 verifiers, 4 second verifiers, 4 duplicate and conflict checkers |
| 2 Registry and tasks | done: `registry.md` (431 rows), `proposal.md` (8 owner decisions), 67 batch tasks, the Windows task, 8 owner tasks |
| Owner decisions | answered 2027-01-02 ("Apply recommended"): 1A, 2A, 3A, 4A, 5A, 6A, 7B, 8A. Items 1 and 2 are made in batch M02, item 7 (text fix only, strict check kept) in L13, item 8 (single editor, structure change) in L02, items 3 to 6 in the added batch O01, which starts after M02 has landed. Items 1, 2 and 6 need one check on Windows (`OAP-AUD6-WIN`). |
| 3 Fixes and improvements | stopped by the owner at a clean boundary: 21 of 68 batches landed (106 of 431 rows fixed): H01, H02, L03, L07, L08, L13, M01, M03, M04, M05, M06, M07, M09, M10, M11, M13, M18, M19, M20, M21, M22. What landed, the intended guard verdict changes, the Windows checks and the accepted check lines are in `fixes.md`. Every open batch is a task `OAP-AUD6-B-<id>` (O01: the tasks `OAP-AUD6-OWN-03` to `-06`); the inputs to go on are in `work/` (`work/README.md`). |
| 4 Further rounds | not started. Owner's limit of 2027-01-02: at most one more round (task `OAP-AUD6-R2`), in place of the limit of 5 in `PLAN.md` section 9. |
| Close-out | not started (tasks `OAP-AUD6-FOLLOW`, `OAP-AUD6-EVAL`, `OAP-AUD6-CLOSE`) |
| Owner's limits | 2027-01-02: the rest is stored as tasks; at most one more audit round; the session stops cleanly at 30% of total usage. |
| Notes for the next audit | `../AUDIT-HOWTO.md`: what is special to this repo and what audits 4 and 6 learned. |

## Round 1 in numbers
- Raw findings 443: confirmed 395, severity changed 35, unverified 1, wrong 6, duplicate 6. The duplicate check across units found no further duplicate and 34 pairs of fixes that conflict; each has its resolution in the batch notes.
- Rows 431: High 7, Medium 126, Low 298. Kind: defect 238, effectiveness 72, gap 66, separation 28, usage 27.
- Route: fixed in this run 415 (66 of them with one check left for Windows), Windows session 12, owner 4 (4 more owner parts belong to rows whose other part is fixed here).
- Fix batches: batches of one round share no code file; a round lands before the next starts. High 3 batches in 2 rounds, Medium 26 in 4, Low 38 in 5.
- Fix agents: one per batch in its own worktree; one reviewer per batch, two for guards, adapters, the repo launcher and PowerShell.

## Test baseline (gate set)
Commit `e0fc6a5`, Node v24.24.0, Linux, 3 test files at once, two runs (1,901 s and 1,931 s) with the same result for every test.

| Test folder | In the gate | Skipped | Fails here |
|---|---|---|---|
| tests | 164 | 1 | 0 |
| tests/claude | 81 | 0 | 0 |
| tests/codex | 2702 | 27 | 40 |
| tests/copilot | 2607 | 26 | 39 |
| tests/core | 559 | 0 | 6 |
| tests/hooks | 20248 | 399 | 874 |
| tests/install | 16 | 510 | 1 |
| tests/isolation | 17 | 6 | 0 |
| tests/opencode | 120 | 1 | 2 |
| tests/scripts | 268 | 4 | 53 |
| tests/skills | 1977 | 68 | 52 |
| tests/tools | 96 | 0 | 4 |
| All | 28855 | 1042 | 1071 |

The 1,071 failures and 1,042 skips are the same tests in both runs: tests of Windows paths, PowerShell, `cmd` and Windows process handling that cannot pass on Linux. The gate before every push: every test of the gate set passes.

## Audit units of round 1
- Code changed since `053f3cbd` (10): C-REPOJS, C-REPOPS, C-INST, C-RELEASE, C-MODEL, C-TASKS, C-ORG, C-AUD5A, C-AUD5B, C-AUD5C.
- Helpers (2): H-BODY, H-CLIENT.
- Skill families (12): SK-PLAN, SK-RUN1, SK-RUN2, SK-QUAL1, SK-QUAL2, SK-GIT, SK-DEPLOY, SK-WEB, SK-WIN1, SK-WIN2, SK-DOM, SK-REF.
- Cross-skill sweeps (4): X-OVERLAP, X-GAPS, X-USAGE, X-SCRIPTS.
- Topic sweeps over the older code (8): S-POSIX, S-PWSH, S-FAILOPEN, S-PARITY, S-TEXT, S-WIRED, S-TESTS, S-PRIVATE.

## Scorecard baseline at `e0fc6a5`
| Client | Rules file B | Skill list chars | Helper descriptions chars | Every session B | Skill bodies B | Helper files B |
|---|---|---|---|---|---|---|
| claude | 22320 | 9196 | 1191 | 32707 | 329780 | 13917 |
| opencode | 24244 | 9391 | 1525 | 35160 | 335669 | 17261 |
| copilot | 24538 | 9196 | 1525 | 35259 | 331168 | 16829 |
| codex | 23005 | 9391 | 0 (in config.toml) | 32396 | 336269 | 16890 |

| Total | Value |
|---|---|
| skills | 71 |
| bytes of all SKILL.md | 325560 |
| description characters (budget 8000) | 7857 |
| skills with 3 or more evals | 41 |
| skills without evals | 30 |
| skills with a gotchas or mistakes section | 17 |
| skills with a "Not for" pointer in the description | 28 |
| bytes of the 12 helper bodies | 11867 |

## Cheap checks at `e0fc6a5`
node --check 207 files (1 known: a workflow script), JSON 75 files (2 hold slot markers), Python 14, shell 11: no fault. No BOM, no CRLF, no case twins. `tasks.mjs check` ok.

## Not verifiable in this session
Windows-only code paths, PowerShell behaviour, the installer on Windows, live behaviour in the four clients, the guard replay on the PC's transcripts.
PowerShell 7.4.6 is unpacked here as a parser only: the 20 `.ps1` files of `e0fc6a5` parse without error; no repo script is run.
Round 1 limits: unit H-CLIENT read the four `phrases.json` files only in the helper, model and effort slots; findings in PowerShell code were judged by reading.
