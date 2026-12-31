# Processes

- No `pkill`/`pgrep` in Git Bash. List with `pwsh -NoProfile -NonInteractive -Command 'Get-Process <name>'` (bare `tasklist`/`taskkill` switches like `/FI` get rewritten as paths in Git Bash; if you need them, run them inside that pwsh call); kill by **exact PID** (`pwsh -NoProfile -NonInteractive -Command 'Stop-Process -Id <pid>'`). Killing by name or command-line pattern also kills shells, wrappers and other sessions' processes; never kill processes you did not start.
- Stopping a background task stops its wrapper, not the loop it started, which can keep respawning test processes. Kill the loop's shell, then the children, until the list stays empty.
- Network commands (git fetch/push, curl) get a `timeout`; a hung credential prompt looks like a stalled job.
- A permission classifier may deny a kill or a delete: let timeout-bounded jobs finish; do not work around the denial.
