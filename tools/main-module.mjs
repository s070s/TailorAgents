// Whether a script of tools/ was started directly (node tools/x.mjs) and not imported, for its start check:
//   if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Real paths on both sides, in any letter case: Node resolves the started module to its real path, so in a repo reached
// through a junction or symlink the typed path differs and the script would do nothing with exit 0.
export function isMainModule(moduleUrl) {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(fileURLToPath(moduleUrl)).toLowerCase() === fs.realpathSync(process.argv[1]).toLowerCase();
  } catch {
    return false;
  }
}
