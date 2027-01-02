// Checks scripts/browser-gate.mjs against local file:// pages in a scratch folder. The script
// runs with TEMP/TMP pointed at that folder, so its browser profiles land there and a leftover browser process or
// profile folder can be found afterwards. The tests that need a browser skip with the gate's own reason when it finds no
// Playwright with a matching Chromium (see the script header); no network.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, fullRunTest } from '../support/rendered-clients.mjs';

// The gate's Playwright lookup is the same code in every render, so the first render's probe answers for all of them:
// '' when a browser is usable, else the skip reason.
let missingBrowserReasonOfPc;

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'scripts', 'browser-gate.mjs');
  // every test runs against the full-run render; the others run only the tests of what differs between clients
  const fullTest = fullRunTest(target);
  const RUN_TIMEOUT_MS = 90000;
  const FAILED_EXIT_CODE = 1;
  const USAGE_EXIT_CODE = 2;
  const BROWSER_NAME_PATTERN = 'chrome|headless|msedge';

  let testDir;
  let scriptTemp;

  // The gate's own Playwright lookup decides which tests can run: one real run of the script on a blank page, at
  // registration, because skip values must be known then. A Playwright-stage error means no usable Chromium on this PC.
  function findMissingBrowserReason() {
    const probeDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'probe-gate-'));
    try {
      const run = spawnSync(process.execPath, [SCRIPT, '--url', 'about:blank', '--ready', 'true', '--run', '[]'], {
        encoding: 'utf8',
        timeout: RUN_TIMEOUT_MS,
        env: { ...process.env, TEMP: probeDir, TMP: probeDir },
      });
      // a killed probe (Windows ends only the gate's node) may leave its browser running in probeDir
      if (run.error || run.signal) {
        throw new Error(`browser-gate probe did not finish (${run.error ? run.error.message : run.signal}); a browser may be left under ${probeDir}`);
      }
      const lastLine = run.stdout.trim().split(/\r?\n/).filter(Boolean).pop();
      const result = lastLine ? JSON.parse(lastLine) : {};
      return result.stage === 'playwright' ? `no usable Playwright Chromium on this PC: ${result.error}` : '';
    } finally {
      try {
        fs.rmSync(probeDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
      } catch {
        // a browser left by a killed probe holds the folder; the error above names it
      }
    }
  }

  missingBrowserReasonOfPc ??= findMissingBrowserReason();
  const missingBrowserReason = missingBrowserReasonOfPc;
  // the tests that need a real headless browser skip with the reason when the gate finds none
  const browserTest = missingBrowserReason ? (name, body) => test(name, { skip: missingBrowserReason }, body) : test;
  const fullBrowserTest = fullTest === test ? browserTest : fullTest;

  before(() => {
    testDir = path.join(SCRATCH_BASE, `test-gate-${crypto.randomBytes(6).toString('hex')}`);
    scriptTemp = path.join(testDir, 'tmp');
    fs.mkdirSync(scriptTemp, { recursive: true });
  });

  after(() => {
    fs.rmSync(testDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  });

  function writePage(name, html) {
    const file = path.join(testDir, name);
    fs.writeFileSync(file, html);
    return pathToFileURL(file).href;
  }

  function gate(args, env = {}) {
    const run = spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, ...env },
    });
    // lines of failures and page errors, then the JSON summary as the last line
    const lines = run.stdout.trim().split(/\r?\n/).filter(Boolean);
    const last = lines.pop() ?? '';
    assert.match(last, /^\{.*\}$/, `expected a JSON summary as the last line, got: ${run.stdout} / stderr: ${run.stderr}`);
    const linesOf = label => lines.filter(line => line.startsWith(label)).map(line => line.slice(label.length));
    return { status: run.status, json: JSON.parse(last), failures: linesOf('failed: '), pageErrors: linesOf('page error: '), lines };
  }

  // A stand-in playwright-core (with its headless shell folder) whose page evaluates in the gate's own process, so a test
  // of the gate's logic needs no browser: loadPage(emit) is what page.goto runs, emit(message) is an uncaught page error.
  // hungCloseMarker: close() then never ends and the server holds a handle, as a real browser process does; kill() writes
  // that file and lets the handle go.
  function fakePlaywright(coreDir, loadPage = () => {}, hungCloseMarker = '') {
    fs.mkdirSync(path.join(coreDir, '.local-browsers', 'chromium_headless_shell-1'), { recursive: true });
    fs.writeFileSync(path.join(coreDir, 'package.json'), JSON.stringify({ name: 'playwright-core', version: '1.0.0', main: 'index.js' }));
    fs.writeFileSync(path.join(coreDir, 'browsers.json'), JSON.stringify({ browsers: [{ name: 'chromium-headless-shell', revision: '1' }] }));
    fs.writeFileSync(path.join(coreDir, 'index.js'), `const listeners = {};
      const emit = message => listeners.pageerror(new Error(message));
      const page = {
        on: (name, listener) => { listeners[name] = listener; },
        goto: async () => (${loadPage})(emit),
        evaluate: async expression => (0, eval)(expression),
      };
      const context = { newPage: async () => page };
      const marker = ${JSON.stringify(hungCloseMarker)};
      const alive = marker ? setInterval(() => {}, 1000) : null;
      const kill = async () => { clearInterval(alive); require('node:fs').writeFileSync(marker, 'killed'); };
      const server = { wsEndpoint: () => '', close: marker ? () => new Promise(() => {}) : async () => {}, kill };
      exports.chromium = { launchServer: async () => server, connect: async () => ({ newContext: async () => context }) };
    `);
    return { PLAYWRIGHT_CORE_DIR: coreDir, PLAYWRIGHT_CORE: '', PLAYWRIGHT_BROWSERS_PATH: path.join(coreDir, '.local-browsers') };
  }

  // Count of browser processes whose command line mentions this test's folder.
  function browserProcessesLeft() {
    const command = `@(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.Name -match '${BROWSER_NAME_PATTERN}' `
      + `-and $_.CommandLine -like '*${path.basename(testDir)}*' }).Count`;
    const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', timeout: 60000 });
    assert.equal(run.status, 0, run.stderr);
    return Number(run.stdout.trim());
  }

  const PASSING_PAGE = `<!doctype html><title>t</title><script>
  // true only when the gate accepts the dialog: Playwright dismisses a dialog nobody handles
  window.READY = confirm('a dialog the gate must accept');
  window.runTests = async () => {
    await new Promise(resolve => setTimeout(resolve, 100));
    return [{ name: 'one', pass: true, detail: '' }, { name: 'two', pass: true, detail: '' }];
  };
</script>`;

  browserTest('all pass: one JSON summary, exit 0, a dialog on the page is accepted', () => {
    const url = writePage('pass.html', PASSING_PAGE);
    const { status, json, lines } = gate(['--url', url, '--ready', 'window.READY === true', '--run', 'window.runTests()']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.ok, true);
    assert.equal(json.total, 2);
    assert.equal(json.pass, 2);
    assert.equal(json.failureCount, 0);
    assert.equal(json.pageErrorCount, 0);
    assert.deepEqual(lines, []);
  });

  fullBrowserTest('a failing test: exit 1 with the failing name and detail', () => {
    const url = writePage('fail.html', `<script>
    window.runTests = () => [{ name: 'good', pass: true }, { name: 'bad one', pass: false, detail: 'expected 3 got 4' }];
  </script>`);
    const { status, json, failures } = gate(['--url', url, '--ready', 'true', '--run', 'window.runTests()']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.ok, false);
    assert.equal(json.total, 2);
    assert.equal(json.pass, 1);
    assert.equal(json.failureCount, 1);
    assert.deepEqual(failures, ['bad one: expected 3 got 4']);
  });

  fullBrowserTest('a truthy pass that is not true (a string, a number) counts as a failure', () => {
    const url = writePage('truthy.html', `<script>
    window.runTests = () => [{ name: 'real', pass: true }, { name: 'string', pass: 'no' }, { name: 'number', pass: 1 }];
  </script>`);
    const { status, json, failures } = gate(['--url', url, '--ready', 'true', '--run', 'window.runTests()']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.pass, 1);
    assert.deepEqual(failures, ['string', 'number']);
  });

  fullBrowserTest('a page whose CSP forbids eval still runs the --ready and --run strings', () => {
    const url = writePage('csp.html', `<!doctype html>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'">
    <script>
      window.runTests = () => [{ name: 'csp', pass: true, detail: '' }];
      // ready later, so the gate polls: the --ready string is compiled inside the page
      setTimeout(() => { window.READY = true; }, 300);
    </script>`);
    const { status, json } = gate(['--url', url, '--ready', 'window.READY === true', '--run', 'window.runTests()']);
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(json.total, 1);
    assert.equal(json.pass, 1);
  });

  fullBrowserTest('--summary turns a custom result shape into the summary; --viewport sets the window size', () => {
    const url = writePage('custom.html', '<p>x</p>');
    const run = '({ checks: 4, broken: [{ name: "w", why: innerWidth + "x" + innerHeight }] })';
    const summary = 'r => ({ total: r.checks, pass: r.checks - r.broken.length, failures: r.broken.map(b => ({ name: b.name, detail: b.why })) })';
    const { status, json, failures } = gate(['--url', url, '--ready', 'true', '--run', run, '--summary', summary, '--viewport', '800x600']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.total, 4);
    assert.equal(json.pass, 3);
    assert.deepEqual(failures, ['w: 800x600']);
  });

  fullBrowserTest('ready timeout: exit 1, the failed stage is named, no hang past the timeout', () => {
    const url = writePage('never-ready.html', '<p>never ready</p>');
    const started = Date.now();
    const { status, json } = gate(['--url', url, '--ready', 'window.NEVER === true', '--run', '[]', '--timeout', '3']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.ok, false);
    assert.equal(json.stage, 'ready');
    assert.match(json.error, /timed out/);
    assert.ok(Date.now() - started < 60000);
  });

  fullBrowserTest('a page that throws: the run error and the page error are reported, exit 1', () => {
    const url = writePage('throws.html', '<script>throw new Error("page blew up");</script>');
    const { status, json, pageErrors } = gate(['--url', url, '--ready', 'true', '--run', '(() => { throw new Error("run blew up"); })()']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.ok, false);
    assert.equal(json.stage, 'run');
    assert.match(json.error, /run blew up/);
    assert.ok(pageErrors.some(message => message.includes('page blew up')), JSON.stringify(pageErrors));
    assert.equal(json.pageErrorCount, pageErrors.length);
    assert.ok(json.pageErrorCount >= 1);
  });

  fullBrowserTest('results that are not an array and no --summary: exit 1 with a clear error', () => {
    const url = writePage('shape.html', '<p>x</p>');
    const { status, json } = gate(['--url', url, '--ready', 'true', '--run', '({ nope: 1 })']);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.stage, 'summary');
  });

  fullBrowserTest('--ready waits for a page that builds its object late, and across a navigation, with no page error', () => {
    const late = `<script>setTimeout(() => { window.APP = { state: 'ready' }; }, 700);</script>`;
    const urls = [writePage('late.html', late), writePage('redirect.html', `<script>setTimeout(() => { location.href = 'late.html'; }, 300);</script>`)];
    for (const url of urls) {
      const { status, json } = gate(['--url', url, '--ready', "APP.state === 'ready'", '--run', '[{ name: APP.state, pass: true }]', '--timeout', '20']);
      assert.equal(status, 0, `${url}: ${JSON.stringify(json)}`);
      assert.equal(json.pageErrorCount, 0);
    }
  });

  fullTest('a browser that does not close is killed after the close time limit, and the gate still reports', () => {
    const marker = path.join(testDir, 'killed.txt');
    const env = fakePlaywright(path.join(testDir, 'core-hung'), undefined, marker);
    const args = ['--url', 'about:blank', '--ready', 'true', '--run', '[{ name: "one", pass: true }]'];
    const { status, json } = gate(args, { ...env, BROWSER_GATE_CLOSE_TIMEOUT_MS: '500' });
    assert.equal(status, 0, JSON.stringify(json));
    assert.equal(fs.readFileSync(marker, 'utf8'), 'killed');
  });

  // R4-SCHEAVY-10: heavy.mjs shows the last 20 lines of a failure and cuts each at 400 characters
  fullTest('many long failures and page errors: short lines before the JSON summary, whole when run under heavy.mjs', () => {
    const env = fakePlaywright(path.join(testDir, 'core-many'), emit => { for (let at = 1; at <= 8; at++) emit(`page error ${at}\n${'p'.repeat(300)}`); });
    const run = 'Array.from({ length: 14 }, (_, at) => ({ name: "test " + (at + 1) + " " + "n".repeat(300), pass: at > 12, detail: "line one\\nline two " + "d".repeat(300) }))';
    const args = ['--url', 'about:blank', '--ready', 'true', '--run', run];
    const { status, json, failures, pageErrors, lines } = gate(args, env);
    assert.equal(status, FAILED_EXIT_CODE);
    assert.deepEqual([json.ok, json.total, json.pass, json.failureCount, json.pageErrorCount], [false, 14, 1, 13, 8]);
    assert.deepEqual(failures.map(failure => failure.match(/^test \d+/)[0]), Array.from({ length: 10 }, (_, at) => `test ${at + 1}`));
    assert.match(failures[0], /: line one line two d+\.\.\.$/);
    assert.equal(pageErrors.length, 5);
    assert.deepEqual(lines.filter(line => line.startsWith('... ')), ['... and 3 more (page error)', '... and 3 more (failed)']);
    assert.ok(lines.length < 20 && lines.every(line => line.length < 400), lines.join('\n'));
    const configDir = path.join(testDir, 'config');
    fs.mkdirSync(configDir, { recursive: true });
    const processList = path.join(testDir, 'no-processes.json');
    fs.writeFileSync(processList, '[]');
    const heavy = spawnSync(process.execPath, [path.join(target.treeDir, 'scripts', 'heavy.mjs'), '--', process.execPath, SCRIPT, ...args], {
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, [target.configDirEnv]: configDir, HEAVY_PROCESS_LIST_FILE: processList, HEAVY_CPU_LIMIT_PERCENT: '101', ...env },
    });
    assert.equal(heavy.status, FAILED_EXIT_CODE, heavy.stdout + heavy.stderr);
    for (const line of lines) assert.ok(heavy.stdout.includes(line), `missing: ${line}`);
    assert.equal(JSON.parse(heavy.stdout.trim().split(/\r?\n/).pop()).failureCount, 13);
  });

  // R4-G2SCHEAVY-04, R4-G2SCHEAVY-V1
  fullTest('--ready polls on while it throws, calls a function and waits for a promise; only a syntax error ends it at once', () => {
    const env = fakePlaywright(path.join(testDir, 'core-late'), () => { setTimeout(() => { globalThis.APP = { state: 'ready' }; }, 700); });
    const run = '[{ name: APP.state, pass: true }]';
    const ready = (expression, timeoutSeconds = '20') => gate(['--url', 'about:blank', '--ready', expression, '--run', run, '--timeout', timeoutSeconds], env);
    for (const expression of ["APP.state === 'ready'", "APP.state === 'ready'; ", '() => globalThis.APP', 'async () => Boolean(globalThis.APP)', 'APP // late']) {
      const { status, json } = ready(expression);
      assert.equal(status, 0, `${expression}: ${JSON.stringify(json)}`);
      assert.equal(json.pageErrorCount, 0);
    }
    for (const expression of ['() => false', 'async () => false', 'Promise.resolve(false)', 'new Promise(() => {})']) {
      const { status, json } = ready(expression, '1');
      assert.deepEqual([status, json.stage, json.error], [FAILED_EXIT_CODE, 'ready', 'ready timed out'], expression);
    }
    const throwing = ready('NEVER_SET.state', '1');
    assert.equal(throwing.json.stage, 'ready');
    assert.match(throwing.json.error, /^ready timed out \(last error: .*NEVER_SET is not defined/);
    const broken = ready('APP.state ===');
    assert.equal(broken.json.stage, 'ready');
    assert.doesNotMatch(broken.json.error, /timed out/);
  });

  // R4-SCHEAVY-12
  fullTest('a --summary function whose result has the wrong shape fails with stage summary and the expected shape', () => {
    const env = fakePlaywright(path.join(testDir, 'core-summary'));
    const summarize = summary => gate(['--url', 'about:blank', '--ready', 'true', '--run', '[1]', '--summary', summary], env);
    for (const summary of ['r => { r; }', 'r => ({ total: 1, passed: 1 })', 'r => ({ total: 1, pass: 1, failures: 0 })', 'async r => ({ total: 1, pass: 1 })']) {
      const { status, json } = summarize(summary);
      assert.deepEqual([status, json.stage], [FAILED_EXIT_CODE, 'summary'], summary);
      assert.match(json.error, /\{total, pass, failures/);
    }
    assert.equal(summarize('r => ({ total: 1, pass: 1 })').status, 0, 'failures may be missing');
  });

  fullTest('usage: missing --url is exit 2; an unusable PLAYWRIGHT_CORE_DIR is a clear error naming it', () => {
    const missing = gate(['--ready', 'true', '--run', '[]']);
    assert.equal(missing.status, USAGE_EXIT_CODE);
    const nowhere = path.join(testDir, 'no-such-playwright');
    const noPlaywright = gate(['--url', 'about:blank', '--ready', 'true', '--run', '[]'], { PLAYWRIGHT_CORE_DIR: nowhere });
    assert.equal(noPlaywright.status, FAILED_EXIT_CODE);
    assert.equal(noPlaywright.json.stage, 'playwright');
    assert.ok(noPlaywright.json.error.includes(nowhere));
  });

  // Z7-05
  fullTest('PLAYWRIGHT_CORE (the name the Playwright skills use) is used alone, like PLAYWRIGHT_CORE_DIR', () => {
    const nowhere = path.join(testDir, 'no-such-core');
    const run = gate(['--url', 'about:blank', '--ready', 'true', '--run', '[]'], { PLAYWRIGHT_CORE_DIR: '', PLAYWRIGHT_CORE: nowhere });
    assert.equal(run.status, FAILED_EXIT_CODE);
    assert.equal(run.json.stage, 'playwright');
    assert.ok(run.json.error.includes(`PLAYWRIGHT_CORE ${nowhere}`), run.json.error);
  });

  // R234-11
  fullTest('a usable playwright-core in the current folder is taken without asking npm for the global root', () => {
    const projectDir = path.join(testDir, 'project');
    const coreDir = path.join(projectDir, 'node_modules', 'playwright-core');
    fs.mkdirSync(coreDir, { recursive: true });
    fs.writeFileSync(path.join(coreDir, 'package.json'), JSON.stringify({ name: 'playwright-core', version: '1.0.0', main: 'index.js' }));
    fs.writeFileSync(path.join(coreDir, 'index.js'), 'exports.chromium = { launchServer: async () => { throw new Error("fake launch"); } };\n');
    fs.writeFileSync(path.join(coreDir, 'browsers.json'), JSON.stringify({ browsers: [{ name: 'chromium-headless-shell', revision: '1' }] }));
    const browsers = path.join(testDir, 'project-browsers');
    fs.mkdirSync(path.join(browsers, 'chromium_headless_shell-1'), { recursive: true });
    // a fake npm first on PATH leaves a marker when it is run
    const fakeBin = path.join(testDir, 'fake-npm-bin');
    const marker = path.join(testDir, 'npm-was-run.txt');
    fs.mkdirSync(fakeBin, { recursive: true });
    fs.writeFileSync(path.join(fakeBin, 'npm.cmd'), `@echo off\r\necho x> "${marker}"\r\necho ${path.join(testDir, 'no-global-root')}\r\n`);
    fs.writeFileSync(path.join(fakeBin, 'npm'), `#!/bin/sh\necho x > "${marker}"\necho "${path.join(testDir, 'no-global-root')}"\n`);
    fs.chmodSync(path.join(fakeBin, 'npm'), 0o755);
    const run = spawnSync(process.execPath, [SCRIPT, '--url', 'about:blank', '--ready', 'true', '--run', '[]'], {
      cwd: projectDir,
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, PLAYWRIGHT_CORE_DIR: '', PLAYWRIGHT_CORE: '', PLAYWRIGHT_BROWSERS_PATH: browsers, PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` },
    });
    const json = JSON.parse(run.stdout.trim().split(/\r?\n/).filter(Boolean).pop());
    assert.notEqual(json.stage, 'playwright', run.stdout + run.stderr);
    assert.match(json.error, /fake launch/);
    assert.equal(fs.existsSync(marker), false, 'npm root -g ran although the current folder had a usable copy');
  });

  // R4-SCHEAVY-11: npm install -g puts playwright-core below the package that needs it
  fullTest('a global playwright or @playwright/test, a relative PLAYWRIGHT_CORE and PLAYWRIGHT_BROWSERS_PATH=0 are found', () => {
    const emptyDir = path.join(testDir, 'empty-project');
    const fakeBin = path.join(testDir, 'fake-global-bin');
    for (const dir of [emptyDir, fakeBin]) fs.mkdirSync(dir, { recursive: true });
    const run = env => {
      const result = spawnSync(process.execPath, [SCRIPT, '--url', 'about:blank', '--ready', 'true', '--run', '[{ name: "a", pass: true }]'], {
        cwd: emptyDir,
        encoding: 'utf8',
        timeout: RUN_TIMEOUT_MS,
        env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, PLAYWRIGHT_CORE_DIR: '', PLAYWRIGHT_CORE: '', PLAYWRIGHT_BROWSERS_PATH: '0', ...env },
      });
      assert.equal(result.status, 0, result.stdout + result.stderr);
    };
    for (const owner of ['playwright', '@playwright/test']) {
      const globalRoot = path.join(testDir, `global-${path.basename(owner)}`);
      fakePlaywright(path.join(globalRoot, owner, 'node_modules', 'playwright-core'));
      fs.writeFileSync(path.join(fakeBin, 'npm.cmd'), `@echo off\r\necho ${globalRoot}\r\n`);
      fs.writeFileSync(path.join(fakeBin, 'npm'), `#!/bin/sh\necho "${globalRoot}"\n`, { mode: 0o755 });
      run({ PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` });
    }
    fakePlaywright(path.join(testDir, 'core-relative'));
    run({ PLAYWRIGHT_CORE: path.join('..', 'core-relative') });
  });

  // A linked global package (a linked npm prefix, as in a cloud container): its playwright-core lies beside the real folder.
  fullTest('a global playwright or @playwright/test that is a link is found through its real folder', () => {
    const emptyDir = path.join(testDir, 'empty-linked-project');
    const fakeBin = path.join(testDir, 'fake-linked-bin');
    const home = path.join(testDir, 'linked-home');
    for (const dir of [emptyDir, fakeBin, home]) fs.mkdirSync(dir, { recursive: true });
    for (const owner of ['playwright', '@playwright/test']) {
      const store = path.join(testDir, `store-${path.basename(owner)}`, 'node_modules');
      const globalRoot = path.join(testDir, `linked-${path.basename(owner)}`);
      fs.mkdirSync(path.join(store, owner), { recursive: true });
      fs.mkdirSync(path.dirname(path.join(globalRoot, owner)), { recursive: true });
      fs.symlinkSync(path.join(store, owner), path.join(globalRoot, owner), 'junction');
      fakePlaywright(path.join(store, 'playwright-core'));
      fs.writeFileSync(path.join(fakeBin, 'npm.cmd'), `@echo off\r\necho ${globalRoot}\r\n`);
      fs.writeFileSync(path.join(fakeBin, 'npm'), `#!/bin/sh\necho "${globalRoot}"\n`, { mode: 0o755 });
      const result = spawnSync(process.execPath, [SCRIPT, '--url', 'about:blank', '--ready', 'true', '--run', '[{ name: "a", pass: true }]'], {
        cwd: emptyDir,
        encoding: 'utf8',
        timeout: RUN_TIMEOUT_MS,
        env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, npm_config_cache: '', PLAYWRIGHT_CORE_DIR: '', PLAYWRIGHT_CORE: '', PLAYWRIGHT_BROWSERS_PATH: '0', PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` },
      });
      assert.equal(result.status, 0, `${owner}: ${result.stdout}${result.stderr}`);
    }
  });

  fullTest('the npx cache is read where npm_config_cache says it is', () => {
    const emptyDir = path.join(testDir, 'empty-cache-project');
    const fakeBin = path.join(testDir, 'fake-cache-bin');
    const home = path.join(testDir, 'cache-home');
    for (const dir of [emptyDir, fakeBin, home]) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(fakeBin, 'npm.cmd'), `@echo off\r\necho ${path.join(testDir, 'no-global-root')}\r\n`);
    fs.writeFileSync(path.join(fakeBin, 'npm'), `#!/bin/sh\necho "${path.join(testDir, 'no-global-root')}"\n`, { mode: 0o755 });
    const cache = path.join(testDir, 'moved-cache');
    fakePlaywright(path.join(cache, '_npx', 'abc', 'node_modules', 'playwright-core'));
    const result = spawnSync(process.execPath, [SCRIPT, '--url', 'about:blank', '--ready', 'true', '--run', '[{ name: "a", pass: true }]'], {
      cwd: emptyDir,
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { ...process.env, TEMP: scriptTemp, TMP: scriptTemp, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, npm_config_cache: cache, PLAYWRIGHT_CORE_DIR: '', PLAYWRIGHT_CORE: '', PLAYWRIGHT_BROWSERS_PATH: '0', PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` },
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  fullTest('without PLAYWRIGHT_BROWSERS_PATH the browsers are looked for where Playwright puts them on this system', () => {
    const home = path.join(testDir, 'browsers-home');
    const usual = { win32: ['AppData', 'Local'], darwin: ['Library', 'Caches'] }[process.platform] ?? ['.cache'];
    const env = {
      ...fakePlaywright(path.join(testDir, 'core-usual')), PLAYWRIGHT_BROWSERS_PATH: '', XDG_CACHE_HOME: '',
      HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    };
    const args = ['--url', 'about:blank', '--ready', 'true', '--run', '[{ name: "a", pass: true }]'];
    fs.mkdirSync(path.join(home, ...usual, 'ms-playwright', 'chromium_headless_shell-1'), { recursive: true });
    const found = gate(args, env);
    assert.equal(found.status, 0, JSON.stringify(found.json));
    if (process.platform !== 'linux') return;
    const xdg = path.join(testDir, 'xdg-cache');
    fs.mkdirSync(path.join(xdg, 'ms-playwright', 'chromium_headless_shell-1'), { recursive: true });
    const moved = gate(args, { ...env, HOME: path.join(testDir, 'no-home'), XDG_CACHE_HOME: xdg });
    assert.equal(moved.status, 0, JSON.stringify(moved.json));
  });

  fullTest('a Playwright copy whose Chromium revision is installed only as full chromium (no headless shell) is not usable', () => {
    const fakeCore = path.join(testDir, 'fake-core');
    fs.mkdirSync(fakeCore, { recursive: true });
    fs.writeFileSync(path.join(fakeCore, 'browsers.json'), JSON.stringify({ browsers: [
      { name: 'chromium', revision: '1' }, { name: 'chromium-headless-shell', revision: '1' },
    ] }));
    const fakeBrowsers = path.join(testDir, 'fake-browsers');
    fs.mkdirSync(path.join(fakeBrowsers, 'chromium-1'), { recursive: true });
    const { status, json } = gate(['--url', 'about:blank', '--ready', 'true', '--run', '[]'],
      { PLAYWRIGHT_CORE_DIR: fakeCore, PLAYWRIGHT_BROWSERS_PATH: fakeBrowsers });
    assert.equal(status, FAILED_EXIT_CODE);
    assert.equal(json.stage, 'playwright');
    assert.match(json.error, /no matching Chromium/);
  });

  browserTest('TEMP that already ends in browser-profiles is used as it is, not nested again', () => {
    const profiles = path.join(testDir, 'own', 'browser-profiles');
    fs.mkdirSync(profiles, { recursive: true });
    const url = writePage('already.html', '<p>x</p>');
    const { status } = gate(['--url', url, '--ready', 'true', '--run', '[{"name":"a","pass":true}]'], { TEMP: profiles, TMP: profiles });
    assert.equal(status, 0);
    assert.equal(fs.existsSync(path.join(profiles, target.tempName)), false, 'no nested claude/browser-profiles folder');
    // Node's own compile cache may sit in TEMP; a browser profile folder is named playwright_*.
    assert.deepEqual(fs.readdirSync(profiles).filter(name => name.startsWith('playwright')), [], 'no profile folder left');
  });

  browserTest('no browser process and no profile folder is left after all runs above (also after the timeout and throw runs)', () => {
    assert.equal(browserProcessesLeft(), 0);
    const profiles = path.join(scriptTemp, target.tempName, 'browser-profiles');
    const leftovers = fs.existsSync(profiles) ? fs.readdirSync(profiles) : [];
    assert.deepEqual(leftovers, []);
    assert.ok(fs.existsSync(profiles), 'the script created <temp>/claude/browser-profiles');
  });
});
