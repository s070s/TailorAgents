# How to audit this repo (notes from audits 4 and 6)

For the session that runs the next audit. The method is the skill `core/skills/audit/`; this file holds only what is special to this repo and what earlier audits learned. Written 2027-01-02 from audit 6 (`docs/audit6/`).

## 1. Before the first agent

1. Ask the owner four things at once: scope, how deep changes may go, how records are kept, and whether many agents may run. Write the answers into the plan.
2. Ask for the stop rule as something the session can count: a number of batches, rounds or hours. A session cannot read the owner's usage meter.
3. Copy the "not changed without the owner" list of `docs/audit6/PLAN.md` section 10 into the plan. Every finding that touches it becomes one owner decision with options and a recommendation.
4. Read `.agents/project/DESIGN.md` and the decision register first, so that accepted gaps are not reported again.

## 2. Test baseline

1. Run the full suite twice on the start commit. The gate set is the tests that pass both times. On Linux about 1,070 tests fail by design (Windows paths, PowerShell, cmd).
2. Run every later test with the same options as the baseline (with `uv` and a browser). Without them the browser tests skip and the comparison reports a failed gate.
3. One full run took 32 minutes on 4 cores with nothing else running.
4. The gate tree must be a clone of its own. In a linked git worktree the test user does not own the git folder, and the tests that call git fail with "dubious ownership".

## 3. Audit round

1. Cut the repo into units of at most 150 KB for one auditor. Audit 6 used 36 units: code changed since the last audit, every helper and skill by family, four sweeps across skills, eight topic sweeps.
2. Each auditor gets a verifier that tries to prove every finding wrong. The verifier's "better fix" was the one the fix agents used; keep it with the finding.
3. Run one more pass over all findings for duplicates and for pairs of fixes that conflict. Audit 6 found 0 duplicates and 34 conflicting pairs; each got one sentence that settles it.
4. Cost of round 1 in audit 6: 72 agents (36 auditors, 36 verifiers) used 17.5 million subagent tokens; 8 more agents ran the second checks. Result: 431 verified findings (7 High, 126 Medium, 298 Low).
5. Tell auditors to describe private values (names, PC names, hardware), never to quote them. The registry is public.

## 4. Fix batches

1. A batch is at most 4 High, 7 Medium or 10 Low findings for one fix agent in its own git worktree.
2. Two batches run side by side only when they share no code file and no decision group. Tests, docs, `phrases.json`, `packs.json` and the skill index do not separate batches. 17 landings by cherry-pick gave 0 conflicts.
3. A batch may start as soon as no open earlier batch touches its files (`work/tools/ready.mjs`). Waiting for a whole wave wastes time.
4. Put every file the verified fix names into the batch's file list. A fix agent does not change a file outside its list; such edits end as leftovers (`work/followups.json`).
5. One reviewer per batch; two for guards, adapters, the repo launcher and PowerShell. Most batches needed two review rounds, the credential guard three.
6. A batch cost 0.6 to 1.1 million subagent tokens (the averages of the fix runs) and took about 1 to 2 hours with several batches running side by side.

## 5. Landing and the gate

1. Before landing, the coordinator runs the scan (private data shapes, author, message) and the guard check (no weaker guard case, no lost test, no new skip, no raised limit).
2. Expect three kinds of false alarm and read each before accepting it:
   1. "more skips": a new test that skips when a tool is missing, like the tests beside it.
   2. "missing test": a test whose name holds a label the fix renamed. List the old and the new name.
   3. A path in a guide that looks like a folder of the container.
3. Keep every accepted line with its reason (`fixes.md`, last section).
4. After each landing run the changed test files plus the render, parity, repo, rule-size and isolation tests on the new tip. Run the full gate before each push.
5. Push after every passed gate. The scratch folder and every commit that is not pushed are lost when the container ends.

## 6. Records

1. `registry.md`: one row per verified finding, with its state and commit.
2. One task per batch, one per owner decision, one for the Windows session.
3. `fixes.md`: what landed, the intended guard verdict changes, the checks to run on Windows, the PowerShell files changed without a Windows run.
4. Before a stop, copy the inputs and tools into the repo (`docs/audit6/work/`), with the container's paths replaced. The close-out task removes the folder.

## 7. What a Linux session cannot do

1. Run PowerShell code of the repo, the installer, or a live client. PowerShell files get a parse check only.
2. Replay the owner's own transcripts through the guard (`tools/replay-pre-bash.mjs`).
3. Change installer, uninstall or sync logic that deletes, moves or overwrites files on the PC. Those findings go to the Windows task.
