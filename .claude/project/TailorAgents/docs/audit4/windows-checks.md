# Checks to do on Windows (task OAP-AUD4-WIN)

| Commit | Check |
|---|---|
| 4c917ea..e8babc0 | `node tools/run-tests.mjs tests/skills/persona-skills.test.mjs` (drive letters, `/c/...` paths, short names run only there); one live try per client: "3 personas for this app" loads persona-users, "3 expert roles for this app" loads persona-roles |

## Per fixed task

| Task | Check |
|---|---|
| OAP-AUD4-W1-ADAPT-01 | changed without a Windows run |
| OAP-AUD4-W1-ADAPT-01 | Codex on Windows, trusted scratch project: [features] hooks = false in .codex/config.toml, then `codex features list` prints hooks false (probed on the Linux build only) |
| OAP-AUD4-W1-ADAPT-01 | apply_patch that adds that file is refused; one that adds an [mcp_servers.x] table passes |
| OAP-AUD4-W1-ADAPT-02 | changed without a Windows run |
| OAP-AUD4-W1-ADAPT-02 | the linked-start and adapter link tests with a real junction (they remove it with fs.unlinkSync) |
| OAP-AUD4-W1-ADAPT-02 | patch OAP-AUD4-W1-ADAPT-02.patch (installer/common.ps1, ps-check: 0 findings, no test yet): a normal install.ps1 -DryRun for each client still finds the tree; with render.mjs replaced by an empty script, install and uninstall report the issue and stop |
| OAP-AUD4-W1-ADAPT-03 | changed without a Windows run |
| OAP-AUD4-W1-ADAPT-03 | cd <config dir>; apply_patch of hooks.json by relative path is refused; the same with C:/... project paths passes |
| OAP-AUD4-W1-ADAPT-04 | changed without a Windows run |
| OAP-AUD4-W1-ADAPT-04 | run tests/opencode/guard-core.test.mjs on Windows: the test "Windows: the /c/, /cygdrive/c/ and /mnt/c/ forms ..." is skipped on Linux |
| OAP-AUD4-W1-ADAPT-04 | one live check in OpenCode: write to /c/Users/<user>/.codex/x.txt is refused, write to /c/<project>/x.txt passes |
| OAP-AUD4-W1-HOOKS-01 | changed without a Windows run |
| OAP-AUD4-W1-HOOKS-01 | run tests/hooks/pre-read.test.mjs on Windows: "a Glob pattern is read from the folder paths names too" is skipped on Linux |
| OAP-AUD4-W1-HOOKS-01 | in Copilot: a Grep limited to src in a project with an unignored .env runs; a Grep with paths = that project folder is refused |
| OAP-AUD4-W1-GUARD-29 (not on main) | Time per call of git add -A, git commit -m x and git commit -am x on the PC: one to two more git runs each, only for these commands. On Linux under load, median new minus old: git add -A +24 ms, git commit -am x +21 ms, git commit -m x +3 ms. |
| OAP-AUD4-W1-GUARD-29 (not on main) | Replay on the PC (node tools/replay-pre-bash.mjs --base <ref> --strict, also with --mode plan and bypassPermissions); here it ran on a copy of transcripts from Linux. |
| OAP-AUD4-W1-GUARD-29 (not on main) | cd src; git add .. (not joined with &&) in a repo with an unignored .env is refused on Windows only: the folder of such a cd does not resolve on Linux. |
| OAP-AUD4-W1-GUARD-21 (not on main) | not run on Windows: guard change checked on Linux with the claude render, and with the case and adapter tests of all clients; run tests/hooks/pre-bash.test.mjs there |
| OAP-AUD4-W1-GUARD-21 (not on main) | replay: tools/replay-pre-bash.mjs was not run again in the review rounds. In round 2 the 15573 different Bash commands of this container's transcripts were read by the hook of the packet base and the final one in one process: no verdict differs. Run the replay over the PC's history, Bash and PowerShell, in the three modes |
| OAP-AUD4-W1-GUARD-30 (not on main) | not run on Windows: guard change checked on Linux with the claude render, and with the case and adapter tests of all clients; run tests/hooks/pre-bash.test.mjs there |
| OAP-AUD4-W1-GUARD-30 (not on main) | replay: tools/replay-pre-bash.mjs was not run again in the review rounds. In round 2 the 15573 different Bash commands of this container's transcripts were read by the hook of the packet base and the final one in one process: no verdict differs. Run the replay over the PC's history, Bash and PowerShell, in the three modes |
| OAP-AUD4-W1-GUARD-06 (not on main) | not run on Windows: guard change checked on Linux with the claude render, and with the case and adapter tests of all clients; run tests/hooks/pre-bash.test.mjs there |
| OAP-AUD4-W1-GUARD-06 (not on main) | replay: tools/replay-pre-bash.mjs was not run again in the review rounds. In round 2 the 15573 different Bash commands of this container's transcripts were read by the hook of the packet base and the final one in one process: no verdict differs. Run the replay over the PC's history, Bash and PowerShell, in the three modes |
| OAP-AUD4-W2-GUARD-34 (not on main) | not run on Windows: guard change checked on Linux with the claude render, and with the case and adapter tests of all clients; run tests/hooks/pre-bash.test.mjs there |
| OAP-AUD4-W2-GUARD-34 (not on main) | replay: tools/replay-pre-bash.mjs was not run again in the review rounds. In round 2 the 15573 different Bash commands of this container's transcripts were read by the hook of the packet base and the final one in one process: no verdict differs. Run the replay over the PC's history, Bash and PowerShell, in the three modes |
| OAP-AUD4-W1-GUARD-10 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <packet base> --strict, exit 0, no new block, ask or allow (67 'changed rules' are only the unfilled placeholder of the unrendered base text). The same commands through the Windows shim, base against new: 0 differences. A replay on the owner's PC is still worth doing: these transcripts hold hardly any PowerShell. |
| OAP-AUD4-W1-GUARD-10 (not on main) | Round 2 replay in the wrapper, scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <round 1 head> --strict: 0 new blocks, 0 new allows. Through the Windows shim, round 1 against now: 0 differences. |
| OAP-AUD4-W1-GUARD-10 (not on main) | Round 3: 3035 shell commands of transcripts and trials through the Windows shim, round 2 against now: 0 differences. A replay on the owner's PC is still worth doing. |
| OAP-AUD4-W1-GUARD-37 (not on main) | On a Windows PC run tests/hooks/pre-bash.test.mjs: the new cases with "cwd": "@@REPO_WIN@@" are skipped on Linux, because the hook follows a cd only from a drive path; here they were proved only through the shim. |
| OAP-AUD4-W1-GUARD-37 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <packet base> --strict, exit 0, no new block, ask or allow (67 'changed rules' are only the unfilled placeholder of the unrendered base text). The same commands through the Windows shim, base against new: 0 differences. A replay on the owner's PC is still worth doing: these transcripts hold hardly any PowerShell. |
| OAP-AUD4-W1-GUARD-37 (not on main) | Round 2 replay in the wrapper, scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <round 1 head> --strict: 0 new blocks, 0 new allows. Through the Windows shim, round 1 against now: 0 differences. |
| OAP-AUD4-W1-GUARD-37 (not on main) | Round 3: 3035 shell commands of transcripts and trials through the Windows shim, round 2 against now: 0 differences. A replay on the owner's PC is still worth doing. |
| OAP-AUD4-W1-GUARD-38 (not on main) | On a Windows PC run tests/hooks/pre-bash.test.mjs: the new cases with "cwd": "@@REPO_WIN@@" are skipped on Linux, because the hook follows a cd only from a drive path; here they were proved only through the shim. |
| OAP-AUD4-W1-GUARD-38 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <packet base> --strict, exit 0, no new block, ask or allow (67 'changed rules' are only the unfilled placeholder of the unrendered base text). The same commands through the Windows shim, base against new: 0 differences. A replay on the owner's PC is still worth doing: these transcripts hold hardly any PowerShell. |
| OAP-AUD4-W1-GUARD-38 (not on main) | Round 2 replay in the wrapper, scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <round 1 head> --strict: 0 new blocks, 0 new allows. Through the Windows shim, round 1 against now: 0 differences. |
| OAP-AUD4-W1-GUARD-38 (not on main) | Round 3: 3035 shell commands of transcripts and trials through the Windows shim, round 2 against now: 0 differences. A replay on the owner's PC is still worth doing. |
| OAP-AUD4-W2-GUARD-64 (not on main) | On a Windows PC run tests/hooks/pre-bash.test.mjs: the new cases with "cwd": "@@REPO_WIN@@" are skipped on Linux, because the hook follows a cd only from a drive path; here they were proved only through the shim. |
| OAP-AUD4-W1-GUARD-11 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base 6bb0812 --strict, and again with --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (the 'changed rules' are only the unfilled placeholder of the unrendered base text). Base is the head this packet started on, not the packet file's base 6dbf0e1, which also holds the packet before it. |
| OAP-AUD4-W1-GUARD-11 (not on main) | A replay on the owner's PC is still worth doing: these transcripts hold little PowerShell. |
| OAP-AUD4-W1-GUARD-11 (not on main) | Fix round 2: replay in the wrapper with 1800 shell commands of this container's transcripts against f1daa2f, --strict, plain, --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (log gc2r2-rp) |
| OAP-AUD4-W1-GUARD-12 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base 6bb0812 --strict, and again with --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (the 'changed rules' are only the unfilled placeholder of the unrendered base text). Base is the head this packet started on, not the packet file's base 6dbf0e1, which also holds the packet before it. |
| OAP-AUD4-W1-GUARD-12 (not on main) | A replay on the owner's PC is still worth doing: these transcripts hold little PowerShell. |
| OAP-AUD4-W1-GUARD-12 (not on main) | Fix round 2: replay in the wrapper with 1800 shell commands of this container's transcripts against f1daa2f, --strict, plain, --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (log gc2r2-rp) |
| OAP-AUD4-W2-GUARD-62 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base 6bb0812 --strict, and again with --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (the 'changed rules' are only the unfilled placeholder of the unrendered base text). Base is the head this packet started on, not the packet file's base 6dbf0e1, which also holds the packet before it. |
| OAP-AUD4-W2-GUARD-62 (not on main) | A replay on the owner's PC is still worth doing: these transcripts hold little PowerShell. |
| OAP-AUD4-W2-GUARD-62 (not on main) | On a Windows PC run tests/hooks/pre-bash.test.mjs: the new cases with "cwd": "@@REPO_WIN@@" are skipped on Linux, because the hook follows a cd only from a drive path; here they were proved only through the shim. |
| OAP-AUD4-W2-GUARD-62 (not on main) | Fix round 2: replay in the wrapper with 1800 shell commands of this container's transcripts against f1daa2f, --strict, plain, --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (log gc2r2-rp) |
| OAP-AUD4-W1-GUARD-40 (not on main) | Replay ran here in the wrapper on a scratch folder with 1800 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base 6bb0812 --strict, and again with --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (the 'changed rules' are only the unfilled placeholder of the unrendered base text). Base is the head this packet started on, not the packet file's base 6dbf0e1, which also holds the packet before it. |
| OAP-AUD4-W1-GUARD-40 (not on main) | A replay on the owner's PC is still worth doing: these transcripts hold little PowerShell. |
| OAP-AUD4-W1-GUARD-40 (not on main) | Fix round 2: replay in the wrapper with 1800 shell commands of this container's transcripts against f1daa2f, --strict, plain, --mode plan and --mode bypassPermissions: exit 0 each time, 0 new blocks, 0 new allows (log gc2r2-rp) |
| OAP-AUD4-W1-GUARD-01 | The 10 cases with "cwd": "@@REPO_WIN@@" (cd core; git checkout policy and the like) are skipped on Linux, because the hook follows a relative cd only from a drive path: run tests/hooks/pre-bash.test.mjs on Windows. Here they were tried with a c:/ shim only. |
| OAP-AUD4-W1-GUARD-02 | Replay ran here in the wrapper on the state after the round 1 fix, over 6000 unique commands of this container only (all Bash, mode default): 0 new blocks, 0 new asks, 0 new allows, 0 errors. Run it on Windows over the PowerShell history too, and with --mode plan and --mode bypassPermissions. |
| OAP-AUD4-W1-GUARD-34 | A cd into a folder held by such a variable (if a; then d=~/@config dir@; cd $d; rm -f settings.json; fi) and mv of the home folder in one are refused with drive paths only; seen here with a Windows path shim, not on Windows: run tests/hooks/pre-bash.test.mjs there. |
| OAP-AUD4-W1-GUARD-34 | Replay ran here, against a scratch folder holding only the 9005 shell commands of this container's transcripts (deleted afterwards): node tools/replay-pre-bash.mjs --base <start commit bf90169> --strict --limit 9005, mode default: 1 new block, 2 new allows (asks before), 0 new asks, errors or timeouts. New block: a python heredoc whose code names ${HOME:?}/.codex/x, refused as $HOME/.codex/x is. New allows: see OAP-AUD4-W1-GUARD-46. Against the packet base only the first 3000 were replayed: 0 new blocks, 0 new allows. Both ran before the last comment-only change; the packet-base run was also before the xargs commit. Few of the commands are PowerShell: run the replay on the owner's PC too, also with --mode plan and --mode bypassPermissions, which were not run here. |
| OAP-AUD4-W1-GUARD-33 | The listings ran here on Linux only (rg, git, a stand-in for fd; no real fd): run tests/hooks/pre-bash.test.mjs on Windows, where rg and git print back-slash or slash names and fd is a real program |
| OAP-AUD4-W1-GUARD-33 | Replay ran here on a scratch folder holding only the 4494 shell commands of this container's transcripts that have a pipe into a block or xargs, a $( ), read, for or Get-Content (deleted afterwards), in four parts: node tools/replay-pre-bash.mjs --strict, mode default. Against 5c25682 (before this packet) with the final code: 0 new blocks, 0 new allows, 0 new asks, errors or timeouts; the changed rules are only the base hook's unrendered wait-hint text. Against the packet base e8babc0 (just before two last small edits): 1 new block and 2 new allows, all from the chain's earlier packets |
| OAP-AUD4-W1-GUARD-33 | Replay with --mode plan and --mode bypassPermissions was not run here, and few of the commands are PowerShell: run it on the owner's PC too |
| OAP-AUD4-W1-GUARD-33 | Changed without a Windows run: fd . /c/<repo>/keys \| xargs cat, git ls-files /c/<repo>/keys \| xargs cat and the same below /tmp must be refused with a key file in the folder (programPath gives fd.exe and git.exe the Windows path) |
| OAP-AUD4-W1-GUARD-33 | ls keys/* \| grep ^keys/ \| xargs cat in Git Bash must be refused (names as typed, with /) |
| OAP-AUD4-W1-GUARD-33 | Fix round 2 changed without a Windows run: $p = Resolve-Path $_; gc $p, $ts = $f \| ? { $_ -like '*.ts' }; gc $ts and if (-not (git status --porcelain)) on real PowerShell in a repo with a changed key file |
| OAP-AUD4-W1-GUARD-20 | The listings ran here on Linux only (rg, git, a stand-in for fd; no real fd): run tests/hooks/pre-bash.test.mjs on Windows, where rg and git print back-slash or slash names and fd is a real program |
| OAP-AUD4-W1-GUARD-20 | Replay with --mode plan and --mode bypassPermissions was not run here, and few of the commands are PowerShell: run it on the owner's PC too |
| OAP-AUD4-W1-GUARD-02 | changed without a Windows run: the case lists also ran here with paths mapped to C:\, not on Windows |
| OAP-AUD4-W1-GUARD-02 | replay-pre-bash.mjs --strict, mode default, on a scratch copy with only the shell commands of this container: 11990 unique commands against 32e5cff on the tree before the PowerShell half of the git checkout ask and the test-case clean-up were folded in, and 2998 against e8babc0 on the final commit: 0 new blocks, asks, allows, errors or timeouts. None is a PowerShell command and --mode plan and bypassPermissions were not run: run the replay on the PC in all three modes |
| OAP-AUD4-W1-GUARD-34 | changed without a Windows run: the case lists also ran here with paths mapped to C:\, not on Windows |
| OAP-AUD4-W1-GUARD-19 | changed without a Windows run: the case lists also ran here with paths mapped to C:\, not on Windows |
| OAP-AUD4-W1-GUARD-33 (not on main) | changed without a Windows run: replay-pre-bash.mjs --strict in all three modes on the PC (PowerShell forms above all) |
| OAP-AUD4-W1-GUARD-20 (not on main) | changed without a Windows run |
| OAP-AUD4-W1-INST-01 | clients/copilot/install.ps1: changed without a Windows run |
| OAP-AUD4-W1-INST-01 | node tools/run-tests.mjs tests/install/copilot.test.mjs (the two new "install copilot finishes when the subagents ..." tests have never run) |
| OAP-AUD4-W1-SCRIPTS-01 | node tools/run-tests.mjs tests/skills/gated-push.test.mjs tests/skills/ci-scripts.test.mjs (new steps run through cmd.exe there) |
| OAP-AUD4-W1-SKRUN-01 | node tools/run-tests.mjs tests/skills/skill-scripts.test.mjs: the new verdict.sh test runs real node --test through Git Bash (LC_ALL=C and C.UTF-8) |
| OAP-AUD4-W1-SKRE-01 | node tools/run-tests.mjs tests/core/re-verify.test.mjs (every test of this file skips in the Linux wrapper because uv is missing there) |
| OAP-AUD4-W1-SKREST-01 | node tools/run-tests.mjs tests/skills/skill-scripts.test.mjs where playwright-core and Chrome are found (the browser test skips without them) |
| OAP-AUD4-W1-SKREST-01 | one page-compare of a real live site against its unchanged build: must stay N/N identical; if every picture differs, the host recompresses them (--no-image-bytes) |
| OAP-AUD4-W1-SKREST-02 | node tools/run-tests.mjs tests/skills/script-fixes.test.mjs: the remove-folder tests with real junctions (repos, .git, bare repo, worktree, clones in the temp folder) |
| OAP-AUD4-W1-SKREST-02 | With %TEMP% as a short (8.3) name: a folder with a clone in it, given by its long path under the temp folder, is deleted without --allow-repos |
| OAP-AUD4-W2-ADAPT-02 | $p = '<settings file with a dummy token>'; [IO.File]::ReadAllText($p) is refused and Test-Path (Join-Path $HOME '.claude.json') passes on the PC |
| OAP-AUD4-W2-ADAPT-02 | tools/replay-pre-bash.mjs --strict (also with --mode plan and --mode bypassPermissions): this container has no transcripts |
| OAP-AUD4-W2-ADAPT-10 | tests/hooks/pre-bash.test.mjs: every "credential store" case of the opencode client passes |
| OAP-AUD4-W2-ADAPT-12 | OpenCode 2.3 with shell set to a bash.exe path that does not exist: git push in a scratch repo without a remote shows its dialog on the first call |
| OAP-AUD4-W2-ADAPT-13 | OpenCode: switch the main session from build to plan, start a subagent by a slash command at once: its project write is refused |
| OAP-AUD4-W2-ADAPT-02 | changed without a Windows run: clients/claude/install.ps1, clients/codex/install.ps1 (step texts) |
| OAP-AUD4-W2-ADAPT-02 | path forms of the settings-file refusal on the PC: drive form, Git Bash form, after cd <config dir> && |
| OAP-AUD4-W2-ADAPT-02 | round 1: Get-Content <file> \| Select-Object -Skip n -First m, $c = ... \| ConvertFrom-Json; $c.<key>, and ForEach-Object { $_.<key> } on a settings file with a dummy token on the PC |
| OAP-AUD4-W2-ADAPT-02 | round 2: Get-Item <file> \| Get-Content, Get-Content (Join-Path <dir> <name>) and Get-Content <file> \| % { $i = 0 } { "$i $_" } on a settings file with a dummy token on the PC |
| OAP-AUD4-W2-ADAPT-04 | One exec_command with a workdir on Windows with a logging hook: is the workdir in the payload's cwd there too |
| OAP-AUD4-W2-ADAPT-04 | A workdir of the temp folder in a session of another folder is refused (the test asserts it on Windows only) |
| OAP-AUD4-W2-ADAPT-05 | Get-Content and cat of ~/.copilot/providers.json and of a file below ~/.copilot/mcp-secrets/ in drive, Git Bash and 8.3 short forms are refused |
| OAP-AUD4-W2-ADAPT-05 | whether Copilot's PascalCase Read payload carries view_range under that name (a view of a line range with a logging hook) |
| OAP-AUD4-W2-ADAPT-06 | the refusal with a drive path and with backslashes in the Copilot CLI on the PC |
| OAP-AUD4-W2-ADAPT-08 | Copilot CLI: log one PreToolUse payload each of ask_user, task, update_todo and web_search and compare tool_name and the input fields (todos as text) with the table in docs/CLIENT-FACTS.md |
| OAP-AUD4-W2-ADAPT-10 | run tests/hooks/pre-bash.test.mjs: every "credential store" case of the opencode client passes |
| OAP-AUD4-W2-ADAPT-11 | OpenCode 2.3: two sessions with an open dialog each (git push in a scratch repo without a remote, rm of a scratch file); answer the first with always; the second dialog stays open and nothing runs |
| OAP-AUD4-W2-ADAPT-12 | OpenCode 2.3 with shell set to a bash.exe path that does not exist: Start-Process git stash prints the hook pre-bash refusal and fails, git status runs |
| OAP-AUD4-W2-ADAPT-12 | OpenCode 2.3: change shell in a project's opencode.json while it runs; the next command is checked for the new shell |
| OAP-AUD4-W2-ADAPT-13 | OpenCode: start a subagent from build that writes a file after a pause, switch the main session to plan and send a message: the subagent's write still goes through; the other way round it is still refused |
| OAP-AUD4-W2-HOOKS-07 | pre-read: Grep with path C:\Users\me\repo\web\..\web and glob ../web/** from the folder web, whose .env the .gitignore above hides: refused |
| OAP-AUD4-W2-HOOKS-02 | `node tools/run-tests.mjs tests/hooks/post-edit-write.test.mjs` on Windows (.cmd shims and their working directory); an edit in a project whose .venv lies in a subfolder runs that ruff.exe |
| OAP-AUD4-W2-HOOKS-05 | `node tools/run-tests.mjs tests/hooks/post-edit-write.test.mjs tests/hooks/hook-lib.test.mjs` on Windows: the stand-in rustfmt.cmd gets its stdin through the worker thread of proc.js, which does not run on Linux |
| OAP-AUD4-W2-HOOKS-05 | edit a CRLF .rs file and an LF one with the real rustfmt.exe: each keeps its line endings |
| OAP-AUD4-W2-HOOKS-07 | pre-read: a Grep with a slashed glob in a folder reached by another spelling (case, junction) on Windows |
| OAP-AUD4-W2-HOOKS-07 | pre-read: Grep with path . and glob !node_modules/** in a folder below a repo's top whose .gitignore hides its .env: refused with rg 14, allowed with rg 15 |
| OAP-AUD4-W2-HOOKS-08 | how an empty or failed standard input reads in Node on Windows (EOF, EAGAIN): start a guard with no input and with a closed one, expect exit 2 and a line in hooks.log |
| OAP-AUD4-W2-HOOKS-09 | run tests/hooks/sweep.test.mjs on Windows: "sweep: ends a real orphaned CPU burner by PID" is skipped on Linux |
| OAP-AUD4-W2-HOOKS-11 | with a live Git Bash job such as find src -name '*.log' or ./t.sh 'a b' started by a client, run the sweep with AGENT_SWEEP_DRY set and the stop-stale-processes listing: the job must not be named |
| OAP-AUD4-W2-HOOKS-12 | git add ~/<repo>/game.iso in Git Bash and in PowerShell on Windows: refused; git add ~/<repo>/notes.md: allowed |
| OAP-AUD4-W2-HOOKS-13 | in a project with AGENTS.local.md start Codex and Copilot and ask for a rule that is only in that file: both know it |
| OAP-AUD4-W2-HOOKS-14 | with a file held open in a browser-profiles folder of the client's temp folder that is over an hour old: node <config dir>/hooks/cc/sweep.js --report prints its load line with "still locked 1" about 0.6 s later than without the folder; a plain run ends about 20 s later |
| OAP-AUD4-W2-INST-09 | changed without a Windows run: `node tools/run-tests.mjs tests/install/uninstall.test.mjs` |
| OAP-AUD4-W2-INST-10 | changed without a Windows run: `node tools/run-tests.mjs tests/install/uninstall.test.mjs` |
| OAP-AUD4-W2-INST-10 | when OAP-AUD4-W2-INST-11.patch is applied: give the question in Test-GoAhead (installer/remove.ps1) the same limit as the last line (`programs, tools and plugins that winget, npm, mise, PowerShell or Claude Code uninstall do not, and come back only with a new install`) |
| OAP-AUD4-W2-INST-06 | changed without a Windows run: `node tools/run-tests.mjs tests/install/install.test.mjs tests/install/codex.test.mjs`; the new test reads (never writes) this PC's user PATH and needs one entry in it |
| OAP-AUD4-W2-INST-01 | changed without a Windows run: `node tools/run-tests.mjs tests/install/toolkit.test.mjs`; `setup.ps1 -DryRun -Only cpp:-llvm` lists no llvm |
| OAP-AUD4-W2-INST-02 | changed without a Windows run: `node tools/run-tests.mjs tests/skills/tailor-cv-convert.test.mjs` on a PC with LibreOffice; the new test with a TEMP path holding a space, # and % must pass. |
| OAP-AUD4-W2-INST-03 | changed without a Windows run: `node tools/run-tests.mjs tests/skills/windows-pc-diagnose.test.mjs`; one real run of collect.ps1 on a healthy PC shows no `not read` text (that is, all five providers are known there and 'no events' carries the id NoMatchingEventsFound) |
| OAP-AUD4-W2-INST-04 | changed without a Windows run: `node tools/run-tests.mjs tests/install/apps.test.mjs`; an install on a PC with a set Git identity prints no such step |
| OAP-AUD4-W2-INST-05 | changed without a Windows run: `node tools/run-tests.mjs tests/install/install.test.mjs`; on a PC (or VM) without Node `install.ps1 -Clients all -DryRun` ends with exit 0 and one note per client |
| OAP-AUD4-W2-INST-06 | changed without a Windows run: `node tools/run-tests.mjs tests/install/install.test.mjs`; a real first install lists the step before the sign-in, a second run without changes does not |
| OAP-AUD4-W2-INST-07 | changed without a Windows run: `node tools/run-tests.mjs tests/install/sync-claude.test.mjs tests/install/sync-codex.test.mjs tests/install/sync-opencode.test.mjs tests/install/sync-copilot.test.mjs` |
| OAP-AUD4-W2-INST-08 | changed without a Windows run: the four sync test files as for INST-07; the older tests that match the refusal text must still pass |
| OAP-AUD4-W2-TOOLS-01 | changed without a Windows run: `node tools/run-tests.mjs tests/install/codex.test.mjs` |
| OAP-AUD4-W2-TOOLS-02 | changed without a Windows run: `node tools/run-tests.mjs tests/install/sync-codex.test.mjs` |
| OAP-AUD4-W2-INST-09 | changed without a Windows run: `node tools/run-tests.mjs tests/install/uninstall.test.mjs` |
| OAP-AUD4-W2-INST-10 | changed without a Windows run: tests/install/uninstall.test.mjs; look at the question once in a console (it is one long line) |
| OAP-AUD4-W2-INST-11 | changed without a Windows run: `node tools/run-tests.mjs tests/install/uninstall.test.mjs` |
| OAP-AUD4-W2-INST-11 | in a real console: `uninstall.ps1 -Clients claude -DryRun` without -Parts: the keep-all question, the part questions and the one list appear, and the plan shows what was picked |
| OAP-AUD4-W2-SCRIPTS-03 | heavy --cache with ../wt-*/file in a Windows checkout (drive paths, backslashes): changed without a Windows run |
| OAP-AUD4-W2-SCRIPTS-07 | gated-push.mjs with a piped output whose caller is ended by TaskStop: changed without a Windows run (a closed pipe may report another error code there) |
| OAP-AUD4-W2-SCRIPTS-02 | changed without a Windows run: with a live `node -e` process whose text holds an arrow, a bullet and a curly quote, `heavy.mjs -- "echo ok"` must not print "could not read the process list"; the PowerShell helper with the UTF-8 line must still not count as a running job of another heavy.mjs |
| OAP-AUD4-W2-SCRIPTS-03 | the two named tests on Windows: drive letters, /c/ paths and 8.3 names in the comparison of checkout roots were not run there |
| OAP-AUD4-W2-SCRIPTS-03 | a worktree whose node_modules is a junction to the main checkout: `heavy.mjs --cache -- "node node_modules/<tool> ..."` keeps the cache (lstat of a junction and git check-ignore on it were not run there) |
| OAP-AUD4-W2-SCRIPTS-03 | `heavy.mjs --cache -- 'cmd //c "cd /d ..\<other checkout> && ..."'` prints the cache-off reason |
| OAP-AUD4-W2-SCRIPTS-05 | exit 141 for `yes \| head -1` in Git Bash (the named test checks it) |
| OAP-AUD4-W2-SCRIPTS-07 | changed without a Windows run: the three named tests on Windows (the launcher starts the script detached there) |
| OAP-AUD4-W2-SCRIPTS-07 | start land.mjs with a long --gate and --no-push on a scratch repo as a background task of each client and stop the task: main stays unchanged and the gate processes are gone |
| OAP-AUD4-W2-SCRIPTS-07 | the same landing left alone to its end from Git Bash and from pwsh is not stopped (the parent pid stays alive while the shell waits) |
| OAP-AUD4-W2-SCRIPTS-09 | changed without a Windows run: the gated-push pipe test on Windows (cmd.exe reading: ^\| is no pipe, a \| inside single quotes is one) |
| OAP-AUD4-W2-SCRIPTS-23 | gated-push.mjs on Windows: --chain "cd /d web && npm test" and --chain "set CI=1 && npm test" exit 2 with the --step hint; --step "cd /d web && node check.mjs" runs in web (cmd.exe); --chain "cd web \|\| exit /b 1 && npm test" and --chain "cd web >nul 2>&1 && npm test" exit 2 too, with the hint without the \|\| exit |
| OAP-AUD4-W2-SCRIPTS-23 | tests/skills/gated-push.test.mjs on Windows |
| OAP-AUD4-W2-SKRE-01 | node tools/run-tests.mjs tests/core/re-scripts.test.mjs (its Python tests skip in the Linux wrapper without a uv shim; here they passed with a shim that calls python3 3.13) |
| OAP-AUD4-W2-SKRE-02 | ilspycmd --dump-package -o <out> <exe> on a .NET single-file app writes its .dll files; if it does, drop "not run yet" in re-managed/SKILL.md |
| OAP-AUD4-W2-SKRE-04 | analyzeHeadless.bat ... -postScript DecompileExport.java <out> - 20 600 -deleteProject: the export ends with "reached max_funcs=20", has no "filter" line and the project is deleted |
| OAP-AUD4-W2-SKRE-08 | node tools/run-tests.mjs tests/core/re-scripts.test.mjs (its Python tests skip in the Linux wrapper without a uv shim; here they passed with a shim that calls python3 3.13) |
| OAP-AUD4-W2-SKRE-11 | uv run --no-project python -I check_tools.py --json on a PC with 7-Zip, Wireshark and QEMU from the toolkit: have holds 7z, wireshark, tshark and qemu-system-arm, and not_on_path gives paths that start the tools (the test sets os.name to "nt" on Linux, no real install folder was seen) |
| OAP-AUD4-W2-SKRE-20 | parity.py, Windows branch of the timeout (job object, taskkill, os._exit) changed without a Windows run: run tests/core/re-verify.test.mjs there; the test with R4-SKREB-03 must pass in under 30 s and hang or fail on 360cbf6 |
| OAP-AUD4-W2-SKRE-20 | parity.py: a small native launcher (a .exe or .cmd that starts a 40 s child and ends at once) as rebuilt program, timeout 2: the child must be gone after the run; if it lives on, the gap between start and assignment matters and the program has to start suspended |
| OAP-AUD4-W2-SKRE-22 | parity.py, Windows branch of the lock and of os.replace changed without a Windows run: the test with R4-SKREB-05 must pass there and leave only PARITY.md in the folder |
| OAP-AUD4-W2-SKREST-03 | node tools/run-tests.mjs tests/skills/git-history-ops.test.mjs (the new cases use a pre-commit hook written as a sh script) |
| OAP-AUD4-W2-SKREST-04 | node tools/run-tests.mjs tests/skills/git-history-ops.test.mjs (the new cases use a pre-commit hook written as a sh script) |
| OAP-AUD4-W2-SKREST-07 | changed without a Windows run: node tools/run-tests.mjs tests/skills/stop-stale-processes.test.mjs tests/hooks/sweep.test.mjs |
| OAP-AUD4-W2-SKREST-07 | a real job of an open session that runs a polling script (sleep 60 inside the file) shows sleep.exe below it and is an ASK line |
| OAP-AUD4-W2-SKREST-08 | changed without a Windows run: node tools/run-tests.mjs tests/skills/stop-stale-processes.test.mjs tests/hooks/sweep.test.mjs |
| OAP-AUD4-W2-SKREST-08 | an editor opened from a leftover job shell is named in an ASK line |
| OAP-AUD4-W2-SKREST-09 | changed without a Windows run: node tools/run-tests.mjs tests/skills/stop-stale-processes.test.mjs tests/hooks/sweep.test.mjs |
| OAP-AUD4-W2-SKREST-11 | changed without a Windows run: node tools/run-tests.mjs tests/skills/stop-stale-processes.test.mjs tests/hooks/sweep.test.mjs |
| OAP-AUD4-W2-SKREST-11 | the test "--stop stops a real process by its PID ..." runs only on Windows and its call was changed |
| OAP-AUD4-W2-SKREST-13 | the skill text names `winget search poppler`; that winget lists a Poppler package was not checked here |
| OAP-AUD4-W2-SKREST-23 | On a PC without CPython: run the text_health.py, safe_edit.py, batch_plan.py, pair_scan.py and stop_math.py commands as the skills give them; each must start through uv. |
| OAP-AUD4-W2-SKREST-26 | remove-folder.mjs with scratch folders only (USERPROFILE set to a scratch home for that one run): the 8.3 short name of the scratch home, a path through a subst drive and the 8.3 name of a scratch .git folder must each print "refused" and delete nothing. |
| OAP-AUD4-W2-SKREST-27 | Run both jq commands of windows-pc-diagnose section 2 on a real report, in PowerShell 7 and in Git Bash. |
| OAP-AUD4-W2-SKREST-28 | On a throwaway registry key: a value added after reg export must stay after reg import and be gone after the described undo. |
| OAP-AUD4-W2-SKREST-28 | On a throwaway service with delayed start: (Get-Service <name>).StartupType in pwsh must show AutomaticDelayedStart, and Set-Service with that value must bring the delay back. |
| OAP-AUD4-W2-SKREST-31 | tests/skills/script-fixes.test.mjs and tests/skills/skill-pipeline.test.mjs pass on Windows; the drive root test also asks about Q:\ there. |
| OAP-AUD4-W2-SKRUN-03 | flake-triage: repeat_run.sh 1 -p '^ *(✔ <name> \(\|ok [0-9]+ - <name>$)' -- node --test <file> passes in Git Bash (the ✔ in an argument was only tried on Linux) |
| OAP-AUD4-W2-SKRUN-04 | repeat_run.sh 3 -P 2 -- node --test <a file with one quick test> prints no warning in Git Bash |
| OAP-AUD4-W2-SKRUN-03 | node tools/run-tests.mjs tests/skills/skill-scripts.test.mjs in Git Bash on Windows: the two new repeat_run.sh tests pass (the path to verdict.sh is built from a path with backslashes) |
| OAP-AUD4-W2-SKRUN-04 | node tools/run-tests.mjs tests/skills/skill-scripts.test.mjs in Git Bash on Windows: the -L, -P and "leaves no noise copy" tests pass; they count shells through /proc of Git Bash |
| OAP-AUD4-W2-SKRUN-04 | repeat_run.sh 1 -L 2 -- sleep 5 in Git Bash: two bash.exe use a core each and are gone after the last line |
| OAP-AUD4-W2-SKRUN-06 | verdict.sh -- dotnet test --filter FullyQualifiedName~Nmae on a real test project prints VERDICT FAIL (... 0 tests ran ...); the same with a right filter prints PASS |
| OAP-AUD4-W2-SKRUN-09 | In a project with pytest only in .venv\Scripts: the plan prints .venv/Scripts/pytest -q, and node <config dir>/scripts/heavy.mjs -- .venv/Scripts/pytest -q runs it in Git Bash and with --pwsh |
| OAP-AUD4-W2-SKRUN-09 | The benchmark line hyperfine -N ... ".venv/Scripts/python <app>" starts the project's python |
| OAP-AUD4-W2-SKRUN-09 | A project with c8 only in node_modules\.bin (c8.cmd): the printed npx c8 command runs |
| OAP-AUD4-W2-SKRUN-10 | The printed script analyzer command through heavy.mjs in Git Bash: exit 1 in a folder with a finding, exit 0 in a clean one |
| OAP-AUD4-W2-SKRUN-11 | node tools/run-tests.mjs tests/skills/skill-pipeline.test.mjs on Windows: the three new worktree remove tests pass (the robocopy branch runs only there; the link test needs the right to create symbolic links) |
| OAP-AUD4-W2-SKRUN-11 | worktree.mjs remove on a clean worktree with a path longer than 260 characters still removes it |
| OAP-AUD4-W2-SKRUN-12 | run tests/skills/skill-pipeline.test.mjs on Windows (path comparison of nested worktrees, a node_modules junction must not count as an ignored file) |
| OAP-AUD4-W2-SKRUN-13 | run tests/skills/skill-pipeline.test.mjs on Windows: the robocopy half (junctions copied as real folders, then replaced by junctions) ran here only in a simulation |
| OAP-AUD4-W2-SKRUN-18 | run tests/skills/skill-pipeline.test.mjs on Windows: worktree.mjs remove on a worktree with an ignored node_modules junction, target file still there |
| OAP-AUD4-W2-SKRUN-19 | run tests/skills/skill-pipeline.test.mjs on Windows (Git Bash: paths of git rev-parse --path-format=absolute) |
| OAP-AUD4-W2-SKRUN-20 | run tests/skills/skill-pipeline.test.mjs and tests/skills/long-run-skills.test.mjs on Windows (Git Bash xargs, awk and kill -9 of a run's shell) |
| OAP-AUD4-W2-SKTECH-01 | optional: print the local offset of a .NET and a Python one-liner with TZ=UTC and TZ=Europe/Berlin and compare with testing.md Verify |
| OAP-AUD4-W2-TEXT-01 | Create a file named nul and a folder named nul through a \\?\ path, then in pwsh run the two commands of the rule (`cmd /c del /f /q "\\?\<path>"` for the file, `cmd /c rd /s /q "\\?\<path>"` for the folder): both must be gone |
| OAP-AUD4-W2-TEXT-04 | Codex on Windows: `node -e 'setTimeout(()=>{},45000)'` (the guard refuses Start-Sleep 45 and other sleeps) must come back after about 30 s with a session_id (or a cell ID), and write_stdin with empty chars (or wait) must then give exit code 0 without a guard refusal |
| OAP-AUD4-W2-TEXT-05 | Copilot on Windows: type `! $PSVersionTable.PSVersion` at the prompt: it must run in PowerShell; ask the agent whether it sees the output (help text and online reference disagree) |
| OAP-AUD4-W2-TEXT-05 | Copilot on Windows: a lone `$` and Enter opens cmd.exe, and `pwsh` starts there |
| OAP-AUD4-W2-TEXT-06 | Copilot on Windows (CLI 1.0.117): in a repo whose AGENTS.md holds a made-up rule, let the main agent start `implementer` and then `searcher` and ask each for that rule: the implementer knows it, the searcher does not, and neither agent file gives a warning |
| OAP-AUD4-W2-TEXT-08 | changed without a Windows run: clients/opencode/install.ps1 (text of the GITHUB_MCP_TOKEN step only; ps-check: 0 findings) |
| OAP-AUD4-W2-TEXT-08 | OpenCode on Windows: with the skill's example in a project's opencode.json, `opencode mcp list` in that folder shows playwright on; with only "disabled": false it stays off |
| OAP-AUD4-W2-DOCS-02 | Codex on Windows: ask for `pwsh` in a terminal session (tty true): the call is refused with the hint 'started bare'; `pwsh -NoProfile -Command Get-Date` runs |
| OAP-AUD4-W3-HOOKS-04 | node --test tests/hooks/post-edit-write.test.mjs on Windows: the fake tools are .cmd files there (new: output lines with % and the eslint totals sign, a subcommand filter) |
| OAP-AUD4-W3-HOOKS-04 | git ls-files --eol -- ':(glob)*' run by the hook with Git for Windows: a new LF file in a folder with committed CRLF files gets CRLF (the existing line-ending test covers it) |
| OAP-AUD4-W3-HOOKS-19 | the same test on Windows: the hanging fake tool is a .cmd with ping, ended by the hook as a tree |
| OAP-AUD4-W3-INST-02 | changed without a Windows run: `node tools/run-tests.mjs tests/install/sync-claude.test.mjs tests/install/claude.test.mjs`; `sync.ps1 -Client claude -DryRun` on a real PC |
| OAP-AUD4-W3-INST-03 | changed without a Windows run: `node tools/run-tests.mjs tests/install/sync-claude.test.mjs tests/install/sync-copilot.test.mjs tests/install/sync-opencode.test.mjs` |
| OAP-AUD4-W3-INST-05 | changed without a Windows run: `node tools/run-tests.mjs tests/install/copilot.test.mjs` |
| OAP-AUD4-W3-INST-06 | changed without a Windows run: `node tools/run-tests.mjs tests/install/sync-copilot.test.mjs tests/install/sync-opencode.test.mjs` |
| OAP-AUD4-W3-INST-09 | changed without a Windows run: `node tools/run-tests.mjs tests/install/toolkit.test.mjs` |
| OAP-AUD4-W3-INST-10 | changed without a Windows run: `node tools/run-tests.mjs tests/install/toolkit.test.mjs tests/install/install.test.mjs tests/install/apps.test.mjs` |
| OAP-AUD4-W3-INST-13 | changed without a Windows run: `node tools/run-tests.mjs tests/skills/tailor-cv-convert.test.mjs`, once with no Word open and once with a Word window open |
| OAP-AUD4-W3-INST-18 | changed without a Windows run: `node tools/run-tests.mjs tests/install/install.test.mjs tests/install/installer-state.test.mjs tests/install/apps.test.mjs tests/install/codex.test.mjs` |
| OAP-AUD4-W3-INST-18 | patch OAP-AUD4-W3-INST-18.patch (uninstall.ps1, installer/remove.ps1): `git am` it after OAP-AUD4-W2-INST-11.patch, it does not apply without that one; then `node tools/run-tests.mjs tests/install/uninstall.test.mjs` |
| OAP-AUD4-W3-INST-19 | changed without a Windows run: `node tools/run-tests.mjs tests/install/install.test.mjs tests/install/installer-state.test.mjs tests/install/sync-claude.test.mjs`; once with a user variable CLAUDE_CONFIG_DIR set to a scratch folder and a test pointed at it, which must be refused; the registry read (Get-StoredVariable) has not run against a real registry: once with the user variable CLAUDE_CONFIG_DIR stored as REG_EXPAND_SZ %USERPROFILE%\.claude, where the install tests must run and not be refused |
| OAP-AUD4-W3-INST-19 | patch OAP-AUD4-W3-INST-19.patch (installer/common.ps1, install.ps1, uninstall.ps1): made again in fix round 1, applies on this packet's branch tip before or after the other installer patches; then the install, installer-state, uninstall and sync tests, and two real installs of different clients at the same time |
| OAP-AUD4-W3-INST-23 | run tests/install/claude.test.mjs on Windows: the two tests of the plugin step named above, written without a Windows run |
| OAP-AUD4-W3-TOOLS-05 | run tests/tools/run-tests.test.mjs on Windows: the stop of the process tree goes through taskkill there and is changed without a Windows run |
| OAP-AUD4-W3-TOOLS-07 | run tests/codex/toml-merge.test.mjs on Windows: the test expects EISDIR for a folder given as a file, not seen on Windows yet |
| OAP-AUD4-W3-SCRIPTS-01 | run tests/scripts/browser-gate.test.mjs with an installed Playwright: its browser tests skip in the Linux wrapper (all but the leftover-process test, which needs pwsh, passed in a trial with a real Chromium) |
| OAP-AUD4-W3-SCRIPTS-02 | run tests/scripts/heavy.test.mjs: many slot tests fail in the Linux wrapper before and after the change |
| OAP-AUD4-W3-SCRIPTS-02 | start a heavy job that runs heavy.mjs again through a nested Git Bash program (timeout or env) with 2 slots: a third job of the same client starts |
| OAP-AUD4-W3-SCRIPTS-02 | a start with no other heavy job now makes two process list queries: check that the extra time is about 0.65 s |
| OAP-AUD4-W3-SCRIPTS-03 | run tests/scripts/heavy.test.mjs: "runs PowerShell with --pwsh" holds the new --pwsh cases and fails in the Linux wrapper as at the base, which has no pwsh (it passed in a trial with PowerShell 7 on the PATH under Linux) |
| OAP-AUD4-W3-SCRIPTS-04 | SWWIN-02 not run on Windows: heavy.test.mjs "a command keeps its backslashes and quotes on the way to Git Bash" and land.test.mjs "gate and post run through bash" must pass there (Git Bash in Program Files, started with a quoted argv0 and verbatim arguments) |
| OAP-AUD4-W3-SCRIPTS-04 | G2SCHEAVY-05: heavy.mjs --pwsh -- "Write-Output 'Prüfung → ok'" shows the text whole in the output and the log (on Linux the encoding is UTF-8 anyway, so this part was never red) |
| OAP-AUD4-W3-SCRIPTS-04 | G2SCHEAVY-06: heavy.test.mjs "ends its job tree and exits when the process that started it is gone" passes, and a closed output pipe leaves the exit code at 129 |
| OAP-AUD4-W3-SCRIPTS-05 | land.test.mjs "push failure: main holds the finished merge locally" holds a changed expectation (the push command names the merge) and fails in the Linux wrapper as at the base; it must pass on Windows |
| OAP-AUD4-W3-SCRIPTS-05 | land.test.mjs "a native parent (cmd) whose cwd is inside the worktree" and by hand the same with an ignored file: warnings names it as deleted |
| OAP-AUD4-W3-SCRIPTS-06 | long-run-skills.test.mjs "merge_item.sh waits for a running land.mjs, not for one that ended, and writes a pid land.mjs can check": the Windows branch (/proc/$$/winpid, ps -W) was never run |
| OAP-AUD4-W3-SCRIPTS-06 | land.test.mjs "--repo given through a directory link lands" with a junction, and by hand --repo as an 8.3 short name |
| OAP-AUD4-W3-SCRIPTS-06 | the command printed after a failed push with --push-helper, pasted into Git Bash, signs in as that user |
| OAP-AUD4-W3-SCRIPTS-06 | workflow.test.mjs "review-kind: a binary file that only got a new time is no change, a changed one of the same size is" on Windows (copy of the index in %TEMP%) |
| OAP-AUD4-W3-SCRIPTS-07 | run tests/scripts/land.test.mjs on Windows: the busy codes of the lock folder were only simulated with a preload |
| OAP-AUD4-W3-SCRIPTS-08 | land.test.mjs "push failure: main holds the finished merge locally" fails in the Linux wrapper as in the baseline; it must pass on Windows with push --porcelain |
| OAP-AUD4-W3-SCRIPTS-09 | run tests/scripts/merge-keep-both.test.mjs and tests/skills/script-fixes.test.mjs on Windows: the refused renames were only simulated here |
| OAP-AUD4-W3-SCRIPTS-12 | run tests/core/tasks.test.mjs on Windows: the refused write and the refused removal of the lock folder were only simulated here |
| OAP-AUD4-W3-SKRE-05 | run DecompileExport.java on a DLL with more than 200 exports: the ENTRY POINTS block ends with "... (truncated)"; with fewer it does not |
| OAP-AUD4-W3-SKRE-07 | re_workspace.py init on a target with a name outside the ANSI code page, output through a pipe: exit 0 and the scratch line is printed |
| OAP-AUD4-W3-SKRE-10 | check_tools.py --task debug and --task triage on Windows: a missing lldb names LLVM.LLVM, a missing strings names Sysinternals Strings; no hint outside the WSL wording names Xcode, brew or apt |
| OAP-AUD4-W3-SKRE-13 | ilspycmd -l c <exe> and ilspycmd --bundle-entry <Name.dll> -p -o <out> <exe> on a .NET single-file bundle: triage.py now prints these two commands, copied from the measured note in re-managed |
| OAP-AUD4-W3-SKRE-15 | parity.py tree and re_workspace.py init with a real junction in the folder: run tests/core/re-verify.test.mjs, its R4-SKREB-08 tests make junctions on Windows. On Linux they ran with symlinks, and once with a simulated reparse tag. |
| OAP-AUD4-W3-SKREST-07 | tests/skills/git-history-ops.test.mjs passes on Windows; split-staged.mjs plan in a repo under a C:\ folder with an accent stores its plan inside .git and makes no second folder |
| OAP-AUD4-W3-SKREST-07 | split-staged.mjs plan and commit with a changed .docx or .pdf staged beside a text file (Git for Windows ships a text converter for them) |
| OAP-AUD4-W3-SKREST-24 | stale-processes.mjs on Windows with an open Claude Code session that has an idle job older than --min-age-minutes: the real netstat list is read (no 'ports unknown' line); with a netstat that fails the job is ASK (the netstat call itself never runs on Linux) |
| OAP-AUD4-W3-SKREST-25 | a .docx cleaned as step 8 says opens in Word without a repair message and convert.ps1 makes its PDF |
| OAP-AUD4-W3-SKREST-42 | the robocopy line of windows-dev-env SKILL.md copies a node_modules folder when run in PowerShell (not run here: text only) |
| OAP-AUD4-W3-SKREST-46 | core/skills/windows-pc-diagnose/scripts/collect.ps1: changed without a Windows run |
| OAP-AUD4-W3-SKREST-46 | run tests/skills/windows-pc-diagnose.test.mjs (the event 41 field test skips on Linux) |
| OAP-AUD4-W3-SKREST-46 | on a PC with a Kernel-Power 41 in its log: the report's 41 has BugcheckCode and PowerButtonTimestamp |
| OAP-AUD4-W3-SKREST-46 | elevated prompt: both powershell.exe commands of the restore point paragraph work from pwsh; the second one shows the new point |
| OAP-AUD4-W3-SKREST-50 | run tests/skills/windows-pc-diagnose.test.mjs without elevation: the five required sections are ok |
| OAP-AUD4-W3-SKREST-50 | misspell $os.Caption in a copy of collect.ps1: the run test must fail |
| OAP-AUD4-W3-SKRUN-06 | In Git Bash: repeat_run.sh 2 -L 1 -P 1 -- node -e "setTimeout(()=>{},40000)", press Ctrl+C after 3 s: the script ends within a few seconds and no node, bash or timeout process of it is left |
| OAP-AUD4-W3-SKRUN-06 | In Git Bash, in a terminal window: timeout 5 bash repeat_run.sh 2 -L 1 -P 1 -- node -e "setTimeout(()=>{},40000)": it ends after 5 s with exit 124 and no node, bash or timeout process of it is left; the same command with a node call of 1 s and timeout 60 prints its lines and no job messages |
| OAP-AUD4-W3-SKRUN-06 | tests/skills/skill-scripts.test.mjs > repeat_run.sh ends the measured run, its copies and its loops at once on TERM and on Ctrl+C |
| OAP-AUD4-W3-SKRUN-09 | In Git Bash: verdict.sh -z -- true prints log=C:/..., and node -e "console.log(require('fs').existsSync(process.argv[1]))" with that path prints true |
| OAP-AUD4-W3-SKRUN-11 | With a small CMake project made by the Visual Studio generator and built in Release: ctest --test-dir build -C Release --output-on-failure runs its tests (without -C they are Not Run) |
| OAP-AUD4-W3-SKRUN-11 | tests/skills/optimize-performance.test.mjs > plan --roles: prints only those roles, with the folder anywhere among the arguments (fails on Linux before and after the change; its expectation for PowerShell changed) |
| OAP-AUD4-W3-SKRUN-14 | Claude Code, session started in a repo: read a .ps1 file in a worktree beside the repo and ask which rule files are in context; powershell.md is expected to be missing |
| OAP-AUD4-W3-SKRUN-15 | tests/skills/skill-pipeline.test.mjs passes on Windows (junction and robocopy paths) |
| OAP-AUD4-W3-SKRUN-15 | worktree.mjs remove of a clean worktree below a OneDrive folder that holds an online-only folder removes it, with linksUnlinked 0 |
| OAP-AUD4-W3-SKRUN-18 | Claude Code: start a session in a linked worktree of a repo whose memory folder (main checkout) holds a project-x-cleanup.md; the session-start note names it |
| OAP-AUD4-W3-SKTECH-01 | with the current Git for Windows: start python and node in a mintty window without winpty; both show a prompt |

## Results on the desktop, 2026-12-28 (fix/next, 77f66f0)

Hands-on rows, Claude client and shared scripts only. The rows whose check is a named test are covered by the full Windows run of the same day.

| Rows (OAP-AUD4-) | Result |
|---|---|
| W1-GUARD-33; W1-SKREST-02 (8.3); W2-ADAPT-02; W2-HOOKS-07, -08, -11 (the ./t.sh job), -12, -14; W2-SCRIPTS-03 (junction, cmd), -05, -23; W2-SKREST-13, -26, -28 (registry); W2-SKRUN-03, -04, -10, -11 (long path); W2-TEXT-01; W3-SCRIPTS-02 (nested), -04, -06 (8.3 --repo); W3-SKRE-07, -10; W3-SKREST-07 (accent), -50; W3-SKRUN-06 (timeout 5), -09 | pass |
| W2-SCRIPTS-07 | pass with Claude Code's own task stop (TaskStop): land.mjs, its gate and their shells end, main stays unchanged. Limit: when only the outermost Git Bash process is killed, an inner bash stays as land.mjs's parent, so the landing goes on and merges |
| W2-HOOKS-05 (rustfmt.exe) | not checked: rustfmt is not on this PC |
| W2-HOOKS-07 (rg 14) | not checked: this PC has rg 16 |
| W3-SCRIPTS-02 (0.65 s) | not measured: another heavy job was running; one process query took about 0.53 s |
| every row that needs Codex, Copilot or OpenCode, elevation, a real service, a restore point, a live site or Ghidra | open; the clients' rows are due before those clients are installed |
