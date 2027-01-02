# windows-dev-env — reference

## Line endings
- `git ls-files --eol <file>` → `i/lf w/crlf` means LF in the repo, CRLF on disk (core.autocrlf or .gitattributes).
- Tools that keep CRLF: the {{agents:windows-dev-env-reference-1}} tools, `scripts/edit-keep-eol.mjs`, node scripts that read → change → write
  and restore `\r\n`. Tools that strip it: Git Bash `sed -i`, `awk > file`, many heredoc rewrites.
- Damage check: `git diff --stat` shows every line of a file changed → endings flipped. To prove an edit touched only
  the intended lines, read the full `git diff` (`--stat` shows counts, not content).
- `edit-keep-eol.mjs` refuses files with mixed CRLF/LF (it would rewrite them whole) and non-UTF-8 files (they would
  come back with U+FFFD); use the file-edit tool there. Fix:
  `node -e` is unreliable in Git Bash (backslashes); write a small .mjs with the file-write tool that re-joins with `\r\n`.
- `--find-file`/`--replace-file`: a BOM is dropped, a file that is not UTF-8 is refused. Texts are matched as given first;
  only when that finds nothing are they tried without their closing newline. A closing newline in the replace file only
  is refused (it would break the line in two); `--keep-final-newline` takes both files exactly as they are.
- A closing newline in both files or in neither: when the text stands only inside lines it is left off, and the output
  says so, or how many places inside lines it did not change.
- Non-ASCII text (Greek): the console code page can mangle it on the command line, and a mangled find just reports
  "not found"; use `--find-file`/`--replace-file`.
- A fresh `git clone` can differ from an existing checkout only in endings of a few files; use the real checkout or
  `git update-index --assume-unchanged <file>` for test baselines.

## Temp folders and antivirus
- Real-time scanning of `%TEMP%` makes folder renames take seconds; e2e flows that create sites time out.
- Build/test override, only into the project's AV-excluded work folder (profile): `$env:TEMP = $env:TMP = "<excluded folder>\tmp-<id>"; New-Item -ItemType Directory -Force $env:TEMP`
  (Git Bash: `export TEMP=... TMP=...`). Delete the folder after the run. A folder under `%TEMP%` is still scanned.
- Test browsers always get `TEMP`/`TMP` = `<temp>/browser-profiles` (PowerShell `"{{agents:temp}}\browser-profiles"`);
  a persistent profile lives only under `<temp>/browser-profiles/persistent/<project>-<purpose>`; the {{agents:sweep-hook}} cleans leftovers.

## node_modules for worktrees
| need | method | can build/dev? |
|---|---|---|
| typecheck, lint, unit tests | junction: `New-Item -ItemType Junction -Path <wt>\node_modules -Target <repo>\node_modules` | no (bundlers reject it) |
| build, dev server, e2e | robocopy copy, in PowerShell: `robocopy "<repo>\node_modules" "<wt>\node_modules" /E /MT:16` (exit ≤ 7 = ok, 1 = copied) | yes |
| any of these in a repo with workspaces | parallel-helpers `worktree.mjs add --node-modules copy`: both ways above load the repo's own packages from the main checkout, not from the branch. Packages with a node_modules of their own (pnpm): run the install in the worktree instead | yes |
Run robocopy in PowerShell: Git Bash rewrites `/E` and eats the backslashes. Full form:
`robocopy "<repo>\node_modules" "<wt>\node_modules" /E /MT:16 /NFL /NDL /NJH /NJS /NP` (exit codes 0–7 are fine, 1 means
success). Turbopack/Next build and `next dev` refuse a junction.
Remove a junction before deleting the worktree: `scripts/remove-folder.mjs --path <wt>\node_modules` (a junction
`--path` is unlinked only) or `[System.IO.Directory]::Delete("<wt>\node_modules")` (link only — never add `$true`).
`Remove-Item -Recurse` on a junction can delete the TARGET. Check first: `(Get-Item <path>).LinkType` → `Junction`.

## Deleting folders
1. `node "{{agents:skills-dir}}/windows-dev-env/scripts/remove-folder.mjs" --path <folder>`. Exit 0 = gone; 1 = a
   `refused` or `locked` line (what is refused: below). `it holds <n> git repositories: …` = nothing was deleted; check each one for unpushed work
   (`git -C <repo> log HEAD --branches --not --remotes --oneline`, `git status`, `git stash list`) before `--allow-repos`.
   A `locked … (could not check or unlink: <links>; nothing deleted …)` line = a junction or symlink inside could not be removed and nothing was deleted: remove that link with `[System.IO.Directory]::Delete("<link>")` (never `$true`), then rerun.
   A `--path` that is itself a junction is unlinked only (target untouched); junctions inside are unlinked before the
   delete; long paths are emptied by mirroring; locks are reported with the likely holder. It refuses a drive root, the
   home folder (and the Users folder), the Windows, Program Files and ProgramData folders, `%TEMP%` and this client's
   folder in it, Desktop, Documents, Downloads, Pictures, Music, Videos, AppData (Local, Roaming), OneDrive and those
   folders in it, `.ssh`, `.gnupg` and the config dir (folders inside all of these may go), a main repo checkout (not a
   clone inside `%TEMP%`), a `.git` folder and a folder holding the cwd; exit 1 = something refused or still there. It
   also refuses a folder with git repos anywhere in it and names them, and a linked worktree with uncommitted changes or
   commits on no branch, tag or remote (neither inside `%TEMP%`, where clones and worktrees are throw-away). A single
   file goes only inside `%TEMP%`; elsewhere `rm` / `Remove-Item` with its ask.
2. "path too long": robocopy `/MIR` of an empty folder over it (the script does this).
3. "locked": the script names processes whose command line mentions the folder (often `chrome.exe --user-data-dir=<folder>`).
   The match ignores slash style and case. A holder this session started: `Stop-Process -Id <pid>`, retry. One it did
   not start: report PID + name and ask first (another session may use it). Still locked → after a restart; record a
   pending memory.
4. `takeown`/`icacls` rarely help with locks; don't escalate permissions.

## Git Bash vs PowerShell
- `MSYS_NO_PATHCONV=1 <cmd> /el` stops path conversion of slash arguments.
- Some CLIs are blocked by antivirus in one shell and not the other (profile says which).
- `git -C "<path with spaces>"` instead of `cd` keeps the cwd stable (cd into a worktree you later delete breaks the shell).

## Servers and builds
- One dev server per checkout (`.next` lock, port). A worktree's dev server must start with cwd inside it.
- Never `next build` / `npm run build` in a checkout whose dev or production server is running.
- Stale type errors from `.next/dev` or `tsconfig.tsbuildinfo` → delete them and rerun `tsc`.

## Headless Chrome without installs
- playwright-core: `npx playwright --version` once caches it under `%LOCALAPPDATA%\npm-cache\_npx\<hash>\node_modules\playwright-core`;
  load with `createRequire(import.meta.url)(<that folder>)`; set `PLAYWRIGHT_CORE` to pin it.
- `chromium.launch({ executablePath: process.env.CHROME_PATH })` — `CHROME_PATH` from the profile (default install:
  `C:/Program Files/Google/Chrome/Application/chrome.exe`).
- playwright-core + the system Chrome need no browser download.
- The in-app browser pane pauses animations and scrolling while hidden: use headless Chrome for anything timing-related.
  It refuses `about:blank`, and closing its last tab closes the pane: park an idle tab on `data:,` instead (2026-11-17).
- Antivirus HTTPS scanning can decompress responses: transfer sizes measured locally look bigger than real.
