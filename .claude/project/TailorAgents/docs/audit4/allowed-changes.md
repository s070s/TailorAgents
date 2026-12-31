# Accepted lines of the guard check

2026-12-27, commits 8f151a7 and c5de6a3: the coordinator read every added skip line of tests/ against e8babc0. Each one belongs to a new test and skips only where a program or system is missing (PowerShell, Python, Bash, jq, rg, a browser, Windows, links); no test that ran before is skipped now. The "limit" line is a constant inside a new PowerShell test. The acceptance holds for this push only; the list was cleared after the push at 13:32 UTC.

2026-12-27, commit 4e9e840: 4 test files with more skips; each added skip belongs to a new test that needs Python, a browser or PowerShell (read line by line).

2026-12-27, commit e2303ba: 9 test files with more skips; every added skip line read. All belong to new tests that start PowerShell, which is not on the PATH of the test runs here; no test that ran before is skipped now. These tests have to run on Windows (OAP-AUD4-WIN).

2026-12-27, commit 5f344fd: 4 more test files with more skips; every added skip line read. All belong to new tests that need Bash or Python; both exist in the full run here (--uv), so they run.
