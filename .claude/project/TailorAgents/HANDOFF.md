# Handoff - TailorAgents audit and any-PC fixes (2026-11-20)

New sessions open in the project's own repo and work on the repo `C:\Users\me\Desktop\Dev\TailorAgents` (GitHub `s070s/TailorAgents`, branch `main`; GitHub shows it public on 2026-12-20, notes before called it private). On another PC: clone it there, run `install.ps1` for the clients you use, and adjust `repository_root` only in your head (task files keep this PC's path). Recommended: Opus 5.5, effort high.

## 2027-01-02: audit 6, stopped after the first fix batches: 21 of 68 batches landed on branch claude/brave-ride-lyec0d
- Round 1: 431 verified findings (7 High, 126 Medium, 298 Low). 106 are fixed. Landed: H01, H02, L03, L07, L08, L13, M01, M03, M04, M05, M06, M07, M09, M10, M11, M13, M18, M19, M20, M21, M22. Base commit: e0fc6a5. `main` is unchanged and no pull request is open.
- The owner stopped the run at a clean boundary. Everything open is a task: 47 fix batches (High 1, Medium 11, Low 34, owner-approved 1), `OAP-AUD6-FOLLOW`, `-EVAL`, `-R2` (at most one more audit round), `-CLOSE`, and `OAP-AUD6-WIN` (12 findings that need Windows, and the checks listed in fixes.md).
- H03 (2 High findings in the guards) was not landed: open points after its third review. Its commits are kept as a patch, with the open points and a proposal: `docs/audit6/work/fix/H03.open.md`. Many later batches wait for it.
- Owner's answers to the 8 decisions: 1A 2A 3A 4A 5A 6A 7B 8A. Done: 7. The others are in batches M02 (1, 2), O01 (3 to 6) and L02 (8).
- To go on: `docs/audit6/work/README.md` (fill the placeholders, then `tools/ready.mjs` lists the batches that can start). Notes for a later audit: `docs/AUDIT-HOWTO.md`.
- Intended guard verdict changes, trade-offs, Windows checks and accepted check lines: `docs/audit6/fixes.md`. One to know: a search behind a credential command is refused more often, for example `env | grep ROOT`.
- Not checked here: anything that runs PowerShell, the installer, a live client, or the guard replay on the owner's transcripts.
- For the owner: add the private CV repo's name and its CV skill's name to `<git dir>/info/private-names`. Git history still holds them, one PC name and one CPU model.

## 2027-01-02 10:20: repos get the set-up for all four clients, new spec template and task plans: main e0fc6a5 pushed
- `install.ps1` and `uninstall.ps1` also set up repos (`-Scope`, `-Repo`, `-Packs`, `-Workflow`, `-Git`, a list of this PC's repos, commit and push of the set-up's own files). The per-repo installer proposes a repo's packs and covers Copilot, OpenCode and Codex besides Claude Code: docs/MANUAL.md "Repos".
- `project-spec` has a spec template for any software, with more sections for games. `project-task-list` sizes tasks by size, number or deadline and writes large lists in batches with a `TASK-PLAN.md`, which `tasks.mjs` counts in coverage.
- Test runs, installs on a PC and a try in a real cloud session for these commits: not recorded (docs/MANUAL.md says Copilot's repo hooks were not tried in one).

## 2027-01-01 12:50: the finished audit files are removed
- Owner request. Kept for the open tasks OAP-AUD4-WIN and -OWN: `docs/audit4/` PLAN.md, STATUS.md, decisions.md, windows-checks.md, verdict-changes.md, `scripts/adapters.mjs`, and `docs/audit3/baseline.md`.
- Every other `docs/audit*` file that a note below or a done task names is in git history, commit 2594715d: `git show 2594715d:<path>`.

## 2027-01-01 04:10: the other three clients get what Claude Code has, desktop apps included
- Owner request: fix the open defects, every client has everything Claude Code has, and it works in the desktop apps too.
- Release rule: the shell guard now gets the helper's name in Codex, Copilot and OpenCode too, so only `releaser` pushes, publishes or deploys there. An earlier note below calls it a written rule; that is over.
- Model settings and skill `model-fit` are in all four clients. Only Claude Code's main session can switch itself; in the others the user picks the session's model, and helpers follow the settings.
- `model-fit` and `org.mjs` find the config dir themselves, through each client's own slots (before, both named Codex's folder in every render).
- Claude's optional plugins also install for Codex and Copilot. OpenCode installs no Claude plugin repository: a gap that stays (docs/PARITY.md).
- Copilot: strict tool lists for all twelve helpers (COPILOT-05), shell variables in settings.json. Codex: a NODE_OPTIONS preload no longer garbles a refusal (SWFAIL-05).
- Desktop apps: Codex and OpenCode share the terminal program's folder (OpenCode 2.6 and later keep their CLI in `%APPDATA%/rune-opencode`, now found). The GitHub Copilot app runs only repository and plugin hooks, so the guards also ship as the local plugin `tailor-agents-hooks`; guard events run in both copies, others once.
- Not tried in a live Codex, Copilot or OpenCode, nor in their apps (none is used on the desktop PC). Unknown: whether the Copilot app reads the instruction files (check in docs/MANUAL.md section 7), and whether Codex's app runs trusted hooks (open report openai/codex#21639). Uninstall leaves the `tailor-agents` marketplace entry registered in Copilot.
- Checks: full suite on 28782d0e: 30,638 pass, 11 fail, all in the tests themselves (old expectations, two time limits on a loaded PC); corrected and rerun.

