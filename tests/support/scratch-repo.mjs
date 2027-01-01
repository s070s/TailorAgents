// A scratch repo and a scratch home for the tests of the set-up inside repos (tools/install-repo.mjs).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { installRepo } from '../../tools/install-repo.mjs';
import { REPO_DIR, makeScratchTemp } from './rendered-clients.mjs';

export const PACKS = JSON.parse(fs.readFileSync(path.join(REPO_DIR, 'clients', 'claude', 'repo', 'packs.json'), 'utf8'));
export const LOCK = '.claude/tailor-agents.lock.json';

export function git(repoDir, ...args) {
  const result = spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// A scratch repo with the given choice, and a scratch home without a config dir.
export function makeRepo(config, files = {}) {
  const root = makeScratchTemp('install-repo');
  const repoDir = path.join(root, 'repo');
  const homeDir = path.join(root, 'home');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(repoDir);
  git(repoDir, 'init', '-q', '-b', 'main');
  const all = { '.claude/tailor-agents.json': JSON.stringify(config), ...files };
  for (const [name, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(repoDir, name)), { recursive: true });
    fs.writeFileSync(path.join(repoDir, name), text);
  }
  const read = name => fs.readFileSync(path.join(repoDir, name), 'utf8');
  const has = name => fs.existsSync(path.join(repoDir, name));
  const commitAll = () => {
    git(repoDir, 'config', 'user.name', 't');
    git(repoDir, 'config', 'user.email', 't@example.invalid');
    git(repoDir, 'add', '-A');
    git(repoDir, 'commit', '-q', '-m', 'state');
  };
  const status = () => git(repoDir, 'status', '--porcelain', '--untracked-files=all');
  return { root, repoDir, homeDir, read, has, commitAll, status, install: options => installRepo(repoDir, { homeDir, ...options }) };
}
