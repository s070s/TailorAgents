// Tests of the parity checker (skill reverse-engineer) and the workspace script: both are bundled
// standard-library Python scripts, run the same way as in re-scripts.test.mjs, in temp folders only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import reArtifacts from '../../core/hooks/cc/re-artifacts.js';
import { ALL_CLIENTS, SCRATCH_BASE, renderClients } from '../support/rendered-clients.mjs';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILLS_DIR = path.join(REPO_DIR, 'core', 'skills');
// Both scripts hold the client's temp folder name as a slot, so the tests run rendered copies (Claude's unless said).
const RENDERS = renderClients(ALL_CLIENTS);
const scriptsDirOf = render => path.join(render.treeDir, 'skills', 'reverse-engineer', 'scripts');
const CLAUDE_SCRIPTS_DIR = scriptsDirOf(RENDERS.find(render => render.id === 'claude'));
const PARITY_SCRIPT = path.join(CLAUDE_SCRIPTS_DIR, 'parity.py');
const WORKSPACE_SCRIPT = path.join(CLAUDE_SCRIPTS_DIR, 're_workspace.py');
const SCRIPT_TIMEOUT_MS = 120000;
const EXIT_MATCH = 0;
const EXIT_DIFFERENT = 1;
const EXIT_CANNOT = 2;

const UV_AVAILABLE = spawnSync('uv', ['--version'], { encoding: 'utf8', shell: false }).status === 0;
const PYTHON_AVAILABLE = UV_AVAILABLE && spawnSync('uv', ['python', 'find'], { encoding: 'utf8', shell: false, timeout: SCRIPT_TIMEOUT_MS }).status === 0;
const SKIP_REASON = PYTHON_AVAILABLE ? false : UV_AVAILABLE ? 'uv finds no Python on this PC (it would download one)' : 'uv is not installed (toolkit essential)';
// The programs under test are tiny Python scripts run by the same interpreter the scripts use.
const PYTHON_FOR_CASES = process.platform === 'win32' ? 'python' : 'python3';
const PYTHON_CASES_AVAILABLE = spawnSync(PYTHON_FOR_CASES, ['--version'], { encoding: 'utf8', shell: false }).status === 0;

// Every folder made here is removed when the file's tests are done.
const createdDirs = [];
after(() => {
  for (const directory of createdDirs) fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
});

function makeTempDir() {
  const directory = fs.mkdtempSync(path.join(SCRATCH_BASE, 'test-re-verify-'));
  createdDirs.push(directory);
  return directory;
}

// Python prints \r\n on Windows; the tests compare lines.
const withUnixLineEnds = text => (text || '').replaceAll('\r\n', '\n');

function runScript(scriptPath, args, { cwd, env } = {}) {
  const result = spawnSync('uv', ['run', '--no-project', 'python', '-I', scriptPath, ...args], {
    encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, cwd, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...env },
  });
  return { code: result.status, stdout: withUnixLineEnds(result.stdout), stderr: withUnixLineEnds(result.stderr) };
}

function writeFile(directory, name, content) {
  const filePath = path.join(directory, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
  return filePath;
}

test('parity bytes: equal files, a different byte with offset, a prefix', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const first = writeFile(dir, 'a.bin', Buffer.from([1, 2, 3, 4, 5]));
  const same = writeFile(dir, 'same.bin', Buffer.from([1, 2, 3, 4, 5]));
  const other = writeFile(dir, 'b.bin', Buffer.from([1, 2, 3, 9, 5]));
  const prefix = writeFile(dir, 'c.bin', Buffer.from([1, 2, 3]));
  assert.equal(runScript(PARITY_SCRIPT, ['bytes', first, same]).code, EXIT_MATCH);
  const different = runScript(PARITY_SCRIPT, ['bytes', first, other]);
  assert.equal(different.code, EXIT_DIFFERENT);
  assert.match(different.stdout, /offset 3 \(0x3\)/);
  assert.match(different.stdout, /01 02 03 04 05/);
  assert.match(different.stdout, /01 02 03 09 05/);
  const shorter = runScript(PARITY_SCRIPT, ['bytes', first, prefix]);
  assert.equal(shorter.code, EXIT_DIFFERENT);
  assert.match(shorter.stdout, /prefix/);
  assert.equal(runScript(PARITY_SCRIPT, ['bytes', first, path.join(dir, 'missing.bin')]).code, EXIT_CANNOT);
});

test('parity tree: missing, extra and different files; equal folders match', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  writeFile(dir, 'a/same.txt', 'x');
  writeFile(dir, 'a/sub/only-a.txt', 'a');
  writeFile(dir, 'a/changed.txt', 'one');
  writeFile(dir, 'b/same.txt', 'x');
  writeFile(dir, 'b/only-b.txt', 'b');
  writeFile(dir, 'b/changed.txt', 'two');
  const result = runScript(PARITY_SCRIPT, ['tree', path.join(dir, 'a'), path.join(dir, 'b')]);
  assert.equal(result.code, EXIT_DIFFERENT);
  assert.match(result.stdout, /missing in B: sub\/only-a\.txt/);
  assert.match(result.stdout, /extra in B: only-b\.txt/);
  assert.match(result.stdout, /different: changed\.txt/);
  assert.doesNotMatch(result.stdout, /same\.txt/);
  writeFile(dir, 'c/same.txt', 'x');
  writeFile(dir, 'd/same.txt', 'x');
  assert.equal(runScript(PARITY_SCRIPT, ['tree', path.join(dir, 'c'), path.join(dir, 'd')]).code, EXIT_MATCH);
});

function makeRunFixture(dir, { originalSource, rebuiltSource, cases, tolerance, timeout }) {
  const original = writeFile(dir, 'original.py', originalSource);
  const rebuilt = writeFile(dir, 'rebuilt.py', rebuiltSource);
  return writeFile(dir, 'cases.json', JSON.stringify({
    original: [PYTHON_FOR_CASES, original], rebuilt: [PYTHON_FOR_CASES, rebuilt], cases, tolerance, timeout,
  }));
}

const ECHO_PROGRAM = (factor) => [
  'import sys',
  'value = float(sys.argv[1])',
  `print("result", value * ${factor})`,
  'open("out.txt", "w").write("total=%s" % (value * 2))',
  'sys.exit(3 if value < 0 else 0)',
].join('\n');

test('parity run: equal programs match, a different exit code, stdout and file differ', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const dir = makeTempDir();
  const cases = [{ name: 'positive', args: ['2'], outputs: ['out.txt'] }, { name: 'negative', args: ['-1'], outputs: ['out.txt'] }];
  const same = makeRunFixture(dir, { originalSource: ECHO_PROGRAM(3), rebuiltSource: ECHO_PROGRAM(3), cases });
  const match = runScript(PARITY_SCRIPT, ['run', same]);
  assert.equal(match.code, EXIT_MATCH, match.stdout + match.stderr);
  assert.match(match.stdout, /2 of 2 cases match/);

  const changed = [
    'import sys', 'value = float(sys.argv[1])', 'print("result", value * 4)',
    'open("out.txt", "w").write("total=%s" % (value * 3))', 'sys.exit(0)',
  ].join('\n');
  const dir2 = makeTempDir();
  const different = makeRunFixture(dir2, { originalSource: ECHO_PROGRAM(3), rebuiltSource: changed, cases });
  const mismatch = runScript(PARITY_SCRIPT, ['run', different]);
  assert.equal(mismatch.code, EXIT_DIFFERENT);
  assert.match(mismatch.stdout, /FAIL negative/);
  assert.match(mismatch.stdout, /exit code 3 vs 0/);
  assert.match(mismatch.stdout, /stdout differs/);
  assert.match(mismatch.stdout, /file out\.txt differs/);
});

