gate1 a1c500c: full suite passed except tests/render-fresh.test.mjs and one test of tests/repo.test.mjs, which failed with git's 'dubious ownership' because the gate tree was a linked worktree (tool fault of the coordinator); both files pass alone on the main checkout at the same commit (run gate1b). Gate tree is a clone from now on.
gate3 d267d9f: PASSED, 28,855 gated tests, 694 new; pushed
