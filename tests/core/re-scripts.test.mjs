// Copyright 2026 reverse-engineering skill contributors
// (https://github.com/EncidXVII/claude-reverse-engineering-skill). Licensed under the Apache
// License, Version 2.0; the full text is in docs/THIRD-PARTY-NOTICES.md of TailorAgents.
// Test cases and fixtures ported from EncidXVII/claude-reverse-engineering-skill tests/test_scripts.py,
// Copyright the original authors, Licensed under the Apache License, Version 2.0; modified for
// TailorAgents, 2026-11-16: rewritten in node:test.
//
// Tests of the reverse-engineering skills: their frontmatter stays within budget, and the bundled
// standard-library Python scripts detect synthetic targets correctly without crashing or writing files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { SCRATCH_BASE } from '../support/rendered-clients.mjs';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILLS_DIR = path.join(REPO_DIR, 'core', 'skills');
const TRIAGE_SCRIPTS = path.join(SKILLS_DIR, 'reverse-engineer', 'scripts');
const NATIVE_SCRIPTS = TRIAGE_SCRIPTS;
const RE_DIR = path.join(SKILLS_DIR, 'reverse-engineer');
const RE_PARTS = fs.readdirSync(path.join(RE_DIR, 'parts')).map(name => `parts/${name}`).sort();
const SCRIPT_TIMEOUT_MS = 120000;

const UV_AVAILABLE = spawnSync('uv', ['--version'], { encoding: 'utf8', shell: false }).status === 0;
// uv downloads a Python when it finds none, which a slow or offline PC cannot do inside a test.
const PYTHON_AVAILABLE = UV_AVAILABLE && spawnSync('uv', ['python', 'find'], { encoding: 'utf8', shell: false, timeout: SCRIPT_TIMEOUT_MS }).status === 0;
const SKIP_REASON = PYTHON_AVAILABLE ? false : UV_AVAILABLE ? 'uv finds no Python on this PC (it would download one)' : 'uv is not installed (toolkit essential)';

function makeTempDir() {
  return fs.mkdtempSync(path.join(SCRATCH_BASE, 'test-re-'));
}

// Python prints \r\n on Windows; the tests compare lines.
const withUnixLineEnds = text => (text || '').replaceAll('\r\n', '\n');

function runPython(scriptPath, args) {
  const result = spawnSync('uv', ['run', '--no-project', 'python', '-I', scriptPath, ...args], {
    encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  const stdout = withUnixLineEnds(result.stdout);
  return { code: result.status, output: `${stdout}${withUnixLineEnds(result.stderr)}`, stdout };
}

function runJson(scriptPath, args) {
  const result = runPython(scriptPath, [...args, '--json']);
  let data = {};
  try {
    data = JSON.parse(result.stdout);
  } catch {
    data = { raw: result.output.slice(0, 300) };
  }
  return { code: result.code, data, stdout: result.stdout };
}

function writeFile(directory, name, bytes) {
  const filePath = path.join(directory, name);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, bytes);
  return filePath;
}

// Minimal valid PE32+ with one .text section; optionally a CLR (.NET) data directory.
function makePe({ clr = false, extra = Buffer.alloc(0) } = {}) {
  const dos = Buffer.alloc(0x80);
  dos.write('MZ', 0, 'latin1');
  dos.writeUInt32LE(0x80, 0x3c);
  const coff = Buffer.alloc(24);
  coff.write('PE\0\0', 0, 'latin1');
  coff.writeUInt16LE(0x8664, 4);
  coff.writeUInt16LE(1, 6);
  coff.writeUInt32LE(0x60000000, 8);
  coff.writeUInt16LE(240, 20);
  coff.writeUInt16LE(0x22, 22);
  const optional = Buffer.alloc(240);
  optional.writeUInt16LE(0x20b, 0);
  optional.writeUInt16LE(3, 68);
  optional.writeUInt32LE(16, 108);
  if (clr) {
    optional.writeUInt32LE(0x2000, 112 + 14 * 8);
    optional.writeUInt32LE(0x48, 112 + 14 * 8 + 4);
  }
  const section = Buffer.alloc(40);
  section.write('.text', 0, 'latin1');
  section.writeUInt32LE(0x1000, 8);
  section.writeUInt32LE(0x1000, 12);
  section.writeUInt32LE(0x200, 16);
  section.writeUInt32LE(0x200, 20);
  const headers = Buffer.concat([dos, coff, optional, section]);
  const padding = Buffer.alloc(0x200 - headers.length);
  return Buffer.concat([headers, padding, Buffer.alloc(0x200, 0x90), extra]);
}

function makeElfAarch64() {
  const header = Buffer.alloc(18);
  header.write('\x7fELF', 0, 'latin1');
  header[4] = 2;
  header[5] = 1;
  header[6] = 1;
  const typeAndMachine = Buffer.alloc(4);
  typeAndMachine.writeUInt16LE(3, 0);
  typeAndMachine.writeUInt16LE(183, 2);
  return Buffer.concat([header.subarray(0, 16), typeAndMachine, Buffer.alloc(100)]);
}

function fingerprintNames(data) {
  return (data.fingerprints || []).map(entry => entry.name);
}

function listFiles(directory) {
  return fs.readdirSync(directory, { recursive: true }).map(String).sort();
}

function readFrontmatter(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (!pair) continue;
    const value = pair[2];
    const isQuoted = /^".*"$/.test(value);
    if (!isQuoted && (value.includes(': ') || value.includes(' #'))) fields.unquotedKeys = [...(fields.unquotedKeys || []), pair[1]];
    fields[pair[1]] = value.replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

test('the skill has a name matching its folder and a quoted description, and its parts have no frontmatter', () => {
  const fields = readFrontmatter(path.join(RE_DIR, 'SKILL.md'));
  assert.equal(fields.name, 'reverse-engineer');
  assert.ok(fields.description);
  assert.ok(!(fields.unquotedKeys || []).includes('description'), 'unquoted description is not valid YAML');
  for (const part of RE_PARTS) assert.match(fs.readFileSync(path.join(RE_DIR, part), 'utf8'), /^# /, part);
});

test('the routing table names every part and tools.md has the game and emulator rows', () => {
  const routing = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'SKILL.md'), 'utf8');
  for (const part of RE_PARTS) {
    assert.ok(routing.includes('`' + part + '`'), `the routing does not name ${part}`);
  }
  const toolsCatalogue = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'tools.md'), 'utf8');
  for (const tool of ['UndertaleModTool', 'unrpa', 'unrpyc', 'blutter', 'Mesen', 'mGBA', 'DuckStation', 'melonDS', 'ares', 'BlastEm']) {
    assert.match(toolsCatalogue, new RegExp('\\b' + tool + '\\b'), `tools.md does not name ${tool}`);
  }
});

