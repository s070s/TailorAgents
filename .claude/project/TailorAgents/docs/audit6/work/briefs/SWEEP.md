# Sweep brief (whole-repo checks, audit 6)

Follow `@@WORK@@/briefs/BRIEF.md` with these differences:
- You own no files: `files` is empty. `focus` names your question; choose what to read. List what you read in `read_full` and `read_part`.
- File auditors work on the changed code, the helpers and the skills at the same time or before you. Their findings are in `W/results/*.audit.json`. Search them (rg or a small script: by file, symbol and topic) before you file anything, and once more before you write your result. File only what is not there. The same cause at a new place: file it only when the new place needs its own fix, and name the known id in `root_cause`.
- Aim where one-file readers are blind: two files that disagree, a chain of steps, a state between two programs, the same mistake in four clients, a missing thing.
- The older code (guards, scripts, installer) was audited twice up to commit 053f3cbd. Spend your time where a finding is likely: code and text changed after that commit, places where new code meets old code, and whole-repo questions no earlier auditor could answer from one file.
- Your ids: `R6-<UNIT>-01` and so on.
