// core/skills/orient: scripts/map.mjs (the skeleton of a project map) on small fixture projects, and the texts that keep
// one map per project. The script holds no slots, so it runs from core/ like tests/core/workflow.test.mjs does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_DIR, SCRATCH_BASE } from '../support/rendered-clients.mjs';
import { readFrontmatter, readJson, skillFiles } from '../support/tree-files.mjs';

const SKILLS_DIR = path.join(REPO_DIR, 'core', 'skills');
const SCRIPT_PATH = path.join(SKILLS_DIR, 'orient', 'scripts', 'map.mjs');
const GIT_IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false'];
// The longest output the script may print without --max-lines.
const DEFAULT_MAX_LINES = 160;
const MAX_LINE_CHARS = 220;

// Runs the body with a new project folder (a space in its path) that holds the given files.
function withProject(files, testBody) {
  return () => {
    const folder = path.join(SCRATCH_BASE, `map dir-${crypto.randomBytes(6).toString('hex')}`);
    const write = (name, text) => {
      const filePath = path.join(folder, name);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, text);
    };
    fs.mkdirSync(folder, { recursive: true });
    for (const [name, text] of Object.entries(files)) write(name, text);
    // no repository above the scratch folder may be found
    const env = { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(folder) };
    const git = (...args) => {
      const result = spawnSync('git', ['-C', folder, ...GIT_IDENTITY, ...args], { encoding: 'utf8', env });
      assert.equal(result.status, 0, result.stderr);
    };
    const map = (...args) => spawnSync(process.execPath, [SCRIPT_PATH, folder, ...args], { encoding: 'utf8', env });
    try {
      testBody({ folder, write, git, map });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
    }
  };
}

