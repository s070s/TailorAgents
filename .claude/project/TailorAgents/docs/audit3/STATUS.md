# audit3 status (2026-11-28 night: all agent work done, owner steps below)

Plan: `C:\Users\me\.claude\plans\i-want-to-anticipate-functional-tower-of-f2bf2f25-2933-48b4-8ac1-018c1e80dc9a.md` (approved 2026-11-24). Owner later: "keep going, fix them all"; 2026-11-25: "100% agentic work" (no human steps), "stop cleanly before expending usage".

## Done
- B scan complete: 592 verified findings (`wave1.json`, `wave2.json`, `wave3.json`; 3 Critical, 35 High, the rest Medium and Low).
- C fixes complete. Every fix chain was implemented, scoped-tested, reviewed by the `reviewer` agent and given one review fix round:
  - Part 1, main 5c9e5c5: E, F, G, H2, H3, H4, SA, SB.
  - Part 2, main afe492d (pushed 2026-11-26): A, B, C, D, H1, SC, LB, LC, LD, LG, LA, LE, LT. A is the shell guard, including both Critical lexer fixes.
  - Last fix, main 3a25cd1 (pushed 2026-11-26): G10G11-11, the shell guard's home spellings built from one list (chain LH, reviewed).
- `registry.md` lists every finding's outcome, generated from `fix-reports.json` (93 agent reports): 509 fixed, 18 fixed with a trade-off variant, 57 skipped with reasons, and 8 live-PC rows with no report (see below).
- Full suite on the final tree: green as the landing gate of afe492d and again of 3a25cd1. The two load-timing tests that failed under heavy load were fixed to stop depending on PC speed (land test; 10-minute hang guard in the install tests).
- Replay of 2,000 real commands through the new shell guard: 18 new refusals, 17 new asks, 7 new allows, all intended:
  - Refusals: PowerShell `[IO.File]` writes into repos, and kills fed by a process lookup.
  - Asks: a computed word before `--` in `rg` (it could be `--pre=<program>`), and `gh pr close --delete-branch`.
  - Allows: redirects into the temp scratchpad.
- Repo remotes `claude-src` and `opencode-src` (folders gone) removed (LIVE-05).

## Done 2026-11-27 (weekly usage 92 %)
- Dry run of all four clients. It showed the Codex `config.toml` merge refused as invalid TOML: the PC's own `[shell_environment_policy.set]` table against the block's `set = { ... }`. Fixed in main 873c7f9 (pushed): such a table is kept as the PC's. New test added; toml-merge and Codex install tests pass.
- Reinstalled from main 873c7f9: Codex, Copilot, OpenCode (`install.ps1 -Clients codex,copilot,opencode -SkipToolkit -SkipPlugins -SkipApp -SkipCli`), no issues. Backups are `*.bak-20261127-152920-518-13960`.
- Live check in a scratch repo (`%TEMP%\claude\audit3\live`): `find` is refused with "Use: fd" by the installed guard on Codex (`codex exec`), Copilot (`copilot -p`) and OpenCode (`opencode-cli run`). Codex ran SessionStart, UserPromptSubmit, PreToolUse and Stop.
- Found: Codex's own top-level model `gpt-5.6-sol` (the PC's key, not the repo's) is not in Codex 0.170.0's model list (`codex debug models`: gpt-6-luna, gpt-5.6-terra, gpt-5.6-luna), so plain `codex` fails with "not supported when using Codex with a ChatGPT account". The live check used `-m gpt-5.6-terra`. Not changed: the main model is the owner's choice and lives in Codex's own folder.

- Probes recorded in docs/CLIENT-FACTS.md and OPENCODE-FACTS.md (main 8d82cd2): all 134 Codex prompt rules give `prompt` in `codex execpolicy check` (0.170.0); a commit Codex makes has no attribution trailer; Copilot 1.0.117 passes the UserPromptSubmit context to the model; `copilot -p` has no plan-mode switch (plan-mode probes stay interactive).
- D1 range review done (workflow wf_dd559a5e-b1a, 5 `reviewer` agents by area): 25 regressions across chains (2 High, 12 Medium, 11 Low; list in `%TEMP%\claude\audit3\rr.json`, durable copy in the workflow journal `C:\Users\me\.claude\projects\C--Users-me-Desktop-handoffs\f2bf2f25-2933-48b4-8ac1-018c1e80dc9a\subagents\workflows\wf_dd559a5e-b1a\journal.jsonl`). All fixed by 4 implementers, then two review rounds (round 2 closed a remaining secret-in-URL leak, round 3 fixed a leak round 2 caused). Full suite 10,355/0 on round 2 and green as the landing gate; replay 0 new blocks, 0 new allows. Landed and pushed as main 3900df1.
- Codex, Copilot and OpenCode reinstalled again from 3900df1 and the live `find` check passes on all three.
- Not recoverable: the installs of 2026-11-27 ran the old backup pruning (RR-INST-02, fixed in 3900df1), so older `.bak-*` generations of the three clients' files were deleted; a PC edit kept only in such an older backup is gone.

