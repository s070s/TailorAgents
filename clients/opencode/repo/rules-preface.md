# How these rules apply in this repo

Installed by TailorAgents for this repo; `.claude/tailor-agents.json` chooses the skills, helpers and guides. Never edit an installed file here: the next install would report it as changed.

- This repo's own AGENTS.md wins over everything below. Its commands, layout and limits: `.opencode/project-profile.md` or `.claude/project-profile.md` (read it before the first task).
- A skill, helper, guide or `/command` that is named below but not in this repo is not installed on purpose: do the work without it.
- A script path below `tailor-agents/skills` that does not exist: run the same file from `.opencode/skills` in this repo.
- On a machine that is not the owner's Windows PC: `<temp>` is `/tmp/opencode`. What the rules say about Windows, pwsh, Git Bash, the antivirus, `rules/machine.md` and the PC's Toolkit does not apply; one heavy job at a time.

