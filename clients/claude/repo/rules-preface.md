# How these rules apply in this repo

Installed by TailorAgents (`tools/install-repo.mjs`) for this repo; `.claude/tailor-agents.json` chooses the skills, helpers and guides. Never edit an installed file here: the next install would report it as changed.

- This repo's own CLAUDE.md and AGENTS.md win over everything below. Its commands, layout and limits: `.claude/project-profile.md` (read it before the first task).
- A skill, helper, guide or `rules/` file that is named below but not in this repo is not installed on purpose: do the work without it.
- Cloud session (`CLAUDE_CODE_REMOTE=true`): this is a throw-away Linux container, not the owner's PC. `<temp>` is `/tmp/claude`. What the rules say about Windows, pwsh, Git Bash, the antivirus, `rules/machine.md`, the preview tools and the PC's Toolkit does not apply; one heavy job at a time. `.claude/cloud-setup.sh`, when there is one, installed the toolchain at session start; its failure is printed there.
- With `push=auto` on the `workflow:` line, in a cloud session push the branch you are on without asking, as a command of its own: `git push -u origin <branch>`. Any other push, and everything that reaches the main branch, still asks.
- The container and Claude's memory folder are gone after the session: what the next session needs goes into the repo's task records, committed and pushed on the working branch.

