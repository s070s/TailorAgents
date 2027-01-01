// Git for a per-repo install (tools/install-repo.mjs): which files of the repo changed, and a commit that holds the
// install's own files only. It never pushes, never stages a file of the person and never touches what is staged already.
import { spawnSync } from 'node:child_process';

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

function runGit(repoDir, args, input) {
  return spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8', input, maxBuffer: MAX_OUTPUT_BYTES });
}

function gitLines(repoDir, args) {
  const result = runGit(repoDir, args);
  return result.status === 0 ? result.stdout.split('\0').filter(Boolean) : [];
}

const stagedFiles = repoDir => gitLines(repoDir, ['diff', '--cached', '--name-only', '-z']);

// A repo whose .claude folder git ignores keeps the set-up to this PC on purpose.
export const isIgnored = (repoDir, name) => runGit(repoDir, ['check-ignore', '-q', name]).status === 0;

// The committed text of a file, or null.
export function committedText(repoDir, name) {
  const result = runGit(repoDir, ['show', `HEAD:${name}`]);
  return result.status === 0 ? result.stdout : null;
}

// Commits the given files where they differ from the last commit: { committed: <short hash> } or { reason }.
export function commitFiles(repoDir, names, message) {
  const staged = stagedFiles(repoDir);
  if (staged.length > 0) return { reason: `other changes are staged already (${staged.slice(0, 3).join(', ')}${staged.length > 3 ? ', ...' : ''})` };
  const wanted = new Set(names);
  const topFolders = [...new Set(names.map(name => name.split('/')[0]))];
  // an ignore rule such as *.cjs may hide a single file of the install; those are added by name
  const changed = [
    ...gitLines(repoDir, ['diff', '--name-only', '-z']),
    ...gitLines(repoDir, ['ls-files', '--others', '-z', '--', ...topFolders]),
  ].filter(name => wanted.has(name));
  if (changed.length === 0) return { reason: 'nothing to commit' };
  const added = runGit(repoDir, ['--literal-pathspecs', 'add', '-f', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], changed.join('\0'));
  if (added.status !== 0) return { reason: `git add failed: ${added.stderr.trim()}` };
  const commit = runGit(repoDir, ['commit', '-q', '-m', message]);
  if (commit.status !== 0) {
    // the person's index as it was: only these files were staged
    runGit(repoDir, ['--literal-pathspecs', 'reset', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], changed.join('\0'));
    return { reason: `git commit failed: ${`${commit.stdout}\n${commit.stderr}`.trim()}` };
  }
  return { committed: runGit(repoDir, ['rev-parse', '--short', 'HEAD']).stdout.trim(), files: changed.length };
}