## 2026-12-31 22:15: the organisation: orchestrator, twelve helpers, role cards; skills load a quarter less
- Skill `orchestrator`: the main session is the manager. `scripts/org.mjs` (find, show, tech, list, check) opens one role card at a time from `org/<company>/` (1,270 roles of software, game, marketing, music, investing; 69 doubles merged, old ids kept as `also:`; 100 technology sheets). Adding a role, technology or company = adding a file: `references/role-format.md`.
- Twelve helpers in all four clients, least tools each. Rights, approvals, stops: `references/authority.md`. Only `releaser` pushes, publishes, deploys among the helpers: Claude Code's shell guard enforces it (agent_id and agent_type in the hook input); in the other clients it is a written rule.
- Workflow keys `companies` (default software) and `vetoes` (auto: a security or legal stop holds, except in bypass permissions mode); 33 keys.
- `re-*` (nine skills) became `reverse-engineer` with `parts/`; new skill `exact-enumeration`. Descriptions: 191 characters left for Claude Code, 159 for Codex and OpenCode.
- 30 skills shortened, 252,000 to 192,000 characters in SKILL.md; rarely needed parts open on demand. Two reviewers compared old and new: 15 weakened rules, all restored. Whether agents open the moved parts at the right moment was not tried.
- The game-a folder's 34 gd-* agents keep their names (its task lists use them) and hold only that project's facts.
- Trial in a throwaway project, 22:49 to 22:55: planner, implementer, writer, reviewer, security-reviewer and releaser took a small feature from plan to a pushed tag. In a live subagent the guard refused the implementer's `git push` and let the releaser's through. Fixed on the way: the guard refused `org.mjs --config-dir <config dir>`, so the script finds the setting itself; code review ran as the implementer. Outside bypass permissions mode a push needs a click, so an unattended `claude -p` run ends with the push open. Not tried: the legal-reviewer, media-maker, finance-analyst, tester and researcher in a real task; the helpers in the other three clients; the companies other than software.
- Checks: installers 135, guard and client tests 17,999, skills 2,478, texts and render green.
- Source texts: the owner's own (or made with an AI for the owner), cleared for publishing on 2026-12-31.

## 2026-12-31 20:45: model settings in /workflow and skill model-fit
- Seven new workflow keys, Claude Code only: `model`, `effort`, `ultracode`, `model_fit`, `searcher`, `implementer`, `reviewer` (31 keys in all). A new session switches itself (skill workflow, `references/models.md`), because the desktop app's start flags beat every settings file.
- Skill `model-fit`: picks the smallest pair for a task, checks the result, one fix or one fresh try, then the next pair; the record is `model-fit.json` in the config dir. The owner uses it with `model_fit=on`.

## 2026-12-31 19:05: game-dev skill and merged CV skill: main 9f4f5cc9 pushed, installed on the desktop for Claude Code only
- Owner request: bring the project-bound gd-* skills of the game-a folder (80) and the private CV repo's CV skill into the bundle without duplicates.
- New skill `game-dev`: a router with nine topic files. What another skill already does is only pointed to. 80 separate skills could not fit: the descriptions of all skills share 8,000 characters; now 20 are left for Codex and OpenCode, 178 for Claude Code and Copilot. The next new skill needs others shortened first.
- `tailor-cv` took over the general parts of that CV skill: the folder's own tools and job rules first, no CV for a job that breaks them, letter and messages checked. The personal data and build tools stay in the private CV repo.
- Licences of the two MIT sources: docs/THIRD-PARTY-NOTICES.md. The 80 gd-* originals were removed from the game-a folder on the owner's word (2026-12-31); copy: `game-a/archive/gd-skills`. Its 34 gd-* agents stay. The CV skill stays in the private CV repo.
- Three old skill folders with only .bak files (audit-swarm-to-fix-batches, optimize-performance, refactor-modular) deleted from ~/.claude/skills on the owner's word.
- Tests: 1,369 related tests pass, 0 fail. The Godot claims were checked against the 4.5 source, the balance formulas with a simulation; the evals were not run.

## 2026-12-30 04:35: second audit done, seventh release: main 053f3cbd pushed, installed on the desktop for Claude Code only
- Second audit (OAP-AUD4-REAUDIT) of 704d7b3e by six fresh auditors: 64 findings, 0 critical, 13 high, 26 medium, 25 low; three are the same fault, so 61 tasks OAP-AUD5-*. Registry: docs/audit5/registry.md.
- 60 tasks fixed. OAP-AUD5-SKILL-01 closed without a change: the owner decided on 2026-12-30 that a bare "stop for now" stays the go-ahead to merge finished work, push it and delete its branches. Left as it was: `.env.local.example.bak` stays refused (part of G2-11).
- New asks: history rewriters, service changes, deletes with docker, wrangler, cloud and database tools, more publish and install commands, pnpm/yarn/bun running a listed tool. New refusals: key folders copied or sent, token files of more programs, commands that print credentials, `git diff | git apply -R`, a shell command given to an MCP tool that the guard refuses in Bash.
- Now free: writes after `cd <temp folder>;`, loops over fixed files, `cp .env.example .env` when there is no .env, dotenv runners, public certificates.
- Tests: guards and clients 25,606 pass / 0 fail on the final version; skills, scripts, tools 3,035 pass (4 failures fixed and rerun); installer 186 and 402 pass. No fresh auditor has looked at these fixes.
- gitleaks reports one false alarm in 5d0700e5: the rule name `wrangler-secret-change`.

