# Handover w3-inst-p1

1. `docs/MANUAL.md`, section "Pulling config back into the repo: `sync.ps1`", the paragraph that starts "Copies the live native config". After "install keeps the PC's own values for them and lists the ones a PC lacks." add:

> Claude: a secret name another PC recorded in `settings.meta.json` stays there when this PC does not hold the value (sync lists those names); delete it there once no PC needs it.

Why: the names no longer leave the repo with a sync from a PC that lacks the value, so a name that is out of use has to be deleted by hand.

2. `docs/CLIENT-FACTS.md`, the row "Plugin commands of the installer". After "`plugin list --json` (array of `{id, scope, enabled}`)" add:

> , one entry per scope, so a plugin installed at user and at project scope is listed twice, also from a folder outside that project; a local marketplace has `source` `directory` and its full `path` (both seen with CLI 2.1.358 in a scratch config, 2026-12-26)

Why: `clients/claude/sync.ps1` now exports only user-scope entries and leaves `path` out, and names this file as the source for the scopes.
