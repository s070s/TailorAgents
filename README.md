# TailorAgents

One source for the global agent set-up of four coding agents on a Windows PC: rules, skills, subagents, guard hooks, helper scripts and the toolkit of command-line tools they use. You install one client or any selection; each gets its own copy, built from the same source.

The source lives in `core/` (shared by every client) and `clients/<client>/` (what differs). `install.ps1` builds each client's tree with `tools/render.mjs` and copies it into that client's own folders. Rendered trees are never committed.

## Clients and where they install

| Client | Config dir | Temp folder | Skills folder |
|---|---|---|---|
| Claude Code (`claude`) | `~/.claude` (or `CLAUDE_CONFIG_DIR`) | `%TEMP%\claude` | `~/.claude/skills` |
| OpenCode 2 (`opencode`) | `~/.config/opencode` (or `XDG_CONFIG_HOME\opencode`) | `%TEMP%\opencode` | `~/.config/opencode/skills` |
| GitHub Copilot CLI (`copilot`) | `~/.copilot` (or `COPILOT_HOME`) | `%TEMP%\copilot` | `~/.copilot/skills` |
| OpenAI Codex CLI (`codex`) | `~/.codex` (or `CODEX_HOME`) | `%TEMP%\codex` | `~/.agents/skills` (Codex's documented user skills folder; it also reads `CODEX_HOME/skills`, which this setup leaves empty) |

When the variable sets the config dir, the installed rules, skills and agents name that folder instead of the default, and so does OpenCode's `external_directory` allow rule for its own config dir (`install.ps1` renders with `tools/render.mjs --config-dir <dir>`).

Every client gets the same skills, agents, rules, guard hooks and helper scripts in its own form; [docs/PARITY.md](docs/PARITY.md) lists each item per client as present, its equivalent, or a gap with the reason (`node tools/parity-inventory.mjs` checks it against the renders).

The toolkit choice, with the versions chosen for it, is stored once for the PC in `%LOCALAPPDATA%\TailorAgents\selection.json`; the installer and the toolkit script (`setup.ps1`) read it. Next to it, `clients.json` records each installed client's config dir, install roots, temp folder and owned paths; only the installer writes it, and every client's guards read it, so they refuse another client's folders wherever its variable put them (a missing or broken file leaves the built-in defaults).

## Supported PCs

- Windows 11 x64 (the owner's desktop and laptop). Windows 10 22H2 with winget should work but is not tested.
- 4 or more CPU threads and 8 GB RAM or more. On a PC with little free RAM, `tools/run-tests.mjs` runs fewer test files at once (down to one), so the suite takes longer but does not page.
- PowerShell 7.4 or later, from winget or the Microsoft Store (the Store one works too), Git for Windows and Node 24.21.0 or later (the toolkit installs Node; an older Node you already have stays, and the run tells you to update it).
- Any drive: with or without 8.3 short names.

Optional features (the set-up and the hooks work without them; their tests skip with a reason):
- Playwright with a matching Chromium headless shell, for `scripts/browser-gate.mjs`.
- Python (or uv with a Python), Git Bash and PSScriptAnalyzer, for the scripts and checks that use them.
- Developer Mode (symbolic links): without it winget makes no `codex` link, and install.ps1 puts a `codex.exe` hard link beside the program instead.

`rg` (ripgrep) is part of the toolkit essentials: the read guard needs it to check a Grep for secret files and refuses the Grep without it.

## Quick start

Full step-by-step guide: [docs/MANUAL.md](docs/MANUAL.md) (install, every option, update, remove, start fresh, configure, troubleshooting).

1. In a normal Windows Terminal or PowerShell 7 window (not a shell inside an agent's desktop app), install the prerequisites and get the repo:
   ```powershell
   winget install -e --id Git.Git
   winget install -e --id Microsoft.PowerShell
   winget install -e --id GitHub.cli
   ```
   Open a new PowerShell 7 window, then:
   ```powershell
   gh auth login
   gh auth setup-git
   # your own name and e-mail; skip these two if Git already has them
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   gh repo clone s070s/TailorAgents
   cd TailorAgents
   ```
2. Install one client, several (`claude,codex`) or `all`; add `-DryRun` to see what would change:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude
   ```
3. Do the steps the installer lists at the end (open a new terminal, sign in, restart the client).

| Task | Where |
|---|---|
| Every install option, toolkit menu (groups, and single members inside a group), runtime versions (LTS or latest) | [Install](docs/MANUAL.md#2-install) |
| Update after `git pull`, what is backed up and merged | [Update or reinstall](docs/MANUAL.md#3-update-or-reinstall) |
| Remove a set-up, a program or tools (`uninstall.ps1`; `-KeepApps`, `-Keep` and `-KeepMcpServers` keep programs, tools and MCP servers) | [Remove](docs/MANUAL.md#4-remove) |
| Remove everything and install one client anew | [Start fresh](docs/MANUAL.md#5-start-fresh-with-one-client) |
| `/workflow`, `settings.json`, your own rules, `sync.ps1` | [Configure](docs/MANUAL.md#6-configure-after-installing) |
| The set-up inside a repo, fitted to its technology, for cloud sessions and PCs without this set-up (`install.ps1 -Repo`) | [Repos](docs/MANUAL.md#repos-the-set-up-inside-a-repo) |
| Sign-ins and other steps only you can do | [Steps only you can do](docs/MANUAL.md#7-steps-only-you-can-do) |
| Error messages | [Troubleshooting](docs/MANUAL.md#8-troubleshooting) |

## What you get

- `/workflow` (Codex: `$workflow`): shows or sets which models do the work (`model`, `effort`, `ultracode`, `model_fit` and the three helpers) and how much the agent asks, plans, tests, reviews, commits and pushes, including how big a change needs a `reviewer` pass instead of a self-review (`review=sized`, `review_small`), a review of the unpushed commits before a push (`review_push`), requirements first and a deadline per task (`requirements=full`, `deadline=ask`), how tests are written and which runs happen (`tests`, `test_each_task`, `test_end`, `test_scope`, `test_gate`; for example `/workflow set test_gate=push`: the whole suite passes before every push) and when the review runs, and whether audits start by themselves when a task is finished (`audit_rounds`, off by default). A change that touches only documentation (`.md`, `.mdx`, `.rst` outside the `.agents/project`, rules, skills, agents, commands, instructions and prompts folders) stays a self-review whatever its size. Strategies, most thorough first: `strict`, `effective`, `tdd`, `balanced`, `autonomous` (no mid-way questions), `efficient` (`tests=first`: tests written first, the whole suite run once at the end; one review at the end) and `prototype`; `area` sets one level (`strict`, `effective`, `balanced`, `efficient`, `prototype`) for planning, tests, review or git alone; `--project` for one repo.
- Project set-up skills, writing into the project's `.agents/project/` folder, which `project-init` makes `tracked` (committed), `ignored` (via `.gitignore`) or `local` (via `.git/info/exclude`):
  - `project-init`: `AGENTS.md`, a one-line `CLAUDE.md`, `STACK.md` and the folder.
  - `project-conventions`: the repo's conventions and architecture from its code.
  - `project-requirements`: numbered requirements with a verification method each.
  - `project-tasks`: one task file per task, `TASKS.md` and the resume point.
  - `project-spec`: a development specification on top of the requirements, from a template for any kind of software: 116 sections in 14 parts, 20 more for a game. Prototype, MVP or complete decides which are filled; the others are listed with their reason.
  - `system-design`: how a new system is built, written before the code: `DESIGN.md` with a capacity estimate, diagrams, and a decision record for every step away from the simple default.
  - `tech-stack-architect`: the simplest sufficient technologies before a new project or a major new technology: budget and licence limits first, options compared, versions and licences checked at their source, a record per major decision.
  - `project-task-list`: the task list from the spec, as large as you ask: prototype, MVP, complete, a number of tasks, and by a date (`/project-task-list mvp by 1 March`). Large lists are planned in batches of 30-50 detailed tasks (`TASK-PLAN.md`), written one at a time as the work goes on, or all in turn with `write all`; `tasks.mjs coverage` proves every requirement has a task or a batch.
- Work skills:
  - `orient`: orient in a project before planning (workflow step 1): `wip.md`, the git state and task list from the session start, only the files the task needs, a 5-line summary (OpenCode: also the `/orient` command). It also maps a repo or folder: where everything is, what each part does and where to start for common changes, in the chat or as one document that a second run updates.
  - `tdd`: test-first work (`tests=tdd` loads it, or ask for it): a failing test run before the code, small red-green-refactor steps, tests never bent to the code, both runs recorded as proof.
  - `test-suite`: read a project, feature or specification and write the tests it needs on the fitting level (unit, integration, contract, smoke, end to end, headless, live, user acceptance), each shown to fail once, with a plan that lists what stays untested and why.
  - `maintainable-code`: refactor or clean up existing code (project conventions kept, behaviour unchanged, tests first) and design new code that stays easy to maintain. It checks every change before and after against SOLID, DRY, KISS and the other principles, and adds an architecture or pattern only for a need it can name.
  - `performance-engineering`: find why an app is slow and make it faster with proof: baseline, profile, hotspots ranked by impact, one measured change at a time, load and stress runs, and a guard that keeps each gain.
  - `progress-report`: how far the project is: tasks done of all, working time (total, today, this session) without idle gaps, what this session finished, and what remains with an approximate time and how sure it is; read-only, and a figure nobody measured is called unknown.
  - `task-decompose`: split a task into small self-contained subtasks with exact briefs, repeated until a cheaper model can do each one.
  - `audit`: audit the whole project, named files or the current changes, for the areas you pick from a 14-domain catalog (or `auto`) and the severities you pick (critical, high, medium, low, info); one verified pass for small scopes, auditors with adversarial verifiers for large ones; once, a number of times or until a round finds nothing new, with user and reviewer personas on request; read-only until you approve fixes.
  - `project-docs`: plan and set up a project's documentation system from a product description: the documents its kind of project needs, an index, templates with placeholders, links between them, and who keeps each current.
  - `persona-users`: write n profiles of an app's real end user groups (goals, device, limits, test missions), each trait with its source or marked assumed, ready for another skill to test or review the app with.
  - `persona-roles`: write n profiles of the professional roles an app needs (what each owns, its standards, questions and deliverables), ready for another skill to work, review or suggest with; a role never approves anything.
  - `source-verified-research`: answer research and fact-check questions from official and primary sources, one source per claim, with as-of dates, a confidence label and an honest "nothing found".
  - `teach-me`: teach or show how to do something the correct way in one short answer: numbered steps, one worked example, the usual mistake and how to see that it worked, from named reputable sources and for any level.
  - `prompt-builder`: write, improve or shorten a prompt or agent brief for Claude, any other LLM or any coding agent, with dated notes per target.
  - `windows-pc-diagnose`: find why Windows crashes, freezes or starts slowly: a read-only evidence report first (`collect.ps1`), then each fix only after you agree, with its rollback ready; elevated and GUI steps are yours.
  - `branch-merge`: an overview of every local and remote branch (how ready it is, with the evidence, and which files would conflict; nothing changes), then a merge plan you approve, merges with build and tests in between, conflicts settled by what each side wanted, and the merged branches deleted locally and on the remote.
  - `git-history-ops`: split staged changes into commits, trial-merge without touching the work tree, or merge another repository, with a backup branch first and nothing pushed or rewritten without asking.
  - `skill-authoring`: write or rework a skill: folder layout, a description that names when to use it, a body of at most 500 lines, scripts for mechanical work, evals, and this repo's render and budget steps.
  - `clarify-form`: more than ~3 clarifying questions go out as one form with the recommended answers pre-selected and a note box each; you paste the answers back (Claude: an artifact; the other clients: a page in your browser). On request it also collects every open decision of a project (task files, requirements, design documents, ledger, audit registry), puts them into the same form, writes your answers back where they belong and names what they unblock.
  - `orchestrator`: runs work that needs several specialities: picks the roles (1,270 role cards of five companies: software, game, marketing, music, investing, and 100 technology sheets, opened one at a time), starts the right helpers, passes requests between them, and follows who may approve, stop and release what. `/workflow set companies=software,game` chooses the companies, `vetoes` whether a security or legal stop holds.
  - `exact-enumeration`: list, generate or count every item of a set by script, with an independent check of the total.
  - `model-fit`: picks the smallest model, effort and ultracode state for a task, checks the result and steps up when it falls short; `/workflow set model_fit=on` uses it before every task.
  - `game-dev`: design, balance, art, UX, playtest, review and release of a game in any engine: nine topic files, read one at a time; engine rules stay in `tech-guides`, other work goes to the skill that already does it.
  - `tailor-cv`: tailor a master CV (.docx or .pdf) to a pasted job posting: requirement-to-evidence map, questions before writing, the CV as .docx + .pdf in the master's look, private job notes with cover letter and interview prep (Word or LibreOffice does the conversions, a PDF master needs Word; Poppler, which this setup does not install, does the page and text checks: when it is missing, Claude Code reads the PDF with its own Read tool, and in the other clients the skill asks about installing it).
  - `stop-stale-processes`: on request, stop what any session left running (closed sessions' leftovers and, in Claude Code only, idle old background jobs of open ones) by exact PID, ask about the unsure ones, report each stopped process; the user's own apps are never listed.
- Reverse-engineering skills (scope and guardrails first; no DRM removal, online-game cheats or anti-cheat bypass, or antivirus evasion):
  - `SKILL.md`: scope, permission, guardrails and routing; the parts are opened only when the target needs them.
  - `parts/`: triage (identify a file or app), native (PE/ELF/Mach-O with headless Ghidra), managed (.NET, Java/Android, iOS, JS/Electron/WASM, web APIs, protocols), game (engines, assets, console images), firmware, dynamic (sandboxed only), spec (findings into requirements and tasks), verify (parity checks, `parity.py`, `PARITY.md`).

## Isolation

- Every installed tree names only its own config dir and its own temp folder. Logs, locks, caches, browser profiles and the PC profile all stay there.
- The guards refuse commands, edits and reads that touch another client's folders, with a hint to use the client's own copy.
- Copilot is told to skip `~/.agents/skills` (Codex's folder). OpenCode has no switch and also reads `~/.claude/skills` and `~/.agents/skills`; its own copy of every skill wins there, and a skill deny rule hides the other clients' `SKILLS-INDEX.md` (OpenCode keeps its own beside `AGENTS.md`).
- Shared on purpose: the toolkit choice file, a PC-wide count of running heavy jobs (read from the process list), the merge lock inside the target repo, and stopping Git's orphaned Unix tools. A client stops only its own browsers.

## Repo map

`core/` holds what every client shares and `clients/<client>/` what differs; `tools/render.mjs` combines both into one tree per client, and `install.ps1` copies that tree into the client's folders. Installed copies are built from this source: edit the source, not the copies.

### Where to make a change

| To change | Edit |
|---|---|
| A rule for all clients | `core/rules/` |
| A skill | `core/skills/<name>/` |
| A guard hook | `core/hooks/cc/` |
| Which commands ask first | `core/policy/shell-policy.json` |
| One client's settings | `clients/<client>/files/` |
| One client's wording | `clients/<client>/phrases.json` |

### Top level

| Path | What it does |
|---|---|
| `install.ps1` | Installs one or more clients and the command-line tools on this PC, and the set-up inside repos (`-Repo`). |
| `uninstall.ps1` | Removes what was installed, part by part, or from a repo (`-Repo`). |
| `sync.ps1` | Copies a client's live settings back into the repo. |
| `AGENTS.md` | Rules for agents working in this repo; `CLAUDE.md` is one line that loads it. |
| `LICENSE` | MIT licence of this repo's own code. Copied files of others keep theirs: [THIRD-PARTY-NOTICES.md](docs/THIRD-PARTY-NOTICES.md). |
| `core/` | Shared source. |
| `clients/` | Source for each client. |
| `installer/` | Helper code for the install, uninstall and sync scripts. |
| `tools/` | Build and check scripts. |
| `tests/` | Test suite, the only check (there is no CI). |
| `docs/` | Manual and reference facts. |
| `.agents/project/` | This repo's design notes. |

### `core/`: shared source

| Path | What it does |
|---|---|
| `core/rules/` | `global.md` applies to all projects; the others cover C#, justfile, PowerShell and tests. |
| `core/agents/` | Twelve helper agents, each with only the tools its work needs: `searcher`, `researcher`, `planner`, `implementer`, `writer`, `media-maker`, `tester`, `finance-analyst`, `reviewer`, `security-reviewer`, `legal-reviewer`, `releaser` (the only one that pushes or publishes). |
| `core/hooks/cc/` | Guard scripts that run automatically around agent actions. |
| `core/policy/shell-policy.json` | List of commands that need your approval first, such as `git push`. The guard asks nothing for a test run that sends nothing (`git push --dry-run` or `-n`, `npm publish --dry-run`); Codex's ask rules still ask for those. OpenCode's ask rules count only while Node.js is missing; its dialog comes from the guard. |
| `core/scripts/` | Helper scripts that agents run. |
| `core/project/` | Guide and task template for a project's `.agents/project/` folder. |
| `core/skills/` | The skills, one folder each, and `SKILLS-INDEX.md`, which compares some engineering skills (triggers, what each prevents), not all. |

Hooks (`core/hooks/cc/`):

| File | When it runs and what it does |
|---|---|
| `session-start.js` | At session start: adds the time, git state and tasks. |
| `user-prompt-submit.js` | On each prompt: adds the time and session length. |
| `pre-bash.js` | Before a shell command: blocks slow, interactive or risky ones. |
| `pre-edit-write.js` | Before an edit: protects secret, lock and generated files. |
| `pre-read.js` | Before a read: blocks secret files and other clients' folders. |
| `post-edit-write.js` | After an edit: runs the project's formatter or linter. |
| `stop.js` | When the agent stops: blocks once if, for example, files are uncommitted. |
| `sweep.js`, `quick-sweep.js` | Stop leftover processes. |
| Other files | Shared code for the hooks above, such as `lib.js`, `secrets.js`, `foreign.js` and `git.js`. |

Scripts (`core/scripts/`):

| File | What it does |
|---|---|
| `heavy.mjs` | Runs one heavy job when the PC has room and saves the full log. |
| `land.mjs` | Merges, tests and lands a reviewed branch. |
| `merge-keep-both.mjs` | Fixes merge conflicts in append-only files by keeping both sides. |
| `tasks.mjs` | Tracks project tasks. |
| `workflow.mjs` | Reads and sets how much the agent asks, tests and reviews. |
| `browser-gate.mjs` | Runs a page's self-test in a hidden browser. |
| `git-bash.mjs` | Helps `heavy.mjs` and `land.mjs` start Bash commands and stop them with everything they started. |

Skills (`core/skills/<name>/SKILL.md`):

| Group | Skills |
|---|---|
| Start and plan | `orient`, `find-and-search`, `exact-enumeration`, `clarify-form`, `task-decompose`, `estimate-deadline`, `workflow` |
| Project set-up | `project-init`, `project-conventions`, `project-requirements`, `project-spec`, `system-design`, `tech-stack-architect`, `project-task-list`, `project-tasks`, `project-docs` |
| Code and quality | `maintainable-code`, `tdd`, `tech-guides`, `code-health`, `debug-protocol`, `test-suite`, `test-coverage`, `playwright-e2e`, `flake-triage`, `dependency-upgrades`, `audit`, `security-audit`, `wired-one-end-hunter`, `finish-checklist` |
| Speed | `measure`, `performance-engineering`, `lighthouse` |
| Git and release | `git-gh`, `branch-merge`, `git-history-ops`, `gate-and-ci-verdict`, `gated-ship` |
| Websites | `client-content-guard`, `visual-safe-deploy`, `web-quality-audit` |
| Work of several specialities | `orchestrator` |
| Long or parallel work | `parallel-helpers`, `worktree-item-pipeline`, `program-ledger`, `progress-report`, `usage-pacing-and-stable-stop`, `model-fit`, `session-closeout` |
| Games | `game-dev`, `tech-guides` (its `games` folder), `reverse-engineer` |
| Reverse engineering | `reverse-engineer` |
| Windows and desktop | `fresh-pc-setup`, `windows-agent-traps`, `windows-dev-env`, `windows-pc-diagnose`, `stop-stale-processes`, `terminator-desktop`, `automation-pacing` |
| Command-line tools | `ast-grep`, `jq-yq`, `repomix`, `tasks-runtimes` |
| Writing and research | `owner-report`, `persona-roles`, `persona-users`, `prompt-builder`, `skill-authoring`, `source-verified-research`, `tailor-cv`, `teach-me`, `licensed-asset-sourcing` |

Some skills also have `scripts/`, `references/`, `evals/` (test prompts with the expected result, kept in this repo and not installed) or `adapters/` (facts for one named project).

### `clients/<client>/`: what differs

| Path | What it does |
|---|---|
| `manifest.json` | Says what is included and where it goes. |
| `phrases.json` | Text that fills the marked gaps in the shared files. |
| `install.ps1`, `sync.ps1` | Install and sync steps for that client. |
| `files/` | The client's own files, including `hooks/cc/client.json` (its hook settings). |

| Client | Main files in `files/` |
|---|---|
| `claude` | `settings.json`, `plugins.json`, `hooks/cc/permission-request.js` |
| `opencode` | `opencode.json`, `env.json`, `commands/`, `plugins/guards.js` and `hooks/guard-core.mjs` (run the hooks) |
| `copilot` | `settings.json`, `mcp-config.json`, `hooks/copilot-adapter.mjs` (runs the hooks) |
| `codex` | `config.toml`, `agent-roles/`, `rules/tailor-agents.rules` (approval rules), `hooks/codex-adapter.mjs` (runs the hooks) |

### `installer/` and `tools/`

| Path | What it does |
|---|---|
| `installer/common.ps1` | Shared install functions. |
| `installer/apps.ps1` | Finds and installs client programs. |
| `installer/remove.ps1` | Uninstall functions. |
| `installer/repos.ps1` | The set-up inside repos for `install.ps1` and `uninstall.ps1` (`-Repo`): the questions, this PC's list of repos, the Git step. |
| `installer/toml-unset.mjs` | Lists the keys a TOML file sets no value at (the Codex install asks for them). |
| `tools/render.mjs` | Builds one client's tree. |
| `tools/generators.mjs` | Creates some text during the build, such as approval rules. |
| `tools/install-repo.mjs` | Writes, updates, removes and commits the set-up inside a repo (behind `install.ps1 -Repo`); its packs and toolchain steps are in `clients/claude/repo/`. |
| `tools/repo-git.mjs` | Commits the set-up's own files in a repo, never a file of yours, and never pushes. |
| `tools/repo-settings.mjs` | Merges the shared files of a repo (`.claude/settings.json`, `.mcp.json`) so its own values win. |
| `tools/repo-clients.mjs` | Where each client's files go inside a repo; its rules preface is in `clients/<client>/repo/`, the hook launcher in `tools/repo-launcher/`. |
| `tools/detect-packs.mjs` | Proposes a repo's technology packs from its files. |
| `tools/run-tests.mjs` | Runs the tests to fit the free memory. |
| `tools/parity-inventory.mjs` | Checks `docs/PARITY.md` against the four builds. |
| `tools/replay-pre-bash.mjs` | Replays past commands to check changes to `pre-bash.js`. |
| `tools/toml-merge.mjs` | Merges the Codex settings and leaves your own keys as they are. |
| `tools/main-module.mjs` | Checks if a script was started directly. |

### `docs/`

| File | What it holds |
|---|---|
| [MANUAL.md](docs/MANUAL.md) | Install, update, remove, configure and fix problems. |
| [PARITY.md](docs/PARITY.md) | What each client has, or why it does not. |
| [CLIENT-FACTS.md](docs/CLIENT-FACTS.md) | Checked facts about Claude Code, Copilot and Codex. |
| [OPENCODE-FACTS.md](docs/OPENCODE-FACTS.md) | Checked facts about OpenCode. |
| [THIRD-PARTY-NOTICES.md](docs/THIRD-PARTY-NOTICES.md) | Licences of outside code and sources. |

### `tests/`

| Path | What it checks |
|---|---|
| `hooks/`, `scripts/`, `skills/` | Shared code, in the builds of the clients that have it. |
| `core/` | `pre-bash` cases, tasks, workflow and reverse-engineering scripts. |
| `claude/`, `opencode/`, `copilot/`, `codex/` | Parts that only one client has. |
| `install/` | Install, uninstall and sync, in scratch homes. |
| `isolation/` | That no client touches another client's folders. |
| `tools/` | Scripts in `tools/`. |
| `render-fresh/` | Expected file list for each client. |
| `support/` | Shared test helpers. |
| `*.test.mjs` in `tests/` | Whole-repo checks, such as build, parity and rule size. |

### `.agents/project/`

| Path | What it holds |
|---|---|
| `DESIGN.md` | Design notes. |

## Verified

Automated checks run on every test run, against scratch homes and scratch renders. Live checks were made with the real clients on the owner's PC (Windows 11) after `install.ps1 -Clients all` on 2026-11-16 (Claude Code) and 2026-11-17 (the other three, each in a scratch git repo: a read of another client's folder, a session start, and a file left uncommitted).

Install from `main`. Claude Code has been installed and used with it on Windows since 2026-12-29 (the newest changes have no recorded install). Codex, Copilot and OpenCode were last tried live on 2026-11-27, so the changes since then are not tried in them, and the check on a second PC is still open.

### Claude Code

| Check | Status |
|---|---|
| Render, isolation (static and dynamic), guards (all pre-bash cases), hooks, scripts, skills | tested automatically |
| Install, re-install over an existing set-up, sync | tested automatically; live install over the existing set-up (37 new, 39 replaced with backups) |
| Live: guard refusal reaches the model, session-start note arrives, stop check continues the turn | verified 2026-11-16, Claude Code 2.1.302 |

### OpenCode 2

| Check | Status |
|---|---|
| Render, isolation, guards (all pre-bash cases), plugin (guard-core), hooks, scripts, skills | tested automatically |
| Install (including the OpenCode 1 conversion), re-install, sync | tested automatically; live re-install over the existing set-up |
| Live: guard refusal reaches the model, session-start note arrives, stop check continues the turn | verified 2026-11-17, OpenCode Desktop 2.3.0 (`opencode-cli run`, free model; the stop check's follow-up turn runs in OpenCode's background service and shows in the saved session); guard refusal again 2026-11-27, same version |

### GitHub Copilot CLI

| Check | Status |
|---|---|
| Render, isolation, hook adapter, PowerShell guard cases, every ask refused with a hint, hooks, scripts, skills | tested automatically |
| Install, re-install, sync | tested automatically; live re-install over the existing set-up |
| Live: guard refusal reaches the model, session-start note arrives, stop check continues the turn | verified 2026-11-17, Copilot CLI 1.0.112 (`copilot -p`); guard refusal and the prompt note again 2026-11-27, Copilot CLI 1.0.117 |

### OpenAI Codex CLI

| Check | Status |
|---|---|
| Render, isolation, hook adapter, prompt rules for every ask, TOML merge, instruction size budget, hooks, scripts, skills | tested automatically |
| Install, re-install, sync | tested automatically; live re-install over the existing set-up |
| Live: guard refusal reaches the model, session-start note arrives, stop check continues the turn | verified 2026-11-17, Codex CLI 0.168.0 from winget (`codex exec`, after `/hooks` approval); guard refusal again 2026-11-27, Codex CLI 0.170.0 |
| Codex version installed on the development PC; Codex's own matcher against the generated prompt rules | `codex-cli 0.170.0`; `codex execpolicy check` in a scratch `CODEX_HOME`: all 134 rules with one extra argument give `prompt` (2026-11-27); the 49 rules of 2026-11-25 also match their own words, and the upper-case spelling of each matches nothing |

## Running the tests

Needs Node 24.21.0 or later, PowerShell 7.4 or later and Git for Windows; a few tests skip with a reason when Python, Playwright (or a Chromium that matches it) or PSScriptAnalyzer is missing. From the repo root:

```powershell
node tools/run-tests.mjs
```

The script runs `node --test` with as many test files at once as the free RAM holds (at most one per core less one; `AGENTS_TEST_CONCURRENCY=<n>` sets the number) and prints that number. `node --test` alone starts one file per core whatever the RAM, and on a small PC (8 GB) the installs and hooks of that many files page until the hooks' time budgets run out. Scoped runs name the files: `node tools/run-tests.mjs tests/hooks/pre-read.test.mjs`.

On a PC with this set-up installed, run it through the client's `heavy.mjs`, so it waits for a free heavy slot: `node <config dir>/scripts/heavy.mjs --cache -- node tools/run-tests.mjs`. Tests never touch the real config dirs: they use scratch renders and scratch homes under `%TEMP%\claude` (or `AGENTS_TEST_SCRATCH_DIR`).

After a change to `core/hooks/cc/pre-bash.js`, also run `node tools/replay-pre-bash.mjs [--base <ref>] --strict`, and once more with `--mode plan` and with `--mode bypassPermissions`: it replays this PC's Claude Code shell commands, each in its recorded folder, through the committed and the working-tree hook and lists every changed verdict, including "changed rules" (blocked by both for another reason). Exit 1 = new blocks, timeouts or errors; exit 2 = bad arguments or a failing base; exit 3 = new allows (with `--strict`).
