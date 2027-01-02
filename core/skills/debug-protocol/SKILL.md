---
name: debug-protocol
description: "Root-cause a bug or failing check: reproduce, one hypothesis at a time, fix. Use on any error, failing test, unexpected output."
---

Before running tests {{agents:debug-protocol-1}} (scoping).
- Live system down, wrong for users or losing data: save the logs, time and last deploy first, then at once offer the owner the quickest way back (revert or last build, feature off, restart) and do it only with the yes; check it live, then search the cause. Deploys of a site: skill visual-safe-deploy step 10.
- Bug or failing check: read the whole message, locate the exact source (`rg -F` the message or stack frame), reproduce it before changing code (failing test where the project has a test setup, else a command), one hypothesis at a time, fix the root cause, rerun the same reproduction; cannot reproduce → say so, never guess-fix.
