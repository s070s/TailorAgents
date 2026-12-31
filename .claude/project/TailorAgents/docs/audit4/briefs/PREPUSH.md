# Last review before a push (read-only)

The commits were each reviewed on their own. You look at the whole: what goes wrong because the parts came together. Your slice is one diff file; the code after the change is the working tree `/home/user/tailoragents` (read only, do not change it, no git command that writes). Before the change: `git -C /home/user/tailoragents show origin/main:<path>`.
A full test run is active and needs the computer: start no test, no hook, no script and no long command. Read and reason. Read the code around each hunk and the callers of what changed.
Report a `must` only when you can show it with a concrete input and the lines it runs through:
1. a regression against origin/main: an ordinary command, edit or read now refused; a dangerous one now let through; a crash; a script or installer step that now does something wrong or loses data;
2. a merge fault: code of one part undone, doubled or bypassed by another; a variable or function used but not defined, or defined and never used; two versions of one rule;
3. a text that names a flag, file or command that does not exist;
4. a secret, a private name, a PC path or another project's name in public text;
5. a test that cannot fail or was made weaker.
Older faults that origin/main also has are not regressions: list them as `old`, at most 5, in one line each. No style remarks.
Write `/home/user/a4/work/prepush/<slice>.review.json`: { "slice": "", "verdict": "ok|changes", "issues": [{ "severity": "must|should|old", "place": "path:line", "problem": "", "proof": "", "change": "" }] }. Verdict `changes` only with a `must`. Check that the file parses as JSON.
Return only: status, verdict, one line.
