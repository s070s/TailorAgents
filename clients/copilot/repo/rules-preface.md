# How these rules apply in this repo

Installed by TailorAgents for this repo; `.claude/tailor-agents.json` chooses the skills, helpers and guides. Never edit an installed file here: the next install would report it as changed.

- This repo's own instruction files (`AGENTS.md`, `.github/copilot-instructions.md`) win over everything below. Its commands, layout and limits: `.github/project-profile.md` or `.claude/project-profile.md` (read it before the first task).
- A skill, helper, guide or instructions file that is named below but not in this repo is not installed on purpose: do the work without it.
- A script path below `tailor-agents/skills` that does not exist: run the same file from `.github/skills` in this repo.
- On a machine that is not the owner's Windows PC (Copilot's cloud agent runs on Linux): `<temp>` is `/tmp/copilot`. What the rules say about Windows, pwsh, Git Bash, the antivirus, `rules/machine.md` and the PC's Toolkit does not apply; one heavy job at a time.
- A command the guards would ask about is refused in the cloud agent, where nobody can answer: finish without it and name it in the report.
- What the next session needs goes into the repo's task records, committed on the working branch.

