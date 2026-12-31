# Handover of w2-hooks-p3

## docs/CLIENT-FACTS.md, Claude Code table, row "Memory file frontmatter", last sentence

Old: The stop's wip check skips a wip whose `originSessionId` names another session, in a folder other than the launch folder's

New: The stop's wip check skips a wip whose `originSessionId` names another session, in a folder other than the launch folder's; for one in the launch folder's it blocks once and says to continue or delete the file only when this session took over its task (the note after a compaction says the same)

Why: OAP-AUD4-W2-HOOKS-15 (R4-HKBASE-04) changes the text for the launch folder's file; its better_fix asks for this line.

## docs/CLIENT-FACTS.md, Claude Code table, row "Global instructions", second cell

Insert after "project `CLAUDE.md` (may `@import` `AGENTS.md`)":  and, beside it, the personal `CLAUDE.local.md` (doc, https://code.claude.com/docs/en/memory, 2026-12-27)

## docs/CLIENT-FACTS.md, Copilot table, row "Global instructions", second cell, at its end

; `AGENTS.local.md` is in no list of files Copilot reads and its name is not in the 1.0.117 runtime, so `session-start.js` prints it (`client.json` `showLocalInstructions`)

## docs/CLIENT-FACTS.md, Codex table, row "Global instructions", second cell, at its end

; `AGENTS.local.md` is not read (`codex debug prompt-input`, 0.170.0, 2026-12-26), so `session-start.js` prints it (`client.json` `showLocalInstructions`)

Why: OAP-AUD4-W2-HOOKS-13 (R4-CFCODEX-04, R4-CFCOPILOT-10) relies on these three facts; the finding and its check hold the runs.

## docs/MANUAL.md, the bullet "A personal note that must survive reinstalls belongs in a file the repo does not install"

Old: for example a project's `CLAUDE.local.md`.

New: for example a project's `CLAUDE.local.md` (the other clients: `AGENTS.local.md`; Codex and Copilot show it at the session start, up to 4000 characters, OpenCode reads it when the project's `instructions` list it).

Why: OAP-AUD4-W2-HOOKS-13; until now nothing read that file on Codex and Copilot.
