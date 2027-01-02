# How these rules apply in this repo

Installed by TailorAgents for this repo; `.claude/tailor-agents.json` chooses the skills, helpers and guides. Never edit an installed file here: the next install would report it as changed.

- This repo's own AGENTS.md wins over everything below. Its commands, layout and limits: `.codex/project-profile.md` or `.claude/project-profile.md` (read it before the first task).
- A skill, helper or guide that is named below but not in this repo is not installed on purpose: do the work without it.
- A script path below `tailor-agents/skills` that does not exist: run the same file from `.agents/skills` in this repo.
- On a machine that is not the owner's Windows PC (Codex's cloud runs on Linux): `<temp>` is `/tmp/codex`. What the rules say about Windows, pwsh, Git Bash, the antivirus, `rules/machine.md` and the PC's Toolkit does not apply; one heavy job at a time.
- The guards that stop a dangerous command run only where the hooks of `.codex/hooks.json` are approved; in Codex's cloud they do not. Where they are silent, keep their rules yourself: no push, forced or destructive command, and no reading of secrets, unless the user asked for it.