test('parity run: numbers inside the tolerance match, outside differ; stdin and input files reach both programs', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const original = 'import sys\nprint("x =", 1.0000001, open("in.txt").read().strip(), sys.stdin.read().strip())';
  const rebuilt = 'import sys\nprint("x =", 1.0000002, open("in.txt").read().strip(), sys.stdin.read().strip())';
  const cases = [{ name: 'numbers', stdin: 'abc', files: { 'in.txt': 'data' } }];
  const dir = makeTempDir();
  const loose = makeRunFixture(dir, { originalSource: original, rebuiltSource: rebuilt, cases, tolerance: 1e-3 });
  assert.equal(runScript(PARITY_SCRIPT, ['run', loose]).code, EXIT_MATCH);
  const strict = runScript(PARITY_SCRIPT, ['run', loose, '--tolerance', '1e-12']);
  assert.equal(strict.code, EXIT_DIFFERENT);
  assert.match(strict.stdout, /stdout differs/);
  const words = makeTempDir();
  const wordCases = makeRunFixture(words, {
    originalSource: 'print("hello 1.0")', rebuiltSource: 'print("jello 1.0")', cases: [{ name: 'words' }], tolerance: 1,
  });
  assert.equal(runScript(PARITY_SCRIPT, ['run', wordCases]).code, EXIT_DIFFERENT);
});

// One case per pair: the original prints (or writes to out.txt) the first text, the rebuild the second.
function makePairFixture(pairs, { inFile = false, ...options } = {}) {
  const source = (side) => {
    const table = JSON.stringify(Object.fromEntries(pairs.map((pair) => [pair.name, pair.texts[side]])));
    return `import json, sys\ntext = json.loads(${JSON.stringify(table)})[sys.argv[1]]\n${inFile ? 'open("out.txt", "w").write(text)' : 'print(text)'}`;
  };
  const cases = pairs.map(({ name, keys }) => ({ name, args: [name], ...(inFile ? { outputs: ['out.txt'] } : {}), ...keys }));
  return makeRunFixture(makeTempDir(), { originalSource: source(0), rebuiltSource: source(1), cases, ...options });
}

function assertCaseLines(result, expected) {
  for (const [name, verdict] of Object.entries(expected)) assert.match(result.stdout, new RegExp(`^${verdict}\\s+${name}(?![\\w-])`, 'm'), result.stdout + result.stderr);
}

test('parity run: tolerance 0 means equal bytes; whole numbers and numbers too large for a float compare as text (R4-SKREB-01)', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const pairs = [
    { name: 'trailing-zero', texts: ['1.50', '1.5'] },
    { name: 'leading-zero', texts: ['007', '7'] },
    { name: 'plus-sign', texts: ['+5', '5'] },
    { name: 'big-id', texts: ['id 9007199254740993', 'id 9007199254740992'] },
    { name: 'count', texts: ['count 10000000', 'count 10000005'] },
    { name: 'infinite', texts: ['1e999', '5'] },
    { name: 'infinite-both', texts: ['1e998', '1e999'] },
    { name: 'close', texts: ['x 1.0000001', 'x 1.0000002'] },
    { name: 'same-infinite', texts: ['1e999 2.5', '1e999 2.5000001'] },
    { name: 'same', texts: ['1.50 007', '1.50 007'] },
  ];
  const fixture = makePairFixture(pairs);
  const exact = runScript(PARITY_SCRIPT, ['run', fixture, '--tolerance', '0']);
  assert.equal(exact.code, EXIT_DIFFERENT);
  assertCaseLines(exact, Object.fromEntries(pairs.map(({ name }) => [name, name === 'same' ? 'ok' : 'FAIL'])));

  const byDefault = runScript(PARITY_SCRIPT, ['run', fixture]);
  assert.equal(byDefault.code, EXIT_DIFFERENT);
  assertCaseLines(byDefault, {
    'trailing-zero': 'ok', 'leading-zero': 'FAIL', 'plus-sign': 'FAIL', 'big-id': 'FAIL', count: 'FAIL', infinite: 'FAIL', 'infinite-both': 'FAIL',
    close: 'ok', 'same-infinite': 'ok', same: 'ok',
  });
  assert.match(byDefault.stdout, /ok\s+close \(equal only within the tolerance: stdout\)/);
  assert.match(byDefault.stdout, /ok\s+same$/m, 'an exact match has no tolerance note');
  assert.match(byDefault.stdout, /FAIL count\n.*stdout differs.*tolerance_whole_numbers/, 'the line names the case key');
});

test('parity run: a written file compares byte for byte, and a case key asks for the tolerance on files and whole numbers (R4-SKREB-01)', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const files = [
    { name: 'whole', texts: ['total=10000000', 'total=10000009'] },
    { name: 'decimal', texts: ['total=1.0000001', 'total=1.0000002'] },
    { name: 'asked', texts: ['total=1.0000001', 'total=1.0000002'], keys: { tolerance_files: true } },
    { name: 'asked-whole', texts: ['total=10000000', 'total=10000009'], keys: { tolerance_files: true } },
    { name: 'asked-both', texts: ['total=10000000', 'total=10000009'], keys: { tolerance_files: true, tolerance_whole_numbers: true } },
  ];
  const written = runScript(PARITY_SCRIPT, ['run', makePairFixture(files, { inFile: true, tolerance: 1e-3 })]);
  assert.equal(written.code, EXIT_DIFFERENT);
  assertCaseLines(written, { whole: 'FAIL', decimal: 'FAIL', asked: 'ok', 'asked-whole': 'FAIL', 'asked-both': 'ok' });
  assert.match(written.stdout, /ok\s+asked \(equal only within the tolerance: file out\.txt\)/);
  assert.match(written.stdout, /FAIL decimal\n.*file out\.txt differs.*tolerance_files/);

  const wholeNumbers = [
    { name: 'near', texts: ['count 10000000', 'count 10000005'], keys: { tolerance_whole_numbers: true } },
    { name: 'far', texts: ['count 10', 'count 11'], keys: { tolerance_whole_numbers: true } },
  ];
  const asked = makePairFixture(wholeNumbers, { tolerance: 1e-3 });
  assertCaseLines(runScript(PARITY_SCRIPT, ['run', asked]), { near: 'ok', far: 'FAIL' });
  assertCaseLines(runScript(PARITY_SCRIPT, ['run', asked, '--tolerance', '0']), { near: 'FAIL', far: 'FAIL' });
  const unstated = runScript(PARITY_SCRIPT, ['run', makePairFixture(wholeNumbers)]);
  assert.equal(unstated.code, EXIT_CANNOT, unstated.stdout);
  assert.match(unstated.stderr, /state a tolerance/);
  for (const bad of ['nan', 'inf', '-1']) assert.equal(runScript(PARITY_SCRIPT, ['run', asked, `--tolerance=${bad}`]).code, EXIT_CANNOT, bad);
});

test('parity run: a per-case timeout fails the case, and compares nothing when both time out', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const sleeper = 'import time\ntime.sleep(30)';
  const quick = 'print("done")';
  const dir = makeTempDir();
  const cases = [{ name: 'slow-rebuilt', timeout: 1 }];
  const onlyRebuilt = makeRunFixture(dir, { originalSource: quick, rebuiltSource: sleeper, cases });
  const result = runScript(PARITY_SCRIPT, ['run', onlyRebuilt]);
  assert.equal(result.code, EXIT_DIFFERENT);
  assert.match(result.stdout, /timeout in the rebuilt only/);
  const dir2 = makeTempDir();
  const both = makeRunFixture(dir2, { originalSource: sleeper, rebuiltSource: sleeper, cases });
  assert.equal(runScript(PARITY_SCRIPT, ['run', both]).code, EXIT_CANNOT);
});

