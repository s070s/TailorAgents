// Checks the tech-guides of every client's scratch render (skills/tech-guides) for the audit findings S6-02 to S6-09: no link that leaves the
// skills folder, git.md commands the guard allows, a rebase command that opens no editor, no imperative project-setting
// bullets, no package-manager command without its condition, one Unity docs version. The last tests hold facts that were once wrong in a guide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

describeEachClient(ALL_CLIENTS, target => {
  const GUIDES_DIR = path.join(target.treeDir, 'skills', 'tech-guides');
  const GIT_TIMEOUT_MS = 30000;

  function guideFiles(dir = GUIDES_DIR) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return guideFiles(fullPath);
      return entry.name.endsWith('.md') ? [fullPath] : [];
    });
  }

  function readGuide(relativePath) {
    return fs.readFileSync(path.join(GUIDES_DIR, relativePath), 'utf8');
  }

  test('tech-guides: no relative link leaves the tech-guides folder (Codex installs skills away from hooks/)', () => {
    const leaving = [];
    for (const filePath of guideFiles()) {
      const text = fs.readFileSync(filePath, 'utf8');
      for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^[a-z]+:|^#/i.test(match[1])) continue;
        const resolved = path.resolve(path.dirname(filePath), match[1].split('#')[0]);
        if (path.relative(GUIDES_DIR, resolved).startsWith('..')) leaving.push(`${path.relative(GUIDES_DIR, filePath)} -> ${match[1]}`);
      }
    }
    assert.deepEqual(leaving, []);
  });

  test('tech-guides: git.md names no command the guard refuses (reset --hard ORIG_HEAD, stash, any git command of a Do or Fix cell)', () => {
    const text = readGuide(path.join('software', 'git.md'));
    assert.doesNotMatch(text, /reset --hard ORIG_HEAD/);
    assert.match(text, /reset --keep ORIG_HEAD/);
    assert.doesNotMatch(text, /stash/i);
    const advised = new Set();
    let adviceColumn = -1;
    for (const line of text.split('\n')) {
      const cells = line.startsWith('|') ? line.split(/(?<!\\)\|/).map(cell => cell.trim()) : [];
      const header = cells.findIndex(cell => cell === 'Do' || cell === 'Fix');
      if (header !== -1 || cells.length === 0) adviceColumn = header;
      else if (adviceColumn !== -1) for (const match of cells[adviceColumn].matchAll(/`(git [^`]+)`/g)) advised.add(match[1].replace(/<([^>]+)>/g, '$1'));
    }
    assert.ok(advised.has('git clean -nd') && advised.has('git rebase --onto new old'), [...advised].join('; '));
    const environment = hookEnvironment(makeScratchTemp('tech-guides-guard'));
    const verdictOf = command => spawnSync(process.execPath, [path.join(target.treeDir, 'hooks', 'cc', 'pre-bash.js')], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8', timeout: GIT_TIMEOUT_MS, env: environment,
    });
    assert.equal(verdictOf('git clean -fd').status, 2, 'the guard must run');
    const refused = [...advised].map(command => [command, verdictOf(command)]).filter(([, run]) => run.status !== 0).map(([command, run]) => `${command}: ${run.stderr}`);
    assert.deepEqual(refused, []);
    assert.doesNotMatch(text, /`-fd`/, 'the short form would not reach the check above');
  });

  test('tech-guides: the rebase command of git.md finishes without a todo editor', () => {
    const text = readGuide(path.join('software', 'git.md'));
    assert.ok(text.includes('git -c sequence.editor=: rebase -i --autosquash <base>'), 'git.md must name the non-interactive form');
    fs.mkdirSync(SCRATCH_BASE, { recursive: true });
    const scratchDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'tech-guides-git-'));
    const repoDir = path.join(scratchDir, 'repo');
    const homeDir = path.join(scratchDir, 'home');
    fs.mkdirSync(repoDir);
    fs.mkdirSync(homeDir);
    try {
      const git = (...args) => {
        const run = spawnSync('git', args, {
          cwd: repoDir,
          encoding: 'utf8',
          timeout: GIT_TIMEOUT_MS,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, GIT_EDITOR: 'false', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', HOME: homeDir, USERPROFILE: homeDir },
        });
        assert.equal(run.status, 0, `git ${args.join(' ')}: ${run.stderr}`);
        return run.stdout.trim();
      };
      const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
      git('init', '-q');
      fs.writeFileSync(path.join(repoDir, 'a.txt'), 'one\n');
      git('add', 'a.txt');
      git(...identity, 'commit', '-q', '-m', 'base');
      fs.writeFileSync(path.join(repoDir, 'b.txt'), 'two\n');
      git('add', 'b.txt');
      git(...identity, 'commit', '-q', '-m', 'second');
      fs.writeFileSync(path.join(repoDir, 'b.txt'), 'two fixed\n');
      git(...identity, 'commit', '-q', '-a', '--fixup', 'HEAD');
      git(...identity, '-c', 'sequence.editor=:', 'rebase', '-i', '--autosquash', 'HEAD~2');
      assert.equal(git('rev-list', '--count', 'HEAD'), '2');
    } finally {
      fs.rmSync(scratchDir, { recursive: true, force: true });
    }
  });

  test('tech-guides: C# and TypeScript project settings are conditions, not imperatives (existing builds stay unchanged)', () => {
    const imperative = /^- (Enable|Build with|Add|Run code-style)\b/m;
    for (const relativePath of [path.join('software', 'csharp-dotnet.md'), path.join('software', 'typescript-javascript.md')]) {
      assert.doesNotMatch(readGuide(relativePath), imperative, relativePath);
    }
    assert.match(readGuide(path.join('software', 'csharp-dotnet.md')), /new project or when the owner asks/);
    const settingRule = /^- (Compiler: |`(strict|noImplicitAny|noUncheckedIndexedAccess|exactOptionalPropertyTypes|noImplicitOverride|verbatimModuleSyntax|erasableSyntaxOnly)`)/;
    const settingRules = readGuide(path.join('software', 'typescript-javascript.md')).split('\n').filter(line => settingRule.test(line));
    assert.equal(settingRules.length, 8);
    for (const rule of settingRules) assert.match(rule, /new project.*owner/);
  });

  test('tech-guides: package-manager commands carry the lockfile condition', () => {
    assert.match(readGuide(path.join('software', 'python.md')), /uv\.lock/);
    const node = readGuide(path.join('full-stack', 'node.md'));
    assert.doesNotMatch(node, /Update the lockfile with `npm install`/);
    assert.match(node, /pnpm-lock\.yaml/);
  });

  test('tech-guides: bash.md warns that MSYS_NO_PATHCONV=1 breaks $HOME and says winpty is for human terminals', () => {
    const text = readGuide(path.join('command-line', 'bash.md'));
    assert.match(text, /\$HOME`\/`~` arguments reach a native program as `\/c\/Users/);
    assert.match(text, /agent shell has no tty/);
  });

  test('tech-guides: Unity docs links use one version, the one the Applies-to line names (6000.0)', () => {
    for (const relativePath of [path.join('games', 'unity.md'), path.join('games', 'game-dev.md')]) {
      const versions = [...readGuide(relativePath).matchAll(/docs\.unity\.com\/en-us\/engine\/([^/]+)\//g)].map(match => match[1]);
      assert.deepEqual([...new Set(versions)], ['6000.0'], relativePath);
    }
    const unity = readGuide(path.join('games', 'unity.md'));
    assert.match(unity, /^Applies to: Unity 6, checked against the 6000\.0 manual and script reference;/m);
    assert.doesNotMatch(unity, /quantized/, 'the 6000.0 page does not say it');
  });

  test('tech-guides: SKILL.md says cross-cutting guides are read for the touched topic only', () => {
    const text = fs.readFileSync(path.join(GUIDES_DIR, 'SKILL.md'), 'utf8');
    assert.match(text, /open a cross-cutting guide only for the topic the task touches/);
  });

  const guideIntro = () => fs.readFileSync(path.join(GUIDES_DIR, 'SKILL.md'), 'utf8').split(/^## /m)[0].replace(/\s+/g, ' ');

  test('tech-guides: SKILL.md names every section of guide-format.md, and runs Verify after the change without installing', () => {
    const sections = [...readGuide('guide-format.md').matchAll(/^## (.+?)\r?$/gm)].map(match => match[1]);
    assert.ok(sections.includes('Verify') && sections.length >= 7, sections.join());
    for (const section of sections) assert.ok(guideIntro().includes(section), `SKILL.md does not name ${section}`);
    assert.match(guideIntro(), /After the change read Verify and run those of its commands the project or PC already has \(install nothing\)/);
  });

  test('tech-guides: SKILL.md gives the command that lists where the sections of the guides start', () => {
    assert.ok(guideIntro().includes('`rg -n "^## " <guide> <guide>`'));
  });

  test('tech-guides: SKILL.md says what to read for a tech without a guide, and names the role card search that is installed', () => {
    const line = guideIntro().split('No guide for the tech:')[1];
    assert.ok(line, 'no such line');
    for (const part of ['cross-cutting guide', 'official docs', 'skill orchestrator', 'skill tech-stack-architect']) assert.ok(line.includes(part), part);
    assert.match(line, /orchestrator\/scripts\/org\.mjs" find <tech>/);
    assert.ok(fs.existsSync(path.join(target.treeDir, 'skills', 'orchestrator', 'scripts', 'org.mjs')));
  });

  test('tech-guides: testing.md says where TZ sets the zone, names .NET and the C runtime on Windows, and asks for a zone check inside the run', () => {
    const text = readGuide(path.join('cross-cutting', 'testing.md'));
    const verify = text.slice(text.indexOf('\n## Verify'));
    assert.match(verify, /On Windows .*\.NET ignores `TZ`/);
    assert.match(verify, /SetLocalTimeZone/);
    assert.match(verify, /Assert the zone inside the run/);
    assert.doesNotMatch(readGuide(path.join('cross-cutting', 'reliability-observability.md')), /TZ=UTC/, 'the how-to lives in testing.md only');
  });

  test('tech-guides: testing.md promises the argument check for autospec only, not for spec', () => {
    const text = readGuide(path.join('cross-cutting', 'testing.md'));
    assert.doesNotMatch(text, /doubles with `autospec`\/`spec`|without `spec`\/`autospec`/);
    assert.match(text, /`spec` alone checks only attribute names, not call arguments/);
  });

  test('tech-guides: the rebuild recipe of sqlite.md turns foreign keys on again after the commit', () => {
    const recipe = readGuide(path.join('databases', 'sqlite.md')).split('\n- ').find(bullet => bullet.includes('12-step rebuild')).replace(/\s+/g, ' ');
    assert.match(recipe, /`foreign_keys=OFF`, transaction.*`foreign_key_check`, commit, then `foreign_keys=ON`/);
  });

  test('tech-guides: nextjs.md names serverActions.allowedOrigins under experimental, the only place Next.js reads it', () => {
    const text = readGuide(path.join('full-stack', 'nextjs.md'));
    assert.match(text, /`experimental\.serverActions\.allowedOrigins`/);
    assert.doesNotMatch(text, /(?<!experimental\.)serverActions\.allowedOrigins/);
  });

  test('tech-guides: the git call node.md recommends does not read user input as an option', () => {
    const call = /`execFile\('git', \[([^\]]*)\]\)`/.exec(readGuide(path.join('full-stack', 'node.md')));
    assert.ok(call, 'node.md must show the execFile form');
    const argsFor = userInput => call[1].split(',').map(part => part.trim()).map(part => (part === 'userInput' ? userInput : part.replace(/^'|'$/g, '')));
    fs.mkdirSync(SCRATCH_BASE, { recursive: true });
    const scratchDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'tech-guides-node-'));
    try {
      const git = (...args) => spawnSync('git', args, {
        cwd: scratchDir,
        encoding: 'utf8',
        timeout: GIT_TIMEOUT_MS,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', HOME: scratchDir, USERPROFILE: scratchDir },
      });
      assert.equal(git('init', '-q').status, 0);
      assert.equal(git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'base').status, 0);
      const victim = path.join(scratchDir, 'victim.txt');
      fs.writeFileSync(victim, 'keep\n');
      git(...argsFor('--output=victim.txt'));
      assert.equal(fs.readFileSync(victim, 'utf8'), 'keep\n', 'git wrote over a file named by the input');
      const valid = git(...argsFor('HEAD'));
      assert.equal(valid.status, 0, valid.stderr);
      assert.match(valid.stdout, /base/);
    } finally {
      fs.rmSync(scratchDir, { recursive: true, force: true });
    }
  });

  test('tech-guides: godot.md says which nested resources a deep duplicate leaves shared and names DEEP_DUPLICATE_ALL', () => {
    const rule = readGuide(path.join('games', 'godot.md')).split('\n').find(line => line.startsWith('- `Resource.duplicate()`'));
    assert.match(rule, /duplicate_deep\(Resource\.DEEP_DUPLICATE_ALL\)/);
    assert.match(rule, /without a file path of their own/);
    assert.match(rule, /Before 4\.5/);
  });

  test('tech-guides: python.md offers no restricted unpickler for data from outside, only data-only formats', () => {
    const text = readGuide(path.join('software', 'python.md'));
    assert.doesNotMatch(text, /or a restricted unpickler|restricting[- ]globals|restrict `Unpickler\.find_class\(\)`|to the allow-list only if trusted/);
    assert.match(text, /`pickle\.load` on files from users or network \| `json` or another data-only format/);
    assert.match(text, /allow-list in `find_class\(\)` does not make untrusted data safe/);
  });

  test('tech-guides: bash.md names only the recursive ls as blocked, and ties the winpty advice to missing pseudo console support', () => {
    const lines = readGuide(path.join('command-line', 'bash.md')).split('\n');
    const blocked = lines.find(line => line.includes('as direct agent commands'));
    assert.match(blocked, /^- `find`, `wc` and `ls` are fine inside scripts;[^\n]*blocks `find`, `wc` and `ls -R` as direct agent commands/);
    const winpty = lines.find(line => line.includes('through `winpty`'));
    assert.match(winpty, /pseudo console support is off/);
    assert.match(winpty, /2\.54/);
  });

  test('tech-guides: the API guide keeps -00:00 readable (RFC 9557) and names every header a 304 repeats (RFC 9110)', () => {
    const text = readGuide(path.join('cross-cutting', 'architecture-api.md'));
    assert.match(text, /still accept `-00:00`/);
    const notModified = text.split('\n').find(line => line.startsWith('- `204` and `304`'));
    for (const header of ['ETag', 'Date', 'Content-Location', 'Vary', 'Cache-Control', 'Expires']) assert.ok(notModified.includes(`\`${header}\``), header);
    assert.doesNotMatch(readGuide(path.join('cross-cutting', 'reliability-observability.md')), /-00:00/, 'the offsets are explained in architecture-api.md only');
  });

  test('tech-guides: performance.md names the Python profilers of 3.15 and until when the old ones stay', () => {
    const lines = readGuide(path.join('cross-cutting', 'performance.md')).split('\n');
    const cost = lines.find(line => line.startsWith("- Know the profiler's own cost"));
    for (const name of ['3.15', '3.17', 'profiling.tracing']) assert.ok(cost.includes(name), name);
    assert.match(lines.find(line => line.startsWith('- `profiling.sampling`')), /3\.15/);
  });

  test('tech-guides: security.md asks for the check of the final path, and says from which .NET version XML classes are safe by default', () => {
    const lines = readGuide(path.join('cross-cutting', 'security.md')).split('\n');
    const traversal = lines.find(line => line.startsWith('- Path traversal:'));
    assert.match(traversal, /resolve the final path \(links included\) and refuse it unless it lies inside the base folder[^\n]*Path_Traversal_Prevention_Cheat_Sheet/);
    assert.match(lines.find(line => line.startsWith('- Stored files:')), /generate storage names yourself/);
    const xml = lines.find(line => line.includes('.NET XML classes'));
    assert.match(xml, /4\.5\.2/);
    assert.match(xml, /prohibit DTDs/);
  });

  test('tech-guides: ml-evaluation.md keeps the metric and calibration rules in Correctness, which SKILL.md always reads, not under Performance', () => {
    const text = readGuide(path.join('data-science', 'ml-evaluation.md'));
    const correctness = text.slice(text.indexOf('\n## Correctness'), text.indexOf('\n## Performance'));
    const performance = text.slice(text.indexOf('\n## Performance'), text.indexOf('\n## Security'));
    for (const rule of ['`average=`', '`zero_division`', '`CalibrationDisplay.from_estimator`', 'isotonic needs enough data', 'mean and spread of CV scores']) {
      assert.ok(correctness.includes(rule), `Correctness lacks ${rule}`);
      assert.ok(!performance.includes(rule), `Performance holds ${rule}`);
    }
  });

  test('tech-guides: no guide links to a documentation anchor or page that was renamed', () => {
    const renamed = ['#tunedthresholdclassifiercv-tuning-on-training-data-via-internal-cv', '#automated-fixes', '#inmemory-as-a-database-fake', '#tracking,-no-tracking', '#a-b-testing', 'user_guide/copy_on_write.html',
      'customize-the-%60webapplicationfactory%60', 'httprequest-httpresponse-body', 'use-%60ioptionssnapshot%60', "#httpcontext-isn't-thread-safe", 'with-%60ivalidatableobject%60',
      'fundamental-unity-types/class-scriptable-object'];
    const found = guideFiles().flatMap(filePath => {
      const text = fs.readFileSync(filePath, 'utf8');
      return renamed.filter(target => text.includes(target)).map(target => `${path.relative(GUIDES_DIR, filePath)}: ${target}`);
    });
    assert.deepEqual(found, []);
  });

  test('tech-guides: ef-core.md says SQLite throws on DateTimeOffset ordering, and that an unloaded navigation without lazy loading sends no query', () => {
    const text = readGuide(path.join('databases', 'ef-core.md')).replace(/\s+/g, ' ');
    assert.doesNotMatch(text, /\(evaluated on the client\)/);
    assert.match(text, /`DateTimeOffset`, `TimeSpan` or `ulong`: ordering throws `NotSupportedException`/);
    assert.doesNotMatch(text, /lazy or unloaded navigation/);
    assert.match(text, /null, empty or only partly filled and no query is sent/);
    assert.match(text, /\| Related data is null, empty or incomplete, no error \| High \|/);
  });

  test('tech-guides: postgresql.md says COPY ignores GENERATED ALWAYS, and names the cap on the autovacuum threshold of version 18', () => {
    const text = readGuide(path.join('databases', 'postgresql.md')).replace(/\s+/g, ' ');
    assert.match(text, /`COPY` always takes the given values/);
    assert.match(text, /\| Duplicate key from identity column after data load \|[^|]*\|[^|]*\|[^|]*`setval\(pg_get_serial_sequence\([^|]*not `COPY`/);
    assert.match(text, /PostgreSQL 18 caps[^.]*`autovacuum_vacuum_max_threshold`/);
  });

  test('tech-guides: sqlite.md names the versions that fix the WAL-reset bug, and the upsert form in place of INSERT OR REPLACE', () => {
    const text = readGuide(path.join('databases', 'sqlite.md')).replace(/\s+/g, ' ');
    const wal = text.split(' - ').find(bullet => bullet.startsWith('Use WAL'));
    for (const version of ['3.51.3', '3.50.7', '3.44.6']) assert.ok(wal.includes(version), version);
    assert.match(text, /\| Critical \| WAL-reset bug/);
    assert.match(text, /\| `INSERT OR REPLACE` to "update" \| `INSERT \.\.\. ON CONFLICT\(key\) DO UPDATE SET \.\.\.`/);
  });

  test('tech-guides: aspnet-core.md says which methods the antiforgery middleware checks, and that a silent IExceptionHandler gives an empty 500', () => {
    const text = readGuide(path.join('full-stack', 'aspnet-core.md'));
    assert.match(text, /Antiforgery middleware validates only POST, PUT and PATCH/);
    assert.match(text, /For DELETE[^\n]*`IAntiforgery\.ValidateRequestAsync`/);
    assert.match(text, /lets a POST become a GET or DELETE/);
    assert.match(text, /- An `IExceptionHandler` that returns `true`[^\n]*empty 500/);
    assert.match(text, /\| Empty 500 and no log entry \|/);
  });

  test('tech-guides: aspnet-core.md names the error of a sync body read, and the trusted proxies that forwarded headers need', () => {
    const lines = readGuide(path.join('full-stack', 'aspnet-core.md')).split('\n');
    const row = lines.find(line => line.startsWith('| `Synchronous operations are disallowed'));
    assert.match(row, /`ReadToEndAsync`/);
    assert.doesNotMatch(lines.join('\n'), /`UseForwardedHeaders` must come first/);
    const proxies = lines.find(line => line.includes('`KnownProxies`'));
    assert.match(proxies, /only loopback is trusted by default/);
  });

  test('tech-guides: html-css.md names the common triggers of a stacking context', () => {
    const rule = readGuide(path.join('full-stack', 'html-css.md')).split('\n').find(line => line.startsWith('- A stacking context is created by'));
    for (const trigger of ['translate', 'rotate', 'scale', 'backdrop-filter', 'perspective', 'mix-blend-mode', 'container-type', 'top layer']) assert.ok(rule.includes(trigger), trigger);
  });

  test('tech-guides: html-css.md, sql.md, aspnet-core.md and nextjs.md link the rules a cross-cutting guide holds', () => {
    const htmlCss = readGuide(path.join('full-stack', 'html-css.md'));
    assert.doesNotMatch(htmlCss, /Do not put links or buttons inside a `<label>`|\| Placeholder text instead of a label|\| `autocomplete="off"` on login|- Honor `prefers-reduced-motion/);
    assert.match(htmlCss, /`<label>`[^\n]*`autocomplete`[^\n]*`prefers-reduced-motion`[^\n]*\(\.\.\/cross-cutting\/ux-ui-accessibility\.md\)/);
    const securityLink = '[security](../cross-cutting/security.md)';
    for (const [file, start] of [
      ['databases/sql.md', 'Pass every value as a bound parameter'], ['databases/sql.md', 'Identifiers'], ['databases/sql.md', 'Dynamic SQL inside a stored procedure'],
      ['full-stack/aspnet-core.md', 'Keep stack traces'], ['full-stack/nextjs.md', 'Check ownership'],
    ]) {
      const rule = readGuide(file).replace(/\n {2}/g, ' ').split('\n').find(line => line.startsWith(`- ${start}`));
      assert.ok(rule?.includes(securityLink), `${file}: ${start}`);
    }
  });

  test('tech-guides: nextjs.md says which cache entries survive a deploy, and knows io() and partialPrefetching of 16.3', () => {
    const text = readGuide(path.join('full-stack', 'nextjs.md'));
    assert.doesNotMatch(text, /cache entries are scoped to one deployment/);
    assert.match(text, /durable handler[^\n]*reused after a deploy/);
    assert.match(text, /build id[^\n]*webpack builds[^\n]*`process\.env` dynamically/);
    assert.match(text, /`crypto\.randomUUID\(\)`[^\n]*`await io\(\)`[^\n]*16\.3/);
    assert.match(text, /`partialPrefetching`[^\n]*16\.3[^\n]*logs a warning/);
  });

  test('tech-guides: nextjs.md asks for the ownership check in actions, route handlers and pages', () => {
    const rule = readGuide(path.join('full-stack', 'nextjs.md')).split('\n').find(line => line.startsWith('- Check ownership'));
    for (const place of ['action', 'route handler', 'page']) assert.ok(rule.includes(place), place);
  });

  test('tech-guides: node.md says that node --test runs TypeScript files, and names the DEP0190 warning of Node 24', () => {
    const lines = readGuide(path.join('full-stack', 'node.md')).split('\n');
    const patterns = lines.find(line => line.includes('`node --test` runs files matching'));
    for (const name of ['.ts', '.mts', '.cts', '--no-strip-types']) assert.ok(patterns.includes(`\`${name}\``), name);
    assert.match(lines.find(line => line.includes('If `shell: true` is set')), /`DEP0190`[^\n]*v24\.0\.0/);
  });

  test('tech-guides: react.md gives the three causes of "Invalid hook call", and says which hydration mismatches React repairs', () => {
    const text = readGuide(path.join('full-stack', 'react.md'));
    const invalidCall = text.split('\n').find(line => line.startsWith('| ') && line.includes('"Invalid hook call"'));
    assert.match(invalidCall, /outside a component[^\n]*`react-dom` versions[^\n]*more than one copy of React[^\n]*`npm ls react`[^\n]*invalid-hook-call-warning/);
    assert.doesNotMatch(text, /mismatches that React does not patch/);
    assert.match(text, /- A text or element mismatch[^\n]*again on the client[^\n]*react-18-upgrade-guide[^\n]*attribute differences[^\n]*not patched[^\n]*\[hydrateroot\]/);
    assert.match(text, /- Architecture: keep state as local as it can be[^\n]*\[memo\]\[memo\]/);
  });

  test('tech-guides: godot.md does not say that a freed object differs from null', () => {
    const text = readGuide(path.join('games', 'godot.md'));
    assert.doesNotMatch(text, /Freed objects are not `null`/);
    assert.doesNotMatch(text, /not `== null`/);
    assert.match(text, /\| `x == null` to test a freed object \| `is_instance_valid\(x\)` \| The class reference asks for it \(\[Object\]\[object\]\)[^\n]*also true in Godot 4/);
  });

  test('tech-guides: c-cpp.md knows the MSVC versions of strcpy_s, the platforms of ThreadSanitizer and the linker defaults that /DEBUG changes', () => {
    const lines = readGuide(path.join('low-level', 'c-cpp.md')).split('\n');
    const annexK = lines.find(line => line.startsWith('- Annex K functions'));
    assert.doesNotMatch(annexK, /exist only if/);
    assert.match(annexK, /`__STDC_WANT_LIB_EXT1__`[^\n]*MSVC has its own versions without the macro/);
    assert.match(lines.find(line => line.startsWith('- ThreadSanitizer:')), /not for Windows targets[^\n]*WSL/);
    assert.match(lines.find(line => line.startsWith('- Profile a release build')), /`\/DEBUG \/OPT:REF \/OPT:ICF \/INCREMENTAL:NO`/);
  });

  test('tech-guides: rust.md quotes the "future cannot be sent" error as rustc prints it, without a code', () => {
    const row = readGuide(path.join('low-level', 'rust.md')).split('\n').find(line => line.includes('future cannot be sent between threads safely'));
    assert.match(row, /^\| error: future cannot be sent/);
    assert.match(row, /which is not `Send`/);
  });

  test('tech-guides: csharp-dotnet.md says that NuGet obeys TreatWarningsAsErrors, and that Dictionary.Remove is safe during foreach', () => {
    const lines = readGuide(path.join('software', 'csharp-dotnet.md')).split('\n');
    assert.doesNotMatch(lines.join('\n'), /affects only the C# compiler/);
    assert.match(lines.find(line => line.includes('`-warnaserror`')), /NuGet restore[^\n]*`NU1901` to `NU1904`[^\n]*`WarningsNotAsErrors`/);
    assert.match(lines.find(line => line.includes('Collection was modified')), /adding to a `Dictionary` \(its `Remove` and `Clear` are safe since \.NET Core 3\.0\)/);
  });

  test('tech-guides: git.md keeps filter-branch and filter-repo apart, and says that post-checkout sets the exit status', () => {
    const lines = readGuide(path.join('software', 'git.md')).split('\n');
    assert.deepEqual(lines.filter(line => line.includes('filter-repo') && line.includes('refs/original')), []);
    for (const line of lines.filter(entry => entry.includes('`refs/original`'))) assert.match(line, /`git filter-branch`/);
    assert.match(lines.find(line => line.startsWith('- `git filter-repo`')), /prunes the old objects at once[^\n]*fresh clone[^\n]*backup clone/);
    assert.match(lines.find(line => line.includes('`post-*` hooks')), /exit status of `post-checkout` becomes that of `git switch`\/`git checkout`/);
  });

  test('tech-guides: pyside6-qt.md gives the deadlock of one thread as a reason against BlockingQueuedConnection only', () => {
    const row = readGuide(path.join('software', 'pyside6-qt.md')).split('\n').find(line => line.startsWith('| ') && line.includes('in one thread deadlocks'));
    assert.match(row, /^\| `BlockingQueuedConnection` between objects of one thread \|[^|]*`QueuedConnection`/);
  });

  test('tech-guides: every python.md rule on the locale encoding names the version it holds for (UTF-8 mode is the default from 3.15)', () => {
    const rules = readGuide(path.join('software', 'python.md')).split('\n').filter(line => /^- .*(locale encoding|follows the locale|UTF-8 mode \(`-X utf8`)/.test(line));
    assert.equal(rules.length, 4);
    for (const rule of rules) assert.match(rule, /3\.15/);
  });

  test('tech-guides: typescript-javascript.md says since when strict is the default', () => {
    const rule = readGuide(path.join('software', 'typescript-javascript.md')).split('\n').find(line => line.startsWith('- `strict`'));
    assert.match(rule, /default since TypeScript 6\.0; in 5\.x it is off unless set/);
  });
});