test('the routing table has a row for two versions of one program, and the section it names compares decompiled folders too', () => {
  const row = fs.readFileSync(path.join(RE_DIR, 'SKILL.md'), 'utf8').split('\n').find(line => line.startsWith('| two versions of one program |'));
  assert.ok(row, 'no row');
  assert.match(row, /`## Versions` of `parts\/native\.md`/);
  const versions = fs.readFileSync(path.join(RE_DIR, 'parts', 'native.md'), 'utf8').split('\n## Versions')[1].split('\n## ')[0];
  assert.match(versions, /parity\.py" tree "<temp>\/re\/<a>\/src" "<temp>\/re\/<b>\/src"/);
  assert.match(versions, /git diff --no-index/);
});

test('every bundled Python script compiles', { skip: SKIP_REASON }, () => {
  const scripts = fs.readdirSync(TRIAGE_SCRIPTS).map(name => path.join(TRIAGE_SCRIPTS, name)).filter(file => file.endsWith('.py'));
  assert.ok(scripts.length >= 5, `found ${scripts.length} scripts`);
  const source = 'import ast,sys\nfor p in sys.argv[1:]:\n    ast.parse(open(p,encoding="utf-8").read(),p)\n';
  const result = spawnSync('uv', ['run', '--no-project', 'python', '-I', '-c', source, ...scripts], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
});

test('triage.py routes native, managed and archive targets and survives malformed input', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const run = filePath => runJson(triage, [filePath, '--no-strings']);

    let result = run(writeFile(directory, 'a.out', makeElfAarch64()));
    assert.equal(result.code, 0);
    assert.equal(result.data.route_key, 'native-elf');
    assert.equal(result.data.format_details?.arch, 'AArch64');
    assert.equal(result.data.hashes?.sha256?.length, 64);

    result = run(writeFile(directory, 'native.exe', makePe()));
    assert.equal(result.data.route_key, 'native-pe');
    assert.equal(result.data.format_details?.arch, 'x86-64');

    result = run(writeFile(directory, 'managed.dll', makePe({ clr: true })));
    assert.equal(result.data.route_key, 'dotnet');

    result = run(writeFile(directory, 'node.exe', makePe({ extra: Buffer.from('node_modules electron chrome-devtools') })));
    assert.equal(result.code, 0);
    assert.equal(result.data.route_key, 'native-pe');
    assert.ok(!fingerprintNames(result.data).includes('Electron app'), 'no false Electron on a plain PE');

    result = run(writeFile(directory, 'Main.class', Buffer.concat([Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 0x41]), Buffer.alloc(32)])));
    assert.equal(result.data.route_key, 'java-class');

    for (const [name, bytes] of [['trunc_pe', Buffer.from('MZ\0\0', 'latin1')], ['trunc_elf', Buffer.from('\x7fELF', 'latin1')], ['empty', Buffer.alloc(0)]]) {
      assert.equal(run(writeFile(directory, name, bytes)).code, 0, `no crash on ${name}`);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py masks secret-shaped strings unless --show-secrets is given', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const fakeKey = `AKIA${'ABCDEFGHIJKLMNOP'}`;
    const target = writeFile(directory, 'secret.bin', Buffer.from(`padding\0${fakeKey}\0more padding text here\0`));
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const masked = runPython(triage, [target]);
    assert.equal(masked.code, 0);
    assert.ok(!masked.stdout.includes(fakeKey), 'the full key is not in the default report');
    assert.ok(masked.stdout.includes('AKIA***'), 'the masked form is shown');
    assert.ok(!masked.stdout.includes('MNOP'), 'no tail of the key is shown');
    const revealed = runPython(triage, [target, '--show-secrets']);
    assert.ok(revealed.stdout.includes(fakeKey), '--show-secrets prints the key');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py finds URLs, API calls and crypto, and masks secrets', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const fakeKey = `AKIA${'ABCDEFGHIJKLMNOP'}`;
    writeFile(directory, 'Api.java', [
      'package com.example.app;', 'import android.app.Activity;', '@GET("v2/users/{id}/profile")',
      'String u = "https://api.example.io/v1/items/{itemId}";', 'OkHttpClient c;',
      'Cipher.getInstance("AES/CBC/PKCS5Padding");', `String k = "${fakeKey}";`, ''].join('\n'));
    const before = listFiles(directory);
    const result = runJson(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]);
    assert.equal(result.code, 0);
    const findings = Object.fromEntries(Object.entries(result.data.findings || {}).map(([kind, found]) => [kind, Object.keys(found || {})]));
    assert.ok((findings.url || []).includes('https://api.example.io/v1/items/{itemId}'), JSON.stringify(findings.url));
    assert.ok((findings.endpoint || []).includes('GET v2/users/{id}/profile'), JSON.stringify(findings.endpoint));
    assert.ok((findings.crypto || []).includes('AES'));
    assert.ok(!(findings.host || []).includes('com.example.app'), 'package names are not hosts');
    assert.ok((findings.secret_ish || []).length > 0 && !JSON.stringify(findings.secret_ish).includes(fakeKey), 'secret masked');
    assert.ok(!result.stdout.includes(fakeKey), 'the full key is nowhere in stdout');
    assert.deepEqual(listFiles(directory), before, 'the script writes no files');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// Secrets that sit inside a URL: userinfo password, secret-named query values, a key-shaped path part.
// The AKIA key is built from parts so the source holds no key-shaped literal.
const FAKE_AWS_KEY = `AKIA${'QRSTUVWXYZ234567'}`;
const URL_SECRET_VALUES = [
  'hunter2pass', 'tok123secret', 'keyvalue99', 'sigvalue77', FAKE_AWS_KEY,
  'refreshval456', 'amzsigval88', 'fragtokval321', 'p4ss.io', 'github_pat_FAKEFAKEFAKEFAKE0000',
  'apitokval11', 'xapikeyval12', 'sesstokval13', 'privtokval14', 'oauthtokval15', 'passwdval16',
];
const URL_WITH_SECRETS = `https://admin:hunter2pass@api.example.io/${FAKE_AWS_KEY}/v1/items?token=tok123secret&Api_Key=keyvalue99&page=2&sig=sigvalue77`
  + '&refresh_token=refreshval456&X-Amz-Signature=amzsigval88#access_token=fragtokval321'
  + ' https://u:p4ss.io@h.io/x https://github_pat_FAKEFAKEFAKEFAKE0000@github.com/owner/repo.git'
  + ' https://api.example.io/v2?api_token=apitokval11&x-api-key=xapikeyval12&sessionToken=sesstokval13'
  + '&private_token=privtokval14&oauth_token=oauthtokval15&passwd=passwdval16';

function assertNoUrlSecrets(output, label) {
  for (const secret of URL_SECRET_VALUES) assert.ok(!output.includes(secret), `${label}: ${secret} is printed`);
  assert.ok(output.includes('api.example.io') && output.includes('/v1/items'), `${label}: host and path stay readable`);
  assert.ok(output.includes('page=2'), `${label}: harmless query values stay`);
}

test('extract_endpoints.py masks secrets inside URLs unless --show-secrets is given', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    writeFile(directory, 'urls.txt', `endpoint = ${URL_WITH_SECRETS}\n`);
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    for (const extra of [[], ['--json']]) {
      assertNoUrlSecrets(runPython(script, [directory, ...extra]).stdout, `extract_endpoints ${extra.join(' ')}`);
    }
    // The text report cuts values at 100 characters, so the full value is checked in the JSON.
    const revealed = runPython(script, [directory, '--json', '--show-secrets']).stdout;
    for (const secret of URL_SECRET_VALUES) assert.ok(revealed.includes(secret), `--show-secrets prints ${secret}`);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py masks secrets inside URLs unless --show-secrets is given', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const target = writeFile(directory, 'urls.bin', Buffer.from(`padding\0${URL_WITH_SECRETS}\0more padding text here\0`));
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    for (const extra of [[], ['--json']]) {
      assertNoUrlSecrets(runPython(triage, [target, ...extra]).stdout, `triage ${extra.join(' ')}`);
    }
    const revealed = runPython(triage, [target, '--show-secrets']).stdout;
    for (const secret of URL_SECRET_VALUES) assert.ok(revealed.includes(secret), `--show-secrets prints ${secret}`);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// Token shapes the keyword search never saw (S7-03, S7-19): none may print, and the keyword hit shows its line.
const FAKE_TOKENS = [
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r',
  'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8',
  'sk-proj-' + 'Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2Ji1H',
  'BearerTokenValue1234567890abcdef',
];
const FAKE_PEM_BODY = [
  'MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun',
  'VTLw7onLRnrq0/IzW7yWR7QkrmBL7jTKEn5u+qKhbwKfBstIs+bMY2Zkp18gnTxK',
  'LxoS+tdexFCSpcvGfWZ0OfNRtaDCPAqXBuTa3dyVLv0oHYD6zELD9jgBcEXy3Yd2',
];

test('triage.py hides private-key bodies, tokens and secret values; the keyword hit shows its masked line', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const text = [
      '-----BEGIN RSA PRIVATE KEY-----', ...FAKE_PEM_BODY, '-----END RSA PRIVATE KEY-----',
      'Authorization: Bearer ' + FAKE_TOKENS[0], 'token=' + FAKE_TOKENS[1], 'key ' + FAKE_TOKENS[2],
      'password=hunter2hunter2', 'Authorization: Bearer ' + FAKE_TOKENS[3], ''].join('\n');
    const target = writeFile(directory, 'secrets.bin', Buffer.from(text));
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    for (const extra of [[], ['--json']]) {
      const output = runPython(triage, [target, ...extra]).stdout;
      for (const secret of [...FAKE_PEM_BODY, ...FAKE_TOKENS, 'hunter2hunter2']) {
        assert.ok(!output.includes(secret), `${extra.join(' ')}: ${secret} is printed`);
      }
      assert.ok(output.includes('BEGIN RSA PRIVATE KEY'), 'the header line stays');
      assert.ok(output.includes('password=***'), 'the keyword hit shows its line with the value masked');
    }
    const revealed = runPython(triage, [target, '--show-secrets']).stdout;
    assert.ok(revealed.includes(FAKE_PEM_BODY[0]) && revealed.includes('hunter2hunter2'), '--show-secrets prints them');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py masks JSON, XML and space-separated secret values and a one-line PEM', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const secrets = ['hunter2hunter2', 'S3cr3tValueXYZ123', 'xmlPassValue99', 'TclKeyValue777', 'LuxRT4kmOnelineBodyQ'];
    const text = [
      '{"password": "hunter2hunter2", "client_secret": "S3cr3tValueXYZ123"}',
      '<password>xmlPassValue99</password>',
      'set api_key "TclKeyValue777"',
      '{"private_key":"-----BEGIN PRIVATE KEY-----\\nLuxRT4kmOnelineBodyQ\\n-----END PRIVATE KEY-----\\n"}', ''].join('\n');
    const target = writeFile(directory, 'forms.bin', Buffer.from(text));
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    for (const extra of [[], ['--json']]) {
      const output = runPython(triage, [target, ...extra]).stdout;
      for (const secret of secrets) {
        assert.ok(!output.includes(secret), `${extra.join(' ')}: ${secret} is printed`);
      }
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py and extract_endpoints.py mask the same token shapes the same way and show no key tail', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const shapes = [FAKE_AWS_KEY, FAKE_TOKENS[0], FAKE_TOKENS[1], FAKE_TOKENS[2]];
    const target = writeFile(directory, 'tokens.txt', shapes.map(token => `value = "${token}"`).join('\n') + '\n');
    const triage = runPython(path.join(TRIAGE_SCRIPTS, 'triage.py'), [target]).stdout;
    const endpoints = runPython(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]).stdout;
    for (const token of shapes) {
      assert.ok(!triage.includes(token) && !endpoints.includes(token), 'token printed');
      assert.ok(!triage.includes(token.slice(-4)) && !endpoints.includes(token.slice(-4)), 'tail printed');
    }
    const masks = ['AKIA***', 'jwt***', 'gh_token***', 'sk-***'];
    for (const mask of masks) {
      assert.ok(triage.includes(mask), `triage shows ${mask}`);
      assert.ok(endpoints.includes(mask), `extract_endpoints shows ${mask}`);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py finds Windows paths, not "monotonic"; single stray words keep the route; fat Mach-O points to parts/native.md', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const withPath = writeFile(directory, 'a.bin', Buffer.from('padding\0build C:\\Users\\dev\\src\\app.pdb here\0clock_monotonic\0x'));
    const interesting = runJson(triage, [withPath]).data.interesting || {};
    assert.ok((interesting.path || []).length > 0, JSON.stringify(interesting));
    assert.ok(!JSON.stringify(interesting.toolchain || []).includes('mono'), 'monotonic is no toolchain');
    for (const marker of ['ELECTRON_RUN_AS_NODE=', 'see InstallShield docs', 'UnityPlayer.dll']) {
      const file = writeFile(directory, `marker-${marker.length}.exe`, makePe({ extra: Buffer.from(marker) }));
      const result = runJson(triage, [file, '--no-strings']);
      assert.equal(result.data.route_key, 'native-pe', marker);
      assert.ok(fingerprintNames(result.data).some(name => name.endsWith('(possible)')), `${marker} is only possible`);
    }
    const sure = runJson(triage, [writeFile(directory, 'real.exe', makePe({ extra: Buffer.from('electron.asar Electron') })), '--no-strings']);
    assert.equal(sure.data.route_key, 'asar');
    const fatHeader = Buffer.alloc(28);
    fatHeader.writeUInt32BE(0xcafebabe, 0);
    fatHeader.writeUInt32BE(1, 4);
    fatHeader.writeUInt32BE(0x0100000c, 8);
    const fat = runJson(triage, [writeFile(directory, 'fat.bin', Buffer.concat([fatHeader, Buffer.alloc(64)])), '--no-strings']);
    assert.equal(fat.data.route_key, 'macho-fat');
    assert.ok(fat.data.next_steps[0].includes('parts/native.md') && !fat.data.next_steps.join('\n').includes('ios.md'), fat.data.next_steps[0]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py prints each fingerprint hint once and exits 2 with one line for an unreadable file', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const target = writeFile(directory, 'app.exe', makePe({ extra: Buffer.from('electron.asar Electron') }));
    const output = runPython(triage, [target, '--no-strings']).stdout;
    assert.equal(output.split('app code lives in resources/app.asar').length - 1, 1, 'the hint is printed once');
    // A file locked by another process cannot be made portably, so open() fails the way a sharing violation does.
    const wrapper = writeFile(directory, 'run-unreadable.py', [
      'import builtins, importlib.util, sys',
      'sys.dont_write_bytecode = True',
      'def refuse(*arguments, **options):',
      '    raise PermissionError(13, "Permission denied")',
      'builtins.open = refuse',
      `spec = importlib.util.spec_from_file_location("triage", ${JSON.stringify(triage)})`,
      'module = importlib.util.module_from_spec(spec)',
      'sys.modules["triage"] = module',
      'spec.loader.exec_module(module)',
      `sys.exit(module.main([${JSON.stringify(target)}]))`, ''].join('\n'));
    const failing = runPython(wrapper, []);
    assert.equal(failing.code, 2);
    assert.equal(failing.output.trim().split('\n').length, 1, failing.output);
    assert.ok(failing.output.startsWith('error: cannot read'), failing.output);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py sends a PyInstaller program to parts/managed.md, which has a Python row, and the routing table names Python', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const marker = Buffer.from('MEI\x0c\x0b\x0a\x0b\x0e', 'latin1');
    const report = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [writeFile(directory, 'tool.exe', makePe({ extra: marker })), '--no-strings']).data;
    assert.equal(report.route_key, 'python');
    assert.match(report.next_steps[0], /parts\/managed\.md \(Python\)/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  const read = (...parts) => fs.readFileSync(path.join(RE_DIR, ...parts), 'utf8');
  assert.match(read('parts', 'managed.md'), /^\| Python [^\n]*pyinstxtractor-ng/m);
  assert.match(read('SKILL.md'), /^\| [^\n|]*Python \(PyInstaller[^\n]*\| `parts\/managed\.md` \|/m);
  assert.match(read('tools.md'), /^\| pyinstxtractor-ng \|/m);
});

test('app_inspect.py names Unity IL2CPP and Godot games', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const unity = path.join(directory, 'UnityGame');
    writeFile(unity, 'Demo_Data/globalgamemanagers', Buffer.concat([Buffer.alloc(20), Buffer.from('2022.3.10f1'), Buffer.alloc(20)]));
    writeFile(unity, 'GameAssembly.dll', Buffer.from('MZ'));
    const metadata = Buffer.alloc(8);
    metadata.writeUInt32LE(0xfab11baf, 0);
    metadata.writeInt32LE(29, 4);
    writeFile(unity, 'Demo_Data/il2cpp_data/Metadata/global-metadata.dat', metadata);
    let result = runJson(inspect, [unity]);
    assert.equal(result.code, 0);
    assert.equal(result.data.engine, 'Unity');
    assert.equal(result.data.backend, 'IL2CPP');
    assert.equal(result.data.version, '2022.3.10f1');
    assert.equal(result.data.il2cpp_metadata_version, 29);

    const pck = Buffer.alloc(20);
    pck.write('GDPC', 0, 'latin1');
    [2, 4, 2, 1].forEach((value, index) => pck.writeUInt32LE(value, 4 + index * 4));
    const godot = path.join(directory, 'GodotGame');
    writeFile(godot, 'game.pck', pck);
    result = runJson(inspect, [godot]);
    assert.equal(result.data.engine, 'Godot');
    assert.equal(result.data.version, '4.2.1');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// Tiny synthetic images: only the header bytes the detector reads are filled in.
function blobWith(size, fields) {
  const blob = Buffer.alloc(size);
  for (const [offset, value] of fields) {
    if (typeof value === 'string') blob.write(value, offset, 'latin1');
    else Buffer.from(value).copy(blob, offset);
  }
  return blob;
}

function uint16(value) {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(value);
  return bytes;
}

function uint32(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}

const GB_LOGO_BYTES = [0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d, 0x00, 0x0b];
const GBA_LOGO_BYTES = [0x24, 0xff, 0xae, 0x51, 0x69, 0x9a, 0xa2, 0x21];
const RAW_SYNC = [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00];

// The same N64 header in the three byte orders a dump can have.
const N64_BIG_ENDIAN = blobWith(0x80, [[0, [0x80, 0x37, 0x12, 0x40]], [0x20, 'TEST N64']]);

function swapBytePairs(bytes) {
  return Buffer.from(bytes).swap16();
}

function reverseWords(bytes) {
  return Buffer.from(bytes).swap32();
}

const CONSOLE_IMAGES = [
  ['plain.iso', 'disc-iso', blobWith(0x8100, [[0x8001, 'CD001'], [0x8028, 'MY_VOLUME']])],
  ['raw.bin', 'disc-iso', blobWith(40000, [[0, RAW_SYNC], [37649, 'CD001']])],
  ['ps1.iso', 'disc-psx', blobWith(0x9000, [[0x8001, 'CD001'], [0xA00, 'SYSTEM.CNF;1'], [0x2000, 'BOOT = cdrom:\\SLUS_000.01;1\r\nTCB = 4\r\n']])],
  ['ps2.iso', 'disc-psx', blobWith(0x9000, [[0x8001, 'CD001'], [0xA00, 'SYSTEM.CNF;1'], [0x2000, 'BOOT2 = cdrom0:\\SLUS_200.01;1\r\nVER = 1.00\r\n']])],
  ['game.cue', 'disc-cue', Buffer.from('FILE "game.bin" BINARY\r\n  TRACK 01 MODE2/2352\r\n    INDEX 01 00:00:00\r\n')],
  ['mario.nes', 'nes', blobWith(32, [[0, [0x4e, 0x45, 0x53, 0x1a, 2, 1, 0x10, 0x00]]])],
  ['snes.sfc', 'snes', blobWith(0x8000, [[0x7fc0, 'TEST CART'], [0x7fd5, [0x20]], [0x7fdc, uint16(0xedcb)], [0x7fde, uint16(0x1234)]])],
  ['snes-copier.smc', 'snes', blobWith(0x8200, [[0x7fc0 + 512, 'TEST CART'], [0x7fd5 + 512, [0x21]], [0x7fdc + 512, uint16(0xedcb)], [0x7fde + 512, uint16(0x1234)]])],
  ['game.gb', 'gb', blobWith(0x200, [[0x104, GB_LOGO_BYTES], [0x134, 'TESTGAME'], [0x147, [0x01]]])],
  ['game.gba', 'gba', blobWith(0x200, [[4, GBA_LOGO_BYTES], [0xa0, 'TESTGBA'], [0xac, 'ATST'], [0xb2, [0x96]]])],
  ['big.z64', 'n64', N64_BIG_ENDIAN],
  ['swapped.v64', 'n64', swapBytePairs(N64_BIG_ENDIAN)],
  ['little.n64', 'n64', reverseWords(N64_BIG_ENDIAN)],
  ['game.nds', 'nds', blobWith(0x200, [[0, 'TESTDS'], [0xc, 'ATDS'], [0x20, uint32(0x4000)], [0x28, uint32(0x2000000)], [0xc0, GBA_LOGO_BYTES], [0x15c, uint16(0xcf56)]])],
  ['game.md', 'megadrive', blobWith(0x200, [[0x100, 'SEGA MEGA DRIVE '], [0x120, 'TEST GAME'], [0x180, 'GM 00000000-00']])],
  ['boot.exe', 'psx-exe', blobWith(0x800, [[0, 'PS-X EXE'], [0x10, uint32(0x80010000)], [0x18, uint32(0x80010000)]])],
  ['dos.exe', 'dos-exe', blobWith(0x100, [[0, 'MZ'], [2, uint16(0x30)], [4, uint16(1)], [8, uint16(4)], [0x18, uint16(0x1c)]])],
  ['win16.exe', 'ne-exe', blobWith(0x200, [[0, 'MZ'], [0x18, uint16(0x40)], [0x3c, uint32(0x80)], [0x80, 'NE'], [0x80 + 0x36, [2]]])],
  ['dos4g.exe', 'le-exe', blobWith(0x200, [[0, 'MZ'], [0x18, uint16(0x40)], [0x3c, uint32(0x80)], [0x80, 'LE'], [0x88, uint16(2)], [0x8a, uint16(3)], [0x100, 'DOS/4GW Protected Mode']])],
  ['os2.exe', 'le-exe', blobWith(0x200, [[0, 'MZ'], [0x18, uint16(0x40)], [0x3c, uint32(0x80)], [0x80, 'LX'], [0x88, uint16(2)], [0x8a, uint16(1)]])],
];

test('triage.py routes disc images, console ROMs and DOS-era executables', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    for (const [name, expectedRoute, bytes] of CONSOLE_IMAGES) {
      const result = runJson(triage, [writeFile(directory, name, bytes), '--no-strings']);
      assert.equal(result.code, 0, name);
      assert.equal(result.data.route_key, expectedRoute, `${name}: ${result.data.file_label}`);
      assert.ok(result.data.next_steps?.[0]?.length > 20, `${name} has a route text`);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py reads the header facts of console and DOS images', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const details = name => runJson(triage, [writeFile(directory, name, CONSOLE_IMAGES.find(entry => entry[0] === name)[2]), '--no-strings']).data;
    assert.equal(details('plain.iso').format_details.volume_id, 'MY_VOLUME');
    assert.equal(details('ps1.iso').format_details.platform, 'PlayStation');
    assert.equal(details('ps1.iso').format_details.boot_file, 'SLUS_000.01');
    assert.equal(details('ps2.iso').format_details.platform, 'PlayStation 2');
    assert.equal(details('mario.nes').format_details.mapper, 1);
    assert.equal(details('mario.nes').format_details.prg_rom_kib, 32);
    assert.equal(details('snes.sfc').format_details.map_mode, 'LoROM');
    assert.equal(details('snes-copier.smc').format_details.copier_header, true);
    assert.equal(details('game.gb').format_details.title, 'TESTGAME');
    assert.equal(details('game.gba').format_details.game_code, 'ATST');
    for (const name of ['big.z64', 'swapped.v64', 'little.n64']) assert.equal(details(name).format_details.title, 'TEST N64', name);
    assert.ok(details('big.z64').notes.length === 0 && details('swapped.v64').notes.some(note => note.includes('convert')));
    assert.equal(details('game.nds').format_details.title, 'TESTDS');
    assert.ok(details('game.nds').format_details.arm9.includes('0x4000'));
    assert.equal(details('game.md').format_details.title_domestic, 'TEST GAME');
    assert.equal(details('boot.exe').format_details.load_address, '0x80010000');
    assert.equal(details('win16.exe').format_details.target_os, 'Windows');
    assert.equal(details('dos4g.exe').format_details.cpu, '80386');
    assert.ok(fingerprintNames(details('dos4g.exe')).includes('DOS/4G(W) extender'));
    assert.equal(details('os2.exe').format_details.format, 'LX');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py folder mode finds a SNES ROM with a 512-byte copier header beyond the 64 KiB read', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const copier = 512;
    writeFile(directory, 'big.smc', blobWith(0x10000 + copier, [[0x7fc0 + copier, 'TEST CART'], [0x7fd5 + copier, [0x20]], [0x7fdc + copier, uint16(0xedcb)], [0x7fde + copier, uint16(0x1234)]]));
    // HiROM: the header at 0xFFC0 lies past 64 KiB once the copier header is in front
    writeFile(directory, 'hirom.smc', blobWith(0x10000 + copier, [[0xffc0 + copier, 'TEST HIROM'], [0xffd5 + copier, [0x21]], [0xffdc + copier, uint16(0xedcb)], [0xffde + copier, uint16(0x1234)]]));
    const result = runJson(triage, [directory, '--no-strings']);
    assert.equal(result.code, 0);
    assert.equal(result.data.directory.by_route.snes, 2, JSON.stringify(result.data.directory.by_route));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py does not take ordinary files for ROMs or discs, and a PE stays a PE', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const badSnes = blobWith(0x8000, [[0x7fc0, 'NOT A ROM'], [0x7fdc, uint16(0x1111)], [0x7fde, uint16(0x2222)]]);
    for (const [name, bytes] of [['text.txt', Buffer.from('FILE is mentioned here\nTRACK nothing\n')], ['bad.sfc', badSnes], ['zeros.bin', Buffer.alloc(0x9000)]]) {
      assert.equal(runJson(triage, [writeFile(directory, name, bytes), '--no-strings']).data.route_key, 'unknown', name);
    }
    assert.equal(runJson(triage, [writeFile(directory, 'real.exe', makePe()), '--no-strings']).data.route_key, 'native-pe');
    // directory mode: a ROM and a disc image inside a folder are listed as notable files
    const folder = path.join(directory, 'dump');
    writeFile(folder, 'game.gb', CONSOLE_IMAGES.find(entry => entry[0] === 'game.gb')[2]);
    writeFile(folder, 'disc.iso', CONSOLE_IMAGES.find(entry => entry[0] === 'plain.iso')[2]);
    writeFile(folder, 'old.exe', CONSOLE_IMAGES.find(entry => entry[0] === 'dos.exe')[2]);
    const byRoute = runJson(triage, [folder]).data.directory?.by_route || {};
    assert.equal(byRoute.gb, 1);
    assert.equal(byRoute['disc-iso'], 1);
    assert.equal(byRoute['dos-exe'], 1);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('app_inspect.py names GameMaker, Ren\'Py, RPG Maker, Love2D, Cocos, Defold and Flutter', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const inFolder = (folder, files) => {
      const root = path.join(directory, folder);
      for (const [name, bytes] of Object.entries(files)) writeFile(root, name, bytes);
      return runJson(inspect, [root]).data;
    };
    const gen8 = blobWith(24, [[0, 'FORM'], [4, uint32(16)], [8, 'GEN8'], [12, uint32(8)], [16, [0, 17]]]);

    let data = inFolder('gamemaker', { 'data.win': gen8, 'Game.exe': Buffer.from('MZ') });
    assert.equal(data.engine, 'GameMaker');
    assert.equal(data.bytecode_version, 17);
    assert.equal(data.platform, 'game');
    assert.equal(inFolder('not-gamemaker', { 'data.win': Buffer.from('plain text, not a FORM file') }).engine, undefined);

    data = inFolder('renpy', { 'game/archive.rpa': Buffer.from('RPA-3.0 0000000000000100 42\n'), 'renpy/__init__.pyo': Buffer.alloc(4) });
    assert.equal(data.engine, "Ren'Py");
    assert.equal(data.archive_format, 'RPA-3.0');
    assert.equal(inFolder('renpy-scripts', { 'game/script.rpyc': Buffer.alloc(4) }).engine, "Ren'Py");

    assert.equal(inFolder('rpg-mv', { 'www/js/rpg_core.js': Buffer.from('//'), 'www/data/System.json': Buffer.from('{}') }).engine, 'RPG Maker MV');
    assert.equal(inFolder('rpg-mz', { 'js/rmmz_core.js': Buffer.from('//') }).engine, 'RPG Maker MZ');
    assert.equal(inFolder('rpg-ace', { 'Game.rgss3a': Buffer.from('RGSSAD\0\x03') }).engine, 'RPG Maker VX Ace');
    assert.equal(inFolder('rpg-xp', { 'Game.rgssad': Buffer.from('RGSSAD\0\x01') }).engine, 'RPG Maker XP');

    assert.equal(inFolder('love-dll', { 'love.dll': Buffer.from('MZ'), 'game.exe': Buffer.from('MZ') }).engine, 'Love2D');
    assert.equal(inFolder('love-file', { 'game.love': Buffer.from('PK') }).engine, 'Love2D');
    assert.equal(inFolder('cocos', { 'libcocos2d.dll': Buffer.from('MZ'), 'game.exe': Buffer.from('MZ') }).engine, 'Cocos2d-x');
    assert.equal(inFolder('cocos-android', { 'lib/arm64-v8a/libcocos2djs.so': Buffer.alloc(4) }).engine, 'Cocos2d-x');
    assert.equal(inFolder('defold', { 'game.dmanifest': Buffer.alloc(4), 'game.arcd': Buffer.alloc(4) }).engine, 'Defold');
    data = inFolder('flutter', { 'data/flutter_assets/AssetManifest.json': Buffer.from('{}'), 'data/app.so': Buffer.alloc(4), 'flutter_windows.dll': Buffer.from('MZ') });
    assert.equal(data.engine, 'Flutter');
    assert.equal(data.platform, 'app');
    assert.equal(inFolder('flutter-android', { 'lib/arm64-v8a/libapp.so': Buffer.alloc(4) }).engine, 'Flutter');
    assert.equal(inFolder('lone-app-so', { 'plugins/app.so': Buffer.alloc(4) }).engine, undefined);

    // single files: data.win, an .rpa archive, an exe with a zip (main.lua) appended
    assert.equal(runJson(inspect, [writeFile(directory, 'single/data.win', gen8)]).data.engine, 'GameMaker');
    assert.equal(runJson(inspect, [writeFile(directory, 'single/a.rpa', Buffer.from('RPA-3.0 0000000000000100 42\n'))]).data.engine, "Ren'Py");
    const zipPath = path.join(directory, 'single', 'zip-source.zip');
    const zipMaker = 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\nz.writestr("main.lua","print(1)")\nz.close()\n';
    assert.equal(spawnSync('uv', ['run', '--no-project', 'python', '-I', '-c', zipMaker, zipPath], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS }).status, 0);
    const zipBytes = fs.readFileSync(zipPath);
    assert.equal(runJson(inspect, [writeFile(directory, 'single/game.love', zipBytes)]).data.engine, 'Love2D');
    data = runJson(inspect, [writeFile(directory, 'single/fused.exe', Buffer.concat([makePe(), zipBytes]))]).data;
    assert.equal(data.engine, 'Love2D');
    assert.equal(data.platform, 'game');
    assert.equal(runJson(inspect, [writeFile(directory, 'single/libapp.so', makeElfAarch64())]).data.engine, 'Flutter');
    assert.ok(runJson(inspect, [writeFile(directory, 'single/other.so', makeElfAarch64())]).data.error, 'an ordinary ELF is not named an engine');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('check_tools.py reports tools as JSON and exits 0', { skip: SKIP_REASON }, () => {
  const result = runPython(path.join(TRIAGE_SCRIPTS, 'check_tools.py'), ['--json']);
  assert.equal(result.code, 0, result.output.slice(0, 300));
  assert.doesNotThrow(() => JSON.parse(result.stdout));
});

test('running the scripts leaves no bytecode cache in the skill folders', { skip: SKIP_REASON }, () => {
  for (const directory of [TRIAGE_SCRIPTS, NATIVE_SCRIPTS]) {
    assert.ok(!fs.existsSync(path.join(directory, '__pycache__')), `${directory} has __pycache__`);
  }
});


// ---- S7-02, S7-08, S7-10, S7-13, S7-14, S7-17, S7-18, S7-22, S7-23, S7-24, S7-25 -------------------------------------

function utf16(text) {
  return Buffer.from(text + '\0', 'utf16le');
}

function padTo4(buffer) {
  return Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4)]);
}

// One node of a Windows version resource: header, key, value, children (each part DWORD-aligned).
function versionNode(key, type, valueLengthField, value, children = []) {
  const body = Buffer.concat([padTo4(Buffer.concat([Buffer.alloc(6), utf16(key)])), padTo4(value), ...children.map(padTo4)]);
  body.writeUInt16LE(body.length, 0);
  body.writeUInt16LE(valueLengthField, 2);
  body.writeUInt16LE(type, 4);
  return body;
}

function makeVersionResource(productName) {
  const fixed = Buffer.alloc(0x34);
  fixed.writeUInt32LE(0xfeef04bd, 0);
  const text = (key, value) => versionNode(key, 1, value.length + 1, utf16(value));
  const table = versionNode('040904B0', 1, 0, Buffer.alloc(0), [text('ProductName', productName), text('CompanyName', 'Real Company')]);
  return versionNode('VS_VERSION_INFO', 0, 0x34, fixed, [versionNode('StringFileInfo', 1, 0, Buffer.alloc(0), [table])]);
}

test('app_inspect.py reads the PE version resource, not an earlier VS_VERSION_INFO string (S7-10)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const decoy = padTo4(Buffer.concat([Buffer.from('AAAAAA'), utf16('VS_VERSION_INFO'), utf16('ProductName'), Buffer.from('\u0000\u0001garbage-not-a-resource')]));
    const exe = writeFile(directory, 'app.exe', makePe({ extra: Buffer.concat([decoy, makeVersionResource('Real App')]) }));
    const result = runJson(path.join(TRIAGE_SCRIPTS, 'app_inspect.py'), [exe]);
    assert.equal(result.code, 0, result.stdout);
    assert.equal(result.data.version_info?.ProductName, 'Real App', JSON.stringify(result.data));
    assert.equal(result.data.version_info?.CompanyName, 'Real Company');
    const onlyDecoy = writeFile(directory, 'decoy.exe', makePe({ extra: decoy }));
    assert.equal(runJson(path.join(TRIAGE_SCRIPTS, 'app_inspect.py'), [onlyDecoy]).data.version_info, undefined);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// A stored (uncompressed) zip: enough for the APK and IPA readers.
function makeZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(content);
    const nameBytes = Buffer.from(name);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(33, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([header, nameBytes]));
    parts.push(local, nameBytes, data);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

// Android binary XML: a string pool, then start/end element chunks (attributes: name, string value).
function makeBinaryManifest() {
  const strings = ['manifest', 'package', 'com.demo.app', 'versionName', '1.2.3', 'uses-permission', 'name', 'android.permission.INTERNET'];
  const stringBytes = strings.map(value => Buffer.concat([Buffer.from([value.length & 0xff, value.length >> 8]), Buffer.from(value, 'utf16le'), Buffer.alloc(2)]));
  const offsets = Buffer.alloc(strings.length * 4);
  let position = 0;
  stringBytes.forEach((bytes, index) => {
    offsets.writeUInt32LE(position, index * 4);
    position += bytes.length;
  });
  const stringData = padTo4(Buffer.concat(stringBytes));
  const poolHeader = Buffer.alloc(28);
  poolHeader.writeUInt16LE(0x0001, 0);
  poolHeader.writeUInt16LE(28, 2);
  poolHeader.writeUInt32LE(28 + offsets.length + stringData.length, 4);
  poolHeader.writeUInt32LE(strings.length, 8);
  poolHeader.writeUInt32LE(28 + offsets.length, 20);
  const pool = Buffer.concat([poolHeader, offsets, stringData]);
  const startElement = (nameIndex, attributes) => {
    const chunk = Buffer.alloc(16 + 20 + attributes.length * 20);
    chunk.writeUInt16LE(0x0102, 0);
    chunk.writeUInt16LE(16, 2);
    chunk.writeUInt32LE(chunk.length, 4);
    chunk.writeUInt32LE(0xffffffff, 16);
    chunk.writeUInt32LE(nameIndex, 20);
    chunk.writeUInt16LE(20, 24);
    chunk.writeUInt16LE(20, 26);
    chunk.writeUInt16LE(attributes.length, 28);
    attributes.forEach(([attributeName, valueIndex], index) => {
      const at = 36 + index * 20;
      chunk.writeUInt32LE(0xffffffff, at);
      chunk.writeUInt32LE(attributeName, at + 4);
      chunk.writeUInt32LE(valueIndex, at + 8);
      chunk.writeUInt16LE(8, at + 12);
      chunk[at + 15] = 3;
      chunk.writeUInt32LE(valueIndex, at + 16);
    });
    return chunk;
  };
  const endElement = nameIndex => {
    const chunk = Buffer.alloc(24);
    chunk.writeUInt16LE(0x0103, 0);
    chunk.writeUInt16LE(16, 2);
    chunk.writeUInt32LE(24, 4);
    chunk.writeUInt32LE(nameIndex, 20);
    return chunk;
  };
  const body = Buffer.concat([pool, startElement(0, [[1, 2], [3, 4]]), startElement(5, [[6, 7]]), endElement(5), endElement(0)]);
  const header = Buffer.alloc(8);
  header.writeUInt16LE(0x0003, 0);
  header.writeUInt16LE(8, 2);
  header.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([header, body]);
}

test('app_inspect.py reads an APK manifest and an IPA Info.plist (S7-17)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const apk = writeFile(directory, 'demo.apk', makeZip({ 'AndroidManifest.xml': makeBinaryManifest(), 'classes.dex': 'dex' }));
    const android = runJson(inspect, [apk]);
    assert.equal(android.code, 0, android.stdout);
    assert.equal(android.data.package, 'com.demo.app', JSON.stringify(android.data));
    assert.equal(android.data.version, '1.2.3');
    assert.deepEqual(android.data.permissions, ['android.permission.INTERNET']);
    assert.equal(android.data.dex_files, 1);

    const plist = '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.demo.ios</string>'
      + '<key>CFBundleShortVersionString</key><string>2.0</string><key>CFBundleExecutable</key><string>Demo</string>'
      + '<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLSchemes</key><array><string>demoapp</string></array></dict></array></dict></plist>';
    const ipa = writeFile(directory, 'demo.ipa', makeZip({ 'Payload/Demo.app/Info.plist': plist }));
    const ios = runJson(inspect, [ipa]);
    assert.equal(ios.code, 0, ios.stdout);
    assert.equal(ios.data.bundle_id, 'com.demo.ios', JSON.stringify(ios.data));
    assert.deepEqual(ios.data.url_schemes, ['demoapp']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('app_inspect.py reads fat Mach-O slices without copying them and exits 1 on an error report (S7-23, S7-25)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const slice = Buffer.alloc(64);
    slice.writeUInt32LE(0xfeedfacf, 0);
    slice.writeUInt32LE(0x0100000c, 4);
    const fat = Buffer.alloc(8 + 20);
    fat.writeUInt32BE(0xcafebabe, 0);
    fat.writeUInt32BE(1, 4);
    fat.writeUInt32BE(0x0100000c, 8);
    fat.writeUInt32BE(0, 12);
    fat.writeUInt32BE(0x100, 16);
    fat.writeUInt32BE(slice.length, 20);
    const macho = writeFile(directory, 'fat.bin', Buffer.concat([fat, Buffer.alloc(0x100 - fat.length), slice]));
    const result = runJson(inspect, [macho]);
    assert.equal(result.code, 0, result.stdout);
    assert.equal(result.data.platform, 'macho');
    assert.equal(result.data.slices?.[0]?.arch, 'arm64', JSON.stringify(result.data));
    const unknown = runJson(inspect, [writeFile(directory, 'plain.txt', 'just text')]);
    assert.equal(unknown.code, 1);
    assert.ok(unknown.data.error);
    assert.equal(runPython(inspect, [path.join(directory, 'missing')]).code, 2);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('app_inspect.py picks the executable named like the folder and skips installer helpers (S7-24)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const folder = path.join(directory, 'CoolApp');
    writeFile(folder, 'unins000.exe', makePe({ extra: Buffer.alloc(4000) }));
    writeFile(folder, 'vc_redist.x64.exe', makePe({ extra: Buffer.alloc(9000) }));
    writeFile(folder, 'CoolApp.exe', makePe({ extra: makeVersionResource('Cool App') }));
    const result = runJson(path.join(TRIAGE_SCRIPTS, 'app_inspect.py'), [folder]);
    assert.equal(result.data.version_info?.ProductName, 'Cool App', JSON.stringify(result.data));
    assert.match(result.data.note, /CoolApp\.exe/);
    assert.deepEqual((result.data.other_executables || []).map(entry => entry.file).sort(), ['unins000.exe', 'vc_redist.x64.exe']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py scans a binary as printable strings with offsets and reports skipped folders (S7-08, S7-22)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    writeFile(directory, 'fw/bin/daemon', Buffer.concat([Buffer.from([0, 1, 2, 3]), Buffer.from('https://fw.example.io/api/v1/status'), Buffer.from([0, 0])]));
    writeFile(directory, 'app/build/Net.java', 'String u = "https://app.example.io/in-build";\n');
    writeFile(directory, 'gradle/build.gradle', '// project\n');
    writeFile(directory, 'gradle/build/Gen.java', 'String u = "https://gen.example.io/generated";\n');
    const result = runJson(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]);
    assert.equal(result.code, 0, result.stdout);
    const urls = result.data.findings.url || {};
    assert.deepEqual(urls['https://fw.example.io/api/v1/status'], ['fw/bin/daemon@0x4']);
    assert.ok(urls['https://app.example.io/in-build'], 'a build folder outside a Gradle project is scanned');
    assert.ok(!urls['https://gen.example.io/generated'], 'the build folder of a Gradle project is skipped');
    assert.deepEqual(result.data.skipped_dirs, { build: 1 });
    assert.equal(result.data.binary_files_scanned_as_strings, 1);
    assert.match(runPython(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]).stdout, /skipped folders: build x1/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('check_tools.py lists no macOS/Linux-only tool on Windows unless --all, and knows the tools triage recommends (S7-02, S7-18)', { skip: SKIP_REASON }, () => {
  const script = path.join(TRIAGE_SCRIPTS, 'check_tools.py');
  const byTask = JSON.parse(runPython(script, ['--json']).stdout).by_task;
  for (const tool of ['upx', 'innoextract', 'pwsh', 'uv']) assert.ok(tool in byTask.triage, `${tool} is a triage tool`);
  assert.ok('pwsh' in byTask.triage && byTask.triage.uv === true, 'uv runs this script, so it is present');
  if (process.platform === 'win32') {
    assert.ok(!('otool' in byTask.native) && !('strace' in byTask.dynamic), 'macOS/Linux-only tools are hidden on Windows');
    assert.match(runPython(script, ['--all', '--task', 'dynamic']).stdout, /strace/);
    assert.doesNotMatch(runPython(script, ['--task', 'dynamic']).stdout, /strace/);
    assert.doesNotMatch(runPython(script, ['--verbose']).stdout, /install: apt install/);
  }
  const have = runPython(script, ['--have']);
  assert.equal(have.code, 0);
  assert.ok(have.stdout.split(/\r?\n/).includes('uv'));
});

test('Ghidra export scripts agree: API groups, section headings, limits and time budget (S7-13, S7-14)', () => {
  const java = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'DecompileExport.java'), 'utf8');
  const python = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'decompile_export.py'), 'utf8');
  const javaGroups = [...java.matchAll(/\{"([^"]+)", "((?:[^"\\]|\\.)*)"\}/g)].map(match => [match[1], match[2].replaceAll('\\\\', '\\')]);
  const pythonGroups = [...python.matchAll(/\("([^"]+)", r"([^"]*)"\)/g)].map(match => [match[1], match[2]]);
  assert.equal(javaGroups.length, 7);
  assert.deepEqual(pythonGroups, javaGroups);
  for (const heading of ['-- ENTRY POINTS --', '-- IMPORTS (', '-- DEFINED STRINGS (first ', '-- MOST CALLED FUNCTIONS', '-- FUNCTIONS CALLING NOTABLE APIs', 'DECOMPILED FUNCTIONS']) {
    assert.ok(java.includes(heading) && python.includes(heading), `both scripts write ${heading}`);
  }
  for (const [javaName, pythonName] of [['DEFAULT_MAX_FUNCS', 'DEFAULT_MAX_FUNCS'], ['DEFAULT_MAX_SECONDS', 'DEFAULT_MAX_SECONDS'], ['PROGRESS_EVERY', 'PROGRESS_EVERY'],
    ['FLUSH_EVERY', 'FLUSH_EVERY'], ['MAX_IMPORTS_SHOWN', 'MAX_IMPORTS_SHOWN'], ['MAX_STRINGS_SHOWN', 'MAX_STRINGS_SHOWN']]) {
    const javaValue = java.match(new RegExp(`${javaName} = (\\d+);`))?.[1];
    assert.ok(javaValue, `${javaName} in the Java script`);
    assert.equal(python.match(new RegExp(`^${pythonName} = (\\d+)$`, 'm'))?.[1], javaValue, `${pythonName} matches`);
  }
  for (const text of [java, python]) {
    assert.match(text, /stopped: /);
    assert.match(text, /flush\(\)/);
  }
  assert.ok(java.includes('hasStringValue()') && python.includes('hasStringValue()'));
});

// ---- audit 4: disc images, bundles, Ghidra export, toolkit hints, secret names -----------------------------------------

// A disc track as a drive dumps it: 2352-byte sectors, the 2048 data bytes behind a 16-byte (mode 1) or 24-byte (mode 2) header.
function rawTrack(cooked, mode) {
  const sectors = [];
  for (let start = 0; start < cooked.length; start += 2048) {
    const sector = Buffer.alloc(2352, 0xee);
    Buffer.from(RAW_SYNC).copy(sector, 0);
    sector[15] = mode;
    cooked.copy(sector, mode === 1 ? 16 : 24, start, start + 2048);
    sectors.push(sector);
  }
  return Buffer.concat(sectors);
}

test('a raw 2352-byte disc image is sent through the 2048-byte conversion before 7z, and the command of consoles.md does it (R4-SKREB-13)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const consoles = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'references', 'consoles.md'), 'utf8');
    const program = consoles.match(/python -I -c "([^"]+)" <track\.bin> <track\.iso>/)?.[1];
    assert.ok(program, 'consoles.md holds the conversion command');
    const cooked = Buffer.alloc(20 * 2048, 0x41);
    blobWith(0x40, [[0, [1]], [1, 'CD001'], [0x28, 'MY_VOLUME']]).copy(cooked, 0x8000);
    Buffer.from('SYSTEM.CNF;1').copy(cooked, 18 * 2048);
    Buffer.from('\0BOOT = cdrom:\\SLUS_000.01;1\r\n').copy(cooked, 19 * 2048);
    for (const mode of [1, 2]) {
      const raw = writeFile(directory, `mode${mode}.bin`, rawTrack(cooked, mode));
      const iso = path.join(directory, `mode${mode}.iso`);
      const report = runJson(triage, [raw, '--no-strings']).data;
      assert.equal(report.route_key, 'disc-psx', report.file_label);
      assert.match(report.next_steps[0], /2352.*7z.*consoles\.md/, `mode ${mode}: the conversion is the first step`);
      const convert = () => spawnSync('uv', ['run', '--no-project', 'python', '-I', '-c', program, raw, iso], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
      const converted = convert();
      assert.equal(converted.status, 0, converted.stderr);
      assert.ok(fs.readFileSync(iso).equals(cooked), `mode ${mode}: the 2048 data bytes of every sector`);
      assert.notEqual(convert().status, 0, 'an existing file is not overwritten');
      const isoReport = runJson(triage, [iso, '--no-strings']).data;
      assert.equal(isoReport.format_details.boot_file, 'SLUS_000.01');
      assert.doesNotMatch(isoReport.next_steps[0], /2352/, 'a 2048-byte image goes to 7z directly');
    }
    const plainRaw = CONSOLE_IMAGES.find(entry => entry[0] === 'raw.bin')[2];
    assert.match(runJson(triage, [writeFile(directory, 'raw.bin', plainRaw), '--no-strings']).data.next_steps[0], /2352/);
    const cue = CONSOLE_IMAGES.find(entry => entry[0] === 'game.cue')[2];
    assert.match(runJson(triage, [writeFile(directory, 'game.cue', cue), '--no-strings']).data.next_steps[0], /2352/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('parts/managed.md names the ilspycmd option that writes the assemblies of a single-file bundle (R4-SKREB-15)', () => {
  const managed = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'managed.md'), 'utf8');
  assert.match(managed, /`ilspycmd --dump-package -o <out> <exe>`/);
  assert.doesNotMatch(managed, /cannot be extracted/);
});

test('the Ghidra project folder exists before the export runs: init makes it, both texts name mkdir (R4-SKREB-11)', () => {
  for (const file of [path.join('parts', 'native.md'), path.join('references', 'ghidra-headless.md')]) {
    const text = fs.readFileSync(path.join(RE_DIR, file), 'utf8');
    const folderStep = text.indexOf('mkdir -p "<temp>/re/<target>/ghidra"');
    assert.ok(folderStep >= 0 && folderStep < text.indexOf('-postScript DecompileExport.java'), `${file} makes the folder before the command`);
  }
});

test('re_workspace.py init makes the Ghidra project folder in the scratch folder (R4-SKREB-11)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const target = writeFile(directory, 'app.exe', makePe());
    const repo = path.join(directory, 'repo');
    fs.mkdirSync(repo);
    // the source script, so its temp name is given: the default is a slot that a render fills, and its colon makes no folder on Windows
    const script = path.join(SKILLS_DIR, 'reverse-engineer', 'scripts', 're_workspace.py');
    const init = () => spawnSync('uv', ['run', '--no-project', 'python', '-I', script, 'init', target, '--repo', repo, '--temp-name', 're-test', '--json'], {
      encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', TEMP: directory, TMP: directory, TMPDIR: directory },
    });
    for (const run of ['first', 'second']) {
      const result = init();
      assert.equal(result.status, 0, `${run} run: ${result.stderr}`);
      const { scratch } = JSON.parse(result.stdout);
      assert.deepEqual(scratch.split(/[\\/]/).slice(-3), ['re-test', 're', 'app.exe'], `${run} run`);
      assert.ok(fs.statSync(path.join(scratch, 'ghidra')).isDirectory(), `${run} run`);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// analyzeHeadless.bat stops reading its arguments at the first empty one, so "" must not be the way to say "no filter".
test('the Ghidra export takes "-" as no name filter, and no text offers the empty argument (R4-SKREB-12)', () => {
  const java = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'DecompileExport.java'), 'utf8');
  const python = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'decompile_export.py'), 'utf8');
  const reference = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'references', 'ghidra-headless.md'), 'utf8');
  assert.match(java, /NO_FILTER = "-";/);
  assert.match(java, /args\[1\]\.isEmpty\(\) \|\| args\[1\]\.equals\(NO_FILTER\)/);
  assert.match(python, /^NO_FILTER = "-"$/m);
  assert.match(python, /if name_filter == NO_FILTER:\n\s+name_filter = None/);
  assert.match(reference, /`-` as the name filter means no filter/);
  assert.doesNotMatch(reference, /`""`/);
  assert.doesNotMatch(java, /pass "" to skip/);
});

test('the toolkit hints add the group with setup.ps1 and say that install.ps1 -Optional replaces the stored choice (R4-SKREB-16)', () => {
  const tools = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'tools.md'), 'utf8');
  const adding = tools.indexOf('setup.ps1 -Only reverse-engineering');
  const replacing = tools.indexOf('install.ps1 -Clients');
  assert.ok(adding >= 0 && adding < replacing, 'setup.ps1 comes first');
  assert.match(tools, /replaces the stored choice/);
  const optional = [...tools.matchAll(/-Optional ([^`]+)`/g)].map(match => match[1]);
  assert.deepEqual(optional, ['<groups already chosen>,reverse-engineering']);
  assert.doesNotMatch(fs.readFileSync(path.join(TRIAGE_SCRIPTS, 'check_tools.py'), 'utf8'), /install\.ps1/);
});

// Names and forms a secret has in configs, bundles and binaries; every value starts with "Val" so one search finds a leak.
const SECRET_FORMS = [
  '{"clientSecret":"ValA1x","dbPassword": "ValA2x","googleApiKey":"ValA3x","userAccessToken":"ValA4x"}',
  'dbPassword=ValB1x', 'refresh_token=ValB2x', 'DB_PASS=ValB3x', 'passphrase: ValB4x', 'privateKey = ValB5x', 'secret-key: ValB6x',
  'awsCredential=ValB7x', 'AccountName=store;AccountKey=ValB8x==;EndpointSuffix=example.com', 'signing_key := ValB9x',
  'password="ValC1x,ValC2x;ValC3x ValC4x"', "smtpPassword='ValC5x&ValC6x<ValC7x'", 'password="ValC8x\\"ValC9x, ValC0x" next=1',
  '{\\"clientSecret\\":\\"ValD1x, ValD2x\\",\\"page\\":2}', "'db_password' => 'ValD3x ValD4x',",
  'password="ValD5x, ValD6x', "cfg['password'] = 'ValD7x, ValD8x'", "Data Source=db;Password='ValD9x;ValD0x';Timeout=5",
  '<add key="SmtpPassword" value="ValE1x, ValE2x" />', '{"name":"DB_PASSWORD","value":"ValE3x ValE4x"}',
  '<add name="Main" connectionString="Server=db;User Id=app;Password=ValE5x;Timeout=ValE6x" />', '<dbPassword>ValE7x, ValE8x</dbPassword>',
  '<key>ClientSecret</key><string>ValE9x ValE0x</string>',
  'set client_secret "ValF1x ValF2x"', 'set auth_token ValF3x', 'db_password ValF4x', 'pwd ValF5x',
  'Authorization: Basic VmFsRzF4OlZhbEcyeA==', '"Authorization", "Basic VmFsRzN4OlZhbEc0eA"',
  // a secret name at the end of a string: the closing quote is no opening one, and the value behind it goes as well
  '{label:"Password:",password:"ValI1x"}', '<input placeholder="Enter Password:" api-key="ValI2x">', 'log("api_key:", secret="ValI3x")',
  '{label:"Password:",password:"ValI4x ValI5x, ValI6x"}', 'post("/login?password=",{"client_secret":"ValI7x"})',
  'log("api_key:", client_secret "ValI8x ValI9x")', 'access_token: Bearer ValK1xValK2x', 'password="C:\\dir\\" api_key="ValI0x"',
  'ClientSecretForProductionEnvironment=ValJ1x', '<ClientSecretForProductionEnvironment>ValJ2x, ValJ3x</ClientSecretForProductionEnvironment>',
  'set client_secret_for_production_environment "ValJ4x ValJ5x"', '{"name":"ClientSecretForTheProductionEnvironmentOfTheApp","value":"ValJ6x"}',
];
const BASIC_VALUES = ['VmFsRzF4OlZhbEcyeA', 'VmFsRzN4OlZhbEc0eA'];
// Text that only looks alike and must stay readable.
const HARMLESS_LINES = [
  'System.Xml, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089',
  'Basic authentication is required for this server',
  'tokenizer: wordpiece, compass: north, bypass=enabled, keyboard=qwerty',
  'https://api.example.io:8443/v1/items?page=2',
];

test('triage.py masks camelCase, prefixed and quoted secrets, attribute pairs and Basic headers, and keeps harmless text (R4-SKREA1-01, R4-SKREA2-01)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    for (const [index, form] of SECRET_FORMS.entries()) {
      const target = writeFile(directory, `form${index}.bin`, `${form}\n${HARMLESS_LINES.join('\n')}\n`);
      const output = runPython(triage, [target, '--json']).stdout;
      assert.doesNotMatch(output, /Val\w\dx/, form);
      for (const value of BASIC_VALUES) assert.ok(!output.includes(value), form);
      for (const line of HARMLESS_LINES) assert.ok(output.includes(line), `${form}: "${line}" stays`);
    }
    // extract_endpoints.py goes through the same redaction
    writeFile(directory, 'src/app.js', 'fetch("https://api.example.io/v1?clientSecret=ValH1x&page=2#dbPassword=ValH2x")\n');
    const endpoints = runPython(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [path.join(directory, 'src'), '--json']).stdout;
    assert.doesNotMatch(endpoints, /Val\w\dx/);
    assert.ok(endpoints.includes('page=2'));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py lists lines that hold a secret value before plain names with a secret word (R4-SKREA1-01)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const names = Array.from({ length: 40 }, (_, index) => `ImportPrivateKeyStep${index}`);
    const target = writeFile(directory, 'many.bin', [...names, 'Enter password:', 'dbPassword=hunter2hunter2', ''].join('\n'));
    const lines = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [target]).data.interesting['secret-ish'];
    assert.equal(lines.length, 15);
    assert.deepEqual(lines.slice(0, 3), ['dbPassword=***', 'Enter password:', names[0]]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('masking stays fast on long lines of secret words, quotes and backslashes (R4-SKREA1-01)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const size = 256 * 1024;
    const hostile = ['password', 'password="', 'password="\\', 'secret_', 'password" ', 'basic ', '<password>', 'password"value', 'basic a', 'pwd=\\\\\\'];
    const target = writeFile(directory, 'hostile.bin', hostile.map(part => part.repeat(Math.ceil(size / part.length))).join('\n') + '\n' + 'Basic ' + 'a'.repeat(size) + '\n');
    const started = Date.now();
    assert.equal(runPython(path.join(TRIAGE_SCRIPTS, 'triage.py'), [target]).code, 0);
    assert.ok(Date.now() - started < 60000, `${Date.now() - started} ms`);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// Forms a private key has in files and source code, without the BEGIN line; each ends in a line shorter than the others.
const KEY_TAIL = 'Kj3TailOfTheFakeKeyQ==';
const KEY_BODY_FORMS = {
  plain: line => line,
  indented: line => `    ${line}`,
  quoted: line => `"${line}\\n"`,
  concatenated: line => `  "${line}\\n" +`,
  'array of strings': line => `'${line}',`,
};

test('triage.py hides the body of a private key in every source form, with and without its END line (R4-SKREA2-02)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const check = (label, bytes) => {
      const { data, stdout } = runJson(triage, [writeFile(directory, 'key.bin', bytes)]);
      for (const line of [...FAKE_PEM_BODY, KEY_TAIL]) assert.ok(!stdout.includes(line), `${label}: ${line} is printed`);
      assert.ok(stdout.includes('BEGIN RSA PRIVATE KEY'), `${label}: the header line stays`);
      assert.ok(data.interesting.url.includes('https://after.example.io/v1/login'), `${label}: the URL after the key is listed`);
      assert.match(data.notes.join('\n'), /string\(s\) after a private-key header/, label);
    };
    for (const [form, write] of Object.entries(KEY_BODY_FORMS)) {
      const body = [write('-----BEGIN RSA PRIVATE KEY-----'), ...[...FAKE_PEM_BODY, KEY_TAIL].map(write)];
      const after = ['https://after.example.io/v1/login', ''];
      check(`${form}, with END`, [...body, write('-----END RSA PRIVATE KEY-----'), ...after].join('\n'));
      check(`${form}, without END`, [...body, ...after].join('\n'));
      check(`${form}, UTF-16`, Buffer.from([...body, ...after].join('\0'), 'utf16le'));
    }
    const headers = ['Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,00112233445566778899AABBCCDDEEFF'];
    check('encrypted', ['-----BEGIN RSA PRIVATE KEY-----', ...headers, ...FAKE_PEM_BODY, KEY_TAIL, 'https://after.example.io/v1/login'].join('\n'));
    // a line that is no key material inside a complete key does not show the rest of it
    check('interrupted', ['-----BEGIN RSA PRIVATE KEY-----', FAKE_PEM_BODY[0], '(the key goes on: here)', ...FAKE_PEM_BODY.slice(1), `// ${KEY_TAIL}`,
      '-----END RSA PRIVATE KEY-----', 'https://after.example.io/v1/login'].join('\n'));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py keeps the strings after a private-key marker that starts no key, and counts what it hides (R4-SKREA2-02)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const marker = '-----BEGIN PRIVATE KEY-----';
    const later = ['This is not a private key file', 'https://api.example.io/v1/login', 'C:\\Program Files\\App\\app.ini'];
    const lone = Buffer.concat([Buffer.from([marker, ...later, ''].join('\0')), Buffer.from('https://wide.example.io/v1/items\0', 'utf16le')]);
    const report = runJson(triage, [writeFile(directory, 'lone.bin', lone)]).data;
    assert.deepEqual(report.interesting.url, ['https://api.example.io/v1/login', 'https://wide.example.io/v1/items']);
    assert.ok(report.interesting.path.some(found => found.startsWith('C:')), JSON.stringify(report.interesting));
    assert.deepEqual(report.notes.filter(note => note.includes('private-key')), [], 'nothing hidden, no note');
    // both markers as constants, with ordinary strings between them
    const pair = [marker, ...later, '-----END PRIVATE KEY-----', ''].join('\0');
    assert.deepEqual(runJson(triage, [writeFile(directory, 'pair.bin', pair)]).data.interesting.url, ['https://api.example.io/v1/login']);
    // a word made of base64 characters is hidden, and the text report says how many strings went
    const word = runPython(triage, [writeFile(directory, 'word.bin', [marker, 'certificate', ...later, ''].join('\0'))]).stdout;
    assert.match(word, /note: 1 string\(s\) after a private-key header are hidden as key material/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('check_tools.py finds 7-Zip and Wireshark in their install folders and prints the path to call (R4-SKREA1-12)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const installed = ['7-Zip/7z.exe', 'Wireshark/Wireshark.exe', 'Wireshark/tshark.exe', 'qemu/qemu-system-x86_64.exe'];
    for (const name of installed) writeFile(directory, `programs/${name}`, 'x');
    fs.mkdirSync(path.join(directory, 'empty'));
    // Runs the script as on Windows, with ProgramFiles in the temp folder and an empty PATH.
    const wrapper = writeFile(directory, 'as_windows.py', [
      'import importlib.util, os, sys',
      'spec = importlib.util.spec_from_file_location("check_tools", sys.argv[1])',
      'module = importlib.util.module_from_spec(spec)',
      'sys.dont_write_bytecode = True',
      'spec.loader.exec_module(module)',
      'os.environ.update(ProgramFiles=sys.argv[2], PATH=sys.argv[3])',
      'os.name = "nt"',
      'raise SystemExit(module.main(sys.argv[4:]))', ''].join('\n'));
    const run = (...args) => {
      const result = runPython(wrapper, [path.join(TRIAGE_SCRIPTS, 'check_tools.py'), path.join(directory, 'programs'), path.join(directory, 'empty'), ...args]);
      assert.equal(result.code, 0, result.output);
      return result.stdout.replaceAll('\\', '/');
    };
    const report = JSON.parse(run('--json'));
    assert.deepEqual(Object.keys(report.not_on_path).sort(), ['7z', 'tshark', 'wireshark']);
    assert.match(report.not_on_path['7z'], /programs\/+7-Zip\/+7z\.exe$/);
    assert.match(report.not_on_path.tshark, /programs\/+Wireshark\/+tshark\.exe$/);
    for (const tool of ['7z', 'wireshark', 'tshark']) assert.ok(report.have.includes(tool), `${tool} is present`);
    assert.ok(report.missing.includes('qemu-system-arm'), 'the emulator of another processor is not the ARM one');
    assert.match(run(), /not on PATH[^\n]*\n(?: {4}\S+: .*\n)* {4}7z: .*7-Zip\/+7z\.exe/, 'the short report names the path');
    assert.match(run('--task', 'firmware'), /OK {2}7z .*\n +not on PATH, call: .*7-Zip\/+7z\.exe/, 'the task report names the path');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'triage.md'), 'utf8'), /not on PATH/);
});