test('parity --parity writes and replaces one row of PARITY.md; funcs without rizin exits 2 with a message', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  const first = writeFile(dir, 'a.bin', 'abc');
  const other = writeFile(dir, 'b.bin', 'abd');
  const same = writeFile(dir, 'c.bin', 'abc');
  const parityFile = path.join(repo, '.agents', 'project', 're', 'PARITY.md');
  const failing = runScript(PARITY_SCRIPT, ['bytes', first, other, '--parity', 'FR-001', '--item', 'header bytes', '--repo', repo]);
  assert.equal(failing.code, EXIT_DIFFERENT);
  assert.match(fs.readFileSync(parityFile, 'utf8'), /\| FR-001 \| header bytes \| red \|/);
  runScript(PARITY_SCRIPT, ['bytes', first, same, '--parity', 'FR-002', '--repo', repo]);
  const fixed = runScript(PARITY_SCRIPT, ['bytes', first, same, '--parity', 'FR-001', '--item', 'header bytes', '--evidence', 'bytes equal', '--repo', repo]);
  assert.equal(fixed.code, EXIT_MATCH);
  const text = fs.readFileSync(parityFile, 'utf8');
  assert.equal(text.match(/\| FR-001 \|/g).length, 1);
  assert.match(text, /\| FR-001 \| header bytes \| green \| bytes equal \|/);
  assert.match(text, /\| FR-002 \|/);
  // the header is the template's text (S7-26)
  const template = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'templates', 'PARITY.md'), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(text.replaceAll('\r\n', '\n').startsWith(template), 'PARITY_HEADER equals templates/PARITY.md');
  // green on a difference is refused and writes nothing (S7-27)
  const refused = runScript(PARITY_SCRIPT, ['bytes', first, other, '--parity', 'FR-003', '--status', 'green', '--repo', repo]);
  assert.equal(refused.code, EXIT_DIFFERENT);
  assert.match(refused.stderr, /green is refused/);
  assert.doesNotMatch(fs.readFileSync(parityFile, 'utf8'), /FR-003/);
  assert.equal(runScript(PARITY_SCRIPT, ['bytes', first, other, '--parity', 'FR-003', '--status', 'yellow', '--repo', repo]).code, EXIT_DIFFERENT);
  assert.match(fs.readFileSync(parityFile, 'utf8'), /\| FR-003 \| bytes \| yellow \|/);
  // a folder with neither .agents/project/re nor .git gets no PARITY.md (S7-27)
  const stray = path.join(dir, 'stray');
  fs.mkdirSync(stray);
  const strayRun = runScript(PARITY_SCRIPT, ['bytes', first, same, '--parity', 'FR-009'], { cwd: stray });
  assert.equal(strayRun.code, EXIT_CANNOT);
  assert.match(strayRun.stderr, /neither \.agents\/project\/re nor \.git/);
  assert.deepEqual(fs.readdirSync(stray), []);
  if (spawnSync(process.platform === 'win32' ? 'where' : 'which', ['rz-diff'], { shell: false }).status !== 0) {
    const funcs = runScript(PARITY_SCRIPT, ['funcs', first, same]);
    assert.equal(funcs.code, EXIT_CANNOT);
    assert.match(funcs.stdout, /rz-diff not found/);
  }
});

// A fake rz-diff first on PATH: prints the given text and exits with the given code.
function makeFakeRzDiff(dir, { output, code = 0 }) {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  writeFile(bin, 'output.json', output);
  if (process.platform === 'win32') {
    writeFile(bin, 'rz-diff.cmd', `@echo off\r\ntype "%~dp0output.json"\r\nexit /b ${code}\r\n`);
  } else {
    const script = writeFile(bin, 'rz-diff', `#!/bin/sh\ncat "$(dirname "$0")/output.json"\nexit ${code}\n`);
    fs.chmodSync(script, 0o755);
  }
  return { PATH: bin + path.delimiter + process.env.PATH };
}

// The whole output of rz-diff of rizin 0.8.1 for two small C programs (rz-diff -j -t functions a b), one entry per line. Its
// list leaves out main and entry0, and pairs two original functions with the one sym.imp.printf.
const REAL_RZ_DIFF_OUTPUT = `[${[
  '{"similarity":0.900000,"type":"PARTIAL","original":{"name":"fcn.00001040","addr":4160,"size":10},"modified":{"name":"sym.imp.printf","addr":4208,"size":10}}',
  '{"similarity":0.900000,"type":"PARTIAL","original":{"name":"sym.imp.printf","addr":4176,"size":10},"modified":{"name":"sym.imp.printf","addr":4208,"size":10}}',
  '{"similarity":0.911765,"type":"PARTIAL","original":{"name":"sym.deregister_tm_clones","addr":4240,"size":34},"modified":{"name":"sym.deregister_tm_clones","addr":4272,"size":34}}',
  '{"similarity":0.680000,"type":"PARTIAL","original":{"name":"sym.helper","addr":4425,"size":56},"modified":{"name":"sym.helper","addr":4457,"size":75}}',
  '{"similarity":0.395062,"type":"UNLIKE","original":{"name":"sym.only_a","addr":4481,"size":61},"modified":{"name":"sym.only_b","addr":4532,"size":81}}',
  '{"similarity":0.000000,"type":"UNLIKE","original":null,"modified":{"name":"fcn.00001050","addr":4176,"size":10}}',
  '{"similarity":0.000000,"type":"UNLIKE","original":null,"modified":{"name":"sym.imp.puts","addr":4192,"size":10}}',
].join(',')}]\n`;
// The first four entries of its output for the first of the two programs against itself.
const REAL_RZ_DIFF_SAME = `[${[
  '{"similarity":1.000000,"type":"COMPLETE","original":{"name":"fcn.00001040","addr":4160,"size":10},"modified":{"name":"fcn.00001040","addr":4160,"size":10}}',
  '{"similarity":1.000000,"type":"COMPLETE","original":{"name":"sym.imp.printf","addr":4176,"size":10},"modified":{"name":"sym.imp.printf","addr":4176,"size":10}}',
  '{"similarity":1.000000,"type":"COMPLETE","original":{"name":"sym.deregister_tm_clones","addr":4240,"size":34},"modified":{"name":"sym.deregister_tm_clones","addr":4240,"size":34}}',
  '{"similarity":1.000000,"type":"COMPLETE","original":{"name":"sym.helper","addr":4425,"size":56},"modified":{"name":"sym.helper","addr":4425,"size":56}}',
].join(',')}]\n`;
const rzFunction = (name) => ({ name, addr: 4096, size: 10 });
const rzPair = (original, modified, similarity) => ({
  similarity, type: similarity >= 1 ? 'COMPLETE' : similarity >= 0.5 ? 'PARTIAL' : 'UNLIKE',
  original: original && rzFunction(original), modified: modified && rzFunction(modified),
});

test('parity funcs: rz-diff exit 0 is not a match; only all similarities 1.0 match', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const first = writeFile(dir, 'a.bin', 'a');
  const second = writeFile(dir, 'b.bin', 'b');
  let counter = 0;
  const run = (output, extra = [], code = 0) => runScript(PARITY_SCRIPT, ['funcs', first, second, ...extra],
    { env: makeFakeRzDiff(path.join(dir, `fake-${counter++}`), { output, code }) });
  const only = (name) => ['--function', name];

  const real = run(REAL_RZ_DIFF_OUTPUT);
  assert.equal(real.code, EXIT_DIFFERENT, real.stdout + real.stderr);
  assert.match(real.stdout, /^sym\.helper: similarity 0\.68$/m);
  assert.match(real.stdout, /^sym\.only_a -> sym\.only_b: similarity 0\.395062$/m);
  assert.match(real.stdout, /^sym\.imp\.puts: only in the rebuilt file$/m);
  assert.equal(run(REAL_RZ_DIFF_SAME).code, EXIT_MATCH);
  assert.equal(run(REAL_RZ_DIFF_SAME, only('sym.helper')).code, EXIT_MATCH);
  // a name without the prefix rizin gives it, and the name of either side
  assert.equal(run(REAL_RZ_DIFF_SAME, only('helper')).code, EXIT_MATCH);
  assert.match(run(REAL_RZ_DIFF_OUTPUT, only('helper')).stdout, /^sym\.helper: similarity 0\.68\n$/);
  for (const name of ['only_a', 'sym.only_b', 'puts']) assert.equal(run(REAL_RZ_DIFF_OUTPUT, only(name)).code, EXIT_DIFFERENT, name);
  // another original function that rz-diff pairs with the same rebuilt one says nothing about the named function
  assert.match(run(REAL_RZ_DIFF_OUTPUT, only('printf')).stdout, /^sym\.imp\.printf: similarity 0\.9\n$/);
  const shared = JSON.stringify([rzPair('sym.old_helper', 'sym.helper', 0.6), rzPair('sym.helper', 'sym.helper', 1), rzPair('fcn.00001040', 'sym.helper', 0.7)]);
  for (const name of ['sym.helper', 'helper']) assert.equal(run(shared, only(name)).code, EXIT_MATCH, name);
  assert.match(run(shared, only('old_helper')).stdout, /^sym\.old_helper -> sym\.helper: similarity 0\.6\n$/);
  // an original without names: the closest original counts for the name of a rebuilt function
  const nameless = (best) => JSON.stringify([rzPair('fcn.00001040', 'sym.helper', 0.6), rzPair('fcn.00001100', 'sym.helper', best), rzPair('fcn.00001200', 'sym.helper', 0.7)]);
  assert.equal(run(nameless(1), only('helper')).code, EXIT_MATCH);
  assert.match(run(nameless(0.8), only('helper')).stdout, /^fcn\.00001100 -> sym\.helper: similarity 0\.8\n$/);
  // a function rz-diff does not list was not compared
  const unlisted = run(REAL_RZ_DIFF_OUTPUT, only('main'));
  assert.equal(unlisted.code, EXIT_CANNOT, unlisted.stdout);
  assert.match(unlisted.stdout, /main is not in the rz-diff list/);

  const same = JSON.stringify([rzPair('main', 'main', 1), rzPair('helper', 'helper', 1)]);
  assert.equal(run(same).code, EXIT_MATCH);
  assert.equal(run(same, only('main')).code, EXIT_MATCH);
  const gone = run(JSON.stringify([rzPair('main', 'main', 1), rzPair('extra', null, 0)]));
  assert.equal(gone.code, EXIT_DIFFERENT);
  assert.match(gone.stdout, /^extra: only in the original$/m);
  // 0.9999999 prints as 1.000000; the type still says that it is no full match
  assert.equal(run(JSON.stringify([{ ...rzPair('main', 'main', 1), type: 'PARTIAL' }])).code, EXIT_DIFFERENT);
  assert.equal(run('not json').code, EXIT_CANNOT);
  assert.equal(run('{"something":"else"}').code, EXIT_CANNOT);
  assert.equal(run('[{"name":"main"}]').code, EXIT_CANNOT);
  assert.equal(run('[{"name":"main","similarity":1}]').code, EXIT_CANNOT);
  assert.equal(run('[]').code, EXIT_CANNOT);
  assert.equal(run(same, [], 1).code, EXIT_CANNOT);
  // an object with a list may hide unmatched functions: cannot check, never a match
  assert.equal(run(JSON.stringify({ functions: [rzPair('main', 'main', 1)], added: [rzPair(null, 'x', 0)] })).code, EXIT_CANNOT);
});

