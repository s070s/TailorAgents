---
name: stop-stale-processes
description: "Stop leftover processes of any session by exact PID and report them, when asked. Not for a session's own wrap-up (session-closeout)."
---

# Stop stale processes

Agent sessions leave programs running: a closed or crashed session's shells and test runs, the children of a stopped
background task (Windows ends only the outer shell), and background jobs of open sessions that hang. The session
sweep stops only a narrow set at session start and end. This skill clears the rest on request, for every session on
this PC, never by name and never the user's own apps.

The user asking for this skill is what allows stopping processes this session did not start. Without that request,
the usual rule stands: stop only what this session started.

## What counts
The script decides; relay its lines, never widen them. **STOP** = sure leftovers, stopped without a question. **ASK** = the
user decides. Idle is not the same as finished: a wait the script cannot see looks the same. The user asks why a process is
STOP, ASK or not listed -> read `references/what-counts.md`.

## Steps
1. List: `node "{{agents:skills-dir}}/stop-stale-processes/scripts/stale-processes.mjs"`. It prints `STOP|ASK  <pid>  <name>  age  cpu  reason  | command` (secrets masked), then the counts: a STOP line for every process that would stop; an ASK line for the program to ask about, with an indented `below <pid>: <pid>  <name> ...` line for each process that stops with it. It takes about 15 s when open sessions have old jobs (CPU sample). Add `--min-age-minutes <n>` only when the user names another age; it holds for the jobs of open sessions only, younger orphans are still listed.
2. Stop the sure ones: `--stop <pid,pid>` with the PIDs of the STOP lines just listed (the list ends with that command), never an ASK line's PID, and with the same `--min-age-minutes` as in step 1. The run judges anew and stops only a named process that is still STOP, by its exact PID, children before parents, while its start time still matches (a reused PID is left alone). A line it prints:
   - `stopped <pid> <name>`: done;
   - `gone <pid> <name>`: it ended by itself;
   - `left running <pid> <name> (...)`: a named one that is no STOP line any more (now ASK: it goes to step 3), or a STOP line this run found that you did not name;
   - `not stopped <pid> <name> (...)`: access denied or the PID changed hands (exit 1): report it, never retry with another tool or by name.
3. A `note:` line says Git Bash's process table could not be read → every line is ASK: list again before you ask. ASK lines: show them to the user once, in plain words (what the program is, how old, why it is unsure, which programs stop with it: its `below` lines), and ask which to stop; recommend per line. Nothing more is stopped without an answer.
4. Approved lines: `--stop-ids <pid,pid>` with the PIDs that start them and the same `--min-age-minutes` (it re-reads the list; a PID that no longer starts a line is refused with exit 2 and nothing is stopped: list again and ask again).
5. Report: every stopped PID with its name and why, the ones that were gone or could not be stopped, and the ASK lines left running at the user's word. With an `open sessions not checked` line, say so too: `sure: 0  unsure: 0` is then no word about old background jobs of open sessions.

## Rules
- Only through the script: no `Stop-Process`, `taskkill` or `kill` of your own, never by name, never a whole tree with `/T`.
- Never an ASK line without the user's answer in this conversation, and never a process the script does not list.
- Exit codes: 0 done, 1 a stop failed or the process list could not be read, 2 bad arguments or a refused PID.