test('extract_endpoints.py reads UTF-16 strings of binaries and UTF-16 and UTF-32 text files (R4-SKREA1-03)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    const wide = text => Buffer.from(text, 'utf16le');
    const lines = '[net]\r\nserver=https://ini.example.io/v1/items\r\n';
    const binary = writeFile(directory, 'bin/net.dll', Buffer.concat([
      Buffer.from('MZ\0\0'), wide('https://wide.example.io/api/login\0'), Buffer.from('\0\x01https://ascii.example.io/v1/status\0', 'latin1'), wide('AES/CBC\0')]));
    const urls = runJson(script, [binary]).data.findings;
    assert.deepEqual(urls.url, { 'https://wide.example.io/api/login': ['net.dll@0x4'], 'https://ascii.example.io/v1/status': ['net.dll@0x4a'] });
    assert.deepEqual(urls.crypto.AES, ['net.dll@0x6d'], 'the UTF-16 string right behind an ASCII one starts with its own first letter');
    writeFile(directory, 'text/le.ini', Buffer.concat([Buffer.from([0xff, 0xfe]), wide(lines)]));
    writeFile(directory, 'text/be.ini', Buffer.concat([Buffer.from([0xfe, 0xff]), wide(lines).swap16()]));
    writeFile(directory, 'text/wide32.ini', Buffer.concat([...`\ufeff${lines}`].map(char => {
      const unit = Buffer.alloc(4);
      unit.writeUInt32LE(char.codePointAt(0));
      return unit;
    })));
    const text = runJson(script, [path.join(directory, 'text')]).data;
    assert.deepEqual(text.findings.url['https://ini.example.io/v1/items'].sort(), ['be.ini:2', 'le.ini:2', 'wide32.ini:2']);
    assert.equal(text.binary_files_scanned_as_strings, 0);
    // A binary that only starts like a UTF-16 file is still read as strings (d8 00 is half a character pair).
    const lookalike = writeFile(directory, 'bin/lookalike', Buffer.concat([Buffer.from([0xff, 0xfe, 0, 0xd8, 0, 0]), Buffer.from('https://raw.example.io/v1/ping'), Buffer.alloc(2)]));
    assert.deepEqual(runJson(script, [lookalike]).data.findings.url, { 'https://raw.example.io/v1/ping': ['lookalike@0x6'] });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py counts the files it leaves out by extension and names --all-ext (R4-SKREA1-04)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    for (const name of ['libcloud.so', 'libnet.so', 'libc.so.1', 'a.p1', 'a.p2', 'a.p3', 'a.p4', 'a.p5']) writeFile(directory, name, `https://${name.replaceAll('.', '-')}.example.io/v1/x\n`);
    for (const name of ['login.cgi', 'App.config', 'server.pem', 'app.toml']) writeFile(directory, name, `https://${name.replaceAll('.', '-').toLowerCase()}.example.io/v1/x\n`);
    const report = runJson(script, [directory]).data;
    assert.deepEqual(report.skipped_extensions, { '.so': 2, '.1': 1, '.p1': 1, '.p2': 1, '.p3': 1, '.p4': 1, '.p5': 1 });
    assert.deepEqual(Object.keys(report.findings.url).sort(), ['app-config', 'app-toml', 'login-cgi', 'server-pem'].map(host => `https://${host}.example.io/v1/x`));
    assert.match(runPython(script, [directory]).stdout, /note: skipped 8 file\(s\) by extension: \.so x2, \.1 x1, \.p1 x1, \.p2 x1, \.p3 x1, \.p4 x1, \+1 more; --all-ext scans them/);
    const all = runJson(script, [directory, '--all-ext']).data;
    assert.ok(all.findings.url['https://libcloud-so.example.io/v1/x']);
    assert.deepEqual(all.skipped_extensions, {});
    assert.doesNotMatch(runPython(script, [directory, '--all-ext']).stdout, /by extension/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'triage.md'), 'utf8'), /--all-ext/);
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'firmware.md'), 'utf8'), /extract_endpoints\.py <root> --all-ext/);
});

