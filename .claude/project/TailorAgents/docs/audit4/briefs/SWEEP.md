# Sweep brief (whole-repo checks and diff reviews)
Follow `/home/user/a4/work/briefs/BRIEF.md` with these differences:
- You own no files: `files` is empty (SWTESTS excepted). `focus` names your question; choose what to read. List what you read in `read_full` and `read_part`.
- 56 file auditors were here before you. Their findings are in `/home/user/a4/work/findings.json` (fields id, title, location, symbol, severity, verdict). Search it (rg or a small script: by file, symbol and topic) before you file anything. File only what is not there. The same cause at a new place: file it only when the new place needs its own fix, and name the known id in `root_cause`.
- Aim where one-file readers are blind: two files that disagree, a chain of steps, a state between two programs, the same mistake in four clients, a missing thing.
- Your ids: `R4-<UNIT>-01` and so on.