function passed(result) {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// The lines below "## <title>", up to the next section.
function section(output, title) {
  const part = output.split(/^## /m).find((text) => text.startsWith(title));
  assert.ok(part, `no section "${title}" in:\n${output}`);
  return part;
}

const WEB_APP = {
  '.gitignore': 'node_modules/\ndist/\n.env\nlocal-notes/\n',
  'package.json': JSON.stringify({ name: 'shop', main: 'src/index.js', scripts: { build: 'vite build', test: 'vitest run' } }),
  'package-lock.json': '{}',
  'vite.config.js': 'export default {};',
  'README.md': '# Shop\n',
  'src/index.js': 'start();\n',
  'src/cart/total.js': 'export const total = 1;\n',
  'src/cart/total.test.js': 'test();\n',
  'tests/smoke.test.js': 'test();\n',
  'node_modules/left-pad/index.js': 'x',
  'dist/bundle.js': 'x',
  'local-notes/idea.md': 'x',
  '.env': 'API_KEY=not-a-real-value-123',
  'justfile': 'default: build\n\n# builds it\nbuild target="all":\n  vite build\n\n_hidden:\n  echo\n\nname := "x"\n',
};

test('a git repo: entry points, scripts and tests are listed, ignored and generated folders only by name', withProject(WEB_APP, ({ git, map }) => {
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'start');
  const output = passed(map());
  assert.match(output, /^# Map skeleton: map dir-/);
  assert.match(output, /git repository at [0-9a-f]{7,}/);
  assert.match(section(output, 'Entry points'), /src\/index\.js \(main in package\.json\)/);
  assert.match(section(output, 'Scripts and tasks'), /package\.json: build, test/);
  assert.match(section(output, 'Scripts and tasks'), /justfile: default, build$/m);
  assert.match(section(output, 'Tests'), /2 test files/);
  assert.match(section(output, 'Tests'), /tests\//);
  assert.match(section(output, 'Configuration'), /vite\.config\.js/);
  assert.match(section(output, 'Folders'), /src\/cart\//);
  const leftOut = section(output, 'Left out');
  for (const name of ['node_modules/', 'dist/', 'local-notes/', 'package-lock.json']) assert.ok(leftOut.includes(name), `${name} in ${leftOut}`);
  assert.doesNotMatch(section(output, 'Folders'), /node_modules|dist|local-notes/);
  assert.doesNotMatch(output, /left-pad|bundle\.js|idea\.md/);
}));

test('a secret file is named and its content never shows, tracked, ignored or outside git', withProject({
  ...WEB_APP, 'deploy/server.pem': 'PEM-CONTENT-456', 'deploy/run.sh': 'echo\n', '.env.example': 'API_KEY=\n',
}, ({ git, map }) => {
  const plain = passed(map());
  git('init', '-q');
  git('add', '-A');
  for (const output of [plain, passed(map())]) {
    const secrets = section(output, 'Secret files');
    assert.match(secrets, /^- \.env$/m);
    assert.match(secrets, /^- deploy\/server\.pem$/m);
    assert.doesNotMatch(secrets, /example/);
    assert.doesNotMatch(output, /not-a-real-value-123|PEM-CONTENT-456/);
  }
}));

test('a folder that is no git repository gets the same skeleton', withProject(WEB_APP, ({ map }) => {
  const output = passed(map());
  assert.match(output, /no git repository/);
  assert.match(section(output, 'Entry points'), /src\/index\.js/);
  assert.match(section(output, 'Left out'), /node_modules\//);
  assert.doesNotMatch(output, /left-pad|bundle\.js/);
}));

test('several projects in one folder are listed each, a nested repository with its own ignore rules', withProject({
  'web/package.json': '{ "name": "web", "scripts": { "dev": "vite" } }',
  'web/src/main.ts': 'x',
  'api/Api.csproj': '<Project />',
  'api/Program.cs': 'x',
  'api/bin/Debug/Api.dll': 'x',
  'tool/pyproject.toml': '[project]\nname = "tool"\n\n[project.scripts]\ntool-run = "tool.cli:main"\n\n[build-system]\nrequires = []\n',
  'tool/src/__main__.py': 'x',
  'tool/.gitignore': 'private/\n',
  'tool/private/note.txt': 'x',
}, ({ folder, map }) => {
  assert.equal(spawnSync('git', ['init', '-q', path.join(folder, 'tool')]).status, 0);
  const output = passed(map());
  const projects = section(output, 'Projects');
  assert.match(projects, /^- web\/ \(package\.json\)/m);
  assert.match(projects, /^- api\/ \(Api\.csproj\)/m);
  assert.match(projects, /^- tool\/ \(pyproject\.toml, own git repository\)/m);
  assert.match(section(output, 'Entry points'), /api\/Program\.cs/);
  assert.match(section(output, 'Entry points'), /tool\/src\/__main__\.py/);
  assert.match(section(output, 'Scripts and tasks'), /tool\/pyproject\.toml: tool-run$/m);
  assert.match(section(output, 'Left out'), /api\/bin\//);
  assert.match(section(output, 'Left out'), /tool\/private\//);
  assert.doesNotMatch(output, /Api\.dll|note\.txt/);
}));

test('a tracked bin folder with sources is no generated folder', withProject({ 'package.json': '{ "bin": { "cli": "./bin/cli.js" } }', 'bin/cli.js': 'x' }, ({ map }) => {
  const output = passed(map());
  assert.match(section(output, 'Entry points'), /bin\/cli\.js \(bin in package\.json\)/);
  assert.match(section(output, 'Folders'), /bin\//);
}));

test('a large project stays within the line limit and says what was cut', withProject({}, ({ write, map }) => {
  for (let index = 0; index < 400; index += 1) write(`module-${index}/part/file-${index}.js`, 'x');
  write(`${'long-'.repeat(30)}name/file.js`, 'x');
  const output = passed(map());
  const lines = output.trimEnd().split('\n');
  assert.ok(lines.length <= DEFAULT_MAX_LINES, `${lines.length} lines`);
  for (const line of lines) assert.ok(line.length <= MAX_LINE_CHARS, line);
  assert.match(section(output, 'Folders'), /and \d+ more/);
  assert.ok(passed(map('--max-lines', '60')).trimEnd().split('\n').length <= 60);
}));

test('--against names what a map document misses and what is gone', withProject({
  'src/a.js': 'x', 'src/deep/part/b.js': 'x', 'docs/guide.md': 'x', 'jobs/run.js': 'x',
  'docs/MAP.md': '# Map\n\n| `src/` | code |\n| `docs/` | texts |\n| `part/b.js` | below src |\n| `deep/` | below src |\n| `old/part.js` | was moved |\n\nRun `npm test` and read `https://example.invalid/a/b`.\n',
}, ({ folder, map }) => {
  const result = passed(map('--against', path.join(folder, 'docs', 'MAP.md')));
  assert.match(result, /^gone: old\/part\.js$/m);
  assert.match(result, /^not in the map: jobs\/$/m);
  assert.doesNotMatch(result, /src\/|part\/b|deep|npm test|example\.invalid/);
}));

test('--against says when the map is complete', withProject({ 'src/a.js': 'x', 'MAP.md': '`src/a.js`\n' }, ({ folder, map }) => {
  assert.equal(passed(map('--against', path.join(folder, 'MAP.md'))), 'map: every main folder is named and every path exists\n');
}));

test('the script changes nothing', withProject(WEB_APP, ({ folder, git, map }) => {
  git('init', '-q');
  const list = () => fs.readdirSync(folder, { recursive: true }).map((name) => `${name} ${fs.statSync(path.join(folder, name)).mtimeMs}`).sort();
  const before = list();
  passed(map());
  assert.deepEqual(list(), before);
}));

test('bad arguments end with one line and exit 2, a missing folder or map file with exit 1', withProject({}, ({ folder, map }) => {
  for (const [args, status] of [[['--nope'], 2], [['--max-lines', 'x'], 2], [['--max-lines', '5'], 2], [['--against'], 2], [['--against', path.join(folder, 'no.md')], 1]]) {
    const result = map(...args);
    assert.equal(result.status, status, args.join(' '));
    assert.equal(result.stderr.trimEnd().split('\n').length, 1, result.stderr);
  }
  const missing = spawnSync(process.execPath, [SCRIPT_PATH, path.join(folder, 'none')], { encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /^map: no such folder: /);
}));

test('orient alone has the trigger "map a repo", and its neighbours point to it instead of making a second map', () => {
  const descriptions = skillFiles(SKILLS_DIR).map((filePath) => readFrontmatter(filePath));
  const withMap = descriptions.filter((fields) => /\bmap (a|the|this) /i.test(fields.description)).map((fields) => fields.name);
  assert.deepEqual(withMap, ['orient']);
  const textOf = (skill) => fs.readFileSync(path.join(SKILLS_DIR, skill, 'SKILL.md'), 'utf8');
  for (const skill of ['project-conventions', 'find-and-search', 'repomix']) assert.match(textOf(skill), /skill orient/, skill);
  assert.match(textOf('orient'), /ARCHITECTURE\.md/);
  assert.ok(readJson(path.join(SKILLS_DIR, 'orient', 'evals', 'evals.json')).evals.length >= 3);
});
