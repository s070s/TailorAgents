# Handover w3-scripts-p4

`.agents/project/DESIGN.md`, the line that starts "- `land.mjs` lock, done in T8:". After "a lock with no readable owner after 10 min by folder time" add:

> ; `EPERM`, `EACCES` and `EBUSY` from the `mkdir` count as held too (Windows answers so while another landing removes the folder), and a wait that ends on one of them names the code

Why: the lock waited only for `EEXIST` before; the line lists the rules of the wait.
