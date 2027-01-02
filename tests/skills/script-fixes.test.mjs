// Checks the helper scripts remove-folder.mjs (links it cannot unlink, repos it refuses), edit-keep-eol.mjs, safe_edit.py (BOM, temp file),
// merge_item.sh (lock inside the git dir, no-ff parent), leftovers.mjs (failed git status) and par_run.sh (stale lock
// follows RUN_TIMEOUT) in a scratch folder. Tests that need python or a POSIX bash skip with a reason when it is missing.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SKILLS_DIR = path.join(target.treeDir, 'skills');
  const REMOVE_FOLDER = path.join(SKILLS_DIR, 'windows-dev-env', 'scripts', 'remove-folder.mjs');
  const EDIT_KEEP_EOL = path.join(SKILLS_DIR, 'windows-dev-env', 'scripts', 'edit-keep-eol.mjs');
  const SAFE_EDIT = path.join(SKILLS_DIR, 'windows-agent-traps', 'scripts', 'safe_edit.py');
  const MERGE_ITEM = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'merge_item.sh');
  const PAR_RUN = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'par_run.sh');
  const LEFTOVERS = path.join(SKILLS_DIR, 'session-closeout', 'scripts', 'leftovers.mjs');
  const RUN_TIMEOUT_MS = 60000;
  const POLL_MS = 100;
  const STALE_LOCK_AGE_SECONDS = 200;
  // The run's own limit: a slow Git Bash start (several seconds under AV and load) must still fit inside it. The stale
  // lock age below stays far past this limit plus par_run.sh's 70 s margin.
  const SHORT_RUN_TIMEOUT_SECONDS = 15;

  let testDir;
  let gitEnvironment;
  let bash;
  let python;

  const forwardSlashes = text => text.replace(/\\/g, '/');

  function findBash() {
    if (process.platform !== 'win32') return 'bash';
    const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
    if (!execPath) return null;
    const candidate = path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe');
    return fs.existsSync(candidate) ? candidate : null;
  }

  function findPython() {
    return ['python', 'python3'].find(candidate => spawnSync(candidate, ['-I', '-B', '-c', 'pass'], { timeout: RUN_TIMEOUT_MS }).status === 0);
  }

  // Found while the tests are defined, not in before(): each test's skip option reads it then.
  bash = findBash();
  python = findPython();
  const noBash = () => (bash ? false : 'Git Bash was not found next to git');
  const noPython = () => (python ? false : 'python was not found');

  before(() => {
    testDir = path.join(SCRATCH_BASE, `fixes-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
    const globalConfig = path.join(testDir, 'gitconfig');
    fs.writeFileSync(globalConfig, '');
    gitEnvironment = {
      ...process.env,
      GIT_CONFIG_GLOBAL: globalConfig,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com',
    };
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function makeFolder(name) {
    const folder = path.join(testDir, name);
    fs.mkdirSync(folder, { recursive: true });
    return folder;
  }

  function git(directory, ...args) {
    const result = spawnSync('git', ['-C', directory, ...args], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
    return result.stdout.trim();
  }

  function makeRepo(name) {
    const repo = makeFolder(name);
    git(repo, 'init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(repo, 'base.txt'), 'base\n');
    git(repo, 'add', 'base.txt');
    git(repo, 'commit', '-q', '-m', 'base');
    return repo;
  }

  // A directory link (a junction on Windows, needing no admin rights).
  function makeLink(target, link) {
    fs.symlinkSync(target, link, 'junction');
  }

  function dropLink(link) {
    try { fs.unlinkSync(link); } catch { try { fs.rmdirSync(link); } catch { /* already gone */ } }
  }

  // ---- remove-folder.mjs ----

  function runRemoveFolder(folder, preload, { extra = [], temp, home, cwd = testDir, env: changes = {} } = {}) {
    const preloadArguments = preload ? ['--import', pathToFileURL(preload).href] : [];
    const env = { ...process.env, ...(temp && { TEMP: temp, TMP: temp, TMPDIR: temp }), ...(home && { HOME: home, USERPROFILE: home }), ...changes };
    const result = spawnSync(process.execPath, [...preloadArguments, REMOVE_FOLDER, '--path', folder, ...extra], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, cwd, env });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  test('remove-folder.mjs deletes a folder holding a link and leaves the link target alone', () => {
    const target = makeFolder('rf-target-ok');
    fs.writeFileSync(path.join(target, 'keep.txt'), 'keep');
    const folder = makeFolder('rf-ok');
    fs.writeFileSync(path.join(folder, 'own.txt'), 'own');
    makeLink(target, path.join(folder, 'link-to-target'));
    const result = runRemoveFolder(folder);
    assert.equal(result.code, 0, result.output);
    assert.ok(!fs.existsSync(folder), 'the folder is still there');
    assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'keep');
  });

  test('remove-folder.mjs fails and deletes nothing when a link cannot be unlinked (no mirror over its target)', () => {
    const target = makeFolder('rf-target-stuck');
    fs.writeFileSync(path.join(target, 'keep.txt'), 'keep');
    const folder = makeFolder('rf-stuck');
    fs.writeFileSync(path.join(folder, 'own.txt'), 'own');
    const link = path.join(folder, 'stuck-link');
    makeLink(target, link);
    // The preload makes unlink and rmdir of that one link fail, as a locked junction would.
    const preload = path.join(testDir, 'fail-unlink.mjs');
    fs.writeFileSync(preload, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const realUnlink = fs.unlinkSync;
const realRmdir = fs.rmdirSync;
const guard = real => path => { if (String(path).endsWith('stuck-link')) throw new Error('EPERM injected'); return real(path); };
fs.unlinkSync = guard(realUnlink);
fs.rmdirSync = guard(realRmdir);
syncBuiltinESMExports();
`);
    try {
      const result = runRemoveFolder(folder, preload);
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, /could not check or unlink: .*stuck-link/);
      assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'keep', 'the link target lost its files');
      assert.ok(fs.existsSync(path.join(folder, 'own.txt')), 'the folder was emptied anyway');
    } finally {
      dropLink(link);
    }
  });

  test('remove-folder.mjs says locked, not gone, for a folder it cannot look up', () => {
    const folder = makeFolder('rf-denied');
    const preload = path.join(testDir, 'fail-lstat.mjs');
    fs.writeFileSync(preload, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const realLstat = fs.lstatSync;
fs.lstatSync = (path, options) => { if (String(path).endsWith('rf-denied')) throw Object.assign(new Error('EPERM injected'), { code: 'EPERM' }); return realLstat(path, options); };
syncBuiltinESMExports();
`);
    const result = runRemoveFolder(folder, preload);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /^locked +.*rf-denied \(could not look it up: EPERM\)/);
    assert.ok(fs.existsSync(folder));
    const missing = runRemoveFolder(path.join(testDir, 'rf-never-there'));
    assert.equal(missing.code, 0, missing.output);
    assert.match(missing.output, /^gone /);
  });

  test('remove-folder.mjs unlinks a link in a nested folder and deletes the rest of a deep folder', () => {
    const target = makeFolder('rf-target-nested');
    fs.writeFileSync(path.join(target, 'keep.txt'), 'keep');
    const folder = makeFolder('rf-nested');
    fs.mkdirSync(path.join(folder, 'a', 'b'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'a', 'b', 'file.txt'), 'x');
    makeLink(target, path.join(folder, 'a', 'b', 'nested-link'));
    const result = runRemoveFolder(folder);
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /1 link\(s\) unlinked first/);
    assert.ok(!fs.existsSync(folder), 'the folder is still there');
    assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'keep', 'the link target lost its files');
  });

  // Repos below the folder. The scratch folder can lie in the real temp folder, where clones may go, so these runs get
  // a temp folder of their own.
  test('remove-folder.mjs refuses a folder that holds repos, before it unlinks anything, and names them', () => {
    const temp = makeFolder('rf-temp');
    const target = makeFolder('rf-target-repos');
    const work = makeFolder('rf-work');
    const repo = makeRepo(path.join('rf-work', 'group', 'repo'));
    git(work, 'clone', '-q', '--bare', repo, path.join(work, 'mirror'));
    const link = path.join(work, 'a-link');
    makeLink(target, link);
    const result = runRemoveFolder(work, undefined, { temp });
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /^refused .*holds 2 git repositories/m);
    assert.ok(result.output.includes(repo), result.output);
    assert.ok(result.output.includes(path.join(work, 'mirror')), result.output);
    assert.match(result.output, /--allow-repos/);
    assert.ok(fs.existsSync(path.join(repo, '.git', 'HEAD')) && fs.existsSync(path.join(repo, 'base.txt')), 'the repo lost files');
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'a refused run unlinked a link');
    const allowed = runRemoveFolder(work, undefined, { temp, extra: ['--allow-repos'] });
    assert.equal(allowed.code, 0, allowed.output);
    assert.ok(!fs.existsSync(work), 'the folder is still there');
    assert.ok(fs.existsSync(target), 'the link target is gone');
  });

  test('remove-folder.mjs refuses a repo, its .git folder and a bare repo named directly', () => {
    const temp = makeFolder('rf-temp');
    const repo = makeRepo('rf-direct');
    const bare = path.join(testDir, 'rf-direct-bare');
    git(repo, 'clone', '-q', '--bare', repo, bare);
    for (const [folder, reason] of [[repo, /main repo checkout/], [path.join(repo, '.git'), /\.git folder of a repo/], [bare, /is a git repository/]]) {
      const result = runRemoveFolder(folder, undefined, { temp });
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, /^refused /m);
      assert.match(result.output, reason);
    }
    // The option is for clones further down: it does not open the refusals of a checkout and its .git folder.
    for (const folder of [repo, path.join(repo, '.git')]) assert.equal(runRemoveFolder(folder, undefined, { temp, extra: ['--allow-repos'] }).code, 1);
    git(repo, 'fsck');
    git(bare, 'fsck');
    assert.ok(fs.existsSync(path.join(repo, 'base.txt')), 'the repo lost files');
  });

  test('remove-folder.mjs still deletes a worktree, a folder that only links to a repo, and a folder with clones inside the temp folder', () => {
    const temp = makeFolder('rf-temp');
    const repo = makeRepo('rf-main');
    const worktree = path.join(testDir, 'rf-worktree');
    git(repo, 'worktree', 'add', '-q', worktree);
    const linking = makeFolder('rf-linking');
    makeLink(repo, path.join(linking, 'repo-link'));
    const session = path.join(temp, 'session');
    makeRepo(path.join('rf-temp', 'session', 'clone'));
    for (const folder of [worktree, linking, session]) {
      const result = runRemoveFolder(folder, undefined, { temp });
      assert.equal(result.code, 0, result.output);
      assert.ok(!fs.existsSync(folder), `${folder} is still there`);
    }
    assert.ok(fs.existsSync(path.join(repo, 'base.txt')), 'the linked repo lost files');
    // The temp folder itself, and a folder that a link in the temp folder leads to, are not "inside" it.
    const outside = makeFolder('rf-outside');
    const outsideRepo = makeRepo(path.join('rf-outside', 'deep', 'repo'));
    makeLink(outside, path.join(temp, 'way-out'));
    const through = runRemoveFolder(path.join(temp, 'way-out', 'deep'), undefined, { temp });
    assert.equal(through.code, 1, through.output);
    assert.ok(fs.existsSync(path.join(outsideRepo, 'base.txt')), 'the repo behind the link lost files');
    makeRepo(path.join('rf-temp', 'clone'));
    assert.equal(runRemoveFolder(temp, undefined, { temp }).code, 1, 'the whole temp folder with a clone in it went');
  });

  test('remove-folder.mjs deletes a single file inside the temp folder only, and none in a .git folder', () => {
    const temp = makeFolder('rf-file-temp');
    const inTemp = path.join(makeFolder(path.join('rf-file-temp', 'run')), 'a.log');
    const inGit = path.join(makeFolder(path.join('rf-file-temp', 'run', '.git')), 'config');
    const outside = path.join(makeFolder('rf-file-outside'), 'b.log');
    for (const file of [inTemp, inGit, outside]) fs.writeFileSync(file, 'text');
    makeLink(path.dirname(outside), path.join(temp, 'way-out'));
    const gone = runRemoveFolder(inTemp, undefined, { temp });
    assert.equal(gone.code, 0, gone.output);
    assert.match(gone.output, /^deleted /m);
    assert.ok(!fs.existsSync(inTemp), 'the file is still there');
    for (const [file, reason] of [
      [inGit, /\.git folder/],
      [outside, /a file outside the temp folder: ask the user/],
      [path.join(temp, 'way-out', 'b.log'), /a file outside the temp folder/],
    ]) {
      const refused = runRemoveFolder(file, undefined, { temp });
      assert.equal(refused.code, 1, `${file}: ${refused.output}`);
      assert.match(refused.output, /^refused /m);
      assert.match(refused.output, reason);
      assert.ok(fs.existsSync(file), `${file} is gone`);
    }
  });

  test('remove-folder.mjs refuses the temp folder, this client\'s folder in it and the user\'s main folders, not what is inside', () => {
    const home = makeFolder(path.join('rf-keep', 'home'));
    const temp = makeFolder(path.join('rf-keep', 'temp'));
    const cloud = makeFolder(path.join('rf-keep', 'cloud'));
    const moved = makeFolder(path.join('rf-keep', 'moved-config'));
    const configDir = path.join(home, ...target.client.configDirDefault.at(-1).replace(/^~\//, '').split('/'));
    const names = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'AppData', 'AppData/Local', 'AppData/Roaming', '.ssh', '.gnupg'];
    const kept = [temp, path.join(temp, target.tempName), ...names.map(name => path.join(home, name)), configDir, cloud,
      path.join(cloud, 'Documents'), moved];
    const env = { [target.configDirEnv]: moved, XDG_CONFIG_HOME: undefined, OneDrive: cloud, OneDriveConsumer: undefined, OneDriveCommercial: undefined };
    for (const folder of kept) {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'keep.txt'), 'keep');
    }
    for (const folder of kept) {
      const refused = runRemoveFolder(folder, undefined, { home, temp, env });
      assert.equal(refused.code, 1, `${folder}: ${refused.output}`);
      assert.match(refused.output, /^refused /m);
      assert.ok(fs.existsSync(path.join(folder, 'keep.txt')), `${folder} lost its files`);
    }
    for (const parent of [path.join(temp, target.tempName), path.join(home, 'Documents'), path.join(home, 'AppData', 'Local'), configDir]) {
      const inside = path.join(parent, 'own');
      fs.mkdirSync(inside);
      const allowed = runRemoveFolder(inside, undefined, { home, temp, env });
      assert.equal(allowed.code, 0, `${inside}: ${allowed.output}`);
      assert.ok(!fs.existsSync(inside), `${inside} is still there`);
    }
  });

  test('remove-folder.mjs deletes a throw-away clone in the temp folder that is named directly, but not its .git folder', () => {
    const temp = makeFolder('rf-clone-temp');
    const source = makeRepo('rf-clone-source');
    const clone = path.join(temp, 'lib');
    git(source, 'clone', '-q', source, clone);
    const gitFolder = runRemoveFolder(path.join(clone, '.git'), undefined, { temp });
    assert.equal(gitFolder.code, 1, gitFolder.output);
    assert.match(gitFolder.output, /\.git folder of a repo/);
    const result = runRemoveFolder(clone, undefined, { temp });
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /^deleted .*with 1 git repository/m);
    assert.ok(!fs.existsSync(clone), 'the clone is still there');
    assert.ok(fs.existsSync(path.join(source, 'base.txt')), 'the source lost files');
  });

  test('remove-folder.mjs refuses a linked worktree with work found nowhere else, also through the folder above it', () => {
    const temp = makeFolder('rf-wt-temp');
    const repo = makeRepo('rf-wt-main');
    const group = makeFolder('rf-wt-group');
    const worktree = (folder, ...options) => {
      git(repo, 'worktree', 'add', '-q', ...options, folder);
      return folder;
    };
    const dirty = worktree(path.join(group, 'dirty'));
    fs.writeFileSync(path.join(dirty, 'new.txt'), 'never committed');
    const detached = worktree(path.join(testDir, 'rf-wt-detached'), '--detach');
    git(detached, 'commit', '-q', '--allow-empty', '-m', 'only here');
    const broken = worktree(path.join(testDir, 'rf-wt-broken'));
    fs.writeFileSync(path.join(git(broken, 'rev-parse', '--absolute-git-dir'), 'index'), 'not an index');
    for (const [folder, reason] of [[dirty, /uncommitted changes/], [group, /uncommitted changes/],
      [detached, /commits on no branch, tag or remote/], [broken, /git could not read it/]]) {
      const refused = runRemoveFolder(folder, undefined, { temp, env: gitEnvironment });
      assert.equal(refused.code, 1, `${folder}: ${refused.output}`);
      assert.match(refused.output, /^refused /m);
      assert.match(refused.output, reason);
      assert.match(refused.output, /--allow-repos/);
      assert.ok(fs.existsSync(path.join(folder, folder === group ? 'dirty/base.txt' : 'base.txt')), `${folder} lost its files`);
    }
    const allowed = runRemoveFolder(group, undefined, { temp, env: gitEnvironment, extra: ['--allow-repos'] });
    assert.equal(allowed.code, 0, allowed.output);
    assert.ok(!fs.existsSync(group), 'the folder is still there');
    // A worktree whose main checkout is gone is a leftover, and inside the temp folder worktrees are throw-away.
    const gone = makeRepo('rf-wt-gone');
    const leftover = path.join(testDir, 'rf-wt-leftover');
    git(gone, 'worktree', 'add', '-q', leftover);
    fs.rmSync(gone, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
    const inTemp = worktree(path.join(temp, 'throw-away'));
    fs.writeFileSync(path.join(inTemp, 'new.txt'), 'scratch');
    for (const folder of [leftover, inTemp]) {
      const result = runRemoveFolder(folder, undefined, { temp, env: gitEnvironment });
      assert.equal(result.code, 0, `${folder}: ${result.output}`);
      assert.ok(!fs.existsSync(folder), `${folder} is still there`);
    }
  });

  // Asked of the exported refusal(), never of a run that could delete: the only --path given is a folder that is gone.
  test('remove-folder.mjs refuses a drive root', () => {
    const roots = [path.parse(testDir).root, ...(process.platform === 'win32' ? ['Q:\\'] : [])]; // Q: holds neither the home nor a system folder
    const probe = `const { refusal } = await import(process.argv[1]);
for (const root of ${JSON.stringify(roots)}) console.log('refusal ' + refusal(root));`;
    const missing = path.join(testDir, 'rf-no-such-folder');
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', probe, pathToFileURL(REMOVE_FOLDER).href, '--path', missing], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, cwd: testDir });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
    assert.deepEqual(result.stdout.trim().split(/\r?\n/), [`gone      ${missing}`, ...roots.map(() => 'refusal a drive root')]);
  });

  // The home folder and the current folder by their plain paths (through a link: below), and a folder above each.
  test('remove-folder.mjs refuses the home folder and the current directory, and a folder above each', () => {
    const home = makeFolder(path.join('rf-plain', 'users', 'me'));
    const work = makeFolder(path.join('rf-plain', 'work', 'here'));
    for (const folder of [home, work]) fs.writeFileSync(path.join(folder, 'keep.txt'), 'keep');
    for (const [folder, options, reason] of [
      [home, { home }, /\(the home folder or a folder above it/],
      [path.dirname(home), { home }, /\(the home folder or a folder above it/],
      [work, { cwd: work }, /\(it holds the current directory/],
      [path.dirname(work), { cwd: work }, /\(it holds the current directory/],
    ]) {
      const refused = runRemoveFolder(folder, undefined, options);
      assert.equal(refused.code, 1, `${folder}: ${refused.output}`);
      assert.match(refused.output, /^refused /m);
      assert.match(refused.output, reason);
    }
    for (const folder of [home, work]) assert.ok(fs.existsSync(path.join(folder, 'keep.txt')), `${folder} lost its files`);
  });

  // The system folders come from the environment. Node itself cannot start with a wrong SystemRoot, so a preload sets
  // the variable inside the script's process, pointing it at a scratch folder (nothing real is at risk).
  function systemFolderPreload(variable, folder) {
    const preload = path.join(testDir, `system-folder-${crypto.randomBytes(4).toString('hex')}.mjs`);
    fs.writeFileSync(preload, `process.env[${JSON.stringify(variable)}] = ${JSON.stringify(folder)};\n`);
    return preload;
  }

  const SYSTEM_FOLDER_VARIABLES = [['SystemRoot', 'Windows'], ['ProgramFiles', 'Program Files'], ['ProgramFiles(x86)', 'Program Files (x86)'], ['ProgramData', 'ProgramData']];
  for (const [variable, folderName] of SYSTEM_FOLDER_VARIABLES) {
    test(`remove-folder.mjs refuses the folder ${variable} names, and a folder above it, but not a folder inside it`, () => {
      // Not directly under the test's cwd, so the cwd refusal cannot be what refuses the folder above it.
      const system = makeFolder(path.join(`rf-system-${folderName.replace(/\W+/g, '-')}`, 'system'));
      const inside = path.join(system, 'old-program');
      const preload = systemFolderPreload(variable, system);
      fs.mkdirSync(inside);
      fs.writeFileSync(path.join(system, 'keep.txt'), 'keep');
      const refused = runRemoveFolder(system, preload);
      assert.equal(refused.code, 1, refused.output);
      assert.match(refused.output, /refused .*folder or a folder above it/);
      assert.ok(fs.existsSync(path.join(system, 'keep.txt')), 'the system folder lost its files');
      const above = runRemoveFolder(path.dirname(system), preload);
      assert.equal(above.code, 1, above.output);
      assert.match(above.output, /refused .*folder or a folder above it/);
      const allowed = runRemoveFolder(inside, preload);
      assert.equal(allowed.code, 0, allowed.output);
      assert.ok(!fs.existsSync(inside), 'a folder inside the system folder may go');
    });
  }

  test('remove-folder.mjs refuses the home folder, a system folder and the current directory also when the path goes through a link', () => {
    const real = makeFolder(path.join('rf-alias', 'real'));
    const alias = path.join(testDir, 'rf-alias', 'alias');
    makeLink(real, alias);
    const folders = {};
    for (const name of ['home', 'system', 'work', 'old']) {
      folders[name] = makeFolder(path.join('rf-alias', 'real', 'users', name));
      fs.writeFileSync(path.join(folders[name], 'keep.txt'), 'keep');
    }
    const through = name => path.join(alias, 'users', name);
    const preload = systemFolderPreload('ProgramData', folders.system);
    const cases = [
      ['home', undefined, { home: folders.home }, /the home folder/],
      ['', undefined, { home: folders.home }, /the home folder/], // the folder above it
      ['system', preload, {}, /the ProgramData folder/],
      ['work', undefined, { cwd: folders.work }, /current directory/],
    ];
    for (const [name, preloaded, options, reason] of cases) {
      const refused = runRemoveFolder(through(name), preloaded, options);
      assert.equal(refused.code, 1, `${name || 'users'}: ${refused.output}`);
      assert.match(refused.output, reason);
    }
    for (const [name, folder] of Object.entries(folders)) assert.ok(fs.existsSync(path.join(folder, 'keep.txt')), `${name} lost its files`);
    // The other way round: the variable holds the way through the link, the path is the real one.
    const reverse = runRemoveFolder(folders.home, undefined, { home: through('home') });
    assert.equal(reverse.code, 1, reverse.output);
    // A folder next to the home folder may still go, through the link too.
    const allowed = runRemoveFolder(through('old'), undefined, { home: folders.home });
    assert.equal(allowed.code, 0, allowed.output);
    assert.ok(!fs.existsSync(folders.old), 'the folder next to the home folder is still there');
  });

  // ---- edit-keep-eol.mjs ----

  function runEditKeepEol(file, find, replace, extra = []) {
    const result = spawnSync(process.execPath, [EDIT_KEEP_EOL, '--file', file, '--find', find, '--replace', replace, ...extra], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  test('edit-keep-eol.mjs keeps CRLF and the BOM and matches a multi-line find', () => {
    const file = path.join(testDir, 'eol-crlf.txt');
    fs.writeFileSync(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('one\r\ntwo\r\nthree\r\n')]));
    const result = runEditKeepEol(file, 'one\ntwo', 'uno\ndos');
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(fs.readFileSync(file), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('uno\r\ndos\r\nthree\r\n')]));
  });

  test('edit-keep-eol.mjs refuses an ambiguous find without --all and replaces every one with it', () => {
    const file = path.join(testDir, 'eol-twice.txt');
    fs.writeFileSync(file, 'x\nx\n');
    const refused = runEditKeepEol(file, 'x', 'y');
    assert.equal(refused.code, 1, refused.output);
    assert.equal(fs.readFileSync(file, 'utf8'), 'x\nx\n');
    const all = runEditKeepEol(file, 'x', 'y', ['--all']);
    assert.equal(all.code, 0, all.output);
    assert.equal(fs.readFileSync(file, 'utf8'), 'y\ny\n');
  });

  test('edit-keep-eol.mjs says that a missing file cannot be read, not that it is not UTF-8', () => {
    const result = runEditKeepEol(path.join(testDir, 'no-such-file.txt'), 'x', 'y');
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /^cannot read file: ENOENT/);
    assert.doesNotMatch(result.output, /UTF-8/);
  });

  test('edit-keep-eol.mjs stops at an option it does not have and leaves the file unchanged', () => {
    const file = path.join(testDir, 'eol-unknown-option.txt');
    fs.writeFileSync(file, 'x\n');
    for (const extra of [['--dry-run'], ['stray']]) {
      const result = runEditKeepEol(file, 'x', 'y', extra);
      assert.equal(result.code, 2, result.output);
      assert.match(result.output, new RegExp(`unknown argument ${extra[0]}`));
      assert.equal(fs.readFileSync(file, 'utf8'), 'x\n');
    }
  });

  test('edit-keep-eol.mjs edits the file a symbolic link leads to and keeps the link', t => {
    const target = path.join(testDir, 'eol-link-target.txt');
    const link = path.join(testDir, 'eol-link.txt');
    fs.writeFileSync(target, 'x\n');
    try { fs.symlinkSync(target, link, 'file'); } catch (error) { t.skip(`no file links here (${error.code})`); return; }
    const result = runEditKeepEol(link, 'x', 'y');
    assert.equal(result.code, 0, result.output);
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'the link became a plain file');
    assert.equal(fs.readFileSync(target, 'utf8'), 'y\n');
  });

  test('edit-keep-eol.mjs edits a valid UTF-8 file that holds U+FFFD, and leaves no temp file', () => {
    const folder = makeFolder('eol-fffd');
    const file = path.join(folder, 'fffd.txt');
    fs.writeFileSync(file, 'the replacement character \uFFFD is U+FFFD\r\nnext\r\n');
    const result = runEditKeepEol(file, 'next', 'done');
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(file, 'utf8'), 'the replacement character \uFFFD is U+FFFD\r\ndone\r\n');
    assert.deepEqual(fs.readdirSync(folder), ['fffd.txt']);
  });

  test('edit-keep-eol.mjs still refuses a Windows-1253 file and leaves it unchanged', () => {
    const file = path.join(testDir, 'eol-1253.txt');
    const greek = Buffer.from([0xe1, 0xe2, 0xe3, 0x20, 0x61, 0x0a]); // "abg a" in Windows-1253: not valid UTF-8
    fs.writeFileSync(file, greek);
    const result = runEditKeepEol(file, 'a', 'z');
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /not valid UTF-8/);
    assert.deepEqual(fs.readFileSync(file), greek);
  });

  test('edit-keep-eol.mjs refuses a file with mixed line endings', () => {
    const file = path.join(testDir, 'eol-mixed.txt');
    fs.writeFileSync(file, 'a\r\nb\nc\n');
    const result = runEditKeepEol(file, 'a', 'z');
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /mixed line endings/);
    assert.equal(fs.readFileSync(file, 'utf8'), 'a\r\nb\nc\n');
  });

  // Runs with the two texts in files, given as strings or as raw bytes.
  function runEditFromFiles(name, original, find, replace, extra = []) {
    const file = path.join(testDir, `${name}.txt`);
    const findFile = path.join(testDir, `${name}.find`);
    const replaceFile = path.join(testDir, `${name}.replace`);
    fs.writeFileSync(file, original);
    fs.writeFileSync(findFile, find);
    fs.writeFileSync(replaceFile, replace);
    const result = spawnSync(process.execPath, [EDIT_KEEP_EOL, '--file', file, '--find-file', findFile, '--replace-file', replaceFile, ...extra], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}`, text: fs.readFileSync(file, 'utf8') };
  }

  const EDIT_ORIGINAL = 'say hello now\r\nnext\r\n';

  test('edit-keep-eol.mjs takes the closing newline and the BOM of --find-file and --replace-file not as part of a text inside a line', () => {
    for (const [name, find, replace] of [['newline', 'hello\n', 'bye\n'], ['crlf', 'hello\r\n', 'bye\r\n'], ['find-only', 'hello\n', 'bye']]) {
      const result = runEditFromFiles(`eol-files-${name}`, EDIT_ORIGINAL, find, replace);
      assert.equal(result.code, 0, `${name}: ${result.output}`);
      assert.equal(result.text, 'say bye now\r\nnext\r\n', name);
      assert.match(result.output, /without their closing newline/, name);
    }
    const bom = runEditFromFiles('eol-files-bom', EDIT_ORIGINAL, '\uFEFFhello', '\uFEFFbye');
    assert.equal(bom.code, 0, bom.output);
    assert.equal(bom.text, 'say bye now\r\nnext\r\n');
    assert.doesNotMatch(bom.output, /closing newline/);
  });

  test('edit-keep-eol.mjs still replaces and deletes whole lines given with their newline', () => {
    const replaced = runEditFromFiles('eol-files-line', EDIT_ORIGINAL, 'say hello now\n', 'say bye now\n');
    assert.equal(replaced.code, 0, replaced.output);
    assert.equal(replaced.text, 'say bye now\r\nnext\r\n');
    assert.doesNotMatch(replaced.output, /closing newline/);
    const deleted = runEditFromFiles('eol-files-delete', EDIT_ORIGINAL, 'say hello now\n', '');
    assert.equal(deleted.code, 0, deleted.output);
    assert.equal(deleted.text, 'next\r\n');
    const joined = runEditFromFiles('eol-files-join', EDIT_ORIGINAL, 'now\n', 'now, ');
    assert.equal(joined.code, 0, joined.output);
    assert.equal(joined.text, 'say hello now, next\r\n');
    assert.match(joined.output, /follows on the same line/);
  });

  test('edit-keep-eol.mjs says when a text given with a closing newline also stands where no newline follows', () => {
    const original = 'x = oldName + 1;\r\ny = oldName\r\nz = oldName(2)\r\n';
    for (const extra of [[], ['--all']]) {
      const partly = runEditFromFiles('eol-files-partly', original, 'oldName\n', 'newName\n', extra);
      assert.equal(partly.code, 0, partly.output);
      assert.equal(partly.text, original.replace('oldName\r\n', 'newName\r\n'));
      assert.match(partly.output, /also stands 2 time\(s\) where no newline follows, not changed/);
    }
    const whole = runEditFromFiles('eol-files-whole', 'a\nb\na\n', 'a\n', 'c\n', ['--all']);
    assert.equal(whole.text, 'c\nb\nc\n');
    assert.doesNotMatch(whole.output, /not changed/);
    const exact = runEditFromFiles('eol-files-partly-exact', original, 'oldName\n', 'newName\n', ['--keep-final-newline']);
    assert.equal(exact.code, 0, exact.output);
    assert.doesNotMatch(exact.output, /not changed/);
  });

  test('edit-keep-eol.mjs refuses a --replace-file that alone ends with a newline, unless --keep-final-newline is given', () => {
    const refused = runEditFromFiles('eol-files-split', EDIT_ORIGINAL, 'hello', 'bye\n');
    assert.equal(refused.code, 1, refused.output);
    assert.match(refused.output, /--keep-final-newline/);
    assert.equal(refused.text, EDIT_ORIGINAL);
    const kept = runEditFromFiles('eol-files-kept', EDIT_ORIGINAL, 'hello', 'bye\n', ['--keep-final-newline']);
    assert.equal(kept.code, 0, kept.output);
    assert.equal(kept.text, 'say bye\r\n now\r\nnext\r\n');
    const exact = runEditFromFiles('eol-files-exact', EDIT_ORIGINAL, 'hello\n', 'bye\n', ['--keep-final-newline']);
    assert.equal(exact.code, 1, exact.output);
    assert.match(exact.output, /find text not found/);
  });

  test('edit-keep-eol.mjs refuses a --find-file or --replace-file that is not UTF-8 and leaves the file unchanged', () => {
    const greek = Buffer.from([0xe1, 0xe2, 0xe3]); // "abg" in Windows-1253
    for (const [name, find, replace] of [['find', greek, 'x'], ['replace', 'hello', greek]]) {
      const result = runEditFromFiles(`eol-files-1253-${name}`, EDIT_ORIGINAL, find, replace);
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, new RegExp(`--${name}-file is not valid UTF-8`));
      assert.equal(result.text, EDIT_ORIGINAL);
    }
  });

  // R4-SWWIN-04
  test('edit-keep-eol.mjs tries a rename again that Windows refuses for a moment, and gives up without a temp file when it lasts', () => {
    const folder = makeFolder('eol-busy');
    const file = path.join(folder, 'busy.txt');
    const preload = path.join(testDir, 'eol-busy.cjs');
    for (const [failures, code, text] of [[1, 0, 'new\n'], [Infinity, 1, 'old\n']]) {
      fs.writeFileSync(file, 'old\n');
      fs.writeFileSync(preload, `const fs = require('node:fs'); const rename = fs.renameSync; let left = ${failures};
fs.renameSync = (...args) => { if (left-- > 0) throw Object.assign(new Error('busy'), { code: 'EPERM' }); return rename(...args); };`);
      const result = spawnSync(process.execPath, ['--require', preload, EDIT_KEEP_EOL, '--file', file, '--find', 'old', '--replace', 'new'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status, code, result.stdout + result.stderr);
      assert.equal(fs.readFileSync(file, 'utf8'), text);
      assert.deepEqual(fs.readdirSync(folder), ['busy.txt']);
    }
  });

  // ---- safe_edit.py ----

  function runSafeEdit(file, editsFile, extra = []) {
    const result = spawnSync(python, ['-I', '-B', '-X', 'utf8', SAFE_EDIT, file, editsFile, ...extra], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    return { code: result.status, output: `${result.stdout}${result.stderr}` };
  }

  function writeEdits(name, edits, withBom = false) {
    const file = path.join(testDir, name);
    fs.writeFileSync(file, (withBom ? '\uFEFF' : '') + JSON.stringify(edits));
    return file;
  }

  const leftoverTempFiles = folder => fs.readdirSync(folder).filter(name => name.startsWith('.safe_edit.'));

  test('safe_edit.py edits a CRLF file with a BOM and keeps both', { skip: noPython() }, () => {
    const folder = makeFolder('se-basic');
    const file = path.join(folder, 'target.txt');
    fs.writeFileSync(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('hello\r\nworld\r\n')]));
    const result = runSafeEdit(file, writeEdits('se-basic.json', [{ old: 'hello\nworld', new: 'bye\nall' }]));
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(fs.readFileSync(file), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('bye\r\nall\r\n')]));
    assert.deepEqual(leftoverTempFiles(folder), []);
  });

  test('safe_edit.py reads an edits file saved with a BOM instead of crashing', { skip: noPython() }, () => {
    const folder = makeFolder('se-bom-edits');
    const file = path.join(folder, 'target.txt');
    fs.writeFileSync(file, 'hello\n');
    const result = runSafeEdit(file, writeEdits('se-bom-edits.json', [{ old: 'hello', new: 'bye' }], true));
    assert.equal(result.code, 0, result.output);
    assert.equal(fs.readFileSync(file, 'utf8'), 'bye\n');
  });

  test('safe_edit.py aborts and leaves the file untouched when an anchor count is wrong', { skip: noPython() }, () => {
    const folder = makeFolder('se-abort');
    const file = path.join(folder, 'target.txt');
    fs.writeFileSync(file, 'a a\n');
    const result = runSafeEdit(file, writeEdits('se-abort.json', [{ old: 'a', new: 'b' }]));
    assert.equal(result.code, 1, result.output);
    assert.equal(fs.readFileSync(file, 'utf8'), 'a a\n');
    assert.deepEqual(leftoverTempFiles(folder), []);
  });

  // R4-SWWIN-04
  test('safe_edit.py tries a replace again that Windows refuses for a moment, and gives up without a temp file when it lasts', { skip: noPython() }, () => {
    const folder = makeFolder('se-busy');
    const file = path.join(folder, 'target.txt');
    const edits = writeEdits('se-busy.json', [{ old: 'hello', new: 'bye' }]);
    // Runs the script in a Python whose first <failures> calls of os.replace are refused.
    const wrapper = `import os, runpy, sys
real, left = os.replace, int(sys.argv[1])
def replace(*args):
    global left
    left -= 1
    if left >= 0:
        raise PermissionError(13, "busy")
    return real(*args)
os.replace = replace
sys.argv = sys.argv[2:]
runpy.run_path(sys.argv[0], run_name="__main__")`;
    for (const [failures, text] of [[1, 'bye\n'], [1000, 'hello\n']]) {
      fs.writeFileSync(file, 'hello\n');
      const result = spawnSync(python, ['-I', '-B', '-X', 'utf8', '-c', wrapper, String(failures), SAFE_EDIT, file, edits], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
      assert.equal(result.status === 0, text === 'bye\n', result.stdout + result.stderr);
      assert.equal(fs.readFileSync(file, 'utf8'), text);
      assert.deepEqual(leftoverTempFiles(folder), []);
    }
  });

  // A read-only file makes os.replace fail on Windows; the temp file must not stay behind.
  test('safe_edit.py removes its temp file when the final replace fails', { skip: noPython() || (process.platform === 'win32' ? false : 'replace over a read-only file succeeds off Windows') }, () => {
    const folder = makeFolder('se-temp');
    const file = path.join(folder, 'target.txt');
    fs.writeFileSync(file, 'hello\n');
    fs.chmodSync(file, 0o444);
    try {
      const result = runSafeEdit(file, writeEdits('se-temp.json', [{ old: 'hello', new: 'bye' }]));
      assert.notEqual(result.code, 0, result.output);
      assert.deepEqual(leftoverTempFiles(folder), []);
    } finally {
      fs.chmodSync(file, 0o666);
    }
  });

  // ---- merge_item.sh ----

  function runMergeItem(repo, branch, extraEnvironment = {}, timeout = RUN_TIMEOUT_MS) {
    const environment = { ...gitEnvironment, MAIN: forwardSlashes(repo), TMPDIR: forwardSlashes(testDir), ...extraEnvironment };
    const result = spawnSync(bash, [forwardSlashes(MERGE_ITEM), branch], { encoding: 'utf8', env: environment, timeout });
    return { code: result.status, error: result.error, output: `${result.stdout}${result.stderr}` };
  }

  function makeFeatureBranch(repo, branch) {
    git(repo, 'switch', '-q', '-c', branch);
    fs.writeFileSync(path.join(repo, `${branch.replace('/', '-')}.txt`), 'feature\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', branch);
    git(repo, 'switch', '-q', 'main');
  }

  // One run, released while it waits: killing Git Bash's launcher on a timeout leaves the real bash running, so a
  // killed first run would race a second one for the lock.
  test('merge_item.sh takes its lock inside the git dir: a held lock there blocks it, whatever TMPDIR says', { skip: noBash() }, async () => {
    const repo = makeRepo('mi-lock');
    makeFeatureBranch(repo, 'feat/lock');
    const lock = path.join(repo, '.git', 'merge_item.lock');
    fs.mkdirSync(lock);
    // A shell function loaded through BASH_ENV marks the script's first try at the lock, so the check below runs once
    // the script is in its wait loop, however slowly Git Bash starts (a fixed sleep could check before it got there).
    const waitMark = path.join(testDir, 'mi-lock-tried');
    const shimFile = path.join(testDir, 'mi-lock-shim.sh');
    fs.writeFileSync(shimFile, 'mkdir() {\n  case "$1" in *merge_item.lock) : > "$WAIT_MARK";; esac\n  command mkdir "$@"\n}\n');
    const environment = { ...gitEnvironment, MAIN: forwardSlashes(repo), TMPDIR: forwardSlashes(testDir),
      BASH_ENV: forwardSlashes(shimFile), WAIT_MARK: forwardSlashes(waitMark) };
    const child = spawn(bash, [forwardSlashes(MERGE_ITEM), 'feat/lock'], { env: environment });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    const exited = new Promise(resolve => child.on('close', resolve));
    const waitUntil = Date.now() + RUN_TIMEOUT_MS;
    while (!fs.existsSync(waitMark) && child.exitCode === null && Date.now() < waitUntil) {
      await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
    assert.ok(fs.existsSync(waitMark), `it never tried the lock: ${output}`);
    assert.equal(child.exitCode, null, `it did not wait for the lock: ${output}`);
    assert.notEqual(git(repo, 'rev-parse', 'main'), git(repo, 'rev-parse', 'feat/lock'));
    fs.rmdirSync(lock); // the same, still waiting run now takes the lock, merges and releases it
    const code = await Promise.race([exited, new Promise(resolve => setTimeout(() => resolve('timeout'), RUN_TIMEOUT_MS))]);
    assert.equal(code, 0, output);
    assert.match(output, /MERGED/);
    assert.ok(!fs.existsSync(lock), 'the lock was left behind');
  });

  test('merge_item.sh no-ff merge leaves the old main as the first parent', { skip: noBash() }, () => {
    const repo = makeRepo('mi-noff');
    makeFeatureBranch(repo, 'feat/noff');
    const before = git(repo, 'rev-parse', 'main');
    const result = runMergeItem(repo, 'feat/noff', { MERGE_STYLE: 'no-ff' });
    assert.equal(result.code, 0, result.output);
    assert.equal(git(repo, 'rev-parse', 'main^1'), before);
  });

  test('merge_item.sh exits 10 MERGE_RACE when main moves between the check and a no-ff merge', { skip: noBash() }, () => {
    const repo = makeRepo('mi-race');
    makeFeatureBranch(repo, 'feat/race');
    // A git shim that commits on main just before the no-ff merge starts, as a second integrator would. It is a shell
    // function loaded through BASH_ENV: Git Bash puts its own /usr/bin and /mingw64/bin ahead of a PATH shim.
    const shimFile = path.join(testDir, 'mi-race-shim.sh');
    fs.writeFileSync(shimFile, 'git() {\n  if [ "$1" = merge ] && [ "$2" = --no-ff ]; then command git commit -q --allow-empty -m race; fi\n  command git "$@"\n}\n');
    const environment = { MERGE_STYLE: 'no-ff', BASH_ENV: forwardSlashes(shimFile) };
    const result = runMergeItem(repo, 'feat/race', environment);
    assert.equal(result.code, 10, result.output);
    assert.match(result.output, /MERGE_RACE/);
  });

  // ---- leftovers.mjs ----

  test('leftovers.mjs does not call a worktree SAFE-TO-REMOVE when git status fails in it', () => {
    const repo = makeRepo('lo-repo');
    const worktree = path.join(testDir, 'lo-mine-wt');
    git(repo, 'worktree', 'add', '-q', '-b', 'lo/branch', worktree);
    const healthy = spawnSync(process.execPath, [LEFTOVERS, '--repo', repo, '--mine', 'lo-mine-*'], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
    assert.match(healthy.stdout, /changed-files=0 .*SAFE-TO-REMOVE/, `${healthy.stdout}${healthy.stderr}`);
    fs.rmSync(path.join(worktree, '.git'), { force: true }); // git marks the file hidden on Windows: a plain write gets EPERM
    fs.writeFileSync(path.join(worktree, '.git'), `gitdir: ${forwardSlashes(path.join(testDir, 'no-such-gitdir'))}\n`);
    const broken = spawnSync(process.execPath, [LEFTOVERS, '--repo', repo, '--mine', 'lo-mine-*'], { encoding: 'utf8', env: gitEnvironment, timeout: RUN_TIMEOUT_MS });
    assert.match(broken.stdout, /changed-files=unknown/, `${broken.stdout}${broken.stderr}`);
    assert.doesNotMatch(broken.stdout, /SAFE-TO-REMOVE/);
  });

  // ---- par_run.sh ----

  test('par_run.sh treats a lock older than RUN_TIMEOUT plus a margin as stale (not only after 900 s)', { skip: noBash() }, () => {
    const worktree = makeFolder('pr-stale');
    const key = 'stale-key';
    const checksum = spawnSync(bash, ['-c', `printf '%s' '${key}' | cksum | cut -d' ' -f1`], { encoding: 'utf8' }).stdout.trim();
    const lock = path.join(testDir, 'par_run_locks', `${key}-${checksum}`);
    fs.mkdirSync(lock, { recursive: true });
    const old = new Date(Date.now() - STALE_LOCK_AGE_SECONDS * 1000);
    fs.utimesSync(lock, old, old);
    const outFile = path.join(testDir, 'pr-stale.txt');
    const environment = { ...process.env, TMPDIR: forwardSlashes(testDir), RUN_TIMEOUT: String(SHORT_RUN_TIMEOUT_SECONDS) };
    const result = spawnSync(bash, [forwardSlashes(PAR_RUN), forwardSlashes(worktree), '1', forwardSlashes(outFile), 'true {}', key], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}${result.error ?? ''}`);
    assert.match(fs.readFileSync(outFile, 'utf8'), /stale-key rc=0/);
    assert.ok(!fs.existsSync(lock), 'the lock was left behind');
  });

  test('par_run.sh leaves a lock that another run re-created after its own rmdir', { skip: noBash() }, () => {
    const worktree = makeFolder('pr-recreate');
    const key = 'recreate-key';
    const checksum = spawnSync(bash, ['-c', `printf '%s' '${key}' | cksum | cut -d' ' -f1`], { encoding: 'utf8' }).stdout.trim();
    const lock = path.join(testDir, 'par_run_locks', `${key}-${checksum}`);
    // sed runs only after the run's rmdir (the error-marker count): this shell function, loaded through BASH_ENV (a PATH
    // shim loses to Git Bash's own /usr/bin), plays another run taking the freed lock.
    const shimFile = path.join(testDir, 'pr-recreate-shim.sh');
    fs.writeFileSync(shimFile, 'sed() {\n  mkdir "$RECREATE_LOCK" 2>/dev/null\n  command sed "$@"\n}\n');
    const outFile = path.join(testDir, 'pr-recreate.txt');
    const environment = {
      ...process.env, TMPDIR: forwardSlashes(testDir), RUN_TIMEOUT: String(SHORT_RUN_TIMEOUT_SECONDS), VERDICT_ERROR_RE: 'never-matches',
      RECREATE_LOCK: forwardSlashes(lock), BASH_ENV: forwardSlashes(shimFile),
    };
    const result = spawnSync(bash, [forwardSlashes(PAR_RUN), forwardSlashes(worktree), '1', forwardSlashes(outFile), 'true {}', key], { encoding: 'utf8', env: environment, timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}${result.error ?? ''}`);
    assert.ok(fs.existsSync(lock), 'the exit trap removed a lock the run no longer owned');
  });
});