test('parity run: a case file or output name that leaves the work folder is refused; work folders live under <temp>/claude/re', { skip: SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases' }, () => {
  const dir = makeTempDir();
  const program = 'print("same")';
  const tempHome = path.join(dir, 'tmp');
  fs.mkdirSync(tempHome);
  const env = { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome };
  const escapeTarget = path.join(dir, 'escaped.txt');
  for (const cases of [
    [{ name: 'dotdot', files: { '../escaped.txt': 'x' } }],
    [{ name: 'absolute', files: { [escapeTarget]: 'x' } }],
    [{ name: 'output', outputs: ['../../escaped.txt'] }],
  ]) {
    const result = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), { originalSource: program, rebuiltSource: program, cases })], { env });
    assert.equal(result.code, EXIT_CANNOT, result.stdout + result.stderr);
    assert.match(result.stderr, /cannot check: case file name/);
  }
  assert.ok(!fs.existsSync(escapeTarget));
  // a badly formed case (files as a list, a content of null) is "cannot check", not "different"
  for (const cases of [[{ name: 'list', files: ['x'] }], [{ name: 'null', files: { 'in.txt': null } }]]) {
    const result = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), { originalSource: program, rebuiltSource: program, cases })], { env });
    assert.equal(result.code, EXIT_CANNOT, result.stdout + result.stderr);
  }
  const ok = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), { originalSource: program, rebuiltSource: program, cases: [{ name: 'ok', files: { 'sub/in.txt': 'x' } }] })], { env });
  assert.equal(ok.code, EXIT_MATCH, ok.stderr);
  assert.ok(fs.statSync(path.join(tempHome, 'claude', 're')).isDirectory(), 'work folders are created under <temp>/claude/re');
  assert.deepEqual(fs.readdirSync(path.join(tempHome, 'claude', 're')), [], 'and removed afterwards');
  // another client's temp folder name (S7-01): nothing is created under claude
  const otherHome = path.join(dir, 'tmp-codex');
  fs.mkdirSync(otherHome);
  const forCodex = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), { originalSource: program, rebuiltSource: program, cases: [{ name: 'ok' }] }), '--temp-name', 'codex'],
    { env: { TEMP: otherHome, TMP: otherHome, TMPDIR: otherHome } });
  assert.equal(forCodex.code, EXIT_MATCH, forCodex.stderr);
  assert.deepEqual(fs.readdirSync(otherHome), ['codex']);
  assert.ok(fs.statSync(path.join(otherHome, 'codex', 're')).isDirectory());
});

const PYTHON_CASES_SKIP = SKIP_REASON || !PYTHON_CASES_AVAILABLE && 'no python on PATH for the cases';

test('parity run and re_workspace init without --temp-name work below the temp folder of their own client', { skip: PYTHON_CASES_SKIP }, () => {
  for (const render of RENDERS) {
    const dir = makeTempDir();
    const tempHome = path.join(dir, 'tmp');
    const repo = path.join(dir, 'repo');
    fs.mkdirSync(tempHome);
    fs.mkdirSync(repo);
    const env = { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome };
    const program = 'print("same")';
    const fixture = makeRunFixture(dir, { originalSource: program, rebuiltSource: program, cases: [{ name: 'ok' }] });
    const run = runScript(path.join(scriptsDirOf(render), 'parity.py'), ['run', fixture], { env });
    assert.equal(run.code, EXIT_MATCH, `${render.id}: ${run.stderr}`);
    const target = writeFile(dir, 'victim.exe', 'MZ fake target');
    const init = runScript(path.join(scriptsDirOf(render), 're_workspace.py'), ['init', target, '--repo', repo], { env });
    assert.equal(init.code, 0, `${render.id}: ${init.stderr}`);
    assert.deepEqual(fs.readdirSync(tempHome), [render.tempName], render.id);
    assert.ok(fs.statSync(path.join(tempHome, render.tempName, 're', 'victim.exe')).isDirectory(), render.id);
  }
});

test('parity run: a program that leaves a child holding the output pipe is cut off at the timeout (S7-04)', { skip: PYTHON_CASES_SKIP }, () => {
  const leaver = 'import subprocess, sys, time\nsubprocess.Popen([sys.executable, "-c", "import time; time.sleep(40)"])\ntime.sleep(40)';
  const dir = makeTempDir();
  const fixture = makeRunFixture(dir, { originalSource: 'print("done")', rebuiltSource: leaver, cases: [{ name: 'leaver', timeout: 2 }] });
  const started = Date.now();
  const result = runScript(PARITY_SCRIPT, ['run', fixture]);
  assert.equal(result.code, EXIT_DIFFERENT, result.stdout + result.stderr);
  assert.match(result.stdout, /timeout in the rebuilt only/);
  assert.ok(Date.now() - started < 30000, `took ${Date.now() - started} ms; the child's 40 s sleep must not hold the run`);
});

test('parity run: the programs get a short environment with TEMP set to their work folder; --inherit-env passes yours (S7-11)', { skip: PYTHON_CASES_SKIP }, () => {
  const probe = [
    'import os, sys',
    'work = os.path.normcase(os.path.realpath(os.getcwd()))',
    'temp = os.path.normcase(os.path.realpath(os.environ.get("TEMP", "")))',
    'sys.exit(7 if os.environ.get("PARITY_PROBE_SECRET") else 9 if temp != work else 0)',
  ].join('\n');
  const fixture = makeRunFixture(makeTempDir(), { originalSource: probe, rebuiltSource: 'import sys\nsys.exit(0)', cases: [{ name: 'env', env: { PARITY_PROBE_CASE: '1' } }] });
  const env = { PARITY_PROBE_SECRET: 'hunter2' };
  const isolated = runScript(PARITY_SCRIPT, ['run', fixture], { env });
  assert.equal(isolated.code, EXIT_MATCH, isolated.stdout + isolated.stderr);
  const inherited = runScript(PARITY_SCRIPT, ['run', fixture, '--inherit-env'], { env });
  assert.equal(inherited.code, EXIT_DIFFERENT, 'the original saw the secret');
  assert.match(inherited.stdout, /exit code 7 vs 0/);
});

