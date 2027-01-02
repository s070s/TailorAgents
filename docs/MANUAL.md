# Manual: install, configure, remove

Step-by-step guide for setting up this repo's agent set-up on a Windows PC by hand. The README has the overview; this file has every command.

Contents:
1. [Before you start](#1-before-you-start)
2. [Install](#2-install)
3. [Update or reinstall](#3-update-or-reinstall)
4. [Remove](#4-remove)
5. [Start fresh with one client](#5-start-fresh-with-one-client)
6. [Configure after installing](#6-configure-after-installing)
7. [Steps only you can do](#7-steps-only-you-can-do)
8. [Troubleshooting](#8-troubleshooting)

## 1. Before you start

- **Use a normal terminal.** Open Windows Terminal or a PowerShell 7 window. `install.ps1` and `uninstall.ps1` refuse to run inside an agent's desktop app (the Claude desktop app is a packaged app, so anything its shell installs lands in the app's private copy, not on the PC). With `-Repo` both run there too, because they then change only the repo; this PC's list of repos stays as it is.
- **Close the client you change.** Close every window and terminal of a client before you remove its set-up; a running client is left alone. Installing over a running client works, but restart it afterwards so it loads the new set-up.
- **Prerequisites** (once per PC): Git, PowerShell 7.4 or later and the GitHub CLI. The installer brings Node itself (the toolkit step runs first).
  ```powershell
  winget install -e --id Git.Git
  winget install -e --id Microsoft.PowerShell
  winget install -e --id GitHub.cli
  ```
  Open a new PowerShell 7 window afterwards (the one that ran `winget` does not see the new commands yet).
- **Tell Git who you are** (without a name and an e-mail address no commit works, yours or an agent's), with your own name and e-mail; skip these two if Git already has them:
  ```powershell
  git config --global user.name "Your Name"
  git config --global user.email "you@example.com"
  ```
  To keep your address private, use the noreply address GitHub shows under Settings > Emails.
- **Get the repo** (`gh` needs a sign-in, also for a public repo):
  ```powershell
  gh auth login
  gh auth setup-git
  gh repo clone s070s/TailorAgents
  cd TailorAgents
  ```
- **Every command below runs from the repo folder.** Add `-DryRun` to any install or uninstall command to see what it would do without changing anything.

## 2. Install

### What to set up

| You want | Command |
|---|---|
| To be asked | `.\install.ps1` in a console: 1 this PC, 2 repos, 3 both |
| This PC: the set-up works in every project here | `.\install.ps1 -Clients claude` ([Common installs](#common-installs)) |
| A repo: the set-up is fitted to it and goes along to a cloud session and to other PCs | `.\install.ps1 -Repo "C:\path\to\repo"` ([Repos](#repos-the-set-up-inside-a-repo)) |
| Both in one run, for the same assistants | `.\install.ps1 -Scope Both -Clients claude -Repo "C:\path\to\repo"` |

The set-up on this PC wins: the guards a repo carries do nothing here while it is installed.

### The clients

| Name | Client | Config dir | Temp folder |
|---|---|---|---|
| `claude` | Claude Code | `~/.claude` (or `CLAUDE_CONFIG_DIR`) | `%TEMP%\claude` |
| `opencode` | OpenCode 2 | `~/.config/opencode` (or `XDG_CONFIG_HOME\opencode`) | `%TEMP%\opencode` |
| `copilot` | GitHub Copilot CLI | `~/.copilot` (or `COPILOT_HOME`) | `%TEMP%\copilot` |
| `codex` | OpenAI Codex CLI | `~/.codex` (or `CODEX_HOME`) | `%TEMP%\codex` |

Each client needs folders of its own: when two of the clients you install would write into one folder (a junction, or two of these variables naming one path), the install stops before it writes anything.

### Common installs

One client:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude
```
Several clients:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude,codex
```
All four:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients all
```
Leave out `-Clients` in a console and a menu asks which clients (after the question this PC, repos or both); a run that is not interactive needs it. After an install for Claude Code a console also offers to update the repos this PC installed into.

Each client touches only its own folders, so you can add another one later with another run.

### What one run does

1. The **toolkit** (command-line tools the agents use: ripgrep, jq, Node, mise and others), once for the PC.
2. For each client: its **desktop app and CLI** from winget, unless already installed (Claude: `Anthropic.Claude`, `Anthropic.ClaudeCode`; Codex: the ChatGPT app `OpenAI.ChatGPT`, which holds the Codex app, and `OpenAI.Codex`; Copilot: `GitHub.CopilotApp`, `GitHub.Copilot`; OpenCode: `Anomaly.OpenCode.Desktop`, `Anomaly.OpenCode`).
3. The client's **set-up**: rules (Claude: `CLAUDE.md`), skills, subagents, guard hooks and helper scripts, copied into its config dir.
4. Its **native config merged** (Claude: `settings.json`): the repo's keys go in, your own keys stay.
5. The **per-PC files** `pc-profile.json` and `rules/machine.md` (this PC's hardware).
6. A list of **steps only you can do** (section 7).

### Every install option

| Option | What it does |
|---|---|
| `-Scope Pc` / `Repo` / `Both` | What to set up. Left out: `Repo` with `-Repo`, else this PC |
| `-Repo`, `-Packs`, `-Workflow`, `-Git` | The set-up inside a repo: [Repos](#repos-the-set-up-inside-a-repo) |
| `-Clients <names>` | `claude`, `opencode`, `copilot`, `codex` (comma-separated) or `all` |
| `-DryRun` | List what would be created, replaced or merged, and which live files differ; write nothing. On a PC without Node yet it lists the toolkit and the client programs, not the files (the toolkit step of the real run brings Node) |
| `-Set Essentials` | Toolkit: the essential tools only |
| `-Set All` | Toolkit: every essential and optional tool |
| `[-Set Pick] -Optional <groups or names>` | Toolkit: the essentials plus the optional groups or tools you name, e.g. `-Optional python,hyperfine`. A group can leave members out with `:-<member>`, e.g. `-Optional terminal-for-you:-bat:-delta` (a left-out member still comes when another chosen group has it or a chosen tool needs it) |
| `-RuntimeVersion Lts` / `Latest` | Toolkit: Node, Java (Temurin, Microsoft OpenJDK) and the .NET SDK at the newest LTS their vendor names at install time (default), or at the newest release (Microsoft OpenJDK has LTS builds only). It answers the version question below. A vendor feed that does not answer within 15 s → the version pinned in `inventory.json`, and the run says so. A Node version you wrote into mise's global config yourself is replaced by the line, and a note names the command that puts yours back; `setup.ps1` run by hand without `-RuntimeVersion` leaves it, unless you chose a version for Node itself |
| `-SkipToolkit` | Install no tools, only the client set-ups |
| `-SkipPlugins` | Claude Code, Codex, Copilot: skip the plugins. Codex and Copilot get only plugins you chose (menu or `-Optional`), installed with their own `plugin` command. A plugin Claude Code keeps off until a project enables it (e.g. `unity`) is installed there only when you name it itself, not through a group or `-Set All`. OpenCode cannot install them |
| `-SkipApp` | Check and install no desktop app and no CLI |
| `-SkipCli` | Install the desktop apps only, no CLI |
| `-Model <provider/model[#variant]>` | OpenCode: its model (refused without OpenCode among the clients, as the two options below are without theirs) |
| `-AgentModel searcher=<provider/model[#variant]>` | OpenCode: the model of one agent (only agents OpenCode, the repo or the PC defines) |
| `-CodexAgentModel searcher=<model-id>` | Codex: the model of `searcher`, `implementer` or `reviewer`, written as `model = "<id>"` into `agents/<role>.toml` (left out: a model line already there stays) |

**Toolkit menu.** Without `-Set`, an interactive console shows a menu. Enter keeps the PC's last choice (or means the essentials only on a first install). With "essentials + groups you pick", each group you choose then lists its optional members, all chosen; name or number the ones to leave out (Enter keeps them all). Essentials are never listed: they always install. A run that is not interactive uses the PC's last choice, else the essentials only. The choice is saved in `%LOCALAPPDATA%\TailorAgents\selection.json`, left-out members included (`terminal-for-you:-bat`), so keeping the last choice restores exactly those items; a `selection.json` from before, with plain group names, still works.

**Versions.** After the tools are picked, a console asks once: newest LTS for all, or a version for each tool (Enter means newest LTS; a tool without an LTS line gets its newest stable release). A version is digits and dots (`21.0.4`), `latest`, or `lts` for a tool with an LTS line; Node below 24.21.0 is refused, and by-hand items and pinned downloads have no version. The answer is saved in `selection.json` and used without a new question; a run that is not interactive uses it too, else newest LTS. Change it with `/workflow` (in Codex `$workflow`) or `setup.ps1 -SetVersions`. A winget program that is installed already keeps its version; uninstall it first to get another one. A mise tool whose choice you take back keeps the fixed version its config names, and the run says so; to move it, choose `latest` for that tool (`-SetVersions pnpm=latest`; Node: `node=lts` or `node=latest`). `-SetVersions latest` for all tools does not move a tool without an LTS line.

Example without any menu:
```powershell
pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\install.ps1 -Clients all -Set Pick -Optional python,hyperfine
```

### Repos: the set-up inside a repo

A Claude Code cloud session starts on a fresh Linux machine that sees only the repo, never your PC's `~/.claude`. This puts a fitted copy of the set-up into the repo; it also works on a PC without the set-up of this repo. A repo gets Claude Code unless you name other assistants.

See first what would change:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Repo "C:\path\to\repo" -DryRun
```
Install, or update, one repo (several: comma-separated):
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Repo "C:\path\to\repo"
```
Update every repo this PC installed into, for example after `git pull` here:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Repo all
```
Take it out again:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Repo "C:\path\to\repo"
```

| Option | What it does |
|---|---|
| `-Repo <folders>` / `all` | The repos. `all` is the list in `%LOCALAPPDATA%\TailorAgents\repos.json`, which never leaves this PC; a folder that is gone is named and skipped |
| `-Clients claude,copilot` / `all` | The repo's assistants. Left out: the repo's saved choice; the first time a console asks, and elsewhere it is `claude`. One that is no longer named is taken out |
| `-Packs dotnet,aspnet` | The technology parts; `core` always comes along. Left out: the repo's saved choice; the first time they are proposed from its files, and a console asks you to confirm |
| `-Workflow test_scope=related,push=auto` | The repo's `/workflow` settings (`.agents/project/workflow.json`). Left out: a console asks for a repo that has none, else nothing changes |
| `-Git Ask` / `None` / `Commit` | `Ask` (the default in a console) offers a commit of the set-up's files, then a push; `Commit` only commits; `None` (the default elsewhere) prints the command for later |
| `-DryRun` | Names the counts and the files that would be left alone; writes nothing |

- An update changes what nobody changed, removes what is no longer chosen, and names each file it left alone because the repo changed it or had its own. Of `.claude/settings.json`, `.mcp.json` and `AGENTS.md` it touches only what an install added.
- The commit holds the set-up's files and nothing else. There is none when other files are staged already, when a shared file also holds changes of yours that are not committed, or when Git ignores `.claude`. A push happens only after a yes in a console, never forced, and first names the other commits it would take along.
- The choice of parts is `.claude/tailor-agents.json`, whatever the assistants are:
  ```json
  { "clients": ["claude"], "packs": ["core", "dotnet", "aspnet"], "skills": ["system-design"], "without": ["tdd"], "setup": {} }
  ```
  The packs are in `clients/claude/repo/packs.json`: `core`, `dotnet`, `aspnet`, `node`, `web`, `react`, `nextjs`, `client-site`, `python`, `game`, `web-game`, `godot`, `unity`, `planning`. `skills`, `agents`, `guides` and `rules` add single parts, `without` takes names out. `setup` holds `NODE_MAJOR` (pack `node` or `web-game`) and `GODOT_VERSION` (pack `godot`). `client-site` and `planning` are never proposed: no file shows them.
- `"pushDeploys": true` in that file marks a repo whose push changes a live site: the push question then wants the repo's name instead of a yes.
- The repo's facts go into `.claude/project-profile.md`. The section `## For every helper` is added to every helper's instructions, `## For tester` only to the tester's, and so on; install again after a change.
- The hooks run in a cloud session and on a PC without the set-up of this repo; there they copy their scripts into `~/.claude`, never over a file of yours. On a PC that has it they do nothing, and it skips the repo's copy of the rules (`claudeMdExcludes` in the git-ignored `.claude/settings.local.json`).
- With `push=auto` in the repo's `.agents/project/workflow.json` a cloud session pushes its own working branch without a question. A push to the main branch, a forced one or any other form still asks.
- `.claude/cloud-setup.sh` installs what the cloud machine lacks: the .NET SDK of `global.json` with Roslynator, another Node version, or Godot. For .NET, add `builds.dotnet.microsoft.com` and `ci.dot.net` to the allowed domains of the cloud environment, and `learn.microsoft.com` for the Microsoft documentation server; for Godot, `downloads.godotengine.org` when GitHub's download is refused. The session start says what is missing.
- Claude Code's hooks load only in a session with this one repo. Programs that need Windows or a licence (WPF, the Unity editor) do not run there.

What each assistant gets, and where its guards run. Each one adds another copy of the chosen skills to the repo.

| Assistant | Files | Guards on a PC | Cloud |
|---|---|---|---|
| Claude Code | `.claude/`, `.mcp.json` | yes | yes |
| GitHub Copilot | `.github/skills`, `agents`, `instructions`, `hooks`, `tailor-agents`; `.mcp.json` | after you trust the folder | the Bash form of the hooks is there; not tried in a real cloud run |
| OpenCode | `.opencode/` | yes | it has no cloud sessions |
| OpenAI Codex | `.agents/skills`, `.codex/`, a marked block in `AGENTS.md` that names its rules file | after you trust the repo and approve the hooks with `/hooks` | skills and rules; its cloud reportedly runs no repo hooks |

- Each assistant's guards do nothing on a PC that has the set-up of this repo for that assistant; elsewhere they copy their scripts into its config folder, never over a file of yours. On such a PC the session start of Copilot, OpenCode and Codex still copies the skills' scripts into `tailor-agents/skills` there, because they take the repo's copy of a skill, and that copy names them in that folder. These copies stay until `node tools/install-repo.mjs --remove-pc-copies` runs on a PC without that set-up.
- An `.opencode/opencode.json`, `.codex/config.toml` or `.codex/hooks.json` the repo already has is left alone and named; that assistant then lacks what the file would have switched on.
- Beside the set-up on a PC, Codex lists the skills of both, Copilot loads its rules twice and prefers your global helper over the repo's helper of the same name.
- Left out: OpenCode's `/commands`, and Copilot's `copilot-setup-steps.yml` (a GitHub Actions file that installs tools on its cloud machine).

Removal and the engine:

- `uninstall.ps1 -Repo` removes the installed files nobody changed and the values an install added. Files the repo changed, its project profile and its workflow settings stay and are named. An install from before 2027-01-01 recorded no values: there the values equal to ours go.
- `tools/install-repo.mjs` does the work and runs on its own too, for example without PowerShell; its first lines name its options.

## 3. Update or reinstall

After `git pull`, run the same install command again (repos: `-Repo all`). It is safe over an existing set-up, including one made by hand:

- Identical files are skipped.
- A file that would change is first backed up next to itself as `<file>.bak-<timestamp>`, except a file the installer writes whole that still holds what an earlier install put there (nothing of yours is in it); the summary counts both. Of a config file the installer merges into (the list below), at most two backups are kept: the oldest, with your settings from before the first install, and the newest. That kept old copy may hold a password or key for longer than the file itself does. A backup of Codex's `AGENTS.md` whose tailor-agents block you had edited stays too, and the install names it. Of a file the installer writes whole, a backup holding your own edit stays; of `pc-profile.json`, `rules/machine.md`, `selection.json` and `clients.json` only the newest is kept.
- Files that exist only on the PC are never deleted. A file an earlier run installed and the repo has since removed is moved to such a backup, unless you changed it; this happens after the config is merged, and while a config file is left alone (comments, not plain JSON) the file stays (OpenCode plugins go anyway).
- Native config is merged, not replaced: Claude `settings.json`; OpenCode `opencode.json` and `env.json`; Copilot `settings.json` and `mcp-config.json`; Codex `config.toml` and `AGENTS.md` (one marked block each) and its `hooks.json` group. Your own keys (also inside objects), hooks, servers and text stay, and so do the line ends of your own text. In Codex's `config.toml` a list of the repo's block goes back to the repo's list (a note names it): for a list of your own, take the whole table out of the block and write it below the block's end line, where yours wins. A key directly below that end line belongs to the block's last table, so the install stops there and names it; root keys go above the block. An `AGENTS.md` that is not UTF-8 is left as it is and named: save it as UTF-8 and run the install again.
- OpenCode permission rules: where your PC and the repo both have a rule for the same thing, the stricter one stays. `opencode-repo-rules.json` beside `opencode.json` records the repo's rules, so the next run replaces those and keeps yours. A setting or list item of `opencode.json` or `env.json` that an install wrote and the repo has since dropped goes too, unless you changed it or had it before. A rule of yours about every call (`*` on `*`) that allows or asks goes before the repo's rules, so their denies stay; one that asks also turns the repo's allows into asks. Ask rules, yours too, show OpenCode's dialog only while Node.js is missing (and for `edit`): with Node.js the guard plugin lifts them, and the only questions are the guard's own (`git push`, installs, deletes). To stop a tool for good, give it a `deny` rule.
- OpenCode MCP servers: one you have without a `disabled` key stays on. A server you did not choose at this install is removed, unless it holds something the repo never writes (a header or environment entry of yours, or another key); the install prints a line for each. An OpenCode 1 agent with more than a model stays under `agent`, its model included.
- OpenCode 1 settings move to their 2.x names (`tools` switch-offs become deny rules, a time-out number becomes `startup`, `catalog` and `execution`). A `shell` path to a `bash.exe` that no longer exists is written anew.
- Copilot MCP servers: a server you did not choose at this install is removed, unless it holds something the repo never writes (a header or `env` entry of yours, or another key); the install prints a line for each.
- Own Copilot hooks belong in another `*.json` below `hooks/`; hooks you added to `hooks/tailor-agents.json` stay in it, after the repo's.
- A config file with comments, or one that is not plain JSON or TOML, is left alone and reported.
- Secrets are never written. A missing secret is listed as a step for you; the value is never printed. Put it in a user environment variable where you can: a value in `settings.json`, `opencode.json`, `env.json`, `config.toml` or `mcp-config.json` stands there, and in its `.bak-*` copy, in plain text. The guards refuse a read by the agent that would show it, and let it read the rest of the file.
- An old Claude or OpenCode set-up's toolkit choice is taken over into `selection.json`.

Codex only: where winget gives Codex no `codex` command (no Developer Mode, so no symbolic link), the installer puts a `codex.exe` hard link beside the program. Run the install again after each `winget upgrade OpenAI.Codex` to renew it.

Codex only: hooks that are new or changed do not run until you approve them, and Codex says nothing about it. When the installer prints `not trusted yet: the guard hooks ...` or `not confirmed: Codex trust of the guard hooks ...`, start `codex`, run `/hooks` and approve them again (in the app: Settings > Hooks, or "Review hooks" at the message box); until then commands and edits run without the changed guard. A later install that changes nothing does not print `not confirmed` again: if you are not sure that you approved them, look at `/hooks`, which lists the hooks that are new or changed.

## 4. Remove

A set-up inside a repo: `uninstall.ps1 -Repo`, see [Repos](#repos-the-set-up-inside-a-repo). The rest of this chapter is about this PC.

### Parts

`uninstall.ps1` removes by part. Pick them with `-Parts`, or run it in a console without `-Parts`: it first asks whether to keep every client program, toolkit tool and Claude Code plugin, then asks about the `setup`, `backups` and `temp` parts one by one, and (unless you kept them all) shows one list of the programs and toolkit items on this PC, each marked `[keep]`, where you name or number the ones to uninstall. A run that is not interactive needs `-Parts`.

| Part | Removes |
|---|---|
| `setup` | The files install.ps1 put down (only those its `repo-files.json` lists), the repo's part of the native config, `pc-profile.json` and the machine rules. Your own keys, hooks, servers and text stay; which values are the repo's comes from `repo-config.json`, which each install writes into the config dir. A value or list item your config held before the first install stays, and a step names a value that install replaced; without that record (an older set-up) a step names the oldest config backup. A `CLAUDE.md` (Claude Code) or `AGENTS.md` (OpenCode) of yours that an install replaced is not put back: its text is in the `.bak-<timestamp>` file beside it (with the `backups` part: in the backup folder), and the run names that file. |
| `backups` | The `*.bak-<timestamp>` files of earlier installs |
| `temp` | The client's temp folder (logs, caches, browser profiles). Your work there stays unless you confirm it or pass `-RemoveTempWork`: `*.reg` files, `net.txt`, the `re\` folder and folders with a `.git` entry |
| `desktop` | The client's desktop app |
| `cli` | The client's command-line program |
| `app` | `desktop` and `cli` together |
| `toolkit` | Tools and Claude Code plugins you pick, from a menu or with `-Tools <names>` or `-Tools all`. `all` and `-Keep` take only what `selection.json` records as installed by the set-up; any other tool (on the PC before, or installed by an older set-up that kept no record) stays, is named in the run and goes only when you name it. That record stays in `selection.json` after the last set-up went, until its tools are gone. The names are tool names (`cpython`), not groups (`python`), and a name that is not on this PC stops the run |
| `all` | Every part above |

Other options:

| Option | What it does |
|---|---|
| `-Clients <names>` | As for install |
| `-RemoveChanged` | Also remove files and config values you changed since the install, after backing them up (normally they stay and are listed as `kept (changed on this PC): ...`; in a console a question offers to take them too) |
| `-RemoveTempWork` | With the `temp` part: your work in the temp folder goes too |
| `-Tools <names>\|all` | With the `toolkit` part: which tools and plugins |
| `-KeepApps` | Keep every client program, toolkit tool and Claude Code plugin: only the `setup`, `backups` and `temp` parts are removed (`-Parts all -KeepApps` means those three). Not together with `-Tools` or `-Keep` |
| `-Keep <names>` | Keep these programs and toolkit items while the rest of the chosen parts go. Programs are named `<client>-desktop` and `<client>-cli` (`claude-desktop`, `codex-cli`); toolkit items by their name as the list shows it. With the `toolkit` part and no `-Tools`, every toolkit item the set-up is recorded to have installed goes, except these. A name that is not on this PC stops the run |
| `-KeepMcpServers` | When a set-up goes, the repo's MCP server entries stay in the OpenCode, Copilot and Codex configs and become yours (Codex: the `[mcp_servers.*]` tables move out of the managed block). A later install takes the kept servers over again on OpenCode and Copilot (the next uninstall removes them unless the switch is passed again); on Codex they stay as they are, not updated and not removed: to give one back to the repo, delete its `[mcp_servers.<name>]` tables from `config.toml` and install again |
| `-DryRun` | List what would go; remove nothing. With `-KeepApps`, `-Keep`, `-KeepMcpServers` or the console list it also prints a `keeps: ...` line per thing that stays |

Safety built in:
- **Your hand edits are backed up first.** Before any of these goes, it is copied into one backup folder per run, in your home folder beside the clients' config folders: `%USERPROFILE%\TailorAgents-backup\<date-time>\<client>\<same path as in the config dir>` (Codex's skills under `codex\skills\`):
  - a set-up file you edited (rules, skills, scripts, hooks, agents), when `-RemoveChanged` or the console question takes it;
  - a config file that holds values you changed (Claude `settings.json`, Codex `config.toml`, Codex `AGENTS.md` when you edited text inside its managed block, and so on), before those values are taken out;
  - Copilot's repo hook file (hooks of your own in it stay in the file, without the repo's);
  - every `*.bak-*` file the `backups` part removes.

  The run prints that folder's path at the end (`backed up N file(s) before the uninstall changed or removed them, to: <path>`; a dry run prints `would back up` and a `would be backed up: ...` line per file). A file that cannot be copied stays where it is, and the run names it. To restore a file, copy it back. The folder holds your config files as they were, tokens and keys in them included: delete it once you no longer need it. Not backed up: `rules/machine.md` and `pc-profile.json`, which the installer generates from this PC's hardware, and your session history, which the uninstall never touches.
- Files and folders go to the **Recycle Bin**, and so does the old version of each config file it rewrites. Programs, tools and plugins that winget, npm, mise, PowerShell or Claude Code uninstall do not: they come back only with a new install. An item the bin cannot take (larger than its size limit, on a drive without a bin or with it turned off, or a path over 259 characters) is kept in a run that is not interactive, and the issue says why (with both sizes when it is too big); in a console Windows asks before deleting a too-big item for good, and a No keeps it.
- A set-up installed while a client's config-dir variable named another folder stays there: install.ps1 and uninstall.ps1 name the folder and how to remove it, and remove nothing of it unasked.
- A running client is left alone. Claude Code plugins follow the same rule from a plain terminal; run from inside a Claude Code session, they go anyway and a step says to restart it.
- Programs are removed the way they were installed (winget, npm or Claude Code's own installer). Removing a program keeps its sign-in, sessions, history and own settings. A packaged desktop app may lose its own data with it (Windows decides), so you may need to sign in again after a reinstall. The Claude desktop app keeps its data.
- A tool something still needs is refused, with the reason: Git and Node while a set-up stays, ripgrep (the guard hooks use it) while a set-up stays, uv for the skills' scripts, PowerShell 7, mise while a mise tool stays, a tool's runtime (Node for npm tools, uv for pipx tools), and the PC's own mise and npm tools that need Node or uv. Only PowerShell modules that PowerShellGet installed are offered (Windows' own old Pester is not). The shell profile lines (only the unindented lines the toolkit itself writes; another line with the hook stays and is named) and the PATH entry the toolkit added for a removed tool go with it (the PowerShell profile's PATH repair line with the last of mise and direnv); of git's global config, delta's three settings go while they still hold the set-up's values, and the credential helper entries that call gh go with gh; other git config stays. A removed tool also leaves the chosen names, `pc-profile.json` and the machine rules of each set-up that stays. An essential tool comes back with the next install unless you pass `-SkipToolkit`.
- In a run that is not interactive, `-Parts all` leaves the toolkit out unless `-Tools` is given or `-Keep` names a toolkit item.
- Node and uv stay while an MCP server that stays in a client config starts with `npx`, `npm`, `node`, `uvx` or `uv`.
- A runtime line with more than one major installed (Java, .NET): one is uninstalled and the others are named with their `winget uninstall` command. Changing the line with `-RuntimeVersion` installs the new version beside the old one.
- While mise or npm cannot list their tools, mise and Node stay. A hook or script that stays because your config names it keeps the set-up's hook and script files it loads.
- A kept program still counts: a tool it needs (Node for an npm-installed CLI, Git for Claude Code) is refused like any other needed tool.
- A config file it cannot clean (comments, a broken marker) keeps the set-up files it names, and the run says which file to fix.
- At the end every client is checked: its config still reads, names no removed file, and its command still starts.

### Recipes

See first what would go:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp -DryRun
```
Remove one client's set-up, keep its program:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp
```
Remove one client completely, program included:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp,app -RemoveChanged
```
Remove every set-up, keep every program and tool:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients all -Parts setup,backups,temp
```
Remove every set-up part, keep every program, tool and plugin, and keep the MCP servers in the configs:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients all -Parts all -KeepApps -KeepMcpServers
```
Remove some toolkit tools:
```powershell
pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients all -Parts toolkit -Tools hyperfine,ruff
```
Remove the programs and toolkit tools except a few:
```powershell
pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients all -Parts app,toolkit -Keep claude-desktop,git,node -DryRun
```

## 5. Start fresh with one client

Removes every client's set-up and the other clients' programs, then installs one client (here Claude Code) anew. Your hand-edited files and earlier `*.bak-*` files are backed up on the way (section 4, "Safety built in"); each uninstall run prints its backup folder at the end. Close every Claude, Codex, Copilot and OpenCode window first, then open a normal PowerShell 7 window in your clone of the repo, for example:

```powershell
cd "$HOME\TailorAgents"
```
1. Check, then remove the other three clients. The dry runs list what would go, `changed on this PC (backed up before it goes): ...` lines name your edits, and `would be backed up: ...` lines show what goes into the backup folder:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients copilot,opencode -Parts setup,backups,temp,app -RemoveChanged -DryRun
   ```
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients copilot,opencode -Parts setup,backups,temp,app -RemoveChanged
   ```
   Codex: `cli` removes the Codex CLI; the `desktop` part of Codex is the whole ChatGPT desktop app (`OpenAI.ChatGPT`), and Windows may remove its data with it, so it is left out here (add `,desktop` to remove it too):
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp,cli -RemoveChanged -DryRun
   ```
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp,cli -RemoveChanged
   ```
2. Check, then remove Claude's set-up (its app and CLI stay):
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients claude -Parts setup,backups,temp -RemoveChanged -DryRun
   ```
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients claude -Parts setup,backups,temp -RemoveChanged
   ```
3. Install Claude again (the toolkit menu asks which tools):
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude
   ```
4. Do the steps the installer lists at the end, then open Claude.

Your sessions, history, sign-in and memory folders (`~/.claude/projects`) stay; only the set-up is replaced. To also reset the workflow settings, run `/workflow reset` in Claude afterwards.

## 6. Configure after installing

### How much the agent asks, tests and reviews: `/workflow`

Type `/workflow` in Claude Code, OpenCode or Copilot (Codex: `$workflow`) for a menu, or use a command directly:

| Command | Does |
|---|---|
| `/workflow` | Show the current values and where each comes from, then a menu: change values or reset to defaults, then this project or all projects |
| `/workflow strict` | Every check at its most thorough: full plan, failing test first, the whole suite before every commit, strict review of every task, asks before commit and push |
| `/workflow effective` | Most checks without an approval per commit: full plan, failing test first, reviewer agent on every task, the whole suite before every push, commits on its own |
| `/workflow tdd` | The defaults, but a failing test first and the whole suite once at the end |
| `/workflow balanced` | The defaults |
| `/workflow autonomous` | The defaults without mid-way questions: asks only when blocked, commits on its own, asks once before a push; tests and review stay on |
| `/workflow efficient` | Least usage that still ends checked: asks only when blocked, tests written first and all run once at the end, one review at the end |
| `/workflow prototype` | Almost nothing: no tests, no review, auto commit, never push |
| `/workflow area tests=efficient review=effective` | One level (`strict`, `effective`, `balanced`, `efficient`, `prototype`) for single areas: `planning`, `tests`, `review`, `git` |
| `/workflow set test_end=on test_scope=related` | Change single keys (tests, review, commit, push and the rest each on their own) |
| `/workflow values` | Every key with its allowed values, most detailed and safest first |
| `/workflow reset` | Back to the defaults |
| add `--project` | Only for the current repo (written to `.agents/project/workflow.json`) |

The settings for all projects live in `workflow.json` in each client's config dir (`~/.claude`, `~/.config/opencode`, `~/.copilot`, `~/.codex`), so they are set per client; a project file overrides them and all four read it. The running session keeps its settings until its next `workflow:` line (new session, resume or compaction); the stop check and `review-kind` use the new values at once. The full key list is in the installed `skills/workflow/SKILL.md`.

There are three steps of detail. A strategy sets everything. `area` sets one level for an area and leaves the others alone: Planning (questions, plan, requirements, tasks, docs, report), Tests (`tests`, `test_each_task`, `test_end`, `test_scope`, `test_gate`), Review (`review`, `review_small`, `review_at`, `review_push`) and Git (`commit`, `push`); a strategy is the same level in all four (`tdd` and `autonomous` are `balanced` with a few keys changed). `set` changes a single setting, after a strategy too. The menu offers the same three: "one strategy for everything", "a level per area" or "single settings". The table of what each level writes is in the installed `skills/workflow/SKILL.md`.

`guard_failure` says what happens when a guard hook cannot run (a time-out, or Node broken): `refuse` (the default; with Node broken no command, edit or read runs until it is repaired) or `go-on` (a delete or push can run without a question). Only you choose `go-on`, for all projects: `/workflow set guard_failure=go-on`, then run `install.ps1 -Clients claude` again (Claude Code 2.1.295 or later; the other clients already refuse).

`secret_use` says whether an agent may start a program with an `.env` file (`node --env-file`, `docker run`, `docker compose up`, `uv run`, `dotenv`, `dotenvx run`, `env-cmd`) or log in to a server with a key file (`ssh -i`): `allow` (the default) or `refuse`. Printing, copying or sending the file is refused either way; turn the use off with `/workflow set secret_use=refuse`, and a project file can only tighten it.

Seven settings say which models do the work. The names are Claude's; OpenCode, Copilot and Codex read them as steps (`haiku` = their smallest model, `sonnet` = the middle one, `opus` = the strongest of normal use, `fable` = a dearer one above it), so one project file fits all four. There the agent passes the model to its helpers but cannot switch its own session: it names the command, and `ultracode=on` means several helpers at once. `model` and `effort` are for the main session, `searcher`, `implementer` and `reviewer` for the helpers (`/workflow set model=opus effort=medium implementer=sonnet/high`), and `ultracode=on` runs every substantial task as a multi-agent workflow. `auto` leaves a choice open: the app's own menus decide. The desktop app starts each session with its own menus' model and effort, so a new session switches itself to your setting with its first message; a pick you make in the menu after that stays. In a terminal the agent can only name the command (`/model`, `/effort`).

`model_fit=on` (off by default) fills what is open: before each task the skill `model-fit` picks the smallest model and effort that should do it, checks the result against the task's criteria, allows one fix or one fresh try, and then moves to a stronger pair. It keeps a short record on this PC (`model-fit.json` in the client's config folder, for Codex in its `projects` folder: kind of task, pair, outcome, day) and starts higher or lower next time. Reviews, security work and releases never go below Opus at high effort. No choice of model can promise a correct result beforehand; the check after the work decides.

Two settings steer the skill `orchestrator`, in every client. `companies` names the companies it picks roles from (`software` by default; `/workflow set companies=software,game --project` for one repo, `all`, or `off`: only when you call it). `vetoes` says whether a stop by the security or legal reviewer holds a release: `auto` (the default: it holds, except in a session in bypass permissions mode, where work goes on and the stop stands first in the report), `on` (always) or `off` (only reported). For one session, say "vetoes off" or "vetoes on"; nothing is saved. No setting lifts the shell and file guards.

`audit_rounds` lets audits start by themselves when a task is finished, before its report: a number from 1 up (`/workflow set audit_rounds=2`) or `until-clean` (repeat until a full round finds nothing new, with an upper limit). It is `off` by default, and every strategy sets it back to `off`. Fixing what an audit finds still needs your OK, asked once before the first round. You can ask for an audit at any time, whatever this setting says: "audit this" runs one, "audit 3 times" three, "audit until clean" repeats.

Two Planning settings change how work starts: `requirements=full` records every functional and non-functional requirement, business rule and edge case (skill project-requirements) before the plan, and `deadline=ask` makes each new task start by asking for its target completion time, which the agent then tracks (`/workflow set requirements=full deadline=ask`). `deadline` is changed only with `set`; no strategy touches it.

**Tasks for a whole project.** First the specification (skill `project-spec`), then the tasks (skill `project-task-list`; Codex: `$project-task-list`). Say how far it should go:

| You write | You get |
|---|---|
| `/project-task-list prototype` | the one flow that proves the idea, usually 15-30 tasks |
| `/project-task-list mvp` | only the features the product cannot work without, usually 40-100 |
| `/project-task-list complete` | every feature of version 1.0, usually 200-500; 500 is the limit per release |
| `/project-task-list 120 tasks` | about 120: the most important features that fit, the rest noted for later; never filler tasks to reach a number |
| `/project-task-list mvp by 1 March` | the same with a deadline: it calculates how many tasks fit from the measured time per task |
| `/project-task-list complete, write all` | every task written in detail, batch by batch to the end, without stopping in between; `/project-task-list write all` does it for a plan that exists already |
| `/project-task-list` | one question with the estimate for each size |

The number comes from the features in the specification: features x 6, plus 25 %. When the deadline is too short, it shows what fits and asks: fewer features, a later date, or keep both. A list of more than about 50 tasks is planned in batches in `.agents/project/TASK-PLAN.md`: only the next 30-50 tasks are written in detail, and the session start and `tasks.mjs next` say when the next batch is due. With "write all" every batch is written in turn and checked before the next one starts; it uses more of your limit, and tasks far ahead need correcting more often.

Five settings decide the tests. `tests` says how they are written: `tdd` (a failing test first), `first` (all of the change's tests first: happy paths, errors, edge cases), `after` (the default: code, then its tests) or `off` (none). `test_each_task` (on by default) runs the tests related to each task after it. `test_end` (off by default) adds one run after the last task, and `test_scope` says what that run covers: `all` (the whole suite) or `related` (the tests related to the whole change: the changed code, what depends on it and the tests that read the changed files). `test_gate` (`commit`, `push` or `off`) makes the whole suite pass before every commit or every push.

`efficient` writes the tests first, runs none while working and the whole suite once at the end: `/workflow set tests=first test_each_task=off test_end=on`. A `workflow.json` from before these settings (its old test settings) is converted the next time `/workflow` shows or changes the settings.

### Claude Code settings (`~/.claude/settings.json`)

The install merges the repo's keys (permissions, hooks, environment, model, output style, plugins) into this file. Your own keys stay through every reinstall. You can:
- Change a value by hand or in Claude's own settings. A reinstall puts the repo's value back for the repo's keys, after backing up the file.
- Keep a change for good on every PC: run `sync.ps1` (below), commit, and install. Something you remove this way goes on the other PCs at their next install too, while it is still what an earlier install wrote (Claude Code and Copilot settings; `deny` and `ask` rules are only named, for you to remove).

### OpenCode: switching an MCP server on or off

Every MCP server the install adds to OpenCode starts switched off. To use one:

1. Open `%USERPROFILE%\.config\opencode\opencode.json`.
2. Find the server under `mcp` > `servers` (`playwright`, `microsoft-docs`, `ghidra-mcp`, `rea` or `github`; a server your PC did not choose at install is not there).
3. Set `"disabled": false` to switch it on, or `"disabled": true` to switch it off. The next install keeps your choice.

For one project only, copy the whole server entry into that project's `opencode.json` and set `disabled` there; the entry there replaces the global one. `github` also needs the environment variable `GITHUB_MCP_TOKEN`.

A server you add yourself needs `"codemode": false` in its entry. Without it OpenCode offers its tools only through the tool `execute`, which the guards refuse.

### Your own rules

- `~/.claude/CLAUDE.md` comes from `core/rules/global.md`; skills from `core/skills/`; subagents from `core/agents/`; hooks from `core/hooks/cc/`; scripts from `core/scripts/`; the file-type rules from the other files of `core/rules/`; Claude-only files from `clients/claude/files/`. A `{{agents:<name>}}` marker in a source file stands for the text of that name in `clients/claude/phrases.json`; change it there.
- The other clients are built from the same `core/` sources with their own `clients/<client>/` folder; their config dirs are `~/.config/opencode`, `~/.copilot` and `~/.codex`, and their rules file is named after `AGENTS.md`.
- To change them for good, edit those source files in the repo, then install again. A hand edit in the config dir is backed up and replaced by the next install.
- A personal note that must survive reinstalls belongs in a file the repo does not install, for example a project's `CLAUDE.local.md` (the other clients: `AGENTS.local.md`; Codex and Copilot show it at the session start, up to 4000 characters, OpenCode reads it when the project's `instructions` list it).
- See the change first: `pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude -DryRun` lists the live files that differ from the repo.

### Pulling config back into the repo: `sync.ps1`

```powershell
pwsh -NoProfile -File .\sync.ps1 -Client claude -DryRun
```
```powershell
pwsh -NoProfile -File .\sync.ps1 -Client claude
```
Copies the live native config (Claude `settings.json`, `plugins.json`; OpenCode `opencode.json`, `env.json`; Copilot `settings.json`, `mcp-config.json`; Codex the managed `config.toml` block, without comments the repo file lacks) back into `clients/<client>/files/`, so `git diff` shows what changed. The repo is public: everyone can read a pushed commit, so look at the diff first. Secrets (token-like values and webhook addresses anywhere in the file, settings whose name says so, such as `clientSecret`, and the value after a secret-named argument, header or variable such as `--api-key` inside a command; a `$NAME` or `{env:NAME}` reference stays, and an MCP header or environment entry the repo holds as a reference stays that reference even when this PC has the value itself there) and per-PC keys are left out; install keeps the PC's own values for them and lists the ones a PC lacks. Claude: a secret name another PC recorded in `settings.meta.json` stays there when this PC does not hold the value (sync lists those names); delete it there once no PC needs it. Skills, hooks, scripts and rules are never synced back: edit them in the repo. If the repo file changed since this PC last installed or synced it (you pulled but did not install yet), the sync stops and lists the keys that differ (names only). Each way on drops one side: `install.ps1` first takes the repo's changes, but puts the repo's values back over this PC's changes of those keys, so note yours and set them again before the next sync; `-Force` keeps this PC's values and drops the repo's changes. What this PC last installed or synced is recorded in `%LOCALAPPDATA%\TailorAgents\sync-state.json`. A Claude Code plugin of the repo copy that you chose is taken out by a sync only when that record shows it was installed on this PC and you removed it since; one that never got installed here stays.

## 7. Steps only you can do

- **Open a new terminal window** after an install that added programs: the new commands (`claude`, `copilot`, `opencode`, `codex`, `gh`) are not found in the one that ran `install.ps1`.
- **Sign in**: Claude Code (`claude`, then `/login`), Copilot CLI (`copilot`, then `/login`; needs a Copilot plan), Codex CLI (ChatGPT sign-in), and an OpenCode model provider (then choose the model).
- **Codex**: start `codex`, run `/hooks` (in the app: Settings > Hooks) and approve the installed hooks after the first install, and again after every install that prints `not trusted yet` or `not confirmed` for the guard hooks (section 3); until then the new or changed guards do not run. Codex's Windows sandbox may ask for a one-time set-up (a Windows prompt) the first time it writes a file.
- **GitHub Copilot app** (not the terminal `copilot`): it shares the skills, MCP servers and plugins, and gets the guards as the plugin `tailor-agents-hooks`. Whether it reads the instruction files is not documented: ask a new chat "Which guards are active, and which global rules do you follow?". If it does not know the rules, write into Settings > Sessions > App instructions: `Read and follow ~/.copilot/instructions/tailor-agents.instructions.md before any work.`
- **GitHub**: `gh auth login`, then `gh auth setup-git`, so `git push` uses that login.
- **Git name and e-mail**, if the installer lists them: `git config --global user.name "Your Name"` and `git config --global user.email "you@example.com"` (section 1).
- **Restart** each client after its install.
- **Secrets**: set any secret value the installer lists.
- Optional: an antivirus exclusion for each client's temp folder (it holds the browser profiles) and the toolchain folders the installer names (those of mise, cargo, rustup and NuGet that exist).

- **A variable or PATH entry** a step asks for: press Start, type `environment variables`, open "Edit environment variables for your account", add the variable with New (or open `Path` and add the folder), then open a new terminal window and restart the client.

## What the guards do

Guard hooks look at every command, edit and read before it runs:
- **Asked first:** pushes, deleting or moving branches and tags, rewriting the Git history, on GitHub merging or closing a pull request, releases, repo settings, secrets and `gh api` writes (opening an issue or pull request and commenting are not asked), publishing, installs, `mise use`, deletes such as `rm`, deploys, restarts and changes of services, deletes in databases and cloud accounts, and changes to Windows itself (registry, `setx`, `netsh`, scheduled tasks). Claude Code and OpenCode show a permission dialog; Codex prompts for the commands it has a rule for and refuses the other forms; Copilot refuses them, and you run the command yourself.
- **Refused:** reading or printing secret files (`.env`, `prod.env`, keys, and the token files of other programs in your home folder, such as `~/.npmrc`, `~/.netrc`, `~/.kube/config` or `~/.aws/credentials`; templates such as `.env.example` and `.env.local.example` stay readable, and may be copied to a `.env` that does not exist yet), copying or sending a folder that holds keys (`~/.ssh`), commands that print tokens (`gcloud auth print-access-token`, `docker compose config`), commands that throw away work such as `git reset --hard`, commits and pushes that skip the Git hooks (`--no-verify`, `HUSKY=0`), starting a dev server, and reaching into another client's folders. The message names the allowed way.
- **Bypass mode** counts every asked-first item as approved, so no question shows; the refusals stay, and Copilot and Codex keep refusing the commands they cannot prompt for.

## 8. Troubleshooting

| Message or symptom | What to do |
|---|---|
| "Run install.ps1 from a normal terminal, not from inside a packaged desktop app ..." or "Run uninstall.ps1 from a normal terminal, not from inside the Claude desktop app ..." | Open Windows Terminal or PowerShell 7 outside the agent's app and run it there |
| `claude` (or `copilot`, `opencode`, `codex`, `gh`) "is not recognized" right after an install | Open a new terminal window: the one that ran the install keeps its old PATH |
| "it is running (...), so nothing of it was removed" | Close every window and terminal of that client (Task Manager shows leftovers), then run again |
| "node (PID n) cannot be checked" | Windows did not hand over that program's command line, so an npm-installed client may be running: run uninstall.ps1 from an elevated terminal, or close that program |
| "its plugins stayed" | Same: Claude Code was running; close it and run again |
| A config file "was left alone" (comments, not plain JSON/TOML) | Remove the comments or fix the file, then run again |
| `kept (changed on this PC): ...` | That is your edit and it stayed; add `-RemoveChanged` to back it up and remove it too |
| "... could not be backed up to ..., so it stayed" | The backup folder could not be written (disk full, a file in its place, a path too long); fix that, then run again |
| An item is too big for the Recycle Bin | Raise that drive's Recycle Bin limit, or delete the item by hand |
| A tool "stayed" with a reason | Something still needs it (the reason names what); remove that first or keep it |
| `heavy.mjs` exits 75 | Not started in time; the line before it names the cause. Slots in use or too little free RAM: wait for the other build or test run to finish. CPU busy: wait for or close what loads the PC. Then run again |
| A `failed` line or an issue about a program or tool at the end of an install | Read the message above it, remove its cause (no network, a running program, a full disk) and run `install.ps1` again with the same options: it is safe to repeat |
| The session starts with `hook errors since the last session start` | A guard or helper hook failed and let the action through; `hooks.log` in the client's temp folder has the full lines |
| The agent says a guard refused a command | The guard hooks block risky commands; the message names the allowed alternative |
| `git add` or `git commit` is refused with `never commit secrets` | Git would take a new `.env`, key or credential file. Add it to `.gitignore`, or leave it out as the message shows |
| `sync.ps1` stops: repo file changed | Its `differs:` lines name the keys. Note this PC's own changes of them, run `install.ps1` (it puts the repo's values back), set yours again and sync; or `sync.ps1 -Force`, which drops the repo's changes |
| Codex: no guard runs, or the installer prints `not trusted yet` or `not confirmed` | Run `/hooks` in `codex` and approve the hooks listed as new or changed; needed again after every install that changes them |
