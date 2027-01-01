// Proposes the parts of clients/claude/repo/packs.json for a repo from its own files. Usage:
//   node tools/detect-packs.mjs <repo folder>
// Prints { packs, guides, rules, setup, reasons }: what .claude/tailor-agents.json could hold, and the file each pack was
// seen in. It reads only file names git knows (ignored files never count) and the few project files named below. The
// packs client-site and planning say what a repo is for, which no file shows: they are never proposed.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isMainModule } from './main-module.mjs';

const MAX_LISTING_BYTES = 256 * 1024 * 1024;
// a project file in one of these folders belongs to an example, a copy or the agent set-up, not to the repo's own work
const SKIPPED_FOLDER = /(^|\/)(\.claude|\.agents|\.github|\.codex|\.opencode|node_modules|vendor|third[_-]?party|fixtures|examples?|samples?)\//i;
const GAME_LIBRARIES = ['phaser', 'three', 'pixi.js', '@babylonjs/core', 'babylonjs', 'excalibur', 'kaplay', 'playcanvas'];
const WEB_SDK = /Sdk\s*=\s*"Microsoft\.NET\.Sdk\.(Web|BlazorWebAssembly)"/;
const GODOT_FEATURE_VERSION = /^config\/features\s*=.*?"(\d+\.\d+)"/m;
// fewer scripts than this are helpers of another technology
const MIN_SCRIPT_FILES = 5;

// The repo's files, those nearest the top first: they describe the repo best.
function listFiles(repoDir) {
  const result = spawnSync('git', ['-C', repoDir, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: MAX_LISTING_BYTES });
  if (result.status !== 0) throw new Error(`${repoDir}: git ls-files failed: ${(result.stderr ?? '').trim()}`);
  const depth = name => name.split('/').length;
  return result.stdout.split('\0').filter(name => name && !SKIPPED_FOLDER.test(name)).sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
}

function readText(repoDir, name) {
  try {
    return fs.readFileSync(path.join(repoDir, name), 'utf8').replace(/^\uFEFF/, '');
  } catch {
    // listed by git but not on disk
    return '';
  }
}

function readPackage(repoDir, name) {
  try {
    return JSON.parse(readText(repoDir, name));
  } catch {
    return {};
  }
}

function nodeMajor(repoDir, files, packages) {
  const versionFile = files.find(name => /^(\.nvmrc|\.node-version)$/.test(name));
  const text = versionFile ? readText(repoDir, versionFile) : String(packages.find(({ json }) => json.engines?.node)?.json.engines.node ?? '');
  return /\d+/.exec(text)?.[0];
}

function packsOfPackage(json) {
  const libraries = Object.keys({ ...json.dependencies, ...json.devDependencies });
  if (libraries.some(library => GAME_LIBRARIES.includes(library))) return ['game', 'web-game'];
  if (libraries.includes('next')) return ['node', 'nextjs', 'web'];
  return libraries.includes('react') ? ['node', 'react', 'web'] : ['node'];
}

export function detectPacks(repoDir) {
  const files = listFiles(repoDir);
  const reasons = {};
  const add = (pack, file) => { if (file) reasons[pack] ??= file; };
  const find = pattern => files.find(name => pattern.test(name));
  const hasScripts = pattern => files.filter(name => pattern.test(name)).length >= MIN_SCRIPT_FILES;
  const setup = {};

  const unityFile = find(/(^|\/)ProjectSettings\/ProjectVersion\.txt$/);
  const godotFile = find(/(^|\/)project\.godot$/);
  add('game', unityFile ?? godotFile);
  add('unity', unityFile);
  add('godot', godotFile);
  const godotVersion = godotFile && GODOT_FEATURE_VERSION.exec(readText(repoDir, godotFile))?.[1];
  if (godotVersion) setup.GODOT_VERSION = godotVersion;

  // Unity writes solution files of its own
  if (!unityFile) {
    add('dotnet', find(/\.(slnx?|csproj|fsproj)$/i));
    const webProject = files.find(name => /\.csproj$/i.test(name) && WEB_SDK.test(readText(repoDir, name)));
    add('aspnet', webProject);
    add('web', webProject);
  }

  const packages = files.filter(name => /(^|\/)package\.json$/.test(name)).map(name => ({ name, json: readPackage(repoDir, name) }));
  for (const { name, json } of packages) for (const pack of packsOfPackage(json)) add(pack, name);
  const major = nodeMajor(repoDir, files, packages);
  if (major && (reasons.node || reasons['web-game'])) setup.NODE_MAJOR = major;
  if (!reasons.game) add('web', find(/(^|\/)index\.html$/));

  add('python', find(/(^|\/)(pyproject\.toml|requirements[\w.-]*\.txt)$/));
  if (Object.keys(reasons).length === 0 && hasScripts(/\.py$/)) add('python', find(/\.py$/));
  const usesPowerShell = hasScripts(/\.ps1$/i);
  return {
    packs: ['core', ...Object.keys(reasons)],
    guides: usesPowerShell ? ['command-line/powershell'] : [],
    rules: usesPowerShell ? ['powershell'] : [],
    setup,
    reasons,
  };
}

function main(args) {
  if (args.length !== 1) {
    console.error('usage: node tools/detect-packs.mjs <repo folder>');
    return 2;
  }
  try {
    console.log(JSON.stringify(detectPacks(path.resolve(args[0])), null, 2));
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