test('parity run: each case line is printed when the case ends, not at the end (S7-12)', { skip: PYTHON_CASES_SKIP }, async () => {
  const sleepProgram = 'import sys, time\ntime.sleep(float(sys.argv[1]))';
  const fixture = makeRunFixture(makeTempDir(), {
    originalSource: sleepProgram, rebuiltSource: sleepProgram, cases: [{ name: 'quick', args: ['0'] }, { name: 'slow', args: ['20'] }],
  });
  const child = spawn('uv', ['run', '--no-project', 'python', '-I', PARITY_SCRIPT, 'run', fixture], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no case line while the second case still runs')), 15000);
      child.stdout.on('data', chunk => {
        if (/ok\s+quick/.test(chunk.toString())) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    assert.equal(child.exitCode, null, 'the run is still going when the first line arrives');
  } finally {
    child.kill();
  }
});

test('parity tree: a dangling symlink does not abort the compare (S7-16)', { skip: SKIP_REASON }, (t) => {
  const dir = makeTempDir();
  writeFile(dir, 'a/same.txt', 'x');
  writeFile(dir, 'b/same.txt', 'x');
  try {
    fs.symlinkSync(path.join(dir, 'nowhere'), path.join(dir, 'a', 'dangling'));
    fs.symlinkSync(path.join(dir, 'nowhere'), path.join(dir, 'b', 'dangling'));
  } catch {
    t.skip('no symlink right on this PC');
    return;
  }
  const result = runScript(PARITY_SCRIPT, ['tree', path.join(dir, 'a'), path.join(dir, 'b')]);
  assert.equal(result.code, EXIT_MATCH, result.stdout + result.stderr);
  assert.match(result.stdout, /equal \(2 files\)/);
});

test('re_workspace init: a target outside the repo adds no pattern; inside, the pattern is rooted and escaped', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  const tempHome = path.join(dir, 'tmp');
  fs.mkdirSync(repo);
  fs.mkdirSync(tempHome);
  const env = { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome };
  const outside = writeFile(dir, 'data', 'x');
  const first = runScript(WORKSPACE_SCRIPT, ['init', outside, '--repo', repo], { env });
  assert.equal(first.code, 0, first.stderr);
  assert.ok(!fs.existsSync(path.join(repo, '.gitignore')), 'no .gitignore written for an outside target');
  const withPattern = runScript(WORKSPACE_SCRIPT, ['init', outside, '--repo', repo, '--pattern', '/mine'], { env });
  assert.equal(withPattern.code, 0, withPattern.stderr);
  assert.match(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8'), /\n\/mine\n$/);

  const odd = writeFile(repo, path.join('sub', '#odd [x]!.bin'), 'y');
  const second = runScript(WORKSPACE_SCRIPT, ['init', odd, '--repo', repo], { env });
  assert.equal(second.code, 0, second.stderr);
  assert.ok(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8').endsWith('\n/sub/\\#odd\\ \\[x\\]\\!.bin\n'));
});

test('re_workspace init: creates the workspace, targets.json and .gitignore; a second run changes nothing', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  const tempHome = path.join(dir, 'tmp');
  fs.mkdirSync(repo);
  fs.mkdirSync(tempHome);
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules/');
  const targetBytes = Buffer.from('MZ fake target');
  const target = writeFile(repo, 'victim.exe', targetBytes);
  const env = { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome };
  const args = ['init', target, '--repo', repo];

  const first = runScript(WORKSPACE_SCRIPT, args, { env });
  assert.equal(first.code, 0, first.stderr);
  const workspace = path.join(repo, '.agents', 'project', 're');
  for (const name of ['STATE.md', 'FINDINGS.md', 'CONTRACT.md', 'PARITY.md', 'targets.json']) {
    assert.ok(fs.existsSync(path.join(workspace, name)), `${name} exists`);
  }
  assert.ok(!fs.existsSync(path.join(workspace, 'README.md')), 'the templates README is not copied');
  const sha256 = crypto.createHash('sha256').update(targetBytes).digest('hex');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(workspace, 'targets.json'), 'utf8')),
    { targets: [{ name: 'victim.exe', path: 'victim.exe', sha256, size: targetBytes.length, patterns: ['/victim.exe'] }] });
  assert.match(fs.readFileSync(path.join(workspace, 'STATE.md'), 'utf8'), new RegExp(`SHA-256: ${sha256}`));
  assert.ok(fs.statSync(path.join(tempHome, 'claude', 're', 'victim.exe')).isDirectory(), 'scratch folder under <temp>/claude/re');
  // the client's temp folder name decides the scratch folder (S7-01)
  const forCodex = runScript(WORKSPACE_SCRIPT, [...args, '--temp-name', 'codex'], { env });
  assert.equal(forCodex.code, 0, forCodex.stderr);
  assert.ok(fs.statSync(path.join(tempHome, 'codex', 're', 'victim.exe')).isDirectory(), 'scratch folder under <temp>/codex/re');
  assert.match(forCodex.stdout, /scratch .*codex.re.victim\.exe/);
  const gitignore = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8');
  assert.equal(gitignore, 'node_modules/\n# reverse-engineering targets (re_workspace.py)\n/victim.exe\n');

  fs.appendFileSync(path.join(workspace, 'STATE.md'), 'my notes\n');
  const before = ['STATE.md', 'targets.json'].map(name => fs.readFileSync(path.join(workspace, name), 'utf8'));
  const second = runScript(WORKSPACE_SCRIPT, args, { env });
  assert.equal(second.code, 0, second.stderr);
  const after = ['STATE.md', 'targets.json'].map(name => fs.readFileSync(path.join(workspace, name), 'utf8'));
  assert.deepEqual(after, before);
  assert.equal(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8'), gitignore);

  const folder = path.join(repo, 'dump');
  writeFile(folder, 'one.bin', 'x');
  const third = runScript(WORKSPACE_SCRIPT, ['init', folder, '--repo', repo, '--pattern', '*.dmp'], { env });
  assert.equal(third.code, 0, third.stderr);
  const targets = JSON.parse(fs.readFileSync(path.join(workspace, 'targets.json'), 'utf8')).targets;
  assert.deepEqual(targets.map(entry => entry.name), ['victim.exe', 'dump']);
  assert.deepEqual(targets[1].patterns, ['/dump/', '*.dmp']);
  assert.match(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8'), /\/victim\.exe\n\/dump\/\n\*\.dmp\n$/);
  assert.equal(runScript(WORKSPACE_SCRIPT, ['init', path.join(dir, 'nope'), '--repo', repo], { env }).code, EXIT_CANNOT);
});

test('re_workspace init: a changed target prints old and new hash and fixes the STATE.md line; a dangling symlink does not abort (S7-15, S7-16)', { skip: SKIP_REASON }, (t) => {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  const tempHome = path.join(dir, 'tmp');
  fs.mkdirSync(repo);
  fs.mkdirSync(tempHome);
  const env = { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome };
  const target = writeFile(repo, 'victim.exe', 'first');
  const args = ['init', target, '--repo', repo];
  const first = runScript(WORKSPACE_SCRIPT, args, { env });
  assert.equal(first.code, 0, first.stderr);
  assert.doesNotMatch(first.stdout, /target changed/);
  const state = path.join(repo, '.agents', 'project', 're', 'STATE.md');
  const oldHash = crypto.createHash('sha256').update('first').digest('hex');
  assert.match(fs.readFileSync(state, 'utf8'), new RegExp(`- SHA-256: ${oldHash}`));
  fs.writeFileSync(target, 'second');
  const newHash = crypto.createHash('sha256').update('second').digest('hex');
  const second = runScript(WORKSPACE_SCRIPT, args, { env });
  assert.match(second.stdout, new RegExp(`target changed: ${oldHash} -> ${newHash}; STATE.md SHA-256 line updated`));
  assert.match(fs.readFileSync(state, 'utf8'), new RegExp(`- SHA-256: ${newHash}`));
  // a hand-edited line is left alone
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace(newHash, 'my own note'));
  fs.writeFileSync(target, 'third');
  const third = runScript(WORKSPACE_SCRIPT, args, { env });
  assert.match(third.stdout, /STATE\.md not touched/);
  assert.match(fs.readFileSync(state, 'utf8'), /- SHA-256: my own note/);

  const folder = path.join(repo, 'extracted');
  writeFile(folder, 'one.bin', 'x');
  try {
    fs.symlinkSync(path.join(dir, 'nowhere'), path.join(folder, 'dangling'));
  } catch {
    t.skip('no symlink right on this PC');
    return;
  }
  const withLink = runScript(WORKSPACE_SCRIPT, ['init', folder, '--repo', repo], { env });
  assert.equal(withLink.code, 0, withLink.stderr);
});

