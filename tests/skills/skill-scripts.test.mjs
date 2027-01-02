// Checks the helper scripts of the skills that can run without a browser or a network: the browser launch options
// (TEMP/TMP of the browser and, while it launches, of this process), the Chrome candidates, the sitemap reader, the
// page-compare (the comparison, and real pages), serve-static, wait-live, repo-fingerprint, contrast-scan and heading-outline (real pages), text_health.py,
// the programs tailor-cv relies on, where terminator-desktop's MCP server comes from, the domains in the evals, gdrive_tree.py's title sanitizing and listing,
// verdict.sh's 0-test failure and repeat_run.sh's stop of noise copies with their children, in a
// scratch folder. Tests that need python or a POSIX bash skip with a reason when it is missing.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, fullRunTest } from '../support/rendered-clients.mjs';

// ---- evals (they stay in the repo) ------------------------------------------------------------------------------------------------------

// The repo is public: an eval names a made-up site, never one of the owner's clients. Domains reserved for examples, and
// the public asset stores and documentation sites the evals are about.
const CORE_SKILLS_DIR = path.join(import.meta.dirname, '..', '..', 'core', 'skills');

test('the evals name only example domains and well-known public sites', () => {
  const allowed = /(^|\.)(example|example\.(com|org|net)|itch\.io|python\.org)$/;
  const domains = [];
  for (const skill of fs.readdirSync(CORE_SKILLS_DIR)) {
    const file = path.join(CORE_SKILLS_DIR, skill, 'evals', 'evals.json');
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const [domain] of text.matchAll(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|info|eu|io|gr|example)\b(?![\w-])/gi)) domains.push({ skill, domain });
  }
  assert.ok(domains.length, 'the evals were read');
  assert.deepEqual(domains.filter(({ domain }) => !allowed.test(domain.toLowerCase())), []);
});

