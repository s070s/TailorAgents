# Handover of w1-adapt-p2

## docs/OPENCODE-FACTS.md, section 6 "Tools (2.x)", new paragraph after the one that starts "Probe-observed ids and inputs"

Text:

Path forms: `read`, `glob`, `grep`, `edit`, `write`, `patch` (its move target too) and the shell's `workdir` resolve a path the same way (`FileAccess.resolvePath`): on Windows `/x/`, `/x:/`, `/cygdrive/x/` and `/mnt/x/` at the start become `X:/`; then `~` and `~/` (on Windows `~\` too) become the home folder; a relative path is read from the project folder. `guard-core.mjs` `resolveFrom` does the same. Source: published npm packages `@opencode/core` 2.3.0 (`dist/file-access.js`) and `@opencode/util` 2.3.0 (`dist/fs-util.js`, `windowsPath`), read 2026-12-27; not probed.

Why: the guard fix OAP-AUD4-W1-ADAPT-04 relies on this fact, and AGENTS.md wants client facts recorded with source and date. The file is not in the packet's list. The code comments in guard-core.mjs name the two packages, so nothing dangles until this lands.