// A repo and a temp folder of their own for one init test; init() runs the script there and returns its JSON report too.
function makeWorkspaceFixture() {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  const tempHome = path.join(dir, 'tmp');
  fs.mkdirSync(repo);
  fs.mkdirSync(tempHome);
  const workspace = path.join(repo, '.agents', 'project', 're');
  const init = (target, ...extra) => {
    const result = runScript(WORKSPACE_SCRIPT, ['init', target, '--repo', repo, '--json', ...extra], { env: { TEMP: tempHome, TMP: tempHome, TMPDIR: tempHome } });
    return { ...result, report: result.code === 0 ? JSON.parse(result.stdout) : null };
  };
  const read = (name) => fs.readFileSync(path.join(workspace, name), 'utf8');
  return { dir, repo, workspace, scratchRoot: path.join(tempHome, 'claude', 're'), init, read };
}

test('re_workspace init: a target that lies where its scratch folder would be gets another scratch folder (R4-SKREB-09)', { skip: SKIP_REASON }, () => {
  for (const [name, inside] of [['app', 'main.bin'], ['app.exe', '']]) {
    const { scratchRoot, init, read } = makeWorkspaceFixture();
    const target = path.join(scratchRoot, name);
    writeFile(scratchRoot, path.join(name, inside), 'x');
    const first = init(target);
    assert.equal(first.code, 0, first.stderr);
    assert.equal(first.report.scratch, `${target}-work`);
    assert.ok(read('STATE.md').includes(`\`<temp>/re/${name}-work/\``), 'STATE.md names the folder');
    writeFile(first.report.scratch, 'decompiled.c', 'int main;');
    const second = init(target);
    assert.equal(second.report.changed_from, null, 'an export does not change the target');
    assert.equal(second.report.scratch, first.report.scratch);
  }
  // unpacked as SKILL.md says: the target lies inside its scratch folder
  const { repo, scratchRoot, init } = makeWorkspaceFixture();
  writeFile(scratchRoot, 'pack/pack/main.bin', 'x');
  assert.equal(init(path.join(scratchRoot, 'pack', 'pack')).report.scratch, path.join(scratchRoot, 'pack'));
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'SKILL.md'), 'utf8'), /into `<temp>\/re\/<name>\/<name>\/`/);
  // no scratch folder lies outside the folder that holds them all; a refusal leaves no workspace behind
  fs.rmSync(path.join(repo, '.agents'), { recursive: true });
  const root = init(scratchRoot);
  assert.equal(root.code, EXIT_CANNOT, root.stdout);
  assert.match(root.stderr, /holds the scratch root/);
  assert.deepEqual(fs.readdirSync(repo), []);
});

test('re_workspace init: a second target with the same file name is refused without --name and kept apart with it (R4-SKREB-10)', { skip: SKIP_REASON }, () => {
  const { dir, repo, workspace, scratchRoot, init, read } = makeWorkspaceFixture();
  const first = writeFile(dir, 'v1/app.exe', 'version 1');
  const second = writeFile(dir, 'v2/app.exe', 'version 2');
  assert.equal(init(first).code, 0);
  const snapshot = () => [fs.readdirSync(workspace), read('targets.json'), read('STATE.md'), fs.readdirSync(scratchRoot)];
  const before = snapshot();
  const refused = init(second);
  assert.equal(refused.code, EXIT_CANNOT, refused.stdout);
  assert.match(refused.stderr, /--name <label>/);
  assert.deepEqual(snapshot(), before, 'a refusal changes nothing');

  const named = init(second, '--name', 'app-v2.exe');
  assert.equal(named.code, 0, named.stderr);
  assert.equal(named.report.in_state, false, 'STATE.md describes the first one');
  const names = () => JSON.parse(read('targets.json')).targets.map(entry => entry.name);
  assert.deepEqual(names(), ['app.exe', 'app-v2.exe']);
  assert.deepEqual(fs.readdirSync(scratchRoot).sort(), ['app-v2.exe', 'app.exe']);
  assert.equal(read('STATE.md'), before[2]);
  const text = runScript(WORKSPACE_SCRIPT, ['init', second, '--repo', repo], { env: { TEMP: path.join(dir, 'tmp'), TMPDIR: path.join(dir, 'tmp') } });
  assert.match(text.stdout, /STATE\.md does not name app-v2\.exe/);

  // a later run finds the entry by its path, without --name
  fs.writeFileSync(second, 'version 2, patched');
  const again = init(second);
  assert.equal(again.report.name, 'app-v2.exe', again.stderr);
  assert.notEqual(again.report.changed_from, null);
  assert.deepEqual(names(), ['app.exe', 'app-v2.exe']);
  // the same bytes at another place are the same target
  const moved = writeFile(dir, 'moved/app.exe', 'version 1');
  assert.equal(init(moved).code, 0);
  assert.match(JSON.parse(read('targets.json')).targets[0].path, /moved\/app\.exe$/);
  // an entry written before the path was kept takes the given one
  const targets = JSON.parse(read('targets.json'));
  delete targets.targets[0].path;
  writeFile(workspace, 'targets.json', JSON.stringify(targets));
  const other = writeFile(dir, 'v3/app.exe', 'version 3');
  assert.equal(init(other).code, 0);
  assert.match(JSON.parse(read('targets.json')).targets[0].path, /v3\/app\.exe$/);
  for (const label of ['a/b', '..', '', 'a:b']) assert.equal(init(first, '--name', label).code, EXIT_CANNOT, `label "${label}"`);
});

test('re_workspace init: targets.json keeps no user name in the path of a target (R4-SKREB-10)', { skip: SKIP_REASON }, () => {
  const { dir, repo, init, read } = makeWorkspaceFixture();
  const env = { HOME: dir, USERPROFILE: dir };
  const outside = writeFile(dir, 'downloads/tool.exe', 'x');
  assert.equal(runScript(WORKSPACE_SCRIPT, ['init', outside, '--repo', repo], { env: { ...env, TEMP: dir, TMP: dir, TMPDIR: dir } }).code, 0);
  assert.equal(init(writeFile(repo, 'sub/inner.exe', 'y')).code, 0);
  assert.deepEqual(JSON.parse(read('targets.json')).targets.map(entry => entry.path), ['~/downloads/tool.exe', 'sub/inner.exe']);
});

test('the loop of parts/verify.md keeps the reverser away from the new code under the clean-room option (R4-SKREB-17)', () => {
  const loop = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'verify.md'), 'utf8').split('## Loop')[1];
  const step = (number) => loop.split('\n').find(line => line.startsWith(`${number}. `));
  for (const number of [1, 3]) {
    assert.match(step(number), /clean-room option/, `step ${number}`);
    assert.match(step(number), /implementer/, `step ${number}`);
  }
  assert.match(step(3), /only `FINDINGS\.md` and `CONTRACT\.md`/);
});

