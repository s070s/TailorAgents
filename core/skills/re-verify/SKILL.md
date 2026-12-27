---
name: re-verify
description: "RE: parity checks of a rebuilt program vs the original."
---

# Reverse engineering: parity checks

Scope and evidence rules: skill `re-start`. Acceptance criteria come from `re-spec` section 3. The checker is `{{agents:skills-dir}}/re-verify/scripts/parity.py` (standard library only): `uv run --no-project python -I "{{agents:skills-dir}}/re-verify/scripts/parity.py" <subcommand> ...`. Exit code 0 = match, 1 = difference, 2 = cannot check (tool missing, bad input).

## Subcommands
- `bytes <a> <b>`: equal, or the first difference with its offset and hex context from both files, and both sizes.
- `tree <dirA> <dirB>`: files only in A (missing), only in B (extra), and files with different content (size, SHA-256). A link, also one to a folder, counts by its link text; empty folders are only counted in the result; a folder it cannot list: exit 2.
- `run <cases.json> [--tolerance 1e-6] --temp-name {{agents:temp-name}}`: runs the original and the rebuilt program on the same inputs and compares exit code, stdout and written files. Numbers in stdout with a decimal point or exponent compare within the tolerance (default 1e-6; absolute or relative, whichever is looser), and the case line says when a match needed it; everything else must be equal, also whole numbers and written files. For those the case itself asks (`"tolerance_whole_numbers": true`, `"tolerance_files": true`) next to a stated tolerance. `--tolerance 0` = equal bytes: use it when the number format counts (a formatter, printer or id generator). Each case has its own timeout; a timeout kills the program and the children it started. stderr is not compared; the case line shows its last lines for a program that ends with an error code. Each case line prints as soon as the case ends. The programs get a short environment (PATH, system folders, TEMP/TMP set to their work folder under `<temp>/re`, plus the case's `env`), not yours; `--inherit-env` passes the whole environment, for an original that needs USERPROFILE or APPDATA. Run the original only if you trust it; an untrusted one runs only inside the sandbox of `re-dynamic`. Format below.
- `funcs <original> <rebuilt> [--function <name>]`: per-function diff through `rz-diff` when rizin is installed; otherwise it says so and exits 2. A name works with or without rizin's prefix (`helper` finds `sym.helper`); a function rz-diff does not list (`main`, `entry0`) was not compared: exit 2.

Add `--parity <id>` (with `--item "<text>"`, `--status green|yellow|red`, `--evidence "<text>"`) to any subcommand to record the result as one row of `.agents/project/re/PARITY.md` (the row of that id is replaced, and keeps its text without `--item`; `--repo` must be the repo root: a folder with neither `.agents/project/re` nor `.git` is refused). Without `--parity` nothing is written. The status defaults to green on a match and red on a difference; set `yellow` by hand for a partial match and name the gap in the evidence; `green` on a difference is refused. The evidence defaults to the command line.

### cases.json
```json
{"original": ["<path to original>"], "rebuilt": ["<path to rebuilt>"],
 "tolerance": 1e-6, "timeout": 30,
 "cases": [{"name": "case-1", "args": ["--x", "1"], "stdin": "text", "files": {"in.txt": "data"},
            "outputs": ["out.bin"], "timeout": 10, "env": {}}]}
```
Each case runs in a fresh temporary folder per program: the `files` are created there first, the `outputs` are compared afterwards. A timeout in one program is a difference. `NONE` in front of a case = nothing was compared (exit code 2, no row is written): both programs timed out, or both ended with exit code 0 and neither wrote a declared output. Look for the cause first (a missing `env` name, a program that waits for input); only when the original really does that, say so in the case: `"expect_timeout": true`, `"expect_missing_outputs": true`.

Practical notes (measured: 287 cases, a .NET console as original and a Python script as rebuild):
- `parity.py` is a native Windows Python: every path inside `cases.json`, and the path of `cases.json` itself, must be a Windows path (`C:/Users/...`), not a Git Bash `/tmp/...` one (that fails with "No such file"). `python` and `python3` are not on the Git Bash PATH here (the Store shims fail): name the full `python.exe` path or `uv` in `rebuilt`.
- It starts both programs once per case, one after the other: 287 cases took about 4 minutes (each case line prints when it ends, the summary at the end). Run it in the background, keep a run under about 100 cases, or let the programs take several inputs per call (one case = one batch of inputs, printed one per line).
- One `--parity <id> --repo <repo>` row per requirement: split the cases by requirement into one cases file each.
- Negative control before trusting a green run: run the same cases against a copy of the rebuild with one rule deliberately removed; it must go red.

## Loop
1. Reverser (see `re-native`) writes or fixes the rebuilt code from findings. Under the clean-room option (`re-spec` section 2) the reverser never writes it: the implementer (another agent or person) does, from `CONTRACT.md` and the requirements only.
2. Checker (another agent or a fresh context) writes the parity cases from the requirements, runs `parity.py` and records each row in `PARITY.md` with the command as evidence.
3. A red or yellow row goes back to tracing: the reverser reads the first difference, finds the cause in the original (`re-native`, `re-dynamic`), updates `FINDINGS.md`, fixes the code; the checker reruns that row. Under the clean-room option the reverser changes only `FINDINGS.md` and `CONTRACT.md` (behaviour, no code of the original); the implementer fixes the code from the contract, the requirements and the checker's parity output.
4. Three failed rounds on one item: write it under dead ends in `STATE.md` (item, three attempts, what is known), keep the row red, change approach or ask the owner.

The checker never edits the rebuilt code; the reverser and the implementer never edit `PARITY.md` rows.
