---
name: usage-pacing-and-stable-stop
description: Use before agent batches or long test sweeps, with a budget or deadline, usage limit near or hit, or to save, merge, stop for now. Not for estimates.
---

# Usage pacing and stable stop

Plan usage is a budget with a hard edge, and the user's remaining capacity may belong to other work. Two rules carry everything: **read usage before every batch**, and **plan backwards from the stop** so every started unit lands green before it. A smaller finished change beats a larger one cut off by a limit.

**Adapter:** `adapters/<project>.md` (owner's gates, stop rules, wrap-up wording, item and CI durations, machine size). Without one, use the defaults below and ask the user once for any stop time. A {{agents:project-profile}} found by walking up from the working directory (the profile used by parallel-helpers / gated-ship; it may sit above the repo, at the workspace root), when present, is a second source for the same facts: read it before asking.

## Before every batch

1. Read usage fresh: `{{agents:usage-pacing-and-stable-stop-1}}). Log `| time | 5h % | weekly % | note |` in the program ledger (see `program-ledger`). Usage is per account: a new account starts a new row. If no usage tool exists, say so once and pace by time plus the user's stated limits; never pretend to know the numbers (a "before 90% of 5-hour usage" rule ran blind for weeks in 2026-08).
2. Start the batch only if all gates pass (defaults; the adapter or a dated owner instruction overrides):
   - 5-hour window at most 40% used;
   - weekly window rose fewer than 13 points since the first reading of the local day;
   - weekly window below 90%.
3. Check the clock against the stop time (below) and the machine: in-flight items sized to CPU (adapter), other heavy sessions running? {{agents:usage-pacing-and-stable-stop-3}}. Contention produces flakes, and flakes cost more usage than they save.
4. After the first two batches compute points per item and update the estimate.

A stop time ("work until the reset at 05:00") is a deadline, not permission to spend faster: keep the default gates unless the user also says to spend freely. Owner pacing words are literal and time-boxed: "spend freely until the reset" means unused capacity before the reset is lost, so relax the 5-hour gate (start nothing new at >= 85%) but keep the weekly cap. Record every override in the ledger with the quote and its end time.

## Hard stop: work backwards

`last start for an item of size X = stop - (longest observed duration of X) - wrap-up block`

The wrap-up block covers: everything merged, push, CI to the end, fix red, cleanup, ledger, report. Run `uv run --no-project python -I "{{agents:skills-dir}}/usage-pacing-and-stable-stop/scripts/stop_math.py" --stop 05:00 --item M=<longest M> --item S=<longest S> --ci <measured>` for the times; `--ci` is required: the measured time of the last gate before the stop (the CI wait under `ci=github-actions`, the local landing gate under `ci=off`), add `--fix` when that gate was red recently. Without `--item` the script uses the owner's 2026-10-07 sizes (M=3h12, S=2h15), so pass the project's own. The owner's evidence (2026-10-07, Godot project, 4 items in flight): M items took up to 3.2 h, S about 2.25 h, CI 48 min, so a 05:00 stop gave **no new M after ~00:45, no new S after ~01:45, everything merged by ~04:00**.

- Never start a large or critical item close to the boundary just because a slot is free: finishing already-designed held work is the better use (2026-09-27: four big items deliberately not started 1.5 h before a stop).
- **Never schedule a self-resume** (no scheduled task, cron job, wake-up timer or `/loop`) for a long program unless the user asks for one in this session; the window after a reset may be reserved for the user's own work (owner rule 2026-10-07 18:40). Print `PAUSED: <reason>. Resume with: resume` and stop.

## On a breach or a stop request

1. Launch nothing new, and do not offer to squeeze in "just one small item". Check what is actually running (background tasks, workflows, `git worktree list`) before saying "nothing is running".
2. Items with 0 commits that just started: stop them, remove their worktrees with `worktree.mjs remove` of skill `parallel-helpers` (a bare `git worktree remove` deletes git-ignored files without a word) and their branches.
3. Nearly-done items: let them finish, review and merge.
4. Not landed when time runs out: commit it on its own branch (`wip/<id>` when it has none), with the tip SHA and finishing instructions in the ledger's RESUME line.
5. Then the wrap-up. On a gate breach with nothing left to land, print `PAUSED: <reason>. Resume with: resume` and stop.

{{agents:usage-pacing-and-stable-stop-2}} are **unverified**, not "rejected" or "refuted" (2026-09-03: 23 of 28 agents errored).

## Wrap-up (save, merge, clean up, stop)

Use the user's own wording if the adapter records it, and execute every clause.

**What the request allows.** The user asks for this stop ("stop for now", "save, merge and stop"): that is the go-ahead to merge finished work into the main branch, push it, and delete the branches and worktrees this work created. It never covers:
- branches of other people or sessions: list them, and ask before merging or deleting one;
- a push that deploys a live site (skill visual-safe-deploy), and a force push;
- what the `workflow:` line or the user's words rule out: with `push=never` or "don't push" the merge stays local. For `push=ask` this request is the yes.
A gate breach or a deadline is no request: then push only with the adapter's standing rule or the user's words this session, else report how many commits are ready.

1. **Save first**, the session can end at any moment. Commit every started unit on its own branch, unfinished work too, and write the resume notes: done, in flight, next step, decisions, open questions, each unmerged branch with its commit id and why it is not merged, and the commands that run the checks. They go into the ledger (its form: `program-ledger`), or into the project's `wip.md` when there is none.
2. **Sort the branches**: `git fetch`, then the overview script of skill `branch-merge`. To land: finished branches of this work whose checks passed on the commit that is merged. Red, unfinished or not checked: stays on its branch, named in the notes.
3. **Land** each through `gated-ship`, one after the other: it checks the merged result again before the target moves and pushes it; never "merge now, test after" to beat the clock. A conflict goes by `references/conflicts.md` of `branch-merge`. Checks that fail after the merge, or a conflict you cannot resolve with confidence: that branch is not merged, and the notes say why. Before a push count the commits it publishes, `git rev-list --left-right --count origin/<main>...HEAD`, and say the number (a push once carried 11 commits, not the 3 expected).
4. `ci=github-actions` only (with `ci=off` skip 4-5: the local gate is the check): watch CI on the pushed SHA to the end and judge it (see `gate-and-ci-verdict`); report elapsed and expected time while waiting. A docs-only push needs no polling: check once later.
5. Red: fix at the root, push again, watch again.
6. **Delete what landed and is no longer needed**, only what this work created: its branches, local and remote, as "Clean up" of `branch-merge` says (the stop request stands in for the plan); its worktrees, servers, stashes, temp files and logs with steps 2-3 of `session-closeout`. **List every deleted branch (with its commit id) and path** in the report. Older branches that read `merged` in the overview: list them too and ask once whether they go.
7. Bring the notes of step 1 up to date: "STOPPED AT A CLEAN BOUNDARY", what landed, CI run id and verdict when `ci=github-actions`, flakes to sweep, the RESUME line. Project notes and memory: `session-closeout`, steps 4-7.
8. Report: merged, pushed, deleted, CI verdict (`ci=github-actions`), and what is parked or not finished and why; what the user must decide is a question. What comes next stays in the ledger's RESUME line.

Then stop: start nothing new and schedule nothing (rule above).

Clean-stop acceptance: CI green on the pushed SHA (`ci=github-actions`; with `ci=off` the local gate green on it); `main == origin/main` when pushing was allowed; nothing left of this session's merged worktrees and branches, stashes or test processes; every branch that stays is committed and named in the notes; working tree holds only known machine-local edits.

One part each: this skill decides when to stop, what lands and in which order; `session-closeout` does the project notes, memory and leftovers; `program-ledger` holds the resume entry and the hand-off.

## While running

- Keep the coordinator's context lean: delegate reading, ask agents for compact returns, print short status lines.
- Every status or waiting message names each background task and what it is FOR; "waiting on agents" alone reads as a stall.
- Mechanical items may run on a cheaper model; audits, reviews and designs stay on the strongest one (adapter).

## Common mistakes

| Mistake | Fix |
|---|---|
| Launching a batch without a fresh reading | Gate step 1, every batch |
| Computing deadlines from a guessed clock | the session's time line, else the shell's clock (`Get-Date` / `date`); ledger times drifted 3.5-4 h once |
| Self-scheduled resume after the stop | Forbidden unless asked this session |
| "CI is green" without watching it | gate-and-ci-verdict |
| Cleanup that deletes silently | List every deleted branch and path |
| Merging a red or foreign branch to leave nothing behind | It stays, named in the notes |