test('parity run: a case where nothing was compared is no match and records no row (R4-SKREB-02)', { skip: PYTHON_CASES_SKIP }, () => {
  const repo = path.join(makeTempDir(), 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  const recorded = ['--parity', 'FR-1', '--repo', repo];
  const parityFile = path.join(repo, '.agents', 'project', 're', 'PARITY.md');
  const program = 'import sys, time\nif sys.argv[1] == "sleep":\n    time.sleep(30)\nsys.exit(int(sys.argv[2]))';
  const run = (cases, extra = []) => runScript(PARITY_SCRIPT,
    ['run', makeRunFixture(makeTempDir(), { originalSource: program, rebuiltSource: program, cases }), ...extra]);
  const nothing = [
    { name: 'both-slow', args: ['sleep', '0'], timeout: 1 },
    { name: 'no-file', args: ['end', '0'], outputs: ['result.txt'] },
  ];
  for (const entry of nothing) {
    const result = run([entry, { name: 'fine', args: ['end', '0'] }], recorded);
    assert.equal(result.code, EXIT_CANNOT, result.stdout + result.stderr);
    assert.match(result.stdout, new RegExp(`^NONE ${entry.name} `, 'm'));
    assert.match(result.stdout, /1 of 2 cases match, 1 compared nothing/);
    assert.match(result.stderr, /not recorded/);
    assert.ok(!fs.existsSync(parityFile), 'no row');
  }
  // the case says that this is what the original does
  const declared = run([{ ...nothing[0], expect_timeout: true }, { ...nothing[1], expect_missing_outputs: true }], recorded);
  assert.equal(declared.code, EXIT_MATCH, declared.stdout + declared.stderr);
  assert.match(declared.stdout, /ok\s+both-slow \(both timed out\)/);
  assert.match(declared.stdout, /ok\s+no-file \(file result\.txt written by neither\)/);
  assert.match(fs.readFileSync(parityFile, 'utf8'), /\| FR-1 \| run \| green \|/);
  // an error case without its output file is a real match, and a difference elsewhere stays a difference
  const error = run([{ name: 'error', args: ['end', '3'], outputs: ['result.txt'] }]);
  assert.equal(error.code, EXIT_MATCH, error.stdout + error.stderr);
  assert.match(error.stdout, /ok\s+error \(both exit 3\) \(file result\.txt written by neither\)/);
});

test('parity run: a program that ends with an error shows the end of its error text (R4-SKREB-02)', { skip: PYTHON_CASES_SKIP }, () => {
  const originalSource = 'import os\nprint(os.environ["PARITY_MISSING_NAME"])';
  const cases = [{ name: 'crash' }];
  const both = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), { originalSource, rebuiltSource: 'raise SystemExit(1)', cases })]);
  assert.equal(both.code, EXIT_MATCH, both.stdout + both.stderr);
  assert.match(both.stdout, /ok\s+crash \(both exit 1\)\n.*original stderr: .*KeyError: 'PARITY_MISSING_NAME'/);
  assert.doesNotMatch(both.stdout, /rebuilt stderr/);
  const one = runScript(PARITY_SCRIPT, ['run', makeRunFixture(makeTempDir(), {
    originalSource: 'import sys\nsys.stderr.write("a warning")', rebuiltSource: 'import sys\nsys.exit("no such option")', cases })]);
  assert.equal(one.code, EXIT_DIFFERENT);
  assert.match(one.stdout, /exit code 0 vs 1\n(?:.*\n)*.*rebuilt stderr: no such option/);
  assert.doesNotMatch(one.stdout, /a warning/, 'only the text of a program that failed');
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'verify.md'), 'utf8'), /stderr is not compared/);
});

test('parity run: a program that starts a child and ends at once is cut off at the timeout, and its child is ended (R4-SKREB-03)', { skip: PYTHON_CASES_SKIP }, () => {
  const dir = makeTempDir();
  const alive = path.join(dir, 'alive.txt');
  const child = `import time; time.sleep(6); open(${JSON.stringify(alive)}, "w").write("x"); time.sleep(34)`;
  const launcher = `import subprocess, sys\nsubprocess.Popen([sys.executable, "-c", ${JSON.stringify(child)}])\nprint("started")`;
  const fixture = makeRunFixture(dir, { originalSource: 'print("started")', rebuiltSource: launcher, cases: [{ name: 'launcher', timeout: 2 }] });
  const started = Date.now();
  const result = runScript(PARITY_SCRIPT, ['run', fixture]);
  assert.equal(result.code, EXIT_DIFFERENT, result.stdout + result.stderr);
  assert.match(result.stdout, /timeout in the rebuilt only/);
  assert.ok(Date.now() - started < 30000, `took ${Date.now() - started} ms; the child's 40 s must not hold the run`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, 12000 - (Date.now() - started)));
  assert.ok(!fs.existsSync(alive), 'the child was ended with the case');
});

test('parity --parity: runs that end at the same time all keep their row (R4-SKREB-05)', { skip: SKIP_REASON }, async () => {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  const file = writeFile(dir, 'a.bin', 'abc');
  const ids = Array.from({ length: 12 }, (_, index) => `FR-${100 + index}`);
  const codes = await Promise.all(ids.map(id => new Promise((resolve, reject) => {
    const child = spawn('uv', ['run', '--no-project', 'python', '-I', PARITY_SCRIPT, 'bytes', file, file, '--parity', id, '--repo', repo],
      { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', resolve);
  })));
  assert.deepEqual(codes, ids.map(() => EXIT_MATCH));
  const folder = path.join(repo, '.agents', 'project', 're');
  const text = fs.readFileSync(path.join(folder, 'PARITY.md'), 'utf8');
  assert.deepEqual([...text.matchAll(/^\| (FR-\d+) \|/gm)].map(match => match[1]).sort(), ids);
  assert.deepEqual(fs.readdirSync(folder), ['PARITY.md'], 'no lock or temporary file is left');
  // a lock file whose run was killed holds nobody up
  writeFile(folder, 'PARITY.md.lock', '');
  const started = Date.now();
  assert.equal(runScript(PARITY_SCRIPT, ['bytes', file, file, '--parity', 'FR-200', '--repo', repo]).code, EXIT_MATCH);
  assert.ok(Date.now() - started < 10000, `${Date.now() - started} ms`);
  assert.deepEqual(fs.readdirSync(folder), ['PARITY.md']);
});

// ---- audit 4, low severity: requirement rows, size of a target, output encoding -----------------------------------------

test('parts/spec.md describes requirements in the table format that tasks.mjs reads (R4-SKREB-18)', () => {
  const spec = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'spec.md'), 'utf8');
  const examples = [...spec.matchAll(/`(\| (?:FR|NFR|EC)-\d+ \|.*?\|)`/g)].map(match => match[1]);
  assert.deepEqual(examples.map(row => row.split('|')[1].trim()), ['FR-001', 'NFR-001', 'EC-001']);
  const tables = [['ID', 'Requirement', 'Source', 'Verification'], ['ID', 'Category', 'Requirement', 'Target', 'Source', 'Verification'],
    ['ID', 'Case', 'Expected behaviour', 'Guards', 'Source', 'Verification']]
    .map((columns, index) => `| ${columns.join(' | ')} |\n|${'---|'.repeat(columns.length)}\n${examples[index]}\n`);
  const root = makeTempDir();
  writeFile(root, '.agents/project/REQUIREMENTS.md', `# Requirements\n\n${tables.join('\n')}`);
  const result = spawnSync(process.execPath, [path.join(REPO_DIR, 'core', 'scripts', 'tasks.mjs'), 'requirements', '--root', root], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /ok: 3 requirement row/);
  // forms neither the checker nor parity.py knows
  assert.doesNotMatch(spec, /`evidence:`|`Acceptance:`|`render-\*`/);
  assert.match(spec, /one cases file per requirement/);
});

test('re_workspace init: git add of a renamed copy of a target is refused, because targets.json holds its size (R4-HKFILES-06)', { skip: SKIP_REASON }, () => {
  const { dir, repo, init, read } = makeWorkspaceFixture();
  const git = (args, options = {}) => spawnSync('git', args, { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, cwd: repo, ...options });
  assert.equal(git(['init', '-q']).status, 0);
  const add = (name) => reArtifacts.check({ globalArgs: [], prefixWords: [], subcommand: 'add', rest: [name], folder: repo, commitAll: false, commitPathspecs: [],
    run: (program, args, options) => spawnSync(program, args, { encoding: 'utf8', ...options }) });
  const entry = () => JSON.parse(read('targets.json')).targets[0];
  const target = writeFile(dir, 'firmware', 'first build');
  assert.equal(init(target).code, 0);
  assert.equal(entry().size, 'first build'.length);
  writeFile(repo, 'blob.dat', 'first build');
  writeFile(repo, 'other.dat', 'other build');
  assert.match(add('blob.dat')?.rule ?? '', /a copy of target "firmware"/);
  assert.equal(add('other.dat'), null);
  // a changed target gets its new size; a folder has none, also when the entry was a file before
  fs.writeFileSync(target, 'the second build');
  assert.equal(init(target).code, 0);
  assert.equal(entry().size, 'the second build'.length);
  fs.rmSync(target);
  writeFile(target, 'inner.dat', 'x');
  assert.equal(init(target).code, 0);
  assert.ok(!('size' in entry()));
});

