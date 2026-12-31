# How to go on with audit 4 (state at the owner's stop, 2026-12-27)

1. Everything finished is on TailorAgents `main`. No other branch holds work. What is not on `main` lies here as patches.
2. All open work is in `../../TASKS.md`. Order: `OAP-AUD4-WIN` (check and install on Windows, can start now), the open `OAP-AUD4-W1-GUARD-*` tasks (High), then W2, W3 and `OAP-AUD4-LEFT-*`. `OAP-AUD4-OWN-01` to `-21` were answered by the owner on 2026-12-28 (answers in each task under business_rules): do `OAP-AUD4-OWN-01` first, before any other commit in TailorAgents.
3. Guard groups with unfinished fixes: `patches/guard/<group>/` holds `BASE` (commit on `main` they start from), numbered patches and, for some, `open-changes.diff` (written but not committed or tested when the work stopped).

   | Group | Task | Findings it works on |
   |---|---|---|
   | w1-gfirst | OAP-AUD4-LEFT-01 | file names that one command gives to another |
   | w1-ga | OAP-AUD4-LEFT-02 | git checkout, git add and other git forms |
   | w1-gb | OAP-AUD4-LEFT-03 | quotes, `${ }` and script blocks |
   | w1-gc | OAP-AUD4-LEFT-04 | writes to the installed guards |

   Rebuild: `git clone` TailorAgents, `git checkout -b <group> $(cat BASE)`, `git am <folder>/0*.patch`, then `git apply open-changes.diff` if it is there. Checked at the stop: this gives the same content as the work copies had.
   The four groups change the same file (`core/hooks/cc/pre-bash.js`): bring them to `main` one after the other.
4. Patches for a Windows PC: `patches/OAP-AUD4-*.patch`, tasks `OAP-AUD4-WINFIX-28` to `-31`, to be applied in this order.
5. Per finding: `registry.md`, column State. Full text: `findings.json`. What each fix did and what reviewers said: `fix/`.
6. Tests in a cloud session: `tools/setup.sh`, then `tools/a4-test.sh <clone> --uv --browser <test files>`; without `--uv` and `--browser` the Python and page tests are skipped. Full check of a commit: `tools/gate.sh <sha> <name>`.
7. Not started, on the owner's word: the second audit (`OAP-AUD4-REAUDIT`).
8. Do not run `tools/make-tasks.mjs`, `tools/import-tasks.sh` or `tools/closeout-tasks.mjs --write` again: their tasks exist.
9. `verdict-changes.md` and `windows-checks.md` also list the unfinished guard fixes; their rows say "(not on main)".
