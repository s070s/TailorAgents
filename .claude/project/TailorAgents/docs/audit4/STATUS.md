# audit 4 status

Plan: PLAN.md in this folder. Base 7616908. This run: the owner's chosen model, effort high. Updated 2026-12-27T16:42Z.

All fix tasks are done; open are only OAP-AUD4-WIN and OAP-AUD4-OWN. The work files named below and in PLAN.md (registry, findings, patches, tools, RESUME.md, baseline.json) were removed on 2027-01-01: git history, commit 2594715d.

## In flight

| key | value |
|---|---|
| base | 7616908 |
| main | 06b22af on origin (pushed 2026-12-27 16:41 UTC); 466 commits after 7616908 |
| phase | stopped at a clean boundary on the owner's word, 2026-12-27; nothing is running |
| gate | gate-p5 on 06b22af passed: 10,325 tests that passed at 7616908 still pass, 5,705 newer tests without a failure (175 skipped); 710 of all 17,259 tests fail here, each one is on the list of tests that cannot pass on this Linux computer or are unstable (baseline.json) |
| tasks | 550 fix tasks: 287 fixed or closed, 1 moved to OAP-AUD4-WINFIX-28, 262 open (20 of them with a saved patch); new: OAP-AUD4-LEFT-01 to -14, OAP-AUD4-WINFIX-28 to -31 |
| next | RESUME.md. First OAP-AUD4-OWN-01 (owner answers of 2026-12-28). Then on a Windows PC: OAP-AUD4-WIN. In a cloud session: OAP-AUD4-LEFT-01 to -04 (guard, High) |
| second_audit | not started, owner decision (OAP-AUD4-REAUDIT stays open) |

## Notes

- Everything here was checked on Linux only. The PCs keep 7616908 until OAP-AUD4-WIN has passed.
- Tests run only through tools/a4-test.sh (private copy, user claude, no network, no pwsh, Node 24).
- PowerShell 7.7.1 (package checksum 1ffa95b0...) and PSScriptAnalyzer 1.25.0 (Gallery checksum matched) run here through tools/ps-check.sh; all 19 .ps1 files are clean at 7616908.
- The session's network environment is "TailorAgents", unrestricted, on the owner's word of 2026-12-26 ("allow everything by default"; read as network access).

## Chosen audit

- Scope: whole repo at 7616908. Severities: all.
- Areas: 1.1 to 1.5, 1.7 to 1.9, 1.11, 1.12, 1.14 to 1.22; 8.1, 8.2, 8.4, 8.7; 9.5, 9.6; 12.8. Private data in tracked files is filed under 1.18.
- From code and docs only, not checked live: 3.5, 3.7, 3.8, 3.15; 10.1, 10.8; 13.5, 13.6; 14.5.
- Left out: 1.6, 1.10, 1.13 (no such part); domains 2, 4, 5, 6 (no game, no graphical interface); domains 7, 11 and all other areas (need a running app, locale files or owner data).

## Result of the gap rounds

- Round 1 (PB2, PB3, PB5, INREMOVE, INCOMMON, SCTASKS, HKPROC, SCLAND): 1 new Critical and 8 new High, all in the shell guard.
- Round 2 (PB4, HKROOTS, HKFILES, ADOPENCODE, ADCOPILOT, TLTOML, SCHEAVY, ININSTALL): 6 new High, all in the shell guard (`pre-bash.js`, `foreign.js`).
- Still finding serious issues: the shell guard. The second audit starts there. All other areas brought no new Critical or High in their second look.
