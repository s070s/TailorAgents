# Paths and shells

| Trap | Do instead |
|---|---|
| Git Bash rewrites a leading-slash argument into a Windows path (`git grep '/root/X'` matches nothing) | `MSYS_NO_PATHCONV=1`, or drop the leading slash (`-e root/X`) |
| A bare `/` argument is rewritten too: `rg --path-separator /` receives `C:/Program Files/Git/` and fails | double it (`//`), or `MSYS_NO_PATHCONV=1` |
| `$HOME/...` or `~/...` under `MSYS_NO_PATHCONV=1`: the program gets `/c/Users/<user>/...` unconverted and reads `C:\c\Users\...` | write the home path as `C:/Users/<user>/...` (or `"$(cygpath -m ~)"/...`) in that command |
| Git Bash `/tmp` is not the Windows `/tmp` Python sees | use `<temp>` (`{{agents:temp}}`); pass `"$(cygpath -w "$p")"` to native tools |
| `/tmp/...` inside the quoted code of `node -e`, `python -c` or `pwsh -Command`: Git Bash converts plain arguments only, so the program reads `C:\tmp\...` (ENOENT; the {{agents:pre-bash-hook}} blocks it) | pass it as a plain argument (`node -e "...process.argv[1]" {{agents:temp-git-bash}}/x`, Git Bash converts it), read `process.env.TEMP` / `os.environ['TEMP']` in the code, or `"$(cygpath -m {{agents:temp-git-bash}}/x)"` (forward slashes); never `$TEMP` or `cygpath -w` inside the string: its backslashes are escapes (JS ENOENT, Python `unicodeescape` SyntaxError) |
| PowerShell vs Bash syntax mixed up (`rm -rf` in PowerShell, `$env:X` in Bash) | check which tool runs the command; PowerShell: `Remove-Item -Recurse -Force`, Bash: `rm -rf` |
| `rm -rf "$VAR"/*` blocked by a safety check (unset var = `/`) | literal absolute paths, or `"${VAR:?}"/*`; never retry through another tool to get around a block |
| `robocopy` exit 1-7 | success codes; only >= 8 is failure |
| `git add a b c` with one path that does not exist | stages NOTHING; check `git status` after every add |
| A pipe into `tail`, then `echo $?`; `a && b &` | the status is that of `tail`; the whole chain is backgrounded untracked: capture `rc=$?` on the command itself, background one command |
| A long job started with `&` or `nohup` | nobody is told when it ends and it may outlive the session: {{agents:background-mode}} |
| `bash script.sh \| head -1` where the script keeps writing and calls native tools: `echo: write error` after `head` exits, then the call hangs until its timeout | redirect to a file under `<temp>` and `head` the file; run scripts that call native tools with `< /dev/null` |
| Searching ignored folders (`.claude/`, build dirs) | {{agents:tool-bash}} `rg -uu` (`SKILL.md`, "In every run") |
| A loop that spawns one process per file (`wc` over a repo) | slow process start on Windows, can time out: use one Python (or PowerShell `[IO.File]::ReadAllText`) pass |