test('re_workspace init: a target name outside the code page of the PC does not end the run with an error (R4-SWWIN-06)', { skip: SKIP_REASON }, () => {
  const { dir, repo } = makeWorkspaceFixture();
  const target = writeFile(dir, '\u03c0\u03b1\u03b9\u03c7\u03bd\u03af\u03b4\u03b9.exe', 'x');
  // the output of a pipe on Windows with a Western code page
  const program = 'import io, runpy, sys\nscript = sys.argv[1]\nsys.argv = sys.argv[1:]\n'
    + 'sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="cp1252")\nrunpy.run_path(script, run_name="__main__")';
  const result = spawnSync('uv', ['run', '--no-project', 'python', '-I', '-c', program, WORKSPACE_SCRIPT, 'init', target, '--repo', repo], {
    encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', TEMP: dir, TMP: dir, TMPDIR: dir },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^target \u03c0\u03b1\u03b9\u03c7\u03bd\u03af\u03b4\u03b9\.exe sha256 /m);
  assert.match(result.stdout, /^scratch /m);
});

// ---- audit 4, low severity: rows that cannot be written or lose their text, links to folders and unreadable folders -----

// A repo with one parity file, and a run of `parity.py bytes` on two equal files that records a row there.
function makeParityFixture() {
  const dir = makeTempDir();
  const repo = path.join(dir, 'repo');
  const parityFile = path.join(repo, '.agents', 'project', 're', 'PARITY.md');
  fs.mkdirSync(path.dirname(parityFile), { recursive: true });
  const file = writeFile(dir, 'a.bin', 'abc');
  const record = (...extra) => runScript(PARITY_SCRIPT, ['bytes', file, file, '--parity', 'FR-1', '--repo', repo, ...extra]);
  return { parityFile, record };
}

// Runs a script with every folder listing of a name that starts with "locked" refused: a folder without rights, on any system.
function runWithLockedFolders(scriptPath, args, options) {
  const wrapper = writeFile(makeTempDir(), 'wrapper.py', [
    'import errno, os, runpy, sys',
    'scandir = os.scandir',
    'def refuse(folder="."):',
    '    if os.path.basename(str(folder)).startswith("locked"):',
    '        raise PermissionError(errno.EACCES, "Permission denied", str(folder))',
    '    return scandir(folder)',
    'os.scandir = refuse',
    'sys.argv = sys.argv[1:]',
    'runpy.run_path(sys.argv[0], run_name="__main__")',
  ].join('\n'));
  return runScript(wrapper, [scriptPath, ...args], options);
}

// On Windows a junction, which needs no symlink right; elsewhere a symlink.
const linkFolder = (target, link) => fs.symlinkSync(target, link, 'junction');

test('parity --parity: a row that cannot be written ends with exit 2 and a reason, not as a difference (R4-SKREB-06)', { skip: SKIP_REASON }, () => {
  const encoded = makeParityFixture();
  fs.writeFileSync(encoded.parityFile, Buffer.from([0x23, 0x20, 0xe4, 0x0a]));
  const folder = makeParityFixture();
  fs.mkdirSync(folder.parityFile);
  for (const { record } of [encoded, folder]) {
    const result = record();
    assert.equal(result.code, EXIT_CANNOT, result.stdout + result.stderr);
    assert.match(result.stderr, /^not recorded: .+\r?\n$/);
  }
  assert.deepEqual([...fs.readFileSync(encoded.parityFile)], [0x23, 0x20, 0xe4, 0x0a]);
});

test('parity --parity: a rerun without --item keeps the text of the row (R4-SKREB-07)', { skip: SKIP_REASON }, () => {
  const { parityFile, record } = makeParityFixture();
  const row = () => fs.readFileSync(parityFile, 'utf8').split('\n').filter(line => line.startsWith('| FR-1 |')).join('\n');
  record('--item', 'header | C:\\dump\\ rule', '--status', 'red', '--evidence', 'first');
  assert.equal(row(), '| FR-1 | header \\| C:\\dump\\ rule | red | first |');
  for (const evidence of ['second', 'third']) {
    assert.equal(record('--evidence', evidence).code, EXIT_MATCH);
    assert.equal(row(), `| FR-1 | header \\| C:\\dump\\ rule | green | ${evidence} |`);
  }
  record('--item', 'new text', '--evidence', 'fourth');
  assert.equal(row(), '| FR-1 | new text | green | fourth |');
  // a row without a text gets the command, as a new row does
  fs.writeFileSync(parityFile, '| FR-1 |  | red | |\n');
  record('--evidence', 'fifth');
  assert.equal(row(), '| FR-1 | bytes | green | fifth |');
});

test('parity tree: a link to a folder counts by its target, a folder that cannot be listed is no match, empty folders are named (R4-SKREB-08)', { skip: SKIP_REASON }, () => {
  const dir = makeTempDir();
  const [first, second] = ['a', 'b'].map(name => path.join(dir, name));
  const tree = () => runScript(PARITY_SCRIPT, ['tree', first, second]);
  for (const folder of [first, second]) writeFile(folder, 'sub/same.txt', 'x');
  const outside = path.join(dir, 'outside');
  writeFile(outside, 'inner.txt', 'x');
  linkFolder(outside, path.join(first, 'link'));
  const missing = tree();
  assert.equal(missing.code, EXIT_DIFFERENT, missing.stdout + missing.stderr);
  assert.match(missing.stdout, /^missing in B: link\r?\n1 missing, 0 extra, 0 different/);
  linkFolder(outside, path.join(second, 'link'));
  const same = tree();
  assert.equal(same.code, EXIT_MATCH, same.stdout + same.stderr);
  assert.match(same.stdout, /^equal \(2 files\)\r?\n$/);
  fs.unlinkSync(path.join(second, 'link'));
  linkFolder(path.join(dir, 'a', 'sub'), path.join(second, 'link'));
  assert.match(tree().stdout, /^different: link /);
  fs.unlinkSync(path.join(first, 'link'));
  fs.unlinkSync(path.join(second, 'link'));

  fs.mkdirSync(path.join(first, 'sub', 'empty'));
  const empty = tree();
  assert.equal(empty.code, EXIT_MATCH);
  assert.match(empty.stdout, /^equal \(1 files\) \(empty folders are not compared: 1 empty only in A, 0 empty only in B\)\r?\n$/);

  writeFile(first, 'locked/file.txt', 'x');
  const locked = runWithLockedFolders(PARITY_SCRIPT, ['tree', first, second]);
  assert.equal(locked.code, EXIT_CANNOT, locked.stdout + locked.stderr);
  assert.match(locked.stderr, /^cannot check: .*Permission denied.*locked/);
});

test('re_workspace init: a link to a folder counts in the hash of a target, and a folder that cannot be listed stops it (R4-SKREB-08)', { skip: SKIP_REASON }, () => {
  const { dir, repo, workspace, init } = makeWorkspaceFixture();
  const target = path.join(dir, 'extracted');
  writeFile(target, 'one.bin', 'x');
  writeFile(target, 'locked/file.txt', 'x');
  const locked = runWithLockedFolders(WORKSPACE_SCRIPT, ['init', target, '--repo', repo], { env: { TEMP: dir, TMP: dir, TMPDIR: dir } });
  assert.equal(locked.code, EXIT_CANNOT, locked.stdout + locked.stderr);
  assert.match(locked.stderr, /^cannot init: .*Permission denied.*locked/);
  assert.ok(!fs.existsSync(workspace), 'nothing was written');

  const plain = init(target).report.sha256;
  const outside = path.join(dir, 'outside');
  writeFile(outside, 'inner.txt', 'x');
  linkFolder(outside, path.join(target, 'link'));
  const linked = init(target).report.sha256;
  assert.notEqual(linked, plain);
  // the link itself counts, not what lies behind it
  writeFile(outside, 'more.txt', 'x');
  assert.equal(init(target).report.sha256, linked);
});
