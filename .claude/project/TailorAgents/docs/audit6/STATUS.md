# Audit 6: status

Plan: `PLAN.md`. Task: `OAP-AUD6-AUDIT`. Base commit `e0fc6a5`, branch `claude/brave-ride-lyec0d`.

## State
| Phase | State |
|---|---|
| 0 Set-up and baseline | running: first full test run, scorecard baseline done |
| 1 Audit round 1 | 36 units defined, not started |
| 2 Registry and tasks | not started |
| 3 Fixes and improvements | not started |
| 4 Further rounds | not started |
| Close-out | not started |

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
Windows-only code paths, PowerShell (none installed here), the installer on Windows, live behaviour in the four clients, the guard replay on the PC's transcripts.
