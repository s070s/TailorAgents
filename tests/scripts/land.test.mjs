// Checks scripts/land.mjs on throwaway repos: a bare origin, a main checkout and a worktree branch, all in a
// scratch folder. Each case prints one JSON line; the repo state after a failure is checked too.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, fullRunTest } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'scripts', 'land.mjs');
  // every test runs against the full-run render; the others run only the tests of what differs between clients
  const fullTest = fullRunTest(target);
  const RUN_TIMEOUT_MS = 60000;
  // a detached landing has no console, so Windows opens one for each of its git calls: seconds each on a loaded PC
  const DETACHED_RUN_TIMEOUT_MS = 180000;
  // The sleeper gate must start node twice and record its grandchild's pid before this limit; the script has no ready
  // signal, so the limit fits two cold node starts on a slow, loaded PC (the test always lasts the whole limit).
  const GATE_TIMEOUT_MINUTES = '0.3'; // 18 seconds
  const FAILED_EXIT_CODE = 1;
  const USAGE_EXIT_CODE = 2;
  const MAIN_MOVED_EXIT_CODE = 12;
  const BRANCH = 'feature';

  // Gate and post commands run through bash, where backslashes in a path are escapes: pass forward slashes.
  const slash = filePath => filePath.replace(/\\/g, '/');

  let testDir;
  let gatePass;
  let gateFail;
  let gateMarker;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-land-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
    // A gate that records the folder it ran in, so a test can see where the gate ran.
    gateMarker = path.join(testDir, 'gate-scripts', 'marker.mjs');
    fs.mkdirSync(path.dirname(gateMarker), { recursive: true });
    fs.writeFileSync(gateMarker, 'import fs from "node:fs";\nfs.writeFileSync(process.argv[2], process.cwd());\n');
    gatePass = `node -e "process.exit(0)"`;
    gateFail = `node -e "process.exit(3)"`;
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function git(cwd, ...args) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `git ${args.join(' ')} in ${cwd}: ${result.stderr}`);
    return result.stdout.trim();
  }

  function commitFile(cwd, name, content, message) {
    fs.writeFileSync(path.join(cwd, name), content);
    git(cwd, 'add', name);
    git(cwd, 'commit', '-q', '-m', message);
  }

  // A bare origin, a main checkout that pushed main, and a worktree on BRANCH with one commit of its own.
  function makeFixture() {
    const root = path.join(testDir, crypto.randomBytes(4).toString('hex'));
    const origin = path.join(root, 'origin.git');
    const main = path.join(root, 'main');
    const worktree = path.join(root, 'wt');
    fs.mkdirSync(origin, { recursive: true });
    fs.mkdirSync(main, { recursive: true });
    git(origin, 'init', '-q', '--bare', '-b', 'main');
    git(main, 'init', '-q', '-b', 'main');
    git(main, 'config', 'user.name', 'Test');
    git(main, 'config', 'user.email', 'test@example.com');
    git(main, 'config', 'core.autocrlf', 'false');
    git(main, 'remote', 'add', 'origin', origin);
    commitFile(main, 'readme.txt', 'one\n', 'first');
    git(main, 'push', '-q', '-u', 'origin', 'main');
    git(main, 'worktree', 'add', '-q', worktree, '-b', BRANCH);
    commitFile(worktree, 'feature.txt', 'feature\n', 'feature work');
    return { root, origin, main, worktree };
  }

  function land(fixture, extraArgs = [], options = {}) {
    const args = ['--repo', fixture.main, '--branch', BRANCH, ...extraArgs];
    const result = spawnSync(process.execPath, [...(options.nodeArgs || []), SCRIPT, ...args], {
      cwd: options.cwd || fixture.main,
      env: { ...process.env, ...options.env },
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
    });
    const lines = result.stdout.trim().split(/\r?\n/).filter(Boolean);
    assert.equal(lines.length, 1, `expected one stdout line, got: ${result.stdout} / stderr: ${result.stderr}`);
    return { status: result.status, json: JSON.parse(lines[0]), stderr: result.stderr };
  }

  function branchExists(repo, branch) {
    return spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: repo }).status === 0;
  }

  function remoteBranchExists(origin, branch) {
    return spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: origin }).status === 0;
  }

  test('success: merges with a no-ff commit and the message, pushes, runs post, removes worktree and branches', () => {
    const fixture = makeFixture();
    git(fixture.main, 'push', '-q', 'origin', BRANCH);
    const postMarker = path.join(fixture.root, 'post.txt');
    const gateMarkerFile = path.join(fixture.root, 'gate.txt');
    const worktreeReal = fs.realpathSync(fixture.worktree);
    const { status, json } = land(fixture, [
      '--gate', `node "${slash(gateMarker)}" "${slash(gateMarkerFile)}"`,
      '--post', `node "${slash(gateMarker)}" "${slash(postMarker)}"`,
      '--message', 'Land the feature',
    ]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.ok, true);
    assert.equal(json.gateExit, 0);
    assert.equal(json.pushOk, true);
    assert.equal(json.postExit, 0);
    assert.equal(json.cleanupOk, true);
    assert.equal(json.mergeSha, git(fixture.main, 'rev-parse', '--short', 'HEAD'));
    assert.equal(json.mergeShaFull, git(fixture.main, 'rev-parse', 'HEAD'));
    assert.equal('autoResolved' in json, false);
    assert.equal(git(fixture.main, 'log', '-1', '--format=%s'), 'Land the feature');
    assert.equal(git(fixture.main, 'rev-list', '--parents', '-1', 'HEAD').split(' ').length, 3, 'a merge commit has two parents');
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.main, 'rev-parse', 'HEAD'));
    assert.equal(path.resolve(fs.readFileSync(gateMarkerFile, 'utf8')).toLowerCase(), worktreeReal.toLowerCase(), 'the gate ran in the worktree');
    assert.ok(fs.existsSync(postMarker), 'post ran');
    assert.equal(fs.existsSync(fixture.worktree), false, 'worktree folder is gone');
    assert.equal(branchExists(fixture.main, BRANCH), false);
    assert.equal(remoteBranchExists(fixture.origin, BRANCH), false);
  });

  fullTest('success without a branch on origin: no remote delete is attempted and nothing fails', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(json.postExit, null);
    assert.equal(branchExists(fixture.main, BRANCH), false);
  });

  fullTest('success with --push-helper gh:<user> against a local origin and with --no-push', () => {
    const helperFixture = makeFixture();
    const helperRun = land(helperFixture, ['--gate', gatePass, '--push-helper', 'gh:some-user']);
    assert.equal(helperRun.status, 0, JSON.stringify(helperRun.json));
    assert.equal(helperRun.json.pushOk, true);

    const noPushFixture = makeFixture();
    git(noPushFixture.main, 'push', '-q', 'origin', BRANCH);
    const noPushRun = land(noPushFixture, ['--gate', gatePass, '--no-push']);
    assert.equal(noPushRun.status, 0, JSON.stringify(noPushRun.json));
    assert.equal(noPushRun.json.pushOk, null);
    assert.notEqual(git(noPushFixture.origin, 'rev-parse', 'main'), git(noPushFixture.main, 'rev-parse', 'HEAD'));
    assert.equal(remoteBranchExists(noPushFixture.origin, BRANCH), true, 'origin branch kept when nothing was pushed');
    assert.equal(branchExists(noPushFixture.main, BRANCH), false);
  });

  fullTest('--push-helper with a user name that is not a plain name is a usage error', () => {
    const fixture = makeFixture();
    const result = spawnSync(process.execPath, [SCRIPT, '--repo', fixture.main, '--branch', BRANCH, '--gate', gatePass,
      '--push-helper', 'gh:bad user; rm'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, USAGE_EXIT_CODE);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  // R4-G1SCLAND-13: GitHub names managed company accounts <name>_<short code>
  fullTest('--push-helper takes an account name with an underscore, but not as its first character', async () => {
    const { buildHelperArgs } = await import(pathToFileURL(SCRIPT).href);
    assert.match(buildHelperArgs('gh:some-user_corp').at(-1), /gh auth token -u some-user_corp\)/);
    for (const name of ['_corp', 'some_user$(x)', 'some_user;x', 'some_user x']) assert.throws(() => buildHelperArgs(`gh:${name}`), /plain GitHub user name/, name);
  });

  fullTest('gate failure: main is untouched, worktree and branch stay, state says so', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gateFail]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.ok, false);
    assert.equal(json.failedStep, 'gate');
    assert.equal(json.gateExit, 3);
    assert.match(json.state, /main unchanged/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(fs.existsSync(fixture.worktree), true);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  // R4-G1SCLAND-04
  fullTest('a gate or post command that fails before a pipe fails the landing', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const gated = land(fixture, ['--gate', `${gateFail} | tail -5`]);
    assert.equal(gated.status, FAILED_EXIT_CODE, JSON.stringify(gated.json));
    assert.equal(gated.json.failedStep, 'gate');
    assert.equal(gated.json.gateExit, 3);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    const posted = land(fixture, ['--no-push', '--gate', `${gatePass} | tail -5`, '--post', `${gateFail} | tail -5`]);
    assert.equal(posted.json.gateExit, 0, JSON.stringify(posted.json));
    assert.equal(posted.json.failedStep, 'post');
    assert.equal(posted.json.postExit, 3);
  });

  fullTest('a gate whose exit code can hide a failure is refused before anything changes', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const branchBefore = git(fixture.worktree, 'rev-parse', 'HEAD');
    for (const gate of [`${gateFail}; echo done`, `${gateFail}\necho done`, `${gateFail} & ${gatePass}`, `${gateFail} || echo failed`]) {
      const { status, json } = land(fixture, ['--gate', gate]);
      assert.equal(status, USAGE_EXIT_CODE, `${gate}: ${JSON.stringify(json)}`);
      assert.equal(json.failedStep, 'usage');
      assert.match(json.detail, /^--gate: a failure before .* would not show/);
      assert.equal(json.gateExit, null);
    }
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.worktree, 'rev-parse', 'HEAD'), branchBefore);
  });

  fullTest('push failure: main holds the finished merge locally, nothing is deleted, no force push', () => {
    const fixture = makeFixture();
    git(fixture.main, 'push', '-q', 'origin', BRANCH);
    const hook = path.join(fixture.origin, 'hooks', 'pre-receive');
    fs.writeFileSync(hook, '#!/bin/sh\necho rejected by test hook >&2\nexit 1\n');
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gatePass, '--post', gatePass]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'push');
    assert.equal(json.pushOk, false);
    assert.equal(json.postExit, null, 'post does not run after a failed push');
    for (const remaining of [`push origin ${json.mergeSha}:refs/heads/main`, 'worktree remove --force', 'branch -d', 'push origin --delete']) {
      assert.ok(json.state.includes(remaining), `state lists the remaining command: ${remaining}`);
    }
    assert.match(json.state, /merged locally, not pushed/);
    assert.equal(json.mergeSha, git(fixture.main, 'rev-parse', '--short', 'HEAD'));
    assert.notEqual(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.main, 'status', '--porcelain', '--untracked-files=no'), '');
    assert.equal(fs.existsSync(fixture.worktree), true);
    assert.equal(branchExists(fixture.main, BRANCH), true);
    assert.equal(remoteBranchExists(fixture.origin, BRANCH), true);
  });

  fullTest('post failure: pushed merge stays, worktree and branches are kept', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass, '--post', gateFail]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'post');
    assert.equal(json.postExit, 3);
    assert.equal(json.pushOk, true);
    assert.equal(json.cleanupOk, null);
    assert.ok(json.state.includes('worktree remove --force') && json.state.includes('branch -d'), json.state);
    assert.equal(fs.existsSync(fixture.worktree), true);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  fullTest('non-append conflict: the merge is aborted, main and the branch are unchanged, the gate does not run', () => {
    const fixture = makeFixture();
    commitFile(fixture.main, 'readme.txt', 'main edit\n', 'main edits line one');
    commitFile(fixture.worktree, 'readme.txt', 'branch edit\n', 'branch edits line one');
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const branchBefore = git(fixture.worktree, 'rev-parse', 'HEAD');
    const gateMarkerFile = path.join(fixture.root, 'gate.txt');
    const { status, json } = land(fixture, ['--gate', `node "${slash(gateMarker)}" "${slash(gateMarkerFile)}"`]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'merge-main');
    assert.match(json.state, /merge aborted/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.worktree, 'rev-parse', 'HEAD'), branchBefore);
    assert.equal(git(fixture.worktree, 'status', '--porcelain'), '');
    assert.equal(fs.existsSync(gateMarkerFile), false);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  fullTest('append-only conflict: both sides are kept, the merge is finished and the branch lands', () => {
    const fixture = makeFixture();
    commitFile(fixture.main, 'readme.txt', 'one\nfrom main\n', 'main appends');
    commitFile(fixture.worktree, 'readme.txt', 'one\nfrom branch\n', 'branch appends');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.ok, true);
    const text = fs.readFileSync(path.join(fixture.main, 'readme.txt'), 'utf8');
    assert.match(text, /from main/);
    assert.match(text, /from branch/);
    assert.doesNotMatch(text, /<<<<<<<|>>>>>>>/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.main, 'rev-parse', 'HEAD'));
  });

  // R4-G1SCLAND-08
  fullTest('conflicts the landing resolved by itself are named in autoResolved, also when the gate fails after that', () => {
    for (const [gate, exitCode] of [[gatePass, 0], [gateFail, FAILED_EXIT_CODE]]) {
      const fixture = makeFixture();
      for (const [cwd, side] of [[fixture.main, 'main'], [fixture.worktree, 'branch']]) {
        commitFile(cwd, 'readme.txt', `one\nfrom ${side}\n`, `${side} appends`);
      }
      const { status, json } = land(fixture, ['--gate', gate]);
      assert.equal(status, exitCode, JSON.stringify(json));
      assert.deepEqual(json.autoResolved, ['readme.txt: 1 block resolved']);
    }
  });

  // R5-HOOK-04: the generated task list is built again from the task files, not merged as text
  const TASKS_SCRIPT = path.join(target.treeDir, 'scripts', 'tasks.mjs');
  const TASK_FILES = '.agents/project';

  function tasks(cwd, ...args) {
    const run = spawnSync(process.execPath, [TASKS_SCRIPT, ...args], { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(run.status, 0, `tasks ${args.join(' ')}: ${run.stdout}${run.stderr}`);
  }

  function changeTasks(cwd, ...args) {
    tasks(cwd, ...args);
    git(cwd, 'add', TASK_FILES);
    git(cwd, 'commit', '-q', '-m', `tasks ${args[0]} ${args[1]}`);
  }

  const addTask = (cwd, id) => changeTasks(cwd, 'add', id, '--title', `Title of ${id}`, '--objective', `Objective of ${id}`);

  // makeFixture with a task list of two tasks that main and the branch both have
  function makeTaskFixture() {
    const fixture = makeFixture();
    tasks(fixture.main, 'init', '--title', 'Test', '--prefix', 'T', '--git', 'tracked');
    addTask(fixture.main, 'T-1');
    addTask(fixture.main, 'T-2');
    git(fixture.main, 'push', '-q', 'origin', 'main');
    git(fixture.worktree, 'merge', '-q', '--no-edit', 'main');
    return fixture;
  }

  const TASK_CHANGES = {
    'both sides add a task': (cwd, side) => addTask(cwd, side === 'main' ? 'T-7' : 'T-8'),
    'both sides change the status of neighbouring tasks': (cwd, side) => changeTasks(cwd, 'set', side === 'main' ? 'T-1' : 'T-2', 'doing'),
  };
  for (const [name, change] of Object.entries(TASK_CHANGES)) {
    fullTest(`the generated task list in conflict is built again, also beside an append-only conflict: ${name}`, () => {
      for (const withReadme of [false, true]) {
        const fixture = makeTaskFixture();
        for (const [cwd, side] of [[fixture.main, 'main'], [fixture.worktree, 'branch']]) {
          change(cwd, side);
          if (withReadme) commitFile(cwd, 'readme.txt', `one\nfrom ${side}\n`, `${side} appends`);
        }
        const { status, json } = land(fixture, ['--gate', `node "${slash(TASKS_SCRIPT)}" check`]);
        assert.equal(status, 0, JSON.stringify(json));
        assert.ok(json.autoResolved.includes(`${TASK_FILES}/tasks/index.json: built again`), JSON.stringify(json));
        assert.equal(json.autoResolved.includes('readme.txt: 1 block resolved'), withReadme, JSON.stringify(json));
        tasks(fixture.main, 'check');
        assert.equal(git(fixture.main, 'status', '--porcelain'), '');
      }
    });
  }

  // makeTaskFixture with twelve tasks: two that lie far apart merge without a conflict, and both change the count line
  // of TASKS.md to the same text
  function makeLongTaskFixture() {
    const fixture = makeTaskFixture();
    for (let number = 3; number <= 12; number++) tasks(fixture.main, 'add', `T-${number}`, '--title', `Title ${number}`, '--objective', `Objective ${number}`);
    git(fixture.main, 'add', TASK_FILES);
    git(fixture.main, 'commit', '-q', '-m', 'more tasks');
    git(fixture.main, 'push', '-q', 'origin', 'main');
    git(fixture.worktree, 'merge', '-q', '--no-edit', 'main');
    return fixture;
  }

  const drop = (cwd, id) => changeTasks(cwd, 'drop', id, '--reason', 'not needed');

  fullTest('the generated task list is built again after a clean merge that changed it on both sides', () => {
    const fixture = makeLongTaskFixture();
    drop(fixture.main, 'T-3');
    drop(fixture.worktree, 'T-10');
    const { status, json } = land(fixture, ['--gate', `node "${slash(TASKS_SCRIPT)}" check`]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.deepEqual(json.autoResolved, [`${TASK_FILES}/TASKS.md: built again`]);
    assert.match(fs.readFileSync(path.join(fixture.main, TASK_FILES, 'TASKS.md'), 'utf8'), /Dropped: 2$/m);
    assert.equal(git(fixture.main, 'status', '--porcelain'), '');
  });

  fullTest('a clean merge with task changes on one side only is left as it is; a build that fails after it warns and the gate decides', () => {
    const oneSide = makeLongTaskFixture();
    drop(oneSide.worktree, 'T-10');
    commitFile(oneSide.main, 'other.txt', 'main\n', 'main adds a file');
    const plain = land(oneSide, ['--gate', gatePass]);
    assert.equal(plain.status, 0, JSON.stringify(plain.json));
    assert.equal(plain.json.autoResolved, undefined);
    assert.equal(plain.json.warnings, undefined);

    const broken = makeLongTaskFixture();
    commitFile(broken.main, `${TASK_FILES}/tasks/T-5.json`, 'not json\n', 'main breaks a task file');
    drop(broken.worktree, 'T-10');
    const { status, json } = land(broken, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.match(json.warnings.join(' '), /tasks\.mjs build failed after the merge/);
    assert.equal(git(broken.main, 'status', '--porcelain'), '');
  });

  fullTest('under core.autocrlf a clean merge that leaves the task list as it was reports nothing as built again', () => {
    const fixture = makeLongTaskFixture();
    git(fixture.main, 'config', 'core.autocrlf', 'true');
    // checked out again, so the generated files hold CRLF while tasks.mjs writes LF
    const list = path.join(fixture.worktree, TASK_FILES, 'TASKS.md');
    fs.rmSync(list);
    fs.rmSync(path.join(fixture.worktree, TASK_FILES, 'tasks', 'index.json'));
    git(fixture.worktree, 'checkout', '-q', '--', TASK_FILES);
    assert.match(fs.readFileSync(list, 'utf8'), /\r\n/);
    for (const [cwd, side] of [[fixture.main, 'main'], [fixture.worktree, 'branch']]) {
      fs.mkdirSync(path.join(cwd, TASK_FILES, 'notes'), { recursive: true });
      commitFile(cwd, `${TASK_FILES}/notes/${side}.md`, 'a note\n', `${side} adds a note`);
    }
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.autoResolved, undefined);
    assert.equal(json.warnings, undefined);
  });

  fullTest('a conflict in a task file itself, or a task list that cannot be built, still stops the landing with the merge aborted', () => {
    const sameTask = makeTaskFixture();
    addTask(sameTask.main, 'T-7');
    changeTasks(sameTask.worktree, 'add', 'T-7', '--title', 'Another title', '--objective', 'Another objective');
    const noConfig = makeTaskFixture();
    git(noConfig.worktree, 'rm', '-q', `${TASK_FILES}/config.json`);
    git(noConfig.worktree, 'commit', '-q', '-m', 'no config');
    fs.writeFileSync(path.join(noConfig.worktree, TASK_FILES, 'TASKS.md'), 'by hand\n');
    git(noConfig.worktree, 'commit', '-q', '-am', 'by hand');
    addTask(noConfig.main, 'T-7');
    for (const [fixture, detail] of [[sameTask, /conflict in .*T-7\.json: new in both/], [noConfig, /tasks\.mjs build could not write the task list again/]]) {
      const branchBefore = git(fixture.worktree, 'rev-parse', 'HEAD');
      const { status, json } = land(fixture, ['--gate', gatePass]);
      assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
      assert.match(json.detail, detail);
      assert.match(json.state, /merge aborted/);
      assert.equal(git(fixture.worktree, 'rev-parse', 'HEAD'), branchBefore);
      assert.equal(git(fixture.worktree, 'status', '--porcelain'), '');
    }
  });

  // R4-SWFAIL-11
  fullTest('a merge that could not be aborted is not reported as aborted: the state names the worktree and the abort command', () => {
    const fixture = makeFixture();
    commitFile(fixture.main, 'readme.txt', 'main edit\n', 'main edits line one');
    commitFile(fixture.worktree, 'readme.txt', 'branch edit\n', 'branch edits line one');
    // git merge --abort fails while another program has a file or the index open
    const preload = path.join(fixture.root, 'failing-abort.cjs');
    fs.writeFileSync(preload, `
      const childProcess = require('node:child_process');
      const spawnSync = childProcess.spawnSync;
      childProcess.spawnSync = (command, args, options) => (command === 'git' && args.includes('--abort')
        ? { status: 128, stdout: '', stderr: 'fatal: could not reset the index' } : spawnSync(command, args, options));
      require('node:module').syncBuiltinESMExports();
    `);
    const { status, json } = land(fixture, ['--gate', gatePass], { nodeArgs: ['--require', preload] });
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge-main');
    assert.match(git(fixture.worktree, 'status', '--porcelain'), /^UU readme\.txt$/m, 'sanity: the merge is unfinished');
    assert.doesNotMatch(json.state, /merge aborted/);
    const command = /git -C "([^"]+)" merge --abort/.exec(json.state);
    assert.ok(command, json.state);
    git(command[1], 'merge', '--abort');
    assert.equal(git(fixture.worktree, 'status', '--porcelain'), '');
  });

  fullTest('main moved after the branch was prepared (not an ancestor under the lock): exit 12', () => {
    const fixture = makeFixture();
    // The gate itself moves main, as another landing would between the gate and the merge.
    const mover = path.join(fixture.root, 'move-main.mjs');
    fs.writeFileSync(mover, [
      'import { spawnSync } from "node:child_process";',
      `const cwd = ${JSON.stringify(fixture.main)};`,
      'spawnSync("git", ["commit", "-q", "--allow-empty", "-m", "someone else landed"], { cwd });',
    ].join('\n'));
    const { status, json } = land(fixture, ['--gate', `node "${slash(mover)}"`]);
    assert.equal(status, MAIN_MOVED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge');
    assert.match(json.state, /main moved/);
    assert.equal(git(fixture.main, 'log', '-1', '--format=%s'), 'someone else landed');
    assert.equal(fs.existsSync(fixture.worktree), true);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  fullTest('the merge lock is <git common dir>/land.lock: a held lock stops the landing before the merge, a stale one is cleared', () => {
    const fixture = makeFixture();
    // every agent client's land.mjs takes this one lock in the repo, not one in its own temp folder
    const lockDir = path.join(fixture.main, '.git', 'land.lock');
    fs.mkdirSync(lockDir);
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const held = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '1500' } });
    assert.equal(held.status, FAILED_EXIT_CODE, JSON.stringify(held.json));
    assert.equal(held.json.failedStep, 'merge');
    assert.ok(held.json.detail.toLowerCase().includes(`holds the lock ${lockDir.toLowerCase()}`), held.json.detail);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(fs.existsSync(lockDir), true, 'a live lock is left alone');

    // a lock older than the stale limit (10 minutes) is from a killed landing
    const longAgo = new Date(Date.now() - 20 * 60 * 1000);
    fs.utimesSync(lockDir, longAgo, longAgo);
    const landed = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '5000' } });
    assert.equal(landed.status, 0, JSON.stringify(landed.json));
    assert.equal(fs.existsSync(lockDir), false, 'the lock is released after the merge');
  });

  // R4-G1SCLAND-10: Windows answers so while another landing removes the lock folder
  fullTest('a lock folder that mkdir may not make for a moment is waited for; when that lasts, the detail names the code', () => {
    const landWithBusyLock = (code, times, waitMs) => {
      const fixture = makeFixture();
      const preload = path.join(fixture.root, 'busy-lock.cjs');
      fs.writeFileSync(preload, `
        const fs = require('node:fs');
        const mkdirSync = fs.mkdirSync;
        let left = ${times};
        fs.mkdirSync = (target, ...rest) => {
          if (String(target).endsWith('land.lock') && left-- > 0) throw Object.assign(new Error('refused'), { code: ${JSON.stringify(code)} });
          return mkdirSync(target, ...rest);
        };
      `);
      return land(fixture, ['--gate', gatePass, '--no-push'], { nodeArgs: ['--require', preload], env: { LAND_LOCK_WAIT_MS: waitMs } });
    };
    for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
      const landed = landWithBusyLock(code, 1, '20000');
      assert.equal(landed.status, 0, `${code}: ${JSON.stringify(landed.json)}`);
    }
    const refused = landWithBusyLock('EPERM', 1000, '1200');
    assert.equal(refused.status, FAILED_EXIT_CODE);
    assert.equal(refused.json.failedStep, 'merge', JSON.stringify(refused.json));
    assert.match(refused.json.detail, /land\.lock could not be made \(EPERM\)/);
  });

  fullTest('a commit pushed to the branch during the gate is not merged: nothing lands, main is untouched', () => {
    const fixture = makeFixture();
    const committer = path.join(fixture.root, 'commit-on-branch.mjs');
    fs.writeFileSync(committer, [
      'import { spawnSync } from "node:child_process";',
      `const cwd = ${JSON.stringify(fixture.worktree)};`,
      'spawnSync("git", ["commit", "-q", "--allow-empty", "-m", "added after the gate started"], { cwd });',
    ].join('\n'));
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', `node "${slash(committer)}"`]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge');
    assert.match(json.detail, /moved during the gate/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(fs.existsSync(fixture.worktree), true);
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  function isAlive(pid) {
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return error.code === 'EPERM';
    }
  }

  fullTest('--timeout kills the whole gate tree: a grandchild of the gate is gone afterwards', async () => {
    const fixture = makeFixture();
    const pidFile = path.join(fixture.root, 'grandchild.pid');
    const sleeper = path.join(fixture.root, 'spawn-sleeper.mjs');
    fs.writeFileSync(sleeper, [
      'import { spawn } from "node:child_process";',
      'import fs from "node:fs";',
      // longer than the run limit of this test, so a surviving grandchild cannot look like a dead one
      'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 90000)"], { stdio: "ignore" });',
      `fs.writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));`,
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    let grandchildPid = null;
    try {
      // Windows has no link from timeout to what a nested Git Bash runs below it (R4-SCHEAVY-04)
      const gate = process.platform === 'win32' ? `timeout 90 bash -c 'node "${slash(sleeper)}"; true'` : `node "${slash(sleeper)}"`;
      const { status, json } = land(fixture, ['--gate', gate, '--timeout', GATE_TIMEOUT_MINUTES]);
      assert.ok(fs.existsSync(pidFile), `the gate never recorded its grandchild pid before the timeout: ${JSON.stringify(json)}`);
      grandchildPid = Number(fs.readFileSync(pidFile, 'utf8'));
      assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
      assert.equal(json.failedStep, 'gate');
      assert.equal(json.gateExit, 124);
      for (let attempt = 0; attempt < 20 && isAlive(grandchildPid); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      assert.equal(isAlive(grandchildPid), false, 'the gate grandchild still runs after the timeout');
    } finally {
      if (grandchildPid && isAlive(grandchildPid)) process.kill(grandchildPid);
    }
  });

  // Starts the landing from a launcher process of its own, so a test can end the caller while the landing runs on.
  // detached: without it Windows ends the landing together with the launcher.
  function landFromLauncher(fixture, extraArgs) {
    const outFile = path.join(fixture.root, 'land-out.txt');
    const launcher = path.join(fixture.root, 'launcher.mjs');
    fs.writeFileSync(launcher, [
      'import { spawn } from "node:child_process";',
      'import fs from "node:fs";',
      `const out = fs.openSync(${JSON.stringify(outFile)}, "w");`,
      `const args = ${JSON.stringify([SCRIPT, '--repo', fixture.main, '--branch', BRANCH, ...extraArgs])};`,
      `fs.writeFileSync(${JSON.stringify(path.join(fixture.root, 'launcher.pid'))}, String(process.pid));`,
      `spawn(process.execPath, args, { cwd: ${JSON.stringify(fixture.main)}, detached: true, stdio: ["ignore", out, out] });`,
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    const child = spawn(process.execPath, [launcher], { stdio: 'ignore' });
    const output = () => (fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '');
    return { child, output };
  }

  async function waitFor(condition, what) {
    const deadline = Date.now() + DETACHED_RUN_TIMEOUT_MS;
    while (!condition()) {
      assert.ok(Date.now() < deadline, `waited too long for ${what()}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  // Lands from a launcher until the JSON line is there; `whileRunning` may end the launcher.
  async function landWithEndingCaller(fixture, extraArgs, whileRunning = async () => {}) {
    const launched = landFromLauncher(fixture, extraArgs);
    try {
      await whileRunning(launched.child);
      await waitFor(() => /^\{.*\}\r?\n$/m.test(launched.output()), () => `the JSON line, got: ${launched.output()}`);
      return JSON.parse(launched.output().trim());
    } finally {
      launched.child.kill('SIGKILL');
    }
  }

  // Git Bash and other shells can leave a script with a parent that has ended before the script runs: its silence then
  // says nothing about who waits for the result.
  // Starts node with a parent that ends at once. On Windows through cmd's start /b, which hands on a hidden console: a
  // detached node has none, and Windows would open one for each of its git calls (seconds each on a loaded PC).
  function startOrphan(args, outFile) {
    const out = fs.openSync(outFile, 'w');
    const stdio = ['ignore', out, out];
    try {
      if (process.platform === 'win32') {
        spawnSync('cmd', ['/d', '/c', 'start', '/b', 'node', ...args], { stdio, windowsHide: true, timeout: RUN_TIMEOUT_MS });
        return;
      }
      const launcher = `require('node:child_process').spawn(process.execPath, ${JSON.stringify(args)}, { detached: true, stdio: 'inherit' }).unref()`;
      spawnSync(process.execPath, ['-e', launcher], { stdio, timeout: RUN_TIMEOUT_MS });
    } finally {
      fs.closeSync(out);
    }
  }

  fullTest('a caller that does not answer at the start is not watched: the landing runs to its end and says so', async () => {
    const fixture = makeFixture();
    const preload = path.join(fixture.root, 'wait-for-orphan.cjs');
    fs.writeFileSync(preload, [
      'const caller = process.ppid;',
      'const cell = new Int32Array(new SharedArrayBuffer(4));',
      'const isAlive = () => { try { process.kill(caller, 0); return true; } catch { return false; } };',
      'while (isAlive()) Atomics.wait(cell, 0, 0, 100);',
      // the landing's arguments, here because their quotes would not survive cmd (startOrphan)
      `process.argv.push(...${JSON.stringify(['--repo', fixture.main, '--branch', BRANCH, '--gate', gatePass])});`,
    ].join('\n'));
    const outFile = path.join(fixture.root, 'land-out.txt');
    startOrphan(['--require', preload, SCRIPT], outFile);
    const output = () => (fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '');
    await waitFor(() => /^\{.*\}\r?\n/m.test(output()), () => `the JSON line, got: ${output()}`);
    const json = JSON.parse(/^\{.*\}/m.exec(output())[0]);
    assert.equal(json.ok, true, output());
    if (process.platform === 'win32') assert.match(output(), /does not answer, so its end is not watched/);
  });

  // A script that ends the launcher and returns once it is gone, for a gate or a hook that must end the caller itself.
  function callerKiller(fixture) {
    const killer = path.join(fixture.root, 'end-caller.mjs');
    fs.writeFileSync(killer, [
      'import fs from "node:fs";',
      `const pid = Number(fs.readFileSync(${JSON.stringify(path.join(fixture.root, 'launcher.pid'))}, "utf8"));`,
      'process.kill(pid, "SIGKILL");',
      'const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };',
      'for (let wait = 0; wait < 100 && alive(); wait++) await new Promise(resolve => setTimeout(resolve, 100));',
    ].join('\n'));
    return `node "${slash(killer)}"`;
  }

  // A post-merge hook that ends the launcher: it runs inside the merge into main.
  function endCallerInMerge(fixture) {
    const hook = path.join(fixture.main, '.git', 'hooks', 'post-merge');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, `#!/bin/sh\n${callerKiller(fixture)}\n`);
    fs.chmodSync(hook, 0o755);
  }

  // R4-SWRACE-01: a stopped task or a killed shell ends only the process it started
  fullTest('the caller ends while the gate runs: the gate tree is killed, nothing is merged or pushed', async () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const pidFile = path.join(fixture.root, 'gate.pid');
    const sleeper = path.join(fixture.root, 'sleeper.mjs');
    fs.writeFileSync(sleeper, `import fs from "node:fs";\nfs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetTimeout(() => {}, 8000);\n`);
    const gatePid = () => (fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, 'utf8')) : 0);
    const json = await landWithEndingCaller(fixture, ['--gate', `node "${slash(sleeper)}"`], async launcher => {
      await waitFor(() => gatePid() > 0, () => 'the gate to start');
      launcher.kill('SIGKILL');
    });
    assert.equal(json.failedStep, 'gate', JSON.stringify(json));
    assert.equal(json.gateExit, 129);
    assert.match(json.detail, /program that started this landing has ended/);
    assert.match(json.state, /main unchanged/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), mainBefore);
    assert.equal(fs.existsSync(fixture.worktree), true);
    await waitFor(() => !isAlive(gatePid()), () => 'the end of the gate');
  });

  fullTest('the caller ends right before the merge, the push or the post command: the landing stops there and says how far it got', async () => {
    const beforeMerge = makeFixture();
    const mainBefore = git(beforeMerge.main, 'rev-parse', 'HEAD');
    const unmerged = await landWithEndingCaller(beforeMerge, ['--gate', callerKiller(beforeMerge)]);
    assert.equal(unmerged.failedStep, 'merge', JSON.stringify(unmerged));
    assert.equal(unmerged.gateExit, 0);
    assert.match(unmerged.state, /main unchanged/);
    assert.equal(git(beforeMerge.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(beforeMerge.origin, 'rev-parse', 'main'), mainBefore);

    const beforePush = makeFixture();
    const originBefore = git(beforePush.origin, 'rev-parse', 'main');
    endCallerInMerge(beforePush);
    const unpushed = await landWithEndingCaller(beforePush, ['--gate', gatePass]);
    assert.equal(unpushed.failedStep, 'push', JSON.stringify(unpushed));
    assert.equal(unpushed.pushOk, null, 'no push was tried');
    assert.match(unpushed.state, /^merged locally, not pushed/);
    assert.ok(unpushed.state.includes(`reset --keep ${originBefore}`) && unpushed.state.includes(`push origin ${unpushed.mergeSha}:refs/heads/main`), unpushed.state);
    assert.equal(unpushed.mergeSha, git(beforePush.main, 'rev-parse', '--short', 'HEAD'));
    assert.equal(git(beforePush.origin, 'rev-parse', 'main'), originBefore);
    assert.equal(branchExists(beforePush.main, BRANCH), true);

    const beforePost = makeFixture();
    endCallerInMerge(beforePost);
    const noPost = await landWithEndingCaller(beforePost, ['--no-push', '--gate', gatePass, '--post', gatePass]);
    assert.equal(noPost.failedStep, 'post', JSON.stringify(noPost));
    assert.equal(noPost.postExit, null);
    assert.match(noPost.state, /^merged locally; the post command was not started/);
  });

  fullTest('a lock whose owner process is dead is taken over at once; one whose owner lives is kept even when old', () => {
    const fixture = makeFixture();
    const lockDir = path.join(fixture.main, '.git', 'land.lock');
    let deadPid = null;
    // a just-ended process's pid may be reused at once: spawn again while it is alive
    for (let attempt = 0; attempt < 3 && (deadPid === null || isAlive(Number(deadPid))); attempt++) {
      deadPid = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout;
    }
    assert.equal(isAlive(Number(deadPid)), false, 'the spawned pid must be dead for this test');
    const writeOwner = (pid, startedAt = new Date()) => fs.writeFileSync(path.join(lockDir, 'owner.json'), JSON.stringify({ pid, startedAt: startedAt.toISOString() }));

    fs.mkdirSync(lockDir);
    writeOwner(process.pid);
    const longAgo = new Date(Date.now() - 20 * 60 * 1000);
    fs.utimesSync(lockDir, longAgo, longAgo);
    const held = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '1500' } });
    assert.equal(held.status, FAILED_EXIT_CODE, JSON.stringify(held.json));
    assert.equal(held.json.failedStep, 'merge');
    assert.equal(fs.existsSync(lockDir), true, 'a lock with a live owner is left alone');

    writeOwner(Number(deadPid));
    const landed = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '5000' } });
    assert.equal(landed.status, 0, JSON.stringify(landed.json));
    assert.equal(fs.existsSync(lockDir), false);
  });

  fullTest('a lock whose owner pid is alive but started over 30 minutes ago (pid reuse) is taken over', () => {
    const fixture = makeFixture();
    const lockDir = path.join(fixture.main, '.git', 'land.lock');
    fs.mkdirSync(lockDir);
    const thirtyOneMinutesAgo = new Date(Date.now() - 31 * 60 * 1000);
    fs.writeFileSync(path.join(lockDir, 'owner.json'), JSON.stringify({ pid: process.pid, startedAt: thirtyOneMinutesAgo.toISOString() }));
    const landed = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '5000' } });
    assert.equal(landed.status, 0, JSON.stringify(landed.json));
    assert.equal(fs.existsSync(lockDir), false);
  });

  // Z10-09: a live pid that started at another time than the owner wrote down is a reused pid
  fullTest('a lock whose live owner pid started at another time than the owner recorded (pid reuse) is taken over; the refusal names owner and age', () => {
    const fixture = makeFixture();
    const lockDir = path.join(fixture.main, '.git', 'land.lock');
    fs.mkdirSync(lockDir);
    const ownerFile = path.join(lockDir, 'owner.json');
    const writeOwner = processStartedAt => fs.writeFileSync(ownerFile, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), processStartedAt }));
    // this test process lives; its real start time is about now minus its uptime
    writeOwner(Math.round(Date.now() - process.uptime() * 1000));
    const held = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '1500' } });
    assert.equal(held.status, FAILED_EXIT_CODE, JSON.stringify(held.json));
    assert.match(held.json.detail, new RegExp(`owner pid ${process.pid}, held for \\d+ min`));
    writeOwner(Date.now() - 60 * 60 * 1000);
    const landed = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: '5000' } });
    assert.equal(landed.status, 0, JSON.stringify(landed.json));
    assert.equal(fs.existsSync(lockDir), false);
  });

  fullTest('main checkout switched to another branch during the gate: nothing is merged into it', () => {
    const fixture = makeFixture();
    const switcher = path.join(fixture.root, 'switch-branch.mjs');
    fs.writeFileSync(switcher, [
      'import { spawnSync } from "node:child_process";',
      `const cwd = ${JSON.stringify(fixture.main)};`,
      'spawnSync("git", ["switch", "-q", "-c", "elsewhere"], { cwd });',
    ].join('\n'));
    const { status, json } = land(fixture, ['--gate', `node "${slash(switcher)}"`]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge');
    assert.match(json.detail, /switched to elsewhere/);
    assert.equal(git(fixture.main, 'rev-parse', '--abbrev-ref', 'HEAD'), 'elsewhere');
    assert.equal(git(fixture.main, 'rev-parse', 'elsewhere'), git(fixture.main, 'rev-parse', 'main'));
    assert.equal(branchExists(fixture.main, BRANCH), true);
  });

  fullTest('dirty main: refuses before anything runs', () => {
    const fixture = makeFixture();
    fs.writeFileSync(path.join(fixture.main, 'readme.txt'), 'uncommitted\n');
    const gateMarkerFile = path.join(fixture.root, 'gate.txt');
    const { status, json } = land(fixture, ['--gate', `node "${slash(gateMarker)}" "${slash(gateMarkerFile)}"`]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'checks');
    assert.match(json.detail, /uncommitted/);
    assert.match(json.state, /nothing changed/);
    assert.equal(fs.existsSync(gateMarkerFile), false);
    assert.equal(fs.readFileSync(path.join(fixture.main, 'readme.txt'), 'utf8'), 'uncommitted\n');
    assert.equal(fs.existsSync(fixture.worktree), true);
  });

  fullTest('branch not ahead of main: refuses', () => {
    const fixture = makeFixture();
    git(fixture.worktree, 'reset', '-q', '--hard', 'main');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'checks');
    assert.match(json.detail, /not ahead/);
    assert.equal(json.state, 'nothing changed');
    assert.equal(fs.existsSync(fixture.worktree), true);
  });

  // R4-G1SCLAND-09: a landing that is killed after its merge prints nothing
  fullTest('a branch that an ended run already merged: the state says whether the push is missing and lists what is left to do', () => {
    const fixture = makeFixture();
    const originBefore = git(fixture.origin, 'rev-parse', 'main');
    git(fixture.main, 'merge', '-q', '--no-ff', '-m', 'landed by the ended run', BRANCH);
    const merge = git(fixture.main, 'rev-parse', 'HEAD');
    const rerun = (...extraArgs) => {
      const { status, json } = land(fixture, ['--gate', gatePass, '--post', 'echo after', ...extraArgs]);
      assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
      assert.equal(json.failedStep, 'checks');
      assert.equal(json.gateExit, null);
      assert.match(json.detail, /not ahead/);
      assert.equal(json.mergeShaFull, merge);
      return json;
    };
    const push = `push origin ${git(fixture.main, 'rev-parse', '--short', 'HEAD')}:refs/heads/main`;
    const cleanUp = ['echo after', `worktree remove "${path.resolve(fixture.worktree)}"`, `branch -d ${BRANCH}`];
    const unpushed = rerun();
    assert.match(unpushed.state, /^merged locally, not pushed/);
    for (const command of [push, ...cleanUp]) assert.ok(unpushed.state.includes(command), `${command} is not in: ${unpushed.state}`);
    assert.equal('unpushedBefore' in unpushed, false);
    assert.match(rerun('--no-push').state, /^merged locally \(--no-push\)/);
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), originBefore, 'the rerun pushed nothing');

    git(fixture.main, 'push', '-q', 'origin', 'main');
    const pushed = rerun();
    assert.match(pushed.state, /^merged and pushed/);
    assert.equal(pushed.state.includes(push), false, pushed.state);
    for (const command of cleanUp) assert.ok(pushed.state.includes(command), `${command} is not in: ${pushed.state}`);

    git(fixture.main, 'remote', 'set-url', 'origin', path.join(fixture.root, 'gone.git'));
    const offline = rerun();
    assert.match(offline.state, /not known whether origin has it/);
    assert.ok(offline.state.includes(push), offline.state);
  });

  fullTest('a branch that an ended run merged while origin moved on: the state names the undo and the pull, no push by hand', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const other = otherClone(fixture);
    commitFile(other, 'elsewhere.txt', 'from another PC\n', 'elsewhere');
    git(other, 'push', '-q', 'origin', 'main');
    git(fixture.main, 'merge', '-q', '--no-ff', '-m', 'landed by the ended run', BRANCH);
    const { json } = land(fixture, ['--gate', gatePass]);
    assert.match(json.state, /^merged locally, not pushed/, JSON.stringify(json));
    assert.ok(json.state.includes(`reset --keep ${mainBefore}`) && json.state.includes('pull --ff-only origin main'), json.state);
    assert.equal(json.state.includes('push origin'), false, json.state);
  });

  fullTest('dirty worktree: refuses, the uncommitted file is kept', () => {
    const fixture = makeFixture();
    fs.writeFileSync(path.join(fixture.worktree, 'unsaved.txt'), 'mine\n');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'checks');
    assert.match(json.detail, /worktree/);
    assert.equal(fs.readFileSync(path.join(fixture.worktree, 'unsaved.txt'), 'utf8'), 'mine\n');
  });

  fullTest('status.showUntrackedFiles=no: an untracked worktree file still refuses at checks and is kept', () => {
    const fixture = makeFixture();
    git(fixture.main, 'config', 'status.showUntrackedFiles', 'no');
    fs.writeFileSync(path.join(fixture.worktree, 'needed.txt'), 'the gate needs me\n');
    const { status, json } = land(fixture, ['--no-push', '--gate', 'test -f needed.txt']);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'checks');
    assert.match(json.detail, /untracked/);
    assert.equal(fs.readFileSync(path.join(fixture.worktree, 'needed.txt'), 'utf8'), 'the gate needs me\n');
  });

  fullTest('a gate that leaves an untracked file in the worktree: nothing is merged, the file and worktree are kept', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--no-push', '--gate', 'echo out > left-by-gate.txt']);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'gate');
    assert.equal(json.gateExit, 0);
    assert.match(json.detail, /untracked/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(fs.existsSync(path.join(fixture.worktree, 'left-by-gate.txt')), true);
  });

  // R4-SCLAND-03: the last clean check ran before the lock wait, the push and --post, and the removal is forced
  fullTest('files saved or commits made in the worktree after the gate: landed, worktree and branches are kept, the detail names them', () => {
    const fixture = makeFixture();
    git(fixture.main, 'push', '-q', 'origin', BRANCH);
    const saved = path.join(fixture.worktree, 'saved late.txt');
    const { status, json } = land(fixture, ['--gate', gatePass, '--post', `echo work > '${slash(saved)}'`]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'cleanup');
    assert.equal(json.pushOk, true);
    assert.equal(json.postExit, 0);
    assert.equal(json.cleanupOk, false);
    assert.match(json.state, /landed and pushed, but cleanup is incomplete: worktree and branch kept/);
    assert.match(json.detail, /saved late\.txt/);
    assert.doesNotMatch(json.detail, /--force/);
    assert.equal(fs.readFileSync(saved, 'utf8').trim(), 'work');
    assert.equal(branchExists(fixture.main, BRANCH), true);
    assert.equal(remoteBranchExists(fixture.origin, BRANCH), true);

    const committed = makeFixture();
    const commit = land(committed, ['--gate', gatePass, '--no-push', '--post', `cd '${slash(committed.worktree)}' && echo more >> feature.txt && git commit -q -am late`]);
    assert.equal(commit.status, FAILED_EXIT_CODE, JSON.stringify(commit.json));
    assert.equal(commit.json.failedStep, 'cleanup');
    assert.match(commit.json.state, /landed locally \(--no-push\), but cleanup is incomplete/);
    assert.match(commit.json.detail, /feature moved after the gate \(gated [0-9a-f]{8}, now [0-9a-f]{8}\)/);
    assert.equal(fs.existsSync(committed.worktree), true);
    assert.equal(git(committed.main, 'log', '-1', '--format=%s', BRANCH), 'late');
  });

  fullTest('cwd inside the worktree: the script leaves it before removing it, so the folder is gone', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass], { cwd: fixture.worktree });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(fs.existsSync(fixture.worktree), false, 'worktree folder removed although the caller started inside it');
    assert.equal(git(fixture.main, 'worktree', 'list', '--porcelain').includes('wt'), false);
  });

  test('usage: missing --gate or --branch is exit 2 with one JSON line', () => {
    const result = spawnSync(process.execPath, [SCRIPT, '--repo', testDir], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, USAGE_EXIT_CODE);
    assert.equal(JSON.parse(result.stdout.trim()).ok, false);
  });

  // A gate script that changes the main checkout while the gate runs, as another session could.
  function mainMoverGate(fixture, name, body) {
    const script = path.join(fixture.root, name);
    fs.writeFileSync(script, `import fs from "node:fs";\nimport path from "node:path";\nconst main = ${JSON.stringify(fixture.main)};\n${body}\n`);
    return `node "${slash(script)}"`;
  }

  fullTest('origin branch with a commit that is not merged: the remote branch is kept and the problem is reported', () => {
    const fixture = makeFixture();
    git(fixture.main, 'push', '-q', 'origin', BRANCH);
    const other = path.join(fixture.root, 'other');
    git(fixture.root, 'clone', '-q', fixture.origin, other);
    git(other, 'config', 'user.name', 'Other');
    git(other, 'config', 'user.email', 'other@example.com');
    git(other, 'checkout', '-q', BRANCH);
    commitFile(other, 'extra.txt', 'pushed from elsewhere\n', 'extra work');
    git(other, 'push', '-q', 'origin', BRANCH);
    const extraSha = git(other, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'cleanup');
    assert.equal(json.cleanupOk, false);
    assert.match(json.detail, /not merged/);
    assert.equal(git(fixture.origin, 'rev-parse', BRANCH), extraSha, 'the extra commit is still on origin');
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.main, 'rev-parse', 'HEAD'));
  });

  // A preload that commits on main when land.mjs starts the git command with this argument: before it, after it or both.
  function commitOnMainAt(fixture, argument, ...when) {
    const preload = path.join(fixture.root, 'commit-on-main.cjs');
    fs.writeFileSync(preload, `
      const childProcess = require('node:child_process');
      const spawnSync = childProcess.spawnSync;
      let done = false;
      const commit = () => spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'someone else, untested'], { cwd: ${JSON.stringify(fixture.main)} });
      childProcess.spawnSync = (command, args, options) => {
        const hit = !done && command === 'git' && args.includes(${JSON.stringify(argument)});
        done ||= hit;
        if (hit && ${when.includes('before')}) commit();
        const run = spawnSync(command, args, options);
        if (hit && ${when.includes('after')}) commit();
        return run;
      };
      require('node:module').syncBuiltinESMExports();
    `);
    return { nodeArgs: ['--require', preload] };
  }

  // R4-SCLAND-07
  fullTest('a commit made on main between the merge and the push is not pushed: origin gets the merge the gate ran on', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass], commitOnMainAt(fixture, 'push', 'before'));
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(git(fixture.main, 'log', '-1', '--format=%s'), 'someone else, untested');
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.main, 'rev-parse', 'HEAD^1'));
    assert.equal(git(fixture.main, 'rev-parse', '--short', 'HEAD^1'), json.mergeSha);
  });

  // R4-SWRACE-04
  fullTest('a commit made on main just before the merge: the printed undo takes back only the merge, that commit stays', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass], commitOnMainAt(fixture, '--no-ff', 'before'));
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge');
    assert.match(json.state, /moved while merging/);
    const target = /reset --keep ([0-9a-f]{40}), then land again/.exec(json.state)?.[1];
    assert.ok(target, json.state);
    git(fixture.main, 'reset', '-q', '--keep', target);
    assert.equal(git(fixture.main, 'log', '-1', '--format=%s'), 'someone else, untested');
  });

  fullTest('commits made on main before and right after the merge: the state names the merge to revert, no reset', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass], commitOnMainAt(fixture, '--no-ff', 'before', 'after'));
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.ok(json.state.includes(`revert -m 1 ${git(fixture.main, 'rev-parse', 'HEAD^1')}`), json.state);
    assert.match(json.state, /newer commits on top/);
    assert.doesNotMatch(json.state, /reset --keep|land again/);
    assert.equal(json.mergeSha, git(fixture.main, 'rev-parse', '--short', 'HEAD^1'));
  });

  fullTest('a commit made on main right after the merge does not stop the landing and is not pushed', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', gatePass], commitOnMainAt(fixture, '--no-ff', 'after'));
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(git(fixture.origin, 'rev-parse', 'main'), git(fixture.main, 'rev-parse', 'HEAD^1'));
    assert.equal(json.mergeSha, git(fixture.main, 'rev-parse', '--short', 'HEAD^1'));
  });

  // R4-SCLAND-08
  fullTest('older commits of main that origin lacks are named in unpushedBefore; without any the field is absent', () => {
    const fixture = makeFixture();
    git(fixture.main, 'commit', '-q', '--allow-empty', '-m', 'local only, not to publish');
    const older = git(fixture.main, 'rev-parse', '--short', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.deepEqual(json.unpushedBefore, [`${older} local only, not to publish`]);

    const plain = land(makeFixture(), ['--gate', gatePass]);
    assert.equal(plain.status, 0, JSON.stringify(plain.json));
    assert.equal('unpushedBefore' in plain.json, false);
    assert.equal('warnings' in plain.json, false);
  });

  // R4-SCLAND-09
  fullTest('ignored files deleted with the worktree are named in warnings, folders a build makes again are not', () => {
    const fixture = makeFixture();
    commitFile(fixture.worktree, '.gitignore', '*.env\nnotes/\nnode_modules/\n', 'ignore list');
    for (const file of ['local.env', 'notes/idea.txt', 'node_modules/pkg/index.js', 'app/node_modules/pkg/index.js']) {
      fs.mkdirSync(path.dirname(path.join(fixture.worktree, file)), { recursive: true });
      fs.writeFileSync(path.join(fixture.worktree, file), 'x\n');
    }
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.deepEqual(json.warnings, ['deleted with the worktree, ignored by git and in no commit: local.env, notes/']);
  });

  // R4-SCLAND-04
  fullTest('a linked node_modules keeps its files when the worktree goes, and paths longer than 260 characters go with it', () => {
    const fixture = makeFixture();
    commitFile(fixture.worktree, '.gitignore', 'node_modules\n', 'ignore list');
    const packageFile = path.join(fixture.root, 'real', 'pkg', 'index.js');
    fs.mkdirSync(path.dirname(packageFile), { recursive: true });
    fs.writeFileSync(packageFile, 'x\n');
    const longFolder = path.join(fixture.worktree, 'node_modules', ...Array(8).fill('long-package-name'.repeat(3)));
    fs.mkdirSync(longFolder, { recursive: true });
    fs.writeFileSync(path.join(longFolder, 'index.js'), 'x\n');
    fs.mkdirSync(path.join(fixture.worktree, 'app'));
    fs.symlinkSync(path.join(fixture.root, 'real'), path.join(fixture.worktree, 'app', 'node_modules'), 'junction');
    // without the settings of this PC, which can hold core.longpaths=true
    const env = { GIT_CONFIG_GLOBAL: path.join(fixture.root, 'no-git-settings'), GIT_CONFIG_NOSYSTEM: '1' };
    const { status, json } = land(fixture, ['--gate', gatePass], { env });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(fs.existsSync(fixture.worktree), false);
    assert.equal(fs.readFileSync(packageFile, 'utf8'), 'x\n');
  });

  fullTest('a removal that fails after it emptied the worktree: the deleted ignored files are named, and those still there', () => {
    // like git when a program works in the folder: the content goes, the folder stays, the worktree is no longer known
    const landWithLeftovers = leftovers => {
      const fixture = makeFixture();
      commitFile(fixture.worktree, '.gitignore', '*.env\nnotes/\n', 'ignore list');
      fs.mkdirSync(path.join(fixture.worktree, 'notes', 'old'), { recursive: true });
      for (const file of ['local.env', 'my own.env', 'notes/old/idea.txt']) fs.writeFileSync(path.join(fixture.worktree, file), 'x\n');
      const preload = path.join(fixture.root, 'failing-removal.cjs');
      fs.writeFileSync(preload, `
        const childProcess = require('node:child_process');
        const fs = require('node:fs');
        const spawnSync = childProcess.spawnSync;
        childProcess.spawnSync = (command, args, options) => {
          const run = spawnSync(command, args, options);
          if (command !== 'git' || !args.join(' ').includes('worktree remove')) return run;
          fs.mkdirSync(${JSON.stringify(path.join(fixture.worktree, 'notes', 'old'))}, { recursive: true });
          for (const file of ${JSON.stringify(leftovers.map(file => path.join(fixture.worktree, file)))}) fs.writeFileSync(file, 'x');
          return { ...run, status: 255, stderr: 'error: failed to delete the folder: Permission denied' };
        };
        require('node:module').syncBuiltinESMExports();
      `);
      const { status, json } = land(fixture, ['--gate', gatePass], { nodeArgs: ['--require', preload] });
      assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
      assert.equal(json.failedStep, 'cleanup');
      assert.match(json.detail, /worktree remove failed .*not a working tree, delete the folder by hand/);
      return json.warnings;
    };
    assert.deepEqual(landWithLeftovers([]), ['deleted with the worktree, ignored by git and in no commit: local.env, my own.env, notes/']);
    const [deleted, left, ...rest] = landWithLeftovers(['notes/old/idea.txt']);
    assert.equal(deleted, 'deleted with the worktree, ignored by git and in no commit: local.env, my own.env');
    assert.match(left, /^still in .*: notes\/; save what is needed/);
    assert.deepEqual(rest, []);
  });

  // R4-SCLAND-10
  fullTest('a relative --repo lands with a full cleanup', () => {
    const fixture = makeFixture();
    const { status, json } = land({ ...fixture, main: 'main' }, ['--gate', gatePass], { cwd: fixture.root });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(fs.existsSync(fixture.worktree), false);
    assert.equal(branchExists(fixture.main, BRANCH), false);
  });

  // R4-SCLAND-12
  fullTest('--repo given through a directory link lands', () => {
    const fixture = makeFixture();
    const link = path.join(fixture.root, 'link');
    fs.symlinkSync(fixture.main, link, 'junction');
    const { status, json } = land({ ...fixture, main: link }, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
  });

  // R4-SCLAND-13
  fullTest('a rejected push with --push-helper: the commands to run by hand sign in as that user', () => {
    const fixture = makeFixture();
    const hook = path.join(fixture.origin, 'hooks', 'pre-receive');
    fs.writeFileSync(hook, '#!/bin/sh\nexit 1\n');
    fs.chmodSync(hook, 0o755);
    const { json } = land(fixture, ['--gate', gatePass, '--push-helper', 'gh:some-user']);
    assert.equal(json.failedStep, 'push', JSON.stringify(json));
    const byHand = [...json.state.matchAll(/git -C "[^"]+" -c 'credential\.helper=' -c 'credential\.helper=!f\(\)[^']+' (push origin \S+(?: feature)?) \(in Git Bash: it signs in as some-user\)/g)];
    assert.deepEqual(byHand.map(match => match[1]), [`push origin ${json.mergeSha}:refs/heads/main`, 'push origin --delete feature'], json.state);
  });

  // R4-SWRACE-05
  fullTest('a lock that a running merge_item.sh holds stops the landing; one of an ended or too old run does not', () => {
    const lockDir = fixture => path.join(fixture.main, '.git', 'merge_item.lock');
    const landWithOwner = (owner, waitMs) => {
      const fixture = makeFixture();
      fs.mkdirSync(lockDir(fixture));
      fs.writeFileSync(path.join(lockDir(fixture), 'owner'), `${owner}\n`);
      const run = land(fixture, ['--gate', gatePass, '--no-push'], { env: { LAND_LOCK_WAIT_MS: waitMs } });
      assert.equal(fs.existsSync(lockDir(fixture)), true, 'the lock of merge_item.sh is left alone');
      assert.equal(fs.existsSync(path.join(fixture.main, '.git', 'land.lock')), false, 'the own lock is given back');
      return run;
    };
    const now = Math.floor(Date.now() / 1000);
    const dead = spawnSync(process.execPath, ['-e', '']).pid;
    // the bash pid comes first and means nothing here; an older merge_item.sh wrote no third number
    for (const owner of [`${dead} ${now} ${process.pid}`, `${dead} ${now}`]) {
      const held = landWithOwner(owner, '1500');
      assert.equal(held.status, FAILED_EXIT_CODE, JSON.stringify(held.json));
      assert.equal(held.json.failedStep, 'merge');
      assert.match(held.json.detail, /merge_item\.sh holds its lock/);
    }
    for (const owner of [`${process.pid} ${now} ${dead}`, `${process.pid} ${now - 700} ${process.pid}`]) {
      const landed = landWithOwner(owner, '20000');
      assert.equal(landed.status, 0, JSON.stringify(landed.json));
    }
  });

  // R4-SWRACE-06
  fullTest('a landing whose gate fails leaves the index of the main checkout alone (GIT_OPTIONAL_LOCKS=0)', () => {
    const fixture = makeFixture();
    const indexFile = path.join(fixture.main, '.git', 'index');
    const later = new Date(Date.now() + 5000);
    fs.utimesSync(path.join(fixture.main, 'readme.txt'), later, later);
    const before = fs.readFileSync(indexFile);
    assert.equal(land(fixture, ['--gate', gateFail]).json.failedStep, 'gate');
    assert.deepEqual(fs.readFileSync(indexFile), before, 'the checks rewrote the index');
    git(fixture.main, 'status', '--porcelain');
    assert.notDeepEqual(fs.readFileSync(indexFile), before, 'sanity: a plain git status refreshes the index here');
  });

  // R4-SCLAND-11
  fullTest('a locked worktree: refused at checks with the reason and the unlock command, nothing is merged', () => {
    const fixture = makeFixture();
    git(fixture.main, 'worktree', 'lock', '--reason', 'agent at work', fixture.worktree);
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const locked = land(fixture, ['--gate', gatePass]);
    assert.equal(locked.status, FAILED_EXIT_CODE, JSON.stringify(locked.json));
    assert.equal(locked.json.failedStep, 'checks');
    assert.match(locked.json.detail, /is locked \(agent at work\).*worktree unlock/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    git(fixture.main, 'worktree', 'unlock', fixture.worktree);
    git(fixture.main, 'worktree', 'lock', fixture.worktree);
    assert.match(land(fixture, ['--gate', gatePass]).json.detail, /is locked \(no reason given\)/);
  });

  fullTest('a passing gate that prints 2 MB is not reported as a failure', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, ['--gate', `node -e "process.stdout.write('x'.repeat(2 * 1024 * 1024))"`]);
    assert.equal(status, 0, JSON.stringify(json).slice(0, 500));
    assert.equal(json.gateExit, 0);
  });

  fullTest('gate and post run through bash: $HOME, ~ and single quotes work', () => {
    const fixture = makeFixture();
    const { status, json } = land(fixture, [
      '--gate', `[ -n "$HOME" ] && [ -d ~ ] && [ 'a b' = "a b" ]`,
      '--post', String.raw`[ $(printf %s 'a\\b' | wc -c) = 4 ]`,
    ]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.gateExit, 0);
    assert.equal(json.postExit, 0);
  });

  fullTest('an unexpected error after the gate becomes a JSON line with failedStep internal, not a stack trace', () => {
    const fixture = makeFixture();
    // a full disk when the merge lock folder is created, right after the gate
    const fullDisk = path.join(fixture.root, 'full-disk.cjs');
    fs.writeFileSync(fullDisk, [
      'const fs = require("node:fs");',
      'const mkdirSync = fs.mkdirSync;',
      'fs.mkdirSync = (target, ...rest) => {',
      '  if (String(target).endsWith("land.lock")) throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });',
      '  return mkdirSync(target, ...rest);',
      '};',
    ].join('\n'));
    const { status, json } = land(fixture, ['--gate', gatePass], { nodeArgs: ['--require', fullDisk] });
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.ok, false);
    assert.equal(json.failedStep, 'internal');
    assert.equal(typeof json.detail, 'string');
    assert.match(json.state, /main unchanged/);
  });

  fullTest('main gets an uncommitted change during the gate: the state keeps saying the branch has main merged in', () => {
    const fixture = makeFixture();
    const gate = mainMoverGate(fixture, 'dirty-main.mjs', 'fs.writeFileSync(path.join(main, "readme.txt"), "dirty\\n");');
    const { status, json } = land(fixture, ['--gate', gate]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'merge');
    assert.match(json.state, /has main merged in/);
  });

  fullTest('a merge that fails inside main (untracked file in the way) leaves main clean and unchanged', () => {
    const fixture = makeFixture();
    const gate = mainMoverGate(fixture, 'block-merge.mjs', 'fs.writeFileSync(path.join(main, "feature.txt"), "in the way\\n");');
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gate]);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.failedStep, 'merge');
    assert.match(json.state, /main unchanged/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.main, 'status', '--porcelain', '--untracked-files=no'), '');
    assert.equal(fs.readFileSync(path.join(fixture.main, 'feature.txt'), 'utf8'), 'in the way\n');
  });

  fullTest('--repo in another letter case lands on Windows (paths compare case-insensitively there)', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
    const fixture = makeFixture();
    const shouted = { ...fixture, main: fixture.main.toUpperCase() };
    const { status, json } = land(shouted, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
  });

  fullTest('a native parent (cmd) whose cwd is inside the worktree: the failed removal is reported with the command to run, no crash', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
    const fixture = makeFixture();
    const run = spawnSync('cmd.exe', ['/d', '/c', 'node', SCRIPT, '--repo', fixture.main, '--branch', BRANCH, '--gate', 'true', '--no-push'], {
      cwd: fixture.worktree, encoding: 'utf8', timeout: RUN_TIMEOUT_MS,
    });
    const json = JSON.parse(run.stdout.trim().split(/\r?\n/).filter(Boolean).pop());
    assert.equal(run.status, FAILED_EXIT_CODE, run.stdout + run.stderr);
    assert.equal(json.failedStep, 'cleanup');
    assert.equal(json.cleanupOk, false);
    assert.match(json.state, /landed locally/);
    assert.doesNotMatch(json.state, /pushed/);
    assert.match(json.detail, /worktree remove --force/);
    assert.ok(json.mergeSha);
  });

  fullTest('the gh credential helper, run through git credential fill with a fake gh, hands out the token', async () => {
    const { buildHelperArgs } = await import(pathToFileURL(SCRIPT).href);
    const fakeBin = path.join(testDir, 'fake-gh-bin');
    fs.mkdirSync(fakeBin, { recursive: true });
    fs.writeFileSync(path.join(fakeBin, 'gh'), '#!/bin/sh\necho FAKE-TOKEN\n');
    fs.chmodSync(path.join(fakeBin, 'gh'), 0o755);
    const run = spawnSync('git', [...buildHelperArgs('gh:some-user'), 'credential', 'fill'], {
      input: 'protocol=https\nhost=example.com\n\n',
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH}`, GIT_TERMINAL_PROMPT: '0' },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^username=some-user$/m);
    assert.match(run.stdout, /^password=FAKE-TOKEN$/m);
  });

  // A second clone of the fixture's origin that can push to it, as another PC would.
  function otherClone(fixture) {
    const other = path.join(fixture.root, 'other');
    git(fixture.root, 'clone', '-q', fixture.origin, other);
    git(other, 'config', 'user.name', 'Other');
    git(other, 'config', 'user.email', 'other@example.com');
    return other;
  }

  // R234-01
  fullTest('origin has a commit the local main lacks: refused at checks before the gate runs, with the pull command', () => {
    const fixture = makeFixture();
    const other = otherClone(fixture);
    commitFile(other, 'elsewhere.txt', 'from another PC\n', 'elsewhere');
    git(other, 'push', '-q', 'origin', 'main');
    const gateMarkerFile = path.join(fixture.root, 'gate.txt');
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', `node "${slash(gateMarker)}" "${slash(gateMarkerFile)}"`]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'checks');
    assert.equal(json.gateExit, null);
    assert.match(json.state, /nothing changed/);
    assert.ok(json.detail.includes('pull --ff-only origin main'), json.detail);
    assert.equal(fs.existsSync(gateMarkerFile), false);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
  });

  // R234-01
  fullTest('origin moved during the gate: the rejected push names the undo (reset --keep, ff-only pull, land again), not a push by hand', () => {
    const fixture = makeFixture();
    const other = otherClone(fixture);
    const mover = path.join(fixture.root, 'move-origin.mjs');
    fs.writeFileSync(mover, [
      'import { spawnSync } from "node:child_process";',
      `const cwd = ${JSON.stringify(other)};`,
      'const run = (...args) => spawnSync("git", args, { cwd });',
      'run("commit", "-q", "--allow-empty", "-m", "pushed during the gate");',
      'run("push", "-q", "origin", "main");',
    ].join('\n'));
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', `node "${slash(mover)}"`]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'push');
    assert.equal(json.pushOk, false);
    assert.ok(json.state.includes(`reset --keep ${mainBefore}`), json.state);
    assert.ok(json.state.includes('pull --ff-only origin main'), json.state);
    assert.equal(json.state.includes('run by hand'), false, json.state);
  });

  // the hook's stdout is the push's stdout, ahead of the porcelain lines
  fullTest('origin moved during the gate: a pre-push hook line that starts with ! is not taken for the refusal', () => {
    const fixture = makeFixture();
    const other = otherClone(fixture);
    git(other, 'commit', '-q', '--allow-empty', '-m', 'pushed during the gate');
    fs.writeFileSync(path.join(fixture.main, '.git', 'hooks', 'pre-push'), '#!/bin/sh\necho "! some note"\n', { mode: 0o755 });
    const { json } = land(fixture, ['--gate', `git -C "${slash(other)}" push -q origin main`]);
    assert.equal(json.failedStep, 'push', JSON.stringify(json));
    assert.ok(json.state.includes('pull --ff-only origin main'), json.state);
    assert.match(json.detail, /\[rejected\]/);
  });

  // R4-G1SCLAND-12
  fullTest('git messages in another language: an empty origin gets main, and a push refused because origin moved names the undo', () => {
    // git with translated messages: what it says on stderr is another text, its exit code and porcelain output are the same
    const translated = fixture => {
      const preload = path.join(fixture.root, 'translated.cjs');
      fs.writeFileSync(preload, `
        const childProcess = require('node:child_process');
        const spawnSync = childProcess.spawnSync;
        childProcess.spawnSync = (command, args, options) => {
          const run = spawnSync(command, args, options);
          return command === 'git' && run.stderr ? { ...run, stderr: 'Schwerwiegend: Meldung in einer anderen Sprache' } : run;
        };
        require('node:module').syncBuiltinESMExports();
      `);
      return { nodeArgs: ['--require', preload] };
    };
    const empty = makeFixture();
    git(empty.origin, 'update-ref', '-d', 'refs/heads/main');
    const first = land(empty, ['--gate', gatePass], translated(empty));
    assert.equal(first.status, 0, JSON.stringify(first.json));
    assert.equal(git(empty.origin, 'rev-parse', 'main'), git(empty.main, 'rev-parse', 'HEAD'));

    const moved = makeFixture();
    const other = otherClone(moved);
    git(other, 'commit', '-q', '--allow-empty', '-m', 'pushed during the gate');
    const mainBefore = git(moved.main, 'rev-parse', 'HEAD');
    const { json } = land(moved, ['--gate', `git -C "${slash(other)}" push -q origin main`], translated(moved));
    assert.equal(json.failedStep, 'push', JSON.stringify(json));
    assert.ok(json.state.includes(`reset --keep ${mainBefore}`) && json.state.includes('pull --ff-only origin main'), json.state);
    assert.match(json.detail, /\[rejected\]/);
  });

  // R4-G1SCLAND-11
  fullTest('merge.ff=only in the git settings does not keep a moved main from being merged into the branch', () => {
    const fixture = makeFixture();
    git(fixture.main, 'config', 'merge.ff', 'only');
    commitFile(fixture.main, 'main.txt', 'main moved\n', 'main moves on');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(fs.existsSync(path.join(fixture.main, 'feature.txt')), true);
  });

  // R234-02
  fullTest('a gate that exits 0 and leaves a background program holding its pipes ends with the shell, not after the timeout', () => {
    const fixture = makeFixture();
    const startedAt = Date.now();
    // The background program runs far longer than a landing takes even on a loaded PC, so the check does not hang on
    // the PC's speed: a landing that waited for it would take at least BACKGROUND_SECONDS.
    const BACKGROUND_SECONDS = 60;
    const { status, json } = land(fixture, ['--no-push', '--gate', `bash -c "sleep ${BACKGROUND_SECONDS} & true"`, '--timeout', '0.2']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.gateExit, 0);
    assert.ok(Date.now() - startedAt < (BACKGROUND_SECONDS / 2) * 1000, 'the landing waited for the background program');
  });

  // R234-04
  fullTest('a merge whose diffstat is over 1 MiB (thousands of files) still lands', () => {
    const fixture = makeFixture();
    const bulkDir = path.join(fixture.worktree, 'bulk');
    fs.mkdirSync(bulkDir);
    for (let number = 0; number < 6000; number++) {
      fs.writeFileSync(path.join(bulkDir, `${'long-generated-file-name-'.repeat(4)}${number}.txt`), 'x\n');
    }
    git(fixture.worktree, 'add', '-A');
    git(fixture.worktree, 'commit', '-q', '-m', 'thousands of files');
    const { status, json } = land(fixture, ['--gate', gatePass, '--no-push']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(fs.readdirSync(path.join(fixture.main, 'bulk')).length, 6000);
  });

  // R234-05, R234-09
  fullTest('an append-only conflict in a non-ASCII file name lands, with main\'s earlier line first', () => {
    const fixture = makeFixture();
    const name = 'Σημειώσεις-é.md';
    commitFile(fixture.main, name, 'one\n', 'add the notes');
    git(fixture.worktree, 'merge', '-q', '--no-edit', 'main');
    commitFile(fixture.main, name, 'one\nA-01 from main\n', 'main appends');
    commitFile(fixture.worktree, name, 'one\nA-02 from branch\n', 'branch appends');
    const { status, json } = land(fixture, ['--gate', gatePass, '--no-push']);
    assert.equal(status, 0, JSON.stringify(json));
    const text = fs.readFileSync(path.join(fixture.main, name), 'utf8');
    assert.ok(text.indexOf('A-01 from main') > 0 && text.indexOf('A-01 from main') < text.indexOf('A-02 from branch'), text);
  });

  // R234-06
  fullTest('a branch with an upstream that is behind it is still deleted after landing (merged into main is what counts)', () => {
    const fixture = makeFixture();
    git(fixture.worktree, 'push', '-q', '-u', 'origin', BRANCH);
    commitFile(fixture.worktree, 'later.txt', 'after the push\n', 'fix commit after the review push');
    const { status, json } = land(fixture, ['--gate', gatePass, '--no-push']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.cleanupOk, true);
    assert.equal(branchExists(fixture.main, BRANCH), false);
  });

  // R234-07
  fullTest('refusals for a main checkout on another branch and a branch without a worktree name the command to run', () => {
    const fixture = makeFixture();
    git(fixture.main, 'switch', '-q', '-c', 'elsewhere');
    const switched = land(fixture, ['--gate', gatePass]);
    assert.equal(switched.json.failedStep, 'checks');
    assert.ok(switched.json.detail.includes('switch main'), switched.json.detail);
    git(fixture.main, 'switch', '-q', 'main');
    git(fixture.main, 'worktree', 'remove', '--force', fixture.worktree);
    const noWorktree = land(fixture, ['--gate', gatePass]);
    assert.equal(noWorktree.json.failedStep, 'checks');
    assert.ok(noWorktree.json.detail.includes(`worktree add`), noWorktree.json.detail);
  });

  // R4-G1SCLAND-02: two whole files with one name are not two additions to one file
  fullTest('a file that is new on both sides with different content stops the landing: both sides stay as they were', () => {
    const fixture = makeFixture();
    commitFile(fixture.main, 'settings.json', '{\n  "from": "main"\n}\n', 'main adds the settings');
    commitFile(fixture.worktree, 'settings.json', '{\n  "from": "branch"\n}\n', 'branch adds the settings');
    // an append-only conflict beside it does not hide the new file
    commitFile(fixture.main, 'readme.txt', 'one\nfrom main\n', 'main appends');
    commitFile(fixture.worktree, 'readme.txt', 'one\nfrom branch\n', 'branch appends');
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    const branchBefore = git(fixture.worktree, 'rev-parse', 'HEAD');
    const { status, json } = land(fixture, ['--gate', gatePass, '--no-push']);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge-main');
    assert.equal(json.gateExit, null);
    assert.match(json.detail, /conflict in settings\.json: new in both feature and main/);
    assert.match(json.state, /merge aborted/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
    assert.equal(git(fixture.worktree, 'rev-parse', 'HEAD'), branchBefore);
    assert.equal(git(fixture.worktree, 'status', '--porcelain'), '');
  });

  fullTest('a file added to a folder that main renamed is not called new on both sides', () => {
    const fixture = makeFixture();
    fs.mkdirSync(path.join(fixture.main, 'old'));
    commitFile(fixture.main, 'old/kept.txt', 'kept\n', 'main adds a folder');
    git(fixture.worktree, 'merge', '-q', '--no-edit', 'main');
    git(fixture.main, 'mv', 'old', 'new');
    git(fixture.main, 'commit', '-q', '-m', 'main renames the folder');
    commitFile(fixture.worktree, 'old/added.txt', 'added\n', 'branch adds a file to the old folder');
    const branchBefore = git(fixture.worktree, 'rev-parse', 'HEAD');
    const { json } = land(fixture, ['--gate', gatePass, '--no-push']);
    assert.equal(json.failedStep, 'merge-main');
    assert.match(json.detail, /conflict in new\/added\.txt; merge-keep-both refused/);
    assert.match(json.state, /merge aborted/);
    assert.equal(git(fixture.worktree, 'rev-parse', 'HEAD'), branchBefore);
    assert.equal(git(fixture.worktree, 'status', '--porcelain'), '');
  });

  // R234-10
  fullTest('a refused conflict names merge-keep-both as the refuser and lists its own refusals, not "all are not append-only"', () => {
    const fixture = makeFixture();
    commitFile(fixture.main, 'readme.txt', 'main edit\n', 'main edits line one');
    commitFile(fixture.worktree, 'readme.txt', 'branch edit\n', 'branch edits line one');
    const { json } = land(fixture, ['--gate', gatePass]);
    assert.equal(json.failedStep, 'merge-main');
    assert.ok(json.detail.includes('merge-keep-both refused'), json.detail);
    assert.equal(json.detail.includes('is not append-only: merge-keep-both'), false, json.detail);
  });

  // ---- audit 4: the abort paths, a base that moves during the merge, the lock and the push time limit ----

  // A preload that runs `code` (with real, args, options) before each git call of land.mjs.
  function gitPreload(fixture, code) {
    const file = path.join(fixture.root, 'preload.mjs');
    fs.writeFileSync(file, [
      'import childProcess from "node:child_process";',
      'import fs from "node:fs";',
      'import { syncBuiltinESMExports } from "node:module";',
      'const real = childProcess.spawnSync;',
      'childProcess.spawnSync = (command, args, options) => {',
      code,
      '  return real(command, args, options);',
      '};',
      'syncBuiltinESMExports();',
    ].join('\n'));
    return ['--import', pathToFileURL(file).href];
  }

  const isBaseMerge = 'args?.includes("--no-ff") && args.includes("--no-stat")';

  function writeHook(repo, name, body) {
    fs.writeFileSync(path.join(repo, '.git', 'hooks', name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  }

  function hasUnfinishedMerge(worktree) {
    return spawnSync('git', ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], { cwd: worktree }).status === 0;
  }

  for (const [hook, subject, content] of [
    ['pre-merge-commit', 'a merge of main that git refuses without a conflict', 'from main\n'],
    ['pre-commit', 'a resolved merge of main that cannot be committed', 'one\nfrom main\n'],
  ]) {
    fullTest(`${subject} is aborted and leaves no unfinished merge`, () => {
      const fixture = makeFixture();
      const isConflict = hook === 'pre-commit';
      commitFile(fixture.main, isConflict ? 'readme.txt' : 'other.txt', content, 'main moves');
      if (isConflict) commitFile(fixture.worktree, 'readme.txt', 'one\nfrom branch\n', 'branch appends');
      writeHook(fixture.main, hook, 'exit 1');
      const { status, json } = land(fixture, ['--gate', gatePass]);
      assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
      assert.equal(json.failedStep, 'merge-main');
      assert.equal(hasUnfinishedMerge(fixture.worktree), false);
    });
  }

  fullTest('a repo without the remote stops before anything is changed', () => {
    const fixture = makeFixture();
    git(fixture.main, 'remote', 'remove', 'origin');
    const { status, json } = land(fixture, ['--gate', gatePass]);
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'checks');
    assert.equal(json.state, 'nothing changed');
  });

  fullTest('a commit that reaches main during the merge stops the landing with the way to undo it', () => {
    const fixture = makeFixture();
    const nodeArgs = gitPreload(fixture, `if (${isBaseMerge}) real("git", ["commit", "-q", "--allow-empty", "-m", "meanwhile"], options);`);
    const { status, json } = land(fixture, ['--gate', gatePass], { nodeArgs });
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.match(json.state, /moved while merging: it now holds the merge/);
    assert.equal(json.pushOk, null);
  });

  fullTest('a git status that fails under the lock stops the landing', () => {
    const fixture = makeFixture();
    const mainBefore = git(fixture.main, 'rev-parse', 'HEAD');
    // only from the lock on: its folder is found with --git-common-dir
    const nodeArgs = gitPreload(fixture, 'if (args?.includes("--git-common-dir")) globalThis.isLocking = true;\n'
      + 'if (globalThis.isLocking && args?.[0] === "status" && args.includes("--untracked-files=no")) return { status: 128, stdout: "", stderr: "fatal: broken index" };');
    const { status, json } = land(fixture, ['--gate', gatePass], { nodeArgs });
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.failedStep, 'merge');
    assert.match(json.detail, /broken index/);
    assert.equal(git(fixture.main, 'rev-parse', 'HEAD'), mainBefore);
  });

  fullTest('a lock that another landing has taken over is not removed', () => {
    const fixture = makeFixture();
    const ownerFile = path.join(fixture.main, '.git', 'land.lock', 'owner.json');
    const owner = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() });
    const nodeArgs = gitPreload(fixture, `if (${isBaseMerge}) fs.writeFileSync(${JSON.stringify(ownerFile)}, ${JSON.stringify(owner)});`);
    const { status, json } = land(fixture, ['--gate', gatePass, '--no-push'], { nodeArgs });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(fs.readFileSync(ownerFile, 'utf8'), owner);
  });

  fullTest('a push that does not answer in time is unknown, not refused, and no undo is advised', async () => {
    const fixture = makeFixture();
    fs.writeFileSync(path.join(fixture.origin, 'hooks', 'pre-receive'), '#!/bin/sh\nsleep 6\n', { mode: 0o755 });
    const { status, json } = land(fixture, ['--gate', gatePass], { env: { LAND_PUSH_TIMEOUT_MS: '3000' } });
    assert.equal(status, FAILED_EXIT_CODE, JSON.stringify(json));
    assert.equal(json.pushOk, 'unknown');
    assert.match(json.state, /do not undo/);
    assert.doesNotMatch(json.state, /reset --/);
    // the hook still runs: let it end before the folder is removed
    await new Promise(resolve => setTimeout(resolve, 5000));
  });
});
