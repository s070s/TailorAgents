---
name: windows-dev-env
description: "Use when Node/npm/Next.js misbehaves on Windows: slow tests or builds (antivirus), worktree node_modules, undeletable folders, headless Chrome."
---

# Windows dev environment

Node/Next.js toolchain only; scripted edits, encoding, CRLF, Git Bash paths, exit codes and process killing are skill
windows-agent-traps (overlapping recipes agree; in a Node-only repo `edit-keep-eol.mjs` is its no-Python scripted edit).

Open the matching section of `reference.md` when one applies. Script paths:
`node "{{agents:skills-dir}}/windows-dev-env/scripts/<file>"` (the quoted `$HOME` form works in PowerShell and Git Bash;
`~` does not reach node from PowerShell).

## 0. Read the project profile first
Read {{agents:project-profile}} (walk up from the working directory): shell preference, line-ending rule, temp
folder pattern, node_modules recipe, browser paths (`CHROME_PATH`, `PLAYWRIGHT_CORE`), dev-server entries. If missing,
ask once: does the repo use CRLF in the working tree; may you set TEMP/TMP to a folder outside %TEMP% (which); is
there a system Chrome. Write the profile and continue.

## Quick rules
- **Line endings:** check with `git ls-files --eol <file>` (`w/crlf` = CRLF working tree). Edit with the file-edit/write
  tools (first choice) or a node script; never `sed -i` in Git Bash (it drops the CRs). Find-and-replace in one file
  that keeps its endings and BOM:
  `node "{{agents:skills-dir}}/windows-dev-env/scripts/edit-keep-eol.mjs" --file <f> --find "<text>" --replace "<text>" [--all]`.
  Non-ASCII text: pass `--find-file`/`--replace-file` (UTF-8 files written with the file-write tool); on the command line
  it can be mangled and only reports "not found". What the script refuses and how it treats a closing newline:
  `reference.md`, Line endings.
- **Slow tests/builds:** antivirus scans `%TEMP%`, `<temp>` included. When the profile names an AV-excluded work
  folder, set `TEMP` and `TMP` to a run folder inside it for test/build/editor runs and delete it afterwards. Test
  browsers are the exception: their `TEMP`/`TMP` is always `<temp>/browser-profiles` (Git Bash
  `{{agents:temp-git-bash}}/browser-profiles`), a persistent profile only under `<temp>/browser-profiles/persistent/<project>-<purpose>`;
  the {{agents:sweep-hook}} cleans leftovers.
- **node_modules in a worktree:** a junction is for typecheck/lint/test only (bundlers refuse it); build or dev server
  needs a copy; a repo with workspaces needs parallel-helpers `worktree.mjs add --node-modules copy`. Commands:
  `reference.md`, node_modules for worktrees.
- **Remove a stubborn folder:** `node "{{agents:skills-dir}}/windows-dev-env/scripts/remove-folder.mjs" --path <folder>`
  (junction targets are not touched; dangerous folders are refused; exit 1 = something refused or still there). A folder
  with git repos in it, or a worktree holding uncommitted or branchless work, is refused, except inside `%TEMP%` (clones
  and worktrees there count as throw-away and are deleted without a warning: check them for unpushed work first): add
  `--allow-repos` only when each one is a clone or worktree you made with nothing unpushed or uncommitted, or the user
  named them for deletion. Never leave your shell's cwd inside a folder you remove. What it refuses, locks:
  `reference.md`, Deleting folders.
- **Servers:** one dev server per checkout; never `build` in a checkout while its dev server or production server
  runs (the build replaces files under it). {{agents:windows-dev-env-1}}; worktree dev servers need cwd inside
  the worktree.
- **Headless Chrome** (no browser download), or any use of the in-app browser pane (it pauses while hidden, refuses
  `about:blank` and closes with its last tab): `reference.md`, Headless Chrome.

## Done checklist
- [ ] Edited files keep their line endings (full `git diff`, not `--stat`, shows only the intended lines)
- [ ] TEMP/TMP override folders deleted after use
- [ ] No junction left that a later build will trip over; no folder left half-deleted

## Hard rules
- Never read secrets or tokens. No new packages (scripts use Node built-ins). Free tools only.
- Stop processes only by exact PID, never by name. A holder this session did not start (another session's Chrome,
  an editor): report its PID and name and ask before stopping it — killing it can break someone else's run; no
  answer → record a pending cleanup.
- Ask before deleting a folder you did not create; the user naming that folder in a request to delete it is the OK.