## 2026-12-29 17:45: sixth release: main 704d7b3e pushed, installed on the desktop for Claude Code only

- Content: W3-HOOKS, W3-GUARD, W3-ADAPT, the rest of W3-TOOLS-04 (a skill's evals are no longer installed), gated-ship removes its worktree without force. The first audit's list is worked off.
- Test: complete run of da986278: general part 27,626 passed, 10 failed, 237 skipped; installer 495 of 495. Seven failures were outdated tests, one was three unused exports, two were load; all are corrected in 704d7b3e or passed alone.
- Helper scripts of these releases and the last four helper reports: `docs/audit4/scripts/` (setdone, adapters, smoke, refail, perf2, ours; the shared helper brief win-brief.md).
- Left on purpose: HKSESS-13 (workflow.mjs would lose its time limit and isolation inside the hook); after `unset GIT_INDEX_FILE` the guard still checks the earlier index; OpenCode still refuses `.env.<stage>.example`.
- Open tasks: OAP-AUD4-W3-ADAPT-07 (SWFAIL-05, needs a live Codex), OAP-AUD4-W3-TEXT-04 (COPILOT-05, needs a live Copilot), OAP-AUD4-WIN (laptop), OAP-AUD4-OWN (the owner restarts Claude Desktop), OAP-AUD4-REAUDIT (after 2027-01-02 10:00 UTC).
- Laptop: in its clone `git config user.email "23123850+s070s@users.noreply.github.com"`, pull, install, copy the private adapters back: in the private handoffs clone `git worktree add --detach <folder> eafc58b3b`, then here `node .claude/project/TailorAgents/docs/audit4/scripts/adapters.mjs <folder>/TailorAgents/archive/from-public-repo/skills`, then `git worktree remove <folder>` there.
- Way back: `git worktree add <folder> c92e8be0`, then its `install.ps1`.

## 2026-12-29 15:55: fifth release: main c92e8be0 pushed, installed on the desktop for Claude Code only

- Content: every open W2-GUARD, W3-SCRIPTS, W3-SKRUN and W3-SKREST task (120 set done).
- Test: complete run of c6c28a40: general part 25,113 passed, 6 failed, 231 skipped; installer 495 of 495. Four failures were outdated or wrong test cases (corrected in c92e8be0, tests only), two were load and passed alone.
- Way back: `git worktree add <folder> 0e56bad4`, then its `install.ps1` (no backups are made of unchanged installer files).

## 2026-12-29 13:41: two decisions of the owner

- The second audit (OAP-AUD4-REAUDIT) runs after the weekly limit resets (2027-01-02 10:00 UTC), not before.
- Skill gated-ship removes its temporary work folder without force; it stops and names unsaved files instead of deleting them (sixth release).

## 2026-12-29 13:25: fourth release: main 0e56bad4 pushed, installed on the desktop for Claude Code only

- Content: 19 W1-GUARD tasks, all open W3-INST, W3-DOCS, W3-TEXT and W3-TOOLS tasks (64 set done). Still open: W3-TEXT-04 only for its part COPILOT-05 (needs a live Copilot), W3-TOOLS-04 only for its part SKMISC1-20 (skill eval files are installed).
- Test: complete run of 086d84df: general part 21,390 passed, 44 failed (about 40 time limits missed on a busy PC; the rest outdated tests and one missing isolation exception), long installer files 203 of 204, other installer files 288 of 291. One failure was a real fault: `sync.ps1 -Client codex` stopped when the repo had no config.toml; fixed in 0e56bad4 with its nine tests rerun. Every failed test passed on its rerun. gitleaks clean, all commits under the no-reply address.
- The install made no backups: since this release a file the installer wrote itself and nobody changed is replaced without one. Way back: `git worktree add <folder> bb32d7bb`, then its `install.ps1`.

## 2026-12-29 10:40: third release: main bb32d7bb pushed, installed on the desktop for Claude Code only

- Content: the last 19 WINFIX tasks, all 14 LEFT tasks, 20 W1-GUARD and 4 W2-GUARD tasks (57 set done).
- Test: complete run of 6747b014 (installer 464 passed; the rest 20,054 passed, 191 failed). The failures were time limits missed at 100% CPU, plus two ask cases missing in the Bash-only lists of the Codex and Copilot tests; the eight affected files passed on a rerun, three load-sensitive tests on a run of their own. Between 6747b014 and bb32d7bb only tests changed. gitleaks clean, all commits under the no-reply address.
- Lesson: two suites with three test files each plus helpers that run tests overload the 6-core PC and cause false time-outs; next runs use two files each.
- Backups of the install: `*.bak-20261229-103805-691-3532`. The 20 private adapters stayed.
- Still open for the owner: restart Claude Desktop (tray, Quit) when the helpers are done; the laptop (pull, no-reply address in its clone, install, adapters).

## 2026-12-29 03:00: second release: main 8ee5048 pushed, installed on the desktop for Claude Code only
- In it: the 15 OAP-SKILLS tasks (new skills branch-merge, performance-engineering, progress-report, system-design, teach-me, tech-stack-architect, test-suite; the others extended; optimize-performance is now performance-engineering), no automatic audits by default, and OAP-AUD4-WINFIX-07, 08, 09, 11, 21, 22, 23, 27.
- Complete Windows test of exactly this commit: 404 installer tests and 17,665 others; 0 failed, 186 skipped. Request against skills: `docs/new-skills/coverage.md`.
- The private project notes stayed in `~/.claude/skills/*/adapters` during this install. Way back: `.bak-20261229-025355-145-10536` copies.
- Not done: a live try of the skill choice in Codex, Copilot and OpenCode.
- Next: the other OAP-AUD4-WINFIX tasks (branches fix/win-a to -d, collected in fix/win-next, on the desktop only until released), then LEFT, W1, W2, W3.

## 2026-12-29: released: main 2d716e6 pushed, installed on the desktop for Claude Code only
- In it: the owner's 21 decisions (OAP-AUD4-OWN-01 to -21), the choice of tool versions (OAP-TOOL-VERSIONS), OAP-AUD4-WINFIX-28 to -31, and the Windows faults the test runs found (a guard that waited 21 s on a network path of this PC, a git failure that skipped the project's own setting, Word's PDF notice that hung tailor-cv until its time limit).
- Full Windows run on 6396aee: 17,904 tests, 17,608 pass, 186 skipped, 110 fail. 109 were outdated test texts and two function names the PowerShell analyzer rejects, one was the Word notice; all are fixed and their test files pass on 2d716e6. There was no second full run.
- Guard replay over this PC's own commands: only the intended changes. Hands-on checks: `docs/audit4/windows-checks.md`, last section. Time per guard call on the desktop: shell 101 ms (120 before), Read 82 (100), Grep 87 (147), Edit 182 (189).
- The 20 private project notes (removed from the private handoffs repo too on 2027-01-01, last state there: commit eafc58b3b; the live copies are in each project's `.claude/skill-adapters`, the playwright-e2e one only on the desktop) are no longer in the repo; on the desktop they were copied back into `~/.claude/skills/<skill>/adapters`, where the installer leaves them alone. Do the same on the laptop after its install.
- The four plug-ins of OAP-AUD4-OWN-16 are not installed on the desktop; the copies a session shows come from the owner's claude.ai account and are switched off there.
- Way back: every replaced file has a `.bak-20261229-000706-725-18960` copy beside it; or `git worktree add <folder> 7616908` and its `install.ps1`.
- Open: the laptop (OAP-AUD4-WIN; first `git config user.email` with the no-reply address in its clone). Codex, Copilot and OpenCode are not installed on the desktop on purpose; their live checks are due before that.
- Order now: OAP-SKILLS-* (start with -BUDGET), then OAP-AUD4-WINFIX-*, then LEFT, W1, W2, W3, most serious first.

## 2026-12-27: audit 4 stopped by the owner at a clean boundary (tasks OAP-AUD4-*, OAP-SK-PERSONA-*)
Owner: "audit OptimizeAgentsForPc for issues of any severity include them in handoffs subfolder as tasks and fix them", plus two skills (n end-user personas, n professional-role personas). On 2026-12-27: "Stop at a clean boundary. And store remaining work as tasks in handoffs. Push everything on main".
- How to go on: `docs/audit4/RESUME.md`. State: `docs/audit4/STATUS.md`. Per finding: `docs/audit4/registry.md`, column State. Plan and decisions: `docs/audit4/PLAN.md`, `decisions.md`.
- TailorAgents main: 7616908 before, 06b22af now (466 commits). Only `main` exists on GitHub in both repos.
- Findings that need action: 1084. Fixed or closed 423; open 521 for a normal session (Critical 0, High 39, Medium 79, Low 403; for 21 a patch is saved), 97 for a Windows PC, 43 for the owner (answered 2026-12-28, now open for a normal session).
- Both Critical findings are fixed. The open High findings are all in the shell guard (`core/hooks/cc/`, mostly `pre-bash.js`), plus two that need a Windows PC. For 20 guard tasks a fix exists that did not pass its review yet: patches in `docs/audit4/patches/guard/`, tasks OAP-AUD4-LEFT-01 to -04.
- New skills `persona-users` and `persona-roles` are on main.
- Checks here (Linux only): the full run on 06b22af has no new failure: 10,325 tests that passed at 7616908 still pass, 5,705 newer tests have no failure (175 skipped); 710 tests cannot pass on Linux or are unstable. New installer tests that start PowerShell did not run here.
- Warning: do not install main on a PC before OAP-AUD4-WIN has passed there. Until then install from 7616908. Back to it: `git worktree add <folder> 7616908`, then its `install.ps1`.
- Not started, on the owner's word: the second audit (OAP-AUD4-REAUDIT).
- Owner decisions: all 21 (OAP-AUD4-OWN-01 to -21) were answered on 2026-12-28. Each task holds its answer under business_rules, they are normal open tasks now; summary: `docs/audit4/decisions.md`, last section. Next: OAP-AUD4-OWN-01 (clean the public repo; no-reply address before any other commit). New wish: OAP-TOOL-VERSIONS. The desktop PC gets Claude Code only.

## 2026-12-22: uninstall/install options, workflow keys, seven new skills, full parity, maintainable-code and tdd (pushed; installed on this PC for all four clients)
All tasks in TASKS.md are done. The five owner tasks (OAP-AUDIT3, OAP-FULL-SUITE, OAP-NEW-OWN, OAP-SKN-OWN, OAP-SK-OWN) were closed on the owner's word on 2026-12-22, not checked by the agent.
- Installer: uninstall can keep the MCP servers, parts can be picked one by one, runtimes at the newest LTS; a failed winget install now shows its exit code and the end of winget's text (653af59).
- `/workflow`: test keys `tests`, `test_each_task`, `test_end`, `test_scope`, `test_gate` (old files migrate, `test_writing` and `full_suite` are gone), `deadline`, reset in the menu, preset `strict` holds the old `effective` values and `effective` is lighter.
- Skills: skill-authoring, source-verified-research, prompt-builder, project-docs, windows-pc-diagnose, git-history-ops, audit (was audit-swarm-to-fix-batches), orient, tdd (332302d..96a2deb), maintainable-code (was refactor-modular, 7616908). The owner chose to do the last two before OAP-AUDIT3.
- Parity: `docs/PARITY.md` is the full matrix; `tests/parity.test.mjs` fails when a client gains or loses an item without its row.
- Checks: full suite on 6b8aba5: 11391 tests, 11312 pass, 77 skipped; the one failing test is tailor-cv's PDF -> .docx through Word (Word hangs in PDF reflow on this PC). On 7616908: related tests 421 pass, 3 skipped (no symlinks), install tests 53 pass; no full suite after the last two skills.
- Deviations: after a reinstall the folder of a renamed skill stays with only `.bak-*` files (the installer's backup policy; no client loads it), so OAP-SK-MAINTAIN FR-006 holds for the skill and command files, not for the folder. OAP-SK-TDD: `core/rules/global.md` has no tdd wording, the pointer is in `core/rules/tests.md`; the default is `tests=after`. The event ids in windows-pc-diagnose were not checked against Microsoft's docs.
- Budgets: descriptions OpenCode/Codex 7846 of 8000, Codex AGENTS.md 49 bytes left: shorten something before adding a skill or rule.
- Owner steps: quit Claude Desktop (tray -> Quit) and restart every client; Codex `/hooks` approval; the ChatGPT (Codex) app needs `winget install -e --id OpenAI.ChatGPT` from an administrator terminal (0x80073d28).

## 2026-12-20 19:00: skill stop-stale-processes, rename to TailorAgents, workflow tests=related (pushed, main 4ed5ad0; installed for Claude)
Owner: a skill that stops every stale or obsolete process of any session by exact PID and reports it; then rename OptimizeAgentsForPc to TailorAgents everywhere; then a /workflow option that runs only the related tests at the end.
- Skill `stop-stale-processes` (commits 1364ef4, 3bf9c0a, 127f1ae, 4e7c249, 4ed5ad0): `core/skills/stop-stale-processes/scripts/stale-processes.mjs` lists STOP (sure leftovers, stopped with `--stop`) and ASK (the owner decides, `--stop-ids`) lines; shared process code moved from sweep.js to `core/hooks/cc/procscan.js`. Owner answers: closed and open sessions, agent tooling only, unsure ones listed and asked.
- Live: an orphaned node burner was listed and stopped by PID. The first real run listed a RUNNING game-a heavy.mjs suite as "left behind by a killed shell" (the `bash -c` exec helper's Windows process was gone); nothing was stopped, fixed in 4ed5ad0 (a live exec stub counts as the launcher), the rerun listed nothing.
- Rename (4ad22a4, 4365b5f): repo, GitHub (`gh repo rename`), folder `Dev\TailorAgents`, `optimize-agents` -> `tailor-agents` (Codex rules file, Copilot hook file, markers), .claude/project folder; task prefix OAP kept. Installer migration: `%LOCALAPPDATA%\OptimizeAgentsForPc` moves to `TailorAgents` (done on this PC), Codex blocks with the old markers are rewritten, Copilot's old hook file is backed up and removed, the guards read and protect both data folder names until then.
- `/workflow set tests=related` (5990ce8): tests written first, none run while working, only the tests related to the whole change once at the end, never the full suite. Set in the owner's `~/.claude/workflow.json`.
- Checks: related tests only (owner: no full suite): 28 files, 8810 pass; the 5 failures (the guard missed the new data folder while the old one existed) fixed in 4365b5f and their 4 files rerun green (6135 pass); skill and sweep tests 166 pass after 4ed5ad0.
- Owner steps: quit Claude Desktop (tray -> Quit) and relaunch so the new hooks load; on the laptop: `git remote set-url origin https://github.com/s070s/TailorAgents.git`, pull, move the folder to `Dev\TailorAgents`, run `install.ps1 -Clients claude -Set Essentials -SkipToolkit`.

## 2026-12-08 17:30: /workflow strategies normalized (pushed, main e0d4a96; not installed)
Owner: "normalize, restructure the available strategies in /workflow; include effective and efficient options and the option for more granular choice; keep it simple."
- Four strategies by goal: `effective` (old strict), `balanced` (defaults), `efficient` (questions only when blocked, tests=end, one sized review at the end, no push review), `prototype`. `strict`, `fast`, `test-first`, `test-first-lean` are removed without aliases (settings files hold values, not names).
- One table in `core/scripts/workflow.mjs` (`AREA_LEVELS`): areas planning, tests, review, git, each with the same four levels; a strategy is that level in every area plus implement=on. New command `area <area>=<level> ...` sets single areas. The menu offers strategy, level per area, or single settings.
- Checks (owner: affected tests only): workflow tests 189 pass; menu, repo, Codex budget, session-start, stop-workflow and static tests 201 pass, 9 skipped, 0 fail. The full suite was not run.
- Owner step left: reinstall the Claude client (`install.ps1 -Clients claude`, never `all`); until then the PC's `/workflow` shows the old six. The owner's `~/.claude/workflow.json` was left as it is (the old test-first-lean values).
- `tests/core/pre-bash.cases.json` still types `preset strict` in guard cases; the guard does not read the name, so they were left.

## 2026-12-06 20:55: workflow level tests=end and presets test-first, test-first-lean (pushed, main da7e476)
Owner: "Do not run the tests, just create relevant tests where applicable before implementation (edge cases, errors, happy paths); run all tests only in the end when all tasks are complete; make it a preset option; every setting (tests, reviews, commits, push, the rest) configurable separately."
- `tests=end`: tests written first, none run while working, the full suite once after the last task; like `tdd` it needs `test_writing=on`. Presets `test-first` (balanced + tests=end) and `test-first-lean` (also review=off, review_push=off). The `/workflow` menu asks by area: Tests, Review, Git, Everything else.
- The live Claude user file now holds `preset test-first-lean`.
- Full suite on 2b17135: 11115 pass, 8 fail. Fixed: the Codex AGENTS.md budget (already over at bd2e5fb; Codex phrases shortened, now 24561 of 24576 B), a stale `__pycache__` in re-triage, and a replay-pre-bash test that assumed the repo path sorts before the temp path. The other 5 were pre-bash timeouts at 100 % CPU. A rerun of the 5 failed files passed (6378 pass, 0 fail).
- `install.ps1 -Clients all` also put back OpenCode, Copilot and Codex (set-up and their winget programs), which were not on the PC before. Owner: "remove them" → `uninstall.ps1 -Clients copilot,opencode,codex -Parts setup,temp,app` ran at 21:00 (winget programs gone, Codex `config.toml` keeps the PC's own part, ChatGPT app untouched, the post-check ok). Only Claude Code is set up on this PC; install with `-Clients claude`, never `all`.

## 2026-11-28 night: audit3 agent work complete (task OAP-AUDIT3, now the owner's)
Repo main aa5a441 (pushed) holds the owner's three changed choices, the late shell-guard fix, the Low items H1, W1456-04 and LG, and the interactive `/workflow` menu, after one final review (22 findings, all fixed). Codex, Copilot and OpenCode are reinstalled from it and refuse `find` live. Left, owner only: the Claude reinstall (command in `docs/audit3/STATUS.md`), Codex `/hooks` approval and `/model`. The next `tasks.mjs build` in a project moves its task files to schema 2.3.

## 2026-11-27 15:40: audit3 reinstall of three clients (stopped at 92 % weekly usage, owner's "stop cleanly before 96%")
Codex, Copilot and OpenCode are reinstalled from main 873c7f9 (a Codex `config.toml` merge fix found by the dry run) and their guards refuse a blocked command live. Left for task `OAP-AUDIT3` after the reset: the range review, the Claude reinstall (the owner's, since it drops two deny entries) and the live probes. Details and commands: `docs/audit3/STATUS.md`.

## Owner request 2026-11-25: maintainability/sustainability skill and test-first skill (tasks only, nothing built)
The owner asked for three skills (maintainable code that follows other people's work and established conventions; tests before implementation; sustainable code) and answered eight questions. Tasks `OAP-SK-MAINTAIN`, `OAP-SK-TDD`, `OAP-SK-FINAL`, `OAP-SK-OWN` hold the work; they come after `OAP-AUDIT3`.
- Maintainability: no new skill; `refactor-modular` is extended.
- Maintainability and sustainability: one merged skill, so both lists go into that skill, for existing and new code.
- Its name: renamed (`maintainable-code`, the agent's pick from "a fitting name"); every reference updated, the old copy gone after a reinstall.
- When used: on request or when the task matches; no always-on rule line.
- Test-first: a new skill (`tdd`, the agent's pick) used by the workflow level `tests=tdd` and on request; the default level stays `scoped`.
- Test-first proof: the failing run before the code and the passing run after it are recorded in the task's done evidence and the report.
- Order: after `OAP-AUDIT3`.
- The owner's bullet lists (in the task files as requirements) are the required content, expanded into concrete steps; this last point was the agent's default, not asked.

## 2026-11-26 01:30: audit3 fixes complete and pushed; reinstall and live round wait for the usage reset (task OAP-AUDIT3, `docs/audit3/STATUS.md`)
All fix chains are merged, reviewed, full-suite green and pushed (repo main 3a25cd1). `docs/audit3/registry.md` holds every finding's outcome: 509 fixed, 18 trade-off variants, 57 skipped with reasons, and 8 live-PC rows recorded only. The run paused at 91 % weekly usage, on the owner's "stop cleanly before expending usage".
- Left for after the reset (Sat 2026-11-28 ~12:00): a range review of 67739bd..main; the reinstall of the four clients (the installed guards are still those of 67739bd); the live round in scratch homes. Owner: "100% agentic work".
- Rollback for the reinstall: the same install from the baseline worktree `%TEMP%\claude\audit3\base` (67739bd).
- The new shell guard asks before `rg` with a computed word unless `--` comes before it, because such a word could be `--pre=<program>`; write `rg -n pattern -- "$file"`.

## 2026-11-25 00:30: audit3 paused (resume: task OAP-AUDIT3, `docs/audit3/STATUS.md`)
Owner asked for every issue of any severity to be found and fixed for correctness, speed, effectiveness, efficiency and usage economy on all four clients; then "fix them all"; then "stop at a clean boundary and push only what is green/complete". The scan is complete (575 verified findings in `docs/audit3/wave*.json`). 8 of 14 fix chains are complete, merged, suite-green and pushed (repo main 5c9e5c5); the other 6 are WIP on local branches `fix/a3-*` (they include the shell-guard Critical fixes, not yet reviewed). Nothing was reinstalled; the installed guards are still those of 67739bd.

## 2026-11-24 14:10: plan of 2026-11-24 done and pushed
All tasks `OAP-P1-*`, `OAP-P2-*`, `OAP-P3-*`, `OAP-P4-*`, `OAP-PROCS` are done (repo commits 7a6b21c to the proc.js review fix after 7d9c2b5; see `TASKS.md`). All four clients were reinstalled from the final tree by the agent. Each change ran its scoped tests (Claude client: 187 pass; pre-bash 3487; hook-lib 68; tasks 62; workflow 115). The full suite was not run, per the owner's "ditch the unnecessary tests"; it stays with OAP-FULL-SUITE (laptop). Owner steps left: restart Claude Desktop, OpenCode, Copilot and Codex so the new files load; in Codex run `/hooks` and approve the hooks again; OpenCode's `opencode.jsonc` held nothing to move (owner, 14:08), so it can simply be deleted.
- Process cleanup (OAP-PROCS): heavy.mjs ends its job's tree when its caller is gone; the sweep stops orphaned node CPU burners, heavy.mjs runs and the client's own test runs by exact PID, children first. Node on Windows ends the programs it starts when it ends (not their children): tests that start heavy.mjs from node use `detached: true`.
- proc.js (OAP-P1-FLAKE): .cmd tools start from a worker thread and the hook ends the whole tree at the timeout itself; the supervisor process is gone.
- Reverse-engineering real run (OAP-P3-REALRUN): music-app 1.2.4 (.NET single-file) decompiled with ilspycmd, FileNamer rebuilt and checked with parity.py, all rows green; scratch in `%TEMP%\claude\re`.

## 2026-11-24: owner's four requests and answers (planned in `docs/PLAN-2026-11-24.md`, now done)
Repo state when asked: clean at `aca920e`, nothing to pull. No task files exist for these yet.
1. **Plan mode without prompts** (owner: "I dont want any blockers when in plan mode, i just want it to run without asking for any permission"). Today `clients/claude/files/hooks/cc/permission-request.js` approves only Read, Glob, Grep, WebFetch, WebSearch and Agent in plan mode; shell commands and MCP tools still show a dialog (seen: "Compound command contains cd with a relative file read while a Read() deny rule exists"). Answer: for **all four clients**, not Claude Code only.
2. **Review costs too much time on small changes**, but the owner still wants to review agent changes and keep the implementation quality. Today every task gets a full `reviewer` pass (`review=agent`); only docs-only changes are exempt. Answer: **yes** to self-review for small low-risk changes, the reviewer agent for large or guard/security changes, and one agent review of everything before a push; these must be **optional and configurable** (workflow settings).
3. **Reverse engineering** (built from Jakeschincariol/console-skill, tanepiper/game-frame, morluto/rea, EncidXVII/claude-reverse-engineering-skill, Dryxio/reagent, LaurieWired/GhidraMCP, LING71671/open-reverselab). Answer: cover **any app**; include **Ghidra, GhidraMCP and rea**; add the check loop that compares rebuilt code with the original **if it is unique and nothing similar exists**, in the reverse-engineering context; include **firmware**, **templates** (state and findings files), **guards** (game and target files never committed) and **the necessary tools**. Gaps found on 2026-11-24: no set-up for GhidraMCP or rea (`re-start/tools.md` says no MCP is installed), console and emulator work is four lines with no emulator tooling, no parity or bit-compare loop, no firmware route (though `check_tools.py` has a firmware group), no templates, the game-file rule is an instruction only, Ghidra and four other tools are manual downloads, and the optional `reverse-engineering` tool group is not installed on the desktop.
4. **Perfect the task features** (task list, decomposition, task creation, requirements). Candidate gaps to confirm in the plan: splitting a task needs hand edits (no command to split, add one task or show the next one; `set` cannot change `depends_on`), the session start does not appear to print the project's resume point, the workflow levels `tasks` and `requirements` do not point at the project skills, and this repo's live task list is still in this .claude/project folder while `.agents/project/` in the repo holds old tasks.

**Done 2026-11-24 (repo `f4117d1`, not pushed, not installed yet):** the Claude Code part of request 1, after the owner said "It should approve everything in plan mode" and "always-allowed shell list includes everything". `permission-request.js` approves every plan-mode dialog (questions and the plan approval still show); `pre-edit-write.js` refuses an edit outside the config dir and temp folder in plan mode (`client.json` `readOnlyModes`, added after the review); `settings.json` allows every `Bash` and `PowerShell` command (pre-bash's ask-first prompts still win, probed). Tests: 539 + 1206 pass. Two `hook-lib` process-tree timing tests failed once while another session held the CPU at 100 % and passed on the next run. The owner runs `install.ps1 -Clients claude` (an agent does not widen its own permissions); the proof is a desktop plan-mode session after that. The plan for the rest (other three clients, review sizing, reverse engineering, task features) is `docs/PLAN-2026-11-24.md`. **Owner said go on 2026-11-24 10:34** and installed the Claude part himself at 10:32 (15 files replaced, `settings.json` merged; Claude Desktop not restarted yet because another session was capturing). Tasks: `OAP-P1-*` … `OAP-P-FINAL` in `tasks/`, worked in the order of `TASKS.md`.

**Owner's answers 2026-11-24 10:30:** the plan is approved in chat, without plan mode; OpenCode, Copilot and Codex also run every shell command without asking outside plan mode, like Claude Code (guards still ask for or refuse the ask-first list); the reverse-engineering tool group is installed on the desktop for a real run; the real target is music-app. The owner asked the agent to run the Claude install itself; the agent may not widen its own permissions, so the command was handed over: `pwsh -NoProfile -ExecutionPolicy Bypass -File "C:\Users\me\Desktop\Dev\TailorAgents\install.ps1" -Clients claude -SkipToolkit -SkipPlugins -SkipApp -SkipCli` (dry run: 15 files replaced with backups, `settings.json` merged).

Also seen: the repo's `opencode-src` remote points at `C:/Users/me/Desktop/Dev/OptimizeOpenCodeForPc`, which no longer exists, so `git fetch --all` reports an error for it (`origin` is fine).

## 2026-11-20: any-PC work done on the desktop
- Clean and pushed at `aca920e`. Done: OAP-FIX-SHORTNAMES, OAP-FIX-PROCTREE, OAP-FIX-ISOLATION-TIMEOUT, OAP-FIX-BROWSERGATE-NOCHROMIUM, OAP-ANY-PC (README "Supported PCs"; the full suite is `node tools/run-tests.mjs`, which sizes its concurrency to free RAM).
- Desktop full suite (6906 tests, ~28 min): run 1 found a real bug, fixed in `80a8795` (repeat_run.sh left a noise copy's node running on Windows). Run 2 had 1 load flake: the hook-lib late-supervisor test failed while the PC ran more than its 2 heavy jobs, and it passes alone. 37 skipped with reasons.
- Left for the owner (OAP-FULL-SUITE, `blocked_owner`): run the full suite on the laptop with `node ~/.claude/scripts/heavy.mjs --cache --gate -- node tools/run-tests.mjs`, on a PC not running other heavy work, and report the counts. That run also covers the Store pwsh alias test in `tests/skills/optimize-performance.test.mjs`, which never runs on the desktop. `tests/scripts/heavy.test.mjs` needs a PC that is not fully saturated, because its jobs run at below-normal priority by design.

## Where it stood on 2026-11-18
- Clean and pushed at `09bd713`. Full suite at baseline 05d8872: 3944 tests, 0 fail, 4 skipped. The last scoped run (2900 tests) passed after the Codex budget fix.
- Committed audit fixes: F16 tasks, F17 re-triage, F01 installer, F18 heavy, F19 land, F03 fail closed, F02 toolkit, F20 misc scripts, F10 stop, F15 Copilot install/sync, F21 lib hooks (sweep masking), F08 foreign roots (isolation), F26 stale wait loops (pre-bash refuses unbounded background wait loops; rules on all 4 clients).
- All 4 clients were reinstalled on the first PC on 2026-11-17 17:50 (Codex: owner re-approves `/hooks`).
- `TASKS.md` holds the remaining work in order; `docs/audit/` holds the registry (`registry.md`: item → merged finding ids), `items.json` (files and waits per item) and the raw findings with verifier verdicts (`A1.md`…`A12.md`). `docs/FEEDBACK.md` holds the 11 agentic-work issues.

## How to work
- `flow=per-task`: implement → scoped tests → `reviewer` agent → one fix round → commit → next task. Full suite once at the end (OAP-FINAL-01).
- Keep a review loop short: all findings of a round fixed in one edit; at most 2 re-reviews; a round that finds only narrow edge cases ends the loop (accepted gap noted in the repo's `.agents/project/DESIGN.md`).
- pre-bash changes: add cases to `tests/core/pre-bash.cases.json` (`"background": true` sends `run_in_background`), run `tests/hooks/pre-bash.test.mjs`, the Copilot and Codex adapter tests, then the replay.
- A rules change touches `core/rules/*.md` and all four `clients/*/phrases.json`; run the budget test (`tests/codex/*` AGENTS.md size).

## Rules that bite
- The repo must work on any PC (owner, 2026-11-19). That means slow or loaded CPUs, 8 GB RAM, drives with or without 8.3 names, and with or without optional tools. It was built on the owner's desktop and failed 55 tests on the owner's laptop. A test skips only with a stated reason when the PC lacks an optional feature, and never depends on the speed, RAM or settings of the PC it was written on. Verify fixes on both PCs.
- Windows: TaskStop of a background test leaves `timeout → heavy.mjs → bash → node` running; stop each PID. The installed pre-bash wrongly refuses `Stop-Process -Id 1, 2` and `-Id $id` (task OAP-FIX-STOPLIST); use one literal PID per call until fixed.
- heavy.mjs exit 75 = no slot within 300 s; check who holds the slots before waiting again.
- Never stash, reset, checkout or clean changes you did not make; delete only what this session created.
