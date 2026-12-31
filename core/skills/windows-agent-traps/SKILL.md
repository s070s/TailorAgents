---
name: windows-agent-traps
description: "Use for shell commands, scripted edits, git, processes on Windows: heredocs, encoding, line endings, paths. Not for Node/npm (windows-dev-env)."
---

# Windows agent traps

On Windows every layer (Git Bash/MSYS, PowerShell, Python's cp1252 default, Git's autocrlf, the agent's own tools) can silently change bytes, paths or exit codes: an edit that did nothing, a search that found nothing. **Rule: after any scripted change, verify the bytes, not the exit code.**

**Adapter (optional):** `adapters/<project>.md` lists project-specific files and processes (machine-local files, engine/tool executables, caches). A {{agents:project-profile}} found by walking up from the working directory (the profile of parallel-helpers / gated-ship; it may sit at the workspace root, above the repo) is a second source for the same facts: read it before asking.

`windows-dev-env` covers the Node/Next.js toolchain on Windows; this skill covers what agents do in any shell.

## Open the part you need
- Writing or editing files and scripts (heredocs, encoding, line endings, `jq`, multi-file edits, partial staging, renames), or searching JSON/JS for non-ASCII text -> `references/writing.md`.
- Paths or shell syntax (Git Bash path rewriting, `/tmp`, exit codes, pipes, background jobs, `git add`, slow loops, any `rm -rf` or path built from a variable) -> `references/shell.md`.
- Listing, stopping or killing processes, or a hung network command -> `references/processes.md`.

## In every run
- Write any non-trivial script, file content or commit message with the file-write tool, then run it (not a heredoc).
- Give every network command (git fetch/push, curl) a `timeout`: a hung credential prompt looks like a stalled job.
- Kill only by exact PID, and only processes you started.
- A permission classifier may deny a kill or a delete, and a safety check may block a command: do not work around it.
- The {{agents:tool-grep-glob}} tools honour `.gitignore`: inside ignored folders (`.claude/`, build dirs) they return **nothing, silently**. Do not use the {{agents:tool-grep}} tool there; use {{agents:tool-bash}} `rg -uu -n <pattern> <dir>` (the hook blocks recursive `grep`; `-uu` makes rg search ignored folders), and say so in every subagent brief.
- GUI programs launched from a tool (`explorer.exe`, editors) outlive the command; native Save/Open dialogs block until a human acts: never open them unannounced.

## Verify after every scripted change

`git diff --stat` (did the expected files change, by the expected amount?), `text_health.py` (`references/writing.md`) on touched files, run one affected test directly before trusting a mass loop.
