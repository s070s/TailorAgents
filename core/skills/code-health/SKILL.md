---
name: code-health
description: "Run project tests, analyzers, linters, type checks; fix when asked. Use to lint, type-check, improve code health."
---

Every build, test and tool run below is a heavy job: `node "{{agents:config-dir-home}}/scripts/heavy.mjs" -- <cmd>`. Output goes to
`<temp>/code-health/`, never into the repo.

1. Plan: `node "{{agents:code-health-1}}/../performance-engineering/scripts/plan.mjs" <project folder> --roles tests,analyze`.
   The plan ends with what its "install now", "only after the user agrees" and "by hand" lines mean (skill fresh-pc-setup, `-DryRun` first). The project's own scripts (package.json, justfile, mise tasks) come before the printed
   commands.
2. Read the tech guides the plan prints before changing code.
3. Tests first: they must pass. A failure → skill debug-protocol, fixed before any analyzer work (a request that only
   asks for findings, step 4: report the failure and go on).
4. Baseline: run every analyzer, linter and type check the plan prints, and any other the project configures (beside a
   ready tool the plan names a missing one only when a manifest declares it); record the finding count per tool in
   `<temp>/code-health/before.md`.
   The request asks only to run, check, audit or list, not to fix → change no file: report the counts, the findings by
   `path:line` and the tools that could not run with the reason, and stop (an audit by areas with a registry: skill
   audit).
5. Fix findings at the root, tool by tool, and rerun the tool after each batch. Never silence a finding: no disable
   comments, no ignore entries, no lowered severities or relaxed rules. An auto-fix (`--fix`, `dotnet format`) is fine
   when its diff is reviewed.
6. Rerun the tests and every tool until all are clean. A finding that cannot be fixed without a design decision → ask.
7. Report: before/after finding counts per tool, the fixes by `path:line`, and the tools that could not run with the
   reason.

Rules: no behavior change beyond what a finding requires; unrelated code stays untouched.
