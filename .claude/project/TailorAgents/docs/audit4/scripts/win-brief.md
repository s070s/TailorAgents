# Shared brief: Windows defects in TailorAgents (audit 4)

Your tasks: `.claude/project/TailorAgents/tasks/OAP-AUD4-WINFIX-<nn>.json` (objective, functional requirements, acceptance criteria, files, evidence). Read-only for you; every defect listed in them counts.

Rules
- Work only in your own worktree and branch (named in your prompt). Never touch another worktree, the .claude/project folder, `~/.claude`, `~/.codex`, `~/.copilot`, `~/.config/opencode`, `%LOCALAPPDATA%\OptimizeAgentsForPc`, the PC's shell profiles, or winget/mise state. No push, merge, install, new dependency.
- The installer is only ever run by the tests (they use scratch homes and AGENTS_INSTALL_TEST=1). Never run install.ps1, uninstall.ps1 or sync.ps1 yourself against the real home, dry runs included.
- Per defect: check that it still exists in the code (some were fixed since; then say "already fixed by <commit>"), write or extend the test and see it fail, fix the root cause with the smallest change, see it pass. A defect that turns out to be no defect: say why, change nothing.
- Follow the neighbouring code's style. Beginner-readable: full-word names, early returns, at most two nesting levels, brief why-comments. PowerShell: approved verbs and PSScriptAnalyzer clean (tests/install/analyzer.test.mjs checks functions listed there). New helper used by install functions: test helpers that load single files may need it too.
- `installer/common.ps1` and `install.ps1` are shared between helpers: change them only where your task names a defect there or a shared function is clearly the right place; keep such edits small and name them in the report.
- docs/MANUAL.md, docs/PARITY.md: update when behaviour a user sees changes. The global rules text has no room: add nothing there.
- Tests: only the ones for what you changed, by name (`node --test --test-name-pattern='...' <file>`), wrapped as `node ~/.claude/scripts/heavy.mjs -- <cmd>` when they run longer than a few seconds; never two at a time, never a whole install test file (they take up to an hour). At the end once: `node --test tests/repo.test.mjs tests/render-fresh.test.mjs tests/parity.test.mjs tests/isolation/static.test.mjs`, and tests/install/analyzer.test.mjs when a .ps1 changed.
- Another run of installer tests and other helpers share this PC. Stop only processes you started, by PID.
- Repo files are changed with Edit/Write or a small node script kept in scratch, never by shell redirection. Scratch: `C:/Users/me/AppData/Local/Temp/claude/a4win/<your short name>/`.
- A guard may refuse a command: read its hint and take the way it names; never try to get around it. No secrets, no real names or paths of this PC in the repo.
- Commit per task on your branch, by path, message style as `git log` (area, colon, what is different now); no AI attribution lines. Look at your diff before each commit.

Report (compact): per task commit, each defect in one line (fixed / already fixed / no defect, and how it was shown), tests run with counts, shared files touched, open points, anything left running (should be nothing).
