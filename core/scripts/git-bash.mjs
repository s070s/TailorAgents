// How heavy.mjs and land.mjs start a command line in bash: with pipefail, and on Windows quoted for Git Bash.
import path from 'node:path';

// The arguments and the extra spawn options. Node quotes for programs of the Microsoft C runtime, which halve a doubled
// backslash only before a quote; Git Bash's own runtime (MSYS2) halves every pair inside the quotes. So for Git Bash the
// command is quoted here, as Git for Windows does for its sh, and Node passes it on as written; then the program name
// needs its quotes too (its folder can hold a space). A bare `bash` can be WSL's launcher, which reads Node's form.
export function bashCommand(bash, command, platform = process.platform) {
  const options = ['-o', 'pipefail', '-c'];
  if (platform !== 'win32' || !path.win32.isAbsolute(bash)) return { args: [...options, command], spawnOptions: {} };
  return {
    args: [...options, `"${command.replace(/["\\]/g, '\\$&')}"`],
    spawnOptions: { windowsVerbatimArguments: true, argv0: `"${bash}"` },
  };
}
