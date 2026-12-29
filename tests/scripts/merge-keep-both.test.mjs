// Checks scripts/merge-keep-both.mjs: diff3 conflict blocks of append-only files are resolved by keeping both
// sides; anything else is refused and the file stays byte for byte as it was. Files live in a scratch folder.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'scripts', 'merge-keep-both.mjs');
  const RUN_TIMEOUT_MS = 30000;
  const REFUSED_EXIT_CODE = 1;
  const USAGE_EXIT_CODE = 2;
  const BOM = '﻿';

  let testDir;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(testDir, { recursive: true });
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  // Writes `content` (a string, written as UTF-8 bytes as given, or a buffer) to a new file and returns its path.
  function writeFile(name, content) {
    const file = path.join(testDir, `${crypto.randomBytes(4).toString('hex')}-${name}`);
    fs.writeFileSync(file, content, 'utf8');
    return file;
  }

  function run(files, nodeArguments = []) {
    return spawnSync(process.execPath, [...nodeArguments, SCRIPT, ...files], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  // Runs the script with a preload in which the <failingCall>th call of fs.<method> fails with <code>, and with
  // <lasting> every call after it too. A failing write leaves half a file behind, as a full disk does.
  function runWithFailure(files, { method, failingCall, code, lasting = false }) {
    const preload = path.join(testDir, `${crypto.randomBytes(4).toString('hex')}-preload.cjs`);
    fs.writeFileSync(preload, `
const fs = require('node:fs');
const original = fs[${JSON.stringify(method)}];
let calls = 0;
fs[${JSON.stringify(method)}] = (...args) => {
  calls++;
  if (${lasting} ? calls < ${failingCall} : calls !== ${failingCall}) return original(...args);
  if (${JSON.stringify(method)} === 'writeFileSync') original(args[0], String(args[1]).slice(0, 5));
  throw Object.assign(new Error('simulated failure'), { code: ${JSON.stringify(code)} });
};
`);
    return run(files, ['--require', preload]);
  }

  const tempFilesLeft = () => fs.readdirSync(testDir).filter(name => name.endsWith('.merge-keep-both.tmp'));

  // A conflict block as diff3 writes it, with the given line ending.
  function block({ ours, base = [], theirs }, eol = '\n') {
    return ['<<<<<<< HEAD', ...ours, '||||||| merged common ancestors', ...base, '=======', ...theirs, '>>>>>>> feature']
      .map(line => line + eol).join('');
  }

  test('LF: keeps both sides of an empty-base block and separates them with one blank line', () => {
    const file = writeFile('lf.txt', `head\n${block({ ours: ['ours 1'], theirs: ['theirs 1'] })}tail\n`);
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), 'head\nours 1\n\ntheirs 1\ntail\n');
    assert.match(result.stdout, /1 block/);
    assert.ok(result.stdout.includes(file));
  });

  test('CRLF and BOM: keeps the line endings, the BOM and the inserted blank line in CRLF', () => {
    const content = `${BOM}head\r\n${block({ ours: ['ours 1', 'ours 2'], theirs: ['theirs 1'] }, '\r\n')}tail\r\n`;
    const file = writeFile('crlf.txt', content);
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    const bytes = fs.readFileSync(file);
    assert.deepEqual([...bytes.subarray(0, 3)], [0xEF, 0xBB, 0xBF]);
    assert.equal(bytes.toString('utf8'), `${BOM}head\r\nours 1\r\nours 2\r\n\r\ntheirs 1\r\ntail\r\n`);
    assert.equal(bytes.toString('utf8').replace(/\r\n/g, '').includes('\n'), false, 'no bare LF was introduced');
  });

  // R4-G1SCLAND-01
  test('lone carriage returns before, inside and after a block stay as they are', () => {
    const before = 'keep me\r\r\nprogress 1\rprogress 2\n\r\n';
    const content = `${before}${block({ base: ['last'], ours: ['last', 'a 1\ra 2'], theirs: ['last', 'b 1\r'] })}tail\rend\r`;
    const file = writeFile('lone-cr.txt', content);
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), `${before}last\na 1\ra 2\n\nb 1\r\ntail\rend\r`);
  });

  test('several blocks in one file: each is resolved and the count is printed', () => {
    const content = `a\n${block({ ours: ['o1'], theirs: ['t1'] })}b\n${block({ ours: ['o2'], theirs: ['t2'] })}c\n`;
    const file = writeFile('several.txt', content);
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), 'a\no1\n\nt1\nb\no2\n\nt2\nc\n');
    assert.match(result.stdout, /2 blocks/);
  });

  test('no extra blank line when ours already ends with one', () => {
    const file = writeFile('blank.txt', block({ ours: ['o1', ''], theirs: ['t1'] }));
    assert.equal(run([file]).status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), 'o1\n\nt1\n');
  });

  test('a base that is a common prefix of both sides is kept once, then ours, then theirs', () => {
    const file = writeFile('prefix.txt', block({ base: ['x', 'y'], ours: ['x', 'y', 'o1'], theirs: ['x', 'y', 't1'] }));
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), 'x\ny\no1\n\nt1\n');
  });

  test('a block whose base is not a prefix of both sides is refused with the file and line, file unchanged', () => {
    const content = `head\nmore\n${block({ base: ['old'], ours: ['changed'], theirs: ['old', 'added'] })}`;
    const file = writeFile('edit.txt', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.ok(result.stderr.includes(file), result.stderr);
    assert.match(result.stderr, /:3\b/, 'names the line of the block start');
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('two-way markers (no base section) are refused with the diff3 hint, file unchanged', () => {
    const content = 'head\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> feature\n';
    const file = writeFile('twoway.txt', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.ok(result.stderr.includes('merge.conflictStyle=diff3'), result.stderr);
    assert.ok(result.stderr.includes('git checkout --conflict=diff3'), result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('an unfinished block is refused and the file stays unchanged', () => {
    const content = 'head\n<<<<<<< HEAD\nours\n||||||| base\n=======\ntheirs\n';
    const file = writeFile('open.txt', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('with several files, one refusal leaves every file unchanged', () => {
    const good = `${block({ ours: ['o'], theirs: ['t'] })}`;
    const bad = block({ base: ['old'], ours: ['new'], theirs: ['other'] });
    const goodFile = writeFile('good.txt', good);
    const badFile = writeFile('bad.txt', bad);
    const result = run([goodFile, badFile]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.equal(fs.readFileSync(goodFile, 'utf8'), good);
    assert.equal(fs.readFileSync(badFile, 'utf8'), bad);
  });

  test('a file with no conflict block is refused, not reported as resolved, and stays unchanged', () => {
    const content = 'Title\n=======\nbody\n';
    const file = writeFile('setext.md', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.ok(result.stderr.includes(file), result.stderr);
    assert.match(result.stderr, /no conflict block/);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('markers of another size (conflict-marker-size) leave no block: refused, file unchanged', () => {
    const content = '<<<<<<<<<< HEAD\nours\n|||||||||| base\n==========\ntheirs\n>>>>>>>>>> feature\n';
    const file = writeFile('size.txt', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('a stray >>>>>>> or ||||||| line outside a block is refused, file unchanged', () => {
    for (const stray of ['>>>>>>> leftover', '||||||| leftover']) {
      const content = block({ ours: ['o'], theirs: ['t'] }) + stray + '\n';
      const file = writeFile('stray.txt', content);
      const result = run([file]);
      assert.equal(result.status, REFUSED_EXIT_CODE, stray);
      assert.match(result.stderr, /:7\b/, 'names the stray line');
      assert.equal(fs.readFileSync(file, 'utf8'), content);
    }
  });

  test('a theirs line that looks like a closing marker leaves a stray marker: refused, file unchanged', () => {
    const content = block({ ours: ['o'], theirs: ['t', '>>>>>>> quoted', 'more'] });
    const file = writeFile('quoted.txt', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('something already at the temp path of one file is kept and leaves every file unchanged', () => {
    const content = block({ ours: ['o'], theirs: ['t'] });
    const first = writeFile('first.txt', content);
    const second = writeFile('second.txt', content);
    fs.mkdirSync(second + '.merge-keep-both.tmp');
    const result = run([first, second]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.match(result.stderr, /\.merge-keep-both\.tmp already exists, no file was changed/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
    assert.equal(fs.readFileSync(first, 'utf8'), content);
    assert.equal(fs.readFileSync(second, 'utf8'), content);
    assert.deepEqual(tempFilesLeft(), [path.basename(second) + '.merge-keep-both.tmp'], 'only the one that was there');
    fs.rmdirSync(second + '.merge-keep-both.tmp');
  });

  // R4-SWTESTS-04
  test('a failed write leaves every file unchanged and no temp file, with a message and no stack trace', () => {
    const content = block({ ours: ['o'], theirs: ['t'] });
    const files = [writeFile('first.txt', content), writeFile('second.txt', content)];
    const result = runWithFailure(files, { method: 'writeFileSync', failingCall: 2, code: 'ENOSPC' });
    assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout + result.stderr);
    assert.equal(result.stderr.trim(), 'merge-keep-both: write failed (ENOSPC), no file was changed');
    for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), content);
    assert.deepEqual(tempFilesLeft(), []);
  });

  test('a file that cannot be replaced ends the run with the list of files already resolved, and no temp file stays', () => {
    const content = block({ ours: ['o'], theirs: ['t'] });
    for (const failingCall of [1, 2]) {
      const files = ['first', 'second', 'third'].map(name => writeFile(`${name}.txt`, content));
      const result = runWithFailure(files, { method: 'renameSync', failingCall, code: 'EPERM', lasting: true });
      assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout + result.stderr);
      const resolved = files.slice(0, failingCall - 1);
      assert.equal(result.stderr.trim(), `merge-keep-both: could not replace a file (EPERM); already resolved: ${resolved.join(', ') || 'none'}`);
      for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), resolved.includes(file) ? 'o\n\nt\n' : content);
      assert.deepEqual(tempFilesLeft(), []);
    }
  });

  // R4-SWWIN-04
  test('a rename that Windows refuses for a moment is tried again, so every file is resolved', () => {
    const files = ['first', 'second'].map(name => writeFile(`${name}.txt`, block({ ours: ['o'], theirs: ['t'] })));
    for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
      for (const file of files) fs.writeFileSync(file, block({ ours: ['o'], theirs: ['t'] }));
      const result = runWithFailure(files, { method: 'renameSync', failingCall: 2, code });
      assert.equal(result.status, 0, result.stderr);
      for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), 'o\n\nt\n');
    }
    assert.deepEqual(tempFilesLeft(), []);
  });

  test('a file that is not UTF-8 is refused and keeps its bytes', () => {
    const bytes = Buffer.concat([Buffer.from('Gr\xfc\xdfe\n', 'latin1'), Buffer.from(block({ ours: ['o'], theirs: ['t'] }))]);
    const file = writeFile('latin1.txt', bytes);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout);
    assert.ok(result.stderr.includes(`${file}: the file is not valid UTF-8`), result.stderr);
    assert.ok(fs.readFileSync(file).equals(bytes));
  });

  test('a block that starts inside another one, or ends before its =======, is refused with the line, file unchanged', () => {
    for (const [content, line, reason] of [
      ['head\n<<<<<<< HEAD\nours\n<<<<<<< HEAD\nmore\n||||||| base\n=======\ntheirs\n>>>>>>> feature\n', 4, 'a conflict block starts inside the block from line 2'],
      ['head\n<<<<<<< HEAD\nours\n||||||| base\nold\n>>>>>>> feature\ntail\n', 2, 'the block ends before its ======= line'],
    ]) {
      const file = writeFile('broken.txt', content);
      const result = run([file]);
      assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout);
      assert.ok(result.stderr.includes(`${file}:${line}: ${reason}`), result.stderr);
      assert.equal(fs.readFileSync(file, 'utf8'), content);
    }
  });

  test('no file argument is a usage error', () => {
    const result = run([]);
    assert.equal(result.status, USAGE_EXIT_CODE);
    assert.match(result.stderr, /usage/);
  });

  test('a missing file is refused by name', () => {
    const missing = path.join(testDir, 'does-not-exist.txt');
    const result = run([missing]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.ok(result.stderr.includes(missing), result.stderr);
  });

  // R234-08
  test('two table rows, two list items or two JSON lines stay contiguous; a paragraph after a list item keeps its blank line', () => {
    const table = writeFile('table.md', block({ ours: ['| A-02 | branch row |'], theirs: ['| A-01 | main row |'] }));
    const list = writeFile('list.md', block({ ours: ['- branch item'], theirs: ['- main item'] }));
    const jsonLines = writeFile('log.jsonl', block({ ours: ['{"id":2}'], theirs: ['{"id":1}'] }));
    const paragraph = writeFile('para.md', block({ ours: ['- branch item'], theirs: ['A paragraph from main.'] }));
    for (const file of [table, list, jsonLines, paragraph]) assert.equal(run([file]).status, 0);
    assert.equal(fs.readFileSync(table, 'utf8'), '| A-02 | branch row |\n| A-01 | main row |\n');
    assert.equal(fs.readFileSync(list, 'utf8'), '- branch item\n- main item\n');
    assert.equal(fs.readFileSync(jsonLines, 'utf8'), '{"id":2}\n{"id":1}\n');
    assert.equal(fs.readFileSync(paragraph, 'utf8'), '- branch item\n\nA paragraph from main.\n');
  });

  // R234-09
  test('a comment line that opens both entries of a code file stays in both; a Markdown heading is kept once', () => {
    const sides = { ours: ['# helper', 'a = 1'], theirs: ['# helper', 'b = 2'] };
    const code = writeFile('settings.py', block(sides));
    const notes = writeFile('notes.md', block(sides));
    const result = run([code, notes]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const commentLines = file => fs.readFileSync(file, 'utf8').split('# helper').length - 1;
    assert.equal(commentLines(code), 2, fs.readFileSync(code, 'utf8'));
    assert.equal(commentLines(notes), 1, fs.readFileSync(notes, 'utf8'));
  });

  test('--theirs-first puts what theirs added before what ours added after the base', () => {
    const file = writeFile('order.md', block({ base: ['x'], ours: ['x', 'A-02'], theirs: ['x', 'A-01'] }));
    const result = run(['--theirs-first', file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), 'x\nA-01\n\nA-02\n');
    const tableFile = writeFile('order-table.md', block({ ours: ['| A-02 |'], theirs: ['| A-01 |'] }));
    assert.equal(run(['--theirs-first', tableFile]).status, 0);
    assert.equal(fs.readFileSync(tableFile, 'utf8'), '| A-01 |\n| A-02 |\n');
  });

  // R4-G1SCLAND-03
  test('blank lines and headings both sides added alike are kept once, any other common line stays in both', () => {
    for (const [ours, theirs, expected] of [
      [['', '## 2026-01-02', '', '- branch'], ['', '## 2026-01-02', '', '- main'], '\n## 2026-01-02\n\n- branch\n- main\n'],
      [['## d'], ['## d', '- main'], '## d\n- main\n'],
      [['  {', '    "id": 2'], ['  {', '    "id": 1'], '  {\n    "id": 2\n\n  {\n    "id": 1\n'],
      [['## d', 'same', 'branch'], ['## d', 'same', 'main'], '## d\nsame\nbranch\n\nsame\nmain\n'],
    ]) {
      const file = writeFile('alike.md', `x\n${block({ ours, theirs })}`);
      const result = run([file]);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(fs.readFileSync(file, 'utf8'), `x\n${expected}`);
    }
    const file = writeFile('alike-order.md', block({ base: ['x'], ours: ['x', '## d', '- branch'], theirs: ['x', '## d', '- main'] }));
    assert.equal(run(['--theirs-first', file]).status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), 'x\n## d\n- main\n- branch\n');
  });

  // A repo whose merge of "theirs" into "ours" ended in a conflict in dir/<name>, with diff3 markers; returns the file.
  function conflictInRepo(name, { base, ours, theirs }) {
    const repo = path.join(testDir, crypto.randomBytes(4).toString('hex'));
    const file = path.join(repo, 'dir', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const git = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'merge.conflictStyle=diff3',
      // the PC's own setting would write the merged file with \r\n
      '-c', 'core.autocrlf=false', ...args],
      { cwd: repo, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    const commit = lines => {
      fs.writeFileSync(file, lines.map(line => `${line}\n`).join(''));
      git('add', '-A');
      assert.equal(git('commit', '-q', '-m', 'step').status, 0);
    };
    git('init', '-q', '-b', 'main');
    commit(base);
    git('switch', '-q', '-c', 'theirs');
    commit(theirs);
    git('switch', '-q', 'main');
    commit(ours);
    assert.equal(git('merge', 'theirs').status, 1, 'the merge ends in a conflict');
    return file;
  }

  // R4-SCLAND-15
  test('a ======= heading underline that both sides changed is part of the base: refused, file unchanged', () => {
    const underline = line => ['Title', line, 'body'];
    const file = conflictInRepo('heading.md', { base: underline('======='), ours: underline('-------'), theirs: underline('*******') });
    const content = fs.readFileSync(file, 'utf8');
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout);
    assert.ok(result.stderr.includes(`${file}:2: the base is not the start of both sides`), result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  test('an added ======= heading is kept as text: git\'s versions of the file show where the base ends', () => {
    const file = conflictInRepo('added.md', { base: ['x'], ours: ['x', 'from ours'], theirs: ['x', 'Theirs', '=======', 'from theirs'] });
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), 'x\nfrom ours\n\nTheirs\n=======\nfrom theirs\n');
  });

  test('more than one ======= line after the base marker is refused where git has no versions of the file', () => {
    const content = `head\n${block({ ours: ['o'], theirs: ['Theirs', '=======', 't'] })}`;
    const file = writeFile('no-stages.md', content);
    const result = run([file]);
    assert.equal(result.status, REFUSED_EXIT_CODE, result.stdout);
    assert.ok(result.stderr.includes(`${file}:2: the block has more than one ======= line`), result.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  });

  // R234-10
  test('every refused file is named, one line each, and no file is written', () => {
    const bad = block({ base: ['old'], ours: ['new'], theirs: ['other'] });
    const good = block({ ours: ['o'], theirs: ['t'] });
    const firstBad = writeFile('bad-1.txt', bad);
    const goodFile = writeFile('good-2.txt', good);
    const secondBad = writeFile('bad-3.txt', bad);
    const result = run([firstBad, goodFile, secondBad]);
    assert.equal(result.status, REFUSED_EXIT_CODE);
    assert.ok(result.stderr.includes(firstBad) && result.stderr.includes(secondBad), result.stderr);
    assert.equal(result.stderr.includes(goodFile), false, result.stderr);
    assert.equal(fs.readFileSync(goodFile, 'utf8'), good);
  });
});
