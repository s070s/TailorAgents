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