## Done 2026-11-28 (owner answers of 10:40, 11:12 and 15:19)
- Kept choices changed by the owner, main 7def68c (pushed): OpenCode no longer holds edits back while a session's parent lookup has not answered (RR-AD-01); Copilot lets `ssh -T host` with no command run (RR-AD-02); OpenCode `git clean -n` / `--dry-run` run without asking, chained forms denied (RR-AD-05). Kept: a narrowed Grep is not cached (RR-FG-02).
- Round 4, main aa5a441 (pushed):
  - `fix/rr-late`: the shell guard's PowerShell lexer keeps a stack of open groups; Start-Process lists, comma lists and list variables get the same verdict as their plain forms; every High item listed for it on 2026-11-27 is closed.
  - LG: the secret-file check of `rg` follows `cd` (also `cd -`, `popd`, `Set-Location -Path:x`).
  - H1: the meta records the secret's flag name (`secretListFlags`); install finds the PC's key by that flag.
  - W1456-04: task schema 2.3; task files no longer copy the template's fixed texts. The next `tasks.mjs build` migrates 2.0–2.2 files and names any customised fixed text it drops.
  - Interactive `/workflow` menu (bare `/workflow`) on all four clients, through each client's question tool.
  - Dropped by the owner: LE and K1-05.
- One final review over the whole round (workflow wf_d92be42d-e15, 5 `reviewer` areas, each verified): 22 findings (3 High), all fixed in one round with no re-review, as the owner asked.
- Tests: one full suite at the end. Its only failures were time-outs while another session's suite kept the CPU at 100 %; the guard is as fast as on main (one call 95–145 ms on Claude, Copilot and Codex renders, same verdicts). The 13 failed files then passed as the landing gate on a calm PC. Replay against 3900df1: 0 new blocks, 0 new asks; one intended new allow (a `$out` write into Temp).
- Codex, Copilot and OpenCode reinstalled from aa5a441 (backups `*.bak-20261128-235440-221-2760`). Live check in a scratch repo: `find` is refused with "Use: fd" on all three (`codex exec -m gpt-5.6-terra`, `copilot -p`, OpenCode's `opencode-cli run`, which lives in `%LOCALAPPDATA%\Programs\@opencode-aidesktop\resources`, not on PATH).

## Owner steps
- Codex: run `/hooks` and approve the PermissionRequest and PreCompact guard hooks (Codex skips them until then); choose a model with `/model` (the PC's `gpt-5.6-sol` is not in Codex's list).
- D3 Claude: not reinstalled. The new `settings.json` drops two deny entries (`Bash(git checkout --:*)`, plain `git clean`; the shell guard covers both), which widens the agent's own permissions, so the agent does not run it. Owner command (Terminal tab): `pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "C:\Users\me\Desktop\Dev\TailorAgents\install.ps1" -Clients claude -SkipToolkit -SkipPlugins -SkipApp -SkipCli`.
  - Rollback for any client: the same install from the baseline worktree `%TEMP%\claude\audit3\base` (67739bd).
- Interactive-only probes stay with the owner's own sessions (Copilot plan-mode allow and the preToolUse/permissionRequest order, Codex PreCompact and /plan permission_mode, OpenCode `execute` nested MCP call and config order).
- Live-PC rows, not changed (owner-only or trade-off): LIVE-01, 02, 04, 06, 09, 10, 12, 13.

## Lessons
- At most 2-3 fix chains at once (2 heavy slots). Land with the full-suite gate only on a quiet PC: two gates failed on load-timing tests while 4 chains ran.
- Review fix rounds wander out of their area: brief them with the area's file list.
- A gate run while another session's suite runs fails on time-outs only; wait until no other test job runs and the CPU stays under 40 % (`%TEMP%\claude\audit3\wait-calm.mjs`), then land.