test('extract_endpoints.py lists download and update addresses on GitHub and npm and counts the well-known ones it hides (R4-SKREA1-05)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    const shown = [
      'https://github.com/owner/app/releases/latest', 'https://github.com/owner/app/releases.atom', 'https://github.com/owner/app/raw/main/feed.json',
      'https://github.com/owner/app/archive/main.zip', 'https://raw.githubusercontent.com/owner/app/main/update.json',
      'https://registry.npmjs.org/app/latest', 'https://goo.gl/abc123', 'https://fb.me/abc123'];
    const hidden = [
      'https://github.com/owner/lib/issues/12', 'https://github.com/owner/lib/blob/main/LICENSE', 'https://registry.npmjs.org/lib/-/lib-1.0.0.tgz',
      'http://schemas.android.com/apk/res/android'];
    writeFile(directory, 'A.java', [...shown, ...hidden, hidden[0], 'www.w3.org'].map(url => `String u = "${url}";`).join('\n'));
    const report = runJson(script, [directory]).data;
    assert.deepEqual(Object.keys(report.findings.url).sort(), [...shown].sort());
    for (const host of ['github.com', 'raw.githubusercontent.com', 'registry.npmjs.org', 'goo.gl', 'fb.me']) assert.ok(report.findings.host[host], `${host} is a host`);
    assert.deepEqual(report.hidden_well_known, { 'github.com': 2, 'registry.npmjs.org': 1, 'schemas.android.com': 1, 'www.w3.org': 1 });
    assert.match(runPython(script, [directory]).stdout,
      /note: 5 well-known address\(es\) hidden: github\.com x2, registry\.npmjs\.org x1, schemas\.android\.com x1, www\.w3\.org x1; --keep-noise shows them/);
    const all = runJson(script, [directory, '--keep-noise']).data;
    for (const url of [...shown, ...hidden]) assert.ok(all.findings.url[url], url);
    assert.deepEqual(all.hidden_well_known, {});
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  assert.match(fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'triage.md'), 'utf8'), /--keep-noise/);
});

