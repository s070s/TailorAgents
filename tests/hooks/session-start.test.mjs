// hooks/cc/session-start.js: the workflow line it prints at session start (from scripts/workflow.mjs of the client's
// config dir, which here is the scratch render), that a broken settings file never breaks the session start and the
// hardware notice (pc-profile.json). It runs
// against the scratch render of every client (tests/support/rendered-clients.mjs) with TEMP in a scratch folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 30000;

describeEachClient(ALL_CLIENTS, target => {
  const SESSION_START = path.join(target.treeDir, 'hooks', 'cc', 'session-start.js');
  const HOOK_TEMP = makeScratchTemp('session-start-temp');

  // session-start.js in a new git repository (workflow.mjs finds the project through git), with the render as the
  // client's config dir. Options: seedCommit (one commit, with `subject`), extraCommits (empty commits after it),
  // subdirectory (the session's cwd below the repo top), environment (variables added to the hook's), reuse (a result of
  // an earlier run: its repo and session id are used again), source (the hook's source field), transcript (the hook's
  // transcript_path field: a path, or a function that gets the start folder), prepare (a function called with the repo
  // folder before the hook runs). The result carries projectDir and sessionId.
  function runSessionStart(projectFiles = {}, options = {}) {
    const { seedCommit = false, subject = 'seed commit subject', extraCommits = 0, subdirectory = '', environment: extraEnvironment = {}, reuse = null, source = 'startup', transcript = undefined, prepare = null } = options;
    const gitIdentity = ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false'];
    const projectDir = reuse ? reuse.projectDir : fs.mkdtempSync(path.join(HOOK_TEMP, 'project-'));
    if (!reuse) {
      const init = spawnSync('git', ['init', '-q', projectDir], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(init.status, 0, init.stderr);
    }
    if (seedCommit) {
      fs.writeFileSync(path.join(projectDir, 'seed.txt'), 'seed\n');
      const commit = spawnSync('git', ['-C', projectDir, ...gitIdentity, 'add', '-A'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(commit.status, 0, commit.stderr);
      const made = spawnSync('git', ['-C', projectDir, ...gitIdentity, 'commit', '-q', '-m', subject], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(made.status, 0, made.stderr);
    }
    for (let number = 1; number <= extraCommits; number++) {
      const made = spawnSync('git', ['-C', projectDir, ...gitIdentity, 'commit', '-q', '--allow-empty', '-m', `extra commit ${number}`], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(made.status, 0, made.stderr);
    }
    if (prepare) prepare(projectDir);
    for (const [name, text] of Object.entries(projectFiles)) {
      fs.mkdirSync(path.dirname(path.join(projectDir, name)), { recursive: true });
      fs.writeFileSync(path.join(projectDir, name), text);
    }
    const startDirectory = path.join(projectDir, subdirectory);
    fs.mkdirSync(startDirectory, { recursive: true });
    const sessionId = reuse ? reuse.sessionId : `start-${path.basename(projectDir)}`;
    const transcriptPath = typeof transcript === 'function' ? transcript(startDirectory) : transcript;
    const payload = JSON.stringify({ session_id: sessionId, cwd: startDirectory, source, transcript_path: transcriptPath });
    const environment = hookEnvironment(HOOK_TEMP, { [target.configDirEnv]: target.treeDir, ...extraEnvironment });
    const result = spawnSync(process.execPath, [SESSION_START], { input: payload, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment });
    return Object.assign(result, { projectDir, sessionId });
  }

  // the client's own git status block (Claude Code's) switched off, so the full status and log are printed
  const GIT_BLOCK_OFF = { CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS: '1' };
  const TASK_INDEX = '.agents/project/tasks/index.json';

  test('session-start cuts a long commit subject to 120 characters (Z2-02)', () => {
    const result = runSessionStart({}, { seedCommit: true, subject: `start of a paragraph-long subject ${'word '.repeat(60)}end`, environment: GIT_BLOCK_OFF });
    assert.equal(result.status, 0, result.stderr);
    const logLine = result.stdout.split('\n').find(line => line.includes('start of a paragraph-long subject'));
    assert.ok(logLine, result.stdout);
    assert.equal(logLine.length, 120);
    assert.ok(logLine.endsWith('...'), logLine);
  });

  test('session-start prints the status from a subfolder of the repo (Z2-07)', () => {
    const result = runSessionStart({ 'untracked.txt': 'x' }, { seedCommit: true, subdirectory: 'sub', environment: GIT_BLOCK_OFF });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^## /m);
  });

  const nativeSkip = target.client.nativeGitStatus ? false : 'this client has no native git status block';

  test('session-start prints only the branch line and the commits after the native 5 when the client shows its own git status (Z2-03)', { skip: nativeSkip }, () => {
    const result = runSessionStart({ 'untracked.txt': 'x' }, { seedCommit: true, extraCommits: 6 });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^\$ git status -sb \(branch line/m);
    assert.match(result.stdout, /^## /m);
    assert.doesNotMatch(result.stdout, /^\?\? untracked\.txt$/m, 'the file list is in the native block');
    assert.match(result.stdout, /^\$ git log --oneline --skip 5 -n 5$/m);
    assert.match(result.stdout, /seed commit subject/, 'the 7th newest commit');
    assert.doesNotMatch(result.stdout, /extra commit 6/, 'the 5 newest are in the native block');
  });

  test('session-start prints the full status and log when the native git block is switched off by the environment (Z2-03)', { skip: nativeSkip }, () => {
    const result = runSessionStart({ 'untracked.txt': 'x' }, { seedCommit: true, extraCommits: 2, environment: GIT_BLOCK_OFF });
    assert.match(result.stdout, /^\?\? untracked\.txt$/m);
    assert.match(result.stdout, /^\$ git log --oneline -n 10$/m);
    assert.match(result.stdout, /extra commit 2/);
  });

  test('session-start prints the full status and log when a project settings file switches the native git block off (RR-LC-04)', { skip: nativeSkip }, () => {
    const result = runSessionStart({ 'untracked.txt': 'x', '.claude/settings.json': '{"includeGitInstructions": false}' }, { seedCommit: true, extraCommits: 2 });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^\?\? untracked\.txt$/m);
    assert.match(result.stdout, /^\$ git log --oneline -n 10$/m);
  });

  // L123-07: the project's memory folder of this client, <config dir>/projects/<slug of the folder>/memory/wip.md
  const writeWip = projectDir => {
    const slug = projectDir.replace(/[^A-Za-z0-9]/g, '-');
    const wipFile = path.join(target.treeDir, 'projects', slug, 'memory', 'wip.md');
    fs.mkdirSync(path.dirname(wipFile), { recursive: true });
    fs.writeFileSync(wipFile, '# wip\n');
    return wipFile;
  };

  test('after a compaction session-start prints the compact note with the wip file\'s path (L123-07)', () => {
    let wipFile = '';
    const result = runSessionStart({}, { source: 'compact', prepare: projectDir => { wipFile = writeWip(projectDir); } });
    assert.equal(result.status, 0, result.stderr);
    const noteLine = result.stdout.split('\n').find(line => line.startsWith('Context was compacted'));
    assert.ok(noteLine, result.stdout);
    assert.ok(noteLine.includes(wipFile), `the note names ${wipFile}: ${noteLine}`);
  });

  test('after a compaction session-start says when another session wrote the wip file in the launch folder', () => {
    const projectDir = path.join(target.treeDir, 'projects', 'compact-two-sessions');
    const wipFile = path.join(projectDir, 'memory', 'wip.md');
    fs.mkdirSync(path.dirname(wipFile), { recursive: true });
    const noteFor = origin => {
      fs.writeFileSync(wipFile, `---\nname: wip\noriginSessionId: ${origin}\n---\n- next\n`);
      const result = runSessionStart({}, { source: 'compact', transcript: path.join(projectDir, 'mine.jsonl'), reuse: { projectDir: HOOK_TEMP, sessionId: 'compact-mine' } });
      assert.equal(result.status, 0, result.stderr);
      const note = result.stdout.split('\n').find(line => line.startsWith('Context was compacted'));
      assert.ok(note && note.includes(wipFile), result.stdout);
      return note;
    };
    assert.match(noteFor('other-session'), /Another session wrote it: continue or delete it only if this session took over its task\.$/);
    assert.doesNotMatch(noteFor('compact-mine'), /another session/i);
  });

  test('after a compaction session-start prints no compact note when there is no wip file (L123-07)', () => {
    const result = runSessionStart({}, { source: 'compact' });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /Context was compacted/);
  });

  test('a startup session-start prints no compact note even when a wip file exists (L123-07)', () => {
    const result = runSessionStart({}, { prepare: writeWip });
    assert.doesNotMatch(result.stdout, /Context was compacted/);
  });

  // The project's memory folder of this client, as writeWip fills it.
  const writeMemory = (projectDir, name, text) => {
    const file = path.join(path.dirname(writeWip(projectDir)), name);
    fs.writeFileSync(file, text);
    return file;
  };

  test('session-start names a pending cleanup note of the project, with the skill to load, also from a subfolder', () => {
    let note = '';
    const prepare = projectDir => { note = writeMemory(projectDir, 'project-site-cleanup.md', 'PENDING\n'); };
    const result = runSessionStart({}, { prepare, subdirectory: 'sub' });
    assert.equal(result.status, 0, result.stderr);
    const lines = result.stdout.split('\n').filter(line => line.startsWith('pending cleanup'));
    assert.deepEqual(lines, [`pending cleanup: ${note} (skill session-closeout, "At the start of a session")`]);
    writeMemory(result.projectDir, 'project-app-cleanup.md', 'PENDING\n');
    assert.match(runSessionStart({}, { reuse: result }).stdout, /^pending cleanup: .*project-app-cleanup\.md, .*project-site-cleanup\.md \(skill/m);
  });

  test('session-start names the ledger that the wip memory names, with the skill to load', () => {
    const prepare = projectDir => writeMemory(projectDir, 'wip.md', 'Ledger: `C:/Users/me/plans/app-move.ledger.md` (newest entry first)\n');
    const result = runSessionStart({}, { prepare });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^program ledger: C:\/Users\/me\/plans\/app-move\.ledger\.md \(skill program-ledger\)$/m);
  });

  test('session-start names a ledger path that is not in backticks whole, with its spaces, or not at all', () => {
    const forms = {
      'Ledger: C:/Users/Jane Doe/.claude/plans/app.ledger.md (newest first)': 'C:/Users/Jane Doe/.claude/plans/app.ledger.md',
      'Ledger: C:\\Users\\Jane Doe\\plans\\app.ledger.md': 'C:\\Users\\Jane Doe\\plans\\app.ledger.md',
      '**C:/Users/me/plans/app.ledger.md**': 'C:/Users/me/plans/app.ledger.md',
      'Ledger ~/my plans/app.ledger.md': '~/my plans/app.ledger.md',
      'Worktree C:/wt/app, ledger: /c/Users/Jane Doe/app.ledger.md': '/c/Users/Jane Doe/app.ledger.md',
      'Main C:/repos/app, ledger: plans/app.ledger.md': 'plans/app.ledger.md',
      'Ledger: /home/me/plans/app.ledger.md': '/home/me/plans/app.ledger.md',
      'Ledger: [app.ledger.md](C:/Users/Jane Doe/plans/app.ledger.md)': 'C:/Users/Jane Doe/plans/app.ledger.md',
      'Worktree /c/wt/app ledger /c/Users/me/app.ledger.md': '/c/Users/me/app.ledger.md',
      'Worktree ~/wt/app ledger ~/my plans/app.ledger.md': '~/my plans/app.ledger.md',
    };
    for (const [text, ledger] of Object.entries(forms)) {
      const result = runSessionStart({}, { prepare: projectDir => writeMemory(projectDir, 'wip.md', `# wip\n${text}\n`) });
      const lines = result.stdout.split('\n').filter(line => line.startsWith('program ledger'));
      assert.deepEqual(lines, [`program ledger: ${ledger} (skill program-ledger)`], text);
    }
  });

  test('session-start in a linked worktree names the cleanup note and the ledger of the main checkout\'s memory folder', () => {
    const main = runSessionStart({}, { seedCommit: true });
    const linked = fs.realpathSync.native(fs.mkdtempSync(path.join(HOOK_TEMP, 'linked-')));
    const added = spawnSync('git', ['-C', main.projectDir, 'worktree', 'add', '-q', '-b', 'linked', linked], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(added.status, 0, added.stderr);
    const mainDir = fs.realpathSync.native(main.projectDir);
    const note = writeMemory(mainDir, 'project-site-cleanup.md', 'PENDING\n');
    writeMemory(mainDir, 'wip.md', '---\noriginSessionId: an-earlier-session\n---\nLedger: `C:/plans/app.ledger.md`\n');
    // the client's own transcript lies in the folder of the launch directory
    const launchedIn = directory => () => path.join(target.treeDir, 'projects', directory.replace(/[^A-Za-z0-9]/g, '-'), 'id.jsonl');
    const start = options => runSessionStart({}, { reuse: { projectDir: linked, sessionId: 'start-linked' }, ...options });
    const result = start({ transcript: launchedIn(linked) });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.split('\n').includes(`pending cleanup: ${note} (skill session-closeout, "At the start of a session")`), result.stdout);
    assert.match(result.stdout, /^program ledger: C:\/plans\/app\.ledger\.md \(skill program-ledger\)$/m);
    // a session of another project that moved here takes no ledger from another session's wip
    assert.doesNotMatch(start({ transcript: launchedIn(HOOK_TEMP), source: 'compact' }).stdout, /program ledger/);
  });

  test('session-start prints no cleanup or ledger line for a memory folder with neither, and none without one', () => {
    const prepare = projectDir => writeMemory(projectDir, 'project-notes.md', 'cleanup\n');
    for (const options of [{ prepare }, {}]) assert.doesNotMatch(runSessionStart({}, options).stdout, /pending cleanup|program ledger/);
  });

  test('session-start prints the project resume task when the session starts in a subfolder of the repo (L123-02)', () => {
    const index = { resume_task_id: 'T-9', resume_label: 'next task', tasks: [{ task_id: 'T-9', title: 'Top level task', status: 'todo' }] };
    const result = runSessionStart({ [TASK_INDEX]: JSON.stringify(index) }, { subdirectory: 'sub/deeper' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^project tasks, resume \(next task\): T-9 Top level task$/m);
  });

  test('session-start touches the session\'s per-repo snapshot so the sweep keeps it (L123-05)', () => {
    const first = runSessionStart({}, { seedCommit: true });
    assert.equal(first.status, 0, first.stderr);
    const tempFolder = path.join(HOOK_TEMP, target.tempName);
    const snapshots = fs.readdirSync(tempFolder).filter(name => name.startsWith(`session-${first.sessionId}-`) && name.endsWith('.snapshot'));
    assert.equal(snapshots.length, 1, 'one snapshot of the repo');
    const snapshotFile = path.join(tempFolder, snapshots[0]);
    const old = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    fs.utimesSync(snapshotFile, old, old);
    const second = runSessionStart({}, { reuse: first });
    assert.equal(second.status, 0, second.stderr);
    assert.ok(Date.now() - fs.statSync(snapshotFile).mtimeMs < 60 * 1000, 'the snapshot was touched');
  });

  test('session-start keeps its git log lines when the git status is very long', () => {
    const manyFiles = Object.fromEntries(Array.from({ length: 120 }, (unused, index) => [`untracked-${index}.txt`, 'x']));
    const result = runSessionStart(manyFiles, { seedCommit: true, environment: GIT_BLOCK_OFF });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^\$ git log --oneline -n 10$/m);
    assert.match(result.stdout, /seed commit subject/);
    assert.match(result.stdout, /\(\+\d+ more\)/);
    assert.ok(result.stdout.split('\n').length <= 61, 'the output stays short');
  });

  test('session-start writes no snapshot when git status fails, and one when it works', () => {
    const tempFolder = path.join(HOOK_TEMP, target.tempName);
    const snapshots = () => (fs.existsSync(tempFolder) ? fs.readdirSync(tempFolder).filter(name => name.endsWith('.snapshot')) : []);
    const before = snapshots().length;
    // a preload that makes only `git status --porcelain` (the snapshot's call) time out
    const preload = path.join(HOOK_TEMP, 'fail-status.cjs');
    fs.writeFileSync(preload, [
      `const proc = require(${JSON.stringify(path.join(target.treeDir, 'hooks', 'cc', 'proc.js'))});`,
      'const realRun = proc.run;',
      "proc.run = (command, args, options) => (args.includes('--porcelain') ? { status: -1, stdout: '', stderr: '', errorCode: 'ETIMEDOUT' } : realRun(command, args, options));",
    ].join('\n'));
    const projectDir = fs.mkdtempSync(path.join(HOOK_TEMP, 'project-'));
    assert.equal(spawnSync('git', ['init', '-q', projectDir], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS }).status, 0);
    const payload = JSON.stringify({ session_id: 'start-snapshot-fail', cwd: projectDir, source: 'startup' });
    const environment = hookEnvironment(HOOK_TEMP, { [target.configDirEnv]: target.treeDir });
    const failed = spawnSync(process.execPath, ['-r', preload, SESSION_START], { input: payload, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment });
    assert.equal(failed.status, 0, failed.stderr);
    assert.equal(snapshots().length, before, 'no snapshot after a failed status');
    const worked = spawnSync(process.execPath, [SESSION_START], { input: payload, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment });
    assert.equal(worked.status, 0, worked.stderr);
    assert.equal(snapshots().length, before + 1, 'a snapshot after a working status');
  });

  // A stand-in program for PATH that prints the given lines and ends with the exit code.
  function fakeProgram(folder, name, { stdout = [], stderr = '', exitCode = 0 }) {
    fs.mkdirSync(folder, { recursive: true });
    const script = path.join(folder, `${name}.cjs`);
    fs.writeFileSync(script, `process.stdout.write(${JSON.stringify(stdout.map(line => `${line}\n`).join(''))}); process.stderr.write(${JSON.stringify(stderr)}); process.exitCode = ${exitCode};\n`);
    const isWindows = process.platform === 'win32';
    const launcher = isWindows ? `@"${process.execPath}" "${script}"\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${script}"\n`;
    fs.writeFileSync(path.join(folder, isWindows ? `${name}.cmd` : name), launcher, { mode: 0o755 });
  }

  const pathWith = folder => ({ PATH: `${folder}${path.delimiter}${process.env.PATH || process.env.Path}` });
  const TASK_FILES = { justfile: 'x:\n', 'mise.toml': '' };

  test('session-start says why a task list failed, and cuts each task line and the list', () => {
    const failing = path.join(HOOK_TEMP, 'failing-tasks');
    fakeProgram(failing, 'just', { stderr: 'error: justfile is broken\nsecond line\n', exitCode: 1 });
    fakeProgram(failing, 'mise', {});
    const failed = runSessionStart(TASK_FILES, { environment: pathWith(failing) });
    assert.equal(failed.status, 0, failed.stderr);
    assert.match(failed.stdout, /^\$ just --list \(failed: error: justfile is broken\)$/m);
    assert.doesNotMatch(failed.stdout, /mise tasks|second line/);
    const long = path.join(HOOK_TEMP, 'long-tasks');
    fakeProgram(long, 'just', { stdout: Array.from({ length: 20 }, (unused, index) => `recipe-${index}`) });
    fakeProgram(long, 'mise', { stdout: [`task # ${'comment '.repeat(40)}`] });
    const result = runSessionStart(TASK_FILES, { environment: pathWith(long) });
    const lines = result.stdout.trimEnd().split('\n');
    const justAt = lines.indexOf('$ just --list');
    const miseAt = lines.indexOf('$ mise tasks');
    assert.equal(miseAt - justAt, 12, result.stdout);
    assert.equal(lines[miseAt + 1].length, 120);
  });

  test('session-start names a git that fails; a folder that is no repository stays silent', () => {
    const owner = runSessionStart({}, { environment: { GIT_TEST_ASSUME_DIFFERENT_OWNER: '1' } });
    assert.equal(owner.status, 0, owner.stderr);
    assert.match(owner.stdout, /^git failed \(fatal: detected dubious ownership/m);
    const damaged = runSessionStart({ '.git/index': 'no index at all' }, { environment: GIT_BLOCK_OFF });
    assert.match(damaged.stdout, /^\$ git status -sb \(failed: /m);
    const plain = fs.mkdtempSync(path.join(HOOK_TEMP, 'plain-'));
    const outside = runSessionStart({}, { reuse: { projectDir: plain, sessionId: 'plain-folder' }, environment: { GIT_CEILING_DIRECTORIES: HOOK_TEMP } });
    assert.doesNotMatch(outside.stdout, /git failed|git status/);
  });

  test('session-start says that hooks failed since the previous start, and only then', () => {
    const logFile = path.join(HOOK_TEMP, target.tempName, 'hooks.log');
    const hookErrors = () => runSessionStart().stdout.split('\n').filter(line => line.startsWith('hook errors'));
    hookErrors();
    assert.deepEqual(hookErrors(), []);
    fs.appendFileSync(logFile, `${new Date().toISOString()} pre-read: error: TypeError: nothing is a function\n`);
    fs.appendFileSync(logFile, `${new Date().toISOString()} pre-read: a plain note\n`);
    const [line, ...more] = hookErrors();
    assert.match(line, /^hook errors since the last session start \(1\): pre-read: TypeError: .*; all in .*hooks\.log$/);
    assert.deepEqual(more, []);
    assert.deepEqual(hookErrors(), [], 'the errors before the last start are not named again');
  });

  test('session-start reads git status once when the native block shows the files, with the branch line of git status -sb', { skip: nativeSkip }, () => {
    const preload = path.join(HOOK_TEMP, 'log-status.cjs');
    const logFile = path.join(HOOK_TEMP, 'status-runs.log');
    fs.rmSync(logFile, { force: true });
    fs.writeFileSync(preload, [
      `const proc = require(${JSON.stringify(path.join(target.treeDir, 'hooks', 'cc', 'proc.js'))});`,
      'const realRun = proc.run;',
      `proc.run = (command, args, options) => { if (args.includes('status')) require('fs').appendFileSync(${JSON.stringify(logFile)}, args.join(' ') + '\\n'); return realRun(command, args, options); };`,
    ].join('\n'));
    const tempFolder = path.join(HOOK_TEMP, target.tempName);
    const snapshots = () => fs.readdirSync(tempFolder).filter(name => name.endsWith('.snapshot'));
    const before = snapshots();
    const result = runSessionStart({ 'dirty.txt': 'x' }, { seedCommit: false, environment: { NODE_OPTIONS: `--require "${preload.replace(/\\/g, '/')}"` } });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(logFile, 'utf8').trimEnd().split('\n').length, 1);
    const real = spawnSync('git', ['-C', result.projectDir, 'status', '-sb'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.ok(result.stdout.split('\n').includes(real.stdout.split('\n')[0]), result.stdout);
    const [snapshot] = snapshots().filter(name => !before.includes(name));
    const stored = Object.keys(JSON.parse(fs.readFileSync(path.join(tempFolder, snapshot), 'utf8')));
    assert.ok(stored.includes('dirty.txt') && !stored.some(name => name.startsWith('## ') || name.includes('...')), stored.join());
  });

  test('session-start names workflow settings that cannot be read', () => {
    const configDir = fs.mkdtempSync(path.join(HOOK_TEMP, 'config-'));
    fs.mkdirSync(path.join(configDir, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(configDir, 'scripts', 'workflow.mjs'), 'process.exit(1);\n');
    const result = runSessionStart({}, { environment: { [target.configDirEnv]: configDir } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^workflow: settings could not be read \(exit 1\): ask before committing$/m);
  });

  test('session-start prints the workflow line', () => {
    const result = runSessionStart();
    assert.equal(result.status, 0, result.stderr);
    const lines = result.stdout.split('\n');
    assert.match(lines[0], /^now \d{4}-\d\d-\d\d/);
    const workflow = lines.find(line => line.startsWith('workflow: '));
    assert.ok(workflow, result.stdout);
    // No settings file here: every key is at its default.
    assert.equal(workflow, 'workflow: defaults');
  });

  test('session-start shows a project override in the workflow line', () => {
    const result = runSessionStart({ '.agents/project/workflow.json': JSON.stringify({ review: 'strict' }) });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^workflow: .*\breview=strict\b.*\(project overrides: review\)$/m);
  });

  test('session-start shows ignored project settings in the workflow line', () => {
    const result = runSessionStart({ '.agents/project/workflow.json': JSON.stringify({ review: 'strict', mood: 'x' }) });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^workflow: .*\(project overrides: review\) \(ignored: project file: mood\)$/m);
  });

  test('session-start still prints the workflow line, without overrides, when the project settings file is broken', () => {
    const result = runSessionStart({ '.agents/project/workflow.json': '{not json' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^now \d{4}-\d\d-\d\d/);
    assert.match(result.stdout, /^workflow: (defaults|\w+=\w+)/m);
    assert.doesNotMatch(result.stdout, /project overrides/);
  });

  test('session-start prints the project resume task from the task index', () => {
    const index = {
      resume_task_id: 'T-2', resume_label: 'next task',
      tasks: [{ task_id: 'T-1', title: 'First', status: 'done' }, { task_id: 'T-2', title: 'Second thing', status: 'todo' }],
    };
    const result = runSessionStart({ [TASK_INDEX]: JSON.stringify(index) });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^project tasks, resume \(next task\): T-2 Second thing$/m);
  });

  test("session-start in a linked worktree prints the main repository's untracked task index (W1456-01)", () => {
    const gitIdentity = ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false'];
    const git = (...args) => {
      const result = spawnSync('git', ['-C', mainDir, ...gitIdentity, ...args], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, 0, result.stderr);
    };
    const mainDir = fs.mkdtempSync(path.join(HOOK_TEMP, 'project-'));
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'seed');
    const worktreeDir = `${mainDir}-linked`;
    git('worktree', 'add', '-q', worktreeDir);
    const index = { resume_task_id: 'T-9', resume_label: 'next task', tasks: [{ task_id: 'T-9', title: 'From main', status: 'todo' }] };
    fs.mkdirSync(path.join(mainDir, path.dirname(TASK_INDEX)), { recursive: true });
    fs.writeFileSync(path.join(mainDir, TASK_INDEX), JSON.stringify(index));
    const result = runSessionStart({}, { reuse: { projectDir: worktreeDir, sessionId: `start-${path.basename(worktreeDir)}` } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^project tasks, resume \(next task\): T-9 From main$/m);
  });

  test('session-start names the project memory index when it has entries, also from a subfolder (W1456-12)', () => {
    const memory = '# Project memory\n\nOne line per memory file.\n- [Build](build.md) - how to build\n- [Deploy](deploy.md) - how to deploy\n';
    const result = runSessionStart({ '.agents/project/memory/MEMORY.md': memory }, { subdirectory: 'sub' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^project memory: 2 entries in .+[\\/]\.agents[\\/]project[\\/]memory[\\/]MEMORY\.md$/m);
  });

  test('session-start prints no memory line for a header-only index or none (W1456-12)', () => {
    const headerOnly = runSessionStart({ '.agents/project/memory/MEMORY.md': '# Project memory\n\nOne line per memory file.\n' });
    assert.doesNotMatch(headerOnly.stdout, /project memory/);
    assert.doesNotMatch(runSessionStart().stdout, /project memory/);
  });

  // these clients do not read their localInstructionFile themselves (client.json showLocalInstructions)
  const LOCAL_FILE = target.client.localInstructionFile;
  const localSkip = ['copilot', 'codex'].includes(target.id) ? false : 'this client reads its local instruction file itself';

  test('session-start prints the personal instruction file of the repo top, also from a subfolder', { skip: localSkip }, () => {
    const result = runSessionStart({ [LOCAL_FILE]: '\ufeffUse port 4001.\r\n\r\n- no emojis\r\n' }, { subdirectory: 'sub' });
    assert.equal(result.status, 0, result.stderr);
    const lines = result.stdout.split('\n');
    const header = lines.findIndex(line => line.startsWith('personal overrides for this project, '));
    assert.ok(header > 0, result.stdout);
    assert.ok(lines[header].endsWith(`${LOCAL_FILE}:`), lines[header]);
    assert.deepEqual(lines.slice(header + 1, header + 4), ['Use port 4001.', '', '- no emojis']);
    assert.match(result.stdout, /^\$ git status/m, 'the git sections follow');
  });

  test('session-start prints no line for a missing or blank personal instruction file', { skip: localSkip }, () => {
    assert.doesNotMatch(runSessionStart().stdout, /personal overrides/);
    assert.doesNotMatch(runSessionStart({ [LOCAL_FILE]: ' \n\n' }).stdout, /personal overrides/);
  });

  test('session-start cuts a long personal instruction file and names it, and says when it cannot read it', { skip: localSkip }, () => {
    const long = runSessionStart({ [LOCAL_FILE]: `first rule\n${'word '.repeat(2000)}last rule\n` });
    assert.match(long.stdout, /^first rule$/m);
    assert.doesNotMatch(long.stdout, /last rule/);
    assert.match(long.stdout, /^\.\.\. \(\+\d+ more characters: read the rest in that file\)$/m);
    assert.ok(long.stdout.length < 6000, `${long.stdout.length} characters`);
    const folder = runSessionStart({}, { prepare: projectDir => fs.mkdirSync(path.join(projectDir, LOCAL_FILE)) });
    assert.equal(folder.status, 0, folder.stderr);
    assert.match(folder.stdout, /^personal overrides for this project, .+: could not be read \(EISDIR\)$/m);
  });

  test("session-start in a linked worktree prints the main repository's personal instruction file; the worktree's own wins", { skip: localSkip }, () => {
    const main = runSessionStart({}, { seedCommit: true });
    const worktreeDir = `${main.projectDir}-linked`;
    const added = spawnSync('git', ['-C', main.projectDir, 'worktree', 'add', '-q', worktreeDir], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(added.status, 0, added.stderr);
    fs.writeFileSync(path.join(main.projectDir, LOCAL_FILE), 'rule of the main folder\n');
    const reuse = { projectDir: worktreeDir, sessionId: `start-${path.basename(worktreeDir)}` };
    assert.match(runSessionStart({}, { reuse }).stdout, /^rule of the main folder$/m);
    const own = runSessionStart({ [LOCAL_FILE]: 'rule of the worktree\n' }, { reuse });
    assert.match(own.stdout, /^rule of the worktree$/m);
    assert.doesNotMatch(own.stdout, /rule of the main folder/);
  });

  test('session-start leaves a local instruction file the client reads itself alone', { skip: localSkip ? false : 'session-start prints it for this client' }, () => {
    assert.doesNotMatch(runSessionStart({ [LOCAL_FILE]: 'a personal rule\n' }).stdout, /personal overrides|a personal rule/);
  });

  test('session-start says when every project task is done', () => {
    const result = runSessionStart({ [TASK_INDEX]: JSON.stringify({ resume_task_id: null, resume_label: 'all done', tasks: [] }) });
    assert.match(result.stdout, /^project tasks: all done$/m);
  });

  test('session-start prints no task line without an index and ignores a broken one', () => {
    assert.doesNotMatch(runSessionStart().stdout, /project tasks/);
    const broken = runSessionStart({ [TASK_INDEX]: '{not json' });
    assert.equal(broken.status, 0, broken.stderr);
    assert.doesNotMatch(broken.stdout, /project tasks/);
    assert.match(broken.stdout, /^workflow: (defaults|\w+=\w+)/m);
  });

  test('session-start prints no task line when resume_task_id is not a string, or the index is over 1 MB', () => {
    const notString = runSessionStart({ [TASK_INDEX]: JSON.stringify({ resume_task_id: 7, resume_label: 'next task', tasks: [] }) });
    assert.equal(notString.status, 0, notString.stderr);
    assert.doesNotMatch(notString.stdout, /project tasks/);
    const padding = 'x'.repeat(1024 * 1024 + 10);
    const huge = runSessionStart({ [TASK_INDEX]: JSON.stringify({ resume_task_id: 'T-1', resume_label: 'next task', tasks: [], padding }) });
    assert.equal(huge.status, 0, huge.stderr);
    assert.doesNotMatch(huge.stdout, /project tasks/);
  });

  test('session-start turns line breaks in the resume title and label into spaces', () => {
    const index = {
      resume_task_id: 'T-1', resume_label: 'next\r\ntask',
      tasks: [{ task_id: 'T-1', title: 'Line one\nforged: line two', status: 'todo' }],
    };
    const result = runSessionStart({ [TASK_INDEX]: JSON.stringify(index) });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^project tasks, resume \(next {2}task\): T-1 Line one forged: line two$/m);
    const done = runSessionStart({ [TASK_INDEX]: JSON.stringify({ resume_task_id: null, resume_label: 'all\ndone', tasks: [] }) });
    assert.match(done.stdout, /^project tasks: all done$/m);
  });

  // The hardware notice: pc-profile.json in a config dir of its own (the render's must stay as it is), outside any git repo.
  function runHardwareNotice(profile) {
    const configDir = fs.mkdtempSync(path.join(HOOK_TEMP, 'config-'));
    if (profile) fs.writeFileSync(path.join(configDir, 'pc-profile.json'), JSON.stringify(profile));
    const payload = JSON.stringify({ source: 'startup', cwd: configDir });
    const environment = hookEnvironment(HOOK_TEMP, { [target.configDirEnv]: configDir });
    return spawnSync(process.execPath, [SESSION_START], { input: payload, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment });
  }

  test('session-start: says when the hardware differs from pc-profile.json', () => {
    assert.match(runHardwareNotice({ threads: os.cpus().length + 4, ramGb: 1 }).stdout, /hardware changed since the last install/);
  });

  test('session-start: silent when the hardware matches', () => {
    assert.doesNotMatch(runHardwareNotice({ threads: os.cpus().length, ramGb: Math.round(os.totalmem() / 1024 ** 3) }).stdout, /hardware changed|pc-profile/);
  });

  test('session-start: says when pc-profile.json is missing', () => {
    assert.match(runHardwareNotice(null).stdout, /no pc-profile.json/);
  });
});
