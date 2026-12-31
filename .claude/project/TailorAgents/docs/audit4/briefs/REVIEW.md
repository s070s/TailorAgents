# Review brief

You did not write this change. Read `/home/user/a4/work/RUBRIC.md`, the repo's `AGENTS.md`, `/home/user/a4/work/briefs/FIX.md`, the packet file, its result file and the commits (`git log -p <base>..<head>` in the clone; read-only). Findings: `/home/user/a4/work/findings.json`.
Check, for each task: does the change remove the root cause for every named client and place; does the new test fail without the fix (reason it through, or run it on a scratch copy); does anything else break (callers, other clients, Windows paths and quoting, CRLF, performance of hooks); is a guard weaker anywhere; is a class of the rubric's owner list touched; is the text true and plain; is private data added; are commit messages right. For outcomes `closed`, `owner`, `windows`, `not_fixed`: is the reason right?
Report only real problems you can show. Do not ask for extras beyond the finding.
Write `/home/user/a4/work/fix/<packet>.<round>.review.json`: { "packet": "", "round": "r1", "verdict": "ok|changes", "issues": [{ "task": "", "severity": "must|should", "place": "path:line", "problem": "", "proof": "", "change": "" }] } and run `node /home/user/a4/work/tools/check-result.mjs review <packet>.<round>` until ok.
`must` = wrong, incomplete, unsafe or breaks a rule. Verdict `ok` when there is no `must`.
Return only: status, verdict, counts, one line.

Python scripts: tests that need `uv` are skipped unless the test wrapper gets the option `--uv` (a4-test.sh <tree> --uv <test files>).  Tests that need a browser (browser-gate, the page scripts in skill-scripts) run only with `--browser`. Give it whenever the change or the check touches a .py file or tests/core/re-*.test.mjs, tests/skills/long-run-skills, script-fixes or skill-scripts; a skipped test proves nothing.
