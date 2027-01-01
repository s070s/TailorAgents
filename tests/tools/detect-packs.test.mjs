// tools/detect-packs.mjs: the parts proposed for a repo, from its files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { detectPacks } from '../../tools/detect-packs.mjs';
import { REPO_DIR, makeScratchTemp } from '../support/rendered-clients.mjs';

const PACKS = JSON.parse(fs.readFileSync(path.join(REPO_DIR, 'clients', 'claude', 'repo', 'packs.json'), 'utf8'));

function detect(files) {
  const repoDir = makeScratchTemp('detect');
  assert.equal(spawnSync('git', ['init', '-q', repoDir]).status, 0);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoDir, name)), { recursive: true });
    fs.writeFileSync(path.join(repoDir, name), text);
  }
  const found = detectPacks(repoDir);
  for (const pack of found.packs) assert.ok(Object.hasOwn(PACKS, pack), pack);
  return found;
}

const manyFiles = (extension, number) => Object.fromEntries(Array.from({ length: number }, (_, index) => [`src/file${index}.${extension}`, '']));
const packageWith = (...libraries) => JSON.stringify({ dependencies: Object.fromEntries(libraries.map(name => [name, '1'])) });

const CASES = [
  ['an empty repo', {}, ['core'], {}],
  ['.NET without a web project', { 'App.sln': '', 'src/App/App.csproj': '<Project Sdk="Microsoft.NET.Sdk">' }, ['core', 'dotnet'], {}],
  ['ASP.NET Core', { 'App.slnx': '', 'src/Web/Web.csproj': '\uFEFF<Project Sdk="Microsoft.NET.Sdk.Web">' }, ['core', 'dotnet', 'aspnet', 'web'], {}],
  ['a Node tool', { 'package.json': '{"engines":{"node":">=24"}}' }, ['core', 'node'], { NODE_MAJOR: '24' }],
  ['Next.js, the version file first', { '.nvmrc': 'v22.3.0\n', 'package.json': packageWith('next', 'react') }, ['core', 'node', 'nextjs', 'web'], { NODE_MAJOR: '22' }],
  ['React in a folder of a .NET repo', { 'App.sln': '', 'web/package.json': packageWith('react') }, ['core', 'dotnet', 'node', 'react', 'web'], {}],
  ['a browser game', { 'index.html': '', 'package.json': packageWith('three') }, ['core', 'game', 'web-game'], {}],
  ['Godot', { 'project.godot': 'config_version=5\nconfig/features=PackedStringArray("4.7", "GL Compatibility")\n' }, ['core', 'game', 'godot'], { GODOT_VERSION: '4.7' }],
  ['Unity, whose solution files are its own', { 'ProjectSettings/ProjectVersion.txt': '', 'Assembly-CSharp.csproj': '', 'Assets/Templates/index.html': '' }, ['core', 'game', 'unity'], {}],
  ['a static site', { 'site/index.html': '' }, ['core', 'web'], {}],
  ['Python with a project file', { 'pyproject.toml': '' }, ['core', 'python'], {}],
  ['Python scripts only', manyFiles('py', 5), ['core', 'python'], {}],
  ['helper scripts beside another technology', { 'App.sln': '', ...manyFiles('py', 9) }, ['core', 'dotnet'], {}],
  ['a broken package.json', { 'package.json': '{' }, ['core', 'node'], {}],
];
for (const [name, files, packs, setup] of CASES) {
  test(name, () => {
    const found = detect(files);
    assert.deepEqual([found.packs.toSorted(), found.setup], [packs.toSorted(), setup]);
  });
}

test('ignored files, examples and the agent set-up do not count', () => {
  const found = detect({ '.gitignore': 'build/\n', 'build/package.json': '{}', 'examples/one/package.json': '{}', '.claude/hooks/package.json': '{}', 'node_modules/x/package.json': '{}' });
  assert.deepEqual(found.packs, ['core']);
});

test('PowerShell scripts add their guide and rules', () => {
  const found = detect(manyFiles('ps1', 5));
  assert.deepEqual([found.guides, found.rules], [['command-line/powershell'], ['powershell']]);
});

test('each pack names the file it was seen in', () => {
  assert.deepEqual(detect({ 'src/App.csproj': '', 'App.sln': '' }).reasons, { dotnet: 'App.sln' });
});
