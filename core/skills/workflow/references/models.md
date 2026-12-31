# Applying the model settings

The `workflow:` line shows only the model keys a file sets. `auto`, or a key that is not in the line, is open: this client's own choice stays, or skill `model-fit` decides when `model_fit=on`.

## The names are steps
A project's settings hold for every client, so the names are Claude's and mean a step here:

| Name | Means here |
|---|---|
| `haiku` | the smallest, cheapest model this client offers for coding |
| `sonnet` | the middle one |
| `opus` | the strongest one of normal use |
| `fable` | a dearer one above it; none offered: the `opus` step |

Take the models from the client's own list and prices, never from memory; when two could fit a step, ask once. `xhigh` and `max` mean the nearest effort the model offers. A full `claude-…` id counts only where the client offers that model.

## Main session: `model` and `effort`
{{agents:models-session}}

Say it once, with the first answer of a new session or after the user sets a key, and only when it differs from what runs. A pick the user makes after that stays.

## `ultracode`
`on` is the user's standing yes to several helpers at once: split every substantive task and run its independent parts together (skill `parallel-helpers`; several specialities: skill `orchestrator`), not questions, single edits or a handful of commands. Read the usage first (skill `usage-pacing-and-stable-stop`). `off` starts none by itself.

## Helpers: `searcher`, `implementer`, `reviewer`
{{agents:models-helpers}}

These keys replace the models other texts name for the same job. A helper that fails with a pair the user fixed: say so and ask before another pair does the work.
