// Checks that hooks/cc/post-edit-write.js runs prettier, eslint and biome on an edited file only when the project has
// that tool's config (walking up from the file to the repo root). The tools are stubs in the scratch repo's
// node_modules/.bin that leave a marker file. It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 30000;
const TOOLS = ['prettier', 'eslint', 'biome'];

describeEachClient(ALL_CLIENTS, target => {
  const HOOK = path.join(target.treeDir, 'hooks', 'cc', 'post-edit-write.js');
  const HOOK_TEMP = makeScratchTemp('post-edit-write-temp');

  function writeStub(binFolder, name) {
    const marker = `ran-${name}.txt`;
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(binFolder, `${name}.cmd`), `@echo off\r\necho ran>>"%~dp0..\\..\\${marker}"\r\n`);
      return;
    }
    const stub = path.join(binFolder, name);
    fs.writeFileSync(stub, `#!/bin/sh\necho ran >> "$(dirname "$0")/../../${marker}"\n`);
    fs.chmodSync(stub, 0o755);
  }

  // A new git repo with the three stub tools, the given files, and src/deep/file.ts; returns the tools that ran after an edit of it.
  // options.outerFiles: files in the folder that holds the repo (above its root); options.lowerCaseDrive: the edited
  // path with a lower-case drive letter, as a client may send it (Windows only).
  function toolsRunAfterEdit(projectFiles, options = {}) {
    const outer = fs.mkdtempSync(path.join(HOOK_TEMP, 'outer-'));
    for (const [name, text] of Object.entries(options.outerFiles || {})) fs.writeFileSync(path.join(outer, name), text);
    const repo = path.join(outer, 'repo');
    fs.mkdirSync(repo);
    const init = spawnSync('git', ['init', '-q', repo], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(init.status, 0, init.stderr);
    const binFolder = path.join(repo, 'node_modules', '.bin');
    fs.mkdirSync(binFolder, { recursive: true });
    for (const name of TOOLS) writeStub(binFolder, name);
    const edited = path.join(repo, 'src', 'deep', 'file.ts');
    for (const [name, text] of Object.entries({ 'src/deep/file.ts': 'const x = 1;\n', ...projectFiles })) {
      fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
      fs.writeFileSync(path.join(repo, name), text);
    }
    const sentPath = options.lowerCaseDrive && process.platform === 'win32' ? `${edited[0].toLowerCase()}${edited.slice(1)}` : edited;
    const input = JSON.stringify({ tool_input: { file_path: sentPath }, session_id: 'post-edit-test' });
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: hookEnvironment(HOOK_TEMP), cwd: repo });
    assert.equal(result.status, 0, result.stderr);
    return TOOLS.filter(name => fs.existsSync(path.join(repo, `ran-${name}.txt`)));
  }

  test('post-edit-write runs no hoisted formatter in a project without any config', () => {
    assert.deepEqual(toolsRunAfterEdit({ 'package.json': '{"name":"x"}' }), []);
  });

  test('post-edit-write runs prettier for .prettierrc*, prettier.config.* or a prettier key in package.json, found above the file', () => {
    assert.deepEqual(toolsRunAfterEdit({ '.prettierrc.json': '{}' }), ['prettier']);
    assert.deepEqual(toolsRunAfterEdit({ 'prettier.config.js': 'module.exports = {};' }), ['prettier']);
    assert.deepEqual(toolsRunAfterEdit({ 'package.json': '{"name":"x","prettier":{"semi":false}}' }), ['prettier']);
    assert.deepEqual(toolsRunAfterEdit({ 'src/.prettierrc': '{}' }), ['prettier']);
  });

  test('post-edit-write runs eslint for eslint.config.* or .eslintrc*, and biome for biome.json(c) when eslint has no config', () => {
    assert.deepEqual(toolsRunAfterEdit({ 'eslint.config.js': 'module.exports = [];' }), ['eslint']);
    assert.deepEqual(toolsRunAfterEdit({ '.eslintrc.json': '{}' }), ['eslint']);
    assert.deepEqual(toolsRunAfterEdit({ 'biome.json': '{}' }), ['biome']);
    assert.deepEqual(toolsRunAfterEdit({ 'biome.jsonc': '{}' }), ['biome']);
    assert.deepEqual(toolsRunAfterEdit({ 'eslint.config.js': 'module.exports = [];', 'biome.json': '{}' }), ['eslint']);
  });

  test('post-edit-write runs eslint for an eslintConfig key in package.json', () => {
    assert.deepEqual(toolsRunAfterEdit({ 'package.json': '{"name":"x","eslintConfig":{"root":true}}' }), ['eslint']);
  });

  test('post-edit-write ignores a config above the repo root, also for a path with a lower-case drive letter', () => {
    const outerFiles = { '.prettierrc': '{}', '.eslintrc.json': '{}', 'biome.json': '{}' };
    assert.deepEqual(toolsRunAfterEdit({ 'package.json': '{"name":"x"}' }, { outerFiles }), []);
    assert.deepEqual(toolsRunAfterEdit({ 'package.json': '{"name":"x"}' }, { outerFiles, lowerCaseDrive: true }), []);
    assert.deepEqual(toolsRunAfterEdit({ '.prettierrc': '{}' }, { outerFiles, lowerCaseDrive: true }), ['prettier']);
  });

  const WRITE = { content: 'written' };

  // toolInput: the fields besides file_path; a file the call creates carries its content (a Write, also a patch's Add File) or old_string '' (an Edit that creates the file)
  function runHook(filePath, cwd, toolInput = {}) {
    const input = JSON.stringify({ tool_input: { file_path: filePath, ...toolInput }, session_id: 'post-edit-test' });
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: hookEnvironment(HOOK_TEMP), cwd });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }

  function git(repo, args) {
    const result = spawnSync('git', ['-C', repo, '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    assert.equal(result.status, 0, result.stderr);
  }

  // A repo whose docs/ files are committed with CRLF (core.autocrlf off in the repo, so the index keeps CRLF).
  function crlfRepo(attributes) {
    const repo = fs.mkdtempSync(path.join(HOOK_TEMP, 'eol-'));
    git(repo, ['init', '-q']);
    git(repo, ['config', 'core.autocrlf', 'false']);
    fs.mkdirSync(path.join(repo, 'docs'));
    fs.writeFileSync(path.join(repo, 'docs', 'a.md'), 'one\r\ntwo\r\n');
    fs.writeFileSync(path.join(repo, 'docs', 'b.md'), 'three\r\n');
    if (attributes) fs.writeFileSync(path.join(repo, '.gitattributes'), attributes);
    git(repo, ['add', '.']);
    git(repo, ['-c', 'user.email=t@example.com', '-c', 'user.name=T', 'commit', '-q', '-m', 'init']);
    return repo;
  }

  test('post-edit-write gives a new LF file the CRLF of its folder\'s tracked files; tracked files and attributes decide for themselves', () => {
    const repo = crlfRepo();
    const fresh = path.join(repo, 'docs', 'new.md');
    fs.writeFileSync(fresh, 'x\ny\n');
    runHook(fresh, repo, WRITE);
    assert.equal(fs.readFileSync(fresh, 'utf8'), 'x\r\ny\r\n');
    // a byte that is no UTF-8 (Windows-1252 é) stays as it is
    const latin = path.join(repo, 'docs', 'latin.md');
    fs.writeFileSync(latin, Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]));
    runHook(latin, repo, WRITE);
    assert.deepEqual([...fs.readFileSync(latin)], [0x63, 0x61, 0x66, 0xe9, 0x0d, 0x0a]);
    // a shell script, a #! file and a file of another extension than the CRLF neighbours keep LF
    for (const [name, text] of [['build.sh', 'echo x\n'], ['run.md', '#!/usr/bin/env node\nx\n'], ['notes.txt', 'x\n']]) {
      const file = path.join(repo, 'docs', name);
      fs.writeFileSync(file, text);
      runHook(file, repo, WRITE);
      assert.equal(fs.readFileSync(file, 'utf8'), text, name);
    }
    // a tracked file keeps what it has
    fs.writeFileSync(path.join(repo, 'docs', 'a.md'), 'lf\n');
    runHook(path.join(repo, 'docs', 'a.md'), repo, WRITE);
    assert.equal(fs.readFileSync(path.join(repo, 'docs', 'a.md'), 'utf8'), 'lf\n');
    // an Edit (no content, old_string not empty) creates no file, so its file keeps LF
    const edited = path.join(repo, 'docs', 'edited.md');
    fs.writeFileSync(edited, 'x\n');
    runHook(edited, repo, { old_string: 'x', new_string: 'y' });
    assert.equal(fs.readFileSync(edited, 'utf8'), 'x\n');
    // an Edit with old_string '' (creates the file) does
    runHook(edited, repo, { old_string: '', new_string: 'x\n' });
    assert.equal(fs.readFileSync(edited, 'utf8'), 'x\r\n');
    // an eol attribute already decides
    const withAttributes = crlfRepo('*.md eol=lf\n');
    const attributed = path.join(withAttributes, 'docs', 'new.md');
    fs.writeFileSync(attributed, 'x\n');
    runHook(attributed, withAttributes, WRITE);
    assert.equal(fs.readFileSync(attributed, 'utf8'), 'x\n');
  });

  test('post-edit-write notes a wip.md that grew into a log; a short one gets no note', () => {
    const memory = path.join(fs.mkdtempSync(path.join(HOOK_TEMP, 'wip-')), 'memory');
    fs.mkdirSync(memory);
    const wip = path.join(memory, 'wip.md');
    fs.writeFileSync(wip, '| Task | State |\n|---|---|\n| T1 | building |\n');
    assert.equal(runHook(wip, memory), '');
    fs.writeFileSync(wip, `| Task | State |\n|---|---|\n| T1 | ${'long note '.repeat(60)} |\n`);
    const note = JSON.parse(runHook(wip, memory)).hookSpecificOutput.additionalContext;
    assert.match(note, /^wip\.md is \d+ KB with 1 line\(s\) over 400 characters: keep only the in-flight table/);
  });

  // Fake tools first on PATH: each logs its arguments to calls-<name>.txt and its working directory to cwd-<name>.txt beside
  // it and prints the given lines.
  // logCalls false for pwsh: its arguments hold a script that a .cmd file cannot echo safely.
  function writeFakeTool(folder, name, { output = [], exitCode = 0, logCalls = true } = {}) {
    if (process.platform === 'win32') {
      const echoes = output.map(line => `echo ${line}`).join('\r\n');
      const logLine = logCalls ? `echo %*>>"%~dp0calls-${name}.txt"\r\ncd>>"%~dp0cwd-${name}.txt"\r\n` : '';
      fs.writeFileSync(path.join(folder, `${name}.cmd`), `@echo off\r\n${logLine}${echoes}\r\nexit /b ${exitCode}\r\n`);
      return;
    }
    const echoes = output.map(line => `echo '${line}'`).join('\n');
    const logLine = logCalls ? `echo "$@" >> "$(dirname "$0")/calls-${name}.txt"\npwd >> "$(dirname "$0")/cwd-${name}.txt"\n` : '';
    const stub = path.join(folder, name);
    fs.writeFileSync(stub, `#!/bin/sh\n${logLine}${echoes}\nexit ${exitCode}\n`);
    fs.chmodSync(stub, 0o755);
  }

  const callsOf = (folder, name) => {
    const log = path.join(folder, `calls-${name}.txt`);
    return fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean) : [];
  };

  // The folders the fake tool ran in, relative to the repo ('' for its root).
  const foldersOf = (repo, folder, name) => {
    const log = path.join(folder, `cwd-${name}.txt`);
    if (!fs.existsSync(log)) return [];
    const root = fs.realpathSync.native(repo);
    return fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean)
      .map(line => path.relative(root, fs.realpathSync.native(line)).replaceAll(path.sep, '/'));
  };

  // A repo holding the given files, and a tools folder with the given fake tools on PATH. edit() runs the hook on a file.
  function projectWithFakeTools(projectFiles, tools) {
    const repo = fs.mkdtempSync(path.join(HOOK_TEMP, 'fake-'));
    assert.equal(spawnSync('git', ['init', '-q', repo], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS }).status, 0);
    const toolsFolder = path.join(repo, 'fake-tools');
    fs.mkdirSync(toolsFolder);
    for (const [name, options] of Object.entries(tools)) writeFakeTool(toolsFolder, name, options);
    for (const [name, text] of Object.entries(projectFiles)) {
      fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
      fs.writeFileSync(path.join(repo, name), text);
    }
    const edit = (file, sessionId = 'fake-tools-test') => {
      const input = JSON.stringify({ tool_input: { file_path: path.join(repo, file), old_string: 'a', new_string: 'b' }, session_id: sessionId });
      const environment = hookEnvironment(HOOK_TEMP, { PATH: `${toolsFolder}${path.delimiter}${process.env.PATH}` });
      return spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment, cwd: repo });
    };
    return { repo, toolsFolder, edit };
  }

  const contextOf = result => (result.stdout.trim() === '' ? '' : JSON.parse(result.stdout).hookSpecificOutput.additionalContext);

  test('post-edit-write runs ruff on a .py file only when the project configures ruff (ruff.toml, .ruff.toml or [tool.ruff])', () => {
    const cases = [
      [{ 'pyproject.toml': '[project]\nname = "x"\n' }, 0],
      [{ 'pyproject.toml': '[tool.black]\nline-length = 100\n' }, 0],
      [{ 'ruff.toml': 'line-length = 100\n' }, 2],
      [{ '.ruff.toml': 'line-length = 100\n' }, 2],
      [{ 'pyproject.toml': '[tool.ruff]\nline-length = 100\n' }, 2],
      [{ 'pyproject.toml': '[tool.ruff.lint]\nselect = ["E"]\n' }, 2],
    ];
    for (const [files, expectedCalls] of cases) {
      const project = projectWithFakeTools({ 'src/a.py': 'x = 1\n', ...files }, { ruff: {} });
      const result = project.edit('src/a.py');
      assert.equal(result.status, 0, result.stderr);
      const calls = callsOf(project.toolsFolder, 'ruff');
      assert.equal(calls.length, expectedCalls, JSON.stringify(files));
      if (expectedCalls > 0) {
        assert.match(calls[0], /^format /);
        // an import added before its first use is reported, not removed
        assert.match(calls[1], /^check --fix --unfixable F401 /);
      }
    }
  });

  // Edits web/src/a.ts in a project with the given files and the fake tool in <binParent>/node_modules/.bin; returns the
  // folders that tool ran in and the files it got with --ignore-path, all relative to the repo. `hoisted`: the root has
  // the tool too.
  function toolRunAfterEdit(projectFiles, binParent, name, { hoisted = false } = {}) {
    const project = projectWithFakeTools({ 'web/src/a.ts': 'const x = 1;\n', ...projectFiles }, {});
    const binFolder = path.join(project.repo, binParent, 'node_modules', '.bin');
    for (const folder of hoisted ? [binFolder, path.join(project.repo, 'node_modules', '.bin')] : [binFolder]) {
      fs.mkdirSync(folder, { recursive: true });
      writeFakeTool(folder, name);
    }
    const result = project.edit('web/src/a.ts');
    assert.equal(result.status, 0, result.stderr);
    const ignoreFiles = callsOf(binFolder, name).flatMap(call => call.split('--ignore-path').slice(1))
      .map(argument => path.relative(project.repo, argument.trim().replace(/^"|"$/g, '')).replaceAll(path.sep, '/'));
    return { folders: foldersOf(project.repo, binFolder, name), ignoreFiles };
  }

  const toolFoldersAfterEdit = (...project) => toolRunAfterEdit(...project).folders;

  test('post-edit-write finds a tool installed in a subfolder of the repo and runs it in the folder that holds its node_modules', () => {
    assert.deepEqual(toolFoldersAfterEdit({ 'web/.prettierrc': '{}' }, 'web', 'prettier'), ['web']);
    assert.deepEqual(toolFoldersAfterEdit({ '.prettierrc': '{}' }, 'web', 'prettier'), ['web']);
    assert.deepEqual(toolFoldersAfterEdit({ 'web/eslint.config.js': 'module.exports = [];' }, 'web', 'eslint'), ['web']);
    assert.deepEqual(toolFoldersAfterEdit({ 'eslint.config.js': 'module.exports = [];' }, 'web', 'eslint'), ['web']);
    // the one nearest to the file wins over a hoisted one
    const project = projectWithFakeTools({ '.prettierrc': '{}', 'web/src/a.ts': 'const x = 1;\n' }, {});
    const binFolders = ['.', 'web'].map(folder => path.join(project.repo, folder, 'node_modules', '.bin'));
    for (const binFolder of binFolders) {
      fs.mkdirSync(binFolder, { recursive: true });
      writeFakeTool(binFolder, 'prettier');
    }
    assert.equal(project.edit('web/src/a.ts').status, 0);
    assert.deepEqual(binFolders.map(binFolder => callsOf(binFolder, 'prettier').length), [0, 1]);
    // a tool above the repo is none of the project's
    const inner = projectWithFakeTools({ 'inner/.prettierrc': '{}', 'inner/a.ts': 'const x = 1;\n' }, {});
    assert.equal(spawnSync('git', ['init', '-q', path.join(inner.repo, 'inner')], { timeout: RUN_TIMEOUT_MS }).status, 0);
    const outerBin = path.join(inner.repo, 'node_modules', '.bin');
    fs.mkdirSync(outerBin, { recursive: true });
    writeFakeTool(outerBin, 'prettier');
    assert.equal(inner.edit('inner/a.ts').status, 0);
    assert.deepEqual(callsOf(outerBin, 'prettier'), []);
  });

  test('post-edit-write runs a hoisted eslint or biome in the folder of the nearest eslint.config.* or biome.json(c), and an .eslintrc eslint where its ignore file is', () => {
    assert.deepEqual(toolFoldersAfterEdit({ 'web/eslint.config.mjs': 'export default [];' }, '.', 'eslint'), ['web']);
    assert.deepEqual(toolFoldersAfterEdit({ 'eslint.config.mjs': 'export default [];' }, '.', 'eslint'), ['']);
    assert.deepEqual(toolFoldersAfterEdit({ 'web/biome.jsonc': '{}' }, '.', 'biome'), ['web']);
    assert.deepEqual(toolFoldersAfterEdit({ 'biome.json': '{}' }, '.', 'biome'), ['']);
    // eslint reads .eslintignore only from the working directory; the one beside its node_modules counts first
    assert.deepEqual(toolFoldersAfterEdit({ '.eslintignore': 'web/src/gen\n', 'web/.eslintrc.json': '{}' }, '.', 'eslint'), ['']);
    assert.deepEqual(toolFoldersAfterEdit({ '.eslintignore': 'web/src/gen\n', 'web/.eslintignore': 'dist\n', '.eslintrc.json': '{}' }, '.', 'eslint'), ['']);
    assert.deepEqual(toolFoldersAfterEdit({ 'web/.eslintignore': 'dist\n', '.eslintrc.json': '{}' }, '.', 'eslint'), ['web']);
  });

  test('post-edit-write runs the .eslintrc eslint of a subfolder where the ignore file is, so an ignored file stays as it is', () => {
    for (const hoisted of [false, true]) {
      const ranIn = projectFiles => toolFoldersAfterEdit(projectFiles, 'web', 'eslint', { hoisted });
      assert.deepEqual(ranIn({ '.eslintignore': 'web/src\n', 'web/.eslintrc.json': '{}' }), ['']);
      assert.deepEqual(ranIn({ '.eslintignore': 'web/src\n', 'web/.eslintignore': 'dist\n', 'web/.eslintrc.json': '{}' }), ['web']);
      assert.deepEqual(ranIn({ 'package.json': '{"eslintIgnore":["web/src"]}', 'web/.eslintrc.json': '{}' }), ['']);
      // eslint.config.* holds its own ignores
      assert.deepEqual(ranIn({ '.eslintignore': 'web/src\n', 'web/eslint.config.mjs': 'export default [];' }), ['web']);
    }
  });

  test('post-edit-write runs prettier in the folder that holds its node_modules, where it finds its plugins, and names the ignore files of the other folders', () => {
    const ran = (binParent, ignoreNames) => {
      const ignoreFiles = Object.fromEntries(ignoreNames.map(name => [name, 'dist\n']));
      return toolRunAfterEdit({ '.prettierrc': '{}', ...ignoreFiles }, binParent, 'prettier');
    };
    // [ignore files in the project, the ones named]; the last one is the only one prettier 2 reads
    const packageCases = [
      [[], []],
      [['web/.gitignore', 'web/.prettierignore'], []],
      [['.prettierignore'], ['.prettierignore']],
      [['.gitignore'], ['.gitignore']],
      [['.gitignore', 'web/.gitignore', 'web/.prettierignore'], ['.gitignore', 'web/.gitignore', 'web/.prettierignore']],
      [['.prettierignore', 'web/.prettierignore', 'web/src/.prettierignore'], ['.prettierignore', 'web/src/.prettierignore', 'web/.prettierignore']],
    ];
    for (const [present, named] of packageCases) assert.deepEqual(ran('web', present), { folders: ['web'], ignoreFiles: named }, present.join());
    const hoistedCases = [
      [['.gitignore', '.prettierignore'], []],
      [['web/.prettierignore'], ['web/.prettierignore']],
      [['.prettierignore', 'web/.prettierignore'], ['web/.prettierignore', '.prettierignore']],
      [['.gitignore', 'web/.prettierignore'], ['.gitignore', 'web/.prettierignore']],
    ];
    for (const [present, named] of hoistedCases) assert.deepEqual(ran('.', present), { folders: [''], ignoreFiles: named }, present.join());
  });

  test('post-edit-write runs the ruff of the nearest .venv', { skip: process.platform === 'win32' && 'a script cannot stand in for ruff.exe' }, () => {
    const project = projectWithFakeTools({ 'api/ruff.toml': 'line-length = 100\n', 'api/src/a.py': 'x = 1\n' }, { ruff: {} });
    const venvFolder = path.join(project.repo, 'api', '.venv', 'Scripts');
    fs.mkdirSync(venvFolder, { recursive: true });
    writeFakeTool(venvFolder, 'ruff.exe');
    assert.equal(project.edit('api/src/a.py').status, 0);
    assert.equal(callsOf(venvFolder, 'ruff.exe').length, 2);
    assert.deepEqual(callsOf(project.toolsFolder, 'ruff'), []);
  });

  test('post-edit-write runs gofmt -w on .go files', () => {
    const project = projectWithFakeTools({ 'src/a.go': 'package a\n' }, { gofmt: {} });
    assert.equal(project.edit('src/a.go').status, 0);
    assert.match(callsOf(project.toolsFolder, 'gofmt').join('\n'), /^-w .*a\.go/);
  });

  // A stand-in for rustfmt that formats its stdin to stdout ("fn  a" => "fn a") and logs each run's arguments, working
  // directory and stdin. `body` replaces the formatting.
  function writeFakeRustfmt(folder, body = "process.stdout.write(text.replace(/fn {2,}/g, 'fn '));") {
    const script = path.join(folder, 'fake-rustfmt.cjs');
    fs.writeFileSync(script, `const fs = require('fs');
      const text = fs.readFileSync(0, 'utf8');
      const run = { args: process.argv.slice(2).join(' '), cwd: process.cwd(), text };
      fs.appendFileSync(__dirname + '/rustfmt-runs.jsonl', JSON.stringify(run) + '\\n');
      ${body}\n`);
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(folder, 'rustfmt.cmd'), `@"${process.execPath}" "%~dp0fake-rustfmt.cjs" %*\r\n`);
      return;
    }
    fs.writeFileSync(path.join(folder, 'rustfmt'), `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/fake-rustfmt.cjs" "$@"\n`);
    fs.chmodSync(path.join(folder, 'rustfmt'), 0o755);
  }

  // Edits src/main.rs in a project with the given files and the stand-in for rustfmt; returns the hook's result, the one
  // run of rustfmt (undefined for none) and the file's text afterwards.
  function rustEdit(projectFiles, body) {
    const project = projectWithFakeTools({ 'src/main.rs': 'mod other;\nfn  main() {}\n', ...projectFiles }, {});
    writeFakeRustfmt(project.toolsFolder, body);
    const result = project.edit('src/main.rs');
    const log = path.join(project.toolsFolder, 'rustfmt-runs.jsonl');
    const runs = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
    assert.ok(runs.length <= 1, 'one run per edit');
    return { result, run: runs[0], repo: project.repo, text: fs.readFileSync(path.join(project.repo, 'src', 'main.rs'), 'utf8') };
  }

  test('post-edit-write gives rustfmt only the edited file\'s text, in its folder, and writes the result back', () => {
    const { result, run, repo, text } = rustEdit({ 'src/other.rs': 'pub fn  g() {}\n' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(run.text, 'mod other;\nfn  main() {}\n');
    assert.doesNotMatch(run.args, /main\.rs/, 'a file argument would format the modules it declares too');
    assert.equal(fs.realpathSync.native(run.cwd), fs.realpathSync.native(path.join(repo, 'src')), 'rustfmt.toml is searched from there');
    assert.equal(text, 'mod other;\nfn main() {}\n');
    assert.equal(fs.readFileSync(path.join(repo, 'src', 'other.rs'), 'utf8'), 'pub fn  g() {}\n');
  });

  test('post-edit-write leaves a .rs file as it is when rustfmt fails or prints nothing', () => {
    const failed = rustEdit({}, "process.stdout.write('half'); console.error('error: unclosed delimiter'); process.exitCode = 1;");
    assert.equal(failed.result.status, 2);
    assert.match(failed.result.stderr, /rustfmt\S* failed on .*main\.rs \(exit 1\):\nerror: unclosed delimiter/);
    assert.equal(failed.text, 'mod other;\nfn  main() {}\n');
    const silent = rustEdit({}, '');
    assert.equal(silent.result.status, 0, silent.result.stderr);
    assert.equal(silent.text, 'mod other;\nfn  main() {}\n');
  });

  test('post-edit-write tells rustfmt the edition of the crate, as cargo fmt does', () => {
    const cases = [
      [{ 'Cargo.toml': '[package]\nname = "x"\nedition = "2018" # old\n' }, '2018'],
      [{ 'Cargo.toml': '[package]\r\nname = "x"\r\nedition = \'2024\'\r\n[dependencies]\r\n' }, '2024'],
      [{ 'src/Cargo.toml': '[package]\nedition.workspace = true\n', 'Cargo.toml': '[workspace]\nmembers = ["src"]\n\n[workspace.package]\nedition = "2021"\n' }, '2021'],
      [{ 'src/Cargo.toml': '[package]\nedition = { workspace = true }\n', 'Cargo.toml': '[workspace.package]\nedition = "2024"\n' }, '2024'],
      // no edition key: cargo and rustfmt both take 2015; another table's edition is not the package's
      [{ 'Cargo.toml': '[package]\nname = "x"\n\n[package.metadata.tool]\nedition = "2021"\n' }, null],
      // the project's rustfmt.toml decides where no Cargo.toml does
      [{ 'rustfmt.toml': 'edition = "2018"\n' }, null],
      [{ 'src/.rustfmt.toml': 'max_width = 80\n' }, '2021'],
      [{}, '2021'],
    ];
    for (const [files, expected] of cases) {
      const { result, run } = rustEdit(files);
      assert.equal(result.status, 0, result.stderr);
      assert.equal((/--edition (\S+)/.exec(run.args) || [])[1] || null, expected, JSON.stringify(files));
    }
  });

  test('post-edit-write keeps the line endings of a .rs file, unless the project\'s rustfmt.toml sets them', () => {
    const styleOf = files => (/--config newline_style=(\S+)/.exec(rustEdit(files).run.args) || [])[1] || null;
    assert.equal(styleOf({}), 'Unix');
    assert.equal(styleOf({ 'src/main.rs': 'fn main() {\r\n}\r\n' }), 'Windows');
    assert.equal(styleOf({ 'src/main.rs': 'fn main() {\r\n}\r\n', 'rustfmt.toml': 'newline_style = "Auto"\n' }), 'Windows');
    assert.equal(styleOf({ 'src/main.rs': 'fn main() {\r\n}\r\n', 'rustfmt.toml': 'newline_style = "Unix"\n' }), null);
  });

  test('post-edit-write shows the first 20 findings of PSScriptAnalyzer with the count of the rest, and sends none of them twice', () => {
    const findings = Array.from({ length: 25 }, (unused, index) => `Warning line ${index + 1} PSAvoidUsingPositionalParameters: finding number ${index}`);
    const project = projectWithFakeTools({ 'tool.ps1': 'Write-Output 1\n' }, { pwsh: { output: findings, logCalls: false } });
    const first = project.edit('tool.ps1', 'ps-findings');
    assert.equal(first.status, 0, first.stderr);
    const context = contextOf(first);
    assert.match(context, /^PSScriptAnalyzer findings in .*tool\.ps1 \(information; may predate this edit\):\n/);
    assert.equal(context.split('\n').filter(line => line.startsWith('Warning')).length, 20);
    assert.match(context, /\n\(\+5 more\)$/);
    // the same findings again (the lines moved): nothing is sent
    const second = project.edit('tool.ps1', 'ps-findings');
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.stdout.trim(), '');
    // another session sees them again
    assert.match(contextOf(project.edit('tool.ps1', 'ps-findings-other')), /finding number 0/);
    // a new finding comes alone, with the count of the unchanged ones
    writeFakeTool(project.toolsFolder, 'pwsh', { output: [...findings, 'Warning line 30 PSAvoidUsingCmdletAliases: a new finding'], logCalls: false });
    const third = contextOf(project.edit('tool.ps1', 'ps-findings'));
    assert.match(third, /a new finding\n\(25 earlier findings unchanged\)$/);
    assert.doesNotMatch(third, /finding number/);
  });

  // Edits src/a.js once per list of eslint findings (the same session); returns the note after each edit, split into its lines.
  function notesAfterEdits(sessionId, findingLists) {
    const project = projectWithFakeTools({ 'eslint.config.js': 'module.exports = [];\n', 'src/a.js': 'a\n' }, {});
    const binFolder = path.join(project.repo, 'node_modules', '.bin');
    fs.mkdirSync(binFolder, { recursive: true });
    return findingLists.map(output => {
      writeFakeTool(binFolder, 'eslint', { output, exitCode: output.length > 0 ? 1 : 0 });
      const result = project.edit('src/a.js', sessionId);
      assert.equal(result.status, 0, result.stderr);
      const note = contextOf(result);
      return note === '' ? [] : note.split('\n').slice(1);
    });
  }

  test('post-edit-write sends a new finding whose text equals one already sent, and no old one again', () => {
    const anyAt = line => `${line}:1 error Unexpected any no-explicit-any`;
    const notes = notesAfterEdits('equal-findings', [
      [anyAt(1)],
      [anyAt(1), anyAt(5), anyAt(9)],
      [anyAt(1), anyAt(5), anyAt(9)],
      [anyAt(2), anyAt(6)],
      [anyAt(2), anyAt(4), anyAt(6)],
    ]);
    assert.deepEqual(notes[0], [anyAt(1)]);
    assert.deepEqual(notes[1], [anyAt(5), anyAt(9), '(1 earlier findings unchanged)']);
    assert.deepEqual(notes[2], []);
    assert.deepEqual(notes[3], [], 'fewer of them, moved: nothing new');
    assert.deepEqual(notes[4], [anyAt(4), '(2 earlier findings unchanged)'], 'one fixed and one added later counts as new');
    // 20 of 25 shown, 5 only counted
    const many = Array.from({ length: 25 }, (unused, index) => anyAt(index + 1));
    assert.deepEqual(notesAfterEdits('equal-findings-shown-left', [many, many.slice(0, 5)])[1], [], 'only shown ones are left');
    assert.deepEqual(notesAfterEdits('equal-findings-counted-left', [many, many.slice(0, 22)])[1],
      [...many.slice(20, 22), '(20 earlier findings unchanged)'], 'the counted ones that are left, no shown one');
  });

  test('post-edit-write sends the findings it only counted as (+n more) once one of the shown ones is gone', () => {
    const findings = Array.from({ length: 45 }, (unused, index) => `${index + 1}:1 error finding number ${index}`);
    const notes = notesAfterEdits('counted-findings', [findings, findings, findings.slice(1), findings.slice(1), findings.slice(40), findings.slice(40)]);
    assert.deepEqual(notes[0], [...findings.slice(0, 20), '(+25 more)']);
    assert.deepEqual(notes[1], [], 'the same findings again: nothing');
    assert.deepEqual(notes[2], [...findings.slice(20, 40), '(+5 more)', '(19 earlier findings unchanged)']);
    assert.deepEqual(notes[3], []);
    assert.deepEqual(notes[4], findings.slice(40));
    assert.deepEqual(notes[5], []);
  });

  test('post-edit-write sends the findings of a lint step that exits 1 as context; a formatter that fails, or a lint step that crashes, exits 2', () => {
    const lintFiles = { 'eslint.config.js': 'module.exports = [];\n', 'src/a.js': 'a\n' };
    const project = projectWithFakeTools(lintFiles, {});
    const binFolder = path.join(project.repo, 'node_modules', '.bin');
    fs.mkdirSync(binFolder, { recursive: true });
    writeFakeTool(binFolder, 'eslint', { output: ['3:1 error no-undef x is not defined'], exitCode: 1 });
    const found = project.edit('src/a.js', 'lint-findings');
    assert.equal(found.status, 0, found.stderr);
    assert.match(contextOf(found), /^eslint\S* findings in .*a\.js \(information; may predate this edit\):\n3:1 error no-undef x is not defined$/);
    assert.equal(project.edit('src/a.js', 'lint-findings').stdout.trim(), '', 'the same finding is not sent again');
    writeFakeTool(binFolder, 'eslint', { output: ['config is broken'], exitCode: 2 });
    const crashed = project.edit('src/a.js', 'lint-crash');
    assert.equal(crashed.status, 2);
    assert.match(crashed.stderr, /eslint\S* failed on .*a\.js \(exit 2\):\nconfig is broken/);
    // a formatter's exit 1 stays a failure
    const formatted = projectWithFakeTools({ '.prettierrc': '{}\n', 'a.md': 'a\n' }, {});
    const formatterBin = path.join(formatted.repo, 'node_modules', '.bin');
    fs.mkdirSync(formatterBin, { recursive: true });
    writeFakeTool(formatterBin, 'prettier', { output: ['syntax problem'], exitCode: 1 });
    const failed = formatted.edit('a.md');
    assert.equal(failed.status, 2);
    assert.match(failed.stderr, /prettier\S* failed on .*a\.md \(exit 1\):\nsyntax problem/);
  });
});