describeEachClient(ALL_CLIENTS, target => {
  const claudeRenderTest = fullRunTest(target); // slow browser tests of scripts that are the same in every render
  const SKILLS_DIR = path.join(target.treeDir, 'skills');
  const SAFE_DEPLOY_SCRIPTS = path.join(SKILLS_DIR, 'visual-safe-deploy', 'scripts');
  const QUALITY_AUDIT_SCRIPTS = path.join(SKILLS_DIR, 'web-quality-audit', 'scripts');
  const TEXT_HEALTH = path.join(SKILLS_DIR, 'windows-agent-traps', 'scripts', 'text_health.py');
  const GDRIVE_TREE_DIR = path.join(SKILLS_DIR, 'licensed-asset-sourcing', 'scripts');
  const VERDICT = path.join(SKILLS_DIR, 'gate-and-ci-verdict', 'scripts', 'verdict.sh');
  const REPEAT_RUN = path.join(SKILLS_DIR, 'flake-triage', 'scripts', 'repeat_run.sh');
  const PAR_RUN = path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'par_run.sh').replaceAll('\\', '/');
  const RUN_TIMEOUT_MS = 60000;
  // The sleeper must start (bash, then node) and record its pid before this limit stops the run; the run always lasts
  // the whole limit, so it is sized for a cold, loaded PC (several seconds per process start), not for a desktop.
  const NOISE_TIMEOUT_SECONDS = 12;

  let scratchDir;
  let bashPath;
  let pythonPath;

  // Git Bash, never the WSL bash.exe that PATH may find first on Windows.
  function findBash() {
    if (process.platform !== 'win32') return 'bash';
    const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS }).stdout?.trim();
    if (!execPath) return null;
    const candidate = path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe');
    return fs.existsSync(candidate) ? candidate : null;
  }

  function findPython() {
    const candidates = ['python', 'python3'];
    return candidates.find((candidate) => spawnSync(candidate, ['-I', '-c', 'pass'], { timeout: RUN_TIMEOUT_MS }).status === 0);
  }

  function run(command, args, options = {}) {
    return spawnSync(command, args, { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, ...options });
  }

  function runPython(args, options = {}) {
    // -B: no .pyc files next to the repo's scripts when gdrive_tree.py is imported (-I ignores PYTHONDONTWRITEBYTECODE).
    return run(pythonPath, ['-I', '-B', '-X', 'utf8', ...args], options);
  }

  function makeFolder(name) {
    const folder = path.join(scratchDir, name);
    fs.mkdirSync(folder, { recursive: true });
    return folder;
  }

  function restoreVariable(name, value) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }

  before(() => {
    // One mkdtemp folder straight under the scratch base, so removing it leaves no empty parent behind.
    scratchDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'skill-scripts-'));
    bashPath = findBash();
    pythonPath = findPython();
  });

  after(() => {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  });

  // ---- browser launch options -------------------------------------------------------------------------------------

  for (const scriptsDir of [SAFE_DEPLOY_SCRIPTS, QUALITY_AUDIT_SCRIPTS]) {
    const skillName = path.basename(path.dirname(scriptsDir));

    test(`${skillName}: the browser gets TEMP and TMP in browser-profiles, this process keeps its own`, async () => {
      const { browserLaunchOptions } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      // os.tmpdir() reads TEMP/TMP at call time: point them at the scratch folder so the profiles folder the script
      // creates never lands in the real %TEMP%\<client>.
      const savedTemp = process.env.TEMP;
      const savedTmp = process.env.TMP;
      const scratchTemp = makeFolder(`temp-${skillName}`);
      process.env.TEMP = scratchTemp;
      process.env.TMP = scratchTemp;
      try {
        const options = browserLaunchOptions({ ...process.env, CHROME_PATH: 'fake-chrome', TEMP: 'C:/somewhere/else' });
        const expected = path.join(scratchTemp, target.tempName, 'browser-profiles');
        assert.equal(options.env.TEMP, expected);
        assert.equal(options.env.TMP, expected);
        assert.ok(fs.statSync(expected).isDirectory(), 'the profiles folder is created');
        assert.equal(process.env.TEMP, scratchTemp, 'the parent TEMP is unchanged');
      } finally {
        restoreVariable('TEMP', savedTemp);
        restoreVariable('TMP', savedTmp);
      }
    });
  }

  for (const scriptsDir of [SAFE_DEPLOY_SCRIPTS, QUALITY_AUDIT_SCRIPTS]) {
    const skillName = path.basename(path.dirname(scriptsDir));

    test(`${skillName}: while the browser launches this process uses the profiles folder as TEMP/TMP, then gets its own back`, async () => {
      const { withBrowserTemp } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      const savedTemp = process.env.TEMP;
      const savedTmp = process.env.TMP;
      const scratchTemp = makeFolder(`temp-launch-${skillName}`);
      process.env.TEMP = scratchTemp;
      process.env.TMP = scratchTemp;
      const expected = path.join(scratchTemp, target.tempName, 'browser-profiles');
      try {
        await withBrowserTemp(async () => {
          assert.equal(process.env.TEMP, expected);
          assert.equal(process.env.TMP, expected);
          assert.equal(os.tmpdir(), expected, 'a profile folder made now lands in browser-profiles');
        });
        assert.equal(process.env.TEMP, scratchTemp);
        assert.equal(process.env.TMP, scratchTemp);
        await assert.rejects(withBrowserTemp(async () => { throw new Error('launch failed'); }), /launch failed/);
        assert.equal(process.env.TEMP, scratchTemp, 'restored after an error too');
      } finally {
        restoreVariable('TEMP', savedTemp);
        restoreVariable('TMP', savedTmp);
      }
    });

    test(`${skillName}: Chrome and Edge are looked for under the ProgramFiles of this Windows first, the C: folders last`, async () => {
      const { chromeCandidates } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      const candidates = chromeCandidates({ ProgramFiles: 'D:/Program Files', 'ProgramFiles(x86)': 'D:/Program Files (x86)', LOCALAPPDATA: 'D:/Users/me/AppData/Local' });
      const at = (...parts) => candidates.indexOf(path.join(...parts));
      assert.ok(at('D:/Program Files', 'Google/Chrome/Application/chrome.exe') >= 0, 'machine-wide Chrome on D:');
      assert.ok(at('D:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe') >= 0, 'Edge (x86) on D:');
      assert.ok(at('D:/Users/me/AppData/Local', 'Google/Chrome/Application/chrome.exe') >= 0, 'per-user Chrome');
      assert.ok(at('D:/Program Files', 'Google/Chrome/Application/chrome.exe') < at('C:/Program Files', 'Google/Chrome/Application/chrome.exe'), 'the C: fallback comes after');
      assert.ok(at('C:/Program Files', 'Microsoft/Edge/Application/msedge.exe') >= 0, 'the C: literals stay as a fallback');
    });

    test(`${skillName}: a sitemap index gives the pages of its child sitemaps, and an unreadable child fails`, async () => {
      const { sitemapPaths } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      const folder = makeFolder(`sitemaps-${skillName}`);
      const urlSet = (...paths) => `<urlset>${paths.map((page) => `<url><loc>https://live.example${page}</loc></url>`).join('')}</urlset>`;
      fs.writeFileSync(path.join(folder, 'sitemap-0.xml'), urlSet('/a', '/b'));
      fs.writeFileSync(path.join(folder, 'sitemap-1.xml'), urlSet('/b', '/el/c'));
      const index = path.join(folder, 'sitemap.xml');
      fs.writeFileSync(index, '<sitemapindex><sitemap><loc>https://live.example/sitemap-0.xml</loc></sitemap><sitemap><loc>https://live.example/sitemap-1.xml</loc></sitemap></sitemapindex>');
      assert.deepEqual(await sitemapPaths(index), ['/a', '/b', '/el/c']);
      assert.deepEqual(await sitemapPaths(index, '/el'), ['/el/c']);
      fs.mkdirSync(path.join(folder, 'sitemap'));
      fs.writeFileSync(path.join(folder, 'sitemap', '0.xml'), urlSet('/deep'));
      fs.writeFileSync(path.join(folder, 'nested-index.xml'), '<sitemapindex><sitemap><loc>https://live.example/sitemap/0.xml</loc></sitemap></sitemapindex>');
      assert.deepEqual(await sitemapPaths(path.join(folder, 'nested-index.xml')), ['/deep'], 'a child in a subfolder is read from there');
      fs.writeFileSync(path.join(folder, 'broken.xml'), '<sitemapindex><sitemap><loc>https://live.example/missing.xml</loc></sitemap></sitemapindex>');
      await assert.rejects(sitemapPaths(path.join(folder, 'broken.xml')), /file not found/);
      fs.writeFileSync(path.join(folder, 'plain.xml'), urlSet('/only'));
      assert.deepEqual(await sitemapPaths(path.join(folder, 'plain.xml')), ['/only'], 'a plain sitemap is unchanged');
    });

    test(`${skillName}: the child sitemaps of an index are read with the index's query, which passes an edge cache`, async () => {
      const { sitemapPaths } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      const asked = [];
      const server = http.createServer((request, response) => {
        asked.push(request.url);
        response.end(request.url.startsWith('/sitemap.xml') ? '<sitemapindex><sitemap><loc>https://live.example/child.xml</loc></sitemap></sitemapindex>' : '<urlset><url><loc>https://live.example/a</loc></url></urlset>');
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      try {
        assert.deepEqual(await sitemapPaths(`http://127.0.0.1:${server.address().port}/sitemap.xml?x=7`), ['/a']);
        assert.deepEqual(asked, ['/sitemap.xml?x=7', '/child.xml?x=7']);
      } finally {
        server.closeAllConnections();
        server.close();
      }
    });

    test(`${skillName}: --prefixes takes the pages of a section with or without a slash at the end`, async () => {
      const { sitemapPaths } = await import(pathToFileURL(path.join(scriptsDir, 'browser.mjs')).href);
      const file = path.join(makeFolder(`prefixes-${skillName}`), 'sitemap.xml');
      const pages = ['/', '/el/', '/el/a/', '/el/b/', '/en', '/en/a', '/elections/'];
      fs.writeFileSync(file, `<urlset>${pages.map((page) => `<url><loc>https://live.example${page}</loc></url>`).join('')}</urlset>`);
      const greek = ['/el/', '/el/a/', '/el/b/'];
      for (const [prefixes, expected] of [['/el', greek], ['/el/', greek], ['el//', greek], ['/el/,', greek], ['/el/, /en/', [...greek, '/en', '/en/a']], ['/', pages]]) {
        assert.deepEqual(await sitemapPaths(file, prefixes), expected, prefixes);
      }
      await assert.rejects(sitemapPaths(file, '/fr/'), /no <loc> pages under \/fr$/);
    });
  }

  claudeRenderTest('loadPlaywright finds a global playwright that is a link, and the npx cache that `npm config get cache` names', () => {
    const root = makeFolder('load-playwright');
    const bin = path.join(root, 'bin');
    const project = path.join(root, 'empty-project');
    const home = path.join(root, 'home');
    for (const dir of [bin, project, home]) fs.mkdirSync(dir, { recursive: true });
    const fakeCore = (folder, marker) => {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ name: 'playwright-core', version: '1.0.0', main: 'index.js' }));
      fs.writeFileSync(path.join(folder, 'index.js'), `exports.marker = ${JSON.stringify(marker)};\n`);
    };
    const globalRoot = path.join(root, 'global');
    const store = path.join(root, 'store', 'node_modules');
    fs.mkdirSync(path.join(store, 'playwright'), { recursive: true });
    fs.mkdirSync(globalRoot, { recursive: true });
    fs.symlinkSync(path.join(store, 'playwright'), path.join(globalRoot, 'playwright'), 'junction');
    fakeCore(path.join(store, 'playwright-core'), 'global');
    const cache = path.join(root, 'moved-cache');
    fakeCore(path.join(cache, '_npx', 'abc', 'node_modules', 'playwright-core'), 'configured cache');
    const load = (npmRoot, npmCache) => {
      fs.writeFileSync(path.join(bin, 'npm.cmd'), `@echo off\r\nif "%1"=="root" (echo ${npmRoot}) else (echo ${npmCache})\r\n`);
      fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\nif [ "$1" = root ]; then echo "${npmRoot}"; else echo "${npmCache}"; fi\n`, { mode: 0o755 });
      const code = `import(${JSON.stringify(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'browser.mjs')).href)}).then(m => console.log(m.loadPlaywright().marker))`;
      const result = run(process.execPath, ['-e', code], {
        cwd: project,
        env: { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, npm_config_cache: '', NPM_CONFIG_CACHE: '', PLAYWRIGHT_CORE: '', PATH: `${bin}${path.delimiter}${process.env.PATH}` },
      });
      return result.stdout.trim() || result.stderr;
    };
    assert.equal(load(globalRoot, path.join(root, 'no-cache')), 'global');
    assert.equal(load(path.join(root, 'no-global-root'), cache), 'configured cache');
  });

  claudeRenderTest('guardContext: a page\'s own script sends nothing but GET and loads no tracker, also with every host allowed', async (t) => {
    const { guardContext, loadPlaywright, withBrowserTemp } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'browser.mjs')).href);
    const seen = []; let html = '';
    const server = http.createServer((request, response) => {
      seen.push(`${request.method} ${request.headers.host.split(':')[0]}${request.url}`);
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(request.url === '/' ? html : 'ok');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    // The tracker and one other host name lead to the same server; the other one shows that the mapping works.
    html = `<!doctype html><iframe name="sink"></iframe><form method="post" action="/form" target="sink"></form>
      <img src="http://other.test:${port}/other.gif"><img src="http://demo.matomo.cloud:${port}/tracker.gif">
      <script>fetch("/fetch", { method: "POST", body: "x" }).catch(() => {}); navigator.sendBeacon("/beacon", "x"); document.forms[0].submit(); fetch("/done").catch(() => {});</script>`;
    const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP };
    process.env.TEMP = process.env.TMP = makeFolder('temp-guard');
    let browser;
    try {
      try {
        const { chromium } = loadPlaywright();
        browser = await withBrowserTemp((options) => chromium.launch({ ...options, args: ['--host-resolver-rules=MAP other.test 127.0.0.1,MAP demo.matomo.cloud 127.0.0.1'] }));
      } catch (error) {
        if (!noBrowserHere({ stderr: error.message })) throw error;
        return t.skip('no playwright-core or Chrome here');
      }
      const context = await browser.newContext();
      const base = `http://127.0.0.1:${port}`;
      await guardContext(context, base, ['*']);
      const page = await context.newPage();
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const requests = seen.filter((line) => !line.endsWith('/favicon.ico')).sort();
      assert.deepEqual(requests, ['GET 127.0.0.1/', 'GET 127.0.0.1/done', 'GET other.test/other.gif']);
    } finally {
      await browser?.close();
      for (const [name, value] of Object.entries(saved)) restoreVariable(name, value);
      server.closeAllConnections();
      server.close();
    }
  });

  test('both browser.mjs copies stay identical', () => {
    const safeDeploy = fs.readFileSync(path.join(SAFE_DEPLOY_SCRIPTS, 'browser.mjs'), 'utf8');
    const qualityAudit = fs.readFileSync(path.join(QUALITY_AUDIT_SCRIPTS, 'browser.mjs'), 'utf8');
    assert.equal(safeDeploy, qualityAudit);
  });

  test('every script that launches a browser closes it in a finally block', () => {
    const launchers = [];
    for (const scriptsDir of [SAFE_DEPLOY_SCRIPTS, QUALITY_AUDIT_SCRIPTS]) {
      for (const file of fs.readdirSync(scriptsDir)) {
        const text = fs.readFileSync(path.join(scriptsDir, file), 'utf8');
        if (file !== 'browser.mjs' && text.includes('await launchBrowser()')) launchers.push({ file, text });
      }
    }
    assert.ok(launchers.length >= 7, 'the launcher scripts were found');
    for (const { file, text } of launchers) {
      assert.match(text, /\} finally \{\r?\n\s+await browser\.close\(\);/, `${file} closes the browser in finally`);
    }
  });

  // ---- page-compare comparison ------------------------------------------------------------------------------------

  const row = (key, overrides = {}) => ({ key, visible: true, props: { color: 'rgb(0, 0, 0)' }, box: 'x0 y0 w100', ...overrides });
  const snapshot = (overrides = {}) => ({
    status: 200, title: 'Home', bodyBg: 'white', htmlBg: 'white', height: 1000, rootVariables: {},
    lines: ['One', 'Two', 'Three'], attributes: ['a:one||', 'a:two||'], rows: [row('p|One'), row('p|Two')], ...overrides,
  });

  test('page-compare: two different paths never share a cache or screenshot file name', async () => {
    const { safeName } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    assert.notEqual(safeName('/a-b'), safeName('/a/b'));
    assert.equal(safeName('/a/b'), safeName('/a/b'));
    assert.match(safeName('/'), /^_-[0-9a-f]{8}$/);
    assert.match(safeName(''), /^root-[0-9a-f]{8}$/);
  });

  test('page-compare: equal snapshots are identical', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    assert.equal(compare('/', 1280, snapshot(), snapshot()).identical, true);
  });

  test('page-compare: reordered, repeated or dropped text and attributes are differences', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const base = snapshot();
    const differing = [
      snapshot({ lines: ['Two', 'One', 'Three'] }),
      snapshot({ lines: ['One', 'Two', 'Three', 'Three'] }),
      snapshot({ lines: ['One', 'Two'] }),
      snapshot({ attributes: ['a:two||', 'a:one||'] }),
      snapshot({ attributes: ['a:one||', 'a:two||', 'a:two||'] }),
    ];
    for (const other of differing) assert.equal(compare('/', 1280, base, other).identical, false, JSON.stringify(other));
  });

  test('page-compare: a visible element with no partner on either side is a difference', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const withExtra = snapshot({ rows: [row('p|One'), row('p|Two'), row('p|Extra')] });
    assert.equal(compare('/', 1280, snapshot(), withExtra).identical, false, 'only on the local side');
    assert.equal(compare('/', 1280, withExtra, snapshot()).identical, false, 'only on the live side');
    const hiddenExtra = snapshot({ rows: [row('p|One'), row('p|Two'), row('p|Extra', { visible: false })] });
    assert.equal(compare('/', 1280, snapshot(), hiddenExtra).identical, true, 'a hidden extra element is not visible');
    // A box without own text has a row only while it is faded: opacity 1 on the other side gives none.
    const fadedExtra = snapshot({ rows: [row('p|One'), row('p|Two'), row('div|Box', { visible: false, faded: true })] });
    const gone = compare('/', 1280, snapshot(), fadedExtra);
    assert.equal(gone.identical, false, 'a box faded out on the local side only');
    assert.match(gone.unmatchedElements.join('\n'), /^only local: div\|Box#0 /);
    assert.equal(compare('/', 1280, fadedExtra, snapshot()).identical, false, 'a box faded out on the live side only');
  });

  test('page-compare: a changed y position is a layout difference, unless layout is off', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const moved = snapshot({ rows: [row('p|One'), row('p|Two', { box: 'x0 y40 w100' })] });
    assert.equal(compare('/', 1280, snapshot(), moved).identical, false);
    assert.equal(compare('/', 1280, snapshot(), moved, { layout: false }).identical, true);
  });

  test('page-compare: an element faded out on both sides still compares its styles, one hidden on both sides does not (R4-SKWEB-01)', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const hidden = (color, faded) => snapshot({ rows: [row('p|One', { visible: false, faded, props: { color } })] });
    assert.equal(compare('/', 1280, hidden('red', true), hidden('blue', true)).identical, false);
    assert.equal(compare('/', 1280, hidden('red', true), hidden('red', true)).identical, true);
    assert.equal(compare('/', 1280, hidden('red', false), hidden('blue', false)).identical, true);
  });

  test('page-compare: other bytes under the same picture name and a picture that fails on one side are differences, one never requested on one side is not (R4-SKWEB-01)', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const withImages = (images) => snapshot({ images });
    const changed = compare('/', 1280, withImages({ '/a.png': 'one' }), withImages({ '/a.png': 'two' }));
    assert.equal(changed.identical, false);
    assert.deepEqual(changed.imageDiffs, ['/a.png']);
    assert.equal(compare('/', 1280, withImages({ '/a.png': 'one' }), withImages({ '/a.png': 'two' }), { imageBytes: false }).identical, true);
    assert.equal(compare('/', 1280, withImages({ '/a.png': 'one', '/late.png': 'x' }), withImages({ '/a.png': 'one' })).identical, true);
    for (const options of [{}, { imageBytes: false }]) {
      assert.deepEqual(compare('/', 1280, withImages({ '/a.png': 'one' }), withImages({ '/a.png': 'failed' }), options).imageDiffs, ['/a.png'], JSON.stringify(options));
      assert.deepEqual(compare('/', 1280, withImages({ '/a.png': 'failed' }), withImages({ '/a.png': 'one' }), options).imageDiffs, ['/a.png'], JSON.stringify(options));
      assert.equal(compare('/', 1280, withImages({ '/a.png': 'failed' }), withImages({ '/a.png': 'failed' }), options).identical, true);
    }
  });

  test('page-compare: the reading before and the one after the held timers both count, and equal entries are listed once', async () => {
    const { compare } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const reading = (text) => snapshot({ lines: ['Head', text], rows: [row(`p|${text}|`, 'x0 y0 w100 h20')] });
    const page = (first, later) => ({ ...reading(first), ...(later && { later: reading(later) }) });
    assert.equal(compare('/', 800, page('a', 'b'), page('a', 'b')).identical, true);
    assert.equal(compare('/', 800, page('a'), page('a', 'a')).identical, true, 'one side without a held timer');
    const first = compare('/', 800, page('a', 'b'), page('x', 'b'));
    assert.deepEqual([first.identical, first.textOnlyLive, first.textOnlyLocal], [false, ['a'], ['x']]);
    const both = compare('/', 800, page('a', 'b'), page('x', 'x'));
    assert.deepEqual([both.identical, both.textOnlyLive, both.textOnlyLocal, both.unmatchedLiveVisible, both.unmatchedLocalVisible], [false, ['a', 'b'], ['x'], 2, 1]);
  });

  test('page-compare: a huge changed block is reported without building the full table', async () => {
    const { sequenceDiff } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    const before = Array.from({ length: 20000 }, (_, index) => `old ${index}`);
    const after = Array.from({ length: 20000 }, (_, index) => `new ${index}`);
    const started = Date.now();
    const result = sequenceDiff(before, after);
    assert.ok(Date.now() - started < 1000, 'finished within a second');
    assert.equal(result.onlyBefore.length, 20000);
    assert.equal(result.onlyAfter.length, 20000);
    assert.deepEqual(sequenceDiff(['a', 'b', 'c'], ['a', 'x', 'c']), { onlyBefore: ['b'], onlyAfter: ['x'] }, 'small pages still get the exact diff');
  });

  // ---- serve-static, wait-live, repo-fingerprint, contrast-scan ----------------------------------------------------

  function freePort() {
    return new Promise((resolve, reject) => {
      const probe = net.createServer();
      probe.on('error', reject);
      probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
    });
  }

  // Starts serve-static on a folder; stop() ends the server by its handle (its pid).
  async function startServeStatic(root, ...extra) {
    const port = await freePort();
    const child = spawn(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'serve-static.mjs'), '--root', root, '--port', String(port), ...extra], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('serve-static did not start')), RUN_TIMEOUT_MS);
      child.stdout.on('data', (chunk) => { if (String(chunk).includes('serving')) { clearTimeout(timer); resolve(); } });
      child.on('error', reject);
      child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`serve-static exited with ${code}`)); });
    });
    return { base: `http://127.0.0.1:${port}`, stop: () => { child.removeAllListeners('exit'); child.kill(); } };
  }

  test('serve-static sends module scripts, wasm, maps, pdf and fonts with their own content types', async () => {
    const root = makeFolder('static-types');
    const expected = { 'a.mjs': 'text/javascript', 'a.wasm': 'application/wasm', 'a.js.map': 'application/json', 'a.pdf': 'application/pdf', 'a.otf': 'font/otf', 'a.csv': 'text/csv; charset=utf-8', 'a.unknown': 'application/octet-stream' };
    for (const name of Object.keys(expected)) fs.writeFileSync(path.join(root, name), 'x');
    const server = await startServeStatic(root);
    try {
      for (const [name, type] of Object.entries(expected)) {
        const response = await fetch(`${server.base}/${name}`);
        assert.equal(response.headers.get('content-type'), type, name);
        await response.arrayBuffer();
      }
    } finally {
      server.stop();
    }
  });

  test('serve-static answers / with the index.html of its root, not with a file beside the root', async () => {
    const site = makeFolder('static-sibling');
    const root = makeFolder(path.join('static-sibling', 'out'));
    fs.writeFileSync(path.join(site, 'out.html'), 'outside');
    const server = await startServeStatic(root);
    const answerOf = async (address) => { const response = await fetch(server.base + address); return [response.status, await response.text()]; };
    try {
      assert.deepEqual(await answerOf('/'), [404, 'not found'], 'a root without an index.html');
      fs.writeFileSync(path.join(root, 'index.html'), 'inside');
      fs.writeFileSync(path.join(root, 'page.html'), 'page');
      assert.deepEqual(await answerOf('/'), [200, 'inside']);
      assert.deepEqual(await answerOf('/page'), [200, 'page']);
    } finally {
      server.stop();
    }
  });

  test('wait-live refuses an interval or timeout that is not a number of seconds, at once', () => {
    const WAIT_LIVE = path.join(SAFE_DEPLOY_SCRIPTS, 'wait-live.mjs');
    for (const extra of [['--interval', '20s'], ['--interval', 'abc'], ['--timeout', '15m'], ['--interval', '0'], ['--timeout', '-5']]) {
      const result = run(process.execPath, [WAIT_LIVE, '--url', 'http://127.0.0.1:9/version.json', '--expect', 'abcdef1', ...extra], { timeout: 20000 });
      assert.equal(result.status, 2, `${extra.join(' ')}: ${result.stdout}${result.stderr}`);
      assert.match(result.stderr, /positive numbers of seconds/);
    }
  });

  test('the visual-safe-deploy and web-quality-audit scripts stop at an option they do not have, and name it', () => {
    const scripts = {
      [SAFE_DEPLOY_SCRIPTS]: ['page-compare', 'serve-static', 'wait-live', 'repo-fingerprint'],
      [QUALITY_AUDIT_SCRIPTS]: ['contrast-scan', 'heading-outline', 'fonts-drawn', 'font-match', 'compare-sheet', 'preview-css'],
    };
    const runScript = (folder, script, ...args) => run(process.execPath, [path.join(folder, `${script}.mjs`), ...args], { timeout: 20000 });
    for (const [folder, names] of Object.entries(scripts)) for (const script of names) {
      const result = runScript(folder, script, '--no-such-option', '390');
      assert.equal(result.status, 2, `${script}: ${result.stdout}${result.stderr}`);
      assert.match(result.stderr, /unknown option --no-such-option\b.*--\w/, script);
    }
    // The name another script uses, a typing error, the = form, and a word that belongs to no option.
    const compareArguments = ['--live', 'http://127.0.0.1:9', '--local', 'http://127.0.0.1:9', '--out', path.join(scratchDir, 'unknown-option-out'), '--paths', '/a'];
    for (const [extra, named] of [[['--width', '390'], '--width'], [['--color-schema', 'dark'], '--color-schema'], [['--widths=390'], '--widths=390'], [['--no-layout', '--widths', '390', '1280'], '1280']]) {
      const result = runScript(SAFE_DEPLOY_SCRIPTS, 'page-compare', ...compareArguments, ...extra);
      assert.equal(result.status, 2, `${extra.join(' ')}: ${result.stdout}${result.stderr}`);
      assert.ok(result.stderr.includes(`unknown option ${named} `), result.stderr);
    }
  });

  test('wait-live reads a plain-text or quoted SHA also when it looks like a number', async () => {
    const root = makeFolder('version-files');
    const files = { digits: ['1234567', '1234567'], exponent: ['12345e7\n', '12345e7'], quoted: ['"ABCDEF1"', 'abcdef1'], field: ['{"commitSha":"abcdef1234"}', 'abcdef1'] };
    for (const [name, [text]] of Object.entries({ ...files, 'other-field': ['{"sha":"abcdef1"}'], nothing: ['null'] })) fs.writeFileSync(path.join(root, name), text);
    const server = await startServeStatic(root);
    const waitFor = (name, sha) => run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'wait-live.mjs'), '--url', `${server.base}/${name}`, '--expect', sha, '--interval', '1', '--timeout', '0.5']);
    try {
      for (const [name, [, sha]] of Object.entries(files)) {
        const result = waitFor(name, sha);
        assert.equal(result.status, 0, `${name}: ${result.stdout}${result.stderr}`);
      }
      assert.match(waitFor('digits', '7654321').stdout, /^timeout: live still 1234567$/m);
      assert.match(waitFor('other-field', 'abcdef1').stdout, /^timeout: live still no field commitsha$/m);
      assert.match(waitFor('nothing', 'abcdef1').stdout, /^timeout: live still null$/m);
    } finally {
      server.stop();
    }
  });

  test('repo-fingerprint --repo . names its files after the folder, not "."', () => {
    const repo = makeFolder('fingerprint-repo');
    const gitIn = (...args) => run('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: repo });
    assert.equal(gitIn('init', '-q').status, 0);
    fs.writeFileSync(path.join(repo, 'file.txt'), 'x\n');
    assert.equal(gitIn('add', 'file.txt').status, 0);
    assert.equal(gitIn('commit', '-q', '-m', 'one').status, 0);
    const out = path.join(scratchDir, 'fingerprint-out');
    const result = run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'repo-fingerprint.mjs'), '--repo', '.', '--out', out], { cwd: repo });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(fs.readdirSync(out).sort(), ['fingerprint-repo-git.txt', 'fingerprint-repo-sha256.txt']);
  });

  test('contrast-scan measures text at its opacity, scrolls first, and counts hidden text', async (t) => {
    const root = makeFolder('contrast-site');
    fs.writeFileSync(path.join(root, 'index.html'), [
      '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">',
      '<p style="color:#acacac">Solid grey of the same paint</p>',
      '<p id="faded" style="opacity:.5;color:#595959">Faded paragraph</p>',
      '<div style="height:3000px"></div>',
      '<p id="reveal" style="opacity:0;color:#cccccc">Revealed on scroll</p>',
      '<p style="display:none">Hidden menu text</p>',
      '<div style="opacity:0"><p style="color:#000">Inactive slide</p></div>',
      '<p id="group" style="opacity:.5;background:#808080;color:#000;font-size:30px;margin:0">Faded group</p>',
      '<script>addEventListener("scroll", () => { document.getElementById("reveal").style.opacity = 1; });</script>',
    ].join('\n'));
    const server = await startServeStatic(root);
    try {
      const result = run(process.execPath, [path.join(QUALITY_AUDIT_SCRIPTS, 'contrast-scan.mjs'), '--base', server.base, '--paths', '/index.html', '--widths', '800'], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });
      if (/playwright-core not found|no Chrome\/Edge found/.test(result.stderr)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /#acacac on #ffffff/, 'the faded #595959 is measured as #acacac, not at full strength');
      assert.match(result.stdout, /^#acacac on #ffffff .*  css rgb\(89, 89, 89\)  opacity 0\.5  "Faded paragraph"/m, 'faded text says so, for --pair cannot give its new colour');
      assert.match(result.stdout, /^#acacac on #ffffff .*  css rgb\(172, 172, 172\)  "Solid grey of the same paint"/m, 'solid text of the same paint has a line of its own');
      assert.match(result.stdout, /#cccccc on #ffffff/, 'the text revealed by scrolling is measured');
      assert.match(result.stdout, /hidden or zero-size text \(not judged\) 2;/, 'display:none text and text inside an opacity:0 ancestor');
      assert.doesNotMatch(result.stdout, / 1:1 /, 'no invented 1:1 failure for the inactive slide');
      assert.match(result.stdout, /2\.1[67]:1 < WCAG AA 3:1 \(large text\)/, 'a faded element with its own background fades as one group');
    } finally {
      server.stop();
    }
  });

  const auditScript = (script, ...args) => run(process.execPath, [path.join(QUALITY_AUDIT_SCRIPTS, script), ...args], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });

  test('contrast-scan --pair gives the ratio on every background and the nearest colour of the same hue that passes on all, without a browser', () => {
    const pair = (...args) => auditScript('contrast-scan.mjs', '--pair', ...args);
    const output = (...args) => { const result = pair(...args); assert.equal(result.status, 0, result.stdout + result.stderr); return result.stdout.trim().split(/\r?\n/); };
    assert.deepEqual(output('777,fff', '--target', '7'), [
      '#777777 on #ffffff 4.48:1: target 7:1 fails',
      'nearest passing colour of the same hue: #595959 on #ffffff 7:1',
    ]);
    assert.match(output('#5a5a5a,#fff', '--target', '7')[0], /target 7:1 fails$/, 'one step lighter than the answer does not pass');
    assert.deepEqual(output('#595959,#fff'), ['#595959 on #ffffff 7:1: target 4.5:1 passes']);
    const both = output('#777,#fff,#eee', '--target', '7')[1];
    const ratios = [...both.matchAll(/ on #[0-9a-f]{6} ([\d.]+):1/g)].map(([, ratio]) => Number(ratio));
    assert.equal(ratios.length, 2, both);
    assert.ok(ratios.every((ratio) => ratio >= 7), both);
    const hueOf = (colour) => { const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)); const max = Math.max(r, g, b); const span = max - Math.min(r, g, b); return 60 * (max === r ? ((g - b) / span + 6) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4); };
    const blue = output('#6699ff,#ffffff')[1].match(/#[0-9a-f]{6}/)[0];
    assert.ok(Math.abs(hueOf(blue) - hueOf('#6699ff')) <= 2, `${blue} keeps the hue`);
    assert.equal(output('#777,#fff,#000', '--target', '7')[1], 'no colour of this hue reaches 7:1 on all of them: change a background or the hue');
    for (const wrong of [['#777'], ['red,#fff'], ['#777,#fff', '--target', 'high']]) {
      const result = pair(...wrong);
      assert.equal(result.status, 2, `${wrong.join(' ')}: ${result.stdout}${result.stderr}`);
    }
  });

  // No browser: the page list is read from the server before one is launched.
  test('the scans serve a built folder themselves with --local-root, and their process ends with the server', () => {
    const root = makeFolder('local-root-without-sitemap');
    for (const script of ['contrast-scan.mjs', 'heading-outline.mjs', 'fonts-drawn.mjs']) {
      const served = auditScript(script, '--local-root', root);
      assert.equal(served.status, 1, `${script}: ${served.stdout}${served.stderr}`);
      assert.match(served.stderr, /^FAIL: sitemap http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml: HTTP 404 \(nothing was checked/m, script);
      const missing = auditScript(script, '--local-root', path.join(root, 'no-such-folder'));
      assert.equal(missing.status, 1, `${script}: ${missing.stdout}${missing.stderr}`);
      assert.match(missing.stderr, /no-such-folder is not a folder \(nothing was checked\)/, script);
      const both = auditScript(script, '--local-root', root, '--base', 'http://127.0.0.1:9');
      assert.equal(both.status, 2, `${script}: ${both.stdout}${both.stderr}`);
    }
  });

  claudeRenderTest('contrast-scan, heading-outline, fonts-drawn and preview-css read a built folder with --local-root as they read a served one', async (t) => {
    const root = makeFolder('local-root-site');
    fs.writeFileSync(path.join(root, 'pale.html'), plainPage('<h1>Welcome</h1><main><p style="color:#ccc">A pale paragraph that is long enough to be the sample.</p></main>').replace('<!doctype html>', '<!doctype html><html lang="en">'));
    fs.writeFileSync(path.join(root, 'sitemap.xml'), '<urlset><url><loc>https://example.com/pale</loc></url></urlset>');
    const server = await startServeStatic(root);
    try {
      const served = auditScript('contrast-scan.mjs', '--base', server.base);
      if (noBrowserHere(served)) return t.skip('no playwright-core or Chrome here');
      const local = auditScript('contrast-scan.mjs', '--local-root', root);
      assert.equal(local.status, 0, local.stdout + local.stderr);
      assert.match(local.stdout, /#cccccc on #ffffff/);
      assert.equal(local.stdout, served.stdout);
      const headings = auditScript('heading-outline.mjs', '--local-root', root);
      assert.equal(headings.stdout.trim(), 'pages 1; checked 1; with heading problems 0', headings.stderr);
      const fonts = auditScript('fonts-drawn.mjs', '--local-root', root, '--url', '/pale');
      assert.equal(fonts.status, 0, fonts.stdout + fonts.stderr);
      assert.match(fonts.stdout, /^== http:\/\/127\.0\.0\.1:\d+\/pale$/m);
      const preview = auditScript('preview-css.mjs', '--local-root', root, '--url', '/pale', '--css', 'main p{color:#000 !important}', '--out', path.join(scratchDir, 'local-root-shots'));
      assert.equal(preview.status, 0, preview.stdout + preview.stderr);
      assert.match(preview.stdout, /after: .* #000000 /);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('compare-sheet shows a page below the first screen, down to --max-height', async (t) => {
    const root = makeFolder('sheet-site');
    fs.writeFileSync(path.join(root, 'long.html'), plainPage('<div style="height:900px;background:#c00"></div><div style="height:900px;background:#0c0"></div>'));
    const server = await startServeStatic(root);
    try {
      const sheetHeight = (...extra) => {
        const out = path.join(root, 'sheet.png');
        const result = auditScript('compare-sheet.mjs', '--item', `Now=${server.base}/long`, '--item', `Proposal=${server.base}/long`, '--out', out, ...extra);
        if (noBrowserHere(result)) return null;
        assert.equal(result.status, 0, result.stdout + result.stderr);
        return fs.readFileSync(out).readUInt32BE(20); // the height in the PNG header
      };
      const whole = sheetHeight();
      if (whole === null) return t.skip('no playwright-core or Chrome here');
      // Shown 520 px wide, a page of 1280 x 1800 is 731 px high and one screen of it 366 px.
      assert.ok(whole > 731 && whole < 900, `the sheet is ${whole} px high`);
      const cut = sheetHeight('--max-height', '1300');
      assert.ok(cut > 528 && cut < 700, `with --max-height 1300 the sheet is ${cut} px high`);
    } finally {
      server.stop();
    }
  });

  // heavy.mjs prints only the last 10 lines of a run that passes.
  claudeRenderTest('contrast-scan and font-match end with their summary, font-match with the three best fonts', async (t) => {
    const root = makeFolder('summary-site');
    fs.writeFileSync(path.join(root, 'pale.html'), plainPage(['#ddd', '#ccc', '#bbb'].map((colour) => `<p style="color:${colour}">Pale text</p>`).join('')));
    // Every family draws with one of two fonts of this PC; the picture is drawn with the first one.
    const families = Array.from({ length: 14 }, (_, index) => `Family ${index}`); const alike = ['Family 3', 'Family 7', 'Family 11'];
    const face = (family) => `@font-face{font-family:"${family}";font-weight:400;src:${alike.includes(family) ? 'local("Liberation Sans"),local("Arial")' : 'local("Liberation Serif"),local("Times New Roman")'}}`;
    fs.writeFileSync(path.join(root, 'fonts.css'), families.map(face).join('\n'));
    const picture = path.join(root, 'title.svg');
    fs.writeFileSync(picture, '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="200"><text x="20" y="130" font-size="120" font-family="Liberation Sans, Arial">Hamburg</text></svg>');
    const server = await startServeStatic(root);
    try {
      const lastLine = (result) => { assert.equal(result.status, 0, result.stdout + result.stderr); return result.stdout.trim().split(/\r?\n/).at(-1); };
      const scan = auditScript('contrast-scan.mjs', '--base', server.base, '--paths', '/pale', '--widths', '800');
      if (noBrowserHere(scan)) return t.skip('no playwright-core or Chrome here');
      assert.match(lastLine(scan), /^pages 1 .*colour pairs failing WCAG AA 3/);
      const match = auditScript('font-match.mjs', '--image', picture, '--lines', 'Hamburg', '--fonts', families.join(','), '--weights', '400', '--fonts-css', `${server.base}/fonts.css`);
      const best = lastLine(match);
      assert.match(best, /^scored 14\/14 families .*; best: Family (3|7|11) 400 \(\d\.\d{3}\), Family (3|7|11) 400 \(\d\.\d{3}\), Family (3|7|11) 400 \(\d\.\d{3}\)$/);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('contrast-scan says how many colour pairs it does not show, and keeps the hardest to read in a cut list', async (t) => {
    const root = makeFolder('many-pairs-site');
    // 44 greys in two places each, and one nearly white text in one place: 45 failing pairs.
    const greys = Array.from({ length: 44 }, (_, index) => `#${(0xa0 + index).toString(16).repeat(3)}`);
    fs.writeFileSync(path.join(root, 'many.html'), plainPage([...greys, ...greys, '#fefefe'].map((colour) => `<p style="color:${colour}">Pale text</p>`).join('')));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('contrast-scan.mjs', '--base', server.base, '--paths', '/many', '--widths', '800');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const lines = result.stdout.trim().split(/\r?\n/);
      assert.equal(lines.filter((line) => / on #ffffff /.test(line)).length, 40, result.stdout);
      assert.match(result.stdout, /^#fefefe on #ffffff /m, 'the lowest ratio is shown, though only one place uses it');
      assert.match(lines.at(-2), /^\.\.\. and 5 more colour pairs not shown\b.*--json/, 'just before the summary, so that heavy.mjs shows it');
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('font-match names the families that did not load, and fails when it scored none', async (t) => {
    const root = makeFolder('missing-fonts');
    const face = (family, weight, source) => `@font-face{font-family:"${family}";font-weight:${weight};src:${source}}`;
    const drawn = 'local("Liberation Sans"),local("Arial")';
    fs.writeFileSync(path.join(root, 'fonts.css'), [face('Drawn', 400, drawn), face('Broken', 400, 'url(/missing.woff2)'), face('Half', 700, drawn), face('Half', 400, 'url(/missing.woff2)'), face('LatinOnly', 400, `${drawn};unicode-range:U+0000-00FF`)].join('\n'));
    const picture = path.join(root, 'title.svg');
    fs.writeFileSync(picture, '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="200"><text x="20" y="130" font-size="120" font-family="Liberation Sans, Arial">Hamburg</text></svg>');
    const server = await startServeStatic(root);
    try {
      const match = (fonts, css, lines = 'Hamburg') => auditScript('font-match.mjs', '--image', picture, '--lines', lines, '--fonts', fonts, '--weights', '400,700', '--fonts-css', css);
      const some = match('Drawn,Broken,Half,Mispelled', `${server.base}/fonts.css`);
      if (noBrowserHere(some)) return t.skip('no playwright-core or Chrome here');
      assert.equal(some.status, 0, some.stdout + some.stderr);
      assert.match(some.stdout, /^not loaded: Broken, Mispelled$/m, 'a family with one of its weights is not named');
      assert.match(some.stdout, /^scored 2\/4 families /m);
      const greek = match('Drawn,LatinOnly,Mispelled', `${server.base}/fonts.css`, 'ΟΔΟΣ'); // no character of it is in the range, so the browser asks for no file
      assert.equal(greek.status, 0, greek.stdout + greek.stderr);
      assert.match(greek.stdout, /^skipped, missing glyphs for the text: LatinOnly 400$/m);
      assert.match(greek.stdout, /^not loaded: Mispelled$/m);
      const none = match('Lato,Inter', `http://127.0.0.1:${await freePort()}/css2`);
      assert.equal(none.status, 1, none.stdout + none.stderr);
      assert.match(none.stdout, /^not loaded: Lato, Inter$/m);
      assert.match(none.stdout, /^scored 0\/2 families /m);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('fonts-drawn prints an element once when two selectors match it, and goes on', async (t) => {
    const root = makeFolder('overlapping-selectors');
    fs.writeFileSync(path.join(root, 'one.html'), plainPage('<h1 class="title">Both</h1><p class="title">Second</p><p class="title">Third</p>'));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('fonts-drawn.mjs', '--url', `${server.base}/one`, '--url', `${server.base}/one.html`, '--selectors', 'h1,.title');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const samples = [...result.stdout.matchAll(/^(\S+) +"(.*?)"  css=.*  drawn=.+$/gm)].map(([, selector, text]) => `${selector} ${text}`);
      const page = ['h1 Both', '.title Second', '.title Third'];
      assert.deepEqual(samples, [...page, ...page], result.stdout);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('fonts-drawn --base reads every page at both widths and prints only the samples not drawn with a web font', async (t) => {
    const fontFile = ['/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', 'C:/Windows/Fonts/arial.ttf'].find((file) => fs.existsSync(file));
    if (!fontFile) return t.skip('no font file to serve here');
    const root = makeFolder('site-fonts');
    fs.copyFileSync(fontFile, path.join(root, 'web.ttf'));
    const style = '<style>@font-face{font-family:"Web";src:url(/web.ttf)}h1{font-family:"Web";font-weight:400}</style>';
    fs.writeFileSync(path.join(root, 'one.html'), plainPage(`${style}<h1>Welcome</h1><p>A paragraph that is long enough to be a real one, drawn with a font of this PC.</p>`));
    fs.writeFileSync(path.join(root, 'two.html'), plainPage(`${style}<h1>Contact</h1>`));
    fs.writeFileSync(path.join(root, 'sitemap.xml'), `<urlset>${['one', 'two'].map((name) => `<url><loc>https://example.com/${name}</loc></url>`).join('')}</urlset>`);
    const server = await startServeStatic(root);
    try {
      const drawn = (...args) => auditScript('fonts-drawn.mjs', '--base', server.base, '--selectors', 'h1,p', ...args);
      const result = drawn();
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const lines = result.stdout.trim().split(/\r?\n/);
      assert.equal(lines.length, 3, result.stdout);
      assert.match(lines[0], /^p +"A paragraph .*drawn=.*\(system\) .* 2 places, e\.g\. \/one@390$/);
      assert.match(lines[1], /^fonts drawn in 6 samples: /);
      assert.equal(lines[2], 'pages 2 × widths 390,1280; text samples checked 6; drawn with a system font or nothing 2');
      const all = drawn('--show-all', '--widths', '800');
      assert.equal(all.status, 0, all.stdout + all.stderr);
      assert.equal([...all.stdout.matchAll(/^(h1|p) +".*"  css=.*  drawn=/gm)].length, 3, all.stdout);
      const both = drawn('--url', `${server.base}/one`);
      assert.equal(both.status, 2, both.stdout + both.stderr);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('heading-outline reads each page at a phone and a desktop width, and names the width where they differ', async (t) => {
    const root = makeFolder('two-width-headings');
    fs.writeFileSync(path.join(root, 'mobile.html'), plainPage('<style>@media (max-width:600px){h1{display:none}}</style><h1>Clinic</h1>').replace('<!doctype html>', '<!doctype html><html lang="en">'));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('heading-outline.mjs', '--base', server.base, '--paths', '/mobile');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.deepEqual(result.stdout.trim().split(/\r?\n/), ['/mobile @390  PROBLEMS: 0 visible h1 (want 1)', 'pages 1; checked 1; with heading problems 1']);
      const desktop = auditScript('heading-outline.mjs', '--base', server.base, '--paths', '/mobile', '--widths', '1280');
      assert.deepEqual(desktop.stdout.trim().split(/\r?\n/), ['pages 1; checked 1; with heading problems 0']);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('preview-css applies its CSS on a page whose security policy forbids inline styles, and fails when it cannot', async (t) => {
    const root = makeFolder('strict-site');
    const text = '<main><p>A paragraph that is long enough to be the sample of the preview.</p></main>';
    fs.writeFileSync(path.join(root, 'strict.html'), plainPage(text).replace('<title>', '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'"><title>'));
    fs.writeFileSync(path.join(root, 'headless.html'), plainPage(`${text}<script>document.head.remove();</script>`)); // nowhere to put a style tag
    const server = await startServeStatic(root);
    try {
      const preview = (page, css) => auditScript('preview-css.mjs', '--url', `${server.base}/${page}`, '--css', css, '--out', path.join(root, 'shots'));
      const strict = preview('strict', 'main p{color:#f00}');
      if (noBrowserHere(strict)) return t.skip('no playwright-core or Chrome here');
      assert.equal(strict.status, 0, strict.stdout + strict.stderr);
      assert.match(strict.stdout, /after: .* #ff0000 /);
      assert.doesNotMatch(strict.stdout, /@import/);
      const imported = preview('strict', '@import url(https://fonts.example/a.css); main p{color:#f00}');
      assert.equal(imported.status, 0, imported.stdout + imported.stderr);
      assert.match(imported.stdout, /note: an @import in the CSS did not load/);
      assert.match(imported.stdout, /after: .* #ff0000 /, 'the rest of the CSS applies');
      const failed = preview('headless', 'main p{color:#f00}');
      assert.equal(failed.status, 1, failed.stdout + failed.stderr);
      assert.match(failed.stderr, /^FAIL: the CSS was not applied/m);
      assert.doesNotMatch(failed.stdout, /after:/);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('preview-css names the CSS of another host it did not load and fails, and --allow-hosts adds that host to the font hosts', async (t) => {
    const cdnRoot = makeFolder('preview-cdn');
    fs.writeFileSync(path.join(cdnRoot, 'pale.css'), 'main p{color:#ddd}');
    const cdn = await startServeStatic(cdnRoot);
    const root = makeFolder('preview-cdn-site');
    const links = [`${cdn.base.replace('127.0.0.1', 'localhost')}/pale.css`, 'https://fonts.googleapis.com/css2?family=Lato'];
    fs.writeFileSync(path.join(root, 'cdn.html'), plainPage(`${links.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}<main><p>A paragraph that is long enough to be the sample of the preview.</p></main>`));
    const server = await startServeStatic(root);
    try {
      const preview = (...args) => auditScript('preview-css.mjs', '--url', `${server.base}/cdn`, '--css', 'main p{font-weight:700}', '--out', path.join(root, 'shots'), ...args);
      const blind = preview();
      if (noBrowserHere(blind)) return t.skip('no playwright-core or Chrome here');
      const absent = preview('--focus', '.absent'); // the missing sheet can be why nothing matches
      assert.match(absent.stderr, /^no visible element matches \.absent$/m);
      for (const result of [blind, absent]) {
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(result.stdout, /^MISSING CSS .*--allow-hosts localhost$/m);
      }
      const seen = preview('--allow-hosts', 'localhost');
      assert.equal(seen.status, 0, seen.stdout + seen.stderr);
      assert.match(seen.stdout, /before: .* #dddddd /);
      assert.doesNotMatch(seen.stdout, /blocked|MISSING/, 'the font host stays allowed');
    } finally {
      server.stop();
      cdn.stop();
    }
  });

  claudeRenderTest('preview-css --find-variable lists the variables of the root element also inside grouping rules, nesting and @import, and counts the sheets of other hosts it cannot read', async (t) => {
    const cdnRoot = makeFolder('variables-cdn');
    fs.writeFileSync(path.join(cdnRoot, 'far.css'), ':root{--far:#777777}');
    const cdn = await startServeStatic(cdnRoot);
    const root = makeFolder('variables-site');
    fs.writeFileSync(path.join(root, 'imported.css'), ':root{--imported:#777777}');
    const styles = [
      '@import url("imported.css") layer(base);',
      ':root{--plain:#777777}',
      '@layer theme{:root,:host{--layered:#777777}}',
      '@media (prefers-color-scheme:dark){:root{--scheme:#777777}}',
      '@layer theme{@supports (color:red){@media (min-width:1px){html{--deep:#777777}}}}',
      'html{@media (min-width:1px){--nested:#777777}}',
      '.dark{--classed:#777777}',
      '@media (min-width:99999px){:root{--inactive:#777777}}',
      '.other{--other:#777777}',
      'main p{color:var(--plain)}',
    ].join('\n');
    const head = `<link rel="stylesheet" href="${cdn.base.replace('127.0.0.1', 'localhost')}/far.css"><style>${styles}</style>`;
    fs.writeFileSync(path.join(root, 'themed.html'), plainPage(`${head}<main><p>A paragraph that is long enough to be the sample of the preview.</p></main>`).replace('<!doctype html>', '<!doctype html><html class="dark">'));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('preview-css.mjs', '--url', `${server.base}/themed`, '--find-variable', '--color-scheme', 'dark', '--allow-hosts', 'localhost', '--out', path.join(root, 'shots'));
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const found = /variables with this colour: ([^(\r\n]*?)(?: \(could not read 1 stylesheet of other hosts\))?$/m.exec(result.stdout);
      assert.ok(found, result.stdout);
      assert.deepEqual(found[1].split(', ').sort(), ['--classed', '--deep', '--imported', '--layered', '--nested', '--plain', '--scheme']);
      assert.match(result.stdout, /\(could not read 1 stylesheet of other hosts\)$/m);
    } finally {
      server.stop();
      cdn.stop();
    }
  });

  claudeRenderTest('contrast-scan measures text that fades in on scroll when the fade has ended, by CSS or by script', async (t) => {
    const root = makeFolder('fading-site');
    fs.writeFileSync(path.join(root, 'index.html'), plainPage(`<style>.late{opacity:0;color:#000}#css{transition:opacity .8s}#pulse{animation:pulse 2s infinite}@keyframes pulse{50%{transform:scale(1.1)}}</style>
      <p id="pulse">Pulsing</p><div style="height:3000px"></div><p id="css" class="late">Faded in by CSS</p><p id="script" class="late">Faded in by script</p>
      <script>const seen = (id, show) => new IntersectionObserver((entries, observer) => { if (entries[0].isIntersecting) { observer.disconnect(); show(entries[0].target); } }).observe(document.getElementById(id));
      seen("css", (element) => { element.style.opacity = 1; });
      seen("script", (element) => { const start = performance.now(); const tick = () => { const part = Math.min(1, (performance.now() - start) / 900); element.style.opacity = part; if (part < 1) requestAnimationFrame(tick); }; tick(); });</script>`));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('contrast-scan.mjs', '--base', server.base, '--paths', '/index.html', '--widths', '800');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /text elements checked 3;.*colour pairs failing WCAG AA 0$/m);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('contrast-scan measures placeholders, field values, input buttons and selects, and leaves out what shows no text', async (t) => {
    const root = makeFolder('form-site');
    const pale = (colour) => `style="color:${colour};background:#fff"`;
    fs.writeFileSync(path.join(root, 'index.html'), plainPage(`<style>#hint::placeholder{color:#d1d1d1} #faded::placeholder{color:#000;opacity:.2} #area::placeholder{color:#d2d2d2} #floating::placeholder{color:transparent}</style><form>
      <input id="hint" placeholder="Your name"><input id="faded" placeholder="Your town"><textarea id="area" placeholder="Your message"></textarea>
      <input value="Filled in" ${pale('#d3d3d3')}><textarea ${pale('#d4d4d4')}>Typed text</textarea><input type="password" value="secret-value" ${pale('#d5d5d5')}>
      <input type="submit" value="Send" ${pale('#d6d6d6')}><input type="reset" ${pale('#d7d7d7')}><input type="date" ${pale('#dadada')}><button ${pale('#d8d8d8')}>Call</button>
      <select ${pale('#d9d9d9')}><option>First choice</option><option>Second choice</option></select>
      <input id="floating" placeholder="Label above">
      <input type="checkbox" ${pale('#e1e1e1')}><input type="color" value="#123456" ${pale('#e2e2e2')}><input type="hidden" value="x"><input value="" ${pale('#e3e3e3')}><input type="submit" value="" ${pale('#e7e7e7')}><input type="reset" value="" ${pale('#e8e8e8')}>
      <input value="Not active" disabled ${pale('#e4e4e4')}><button disabled ${pale('#e5e5e5')}>Not active</button><fieldset disabled><input type="submit" value="Not active" ${pale('#e6e6e6')}></fieldset></form>`));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('contrast-scan.mjs', '--base', server.base, '--paths', '/index.html', '--widths', '800');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const texts = Object.fromEntries([...result.stdout.matchAll(/^(#\w+) on #ffffff .*?  "(.*?)"  — 1 places/gm)].map(([, colour, text]) => [colour, text]));
      assert.deepEqual(texts, {
        '#d1d1d1': 'Your name', '#cccccc': 'Your town', '#d2d2d2': 'Your message', '#d3d3d3': 'Filled in', '#d4d4d4': 'Typed text', '#d5d5d5': '(password)',
        '#d6d6d6': 'Send', '#d7d7d7': 'Reset', '#d8d8d8': 'Call', '#d9d9d9': 'First choice', '#dadada': '(empty date)',
      });
      assert.match(result.stdout, /text elements checked 11;.*hidden or zero-size text \(not judged\) 1;/, 'the clear placeholder of a floating label is hidden text; options are part of their select');
      assert.match(result.stdout, /^#cccccc on #ffffff .*  opacity 0\.2  "Your town"/m, 'the opacity of a placeholder fades it too');
      assert.doesNotMatch(result.stdout, /secret-value/);
    } finally {
      server.stop();
    }
  });

  claudeRenderTest('heading-outline reads a heading by its label and picture texts, and calls it empty only without any', async (t) => {
    const root = makeFolder('heading-site');
    const picture = 'src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E" width="40" height="40"';
    const svg = (inner) => `<svg width="40" height="40">${inner}<rect width="40" height="40"/></svg>`;
    const pages = {
      alt: `<h1><img alt="Clinic" ${picture}></h1>`, label: `<h1 aria-label="Clinic"><img alt="" ${picture}></h1>`, 'label-inside': `<h1><a href="/" aria-label="Clinic">${svg('')}</a></h1>`,
      'labelled-by': `<h1 aria-labelledby="part-a part-b">${svg('')}</h1><p id="part-a">Clinic</p><p id="part-b">Springfield</p>`, 'svg-title': `<h1>${svg('<title>Clinic</title>')}</h1>`,
      'no-alt': `<h1><img alt="" ${picture}></h1>`, 'svg-style': `<h1>${svg('<style>rect{fill:red}</style>')}</h1>`,
      skips: `<h1><img alt="Clinic" ${picture}>Springfield</h1><h3><img alt="Opening hours" ${picture}></h3>`,
    };
    for (const [name, body] of Object.entries(pages)) fs.writeFileSync(path.join(root, `${name}.html`), plainPage(body).replace('<!doctype html>', '<!doctype html><html lang="en">'));
    const server = await startServeStatic(root);
    try {
      const result = auditScript('heading-outline.mjs', '--base', server.base, '--paths', Object.keys(pages).map((name) => `/${name}`).join(','), '--show-all');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.deepEqual(result.stdout.trim().split(/\r?\n/), [
        '/alt  ok', '   h1 Clinic', '/label  ok', '   h1 Clinic', '/label-inside  ok', '   h1 Clinic', '/labelled-by  ok', '   h1 Clinic Springfield', '/svg-title  ok', '   h1 Clinic',
        '/no-alt  PROBLEMS: empty h1', '   h1 ', '/svg-style  PROBLEMS: empty h1', '   h1 ',
        '/skips  PROBLEMS: skips h1 → h3 at "Opening hours"', '   h1 Clinic Springfield', '       h3 Opening hours',
        'pages 8; checked 8; with heading problems 3',
      ]);
    } finally {
      server.stop();
    }
  });

  // R4-SKWEB-01: each of these changes used to print "same"; the clean page holds what must not differ between two hosts.
  test('page-compare reports changed links, backgrounds, ::before, opacity, srcset, borders, heights, pictures and scroll-in text, and keeps an equal page equal', async (t) => {
    const picture = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${color}"/></svg>`;
    const page = (css, body) => `<!doctype html><meta charset="utf-8"><title>Page</title><style>body{margin:0;background:#fff}${css}</style><body>${body}`;
    const changedPage = (v) => page(
      `body{background-image:url(/${v.back}.svg)} #dot::before{content:"";display:block;width:9px;height:9px;background:${v.dot}} #edge{border-bottom:${v.edge}px solid #000} #late{opacity:0;transition:opacity .4s;color:${v.late}} #again{opacity:0;color:${v.late}}`,
      `<a href="${v.phone}">Call us</a><a href="https://${v.host}.example.com/x">Shop</a><form action="${v.form}"><input name="q"></form>
      <div id="dot"></div><div id="faded" style="opacity:${v.opacity}"><p>Faded text</p></div><p id="edge">Edge</p><p id="tall" style="height:${v.tall}px">Tall</p>
      <img alt="wide" width="40" height="40" src="/a.svg" srcset="/a.svg 1x, /${v.wide}.svg 2x"><img alt="same name" width="40" height="40" src="/swap.svg">
      <nav style="display:none"><a href="${v.menu}">Menu entry</a></nav><div style="height:3000px"></div><p id="late">Late text</p><p id="again">Again text</p>
      <script>const late = document.getElementById("late"), again = document.getElementById("again");
      new IntersectionObserver((entries) => { if (entries[0].isIntersecting) late.style.opacity = 1; }).observe(late);
      new IntersectionObserver((entries) => { again.style.opacity = entries[0].isIntersecting ? 1 : 0; }).observe(again);</script>`);
    // Counters that start when they come into view: a fast one, and one whose number stands still for longer than a settle check.
    const cleanPage = (base) => page('.count{width:200px} #menu::after{content:url(/a.svg)} #late{opacity:0;transition:opacity 5s} #pulse{animation:pulse 1.3s infinite} @keyframes pulse{50%{opacity:.2;transform:translateX(30px)}}',
      `<p id="pulse">Pulsing</p><a href="${base}/x">Absolute</a><a href="?page=2">Query</a><a href="#top">Top</a><a href="">Here</a><form action=""><input name="q"></form><div id="menu">Menu</div>
      <div style="height:3000px"></div><img alt="lazy" loading="lazy" width="40" height="40" src="${base}/a.svg"><img alt="logo" width="40" height="40" src="/logo.svg"><p id="late">Late text</p><p class="count" data-to="500">0</p><p class="count" data-to="3">0</p>
      <script>new IntersectionObserver((entries) => { if (entries[0].isIntersecting) entries[0].target.style.opacity = 1; }).observe(document.getElementById("late"));
      for (const count of document.querySelectorAll(".count")) new IntersectionObserver((entries, observer) => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect(); const start = performance.now();
        const tick = (now) => { const part = Math.min(1, Math.max(0, now - start) / 2000); count.textContent = Math.floor(count.dataset.to * part); if (part < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      }).observe(count);</script>`);
    // What a page must not lose: a box that fades out whole, the page itself, a picture that is missing, a blinking dot, a button text.
    const lostPage = (v) => page(
      `body{opacity:${v.page}} #gone{opacity:${v.box}} #flat{height:0;opacity:${v.box}} #photo{display:block;width:40px;height:40px} #dot{position:absolute;width:9px;height:9px;background:red;animation:blink 2s infinite} @keyframes blink{0%{opacity:0}10%,90%{opacity:1}}`,
      `<div id="gone"><p>Gone text</p></div><div id="flat"><p>Flat text</p></div><img id="photo" alt="" src="/only-live.svg"><input type="submit" value="${v.button}" style="width:200px">${v.dot}`);
    // Endless animations whose first keyframe looks the same on both sides: what they show later is a difference.
    const endlessPage = (v) => page(
      `i{display:block;height:90px;background:red} #blink{width:90px;animation:blink 2s infinite} @keyframes blink{0%{visibility:hidden}10%,90%{visibility:visible}}
      #grow{animation:grow 2s infinite} @keyframes grow{0%{width:0}10%,90%{width:90px}} #tint::before{content:"Tint";animation:tint ${v.speed}s infinite} @keyframes tint{0%{color:red}50%{color:${v.tint}}}`,
      `<p id="tint">Text</p>${v.boxes}`);
    // Equal on both sides although the page writes its own address into links, starts the next slide when a bar is full, and holds
    // lazy pictures that scrolling down never loads.
    const ownAddressPage = page('#bar{height:4px;background:#00f;animation:fill 30s linear} @keyframes fill{from{width:0}to{width:100%}} #row{width:300px;overflow-x:auto;white-space:nowrap} #row img{margin-right:4000px}',
      `<a id="share">Share</a><a id="icon" style="display:inline-block;width:20px;height:20px"></a><a id="next">Next</a><a id="same">Same</a><input id="copy" size="60"><video id="film"></video>
      <h2 id="slide">Slide 1</h2><div id="bar"></div><div id="row"><img alt="" width="40" height="40" src="/a.svg"><img alt="" width="40" height="40" loading="lazy" src="/b.svg"></div>
      <script>const find = (id) => document.getElementById(id);
      find("share").href = "https://share.example/?u=" + encodeURIComponent(location.href) + "&t=1";
      find("icon").href = "https://share.example/?v=" + encodeURIComponent(encodeURIComponent(location.href));
      const query = new URLSearchParams(location.search); find("same").setAttribute("href", "?" + query); query.set("page", 2); find("next").setAttribute("href", "?" + query);
      find("copy").value = location.href; find("film").src = URL.createObjectURL(new Blob(["x"]));
      let slide = 1; find("bar").addEventListener("animationend", (event) => { find("slide").textContent = "Slide " + ++slide; const bar = event.target; bar.style.animation = "none"; bar.offsetWidth; bar.style.animation = ""; });</script>`);
    const live = { back: 'a', dot: '#f00', edge: 1, late: '#111111', phone: 'tel:+301', host: 'one', form: '/send', opacity: 1, tall: 40, wide: 'a', menu: '/old' };
    const local = { back: 'b', dot: '#00f', edge: 6, late: '#222222', phone: 'tel:+302', host: 'two', form: '/post', opacity: 0.3, tall: 41, wide: 'b', menu: '/new' };
    const servers = [];
    try {
      for (const [name, values] of [['compare-live', live], ['compare-local', local]]) {
        const root = makeFolder(name);
        const server = await startServeStatic(root);
        servers.push(server);
        const endless = values === live ? { speed: 2, tint: 'blue', boxes: '' } : { speed: 3, tint: 'green', boxes: '<i id="blink"></i><i id="grow"></i>' };
        const lost = values === live ? { page: 1, box: 1, button: 'Send', dot: '' } : { page: 0.3, box: 0, button: 'Buy now', dot: '<i id="dot"></i>' };
        if (values === live) fs.writeFileSync(path.join(root, 'only-live.svg'), picture('red'));
        for (const [file, text] of Object.entries({ 'blinking.html': page('i{display:block;width:90px;height:90px;background:red;animation:blink 2s infinite} @keyframes blink{0%{opacity:0}10%,90%{opacity:1}}', values === live ? '' : '<i></i>'), 'endless.html': endlessPage(endless), 'logo.svg': picture('red').replace('><rect', values === live ? '>\n<rect' : '>\r\n<rect'), 'lost.html': lostPage(lost), 'own-address.html': ownAddressPage, 'changed.html': changedPage(values), 'clean.html': cleanPage(server.base), 'a.svg': picture('red'), 'b.svg': picture('blue'), 'swap.svg': picture(values === live ? 'red' : 'blue') })) fs.writeFileSync(path.join(root, file), text);
      }
      const out = path.join(scratchDir, 'compare-out');
      const compareWith = (pages, ...extra) => run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'page-compare.mjs'), '--live', servers[0].base, '--local', servers[1].base, '--out', out, '--paths', pages, '--widths', '800', ...extra], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });
      const result = compareWith('/clean,/changed,/lost,/own-address,/endless');
      if (/playwright-core not found|no Chrome\/Edge found/.test(result.stderr)) return t.skip('no playwright-core or Chrome here');
      const report = JSON.parse(fs.readFileSync(path.join(out, 'compare-light.json'), 'utf8'));
      assert.match(result.stdout, /^same\s+\/clean@800/m, JSON.stringify(report[0], null, 1) + result.stderr);
      assert.match(result.stdout, /^DIFF\s+\/changed@800/m);
      assert.equal(result.status, 1);
      const [, changed, lost, ownAddress, endless] = report;
      assert.equal(ownAddress.identical, true, JSON.stringify(ownAddress, null, 1));
      assert.notEqual(lost.background, 'same', 'a faded page');
      assert.deepEqual(lost.imageDiffs, ['/only-live.svg'], 'a picture missing in the build');
      assert.deepEqual(lost.attrOnlyLocal.filter((line) => !line.startsWith('animation:')), ['input-value:Buy now']);
      const lostElements = lost.unmatchedElements.join('\n');
      for (const expected of [/^only local: div\|\|Gone text/m, /^only local: div\|\|Flat text/m, /^only local: i\|\|#0 .*rgb\(255, 0, 0\)/m]) assert.match(lostElements, expected);
      const endlessLive = endless.attrOnlyLive.join('\n'); const endlessLocal = endless.attrOnlyLocal.join('\n');
      assert.match(endlessLive, /^animation:p\|Text::before 2000ms.* at 0\.5 .*color rgb\(0, 0, 255\)/m, 'a later keyframe');
      for (const expected of [/^animation:p\|Text::before 3000ms.* at 0\.5 .*color rgb\(0, 128, 0\)/m, /^animation:i\| 2000ms.*visibility visible/m, /^animation:i\| 2000ms.*width 90px/m]) assert.match(endlessLocal, expected);
      const onlyLive = changed.attrOnlyLive.join('\n');
      for (const link of ['tel:+301', 'https://one.example.com/x', '/send', '/old', '/a.svg 1x, /a.svg 2x']) assert.ok(onlyLive.includes(link), `${link} in ${onlyLive}`);
      assert.notEqual(changed.background, 'same', 'body background image');
      assert.deepEqual(changed.imageDiffs, ['/swap.svg'], 'another picture under the same name');
      const styles = changed.styleDiffs.join('\n');
      for (const expected of [/\[before\].*rgb\(255, 0, 0\).*-> .*rgb\(0, 0, 255\)/, /p\|Edge.*\[bB\] 1px.* -> 6px/, /p\|Late text.*\[color\] rgb\(17, 17, 17\)/, /p\|Again text.*\[color\] rgb\(17, 17, 17\)/]) assert.match(styles, expected);
      assert.match(changed.unmatchedElements.join('\n'), /^only local: div\|\|Faded text#0 .*"opacity":"0\.3"/, 'a plain box is compared once it is faded');
      assert.match(changed.layoutDiffs.join('\n'), /p\|Tall.* h40 -> .* h41/);
      const shots = path.join(scratchDir, 'compare-shots');
      assert.match(compareWith('/blinking', '--shots', shots, '--label', 'blinking').stdout, /^DIFF\s+\/blinking@800/m);
      const [after, before] = fs.readdirSync(shots).sort().map((file) => fs.readFileSync(path.join(shots, file)));
      assert.equal(before.equals(after), false, 'the pictures for the Owner show a box that blinks');
    } finally {
      for (const server of servers) server.stop();
    }
  });

  // Serves two sites (file name → text); compareSites(...options) runs page-compare on them
  // (a --live among the options takes the place of the first one).
  async function withTwoSites(name, sites, action) {
    const servers = []; const roots = {};
    try {
      for (const [side, files] of Object.entries(sites)) {
        const root = roots[side] = makeFolder(`${name}-${side}`);
        for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(root, file), text);
        servers.push(await startServeStatic(root));
      }
      const out = path.join(scratchDir, `${name}-out`);
      const compareSites = (...extra) => run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'page-compare.mjs'), ...(extra.includes('--live') ? [] : ['--live', servers[0].base]), '--local', servers[1].base, '--out', out, '--widths', '800', ...extra], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });
      await action({ servers, roots, out, compareSites });
    } finally {
      for (const server of servers) server.stop();
    }
  }
  const noBrowserHere = (result) => /playwright-core not found|no Chrome\/Edge found/.test(result.stderr);
  const plainPage = (body) => `<!doctype html><meta charset="utf-8"><title>Page</title><body style="margin:0;background:#fff">${body}`;

  claudeRenderTest('page-compare: a change of the language, the robots or canonical tag or the JSON-LD is a difference; build stamps and the order of head tags are not', async (t) => {
    const page = (head, lang = 'el') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Page</title>${head}</head><body style="margin:0;background:#fff"><p>Same text</p>`;
    const meta = (name, content) => `<meta name="${name}" content="${content}">`;
    const data = (value, space) => `<script type="application/ld+json">${JSON.stringify(value, null, space)}</script>`;
    const tags = (build, own) => [meta('robots', 'index,follow'), meta('description', 'About us'), `<link rel="canonical" href="${own}/a">`, `<meta property="og:url" content="${own}/a">`, data({ name: 'Clinic', url: `${own}/a` }, build === 'one' ? 0 : 2), meta('generator', `Engine ${build}`), meta('csrf-token', build), meta('build-time', build)];
    const sites = { live: {}, local: {} };
    await withTwoSites('head', sites, async ({ servers, roots, out, compareSites }) => {
      for (const [index, side] of ['live', 'local'].entries()) {
        const list = tags(index ? 'two' : 'one', servers[index].base);
        fs.writeFileSync(path.join(roots[side], 'clean.html'), page((index ? list.reverse() : list).join('')));
        fs.writeFileSync(path.join(roots[side], 'changed.html'), index ? page([meta('robots', 'noindex'), data({ name: 'Other' })].join(''), 'en') : page([meta('robots', 'index,follow'), '<link rel="canonical" href="/changed">', data({ name: 'Clinic' })].join('')));
      }
      const result = compareSites('--paths', '/clean,/changed');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      const [clean, changed] = JSON.parse(fs.readFileSync(path.join(out, 'compare-light.json'), 'utf8'));
      assert.equal(clean.identical, true, JSON.stringify(clean, null, 1) + result.stdout);
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.deepEqual(changed.attrOnlyLive, ['head:html lang=el dir=', 'head:ld+json {"name":"Clinic"}', 'head:link canonical  /changed', 'head:meta robots=index,follow']);
      assert.deepEqual(changed.attrOnlyLocal, ['head:html lang=en dir=', 'head:ld+json {"name":"Other"}', 'head:meta robots=noindex']);
    });
  });

  claudeRenderTest('page-compare --shot-paths takes fresh pictures of the named pages also when they are identical', async (t) => {
    const same = { 'same.html': plainPage('<p>Same text</p>'), 'other.html': plainPage('<p>Other text</p>') };
    await withTwoSites('shot-paths', { live: same, local: same }, async ({ compareSites }) => {
      const shots = path.join(scratchDir, 'shot-paths-shots');
      const result = compareSites('--paths', '/same,/other', '--shots', shots, '--shot-paths', '/same');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /^2\/2 identical/m);
      const files = fs.readdirSync(shots).sort();
      assert.equal(files.length, 2, files.join(', '));
      for (const [index, side] of ['after', 'before'].entries()) assert.match(files[index], new RegExp(`^_same-.*-${side}\\.png$`));
      // A page that is not compared, or no folder to save in, would leave the reader with old pictures or none.
      for (const [extra, message] of [[['--shots', shots, '--shot-paths', '/same,/typo'], /--shot-paths: \/typo is not one of the compared pages/], [['--shot-paths', '/same'], /--shot-paths needs --shots/]]) {
        const refused = compareSites('--paths', '/same,/other', ...extra);
        assert.equal(refused.status, 2, refused.stdout + refused.stderr);
        assert.match(refused.stderr, message);
      }
    });
  });

  claudeRenderTest('page-compare: a live page that no longer loads is not read from the older cache by the next run', async (t) => {
    const same = { 'gone.html': plainPage('<p>Same text</p>'), 'stays.html': plainPage('<p>Other text</p>') };
    await withTwoSites('gone-live', { live: same, local: same }, async ({ roots, compareSites }) => {
      const first = compareSites('--paths', '/gone,/stays', '--refresh-live');
      if (noBrowserHere(first)) return t.skip('no playwright-core or Chrome here');
      assert.equal(first.status, 0, first.stdout + first.stderr);
      fs.rmSync(path.join(roots.live, 'gone.html'));
      for (const extra of [['--refresh-live'], []]) {
        const result = compareSites('--paths', '/gone,/stays', ...extra);
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(result.stdout, /^NEW PAGE  \/gone@800 \(not live yet\)$/m);
        assert.match(result.stdout, /^1\/1 identical, 1 NEW PAGE/m);
      }
    });
  });

  claudeRenderTest('page-compare: a page only the build has is a NEW PAGE with its own picture, and a live error stays NOT LOADED', async (t) => {
    // The live site answers while page-compare runs, so it is spawned without blocking this process.
    const live = http.createServer((request, response) => {
      const { pathname } = new URL(request.url, 'http://local');
      const status = pathname === '/broken' ? 500 : pathname === '/new' ? 404 : 200;
      response.writeHead(status, { 'content-type': 'text/html' });
      response.end(plainPage(status === 200 ? '<p>Same text</p>' : '<p>Error</p>'));
    });
    await new Promise((resolve) => live.listen(0, '127.0.0.1', resolve));
    const root = makeFolder('new-page-local');
    for (const name of ['same', 'broken', 'new']) fs.writeFileSync(path.join(root, `${name}.html`), plainPage('<p>Same text</p>'));
    const local = await startServeStatic(root);
    try {
      const shots = path.join(scratchDir, 'new-page-shots');
      const child = spawn(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'page-compare.mjs'), '--live', `http://127.0.0.1:${live.address().port}`, '--local', local.base, '--out', path.join(scratchDir, 'new-page-out'), '--widths', '800', '--paths', '/same,/new,/broken', '--shots', shots], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir }, timeout: RUN_TIMEOUT_MS });
      let stdout = ''; let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      const status = await new Promise((resolve) => child.on('close', resolve));
      if (noBrowserHere({ stderr })) return t.skip('no playwright-core or Chrome here');
      assert.equal(status, 1, stdout + stderr);
      assert.match(stdout, /^NEW PAGE  \/new@800 \(not live yet\)$/m);
      assert.match(stdout, /^FAIL  \/broken@800  NOT LOADED: live=500/m);
      assert.match(stdout, /^1\/2 identical, 1 NOT LOADED \(not a pass\), 1 NEW PAGE \(not live yet; not a pass\) /m);
      assert.deepEqual(fs.readdirSync(shots).map((file) => file.replace(/-[0-9a-f]{8}-800-light/, '')), ['_new-after.png']);
    } finally {
      local.stop();
      live.closeAllConnections();
      live.close();
    }
  });

  claudeRenderTest('page-compare: a page of the live sitemap that the build no longer lists is named and fails', async (t) => {
    const pages = { 'a.html': plainPage('<p>Same text</p>'), 'b.html': plainPage('<p>Other text</p>') };
    const sitemap = (...paths) => `<urlset>${paths.map((page) => `<url><loc>https://live.example${page}</loc></url>`).join('')}</urlset>`;
    const sites = { live: { ...pages, 'sitemap.xml': sitemap('/a', '/b') }, local: { ...pages, 'sitemap.xml': sitemap('/a') } };
    await withTwoSites('only-live', sites, async ({ roots, compareSites }) => {
      const dropped = compareSites();
      if (noBrowserHere(dropped)) return t.skip('no playwright-core or Chrome here');
      for (const result of [dropped, compareSites('--sitemap', path.join(roots.local, 'sitemap.xml'))]) {
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(result.stdout, /^1\/1 identical, 1 only on the live site \(not a pass\) /m);
        assert.match(result.stdout, /^ONLY LIVE: \/b \(not in the build's sitemap\)$/m);
      }
      // a chosen list of pages is not held against the live site's
      const chosen = compareSites('--paths', '/a');
      assert.equal(chosen.status, 0, chosen.stdout + chosen.stderr);
      assert.doesNotMatch(chosen.stdout, /ONLY LIVE|live sitemap/);
      // a slash at the end is the same page
      fs.writeFileSync(path.join(roots.live, 'sitemap.xml'), sitemap('/a/'));
      const slash = compareSites();
      assert.equal(slash.status, 0, slash.stdout + slash.stderr);
      fs.rmSync(path.join(roots.live, 'sitemap.xml'));
      const unread = compareSites();
      assert.equal(unread.status, 0, unread.stdout + unread.stderr);
      assert.match(unread.stdout, /^live sitemap not read \(sitemap \S+: HTTP 404\): a page that only the live site has is not named$/m);
    });
  });

  claudeRenderTest('page-compare --local-root serves the build itself, compares as with serve-static, and ends', async (t) => {
    const sitemap = '<urlset><url><loc>https://live.example/</loc></url><url><loc>https://live.example/about</loc></url></urlset>';
    const built = (about) => ({ 'el.html': plainPage('<p>Home</p>'), 'about.html': plainPage(`<p>${about}</p>`), 'sitemap.xml': sitemap });
    const liveRoot = makeFolder('local-root-live'); const localRoot = makeFolder('local-root-build');
    for (const [root, about] of [[liveRoot, 'About'], [localRoot, 'About us']]) for (const [file, text] of Object.entries(built(about))) fs.writeFileSync(path.join(root, file), text);
    const servers = [await startServeStatic(liveRoot, '--root-redirect', '/el'), await startServeStatic(localRoot, '--root-redirect', '/el')];
    try {
      const compareWith = (args, env = {}) => run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'page-compare.mjs'), '--live', servers[0].base, '--out', path.join(scratchDir, 'local-root-out'), '--widths', '800', ...args], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir, ...env } });
      const pageLines = (result) => result.stdout.split(/\r?\n/).filter((line) => /^(same|DIFF|FAIL)  /.test(line));
      const own = compareWith(['--local-root', localRoot, '--root-redirect', '/el']);
      if (noBrowserHere(own)) return t.skip('no playwright-core or Chrome here');
      assert.equal(own.status, 1, own.stdout + own.stderr);
      assert.deepEqual(pageLines(own).map((line) => line.split('  ').slice(0, 2).join(' ')), ['same /@800', 'DIFF /about@800']);
      assert.deepEqual(pageLines(own), pageLines(compareWith(['--local', servers[1].base])));
      // A browser that does not start must not leave the server holding the process.
      const noStart = compareWith(['--local-root', localRoot, '--paths', '/about'], { CHROME_PATH: path.join(scratchDir, 'no-such-chrome') });
      assert.equal(noStart.status, 1, `${noStart.signal} ${noStart.stdout}${noStart.stderr}`);
      for (const [args, status, message] of [
        [['--local', servers[1].base, '--local-root', localRoot], 2, /give --local or --local-root, not both/],
        [['--local', servers[1].base, '--root-redirect', '/el'], 2, /--root-redirect needs --local-root/],
        [['--local-root', path.join(localRoot, 'none')], 1, /is not a folder \(nothing was checked\)/],
      ]) {
        const refused = compareWith(args);
        assert.equal(refused.status, status, refused.stdout + refused.stderr);
        assert.match(refused.stderr, message);
      }
    } finally {
      for (const server of servers) server.stop();
    }
  });

  claudeRenderTest('page-compare: a dark run keeps the pictures and the details of the light run', async (t) => {
    const themed = (dark) => ({ 'themed.html': plainPage(`<style>@media (prefers-color-scheme: dark){p{color:${dark}}}</style><p>Text</p><p style="font-size:${dark === 'red' ? 16 : 17}px">Size</p>`) });
    await withTwoSites('schemes', { live: themed('red'), local: themed('blue') }, async ({ out, compareSites }) => {
      const shots = path.join(scratchDir, 'schemes-shots');
      const light = compareSites('--paths', '/themed', '--shots', shots);
      if (noBrowserHere(light)) return t.skip('no playwright-core or Chrome here');
      assert.equal(light.status, 1, light.stdout + light.stderr);
      assert.equal(compareSites('--paths', '/themed', '--shots', shots, '--color-scheme', 'dark').status, 1);
      assert.deepEqual(fs.readdirSync(shots).sort().map((file) => file.replace(/^_themed-[0-9a-f]+-/, '')), ['800-dark-after.png', '800-dark-before.png', '800-light-after.png', '800-light-before.png']);
      const colourChanges = (scheme) => JSON.parse(fs.readFileSync(path.join(out, `compare-${scheme}.json`), 'utf8'))[0].styleDiffs.filter((line) => line.includes('[color]')).length;
      assert.deepEqual([colourChanges('light'), colourChanges('dark')], [0, 2], 'each file holds its own mode: both texts change colour in dark only');
    });
  });

  claudeRenderTest('page-compare: a page whose content cannot be read is NOT LOADED, never identical, and a picture that cannot be saved is named', async (t) => {
    const { safeName } = await import(pathToFileURL(path.join(SAFE_DEPLOY_SCRIPTS, 'compare.mjs')).href);
    // Fields with these names take the place of the form's own properties, which the reading uses.
    const unreadable = plainPage('<form><input name="childNodes"><input name="getAttribute"></form><p>Same text</p>');
    // Here such a form comes from a held timer, so only the second reading fails.
    const later = plainPage('<p>Same text</p><script>setTimeout(() => { document.body.insertAdjacentHTML("beforeend", \'<form><input name="childNodes"></form>\'); }, 3000);</script>');
    const pages = { 'form.html': unreadable, 'later.html': later, 'fine.html': plainPage('<p>Same text</p>') };
    await withTwoSites('unreadable', { live: pages, local: pages }, async ({ out, compareSites }) => {
      const shots = path.join(scratchDir, 'unreadable-shots');
      const blocked = path.join(shots, `${safeName('/fine')}-800-light-before.png`);
      fs.mkdirSync(blocked, { recursive: true }); // a folder of that name: the picture cannot be written
      const result = compareSites('--paths', '/form,/later,/fine', '--shots', shots, '--shot-paths', '/fine');
      if (noBrowserHere(result)) return t.skip('no playwright-core or Chrome here');
      assert.equal(result.status, 1, result.stdout + result.stderr);
      for (const page of ['form', 'later']) assert.match(result.stdout, new RegExp(`^FAIL  /${page}@800  NOT LOADED: live=content not read: .+ local=content not read: `, 'm'));
      assert.match(result.stdout, /^same  \/fine@800/m);
      assert.match(result.stdout, /^1\/3 identical, 2 NOT LOADED/m);
      assert.deepEqual(fs.readdirSync(path.join(out, 'livecache')), [`${safeName('/fine')}-800-light.json`], 'a reading that failed is not cached');
      const notes = result.stdout.split(/\r?\n/).filter((line) => line.startsWith('NO PICTURE'));
      assert.equal(notes.length, 1, result.stdout);
      assert.ok(notes[0].startsWith(`NO PICTURE ${blocked}: `), notes[0]);
    });
  });

  // The second host is "localhost", the first "127.0.0.1": two names of this PC, so two hosts for the browser, which also
  // knows every name under .localhost as this PC.
  claudeRenderTest('contrast-scan, heading-outline and page-compare name the CSS of another host they did not load, and load it with --allow-hosts', async (t) => {
    const secondHost = makeFolder('second-host');
    const files = { 'pale.css': 'p{color:#ddd} .second{display:none}', 'other.css': 'p{color:#abc;font-size:20px}', 'pale.html': plainPage('<link rel="stylesheet" href="/pale.css"><p>Pale text</p><a href="/next">Next</a><a id="share">Share</a><script>document.getElementById("share").href = "https://share.example/?u=" + encodeURIComponent(location.href);</script>') };
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(secondHost, file), text);
    const cdn = await startServeStatic(secondHost);
    const cdnBase = cdn.base.replace('127.0.0.1', 'localhost');
    fs.writeFileSync(path.join(secondHost, 'importing.css'), `@import url("${cdn.base.replace('127.0.0.1', 'import.localhost')}/pale.css");`);
    const styledBy = (href) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Page</title><link rel="stylesheet" href="${href}"><body style="margin:0;background:#fff"><h1>One</h1><h1 class="second">Two</h1><p>Text</p>`;
    // site.localhost answers with www.site.localhost, on one port, so the second name holds the whole first one.
    const redirectPort = await freePort();
    const redirectBase = `http://site.localhost:${redirectPort}`; const wwwBase = `http://www.site.localhost:${redirectPort}`;
    const wwwFiles = { '/pale': files['pale.html'], '/pale.css': files['pale.css'], '/absolute': styledBy(`${wwwBase}/pale.css`), '/twin': styledBy(`${redirectBase}/pale.css`) };
    const redirecting = spawn(process.execPath, ['-e', `const files = ${JSON.stringify(wwwFiles)};
      require('node:http').createServer((request, response) => {
        if (!request.headers.host.startsWith('www.')) { response.writeHead(302, { location: '${wwwBase}' + request.url }); return response.end(); }
        const { pathname } = new URL(request.url, '${wwwBase}');
        response.writeHead(files[pathname] ? 200 : 404, { 'content-type': pathname.endsWith('.css') ? 'text/css' : 'text/html' }); response.end(files[pathname]);
      }).listen(${redirectPort}, '127.0.0.1', () => console.log('ready'))`], { stdio: ['ignore', 'pipe', 'inherit'] });
    const site = (sheet) => ({ 'cdn.html': styledBy(`${cdnBase}/${sheet}`), 'import.html': styledBy(`${cdnBase}/importing.css`), 'fonts.html': styledBy('https://fonts.googleapis.com/css2?family=Lato'), 'absolute.html': wwwFiles['/absolute'], 'twin.html': wwwFiles['/twin'], 'pale.html': files['pale.html'], 'pale.css': files['pale.css'] });
    try {
      await new Promise((resolve) => { redirecting.stdout.once('data', resolve); });
      await withTwoSites('second-host-sites', { live: site('pale.css'), local: site('other.css') }, async ({ servers, compareSites }) => {
        const scan = (script, base, page, ...extra) => run(process.execPath, [path.join(QUALITY_AUDIT_SCRIPTS, script), '--base', base, '--paths', page, ...extra], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });
        const blind = scan('contrast-scan.mjs', servers[0].base, '/cdn');
        if (noBrowserHere(blind)) return t.skip('no playwright-core or Chrome here');
        const heading = scan('heading-outline.mjs', servers[0].base, '/cdn');
        const compared = compareSites('--paths', '/cdn');
        const fromCache = compareSites('--paths', '/cdn'); // the live side comes from the cache now
        for (const result of [blind, heading, compared, fromCache]) {
          assert.equal(result.status, 1, result.stdout + result.stderr);
          assert.match(result.stdout, /^blocked, other hosts: localhost [12] stylesheets?$/m);
          assert.match(result.stdout, /^MISSING CSS .*--allow-hosts localhost$/m);
        }
        const seen = scan('contrast-scan.mjs', servers[0].base, '/cdn', '--allow-hosts', 'localhost');
        assert.equal(seen.status, 0, seen.stdout + seen.stderr);
        assert.match(seen.stdout, /#dddddd on #ffffff/);
        assert.doesNotMatch(seen.stdout, /blocked|MISSING/);
        assert.match(scan('heading-outline.mjs', servers[0].base, '/cdn', '--allow-hosts', 'localhost').stdout, /with heading problems 0/, 'the CSS hides the second h1');
        assert.match(compareSites('--paths', '/cdn', '--allow-hosts', 'localhost').stdout, /^DIFF .*styles=[1-9]/m, 'a cached live page read without the CSS is not reused');

        // The CSS of an allowed host asks for a further host: the printed list keeps the first one.
        const importing = scan('contrast-scan.mjs', servers[0].base, '/import', '--allow-hosts', 'localhost');
        assert.equal(importing.status, 1, importing.stdout + importing.stderr);
        assert.match(importing.stdout, /^MISSING CSS .*--allow-hosts localhost,import\.localhost$/m);

        const fonts = scan('contrast-scan.mjs', servers[0].base, '/fonts');
        assert.equal(fonts.status, 0, 'a stylesheet that only loads fonts is named, not a failure');
        assert.match(fonts.stdout, /^blocked, other hosts: fonts\.googleapis\.com 1 stylesheet$/m);

        // https://example.com that answers with https://www.example.com: that host is the site.
        const redirected = scan('contrast-scan.mjs', redirectBase, '/pale');
        assert.equal(redirected.status, 0, redirected.stdout + redirected.stderr);
        assert.match(redirected.stdout, /#dddddd on #ffffff/);
        const sameSite = compareSites('--live', redirectBase, '--paths', '/pale');
        assert.equal(sameSite.status, 0, sameSite.stdout + sameSite.stderr);

        // A build whose pages link the CSS by the live address would be read with the old CSS of the live site, so a changed
        // stylesheet would pass. Also by the address that redirects to the live one, and whatever --allow-hosts says.
        for (const [liveBase, page, ...extra] of [[redirectBase, '/absolute'], [redirectBase, '/absolute', '--allow-hosts', 'www.site.localhost'], [wwwBase, '/twin', '--allow-hosts', '*']]) {
          const result = compareSites('--live', liveBase, '--paths', page, ...extra);
          assert.equal(result.status, 1, result.stdout + result.stderr);
          assert.match(result.stdout, /^LIVE CSS \(not a pass\): .*site\.localhost 1 stylesheet/m);
          assert.doesNotMatch(result.stdout, /MISSING CSS|^same/m);
        }
      });
    } finally {
      redirecting.kill();
      cdn.stop();
    }
  });

  // A slow live site is read later than the fast local build, so a timer that runs in between must not decide what is read.
  test('page-compare: script timers of 2 s and more do not depend on how fast a page loads, and what one shows is still compared', async (t) => {
    const page = (body) => `<!doctype html><meta charset="utf-8"><title>Timers</title><style>body{margin:0;background:#fff}#slides p{opacity:0}#slides .on{opacity:1}#main{display:none}</style><body>${body}<img alt="" width="40" height="40" src="/a.svg"><script src="/busy.js"></script>`;
    // A fading slider, a changing word, a box after 2.5 s and a text fetched after 3 s, which a slow live site answers late.
    const slider = page(`<div id="slides"><p class="on">First slide</p><p>Second slide</p></div><h1 id="word">One</h1><p id="box" hidden>Newsletter</p><p id="feed"></p>
      <script>const slides = [...document.querySelectorAll("#slides p")]; let shown = 0;
      setInterval(() => { slides[shown].className = ""; shown = 1 - shown; slides[shown].className = "on"; }, 2500);
      setInterval("word.textContent = word.textContent === 'One' ? 'Two' : 'One'", "2600");
      setTimeout(() => { box.hidden = false; }, 2500);
      setTimeout(async () => { feed.textContent = await (await fetch(window.api)).text(); }, 3000);</script>`);
    // What a visitor sees first differs and is gone after a timer: a slideshow that sets its own next timer, and a notice.
    const first = (price, speed) => page(`<style>.slide{display:none}#pulse{animation:pulse ${speed}s infinite}@keyframes pulse{50%{opacity:.2}}</style>
      <p class="slide">Menu ${price}</p><p class="slide">Terrace</p><p id="notice">Closed at ${price}</p><p id="pulse">Pulse</p>
      <script>const slides = document.querySelectorAll(".slide"); let at = -1;
      const showSlides = () => { at = (at + 1) % 2; slides.forEach((slide, index) => { slide.style.display = index === at ? "block" : "none"; }); setTimeout(showSlides, 4000); };
      showSlides(); setTimeout(() => notice.remove(), 5000);</script>`);
    // All that differs is shown by a timer: a preloader that hides the page for 3 s, a string, extra arguments, a frame and a
    // late step of a staggered reveal. What was cleared, comes after minutes or leads away must not run.
    const waiting = (side) => page(`<div id="main"><p>Main ${side}</p><p id="text"></p><p id="extra"></p><p id="framed"></p><div style="height:2000px"></div><p id="step"></p><p id="never"></p></div><iframe id="frame"></iframe>
      <script>const never = () => { document.getElementById("never").textContent += "Never ${side}"; };
      setTimeout(() => { main.style.display = "block"; }, 3000);
      setTimeout("text.textContent = 'String ${side}'", "3000");
      setTimeout((target, word) => { target.textContent = word + " ${side}"; }, 3000, extra, "Argument");
      frame.srcdoc = "<script>setTimeout(() => { parent.framed.textContent = 'Frame ${side}'; }, 2500)</" + "script>";
      new IntersectionObserver((entries, observer) => { if (entries[0].isIntersecting) { observer.disconnect(); setTimeout(() => { step.textContent = "Step ${side}"; }, 2200); } }).observe(frame);
      clearTimeout(setTimeout(never, 2500)); clearInterval(setTimeout(never, 2500)); clearTimeout(setInterval(never, 2500));
      const cancelled = setTimeout(never, 2900); setTimeout(() => clearTimeout(cancelled), 2400);
      setTimeout(never, 300000); setTimeout(() => { location.href = "/slider"; }, 2300);</script>`);
    const servers = [];
    const slowPort = await freePort();
    const slowAnswers = spawn(process.execPath, ['-e', `require('node:http').createServer((request, response) => setTimeout(() => { response.setHeader('access-control-allow-origin', '*'); response.end('Fetched'); }, Number(request.url.slice(1)))).listen(${slowPort}, '127.0.0.1')`], { stdio: 'ignore' });
    try {
      for (const side of ['live', 'local']) {
        const root = makeFolder(`timers-${side}`);
        servers.push(await startServeStatic(root));
        const busy = `window.api = "http://127.0.0.1:${slowPort}/${side === 'live' ? 1800 : 10}";${side === 'live' ? ' for (const end = performance.now() + 2700; performance.now() < end;);' : ''}`;
        for (const [file, text] of Object.entries({ 'busy.js': busy, 'slider.html': slider, 'waiting.html': waiting(side), 'first.html': side === 'live' ? first('12', 2) : first('21', 3), 'a.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>' })) fs.writeFileSync(path.join(root, file), text);
      }
      const out = path.join(scratchDir, 'timers-out');
      const result = run(process.execPath, [path.join(SAFE_DEPLOY_SCRIPTS, 'page-compare.mjs'), '--live', servers[0].base, '--local', servers[1].base, '--out', out, '--paths', '/slider,/waiting,/first', '--widths', '800'], { env: { ...process.env, TEMP: scratchDir, TMP: scratchDir } });
      if (/playwright-core not found|no Chrome\/Edge found/.test(result.stderr)) return t.skip('no playwright-core or Chrome here');
      const [equal, different, firstState] = JSON.parse(fs.readFileSync(path.join(out, 'compare-light.json'), 'utf8'));
      const shownBy = (side) => ['Main', 'String', 'Argument', 'Frame', 'Step'].map((word) => `${word} ${side}`);
      assert.deepEqual([firstState.textOnlyLive, firstState.textOnlyLocal], [['Menu 12', 'Closed at 12'], ['Menu 21', 'Closed at 21']]);
      assert.equal(firstState.attrOnlyLive.length, 3, 'one line per keyframe, not a second set for an animation the first reading paused');
      assert.equal(equal.identical, true, JSON.stringify(equal, null, 1));
      assert.deepEqual([different.textOnlyLive, different.textOnlyLocal], [shownBy('live'), shownBy('local')]);
    } finally {
      slowAnswers.kill();
      for (const server of servers) server.stop();
    }
  });

  // ---- tailor-cv ----------------------------------------------------------------------------------------------------

  // Poppler comes with neither Windows nor this repo's toolkit, so the skill must look for it before it relies on it.
  test('tailor-cv: every Poppler program the skill uses is checked for in its step 0', () => {
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'tailor-cv', 'SKILL.md'), 'utf8');
    const inputs = skill.slice(skill.indexOf('## 0. Inputs'), skill.indexOf('## 1. Read the master CV'));
    const used = [...new Set(skill.match(/\bpdf(?:totext|info|toppm|fonts)\b/g))];
    assert.ok(used.length >= 3, `found ${used.join(', ')}`);
    assert.deepEqual(used.filter((program) => !inputs.includes(`\`${program}\``)), []);
  });

  // ---- terminator-desktop --------------------------------------------------------------------------------------------

  // The installer never adds this MCP server, so a session without its tools must learn where the add command is.
  test('terminator-desktop: names the skill that has this client\'s command to add its MCP server', () => {
    const readSkill = (name) => fs.readFileSync(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
    assert.match(readSkill('terminator-desktop'), /skill fresh-pc-setup/);
    assert.match(readSkill('fresh-pc-setup'), /\bterminator-mcp-agent@\d/);
  });

  // Every client ships the Playwright server switched off, so a session without its tools must learn where to turn it on.
  test('playwright-e2e: names the skill that turns its MCP server on', () => {
    const readSkill = (name) => fs.readFileSync(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
    assert.match(readSkill('playwright-e2e'), /no browser_ tools on a PC: skill fresh-pc-setup/);
    assert.match(readSkill('fresh-pc-setup'), /^description: .*\bMCP\b/m);
  });

  // ---- text_health.py ---------------------------------------------------------------------------------------------

  const MOJIBAKE_TEXT = 'caf\u00c3\u00a9\n';

  test('text_health --ext accepts the space form and the = form, and skips only .git and node_modules', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const folder = makeFolder('ext');
    const mixedEndings = 'a\r\nb\n';
    for (const file of ['a.md', 'b.txt', '.github/c.md', 'node_modules/d.md', '.git/e.md']) {
      fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
      fs.writeFileSync(path.join(folder, file), mixedEndings);
    }
    for (const extArgs of [['--ext', '.md'], ['--ext=.md']]) {
      const output = runPython([TEXT_HEALTH, folder, ...extArgs]).stdout;
      assert.match(output, /a\.md/, extArgs.join(' '));
      assert.doesNotMatch(output, /b\.txt/, `${extArgs.join(' ')}: the filter applies`);
      assert.match(output, /\.github[\\/]c\.md/, '.github is checked');
      assert.doesNotMatch(output, /node_modules/, 'node_modules is skipped');
      assert.doesNotMatch(output, /[\\/]\.git[\\/]e\.md/, '.git is skipped');
    }
  });

  test('text_health --staged checks staged names with spaces and non-ASCII, and fails on an empty staged file', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const repo = makeFolder('staged');
    const git = (...args) => run('git', args, { cwd: repo });
    assert.equal(git('init', '-q').status, 0);
    const names = ['has space.md', 'h\u00e9llo \u00fcn\u00ef.md'];
    for (const name of names) fs.writeFileSync(path.join(repo, name), MOJIBAKE_TEXT);
    assert.equal(git('add', '--', ...names).status, 0);
    const result = runPython([TEXT_HEALTH, '--staged'], { cwd: repo });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    for (const name of names) assert.match(result.stdout, new RegExp(`BAD .*${name.replace('.', '\\.')}`), name);

    fs.writeFileSync(path.join(repo, 'empty.md'), '');
    assert.equal(git('reset', '-q').status, 0);
    assert.equal(git('add', '--', 'empty.md').status, 0);
    const emptyResult = runPython([TEXT_HEALTH, '--staged'], { cwd: repo });
    assert.equal(emptyResult.status, 0, `an empty staged file (.gitkeep) is ok: ${emptyResult.stdout}`);
    assert.doesNotMatch(emptyResult.stdout, /BAD/);
  });

  test('text_health exits 2 for a missing path and for no path at all, and prints one total line', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const missing = runPython([TEXT_HEALTH, path.join(scratchDir, 'no-such-folder')]);
    assert.equal(missing.status, 2, missing.stdout + missing.stderr);
    assert.match(missing.stderr, /path does not exist/);
    const nothing = runPython([TEXT_HEALTH]);
    assert.equal(nothing.status, 2, nothing.stdout + nothing.stderr);
    const folder = makeFolder('health-clean');
    fs.writeFileSync(path.join(folder, 'a.md'), 'fine\n');
    const clean = runPython([TEXT_HEALTH, folder]);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.equal(clean.stdout.trim(), 'checked 1 text files, 0 with problems', 'no per-file line without --verbose');
    assert.match(runPython([TEXT_HEALTH, folder, '--verbose']).stdout, /^ok {2}LF {3}.*a\.md/m);
  });

  test('text_health skips binary files and build folders, and does not flag its own skill folder', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const folder = makeFolder('health-binary');
    fs.writeFileSync(path.join(folder, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe]));
    fs.writeFileSync(path.join(folder, 'a.md'), 'fine\n');
    for (const skipped of ['dist', 'build', '.next']) {
      fs.mkdirSync(path.join(folder, skipped));
      fs.writeFileSync(path.join(folder, skipped, 'bad.txt'), 'a\r\nb\n');
    }
    const result = runPython([TEXT_HEALTH, folder]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.stdout.trim(), 'checked 1 text files, 0 with problems, 1 binary skipped');
    const ownFolder = runPython([TEXT_HEALTH, path.dirname(path.dirname(TEXT_HEALTH))]);
    assert.equal(ownFolder.status, 0, ownFolder.stdout + ownFolder.stderr);
  });

  // UTF-8 bytes read as cp1252, where the bytes cp1252 leaves undefined become control characters, as Windows does it.
  // latin1: every byte becomes the character with the same number.
  const CP1252_HIGH = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f'
    + '\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
  const asLatin1 = text => Buffer.from(text, 'utf8').toString('latin1');
  const asCp1252 = text => asLatin1(text).replace(/[\u0080-\u009f]/g, char => CP1252_HIGH[char.charCodeAt(0) - 0x80]);

  // Names every file with a problem.
  function filesWithMojibake(name, texts) {
    const folder = makeFolder(name);
    texts.forEach((text, index) => fs.writeFileSync(path.join(folder, `${index}.txt`), `before ${text} after\n`));
    const result = runPython([TEXT_HEALTH, folder]);
    const bad = [...result.stdout.matchAll(/^BAD .*?(\d+)\.txt MOJIBAKE /gm)].map(match => texts[Number(match[1])]);
    assert.equal(result.status, bad.length ? 1 : 0, result.stdout + result.stderr);
    return { bad, output: result.stdout };
  }

  test('text_health finds UTF-8 text of any language that was read as cp1252 or Latin-1', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const words = ['\u039a\u03bb\u03b5\u03b9\u03c3\u03c4\u03ac', '\u0391\u03b8\u03ae\u03bd\u03b1', '\u038f\u03c1\u03b5\u03c2 \u03bb\u03b5\u03b9\u03c4\u03bf\u03c5\u03c1\u03b3\u03af\u03b1\u03c2',
      'Gr\u00fc\u00dfe', 'M\u00e4dchen', 'SCH\u00d6N', 'tr\u00e8s', 'voil\u00e0', 'L\u00e0', 'ma\u00f1ana', '\u0420\u0443\u0441\u0441\u043a\u0438\u0439', 'za\u017c\u00f3\u0142\u0107', '\u65e5\u672c',
      'a \u2014 b', 'it\u2019s', '\u20ac 5', '\u00a9 2026', 'a\u00a0b', '\ud83d\ude00', 'AVI\u00d5ES', '\u201cIRM\u00c3\u201d', '\ufeff'];
    for (const [form, broken] of [['cp1252', words.map(asCp1252)], ['latin1', words.map(asLatin1)]]) {
      const { bad, output } = filesWithMojibake(`mojibake-${form}`, broken);
      assert.deepEqual(broken.filter(text => !bad.includes(text)), [], `${form}: ${output}`);
    }
    const long = filesWithMojibake('mojibake-long', [asCp1252('\u039a\u03bb\u03b5\u03b9\u03c3\u03c4\u03ac \u03c3\u03ae\u03bc\u03b5\u03c1\u03b1 '.repeat(200))]).output;
    assert.ok(long.split('\n')[0].length < 400, `one file prints ${long.split('\n')[0].length} characters`);
  });

  test('text_health leaves correct accented text alone, a capital before a closing quote, an ellipsis or a dash too', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const words = ['\u039a\u03bb\u03b5\u03b9\u03c3\u03c4\u03ac \u00ab\u0391\u03b8\u03ae\u03bd\u03b1\u00bb \u2014 \u03a9\u03c1\u03ac\u03c1\u03b9\u03bf', 'Gr\u00fc\u00dfe aus M\u00fcnchen', 'S\u00e3o Paulo, N\u00c3O',
      '\u201eMEN\u00dc\u201c', '\u201cMEN\u00dc\u201d', 'MEN\u00dc\u2013ANLAGE', '\u00abCAF\u00c9\u00bb', 'CAF\u00c9\u2026', 'CAF\u00c9\u2019S', '\u201cVOIL\u00c0\u201d', 'gro\u00df\u201c', 'caf\u00e9\u2026\u201d',
      '\u201cIRM\u00c3\u201d', 'AMANH\u00c3\u2026', 'IRM\u00c3\u2014', 'a single \u00c3', '\u65e5\u672c\u8a9e', '\ud83d\ude00', '\u00a9 2026', '20 \u00b0C, 5 \u00b5m\u00b2'];
    assert.deepEqual(filesWithMojibake('correct-accents', words).bad, []);
  });

  test('text_health --staged looks only at the staged files under the given paths', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const repo = makeFolder('staged-paths');
    const git = (...args) => run('git', args, { cwd: repo });
    assert.equal(git('init', '-q').status, 0);
    fs.mkdirSync(path.join(repo, 'src'));
    fs.mkdirSync(path.join(repo, 'docs'));
    fs.writeFileSync(path.join(repo, 'src', 'bad.md'), MOJIBAKE_TEXT);
    fs.writeFileSync(path.join(repo, 'docs', 'good.md'), 'fine\n');
    assert.equal(git('add', '-A').status, 0);
    assert.equal(runPython([TEXT_HEALTH, '--staged'], { cwd: repo }).status, 1);
    const docsOnly = runPython([TEXT_HEALTH, '--staged', 'docs'], { cwd: repo });
    assert.equal(docsOnly.status, 0, docsOnly.stdout + docsOnly.stderr);
    assert.equal(docsOnly.stdout.trim(), 'checked 1 text files, 0 with problems');
  });

  test('text_health --staged checks a renamed and edited file and a file whose type changed', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const repo = makeFolder('staged-renamed');
    const git = (...args) => run('git', args, { cwd: repo });
    assert.equal(git('init', '-q').status, 0);
    fs.writeFileSync(path.join(repo, 'a.md'), 'a line that stays\n'.repeat(60));
    assert.equal(git('add', 'a.md').status, 0);
    // a link entry written into the index alone, so the test needs no link on disk
    fs.writeFileSync(path.join(repo, 'link-target'), 'a.md');
    const linkBlob = git('hash-object', '-w', 'link-target').stdout.trim();
    assert.equal(git('update-index', '--add', '--cacheinfo', `120000,${linkBlob},was-link.md`).status, 0);
    assert.equal(git('-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'base').status, 0);
    assert.equal(git('mv', 'a.md', 'b.md').status, 0);
    fs.appendFileSync(path.join(repo, 'b.md'), MOJIBAKE_TEXT);
    assert.equal(git('add', 'b.md').status, 0);
    fs.writeFileSync(path.join(repo, 'broken'), MOJIBAKE_TEXT);
    const fileBlob = git('hash-object', '-w', 'broken').stdout.trim();
    assert.equal(git('update-index', '--cacheinfo', `100644,${fileBlob},was-link.md`).status, 0);
    const status = git('diff', '--cached', '--name-status', '-M').stdout;
    assert.match(status, /^R\d+\ta\.md\tb\.md$/m, status);
    assert.match(status, /^T\twas-link\.md$/m, status);
    const result = runPython([TEXT_HEALTH, '--staged'], { cwd: repo });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    for (const name of ['b.md', 'was-link.md']) assert.ok(result.stdout.includes(`(index) ${name} MOJIBAKE`), result.stdout);
  });

  // a run that checked nothing must not read as "the files are fine"
  test('text_health exits 2 when it could check nothing: git fails, an unknown option, no file for --ext', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const folder = makeFolder('health-nothing');
    fs.writeFileSync(path.join(folder, 'a.log'), 'a\r\nb\n');
    const outsideRepo = runPython([TEXT_HEALTH, '--staged'], { cwd: folder, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(folder) } });
    assert.equal(outsideRepo.status, 2, outsideRepo.stdout + outsideRepo.stderr);
    assert.match(outsideRepo.stderr, /git diff failed/);
    const unknown = runPython([TEXT_HEALTH, '--stagedd', folder]);
    assert.equal(unknown.status, 2, unknown.stdout + unknown.stderr);
    assert.match(unknown.stderr, /unknown option --stagedd/);
    const glob = runPython([TEXT_HEALTH, folder, '--ext', '*.md']);
    assert.equal(glob.status, 2, glob.stdout + glob.stderr);
    assert.match(glob.stderr, /no file matches/);
  });

  test('text_health --staged applies --ext, and says when nothing is staged', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const repo = makeFolder('staged-ext');
    const git = (...args) => run('git', args, { cwd: repo });
    assert.equal(git('init', '-q').status, 0);
    const empty = runPython([TEXT_HEALTH, '--staged'], { cwd: repo });
    assert.equal(empty.status, 0, empty.stdout + empty.stderr);
    assert.match(empty.stdout, /nothing staged/);
    fs.writeFileSync(path.join(repo, 'good.md'), 'fine\n');
    fs.writeFileSync(path.join(repo, 'bad.log'), 'a\r\nb\n');
    assert.equal(git('-c', 'core.autocrlf=false', 'add', '-A').status, 0);
    const filtered = runPython([TEXT_HEALTH, '--staged', '--ext', '.md'], { cwd: repo });
    assert.equal(filtered.status, 0, filtered.stdout + filtered.stderr);
    assert.equal(filtered.stdout.trim(), 'checked 1 text files, 0 with problems');
  });

  // ---- gdrive_tree.py ---------------------------------------------------------------------------------------------

  test('gdrive_tree turns remote titles into one safe path component', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const script = [
      'import json, sys',
      `sys.path.insert(0, ${JSON.stringify(GDRIVE_TREE_DIR)})`,
      'import gdrive_tree',
      'titles = json.loads(sys.stdin.read())',
      'print(json.dumps([gdrive_tree.safe_component(title) for title in titles]))',
    ].join('\n');
    const titles = ['..', '.', 'a/b', 'a\\b', '..\\..\\evil', 'CON', 'nul.txt', 'COM1', 'lpt9', 'x:y*z?"<>|', 'ctl\u0001\u001fname', ' trailing. ', '', 'Photo 01.jpg'];
    const result = runPython(['-c', script], { input: JSON.stringify(titles) });
    assert.equal(result.status, 0, result.stderr);
    const safe = JSON.parse(result.stdout);
    assert.equal(safe.length, titles.length);
    const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
    safe.forEach((name, index) => {
      const label = JSON.stringify(titles[index]);
      assert.doesNotMatch(name, /[/\\:*?"<>|\u0000-\u001f]/, label);
      assert.doesNotMatch(name, /^[. ]|[. ]$/, `${label} has no leading or trailing dot or space`);
      assert.doesNotMatch(name, reserved, `${label} is no device name`);
      assert.ok(name.length > 0, label);
    });
    assert.equal(safe.at(-1), 'Photo 01.jpg', 'a normal title is kept');
  });

  // Runs gdrive_tree's main() with fetch() returning one fixed page per folder id; entries are [id, link kind, title].
  function runGdriveTree(pages, extraArguments = []) {
    const entry = ([id, kind, title]) => `<div class="flip-entry" id="entry-${id}"><a href="https://drive.google.com/${kind}/${id}/view"><div class="flip-entry-title">${title}</div></a></div>`;
    const rendered = Object.fromEntries(Object.entries(pages).map(([id, entries]) => [id, entries.map(entry).join('')]));
    const script = [
      'import json, sys',
      `sys.path.insert(0, ${JSON.stringify(GDRIVE_TREE_DIR)})`,
      'import gdrive_tree',
      'given = json.loads(sys.stdin.read())',
      'gdrive_tree.fetch = lambda folder_id: given["pages"].get(folder_id, "")',
      'gdrive_tree.time.sleep = lambda seconds: None',
      'sys.argv = ["gdrive_tree.py", "top"] + given["arguments"]',
      'gdrive_tree.main()',
    ].join('\n');
    return runPython(['-c', script], { input: JSON.stringify({ pages: rendered, arguments: extraArguments }) });
  }

  test('gdrive_tree gives files with the same path different paths, and warns about an empty or too deep folder', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const duplicates = runGdriveTree({ top: [['AAAAAA111', 'file/d', 'Same.fbx'], ['BBBBBB222', 'file/d', 'Same.fbx'], ['CCCCCC333', 'file/d', 'same.FBX'], ['DDDDDD444', 'file/d', 'a/b'], ['EEEEEE555', 'file/d', 'a_b']] });
    assert.equal(duplicates.status, 0, duplicates.stderr);
    const paths = duplicates.stdout.trim().split('\n').map((line) => line.split('\t')[0]);
    assert.equal(paths.length, 5);
    assert.equal(new Set(paths.map((entryPath) => entryPath.toLowerCase())).size, 5, `unique paths: ${paths}`);
    assert.deepEqual(paths.slice(0, 2), ['Same.fbx', 'Same~BBBBBB.fbx']);

    const empty = runGdriveTree({ top: [] });
    assert.equal(empty.status, 3, empty.stdout + empty.stderr);
    assert.match(empty.stderr, /no file found/);

    const deep = runGdriveTree({ top: [['F1', 'drive/folders', 'one']], F1: [['F2', 'drive/folders', 'two']], F2: [['FILE1', 'file/d', 'x.txt']] }, ['--max-depth', '1']);
    assert.match(deep.stderr, /--max-depth 1 reached, skipped folder one\/two\//);
  });

  test('gdrive_tree gives three equal titles whose ids start alike three paths', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const result = runGdriveTree({ top: [['0B6JabcdefAAAA', 'file/d', 'tex.png'], ['0B6JabcdefBBBB', 'file/d', 'tex.png'], ['0B6JabcdefCCCC', 'file/d', 'tex.png']] });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split(/\r?\n/).map((line) => line.split('\t')[0]), ['tex.png', 'tex~0B6Jab.png', 'tex~0B6JabcdefCCCC.png']);
  });

  // a CR after the id lands in the middle of the recipe's download address when the list is read line by line in Git Bash
  test('gdrive_tree ends its lines with LF alone, also on Windows', (t) => {
    if (!pythonPath) return t.skip('python is not available');
    const result = runGdriveTree({ top: [['FILE1', 'file/d', 'x.bin']] });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'x.bin\tFILE1\n');
  });

  // ---- verdict.sh and repeat_run.sh -------------------------------------------------------------------------------

  function verdict(t, args) {
    if (!bashPath) return t.skip('bash is not available');
    return run(bashPath, [VERDICT, ...args], { env: { ...process.env, TMPDIR: scratchDir } });
  }

  test('verdict.sh fails a run that exits 0 but ran 0 tests, unless -z', (t) => {
    for (const line of ['# tests 0', 'Ran 0 tests in 0.000s', 'collected 0 items', 'No tests found', 'Tests:       0 total']) {
      const result = verdict(t, ['--', 'echo', line]);
      if (!result) return;
      assert.equal(result.status, 1, `${line}: ${result.stdout}`);
      assert.match(result.stdout, /VERDICT FAIL .*0 tests/);
    }
    const allowed = verdict(t, ['-z', '--', 'echo', '# tests 0']);
    assert.equal(allowed.status, 0, allowed.stdout);
  });

  test('verdict.sh keeps passing runs that ran tests and keeps -p and -e working', (t) => {
    const passing = verdict(t, ['--', 'echo', '# tests 12']);
    if (!passing) return;
    assert.equal(passing.status, 0, passing.stdout);
    assert.equal(verdict(t, ['--', 'echo', '10 passed in 1s']).status, 0, '10 is not 0');
    assert.equal(verdict(t, ['--', 'printf', '%s\\n', 'test result: ok. 0 passed; 0 failed\ntest result: ok. 3 passed; 0 failed']).status, 0, 'a cargo target without tests next to one with tests');
    const goPackages = 'ok  example.com/a 0.2s\nok  example.com/b 0.01s [no tests to run]';
    assert.equal(verdict(t, ['--', 'printf', '%s\\n', goPackages]).status, 0, 'go test -run: packages without a match');
    assert.equal(verdict(t, ['-p', '^ok$', '--', 'echo', 'ok']).status, 0);
    assert.equal(verdict(t, ['-p', '^ok$', '--', 'echo', 'nope']).status, 1);
    assert.equal(verdict(t, ['-e', 'boom', '--', 'echo', 'boom']).status, 1);
    assert.equal(verdict(t, ['--', 'false']).status, 1);
  });

  // R5-12: a run over several packages prints "0 passed" or "no tests" for an empty one and a positive count for the rest.
  test('verdict.sh passes a run whose empty package prints 0 passed next to a positive pass count, and still fails a real zero', (t) => {
    const mixed = verdict(t, ['--', 'printf', '%s\\n', 'pkg a: 0 passed\npkg b: 12 passed']);
    if (!mixed) return;
    assert.equal(mixed.status, 0, mixed.stdout);
    const noTestIsAvailable = verdict(t, ['--', 'printf', '%s\\n', 'No test is available in x.dll\nPassed: 20']);
    assert.equal(noTestIsAvailable.status, 0, noTestIsAvailable.stdout);
    assert.equal(verdict(t, ['--', 'printf', '%s\\n', '# tests 0\n# pass 0']).status, 1, 'node --test with no tests');
    assert.equal(verdict(t, ['--', 'printf', '%s\\n', 'pkg a: 0 passed\npkg b: 0 passed']).status, 1, 'zero everywhere');
  });

  test('verdict.sh fails a cargo or go run that ran no test, and passes one where another package ran tests', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const judge = (lines) => verdict(t, ['--', 'printf', '%s\\n', lines.join('\n')]);
    const noTest = [
      ['running 0 tests', 'test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 1 filtered out; finished in 0.00s'],
      ['testing: warning: no tests to run', 'PASS', 'ok  \texample.com/a\t0.002s [no tests to run]'],
      ['ok  \texample.com/a\t0.002s\tcoverage: 0.0% of statements [no tests to run]'],
      ['ok  \texample.com/a\t(cached) [no tests to run]'],
      ['?   \texample.com/a\t[no test files]'],
      // prose that ends like a go "ok" line is none: after a prefix go's own two spaces are needed
      ['cache ok after 3s', '?   \texample.com/a\t[no test files]'],
    ];
    for (const lines of noTest) {
      const result = judge(lines);
      assert.equal(result.status, 1, `${lines}: ${result.stdout}`);
      assert.match(result.stdout, /VERDICT FAIL .*0 tests/);
      assert.equal(verdict(t, ['-z', '--', 'printf', '%s\\n', lines.join('\n')]).status, 0, `-z ${lines}`);
    }
    const ran = [
      'ok  \texample.com/b\t0.002s',
      'ok  \texample.com/b\t(cached)',
      'ok  \texample.com/b\t0.002s\tcoverage: 61.5% of statements',
      'ok  \texample.com/b\t(cached)\tcoverage: [no statements]',
      'ok  \texample.com/b\t1.2s\tcoverage: 12.0% of statements in ./..., example.com/c',
    ];
    for (const line of ran) {
      const result = judge(['?   \texample.com/a\t[no test files]', 'ok  \texample.com/c\t0.002s [no tests to run]', line]);
      assert.equal(result.status, 0, `${line}: ${result.stdout}`);
    }
    // cargo counts benchmarks as "measured", and a task runner puts its prefix in front of go's lines
    for (const lines of [
      ['running 1 test', 'test result: ok. 0 passed; 0 failed; 0 ignored; 1 measured; 0 filtered out; finished in 0.00s'],
      ['api:test: ?   \texample.com/a\t[no test files]', 'api:test: ok  \texample.com/b\t1.234s'],
    ]) {
      const result = judge(lines);
      assert.equal(result.status, 0, `${lines}: ${result.stdout}`);
    }
    // go test -json wraps the same lines in events: a passed test is its positive form
    const noFiles = '{"Action":"output","Package":"example.com/a","Output":"?   \\texample.com/a\\t[no test files]\\n"}';
    assert.equal(judge([noFiles]).status, 1);
    assert.equal(judge([noFiles, '{"Action":"pass","Package":"example.com/b","Test":"TestX","Elapsed":0}']).status, 0);
    assert.equal(judge([noFiles, '{"Action":"pass","Package":"example.com/b","Elapsed":0.01}']).status, 1);
  });

  // A -t name filter that matches nothing makes Jest and Vitest skip every test and exit 0.
  test('verdict.sh fails a Jest or Vitest run in which every test was skipped, unless -z', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const judge = (line, options = []) => verdict(t, [...options, '--', 'echo', line]);
    const skippedOnly = [
      'Tests:       1 skipped, 1 total', 'Tests:       2 skipped, 1 todo, 3 total', 'Tests:       1 todo, 1 total',
      '      Tests  1 skipped (1)', '      Tests  3 skipped | 1 todo (4)',
    ];
    for (const line of skippedOnly) {
      const result = judge(line);
      assert.equal(result.status, 1, `${line}: ${result.stdout}`);
      assert.match(result.stdout, /VERDICT FAIL .*0 tests/);
      assert.equal(judge(line, ['-z']).status, 0, `-z ${line}`);
    }
    for (const line of ['Tests:       1 skipped, 3 passed, 4 total', 'Tests:       3 passed, 3 total', '      Tests  3 passed | 1 skipped (4)']) {
      assert.equal(judge(line).status, 0, line);
    }
  });

  // R4-SKGATE-01: Node 24 writes the spec reporter to a file ("\u2139 tests 0"), the tap reporter writes TAP ("# tests 0").
  test('verdict.sh judges a real node --test run in both reporters and in both locales: 0 tests fail, a passing file passes', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('node-runs');
    fs.writeFileSync(path.join(folder, 'one.test.mjs'), "import { test } from 'node:test';\ntest('one', () => {});\n");
    const adapter = fs.readFileSync(path.join(SKILLS_DIR, 'gate-and-ci-verdict', 'adapters', 'example-web-app.md'), 'utf8');
    const passLine = adapter.match(/`-p '([^']+)'`/)[1]; // the pattern the adapter tells an agent to use
    // NODE_TEST_CONTEXT of this test run would make the inner node --test report to it instead of to the log
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    for (const locale of ['C', 'C.UTF-8']) for (const reporter of [[], ['--test-reporter=spec'], ['--test-reporter=tap']]) {
      const nodeTest = (options, file) => run(bashPath, [VERDICT, ...options, '--', process.execPath, '--test', ...reporter, file], { cwd: folder, env: { ...env, TMPDIR: scratchDir, LC_ALL: locale } });
      const label = `${locale} ${reporter.join('') || 'default reporter'}`;
      const none = nodeTest([], 'none/*.test.mjs');
      assert.equal(none.status, 1, `${label}: ${none.stdout}${none.stderr}`);
      assert.match(none.stdout, /VERDICT FAIL .*0 tests/, label);
      const passing = nodeTest(['-p', passLine], 'one.test.mjs');
      assert.equal(passing.status, 0, `${label}: ${passing.stdout}${passing.stderr}`);
    }
    // one empty package next to one that ran tests, in the spec form
    const mixed = verdict(t, ['--', 'printf', '%s\\n', '\u2139 tests 0\n\u2139 pass 0\n\u2139 tests 3\n\u2139 pass 3']);
    assert.equal(mixed.status, 0, mixed.stdout);
    assert.equal(verdict(t, ['--', 'echo', '\u2139 tests 10']).status, 0, '10 is not 0');
  });

  test('the error pattern of the example adapters counts a failing node --test in both reporters and in both locales', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('failing-runs');
    fs.writeFileSync(path.join(folder, 'bad.test.mjs'), "import { test } from 'node:test';\ntest('bad', () => { throw new Error('no'); });\n");
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const forward = (file) => file.replaceAll('\\', '/');
    for (const skill of ['worktree-item-pipeline', 'flake-triage']) {
      const pattern = fs.readFileSync(path.join(SKILLS_DIR, skill, 'adapters', 'example-web-app.md'), 'utf8').match(/VERDICT_ERROR_RE='([^']+)'/)[1];
      for (const locale of ['C', 'C.UTF-8']) for (const reporter of ['spec', 'tap']) {
        const outFile = path.join(folder, 'out.txt');
        const result = run(bashPath, [forward(path.join(SKILLS_DIR, 'worktree-item-pipeline', 'scripts', 'par_run.sh')), forward(folder), '1', forward(outFile), `"${forward(process.execPath)}" --test --test-reporter=${reporter} {}`, 'bad.test.mjs'], { cwd: folder, env: { ...env, TMPDIR: forward(scratchDir), LC_ALL: locale, VERDICT_ERROR_RE: pattern } });
        assert.match(fs.readFileSync(outFile, 'utf8'), /^bad\.test\.mjs rc=1 err=[1-9]/, `${skill} ${locale} ${reporter}: ${result.stdout}${result.stderr}`);
      }
    }
  });

  // R5-13 and R5-11: the default log is in this client's <temp>/logs, and the ANSI-stripped copy is removed.
  test('verdict.sh logs under <temp>/<client>/logs by default and leaves no .clean copy', (t) => {
    const logsFolder = path.join(scratchDir, target.tempName, 'logs');
    const logCount = () => (fs.existsSync(logsFolder) ? fs.readdirSync(logsFolder).filter((name) => /^verdict\..*\.log$/.test(name)).length : 0);
    const logsBefore = logCount();
    const result = verdict(t, ['--', 'echo', '12 passed']);
    if (!result) return;
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /logs[\\/]verdict\.[A-Za-z0-9]+\.log/);
    assert.equal(logCount(), logsBefore + 1);
    assert.deepEqual(fs.readdirSync(logsFolder).filter((name) => name.endsWith('.clean')), []);
  });

  // R4-SWRACE-02: a nested timeout has a process group of its own, which the outer timeout's signal does not reach
  // (the closing `true` keeps the shell between the two, which would otherwise become the nested timeout itself).
  test('verdict.sh and par_run.sh end every program of a run at its time limit', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('time-limit').replaceAll('\\', '/');
    fs.writeFileSync(`${folder}/sleeper.cjs`, "require('fs').writeFileSync(process.argv[2], String(process.pid)); setTimeout(() => {}, 60000);");
    const env = { ...process.env, TMPDIR: folder, RUN_TIMEOUT: '4' };
    const commands = { direct: `node "${folder}/sleeper.cjs"`, nested: `timeout 50 bash -c 'node "${folder}/sleeper.cjs" "$0"; true'` };
    for (const [form, command] of Object.entries(commands)) {
      const runs = {
        verdict: (pidFile) => run(bashPath, [VERDICT, '-t', '4', '--', 'bash', '-c', `${command} "${pidFile}"; true`], { env }),
        par_run: (pidFile) => run(bashPath, [PAR_RUN, folder, '1', `${folder}/out.txt`, `${command} {}; true`, pidFile], { env }),
      };
      for (const [script, start] of Object.entries(runs)) {
        const pidFile = `${folder}/${script}-${form}.pid`;
        const result = start(pidFile);
        const pid = Number(fs.readFileSync(pidFile, 'utf8'));
        let survived = true;
        try { process.kill(pid, 0); process.kill(pid); } catch { survived = false; }
        assert.equal(survived, false, `${script}, ${form}: the program outlived the run: ${result.stdout}${result.stderr}`);
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(script === 'verdict' ? result.stdout : fs.readFileSync(`${folder}/out.txt`, 'utf8'), /hung, killed after 4s|\.pid rc=124 /, `${script}, ${form}`);
      }
    }
    assert.deepEqual(fs.readdirSync(`${folder}/par_run_locks`), [], 'the locks are released');
  });

  test('repeat_run.sh leaves no noise copy or child process of it running', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('repeat');
    const pidFolder = path.join(folder, 'pids');
    fs.mkdirSync(pidFolder);
    // A native child (node) that outlives a plain kill of its parent shell, recording its own pid.
    const sleeper = path.join(folder, 'sleeper.mjs');
    fs.writeFileSync(sleeper, [
      "import fs from 'node:fs';",
      "import path from 'node:path';",
      `fs.writeFileSync(path.join(${JSON.stringify(pidFolder)}, String(process.pid)), '');`,
      'setTimeout(() => {}, 60000);',
    ].join('\n'));
    const nodeCommand = `node ${JSON.stringify(sleeper.replaceAll('\\', '/'))} & wait`;
    const started = Date.now();
    const result = run(bashPath, [REPEAT_RUN, '1', '-P', '1', '--', 'bash', '-c', nodeCommand], {
      env: { ...process.env, TMPDIR: folder, VERDICT_TIMEOUT: String(NOISE_TIMEOUT_SECONDS) },
    });
    const recorded = fs.readdirSync(pidFolder).map(Number);
    // a killed process is still ending for a moment, so it is asked again; a real survivor sleeps far longer than this wait
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    const giveUpAt = Date.now() + 10000;
    let survivors = recorded.filter(alive);
    while (survivors.length && Date.now() < giveUpAt) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
      survivors = survivors.filter(alive);
    }
    survivors.forEach((pid) => { try { process.kill(pid); } catch { /* already gone */ } }); // clean up what the test started
    // -P 1: the measured run and one noise copy; the noise copy is the one this test is about
    assert.equal(recorded.length, 2, `the measured run and the noise copy did not both record a pid within ${NOISE_TIMEOUT_SECONDS} s: ${result.stdout}${result.stderr}`);
    assert.deepEqual(survivors, [], 'no sleeper survived');
    assert.ok(Date.now() - started < 45000, 'the run ended without waiting for the 60 s sleepers');
  });

  // R4-SKOPT-12: bash holds a trap back while a foreground command runs, so the measured run went on to its own end.
  test('repeat_run.sh ends the measured run, its copies and its loops at once on TERM and on Ctrl+C', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    // Under timeout the signal reaches the whole process group, the helper shells of the script too.
    for (const [signal, bound] of [['TERM', ''], ['INT', ''], ['TERM', 'timeout 90 '], ['INT', 'timeout 90 ']]) {
      const form = `${bound}${signal}`;
      const folder = makeFolder(`stopped-${signal}${bound && '-bound'}`).replaceAll('\\', '/');
      fs.mkdirSync(`${folder}/pids`);
      // The test's own shell sends the signal and looks at the pids: node cannot do either in Git Bash on Windows.
      // set -m: without job control a background job ignores Ctrl+C.
      fs.writeFileSync(`${folder}/drive.sh`, [
        'set -m',
        `${bound}bash "${REPEAT_RUN.replaceAll('\\', '/')}" 2 -L 1 -P 1 -- bash -c 'touch "$0/$$"; exec sleep 40' "${folder}/pids" > "${folder}/out.txt" 2>&1 &`,
        'script=$!',
        `for _ in $(seq 100); do [ "$(ls "${folder}/pids" | wc -l)" -ge 2 ] && break; sleep 0.2; done`,
        'sent=$SECONDS',
        `kill -${signal} "$script"; wait "$script"`,
        'echo "exit=$? seconds=$((SECONDS - sent))"',
        'sleep 1; left=0',
        `for pid in $(ls "${folder}/pids"); do kill -0 "$pid" 2> /dev/null && { left=$((left + 1)); kill "$pid"; }; done`,
        `echo "started=$(ls "${folder}/pids" | wc -l) left=$left"`,
      ].join('\n'));
      const result = run(bashPath, [`${folder}/drive.sh`], { env: { ...process.env, TMPDIR: folder } });
      const [, code, seconds] = /exit=(\d+) seconds=(\d+)/.exec(result.stdout) ?? [];
      assert.equal(code, '130', `${form}: ${result.stdout}${result.stderr}`);
      assert.ok(Number(seconds) < 15, `${form}: the script ended ${seconds} s after the signal, the run lasts 40 s`);
      assert.match(result.stdout, /started=2 left=0/, form);
      assert.doesNotMatch(fs.readFileSync(`${folder}/out.txt`, 'utf8'), /run \d|PASS/, `${form}: no result of a stopped run`);
      assert.deepEqual(fs.readdirSync(folder).filter((name) => /\.(copy\d+|verdict)$/.test(name)), [], form);
    }
  });

  function repeatRun(args, env = {}) {
    const { VERDICT_SH, VERDICT_ERROR_RE, NODE_TEST_CONTEXT, ...clean } = process.env;
    return run(bashPath, [REPEAT_RUN, ...args], { env: { ...clean, TMPDIR: scratchDir, ...env } });
  }

  // R4-SKOPT-04: the proof runs are judged by verdict.sh without a variable that nobody sets.
  test('repeat_run.sh judges each run with verdict.sh: 0 tests fail, -z allows them, -p needs its line', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const zero = repeatRun(['1', '--', 'echo', '# tests 0']);
    assert.equal(zero.status, 1, zero.stdout + zero.stderr);
    assert.match(zero.stdout, /run 1\/1: VERDICT FAIL .*0 tests[^]*PASS 0\/1/);
    for (const args of [['2', '--', 'echo', '# tests 3'], ['1', '-z', '--', 'echo', '# tests 0'], ['1', '-p', '^ok$', '--', 'echo', 'ok'], ['1', 'echo', 'ok']]) {
      const passing = repeatRun(args);
      assert.equal(passing.status, 0, `${args.join(' ')}: ${passing.stdout}${passing.stderr}`);
    }
    assert.equal(repeatRun(['1', '-p', '^ok$', '--', 'echo', 'nope']).status, 1);
    assert.equal(repeatRun(['1', '--', 'echo', 'boom'], { VERDICT_ERROR_RE: 'boom' }).status, 1);
    for (const args of [['0', '--', 'true'], ['00', '--', 'true'], ['1', '-p'], ['1', '-P', 'many', '--', 'true'], ['1', '--']]) assert.equal(repeatRun(args).status, 2, `${args.join(' ')}: a usage error, no pass`);
    const missing = repeatRun(['1', '--', 'true'], { VERDICT_SH: `${scratchDir.replaceAll('\\', '/')}/none.sh` });
    assert.equal(missing.status, 2, missing.stdout);
    assert.match(missing.stderr, /none\.sh/);
  });

  // bash 4 has no EPOCHREALTIME; BASH_ENV takes it away from the bash that runs the script
  test('repeat_run.sh says that it needs bash 5 where the shell has no EPOCHREALTIME', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const older = path.join(makeFolder('old-bash'), 'older.sh').replaceAll('\\', '/');
    fs.writeFileSync(older, 'unset EPOCHREALTIME\n');
    const result = repeatRun(['1', '--', 'true'], { BASH_ENV: older });
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stderr, /needs bash 5/);
  });

  // node --test counts the file as one passed test when the name pattern matches nothing: only -p sees that.
  test('repeat_run.sh -p with the test name fails a node --test run whose name pattern matches nothing', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const file = path.join(makeFolder('name-pattern'), 'one.test.mjs').replaceAll('\\', '/');
    fs.writeFileSync(file, "import { test } from 'node:test';\ntest('saves the draft', () => {});\n");
    const named = (pattern) => repeatRun(['1', '-p', 'saves the draft', '--', process.execPath, '--test', '--test-name-pattern', pattern, file]);
    const right = named('saves the draft');
    assert.equal(right.status, 0, right.stdout + right.stderr);
    const typo = named('saves teh draft');
    assert.equal(typo.status, 1, typo.stdout + typo.stderr);
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'flake-triage', 'SKILL.md'), 'utf8');
    assert.match(skill, /0 tests fails/);
    assert.match(skill, /`-p '<[^>]*name[^>]*>'`/);
  });

  // A skipped test is named in the log too, and a file name can hold the test's name: only the passed line counts.
  test('the -p pattern that flake-triage gives for node --test takes only a passed test, in both reporters', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'flake-triage', 'SKILL.md'), 'utf8');
    const [, pattern] = /`'(\^[^`]*<name>[^`]*)'`/.exec(skill) ?? [];
    assert.ok(pattern, 'the skill gives a pattern with <name>');
    assert.match(skill, /backslash before special characters/);
    const folder = makeFolder('passed-line').replaceAll('\\', '/');
    const file = `${folder}/draft.test.mjs`;
    const write = (options) => fs.writeFileSync(file, "import { describe, test } from 'node:test';\n"
      + `test('draft', ${options}, () => {});\ndescribe('store', () => { test('saves (draft) [v2]', ${options}, () => {}); });\n`);
    const named = (reporter, name, filter = '.') => repeatRun(['1', '-p', pattern.replaceAll('<name>', name), '--',
      process.execPath, '--test', `--test-reporter=${reporter}`, '--test-name-pattern', filter, file]);
    for (const reporter of ['spec', 'tap']) {
      for (const name of ['draft', 'saves \\(draft\\) \\[v2\\]']) {
        write('{}');
        const passed = named(reporter, name);
        assert.equal(passed.status, 0, `${reporter} ${name}: ${passed.stdout}${passed.stderr}`);
        assert.equal(named(reporter, name, 'dratf').status, 1, `${reporter} ${name}: the filter matches nothing`);
        write("{ skip: 'no bash here' }");
        assert.equal(named(reporter, name).status, 1, `${reporter} ${name}: skipped`);
      }
    }
  });

  // R4-SKOPT-05: copies of the same test break a test with a fixed place on disk; the CPU loops do not touch it.
  test('repeat_run.sh -L loads the CPU for the whole run without a second copy of the test, and stops it', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('load').replaceAll('\\', '/');
    // Prints how many repeat_run.sh shells for this folder run (its CPU loops are such shells).
    fs.writeFileSync(`${folder}/count.sh`, [
      'n=0',
      `for f in /proc/[0-9]*/cmdline; do case $(tr '\\0' ' ' < "$f" 2> /dev/null) in *repeat_run.sh*${folder}/*) n=$((n + 1)) ;; esac; done`,
      'echo "$n"',
    ].join('\n'));
    // Fails when a second copy runs at the same time.
    fs.writeFileSync(`${folder}/one.sh`, `mkdir "${folder}/state" || exit 1\nsleep 1\nbash "${folder}/count.sh" >> "${folder}/$1"\nrmdir "${folder}/state"\n`);
    const plain = repeatRun(['1', '--', 'bash', `${folder}/one.sh`, 'plain']);
    assert.equal(plain.status, 0, plain.stdout + plain.stderr);
    const loaded = repeatRun(['2', '-L', '2', '--', 'bash', `${folder}/one.sh`, 'loaded']);
    assert.equal(loaded.status, 0, loaded.stdout + loaded.stderr);
    assert.match(loaded.stdout, /PASS 2\/2 \(.*CPU loops: 2/);
    const counts = (name) => fs.readFileSync(`${folder}/${name}`, 'utf8').trim().split('\n').map(Number);
    const [without] = counts('plain');
    assert.deepEqual(counts('loaded'), [without + 2, without + 2], 'both loops still ran when the measured command ended');
    assert.equal(run(bashPath, [`${folder}/count.sh`]).stdout.trim(), '0', 'no loop is left');
  });

  // job control gives each loop a process group of its own, which a hard stop of the script's group does not reach
  test('repeat_run.sh -L: the CPU loops end once the script is killed', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('killed-load').replaceAll('\\', '/');
    const count = `n=0; for f in /proc/[0-9]*/cmdline; do case $(tr '\\0' ' ' < "$f" 2> /dev/null) in *repeat_run.sh*${folder}/*) n=$((n + 1)) ;; esac; done; echo "$n"`;
    fs.writeFileSync(`${folder}/count.sh`, count);
    fs.writeFileSync(`${folder}/slow.sh`, `touch "${folder}/started"\nexec sleep 6\n`);
    fs.writeFileSync(`${folder}/drive.sh`, [
      `bash "${REPEAT_RUN.replaceAll('\\', '/')}" 1 -L 1 -- bash "${folder}/slow.sh" > "${folder}/out.txt" 2>&1 &`,
      'script=$!',
      `for _ in $(seq 100); do [ -f "${folder}/started" ] && break; sleep 0.2; done`,
      `echo "running=$(bash "${folder}/count.sh")"`,
      'kill -9 "$script"; wait "$script" 2> /dev/null; sleep 2',
      `echo "left=$(bash "${folder}/count.sh")"`,
      'sleep 5', // the orphaned measured run ends by itself, so the folder can be removed
    ].join('\n'));
    const result = run(bashPath, [`${folder}/drive.sh`], { env: { ...process.env, TMPDIR: folder } });
    assert.match(result.stdout, /running=[1-9]/, result.stdout + result.stderr);
    assert.match(result.stdout, /left=0/, result.stdout + result.stderr);
  });

  test('repeat_run.sh -P warns about a copy that failed or ended early, and not about one that ran along', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('short-copies').replaceAll('\\', '/');
    // The stand-in marks the measured run, so the same command can behave differently in the copy.
    fs.writeFileSync(`${folder}/verdict.sh`, `export MEASURED=1\nexec bash "${VERDICT.replaceAll('\\', '/')}" "$@"\n`);
    const copies = (copyCommand) => repeatRun(['1', '-P', '1', '--', 'bash', '-c', `if [ -n "\${MEASURED:-}" ]; then sleep 4; else ${copyCommand}; fi`], { VERDICT_SH: `${folder}/verdict.sh` });
    const warned = [
      ['exit 0', /warning: run 1: copy 1 ended after \d+ of \d+ ms: less load than asked/],
      // The copy is the test itself: its failure is a red under load, however long it ran.
      ['exit 7', /warning: run 1: copy 1 of the test failed with exit 7 after \d+ of \d+ ms/],
      ['sleep 3; exit 7', /warning: run 1: copy 1 of the test failed with exit 7 after \d+ of \d+ ms/],
    ];
    for (const [copyCommand, warning] of warned) {
      const result = copies(copyCommand);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, warning, copyCommand);
      assert.match(result.stdout, /PASS 1\/1 \(noise copies: 1.*1 run\(s\) with a warning/, copyCommand);
    }
    // repeat_run.sh stops the copy itself; a short sleep ended too early when a loaded PC stretched the measured run
    const along = copies('sleep 120');
    assert.equal(along.status, 0, along.stdout + along.stderr);
    assert.doesNotMatch(along.stdout, /warning/);
    assert.deepEqual(fs.readdirSync(scratchDir).filter((name) => /\.copy\d+$/.test(name)), []);
  });

  // The measured time holds the start of bash and verdict.sh's greps, which can last longer than a quick test.
  test('repeat_run.sh -P does not warn about the copy of a quick test when the judge around it is slow', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('slow-judge').replaceAll('\\', '/');
    fs.writeFileSync(`${folder}/verdict.sh`, `sleep 0.5\nexec bash "${VERDICT.replaceAll('\\', '/')}" "$@"\n`);
    const quick = repeatRun(['1', '-P', '1', '--', 'true'], { VERDICT_SH: `${folder}/verdict.sh` });
    assert.equal(quick.status, 0, quick.stdout + quick.stderr);
    assert.doesNotMatch(quick.stdout, /warning/);
  });

  test("flake-triage says when -L and when -P fits, and the example adapter's proof does not run copies of one suite", () => {
    const read = (...parts) => fs.readFileSync(path.join(SKILLS_DIR, 'flake-triage', ...parts), 'utf8');
    assert.match(read('SKILL.md'), /`-L <K>`[^]*`-P <K>`[^.]*own state/);
    const proof = read('adapters', 'example-web-app.md').match(/^- Proof runs:.*$/m)[0];
    assert.match(proof, /APP_STALL=/);
    assert.doesNotMatch(proof, /repeat_run\.sh \d+ -P/);
  });

  // R4-SKGATE-02: grep's exit code 2 (bad pattern) was read as "no match", so a typing mistake turned the check off.
  // R4-SWFAIL-12: par_run.sh has its own copy of the check.
  test('verdict.sh, repeat_run.sh and par_run.sh stop with exit 2 at a pattern that is not a valid regular expression, before the command runs', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const mark = path.join(makeFolder('bad-pattern'), 'ran').replaceAll('\\', '/');
    const { VERDICT_SH, VERDICT_ERROR_RE, ...clean } = process.env;
    const judged = (args, env = {}) => run(bashPath, [...args, '--', 'touch', mark], { env: { ...clean, TMPDIR: scratchDir, ...env } });
    const cases = [
      judged([VERDICT, '-e', 'debug>|(']), judged([VERDICT, '-p', 'debug>|(']), judged([VERDICT], { VERDICT_ERROR_RE: 'debug>|(' }),
      judged([REPEAT_RUN, '3', '-p', 'debug>|(']), judged([REPEAT_RUN, '3'], { VERDICT_ERROR_RE: 'debug>|(' }),
    ];
    const folder = path.dirname(mark);
    cases.push(run(bashPath, [PAR_RUN, folder, '1', `${folder}/out.txt`, `touch "${mark}"; : {}`, 'key'], { env: { ...clean, TMPDIR: scratchDir, VERDICT_ERROR_RE: 'debug>|(' } }));
    for (const [index, result] of cases.entries()) {
      assert.equal(result.status, 2, `case ${index}: ${result.stdout}${result.stderr}`);
      assert.ok(result.stderr.includes('/debug>|(/'), `case ${index} names the pattern: ${result.stderr}`);
      assert.doesNotMatch(result.stdout, /PASS|run 2/, `case ${index}`);
      assert.equal(fs.existsSync(mark), false, `case ${index} ran the command`);
    }
    // through the environment: Git Bash takes the backslash out of an argument that a Windows program hands to it
    assert.equal(judged([VERDICT], { VERDICT_ERROR_RE: 'debug>|\\(' }).status, 0, 'an escaped bracket is a valid pattern');
  });

  // R4-SKGATE-04: verdict.sh does not know how many tests to expect; the skill says so and shows the option that checks it.
  test('gate-and-ci-verdict says that verdict.sh checks the expected number of tests only with -p, and its example works', (t) => {
    const skill = fs.readFileSync(path.join(SKILLS_DIR, 'gate-and-ci-verdict', 'SKILL.md'), 'utf8');
    const paragraph = skill.split('\n').find((line) => line.startsWith('`scripts/verdict.sh` implements'));
    const [, pattern] = /expected (?:number|count)[^`]*`-p '([^']+)'`/.exec(paragraph) ?? [];
    assert.ok(pattern, paragraph);
    const expected = verdict(t, ['-p', pattern, '--', 'echo', '412 passed in 9s']);
    if (!expected) return;
    assert.equal(expected.status, 0, expected.stdout);
    for (const fewer of ['3 passed in 1s', '1412 passed in 1s']) assert.equal(verdict(t, ['-p', pattern, '--', 'echo', fewer]).status, 1, fewer);
  });

  // R4-SKGATE-03: programs that write Windows line ends.
  test('verdict.sh and par_run.sh match a pattern that ends in $ also in a log with Windows line ends', (t) => {
    const zero = verdict(t, ['--', 'printf', '# tests 0\\r\\n']);
    if (!zero) return;
    assert.equal(zero.status, 1, zero.stdout);
    assert.match(zero.stdout, /0 tests ran/);
    const passing = verdict(t, ['-p', '^all passed$', '-z', '--', 'printf', 'all passed\\r\\n']);
    assert.equal(passing.status, 0, passing.stdout);
    assert.equal(verdict(t, ['-e', '^boom$', '--', 'printf', 'boom\\r\\n']).status, 1);
    const folder = makeFolder('crlf').replaceAll('\\', '/');
    const marked = run(bashPath, [PAR_RUN, folder, '1', `${folder}/out.txt`, "printf '%s\\r\\n' {}", 'boom'], { env: { ...process.env, TMPDIR: folder, VERDICT_ERROR_RE: '^boom$' } });
    assert.match(fs.readFileSync(`${folder}/out.txt`, 'utf8'), /^boom rc=0 err=1 /, marked.stdout + marked.stderr);
  });

  // R4-SKGATE-05: a mistake in the call is no failed run.
  test('verdict.sh exits 2 without a verdict for an option without a value, a bad time limit or a log it cannot write', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('call-mistakes').replaceAll('\\', '/');
    fs.writeFileSync(`${folder}/file`, '');
    const mistakes = [['-t'], ['-e'], ['-p'], ['-l'], ['-z'], ['-t', 'soon', '--', 'touch', `${folder}/ran`], ['-l', `${folder}/file/x.log`, '--', 'touch', `${folder}/ran`], ['-l', folder, '--', 'touch', `${folder}/ran`]];
    for (const args of mistakes) {
      const result = verdict(t, args);
      assert.equal(result.status, 2, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
      assert.doesNotMatch(result.stdout, /VERDICT/, args.join(' '));
      assert.match(result.stderr, /verdict\.sh/, args.join(' '));
    }
    assert.equal(fs.existsSync(`${folder}/ran`), false, 'the command did not run');
    const created = verdict(t, ['-t', '1.5m', '-l', `${folder}/new/deep/x.log`, '-z', '--', 'echo', 'hi']);
    assert.equal(created.status, 0, created.stdout + created.stderr);
    assert.equal(fs.readFileSync(`${folder}/new/deep/x.log`, 'utf8'), 'hi\n');
  });

  // R4-SKGATE-06: a stand-in for the cygpath of Git Bash; the file tools and PowerShell do not know its /tmp.
  test('verdict.sh prints the path of its log as cygpath -m gives it, also from repeat_run.sh', (t) => {
    if (!bashPath) return t.skip('bash is not available');
    const folder = makeFolder('native-path');
    fs.mkdirSync(path.join(folder, 'bin'));
    fs.writeFileSync(path.join(folder, 'bin', 'cygpath'), '#!/usr/bin/env bash\n[ "$1" = -m ] && echo "Q:/native/${2##*/}"\n', { mode: 0o755 });
    // The stand-in goes first inside bash: Git Bash puts its own /usr/bin before the PATH it is given.
    const env = { ...process.env, TMPDIR: folder, STAND_IN_BIN: path.join(folder, 'bin') };
    const runWithStandIn = (args) => run(bashPath, ['-c', 'PATH="$(cd "$STAND_IN_BIN" && pwd):$PATH" exec bash "$@"', 'bash', ...args], { env });
    const log = `${folder.replaceAll('\\', '/')}/named.log`;
    for (const [command, verdictWord] of [['true', 'PASS'], ['false', 'FAIL']]) {
      const { stdout } = runWithStandIn([VERDICT, '-l', log, '--', command]);
      assert.match(stdout, new RegExp(`^VERDICT ${verdictWord} \\(.*\\) log=Q:/native/named\\.log$`, 'm'));
    }
    assert.ok(fs.existsSync(log), 'the log itself is where -l says');
    const repeated = runWithStandIn([REPEAT_RUN, '1', '--', 'true']);
    assert.match(repeated.stdout, /^run 1\/1: VERDICT PASS .* log=Q:\/native\/repeat\.1\./m, repeated.stderr);
  });

  // R4-SKGATE-V1: the messages of vstest for a filter without a match; dotnet test exits 0 with them.
  test('verdict.sh fails a dotnet test run whose filter matches no test, unless another project ran tests', (t) => {
    const messages = [
      'No test matches the given testcase filter `FullyQualifiedName~Nmae` in C:\\src\\x.Tests.dll',
      'No tests matched the filter because it contains one or more properties that are not valid (Nmae). Specify filter expression containing valid properties and try again.',
    ];
    for (const message of messages) {
      const none = verdict(t, ['--', 'printf', '%s\\n', message]);
      if (!none) return;
      assert.equal(none.status, 1, `${message}: ${none.stdout}`);
      assert.match(none.stdout, /VERDICT FAIL .*0 tests/);
      for (const summary of ['     Passed: 20', 'Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20']) {
        const mixed = verdict(t, ['--', 'printf', '%s\\n', `${message}\n${summary}`]);
        assert.equal(mixed.status, 0, `${summary}: ${mixed.stdout}`);
      }
    }
    assert.equal(verdict(t, ['--', 'echo', 'the rule matches the filter']).status, 0, 'a line that is not the message');
  });
});
