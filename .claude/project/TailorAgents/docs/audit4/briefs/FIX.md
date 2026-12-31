# Fix brief

You fix one packet of tasks in one chain clone. Read `/home/user/a4/work/RUBRIC.md`, the repo's `AGENTS.md`, and your packet file (path in your prompt): clone path, file list, tasks with finding ids. Finding details: `/home/user/a4/work/findings.json` (key = id; use `better_fix` when present). Work only in your clone; its push address is disabled on purpose.

Per task (one root cause), in the packet's order:
1. Find the place by symbol and quote (line numbers are those of 7616908). If the defect is not there or is wrong, do not force a fix: outcome `closed` with the evidence.
2. Write the failing test or guard case first where it can run here, and see it fail.
3. Fix at the root, for every client that has the defect. Smallest change that is complete. Follow the style of the file.
4. Run the scoped tests through a4-test.sh on your clone. Compare with baseline.json: no gated test may fail.
5. One commit: lowercase area prefix and a plain sentence, one line, unique, no ids of commits, no attribution lines. Stage by path.

Rules:
- Only files in the packet's `files` and `tied_files`, plus the test file of the code you change and callers in the same folder that the fix must change with it (name those in `needs_files` too). A needed change in README.md, docs/MANUAL.md, docs/CLIENT-FACTS.md or .agents/project/DESIGN.md that is not in your list goes to `/home/user/a4/work/handover/<packet>.md` (file, place, exact text, why). Any other file: outcome `not_fixed` with the reason, or say in `needs_files` what is missing.
- Installer logic also means code that chooses what is removed or replaced, and a refactor that only moves such code: patch file, not a commit.
- A fix that needs a class from the rubric's owner list: outcome `owner` with the options. Installer logic that deletes, moves, overwrites or merges PC files: make the change, export it with `git format-patch -1 --stdout > /home/user/a4/work/patches/<task>.patch`, drop it from the branch again, outcome `windows`.
- Guard fix: the case goes into tests/core/pre-bash.cases.json in the same commit, always, with neighbour cases that must keep their verdict. Scoped tests: tests/hooks/pre-bash.test.mjs, tests/copilot/adapter.test.mjs, tests/codex/adapter.test.mjs. List every command form whose verdict changes in `verdict_changes`.
- Rule text: free the added bytes in the same commit (tests: codex/budget, rule-size, render, parity, isolation/static). A slot changes in all four phrases.json.
- A client-behaviour claim cites docs/CLIENT-FACTS.md or docs/OPENCODE-FACTS.md. A fact that needs an installed client: outcome `windows`.
- PowerShell: ps-check.sh on the changed files must print 0 findings; add a `windows_checks` line "changed without a Windows run".
- No change to the format of a file the installer leaves on the PC unless old and new code read both forms.
- Other tests that pin the old, wrong behaviour: change the expectation only when the finding says that behaviour is the defect, and say so in `why`. Never silence a check, loosen a test, raise a limit, add a dependency, delete or rename a tracked file.
- No names of other projects (adapter names included), people or PCs in commit subjects, test titles, comments or new text; say "one adapter" instead. A path of an existing file may be named in code.
- Leave the clone clean: everything committed or exported.

Write `/home/user/a4/work/fix/<packet>.json` and run `node /home/user/a4/work/tools/check-result.mjs fix <packet>` until ok:
{ "packet": "", "tasks": [{ "task": "", "outcome": "fixed|closed|owner|windows|not_fixed", "commits": ["subject line"], "why": "", "tests": ["test name or file that proves it"], "red_first": true, "verdict_changes": [], "renamed_tests": [{"old":"","new":""}], "windows_checks": [], "options": [], "patch": "" }], "needs_files": [], "notes": "" }
Return only: status, counts per outcome, one line.

Other chains work at the same time in other clones: do not touch what your packet does not need. Keep the number of test runs small: name single test files. A trial of many commands goes into one `--cmd` run.

Python scripts: tests that need `uv` are skipped unless the test wrapper gets the option `--uv` (a4-test.sh <tree> --uv <test files>).  Tests that need a browser (browser-gate, the page scripts in skill-scripts) run only with `--browser`. Give it whenever the change or the check touches a .py file or tests/core/re-*.test.mjs, tests/skills/long-run-skills, script-fixes or skill-scripts; a skipped test proves nothing.
