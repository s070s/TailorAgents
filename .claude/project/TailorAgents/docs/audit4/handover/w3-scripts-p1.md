# Handover w3-scripts-p1

`.agents/project/DESIGN.md`, the line that starts "- heavy, done in T8:". Three replacements in it.

1. "(one `Get-CimInstance Win32_Process` call per check; tests pass `HEAVY_PROCESS_LIST_FILE`)" becomes:

> (one `Get-CimInstance Win32_Process` call per check, and a second one after the CPU sample when no other heavy job runs, since a gate that started meanwhile goes ahead of an older waiting job; tests pass `HEAVY_PROCESS_LIST_FILE`)

2. After "and a listed heavy.mjs with another listed heavy.mjs in its parent chain is not counted again" add:

> , nor is one whose lock names a counted job that started earlier (`parentPid`, from `HEAVY_PARENT_PID`; for a broken parent chain, seen by its own client only: another client counts two jobs there and waits for longer than needed)

3. "The owners of the own client's other locks are judged from the same list" becomes:

> The owners of the own client's other locks are judged from the list of that check

Why: the slot check now reads the process list again before a start, and the lock has the extra field `parentPid` (older versions ignore it, a lock without it reads as before).
