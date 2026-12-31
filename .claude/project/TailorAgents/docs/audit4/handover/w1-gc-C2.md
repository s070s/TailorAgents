# Handover w1-gc-C2

`.agents/project/DESIGN.md`, next to "Accepted gaps of the pre-bash asks" (after the line of w1-gc-C1 on installed guards, if it landed): add one line.

> Installed guards in code and in name listings (`pre-bash.js`): code counts as writing when `WRITE_CODE` finds a write call, `open(...)` with calls in its path (up to four levels), the method form `.open('w')` and the `O_WRONLY` family of flags included; the code word is found behind the interpreter's own options and read without the option letters glued to it (`interpreterCode`). A path built with `.joinpath(...)` and a mode held in a variable are not seen. `rg -l`, `rg --files`, `grep -l`, `git ls-files`, `git grep -l` and `git ... --name-only` print names as `fd` does: a pipe may hand them only to readers, a bare `$( )`, a variable or a loop not at all; `git -C <config dir>` counts as the config dir whatever path follows. The pattern of `git grep` is text. `git status` marks its names and stays a reader, `rg -c` prints counts.

Why: the brief sends DESIGN.md changes here; the rule and its accepted gaps are otherwise only in code comments.
