# Handover of w2-adapt-p3

## docs/OPENCODE-FACTS.md, section 5 "Plugins (2.x)", new row after the one that starts "`ctx.session.hook("prompt", e)`"

Text:

| The prompt hook runs for every `session.prompt`, a subagent's session included: the `subagent` tool sends the first task and each follow-up to the child session through it. Text put in with `session.synthetic` (a background subagent's result, a plan mode reminder) does not run it. Subagents always run in the background, so the user can switch the parent's agent while they work. `guard-core.mjs` `inheritMode` relies on both. | the published `@opencode/core` 2.3.0 (`dist/tool/plugin/subagent.js`, `dist/session/prompt.js` and their chunks), read 2026-12-27, not run |

Why: the guard fix OAP-AUD4-W2-ADAPT-13 relies on this fact, and AGENTS.md wants client facts recorded with source and date. The file is not in the packet's list. The code comment in guard-core.mjs names the package and the date, so nothing dangles until this lands.
