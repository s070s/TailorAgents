# audit3 evidence baseline (2026-11-24, repo 67739bd)

Scratch and raw outputs: `%TEMP%\claude\audit3` (render/, t-*.json, transcripts*.json, install-dry.log). Scripts: `count-loaded.mjs`, `time-hooks.sh`, `transcripts.mjs` there.

## Coverage
- `components.json`: 197 map components in 81 units, plus the live-state units V1-V9 = 90. All 407 tracked files are assigned (32 by hand: `extra_files`). Correction: the ask-first list has 39 entries, not 43.

## Always loaded, per client (characters, rendered at 67739bd)

| client | rules file | skill descriptions (count) | agent descriptions | agent bodies (impl / rev / search) |
|---|---|---|---|---|
| Claude | CLAUDE.md 21,207 | 8,299 (56) | 532 | 1,473 / 1,681 / 443 |
| OpenCode | AGENTS.md 23,002 | 8,921 (60) | 549 | 1,709 / 1,983 / 800 |
| Copilot | instructions 23,450 | 8,299 (56) | 576 | 1,564 / 1,785 / 542 |
| Codex | AGENTS.md 22,365 | 8,921 (60) | in config.toml | 1,533 / 1,629 / 471 |

Skill description characters here are name + description; the repo's budget test counts its own way (8,000). OpenCode and Codex carry 4 more skills (the file-type rules as skills).

Hook output: session start 17 lines, 3,449 bytes in this repo (2,582 in handoffs), 830-850 ms; per prompt one line (~75 bytes).

## Time per call (hyperfine, 15 runs, median, this PC idle-ish)

| hook | median ms |
|---|---|
| `node -e 0` (floor) | 54 |
| `pwsh -NoProfile -Command exit` (floor) | 295 |
| Claude pre-bash (2-command line) | 120 |
| Claude sweep --quick (runs beside pre-bash) | 77 |
| Claude pre-read Read / Grep | 100 / 147 |
| Claude pre-edit-write (Edit) | 189 |
| Claude user-prompt-submit | 77 |
| Claude permission-request | 76 |
| Copilot adapter pre-tool (shell) | 309 |
| Codex adapter pre-tool (shell, wrapped in pwsh like its hooks file) | 634 |

Per shell call: Claude ~120 ms (two hooks in parallel), Copilot ~310 ms, Codex ~630 ms, of which ~295 ms is the pwsh start.

## Real use (this PC's Claude transcripts)
- 1,191 transcripts since 2026-09, 92,004 tool calls, 60,884 shell calls. Guard refusals recorded in the current format are rare (17 `PreToolUse:Bash hook error` lines in all): `wc is blocked` 8, `shell writes to $VAR` 2 (plus 2 reproduced in this run: a redirect to `$W/x` where `W` was set to a temp path earlier on the same line is refused; false refusal).
- Skills used through the Skill tool: very rare (built-in-browser 15; every set-up skill 0-2).
- Subagents: general-purpose with opus 276, no model 80, sonnet 78; the defined implementer/reviewer/searcher agents do not show in the counts.
- `hooks.log`: 232 lines, 216 of them `permission-request: approved <tool> in ` with an empty mode after "in"; 15 busy-orphan notes, 1 stop.
- `durations.jsonl`: 2,000 entries (at its cap).

## Installed against repo (dry run, Terminal tab)
All four clients: 0 created, 0 replaced, 233-247 unchanged; config files unchanged. Codex: the PermissionRequest hooks are "not trusted yet" (owner `/hooks`). The steps list always prints sign-in and `gh auth login`, signed in or not.

## Wiring facts
- Codex SessionEnd hook timeout is 3 s (runs the adapter, which runs sweep).
- Every `client.json` key is read by at least one hook or installer file (no one-ended key).
