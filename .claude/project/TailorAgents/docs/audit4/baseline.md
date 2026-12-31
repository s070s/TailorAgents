# Linux baseline of TailorAgents at 7616908

Tests that cannot pass here, and why:
1. PowerShell tests of `tests/install/**`: skipped, PowerShell is not on the wrapper's PATH and `install.ps1` calls a Windows-only function.
2. Guard cases about folders above another client's folder, the guards' own folder, search roots in the temp folder and device paths (`pre-bash`, `pre-read`, `pre-edit-write`, the Copilot and Codex adapters, `search-roots`, `patch`, `guard-core`): the guards resolve folders in drive form only (`foreign.js` `directoryOf`), and `path` on Linux knows no drives.
3. Junction and short-name cases: no such links here.
4. Different-case spelling of a folder (`sweep`): the file system is case-sensitive.
5. `sweep` cases that start `ping`, `heavy` cases that start `cmd` or `pwsh`: not installed.
6. `heavy` cases about slots and job trees: they read the Windows process list.
7. `optimize-performance`, `tailor-cv-convert`: need PowerShell modules or Windows program names.

Commit 7616908, Node v24.24.0, wrapper v3 (v4 since: it collects ended orphan processes, so the process-end tests of `land`, `gated-push` and most of `repeat_run` pass; they join the gate set after the load run), run times 732, 709, 723 s, 3 test files at once.

| Test folder | In the gate | Skipped | Fails here | Unstable |
|---|---|---|---|---|
| tests | 129 | 0 | 0 | 0 |
| tests/claude | 69 | 0 | 0 | 0 |
| tests/codex | 957 | 3 | 17 | 0 |
| tests/copilot | 912 | 0 | 16 | 0 |
| tests/core | 362 | 41 | 5 | 0 |
| tests/hooks | 6945 | 142 | 408 | 2 |
| tests/install | 5 | 291 | 1 | 0 |
| tests/isolation | 17 | 6 | 0 | 0 |
| tests/opencode | 81 | 0 | 1 | 0 |
| tests/scripts | 143 | 21 | 45 | 0 |
| tests/skills | 683 | 29 | 47 | 0 |
| tests/tools | 22 | 0 | 0 | 0 |
| All | 10325 | 533 | 540 | 2 |

Unstable: two cases about the kept Grep listings in `tests/hooks/pre-read.test.mjs` (1 of 3 runs failed); given to the auditor of that unit.
Replay tool: this container holds only transcripts of this session; the trial is made by the first guard chain.
