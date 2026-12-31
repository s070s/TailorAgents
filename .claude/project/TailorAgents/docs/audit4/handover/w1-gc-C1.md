# Handover w1-gc-C1

`.agents/project/DESIGN.md`, next to "Accepted gaps of the pre-bash asks" (after the line of w1-gfirst-first2 on candidate values, if it landed): add one line.

> Installed guards reached without naming them (`pre-bash.js`): a program that writes into the folder it runs in (`FOLDER_WRITERS`: tar x, unzip, 7z x, patch, cpio -i, git commands that change the work tree, curl -O, wget, gh release or run download) and a relative path in interpreter code are judged in the followed `cd` folder, and after `;`, a newline, `||` or a subshell in every folder the line went to. A download is judged by the file name of its address; a name that holds a variable is refused in a guard folder only. The code may come from an argument, a heredoc or a literal text in a pipe; the words of a shell command it runs count too, and a glob or template stands for the folder its text begins with. A PowerShell `( )` that joins a path from loop or variable values is judged by the command around it, the pipe after it and the method called on it. Only the config dir itself and the guard folders count: `cd ~ && tar xzf b.tgz` passes. The checks for other clients' folders do not read loop values (D-20).

Why: the brief sends DESIGN.md changes here; the rule and its accepted gap are otherwise only in code comments.
