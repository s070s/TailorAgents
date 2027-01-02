# Audit 6: work files

The inputs and tools of audit 6, kept so that another session can go on with the open tasks (`OAP-AUD6-*`). They are copied from the scratch folder of the session that ran the audit; the paths of that session are replaced by placeholders.

## Placeholders

| Placeholder | Meaning |
|---|---|
| `@@WORK@@` | the scratch folder the tools run in (a copy of this folder) |
| `@@REPO@@` | the checkout of TailorAgents |
| `@@TRIAL@@` | the mount point the test wrapper uses inside its private namespace (any unused path) |
| `@@SCRATCH@@`, `@@HOME@@`, `@@TMP@@`, `@@SESSION@@` | other folders of the first session; only found in logs and results |

## Go on in a new session (Linux)

1. Copy this folder to a scratch folder outside the repo and fill the placeholders: `grep -rl '@@WORK@@\|@@REPO@@\|@@TRIAL@@' . | xargs sed -i "s#@@WORK@@#$PWD#g; s#@@REPO@@#/path/to/TailorAgents#g; s#@@TRIAL@@#$TRIAL#g"` (`TRIAL` = an unused path, for example a new folder under `/mnt`).
2. `tools/a6-test.sh` is the only way tests ran (clean environment, Node 24, scratch home). `baseline.json` is the gate set: the tests that passed twice at `e0fc6a5` in the first session's container. On another machine build a new one with two runs (`tools/baseline.mjs`).
3. Open work per batch: `node tools/ready.mjs <running batch ids>` lists the batches that share no code file with an open earlier batch. `node tools/start.mjs <ids>` makes one git worktree per batch and prints the arguments for `fix-round.workflow.js.txt`.
4. Each batch: the fix agent reads `briefs/FIX.md` and `node tools/batch.mjs <id>` (the findings with the verifier's better fix and the coordinator's note), a reviewer reads `briefs/REVIEW.md`, a repair reads `briefs/FIXROUND.md`. Batches that touch guards, adapters, the repo launcher or PowerShell get a second reviewer.
5. Landing: `tools/peek.sh <id>` (dry run), `node tools/land.mjs <id>` (cherry-pick onto the work branch), then `node tools/state.mjs`, `node tools/registry.mjs --write`, `node tools/fixes-md.mjs` and `tasks.mjs set`.
6. Before a push: `tools/gate.sh <commit> <name> <last pushed commit>`.

## Files

| File | Content |
|---|---|
| `findings.json` | every finding of round 1 with its verified details, the verifier's better fix and the coordinator's note (conflicts, owner's answers) |
| `batches.json`, `same-fix.json` | the 68 fix batches (files, findings, wave, round) and the groups that are decided together |
| `landed.json`, `state.json`, `fix/` | what landed, the state per registry row, and the result and review files of each batch |
| `fix/H03.open.md`, `fix/H03.patch` | the one batch that was worked on and not landed: its commits and its open points |
| `owner.json`, `routes.json`, `notes-extra.json` | the 8 owner decisions with the answers of 2027-01-02 and what follows from them |
| `followups.json` | small leftovers a batch could not make because the file was outside its list |
| `seeds-round2.md` | seeds for audit round 2 |
| `accepted.md`, `allowed/`, `scan-accepted.json`, `renamed.json` | check lines accepted by the coordinator, each with its reason |
| `RUBRIC.md`, `decisions.md`, `briefs/`, `tools/`, `fix-round.workflow.js.txt` | the method |

## Limits set by the owner (2027-01-02)

- At most one more audit round (round 2).
- The owner-approved changes are those of `proposal.md`, column "Answer".
- What is never changed without the owner: `PLAN.md` section 10.

## Removal

This folder is working material. The close-out task (`OAP-AUD6-CLOSE`) removes it, or cuts it down to what the Windows task needs.
