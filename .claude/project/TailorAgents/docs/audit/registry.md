# Audit registry (baseline 05d8872)

Raw 194 (+1 verifier-found) → refuted 9 (A3-13, A4-01, A4-14, A5-15, A7-08, A7-13, A12-01, A12-07 accepted gaps / facts; A11-13 info) → ~170 rows after merges → 24 fix items, 11 batches. Unverified kept as L: A4-05, A4-17.
Final severities after verification: C 1 (A7-01); H ~25; rest M/L. All routed "fix now" (no later package owns this code).

| item | sev | rows (merged ids) |
|---|---|---|
| F01 installer | C | A7-01 C, A7-02/A9-01 H, A7-03, A7-04, A7-05, A7-09..12, A7-15 |
| F02 toolkit | H | A9-01 (setup side), A9-02, A9-03, A9-04, A9-06, A9-07, A9-05 L, A9-09..12 |
| F03 fail closed | H | A1-01/A3-05/A2-06, A1-02, A1-16, A11-04, A2-04, A2-13, A2-14, A2-15 |
| F04 pre-bash computed | H | A1-03, A1-04, A1-05/A5-04, A1-07 |
| F05 pre-bash PowerShell | H | A1-06, A5-02 |
| F06 pre-bash policy | H | A1-08, A1-09, A1-10, A1-11/A5-08, A1-12, A1-13, A1-14, A10-03 |
| F07 secret reads | H | A3-02/A5-01, A3-11 |
| F08 foreign roots | H | A12-03, A12-02, A12-04, A12-05, A12-06/A5-07, A12-12, A12-13, A12-14, A1-15 |
| F09 plan/bypass | H | A3-01/A2-07, A3-04 |
| F10 stop | H | A2-01, A2-02, A2-03, A2-10, A2-11, A12-18 |
| F11 codex | H | A6-01, A6-02, A6-03, A6-05, N1, A6-04, A6-06, A6-07, A6-12, A6-13, A12-10 (codex) |
| F12 copilot adapter | M | A5-05, A5-06, A5-12, A5-14, A12-10 (copilot) |
| F13 claude install | M | A3-03, A3-10/A7-07, A3-09, A3-07, A3-12, A12-10 (claude), A12-16 (claude) |
| F14 opencode | M | A4-02, A4-03, A4-04, A4-06, A4-07, A4-08, A4-09, A4-11, A4-12, A4-13, A4-15, A4-16, A4-17, A4-18, A2-09, A4-05, A12-11/A4-10 |
| F15 copilot install/sync | M | A5-03, A5-17, A7-06/A5-17, A12-16 (copilot) |
| F16 tasks | H | A8-02, A8-07, A8-08, A10-13 |
| F17 re-triage | H | A8-03 |
| F18 heavy | M | A8-01, A8-14, A8-19, A8-20, A12-08, A11-07 |
| F19 land/gated-push | M | A8-04, A8-05, A8-06, A8-12, A8-22, A8-11 (gated-push) |
| F20 misc scripts | M | A8-09, A8-10, A8-13, A8-15, A8-16, A8-17, A8-18, A8-21, A8-11 (rest) |
| F21 lib hooks | M | A2-05, A2-08, A2-12, A2-16, A12-09, A12-17 |
| F22 tests | H | A11-01, A11-02, A11-03, A11-05, A11-06, A11-08, A11-09, A11-10, A11-11, A11-12 |
| F23 docs/text | H | A10-01, A10-08, A10-02..07, A10-09..12, A10-14..17, A3-06/A5-16, A3-08, A3-14, A3-15/A7-14, A5-09..11, A5-13, A6-08..11, A6-14 |
| F24 pins | L | A12-15/A9-08 |