test('triage.py folder mode tells universal Mach-O files from Java classes and lists them as notable (R4-SKREA2-03)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const cafebabe = (bytes, size) => Buffer.concat([Buffer.from([0xca, 0xfe, 0xba, ...bytes]), Buffer.alloc(size)]);
    writeFile(directory, 'Demo.app/Contents/MacOS/Demo', cafebabe([0xbe, 0, 0, 0, 2, 1, 0, 0, 7], 8000));
    writeFile(directory, 'Demo.app/Contents/MacOS/helper64', cafebabe([0xbf, 0, 0, 0, 1, 1, 0, 0, 12], 6000));
    writeFile(directory, 'Demo.app/Contents/Java/Main.class', cafebabe([0xbe, 0, 0, 0, 0x41], 32));
    writeFile(directory, 'Demo.app/Contents/Resources/cut.bin', cafebabe([0xbe], 0));
    const report = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [directory]).data.directory;
    assert.deepEqual(report.by_route, { 'macho-fat': 2, 'java-class': 1, 'text/other': 1 });
    assert.deepEqual(report.notable_files.map(file => [path.posix.basename(file.path), file.type]), [
      ['Demo', 'Mach-O universal (fat) binary'], ['helper64', 'Mach-O universal (fat64) binary'], ['Main.class', 'Java class file']]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py calls only Office files Office documents, not extensions, NuGet packages and other Open Packaging files (R4-SKREA2-06)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const types = { '[Content_Types].xml': '<Types/>' };
    const targets = [
      ['code.vsix', { 'extension.vsixmanifest': '', 'extension/package.json': '{}', 'extension/out/main.js': '' }, 'vscode-ext', /VS Code extension/, /extension\/package\.json/],
      ['studio.vsix', { 'extension.vsixmanifest': '', 'manifest.json': '{}', 'Demo.dll': 'MZ' }, 'dotnet-pkg', /Visual Studio extension/, /fresh dir.*ilspycmd/],
      ['lib.nupkg', { 'Lib.nuspec': '', 'lib/net8.0/Lib.dll': 'MZ' }, 'dotnet-pkg', /NuGet package/, /fresh dir.*ilspycmd/],
      ['pages.xps', { 'FixedDocSeq.fdseq': '' }, 'zip', /Open Packaging container/, /7z l/],
      ['text.docx', { 'word/document.xml': '' }, 'office', /Office Open XML document/, /olevba/],
      ['sheet.xlsm', { 'xl/workbook.xml': '', 'xl/vbaProject.bin': '' }, 'office', /Office Open XML document/, /olevba/],
      ['slides.pptx', { 'ppt/presentation.xml': '' }, 'office', /Office Open XML document/, /olevba/],
      ['drawing.vsdx', { 'visio/document.xml': '' }, 'office', /Office Open XML document/, /olevba/],
      ['moved.docm', { 'other/document.xml': '', 'other/vbaProject.bin': '' }, 'office', /Office Open XML document/, /olevba/],
    ];
    for (const [name, members, route, label, step] of targets) {
      const report = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [writeFile(directory, name, makeZip({ ...types, ...members })), '--no-strings']).data;
      assert.equal(report.route_key, route, name);
      assert.match(report.file_label, label, name);
      assert.match(report.next_steps[0], step, name);
      assert.equal(fingerprintNames(report).includes('VBA macros present'), Object.keys(members).some(member => member.endsWith('vbaProject.bin')), name);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py lists every version of a crate, versions with build metadata and Go replacements (R4-SKREA2-08)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const packages = (name, text) => runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [writeFile(directory, name, Buffer.concat([makeElfAarch64(), Buffer.from(text, 'latin1')])), '--no-strings']).data.dependencies;
    const registry = '/home/me/.cargo/registry/src/index.crates.io-6f17d22bba15001f/';
    const crates = ['time-0.3.36', 'time-0.1.43', 'time-0.3.36', 'openssl-src-111.10.0+1.1.1g', 'wasi-0.11.0+wasi-snapshot-preview1', 'rand_core-0.9.0-alpha.1+build.5'];
    assert.deepEqual(packages('rust', ['/rustc/abc/library', ...crates.map(crate => `${registry}${crate}/src/lib.rs`)].join('\0')).packages, [
      'openssl-src 111.10.0+1.1.1g', 'rand_core 0.9.0-alpha.1+build.5', 'time 0.1.43', 'time 0.3.36', 'wasi 0.11.0+wasi-snapshot-preview1']);
    const modules = [
      'path\texample.com/app', 'mod\texample.com/app\t(devel)\t', 'dep\tgolang.org/x/net\tv0.1.0', '=>\tgolang.org/x/net\tv0.33.0\th1:abc=',
      'dep\tgolang.org/x/text\tv0.14.0\th1:def=', 'dep\texample.com/lib\tv1.2.3', '=>\t../lib\t(devel)\t', 'build\t-compiler=gc', ''];
    // A tool that keeps an arrow function in its data: only the line after a module names its replacement.
    const go = packages('go', `\xff Go buildinf:${'\0'.repeat(18)}go1.22.1\0${modules.join('\n')}\0x =>\ty\n=>\tz\tv9.9.9\n`);
    assert.equal(go.main_module, 'example.com/app (devel)');
    assert.deepEqual(go.packages, [
      'golang.org/x/net v0.1.0 => golang.org/x/net v0.33.0', 'golang.org/x/text v0.14.0', 'example.com/lib v1.2.3 => ../lib (devel)']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py masks the value behind a second secret name that starts inside the ending of the first', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const lines = ['clientSecret_auth-token  ValL1x', 'my_password_api-key "ValL2x ValL3x"', 'secret_refresh-token ValL4x next'];
    const target = writeFile(directory, 'names.bin', [...lines, 'password_reset-page opened', ''].join('\n'));
    const { data, stdout } = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [target]);
    assert.doesNotMatch(stdout, /Val\w\dx/);
    assert.ok(data.interesting['secret-ish'].some(line => line.startsWith('clientSecret_auth')), stdout);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py finds a UTF-16 URL right behind a short ASCII string', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    const wide = Buffer.from('https://wide.example.io/api\0', 'utf16le');
    for (const [index, before] of ['', 'a', 'abc', 'open', '%s=%d', 'abcdef'].entries()) {
      const start = 4 + (before ? before.length + 1 : 0);
      const binary = writeFile(directory, `net${index}.dll`, Buffer.concat([Buffer.from(`MZ\0\0${before ? `${before}\0` : ''}`), wide]));
      assert.deepEqual(runJson(script, [binary]).data.findings.url, { 'https://wide.example.io/api': [`net${index}.dll@0x${start.toString(16)}`] }, `behind "${before}"`);
    }
    // a string of its own that only holds an address further on keeps its first letter
    const text = writeFile(directory, 'text.dll', Buffer.concat([Buffer.from('MZ\0\0'), Buffer.from('AES https://inner.example.io/api\0', 'utf16le')]));
    const { findings } = runJson(script, [text]).data;
    assert.deepEqual(Object.keys(findings.url), ['https://inner.example.io/api']);
    assert.deepEqual(Object.keys(findings.crypto), ['AES']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py hides a complete private key whose lines are short and stand in code or comments', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const body = FAKE_PEM_BODY.join('').match(/.{1,32}/g);
    const forms = {
      'added to a variable': line => `key += "${line}";`,
      'comment lines': line => `# ${line}`,
      'block comment': line => ` * ${line}`,
      'append calls': line => `sb.append("${line}\\n");`,
      elements: line => `<v>${line}</v>`,
    };
    for (const [form, write] of Object.entries(forms)) {
      const text = [write('-----BEGIN RSA PRIVATE KEY-----'), ...body.map(write), write('-----END RSA PRIVATE KEY-----'), 'https://after.example.io/v1/login', ''].join('\n');
      const { data, stdout } = runJson(triage, [writeFile(directory, 'key.bin', text)]);
      for (const line of body) assert.ok(!stdout.includes(line), `${form}: ${line} is printed`);
      assert.ok(data.interesting.url.includes('https://after.example.io/v1/login'), form);
    }
    // both markers as constants of a TLS library, with names between them that look a little like base64: nothing is hidden
    const names = ['SslCertificateLoadFromPem2048', 'https://api.example.io/v1/login', 'C:\\Program Files\\App\\app.ini', 'connection refused by the server'];
    const library = ['-----BEGIN PRIVATE KEY-----', 'cannot read the key', ...names, '-----END PRIVATE KEY-----', ''].join('\0');
    const report = runJson(triage, [writeFile(directory, 'library.bin', library)]).data;
    assert.deepEqual(report.interesting.url, ['https://api.example.io/v1/login']);
    assert.deepEqual(report.notes.filter(note => note.includes('private-key')), []);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// ---- audit 4, low severity: tool limits, pinned downloads, console table, entry points ----------------------------------

test('Il2CppDumper is named only for the metadata versions it reads (R4-SWDEPS-01)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const metadata = path.join('Demo_Data', 'il2cpp_data', 'Metadata', 'global-metadata.dat');
    const nextStep = (version) => {
      const game = path.join(directory, `game-${version}`);
      const head = Buffer.alloc(8);
      head.writeUInt32LE(version === null ? 0 : 0xfab11baf, 0);
      head.writeInt32LE(version ?? 0, 4);
      writeFile(game, metadata, head);
      return runJson(path.join(TRIAGE_SCRIPTS, 'app_inspect.py'), [game]).data.next;
    };
    for (const version of [23, 29, 31]) assert.match(nextStep(version), /with Il2CppDumper or Cpp2IL/, `version ${version}`);
    assert.match(nextStep(22), /with Il2CppDumper,/);
    for (const version of [32, 39, 106]) {
      assert.match(nextStep(version), /with Cpp2IL,/, `version ${version}`);
      assert.doesNotMatch(nextStep(version), /Il2CppDumper/, `version ${version}`);
    }
    assert.match(nextStep(107), /look for a newer Cpp2IL/);
    for (const version of [15, -5]) {
      assert.match(nextStep(version), /neither .* reads metadata version -?\d+: .*go on in Ghidra/, `version ${version}`);
      assert.doesNotMatch(nextStep(version), /newer/, `version ${version}`);
    }
    assert.match(nextStep(null), /Il2CppDumper \(metadata 16 to 31\) or Cpp2IL \(metadata 23 to 106\)/, 'an unknown version gets both limits');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('every text that offers Il2CppDumper names its last metadata version (R4-SWDEPS-01)', () => {
  const files = [path.join('reverse-engineer', 'tools.md'), path.join('reverse-engineer', 'parts', 'game.md'), path.join('reverse-engineer', 'scripts', 'triage.py'), path.join('fresh-pc-setup', 'inventory.json')];
  for (const file of files) {
    const lines = fs.readFileSync(path.join(SKILLS_DIR, file), 'utf8').split('\n').filter(line => line.includes('Il2CppDumper'));
    assert.ok(lines.length > 0, file);
    for (const line of lines) assert.match(line, /metadata 16 to 31/, `${file}: ${line.trim().slice(0, 80)}`);
  }
});

// Ghidra compares language ids exactly, upper and lower case too. These are the ids of Ghidra 12.1.4 (its .ldefs files) that the texts use.
const GHIDRA_LANGUAGE_IDS = ['6502:LE:16:default', '68000:BE:32:default', 'ARM:LE:32:v4t', 'ARM:LE:32:v5t', 'MIPS:BE:64:default', 'MIPS:LE:32:default',
  'PowerPC:BE:32:default', 'SuperH4:LE:32:default', 'x86:LE:16:Protected Mode', 'x86:LE:16:Real Mode', 'x86:LE:32:default', 'z80:LE:16:default'];

test('the Ghidra language ids of consoles.md and triage.py are ids Ghidra knows, and N64 game code starts at 0x1000 (R4-SKREB-14)', () => {
  const consoles = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'references', 'consoles.md'), 'utf8');
  const triage = fs.readFileSync(path.join(TRIAGE_SCRIPTS, 'triage.py'), 'utf8');
  for (const [name, text] of [['consoles.md', consoles], ['triage.py', triage]]) {
    const ids = [...text.matchAll(/\b\w+:(?:LE|BE):\d+:(?:\w+ Mode|\w+)/g)].map(match => match[0]);
    assert.ok(ids.length > 0, name);
    for (const id of ids) assert.ok(GHIDRA_LANGUAGE_IDS.includes(id), `${name}: ${id}`);
  }
  assert.match(consoles.split('\n').find(line => line.startsWith('| Nintendo 64 |')), /game code from offset 0x1000/);
  assert.match(triage.match(/"n64": [^]*?",\n/)[0], /game code from offset 0x1000/);
});

test('the npx commands of the reverse-engineering skills name a version, the same one for the same package (R4-SWDEPS-07)', () => {
  const versions = new Map();
  for (const file of fs.readdirSync(RE_DIR, { recursive: true }).filter(name => /\.(md|py)$/.test(name))) {
    const text = fs.readFileSync(path.join(RE_DIR, file), 'utf8');
    for (const [command, name, version] of text.matchAll(/`npx (?:-\S+ )*((?:@[\w.-]+\/)?[\w.-]+)(?:@([\w.-]+))?/g)) {
      assert.match(version ?? '', /^\d+\.\d+\.\d+$/, `${file}: ${command}`);
      assert.equal(version, versions.get(name) ?? version, `${file}: ${command}`);
      versions.set(name, version);
    }
  }
  assert.deepEqual([...versions.keys()].sort(), ['@electron/asar', 'prettier']);
});

test('the Ghidra set-up starts with the toolkit item, and a download by hand names the same version (R4-SKREB-20)', () => {
  const reference = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'references', 'ghidra-headless.md'), 'utf8');
  const inventory = fs.readFileSync(path.join(SKILLS_DIR, 'fresh-pc-setup', 'inventory.json'), 'utf8');
  const version = inventory.match(/"id": "ghidra",.*?"version": "([^"]+)"/)[1];
  const toolkit = reference.indexOf('toolkit item `ghidra`');
  const byHand = reference.indexOf('github.com/NationalSecurityAgency/ghidra/releases');
  assert.ok(toolkit >= 0 && toolkit < byHand, 'the toolkit item comes first');
  assert.ok(reference.includes(`version ${version}`), `names ${version}`);
  assert.match(reference, /GHIDRA_INSTALL_DIR/);
});

test('the Ghidra reference says how to import a raw image, and the two raw-image routes name it', () => {
  const read = (...parts) => fs.readFileSync(path.join(RE_DIR, ...parts), 'utf8');
  const reference = read('references', 'ghidra-headless.md');
  for (const option of ['-processor <language id>', '-loader BinaryLoader', '-loader-baseAddr', '-loader-fileOffset', '-loader-length']) {
    assert.ok(reference.includes(option), `ghidra-headless.md lacks ${option}`);
  }
  // Ghidra reads the base address as hex without 0x, unlike the file offset and the length
  assert.match(reference, /-loader-baseAddr 08000000/);
  assert.doesNotMatch(reference, /-loader-baseAddr 0x/);
  assert.match(read('parts', 'firmware.md').split('## 4. Raw images')[1].split('## 5.')[0], /`references\/ghidra-headless\.md`/);
  assert.match(read('references', 'consoles.md').split('| Platform |')[0], /`references\/ghidra-headless\.md`/);
});

test('both Ghidra export scripts say when the entry point list is cut (R4-SKREB-21)', () => {
  const java = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'DecompileExport.java'), 'utf8');
  const python = fs.readFileSync(path.join(NATIVE_SCRIPTS, 'decompile_export.py'), 'utf8');
  const limit = java.match(/MAX_ENTRY_POINTS_SHOWN = (\d+);/)?.[1];
  assert.ok(limit, 'the Java script names the limit');
  assert.equal(python.match(/^MAX_ENTRY_POINTS_SHOWN = (\d+)$/m)?.[1], limit);
  const block = (text) => text.slice(text.indexOf('-- ENTRY POINTS --'), text.indexOf('-- IMPORTS ('));
  // the line comes only when an entry is left out, not at exactly the limit
  assert.match(block(java), /eps\.hasNext\(\) && n < MAX_ENTRY_POINTS_SHOWN[^]*\}\s+if \(eps\.hasNext\(\)\) \{\s+out\.println\(" {2}\.\.\. \(truncated\)"\);/);
  assert.match(block(python), /for addr in [^\n]+\n\s+if count >= MAX_ENTRY_POINTS_SHOWN:\n\s+fh\.write\(" {2}\.\.\. \(truncated\)\\n"\)\n\s+break/);
});

// Fake tokens, each built from parts so the source holds no token-shaped literal: [text, the part no report may print, its mask].
const SERVICE_TOKENS = [
  ['https://hooks.slack.com/services/T0AB/B0CD/' + 'xSlackHookCredential1', 'xSlackHookCredential1', 'hooks.slack.com/services/T0AB/B0CD/***'],
  ['https://discord.com/api/webhooks/123456789/' + 'abcDEFghiJKL_mn', 'abcDEFghiJKL_mn', 'discord.com/api/webhooks/123456789/***'],
  ['https://discordapp.com/api/v10/webhooks/123456789/' + 'qrsTUVwxyZAB-cd/slack', 'qrsTUVwxyZAB-cd', 'webhooks/123456789/***/slack'],
  ['https://api.telegram.org/bot123456:' + 'ABC-DEF1234ghIkl/sendMessage', 'ABC-DEF1234ghIkl', 'api.telegram.org/bot123456:***/sendMessage'],
  ['123456789:' + 'AA' + 'Hq9'.repeat(11), 'Hq9Hq9', 'telegram***'],
  ['glpat-' + 'Gl7'.repeat(7), 'Gl7Gl7', 'glpat-***'],
  ['npm_' + 'Np4'.repeat(12), 'Np4Np4', 'npm_***'],
  ['sk_test_' + 'St5'.repeat(6), 'St5St5', 'sk_test***'],
  ['rk_live_' + 'Rk6'.repeat(6), 'Rk6Rk6', 'rk_live***'],
];

test('both scripts mask webhook addresses, Telegram bot, GitLab, npm and Stripe test tokens and keep host and path (R4-SKREA1-02)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const harmless = ['https://hooks.slack.com/services', 'https://discord.com/api/webhooks', 'https://api.example.io/bot12/status'];
    const target = writeFile(directory, 'tokens.txt', [...SERVICE_TOKENS.map(entry => entry[0]), ...harmless].map(text => `value = "${text}"\n`).join(''));
    for (const [script, args] of [['triage.py', [target]], ['extract_endpoints.py', [target]]]) {
      for (const extra of [[], ['--json']]) {
        const output = runPython(path.join(TRIAGE_SCRIPTS, script), [...args, ...extra]).stdout;
        for (const [, secret, mask] of SERVICE_TOKENS) {
          assert.ok(!output.includes(secret), `${script} ${extra}: ${mask} is printed in full`);
          if (extra.length) assert.ok(output.includes(mask), `${script}: ${mask}`);   // the text report cuts long values
        }
        for (const text of harmless) assert.ok(!extra.length || output.includes(text), `${script}: ${text} stays`);
      }
    }
    // written with escaped slashes, as some JSON encoders do
    const escaped = writeFile(directory, 'escaped.json', `{"hook":"${SERVICE_TOKENS[0][0].replaceAll('/', '\\/')}"}`);
    assert.ok(!runPython(path.join(TRIAGE_SCRIPTS, 'triage.py'), [escaped]).stdout.includes(SERVICE_TOKENS[0][1]));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py reports the header of a private key file as a secret-shaped string (R4-SKREA1-02)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    writeFile(directory, 'etc/server.key', ['-----BEGIN RSA PRIVATE KEY-----', ...FAKE_PEM_BODY, '-----END RSA PRIVATE KEY-----', ''].join('\n'));
    writeFile(directory, 'etc/server.pem', '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n-----BEGIN PUBLIC KEY-----\n');
    const { data, stdout } = runJson(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]);
    assert.deepEqual(data.findings.secret_ish, { '-----BEGIN RSA PRIVATE KEY-----***': ['etc/server.key:1'] });
    for (const line of FAKE_PEM_BODY) assert.ok(!stdout.includes(line));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py hides the body of PGP private-key blocks and PuTTY keys and keeps the strings after them (R4-SKREA2-V1)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const after = ['https://after.example.io/v1/login', 'This string stands behind the key', ''];
    const pgpHeaders = ['Version: Example v2', 'Comment: made with https://pgp.example.io', 'Comment: second', 'Comment: third', 'Comment: fourth', ''];
    const pgp = ['-----BEGIN PGP PRIVATE KEY BLOCK-----', ...pgpHeaders, ...FAKE_PEM_BODY, KEY_TAIL, '=aB+4'];
    const ppk = ['PuTTY-User-Key-File-3: ssh-rsa', 'Encryption: none', 'Comment: demo', 'Public-Lines: 1', 'AAAAB3NzaC1yc2EAAAADAQABAAAAgQ', 'Private-Lines: 4',
      ...FAKE_PEM_BODY, KEY_TAIL, `Private-MAC: ${'0a1b2c3d'.repeat(8)}`];
    const cases = {
      'PGP with END': [[...pgp, '-----END PGP PRIVATE KEY BLOCK-----'], 'BEGIN PGP PRIVATE KEY BLOCK'],
      'PGP without END': [pgp, 'BEGIN PGP PRIVATE KEY BLOCK'],
      PuTTY: [ppk, 'PuTTY-User-Key-File-3'],
      'PuTTY, cut off': [ppk.slice(0, -1), 'PuTTY-User-Key-File-3'],
      'PuTTY in source code': [ppk.map(line => `"${line}\\n"`), 'PuTTY-User-Key-File-3'],
    };
    for (const [label, [lines, header]] of Object.entries(cases)) {
      const { data, stdout } = runJson(triage, [writeFile(directory, 'key.bin', [...lines, ...after].join('\n'))]);
      for (const line of [...FAKE_PEM_BODY, KEY_TAIL]) assert.ok(!stdout.includes(line), `${label}: ${line} is printed`);
      assert.ok((data.interesting['secret-ish'] || []).some(found => found.includes(header)), `${label}: the header is listed`);
      assert.ok(data.interesting.url.includes(after[0]) && data.sample_strings.includes(after[1]), `${label}: the strings after the key stay`);
      if (label === 'PuTTY') assert.ok(data.sample_strings.some(found => found.startsWith('Private-MAC:')), 'the body ends at Private-MAC');
    }
    const oneLine = writeFile(directory, 'one-line.json', `{"pgp":"-----BEGIN PGP PRIVATE KEY BLOCK-----\\n\\n${FAKE_PEM_BODY[0]}\\n-----END PGP PRIVATE KEY BLOCK-----"}`);
    assert.ok(!runPython(triage, [oneLine]).stdout.includes(FAKE_PEM_BODY[0]));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('every file with the upstream copyright line is listed under Copied in the third-party notices, and the other way round (R4-SWDEPS-02)', () => {
  const notices = fs.readFileSync(path.join(REPO_DIR, 'docs', 'THIRD-PARTY-NOTICES.md'), 'utf8');
  const copied = notices.match(/\*\*Copied and modified:\*\*(.*?)\(each file states its changes\)/)[1];
  const listed = [...copied.matchAll(/`([^`]+)`/g)].flatMap(([, name]) => {
    const [, before, choices, after] = name.match(/^(.*)\{(.*)\}(.*)$/) || [null, name, '', ''];
    return choices.split(',').map(choice => `${before}${choice}${after}`);
  });
  const marked = ['core/skills', 'tests/core'].flatMap(folder => fs.readdirSync(path.join(REPO_DIR, folder), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.join(entry.parentPath, entry.name))
    .filter(file => /^\W*(?:.*\n)?\W*Copyright 2026 reverse-engineering skill contributors/.test(fs.readFileSync(file, 'utf8')))
    .map(file => path.relative(REPO_DIR, file).replaceAll('\\', '/')));
  assert.ok(listed.includes('core/skills/reverse-engineer/scripts/_redact.py'), 'the redaction was moved out of a copied script');
  assert.deepEqual(marked.sort(), listed.sort());
  for (const file of listed) assert.match(fs.readFileSync(path.join(REPO_DIR, file), 'utf8').slice(0, 900), /modified for\s+(?:\/\/ )?TailorAgents/i, file);
});

test('no shipped text names the skills that were merged into reverse-engineer, and every part or reference it points to exists', () => {
  const oldName = /\bre-(?:\*|start|triage|native|managed|game|dynamic|firmware|spec|verify)(?![\w-])/;
  const filesOf = folder => fs.readdirSync(path.join(REPO_DIR, folder), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => path.join(entry.parentPath, entry.name));
  const shipped = [...filesOf('core'), ...filesOf('clients'), ...['README.md', 'docs/MANUAL.md', 'docs/THIRD-PARTY-NOTICES.md'].map(file => path.join(REPO_DIR, file))];
  const named = shipped.flatMap(file => fs.readFileSync(file, 'utf8').split('\n')
    // "re-triage the output" is the verb, not the old skill
    .filter(line => oldName.test(line.replace('re-triage the output', '')))
    .map(line => `${path.relative(REPO_DIR, file).replaceAll('\\', '/')}: ${line.trim().slice(0, 80)}`));
  assert.deepEqual(named, []);
  const missing = filesOf(path.join('core', 'skills', 'reverse-engineer')).flatMap(file =>
    [...fs.readFileSync(file, 'utf8').matchAll(/\b(?:parts|references)\/[\w-]+\.md\b/g)]
      .map(([pointer]) => pointer).filter(pointer => !fs.existsSync(path.join(RE_DIR, pointer))));
  assert.deepEqual(missing, []);
});

test('app_inspect.py calls no DOS, NE, LE or LX program a Windows PE and reads only the data directories a PE has (R4-SKREA1-10)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const filled = bytes => Buffer.from(bytes).fill(0x41, 0x100);   // data where a PE has its data directories
    for (const [name, format] of [['dos.exe', 'MZ'], ['win16.exe', 'NE'], ['dos4g.exe', 'LE'], ['os2.exe', 'LX']]) {
      const image = CONSOLE_IMAGES.find(entry => entry[0] === name)[2];
      const { code, data } = runJson(inspect, [writeFile(directory, name, filled(Buffer.concat([image, Buffer.alloc(0x200)])))]);
      assert.equal(code, 0, name);
      assert.equal(data.platform, 'dos/16-bit', name);
      assert.equal(data.format, format);
      assert.match(data.next, /triage\.py/);
      assert.ok(!('dotnet' in data) && !('signed' in data), `${name}: ${JSON.stringify(data)}`);
    }
    // text where a PE has the offset of its header: beyond the end of the file, a DOS program as in triage.py
    const packed = blobWith(0x200, [[0, 'MZ'], [0x18, uint16(0x52)], [0x1e, 'PKLITE Copr. 1992 PKWARE Inc. All Rights Reserved']]);
    const packedReport = runJson(inspect, [writeFile(directory, 'packed.exe', packed)]);
    assert.deepEqual([packedReport.code, packedReport.data.platform, packedReport.data.format], [0, 'dos/16-bit', 'MZ']);
    const cut = runJson(inspect, [writeFile(directory, 'cut.exe', makePe().subarray(0, 0x90))]);
    assert.equal(cut.code, 1);
    assert.equal(cut.data.error, 'PE headers truncated');
    assert.equal(runJson(inspect, [writeFile(directory, 'managed.exe', makePe({ clr: true }))]).data.dotnet, true);
    const few = makePe({ clr: true });
    few.writeUInt32LE(4, 0x80 + 24 + 108);   // NumberOfRvaAndSizes: neither the certificate nor the CLR entry exists
    few.writeUInt32LE(0x200, 0x80 + 24 + 112 + 4 * 8);
    few.writeUInt32LE(0x80, 0x80 + 24 + 112 + 4 * 8 + 4);
    const report = runJson(inspect, [writeFile(directory, 'few.exe', few)]).data;
    assert.deepEqual([report.platform, report.dotnet, report.signed], ['windows', false, false]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the skills send APK, IPA and .app targets to triage.py for the engine, and it names Flutter and Unity there (R4-SKREA1-11)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const names = files => fingerprintNames(runJson(triage, [writeFile(directory, 'app.zip', makeZip(files))]).data);
    const android = { 'AndroidManifest.xml': 'x', 'classes.dex': 'dex' };
    assert.ok(names({ ...android, 'lib/arm64-v8a/libflutter.so': 'x', 'lib/arm64-v8a/libapp.so': 'x' }).includes('Flutter'));
    assert.ok(names({ ...android, 'lib/arm64-v8a/libil2cpp.so': 'x' }).includes('Unity (IL2CPP)'));
    assert.ok(names({ 'Payload/Demo.app/Info.plist': 'x', 'Payload/Demo.app/Frameworks/Flutter.framework/Flutter': 'x' }).includes('Flutter'));
    writeFile(directory, 'Demo.app/Contents/Info.plist', 'x');
    writeFile(directory, 'Demo.app/Contents/Resources/Data/Managed/Assembly-CSharp.dll', 'x');
    const markers = runJson(triage, [path.join(directory, 'Demo.app')]).data.directory.app_markers.map(entry => entry.name);
    assert.ok(markers.includes('Unity (Mono)'), JSON.stringify(markers));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  const rows = (file, pattern) => fs.readFileSync(path.join(RE_DIR, file), 'utf8').split('\n').filter(line => pattern.test(line));
  const texts = [...rows('SKILL.md', /^\| (?:Flutter app|game \()/), ...rows('parts/triage.md', /^\| `app_inspect\.py/)];
  assert.equal(texts.length, 3);
  for (const text of texts) assert.match(text, /APK, IPA or `\.app`[^|]*`triage\.py`/, text);
});

test('the skills say that no engine fingerprint is no proof of a plain app, and app_inspect.py names more engines in the extracted folder (R4-SKREA1-11)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const inspect = path.join(TRIAGE_SCRIPTS, 'app_inspect.py');
    const apk = { 'AndroidManifest.xml': 'x', 'classes.dex': 'dex' };
    const targets = {
      cocos: [{ ...apk, 'lib/arm64-v8a/libcocos2djs.so': 'x' }, 'Cocos2d-x'],
      defold: [{ ...apk, 'lib/arm64-v8a/libdmengine.so': 'x', 'assets/game.dmanifest': 'x' }, 'Defold'],
      ipa: [{ 'Payload/Demo.app/Info.plist': 'x', 'Payload/Demo.app/game.dmanifest': 'x' }, 'Defold'],
      bundle: [{ 'Demo.app/Contents/Info.plist': 'x', 'Demo.app/Contents/Resources/game.dmanifest': 'x' }, 'Defold'],
      godot: [{ ...apk, 'lib/arm64-v8a/libgodot_android.so': 'x', 'assets/project.binary': 'x' }, undefined],
      unreal: [{ ...apk, 'lib/arm64-v8a/libUnreal.so': 'x' }, undefined],
    };
    for (const [name, [files, engine]] of Object.entries(targets)) {
      if (name !== 'bundle') assert.deepEqual(fingerprintNames(runJson(triage, [writeFile(directory, `${name}.zip`, makeZip(files))]).data), [], name);
      for (const [file, content] of Object.entries(files)) writeFile(directory, `${name}/${file}`, content);
      assert.equal(runJson(inspect, [path.join(directory, name)]).data.engine, engine, name);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  const row = (file, start) => fs.readFileSync(path.join(RE_DIR, file), 'utf8').split('\n').find(line => line.startsWith(start));
  for (const text of [row('SKILL.md', '| game ('), row('parts/triage.md', '| `app_inspect.py')]) assert.match(text, /no fingerprint there is no proof of a plain app/, text);
  assert.match(row('parts/triage.md', '| `app_inspect.py'), /fresh folder.*`libgodot_android\.so`.*`libUnreal\.so`/);
});

test('check_tools.py on Windows offers no Xcode, brew or apt step outside WSL, and libraries per run with uv (R4-SKREA1-13)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'check_tools.py');
    const wrapper = writeFile(directory, 'windows_hints.py', [
      'import importlib.util, json, os, sys',
      'spec = importlib.util.spec_from_file_location("check_tools", sys.argv[1])',
      'module = importlib.util.module_from_spec(spec)',
      'sys.dont_write_bytecode = True',
      'spec.loader.exec_module(module)',
      'os.name = "nt"',
      'print(json.dumps({name: module.install_hint(name) for name in module.relevant_tools(False)}))', ''].join('\n'));
    const hints = JSON.parse(runPython(wrapper, [script]).stdout);
    for (const [tool, hint] of Object.entries(hints)) {
      assert.doesNotMatch(hint.replace(/^no Windows package; in WSL: .*/, ''), /Xcode|brew|apt install/, `${tool}: ${hint}`);
    }
    assert.match(hints.lldb, /LLVM\.LLVM/);
    assert.doesNotMatch(runPython(script, ['--task', 'debug', '--all']).stdout, /lldb.*macOS\/Linux/, 'the purpose does not contradict the Windows hint');
    assert.match(hints.strings, /Sysinternals/);
    assert.equal(hints.curl, 'ships with Windows');
    const verbose = runPython(script, ['--verbose']).stdout;
    assert.doesNotMatch(verbose, /install: pip install (?:capstone|z3-solver)/);
    assert.match(verbose, /per run: uv run --no-project --with z3-solver python -I/);
    const groups = fs.readFileSync(script, 'utf8').match(/^Tasks: ([^"]*)"""/m)[1].trim().split(/,\s+/);
    assert.deepEqual(groups.sort(), Object.keys(JSON.parse(runPython(script, ['--json']).stdout).by_task).sort(), 'the header names every task');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py lists hosts with a country ending or an android label when a whole literal reads like one; --keep-noise lists the rest (R4-SKREA1-06)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    const hosts = ['api.myservice.de', 'cdn.game.gg', 'android.googleapis.com', 'api.myservice.com'];
    const identifiers = ['com.example.app', 'android.app', 'java.net', 'androidx.core.app', 'android.support.v4.net', 'kotlin.io', 'editor.language.de', 'api.info', 'com.example.net'];
    writeFile(directory, 'Hosts.java', [...hosts, ...identifiers].map(name => `String s = "${name}";`).join('\n') + '\nString t = "see api.other.de for it";\n');
    assert.deepEqual(Object.keys(runJson(script, [directory]).data.findings.host).sort(), [...hosts].sort());
    const all = runJson(script, [directory, '--keep-noise']).data.findings.host;
    for (const name of [...hosts, ...identifiers, 'api.other.de']) assert.ok(all[name], name);
    const config = path.join(directory, 'config');
    writeFile(config, 'a.json', '{"host": "api.json.de", "note": "see api.note.de for it", "lang": "editor.language.de"}\n');
    writeFile(config, 'en.json', '{"app.signed.in": "Welcome", "auth.sign.in" : "Sign in", \'mail.send.to\':"To", "server":"api.lang.de"}\n');
    writeFile(config, 'strings.xml', '<string name="host">api.xml.de</string><string name="note">see api.note.de</string>\n');
    writeFile(config, 'app.properties', 'host=api.properties.de\r\nnote=see api.note.de for it\napp.signed.in=Welcome\n');
    writeFile(config, 'app.yaml', "host: api.yaml.de\nother: 'cdn.yaml.gg'\n# see api.note.de\n");
    // a key in quotes before "=" (Apple's .strings, TOML) is a key too; a value in quotes before a ":" is none
    writeFile(config, 'Localizable.strings', '"app.signed.in" = "Welcome";\n"server" = "api.strings.de";\n');
    writeFile(config, 'app.toml', '"mail.send.to" = "To"\nmirror = "api.toml.de"\nnames = { "auth.sign.in" = 1 }\n');
    writeFile(config, 'ci.yaml', "pick: [ ${{ a && 'api.ternary.de' || b }} ]\nrun: x ? \"api.choice.de\" : \"\"\n");
    assert.deepEqual(Object.keys(runJson(script, [config]).data.findings.host).sort(),
      ['api.choice.de', 'api.json.de', 'api.lang.de', 'api.properties.de', 'api.strings.de', 'api.ternary.de', 'api.toml.de', 'api.xml.de', 'api.yaml.de', 'cdn.yaml.gg']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py reads addresses written with escaped slashes (R4-SKREA1-07)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    writeFile(directory, 'a.json', '{"a":"https:\\/\\/api.example.net\\/v1\\/users","b":"wss:\\/\\/push.example.tv\\/s"}\n'
      + '{"nested":"{\\"c\\":\\"https:\\\\\\/\\\\\\/inner.example.net\\\\\\/v2\\"}"}\n');
    const { data } = runJson(path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py'), [directory]);
    assert.deepEqual(data.findings.url, {
      'https://api.example.net/v1/users': ['a.json:1'], 'wss://push.example.tv/s': ['a.json:1'], 'https://inner.example.net/v2': ['a.json:2'] });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// A wrapper that runs a script (first argument) with every open() and folder listing of a name that starts with "locked" refused,
// and every os.lstat() of a name that starts with "hidden", as for a file in a folder that can be listed but not entered:
// read rights cannot be taken away the same way on every system.
function writeLockedWrapper(directory) {
  return writeFile(directory, 'run-locked.py', [
    'import builtins, importlib.util, os, sys',
    'sys.dont_write_bytecode = True',
    'def refusing(function, prefix="locked"):',
    '    def call(target, *arguments, **options):',
    '        if os.path.basename(str(target)).startswith(prefix):',
    '            raise PermissionError(13, "Permission denied", target)',
    '        return function(target, *arguments, **options)',
    '    return call',
    'builtins.open, os.scandir, os.lstat = refusing(open), refusing(os.scandir), refusing(os.lstat, "hidden")',
    'spec = importlib.util.spec_from_file_location("wrapped", sys.argv[1])',
    'module = importlib.util.module_from_spec(spec)',
    'sys.modules["wrapped"] = module',
    'spec.loader.exec_module(module)',
    'sys.exit(module.main(sys.argv[2:]))', ''].join('\n'));
}

test('extract_endpoints.py names what it cannot read and exits 2 when that is the target itself (R4-SKREA1-08)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    const wrapper = writeLockedWrapper(directory);
    writeFile(directory, 'tree/open.txt', 'https://open.example.io/v1\n');
    const locked = writeFile(directory, 'tree/locked.txt', 'https://locked.example.io/v1\n');
    writeFile(directory, 'tree/locked-folder/a.txt', 'x\n');
    const tree = path.join(directory, 'tree');
    const report = JSON.parse(runPython(wrapper, [script, tree, '--json']).stdout);
    assert.equal(report.skipped_unreadable, 2);
    assert.equal(report.files_scanned, 1);
    const text = runPython(wrapper, [script, tree]);
    assert.equal(text.code, 0);
    assert.match(text.stdout, /note: could not read 2 file\(s\) or folder\(s\), so the scan is not complete, e\.g\. .*locked.*: Permission denied/);
    for (const target of [locked, path.join(tree, 'locked-folder')]) {
      const failing = runPython(wrapper, [script, target]);
      assert.equal(failing.code, 2, failing.output);
      assert.match(failing.output, /^error: cannot read .*: Permission denied\r?\n$/);
    }
    const complete = runPython(script, [path.join(tree, 'open.txt')]);
    assert.equal(complete.code, 0);
    assert.doesNotMatch(complete.stdout, /could not read/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('extract_endpoints.py counts lines as editors and rg do, only at a line feed (R4-SKREA1-09)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'extract_endpoints.py');
    writeFile(directory, 'lines.js', 'a = 1;\f\r\nb = "x\u2028y\u0085z";\r\nc = "https://api.example.io/v1/items";\r\nd = "api.example.net"\r\n');
    const { findings } = runJson(script, [directory]).data;
    assert.deepEqual(findings.url, { 'https://api.example.io/v1/items': ['lines.js:3'] });
    assert.deepEqual(findings.host['api.example.net'], ['lines.js:4']);
    // a binary without any printable run, and an empty file
    const silent = runJson(script, [writeFile(directory, 'silent.bin', Buffer.alloc(64))]);
    assert.equal(silent.code, 0, silent.stdout);
    assert.equal(silent.data.binary_files_scanned_as_strings, 1);
    assert.equal(runJson(script, [writeFile(directory, 'empty.txt', '')]).code, 0);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py folder mode names what it cannot read and the folders it leaves out, and exits 2 for a folder it cannot list (R4-SKREA2-04)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const script = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const wrapper = writeLockedWrapper(directory);
    const tree = path.join(directory, 'tree');
    for (const name of ['open.txt', 'locked.txt', 'hidden.txt', 'locked-folder/a.txt', 'app/node_modules/native.node', '.git/HEAD']) writeFile(tree, name, 'x\n');
    const report = JSON.parse(runPython(wrapper, [script, tree, '--json']).stdout).directory;
    assert.deepEqual([report.files_scanned, report.skipped_unreadable, report.skipped_special, report.skipped_by_name], [1, 3, 0, 2]);
    const text = runPython(wrapper, [script, tree]);
    assert.equal(text.code, 0);
    assert.match(text.stdout, /SKIPPED {5}: 3 unreadable, 0 special .*, 2 folder\(s\) by name/);
    assert.match(text.stdout, /note: could not read 3 file\(s\) or folder\(s\), so the scan is not complete, e\.g\. .*(?:locked|hidden).*: Permission denied/);
    assert.match(text.stdout, /note: left out by name: .*app\/node_modules/);
    const failing = runPython(wrapper, [script, path.join(tree, 'locked-folder')]);
    assert.equal(failing.code, 2, failing.output);
    assert.match(failing.output, /^error: cannot read .*: Permission denied\r?\n$/);
    // the left-out folder can be scanned on its own, and a complete scan names nothing
    const complete = runPython(script, [path.join(tree, 'app', 'node_modules')]);
    assert.equal(complete.code, 0);
    assert.match(complete.stdout, /1 files scanned/);
    assert.doesNotMatch(complete.stdout, /SKIPPED|could not read|left out/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// The archive with one member marked as deflated, whose bytes are no deflate stream; badName also gives it a name that is no UTF-8.
function damageZipEntry(zip, name, { badName = false } = {}) {
  const damaged = Buffer.from(zip);
  const local = damaged.indexOf(name) - 30;
  const central = damaged.lastIndexOf(name) - 46;
  if (badName) {
    for (const [header, flags, start] of [[local, 6, 30], [central, 8, 46]]) {
      damaged.writeUInt16LE(0x800, header + flags);
      damaged[header + start] = 0xff;
    }
    return damaged;
  }
  damaged.writeUInt16LE(8, local + 8);
  damaged.writeUInt16LE(8, central + 10);
  damaged.fill(0xff, local + 30 + name.length, local + 30 + name.length + 16);
  return damaged;
}

test('triage.py reports a ZIP with a damaged member or a broken member name instead of ending with a traceback (R4-SKREA2-05)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const android = 'assets/index.android.bundle';
    const ios = 'Payload/Demo.app/main.jsbundle';
    const targets = [
      ['damaged.apk', damageZipEntry(makeZip({ 'AndroidManifest.xml': 'x', 'classes.dex': 'x', [android]: 'x'.repeat(64) }), android), 'android', /cannot read assets\/index\.android\.bundle/],
      ['damaged.ipa', damageZipEntry(makeZip({ 'Payload/Demo.app/Info.plist': 'x', [ios]: 'x'.repeat(64) }), ios), 'ios', /cannot read Payload\/Demo\.app\/main\.jsbundle/],
      ['badname.zip', damageZipEntry(makeZip({ 'broken.txt': 'x' }), 'broken.txt', { badName: true }), 'zip', /ZIP open failed/],
    ];
    for (const [name, bytes, route, note] of targets) {
      const result = runJson(triage, [writeFile(directory, name, bytes), '--no-strings']);
      assert.equal(result.code, 0, `${name}: ${result.data.raw}`);
      assert.equal(result.data.route_key, route, name);
      assert.equal(result.data.hashes.sha256.length, 64, name);
      assert.ok(result.data.notes.some(line => note.test(line)), `${name}: ${result.data.notes}`);
      if (route !== 'zip') assert.deepEqual(fingerprintNames(result.data), ['React Native (bundle not readable)'], name);
    }
    const plain = writeFile(directory, 'plain.apk', makeZip({ 'AndroidManifest.xml': 'x', 'classes.dex': 'x', [android]: 'var a = 1;' }));
    assert.deepEqual(fingerprintNames(runJson(triage, [plain, '--no-strings']).data), ['React Native (plain JS bundle)']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function makeAsar() {
  const json = Buffer.from('{"files":{"main.js":{"size":2,"offset":"0"}}}');
  const padded = padTo4(json);
  return Buffer.concat([uint32(4), uint32(padded.length + 8), uint32(padded.length + 4), uint32(json.length), padded, Buffer.from('1;')]);
}

const GODOT_PACK = Buffer.concat([Buffer.from('GDPC'), uint32(2), Buffer.alloc(80)]);

test('triage.py knows an Electron archive and a Godot pack by their header, alone and in a folder (R4-SKREA2-07)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const tree = path.join(directory, 'tree');
    for (const name of ['resources/app.asar', 'renamed.dat']) {
      const report = runJson(triage, [writeFile(tree, name, makeAsar()), '--no-strings']).data;
      assert.equal(report.route_key, 'asar', name);
      assert.match(report.next_steps[0], /@electron\/asar/, name);
    }
    const pack = runJson(triage, [writeFile(tree, 'game.pck', GODOT_PACK), '--no-strings']).data;
    assert.equal(pack.route_key, 'frameworks');
    assert.match(pack.fingerprints[0].hint, /GDRE Tools/);
    writeFile(tree, 'text.asar', 'only a name\n');
    const { by_route: byRoute, notable_files: notable } = runJson(triage, [tree]).data.directory;
    assert.deepEqual(byRoute, { asar: 2, frameworks: 1, 'text/other': 1 });
    assert.equal(notable.filter(file => file.type === 'Electron archive (.asar)').length, 2);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py calls a DOS program with text at 0x3C no PE, and folder mode reads a header beyond its first bytes (R4-SKREA2-09)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const farHeader = kind => blobWith(0x5200, [[0, 'MZ'], [0x18, uint16(0x40)], [0x3c, uint32(0x5000)], [0x5000, kind], [0x5008, uint16(2)], [0x500a, uint16(3)]]);
    const targets = [
      ['packed.exe', 'dos-exe', blobWith(0x200, [[0, 'MZ'], [2, uint16(0x30)], [4, uint16(1)], [8, uint16(4)], [0x18, uint16(0x52)], [0x1e, 'PKLITE Copr. 1992 PKWARE Inc. All Rights Reserved']])],
      ['game.exe', 'le-exe', farHeader('LE')],
      ['win16.exe', 'ne-exe', farHeader('NE')],
      ['far.exe', 'native-pe', farHeader('PE\0\0')],
    ];
    for (const [name, route, bytes] of targets) {
      const report = runJson(triage, [writeFile(directory, name, bytes), '--no-strings']).data;
      assert.equal(report.route_key, route, `${name}: ${report.file_label}`);
      assert.equal(report.notes.some(note => /beyond the end of the file/.test(note)), name === 'packed.exe', `${name}: ${report.notes}`);
    }
    const byRoute = runJson(triage, [directory]).data.directory.by_route;
    assert.deepEqual(byRoute, { 'dos-exe': 1, 'le-exe': 1, 'ne-exe': 1, 'native-pe': 1 });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py knows split APKs without dex code and sets of split APKs (R4-SKREA2-10)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const members = (...names) => makeZip(Object.fromEntries(names.map(name => [name, 'x'])));
    const targets = [
      ['config.arm64_v8a.apk', 'android', /split or resource APK/, members('AndroidManifest.xml', 'lib/arm64-v8a/libil2cpp.so', 'META-INF/MANIFEST.MF')],
      ['config.de.apk', 'android', /split or resource APK/, members('AndroidManifest.xml', 'resources.arsc')],
      ['app.apks', 'android', /split-APK bundle/, members('toc.pb', 'splits/base-master.apk')],
      ['saved.apks', 'android', /split-APK bundle/, members('base.apk', 'split_config.de.apk')],
      ['app.apk', 'android', /Android APK$/, members('AndroidManifest.xml', 'classes.dex')],
      ['lib.aar', 'android', /Android library/, members('AndroidManifest.xml', 'classes.jar')],
      // the SDK's android.jar, the sources of an app, and an archive that only holds one APK are none
      ['android.jar', 'java', /Java JAR/, members('AndroidManifest.xml', 'resources.arsc', 'android/app/Activity.class', 'META-INF/MANIFEST.MF')],
      ['sources.zip', 'zip', /generic ZIP/, members('AndroidManifest.xml', 'src/com/demo/Main.java')],
      ['download.zip', 'zip', /generic ZIP/, members('readme.txt', 'app.apk')],
    ];
    for (const [name, route, label, bytes] of targets) {
      const report = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [writeFile(directory, name, bytes), '--no-strings']).data;
      assert.equal(report.route_key, route, `${name}: ${report.file_label}`);
      assert.match(report.file_label, label, name);
      assert.equal(/jadx/.test(report.next_steps[0]), ['android', 'java'].includes(route) && !name.startsWith('config.'), `${name}: ${report.next_steps[0]}`);
      if (name.startsWith('config.')) assert.match(report.next_steps[0], /base APK.*parts\/native\.md.*apktool/, name);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py shows the place that matched in a long secret-ish string, with the value masked (R4-SKREA2-11)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const filler = 'x'.repeat(300);
    const hits = (text, ...options) => runJson(triage, [writeFile(directory, 'a.bin', `\0${text}\0`), ...options]).data.interesting['secret-ish'];
    for (const [text, place] of [
      [`${filler} password=ValA1x ${filler}`, 'password=***'],
      [`${filler} "Enter password:" ${filler} apiKey:"ValA2x"`, 'password:'],
      [`${filler} ImportPrivateKeyBlob`, 'ImportPrivateKey'],
      [`${filler} ${FAKE_AWS_KEY} ${filler}`, 'AKIA***'],
      [`${filler} -----BEGIN RSA PRIVATE KEY----- ${filler}`, '-----BEGIN RSA PRIVATE KEY-----'],
      ['db_password=ValA3x', 'db_password=***'],
    ]) {
      const found = hits(text);
      assert.equal(found.length, 1, JSON.stringify(found));
      assert.ok(found[0].includes(place), found[0]);
      assert.ok(found[0].length <= 90 && !/ValA|QRST/.test(found[0]), found[0]);
    }
    assert.match(hits(`${filler} password=ValA1x ${filler}`, '--show-secrets')[0], /password=ValA1x/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py masks no further secret-ish string once its list is full, and still counts them (R4-SKREA2-11)', { skip: SKIP_REASON }, () => {
  const program = `
import importlib.util, json, sys
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("triage", sys.argv[1])
triage = importlib.util.module_from_spec(spec)
sys.modules["triage"] = triage
spec.loader.exec_module(triage)
redact, calls = triage.redact, []
triage.redact = lambda *args, **options: calls.append(1) or redact(*args, **options)
results = []
for count in (15, 200):
    calls.clear()
    lines = [b"user%d password=ValB%d" % (n, n) for n in range(count)]
    found, total = triage.secret_ish_lines(lines + lines, False)
    results.append([len(found), total, len(calls), any("ValB" in line for line in found)])
print(json.dumps(results))
`;
  const result = spawnSync('uv', ['run', '--no-project', 'python', '-I', '-c', program, path.join(TRIAGE_SCRIPTS, 'triage.py')], { encoding: 'utf8', timeout: SCRIPT_TIMEOUT_MS });
  assert.equal(result.status, 0, result.stderr);
  const [full, long] = JSON.parse(result.stdout);
  assert.deepEqual([full[0], full[1], full[3]], [15, 15, false]);
  assert.deepEqual(long, [15, 200, full[2], false]);
});

test('triage.py says how much of each list its report leaves out, and prints as many longest strings as --strings asks for (R4-SKREA2-12)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const block = (stdout, heading) => stdout.split(heading)[1].split(/\n[-=]{72}/)[0].trim().split(/\r?\n/).slice(1).map(line => line.trim());
    const many = (count, line) => Array.from({ length: count }, (_, index) => line(String(index).padStart(2, '0'))).join('\0');
    const target = writeFile(directory, 'urls.bin', `${many(40, id => `https://h${id}.example.io/v1`)}\0${many(17, id => `password_${id}`)}\0${many(12, id => `user${id}@example.org`)}`);
    const all = runPython(triage, [target, '--strings', '40']).stdout;
    const urls = block(all, 'INTERESTING STRINGS');
    assert.equal(urls.filter(line => line.startsWith('https://')).length, 10);
    assert.deepEqual(urls.filter(line => line.startsWith('...')), ['... 30 more (--json lists 15)', '... 2 more (use --json)', '... 7 more (--json lists 15)']);
    assert.equal(block(all, 'LONGEST STRINGS').length, 40);
    const normal = block(runPython(triage, [target]).stdout, 'LONGEST STRINGS');
    assert.deepEqual([normal.length, normal[15]], [16, '... 10 more (use --json)']);
    assert.equal(block(runPython(triage, [target, '--strings', '5']).stdout, 'LONGEST STRINGS').length, 5);
    const { data } = runJson(triage, [target]);
    assert.deepEqual([data.interesting.url.length, data.sample_strings.length], [15, 25]);
    assert.deepEqual(data.interesting_total, { url: 40, email: 12, 'secret-ish': 17 });

    const sections = makePe({ extra: Buffer.alloc(0x400) });
    sections.writeUInt16LE(30, 0x86);
    assert.equal(block(runPython(triage, [writeFile(directory, 'sections.exe', sections), '--no-strings']).stdout, 'SECTIONS').at(-1), '... 6 more (use --json)');
    for (let index = 0; index < 17; index += 1) writeFile(directory, `tree/a${index}.exe`, makePe());
    const tree = path.join(directory, 'tree');
    assert.equal(block(runPython(triage, [tree]).stdout, 'NOTABLE FILES').at(-1), '... 2 more (use --json)');
    for (let index = 0; index < 5; index += 1) writeFile(directory, `tree/b${index}.exe`, makePe());
    assert.equal(block(runPython(triage, [tree]).stdout, 'NOTABLE FILES').at(-1), '... 7 more (--json lists 20)');
    const cue = `FILE "a.bin" BINARY\n  TRACK 01 MODE1/2048\n${Array.from({ length: 11 }, (_, index) => `FILE "t${index}.wav" WAVE\n  TRACK ${index + 2} AUDIO\n`).join('')}`;
    assert.ok(runJson(triage, [writeFile(directory, 'disc.cue', cue)]).data.notes.some(note => /names 12 track files, the first 8/.test(note)));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py gives a .NET single-file bundle the ilspycmd steps of parts/managed.md, not the command that fails on it (R4-SKREA2-13)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const managed = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'managed.md'), 'utf8');
    const source = fs.readFileSync(triage, 'utf8').match(/DOTNET_BUNDLE_SIG = bytes\(\[([^\]]+)\]/)[1];
    const marker = Buffer.from(source.match(/0x[0-9a-f]{2}/g).map(Number));
    assert.equal(marker.length, 32);
    const bundle = runJson(triage, [writeFile(directory, 'app.exe', makePe({ extra: Buffer.concat([uint32(0x400), uint32(0), marker]) })), '--no-strings']).data;
    assert.equal(bundle.route_key, 'dotnet');
    for (const command of ['`ilspycmd -l c <exe>`', '`ilspycmd --bundle-entry <Name.dll> -p -o <out> <exe>`']) {
      assert.ok(bundle.next_steps[0].includes(command), bundle.next_steps[0]);
      assert.ok(managed.includes(command), command);
    }
    const assembly = runJson(triage, [writeFile(directory, 'lib.dll', makePe({ clr: true })), '--no-strings']).data;
    assert.match(assembly.next_steps[0], /`ilspycmd <file> -o out\/`/);
    assert.doesNotMatch(assembly.next_steps[0], /bundle-entry/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py calls a folder a Godot game by the header of the pack, and prints the hint of a framework in a folder too (R4-SKREA2-14)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    writeFile(directory, 'sound/audio.pck', Buffer.concat([Buffer.from('AKPK'), Buffer.alloc(60)]));
    assert.deepEqual(runJson(triage, [path.join(directory, 'sound')]).data.directory.app_markers, []);
    writeFile(directory, 'godot/data.pck', GODOT_PACK);
    writeFile(directory, 'unity/Game_Data/Managed/Assembly-CSharp.dll', makePe({ clr: true }));
    for (const [folder, name, hint] of [['godot', 'Godot game', 'GDRE Tools'], ['unity', 'Unity (Mono)', 'ILSpy']]) {
      const report = runPython(triage, [path.join(directory, folder)]).stdout;
      const line = report.split(/\r?\n/).find(text => text.includes(`* ${name}`)) ?? '';
      assert.ok(line.includes(hint), report);
      assert.match(report, /code container \(hint under APP MARKERS or FINGERPRINTS\)/);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py knows LZMA and cpio files and lists the firmware parts inside an image with their offsets (R4-SKREA2-15)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const run = (name, bytes) => runJson(triage, [writeFile(directory, name, bytes), '--no-strings']).data;
    const lzma = Buffer.concat([Buffer.from([0x5d, 0, 0, 0x80, 0]), Buffer.alloc(8, 0xff), Buffer.from([0, 0x36, 0x99, 0x49, 0xf1])]);
    const cpio = Buffer.from(`070701${'0'.repeat(104)}TRAILER!!!\0`);
    assert.equal(run('a.lzma', lzma).route_key, 'compressed');
    assert.equal(run('a.cpio', cpio).route_key, 'archive');
    assert.equal(run('old.cpio', Buffer.from(`070707${'0'.repeat(70)}TRAILER!!!\0`)).route_key, 'archive');

    const squashfs = blobWith(0x60, [[0, 'hsqs'], [28, uint16(4)]]);
    const ubi = blobWith(0x40, [[0, 'UBI#'], [4, [1]]]);
    const places = report => Object.fromEntries(report.embedded.map(part => [part.type, part.offsets]));
    const vendor = run('vendor.bin', Buffer.concat([Buffer.alloc(512, 0x11), squashfs, lzma, cpio]));
    assert.equal(vendor.route_key, 'firmware');
    assert.deepEqual(places(vendor), { 'SquashFS filesystem (little-endian)': ['0x200'], 'LZMA compressed': ['0x260'], 'cpio archive': ['0x272'] });
    assert.match(runPython(triage, [path.join(directory, 'vendor.bin'), '--no-strings']).stdout, /PARTS INSIDE[\s\S]*SquashFS filesystem \(little-endian\) +0x200\r?\n/);

    const uimage = blobWith(0x40, [[0, [0x27, 0x05, 0x19, 0x56]], [12, [0, 0, 1, 0]], [28, [5, 5, 2, 3]]]);
    const image = run('uimage.bin', Buffer.concat([uimage, lzma, Buffer.alloc(46), ...Array(8).fill(ubi)]));
    assert.equal(image.route_key, 'firmware');
    assert.deepEqual(places(image), { 'U-Boot legacy uImage': ['0x0'], 'LZMA compressed': ['0x40'], 'UBI erase block': ['0x80', '0xc0', '0x100', '0x140', '0x180'] });
    assert.equal(image.embedded.find(part => part.type === 'UBI erase block').count, 8);
    assert.match(runPython(triage, [path.join(directory, 'uimage.bin'), '--no-strings']).stdout, /UBI erase block .*0x180, \.\.\. 3 more/);

    // the bare words in a text are no parts, and compressed data alone makes no firmware image
    const words = run('words.txt', Buffer.from('the words hsqs and sqsh, UBI# too, 070701 and 070707 are magic numbers\n'));
    assert.deepEqual([words.route_key, words.embedded], ['unknown', []]);
    assert.equal(run('data.bin', Buffer.concat([Buffer.alloc(100, 0x11), lzma])).route_key, 'unknown');
    const firmware = fs.readFileSync(path.join(SKILLS_DIR, 'reverse-engineer', 'parts', 'firmware.md'), 'utf8');
    assert.match(firmware, /prints each part it finds inside with its offset/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py knows a CUE sheet saved with a UTF-8 byte order mark (R4-SKREA2-16)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const cue = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), CONSOLE_IMAGES.find(entry => entry[0] === 'game.cue')[2]]);
    const report = runJson(path.join(TRIAGE_SCRIPTS, 'triage.py'), [writeFile(directory, 'game.cue', cue), '--no-strings']).data;
    assert.equal(report.route_key, 'disc-cue', report.file_label);
    assert.deepEqual(report.format_details.files, ['FILE "game.bin" BINARY']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('triage.py says what --max-read limits, and holds no next step that nothing can reach (R4-SKREA2-17)', { skip: SKIP_REASON }, () => {
  const directory = makeTempDir();
  try {
    const triage = path.join(TRIAGE_SCRIPTS, 'triage.py');
    const target = writeFile(directory, 'big.exe', makePe({ extra: Buffer.concat([Buffer.alloc(2 * 1024 * 1024), Buffer.from('NullsoftInst')]) }));
    const limited = (bytes) => runJson(triage, [target, '--no-strings', '--max-read', String(bytes)]).data;
    const small = limited(1000);
    assert.ok(small.notes.includes('analyzed the first 1000 bytes only (raise --max-read for more)'), JSON.stringify(small.notes));
    assert.ok(limited(1024 * 1024).notes.includes('analyzed the first 1 MiB only (raise --max-read for more)'));
    // the fingerprints come from the whole file, and the help says so
    assert.ok(small.fingerprints.some(entry => /NSIS/.test(entry.name)), JSON.stringify(small.fingerprints));
    const help = runPython(triage, ['--help']).stdout.replace(/\s+/g, ' ');
    assert.match(help, /max bytes analyzed for strings and entropy \(default 64 MiB; hashes and fingerprints always cover the whole file\)/);

    // a folder report builds its own steps, so what it sets as route is no use of a next step
    const source = fs.readFileSync(triage, 'utf8').replaceAll('\r\n', '\n');
    const [, table] = source.match(/\nROUTES = \{\n([\s\S]*?)\n\}\n/);
    const rest = source.replace(table, '').replace(/r\.(?:kind|route_key) = "directory"/g, '');
    const unused = [...table.matchAll(/^ {4}"([\w-]+)":/gm)].map(match => match[1]).filter(key => !rest.includes(`"${key}"`));
    assert.deepEqual(unused, []);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
