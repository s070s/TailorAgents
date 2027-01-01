// Installs the Claude Code set-up into repos, for cloud sessions (they see only what a repo holds). Usage:
//   node tools/install-repo.mjs <repo folder> [<repo folder> ...] [--dry-run]
// Each repo chooses its parts in .claude/tailor-agents.json:
//   { "packs": ["core", "dotnet"], "skills": [], "agents": [], "guides": [], "rules": [], "without": [], "setup": { "NODE_MAJOR": "24" } }
// packs are the technology sets of clients/claude/repo/packs.json; the lists add single parts, `without` takes names out.
// The tree is the render of the claude client; what differs in a repo:
//   CLAUDE.md -> .claude/rules/tailor-agents.md after clients/claude/repo/rules-preface.md; project/ -> .claude/tailor-agents/project/
//   settings.json: only env, attribution, outputStyle, permissions.deny and the hooks, merged into the repo's own file;
//   each hook starts through .claude/hooks/cloud-hook.cjs, which does nothing outside a cloud session
//   agents: the sections "For every helper" and "For <agent>" of .claude/project-profile.md are added to each helper
//   .claude/cloud-setup.sh: the toolchain steps of the packs; .mcp.json: their documentation servers
// .claude/tailor-agents.lock.json records the hash of every installed file: a later run updates the files nobody changed,
// removes those no longer chosen, and keeps and names a file the repo has of its own or has changed.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isMainModule } from './main-module.mjs';
import { REPO_DIR, RenderError, collectFiles, readManifest, readPhrases, renderFiles } from './render.mjs';

const CLIENT = 'claude';
const SOURCE_DIR = path.join(REPO_DIR, 'clients', CLIENT, 'repo');
const CONFIG_FILE = '.claude/tailor-agents.json';
const LOCK_FILE = '.claude/tailor-agents.lock.json';
const SETTINGS_FILE = '.claude/settings.json';
const LOCAL_SETTINGS_FILE = '.claude/settings.local.json';
const PROFILE_FILE = '.claude/project-profile.md';
const MCP_FILE = '.mcp.json';
const RULES_FILE = '.claude/rules/tailor-agents.md';
const LAUNCHER = 'cloud-hook.cjs';
// the hooks are CommonJS, also in a repo whose package.json says "type": "module"
const HOOKS_PACKAGE_FILE = '.claude/hooks/package.json';
const HOOKS_PACKAGE = { type: 'commonjs' };
const LAUNCHER_PATH = `/.claude/hooks/${LAUNCHER}`;
// No `args` and no shell variable: Copilot CLI reads .claude/settings.json too, ignores `args` and runs `command` in
// PowerShell on Windows; a `node` without its script fails there, and a failing hook refuses every tool call.
const LAUNCHER_COMMAND = `node -e "require((process.env.CLAUDE_PROJECT_DIR||process.cwd())+'${LAUNCHER_PATH}')"`;
const SETUP_HOOK_TIMEOUT_S = 300;
// the values of a cloud session's Linux container; cloud-hook.cjs links the skills folder there
const CLOUD_PHRASES = { temp: '/tmp/claude', 'skills-dir': '$HOME/.claude/tailor-agents/skills' };
const PART_LISTS = ['skills', 'agents', 'guides', 'rules'];
const CONFIG_KEYS = [...PART_LISTS, 'packs', 'without', 'setup'];
const KEPT_SETTINGS = ['env', 'attribution', 'outputStyle'];
// sweep.js stops leftover processes of a PC; a container is thrown away
const PC_ONLY_HOOKS = new Set(['sweep.js']);
const HOOK_COMMAND = /hooks\/cc\/([\w-]+\.js)"/;
const GUIDE_FILE = /^skills\/tech-guides\/(.+\/.+)\.md$/;
const GUIDE_LINK = /\]\(([^)]+\/[^)]+)\.md\)/;
const INDEXED_SKILL_ROW = /^\| ([a-z0-9-]+) \|/;
// shell scripts need LF on Linux, whatever the repo's own rule is
const ATTRIBUTES_FILE = '.claude/.gitattributes';
const ATTRIBUTES_TEXT = '*.sh text eol=lf\n';
const USAGE_TEXT = 'usage: node tools/install-repo.mjs <repo folder> [<repo folder> ...] [--dry-run]';

class InstallError extends Error {}

function readJsonFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new InstallError(`${filePath}: ${error.message}`);
  }
}

const toJson = value => `${JSON.stringify(value, null, 2)}\n`;
// Line endings do not count: a checkout may turn LF into CRLF.
// The prefix keeps secret scanners quiet: a bare hash beside a file name with "secret" or "key" in it looks like a key.
const hashOf = content => `sha256:${crypto.createHash('sha256').update(content.toString('latin1').replace(/\r\n/g, '\n'), 'latin1').digest('hex')}`;

// The chosen parts: every list of the packs plus the repo's own, without the names in `without`.
export function choosePart(config, packs) {
  for (const key of Object.keys(config)) if (!CONFIG_KEYS.includes(key)) throw new InstallError(`${CONFIG_FILE}: unknown key ${key}`);
  const unknownPack = (config.packs ?? []).find(name => !Object.hasOwn(packs, name));
  if (unknownPack) throw new InstallError(`${CONFIG_FILE}: no pack ${unknownPack} (packs: ${Object.keys(packs).join(', ')})`);
  const chosenPacks = (config.packs ?? []).map(name => packs[name]);
  const without = new Set(config.without ?? []);
  const mcpServers = Object.assign({}, ...chosenPacks.map(pack => pack.mcpServers ?? {}));
  for (const name of without) delete mcpServers[name];
  const chosen = { setup: [...new Set(chosenPacks.flatMap(pack => pack.setup ?? []))], mcpServers };
  for (const list of PART_LISTS) {
    const names = [...chosenPacks.flatMap(pack => pack[list] ?? []), ...(config[list] ?? [])];
    chosen[list] = new Set(names.filter(name => !without.has(name)));
  }
  return chosen;
}

function renderForCloud() {
  const manifest = readManifest(CLIENT);
  const phrases = new Map([...readPhrases(manifest), ...Object.entries(CLOUD_PHRASES)]);
  return renderFiles(collectFiles(manifest), phrases, manifest.phrases);
}

// A name in the choice that the render does not have is a typing mistake, never skipped in silence.
function requireKnownParts(chosen, rendered) {
  const fileOf = {
    skills: name => `skills/${name}/SKILL.md`, agents: name => `agents/${name}.md`,
    guides: name => `skills/tech-guides/${name}.md`, rules: name => `rules/${name}.md`,
  };
  for (const list of PART_LISTS) {
    for (const name of chosen[list]) if (!rendered.has(fileOf[list](name))) throw new InstallError(`${CONFIG_FILE}: no ${list} entry ${name}`);
  }
}

// The path in the repo of a rendered file, or null when the repo does not get it.
function repoPathOf(installedPath, chosen) {
  const [top, name] = installedPath.split('/');
  const guide = GUIDE_FILE.exec(installedPath);
  if (guide) return chosen.skills.has('tech-guides') && chosen.guides.has(guide[1]) ? `.claude/${installedPath}` : null;
  if (top === 'hooks' || top === 'scripts') return `.claude/${installedPath}`;
  if (top === 'project') return `.claude/tailor-agents/${installedPath}`;
  if (top === 'skills') return chosen.skills.has(name) ? `.claude/${installedPath}` : null;
  if (top === 'agents' || top === 'rules') return chosen[top].has(path.basename(name, '.md')) ? `.claude/${installedPath}` : null;
  return null;
}

// The guide table of tech-guides without the guides the repo does not get, and without a section left empty.
export function filterGuideTable(text, guides) {
  const sections = text.split(/^(?=## )/m).map(section => {
    const lines = section.split('\n');
    const kept = lines.filter(line => !GUIDE_LINK.test(line) || guides.has(GUIDE_LINK.exec(line)[1]));
    const hadGuides = lines.some(line => GUIDE_LINK.test(line));
    return hadGuides && !kept.some(line => GUIDE_LINK.test(line)) ? '' : kept.join('\n');
  });
  return sections.join('');
}

// The sections of the project profile a helper needs: an agent starts without the main session's context.
export function helperFacts(profileText, agent) {
  const wanted = ['for every helper', `for ${agent}`];
  return profileText.replace(/\r\n/g, '\n').split(/^(?=## )/m)
    .filter(section => wanted.includes((/^## (.+)/.exec(section)?.[1] ?? '').trim().toLowerCase()))
    .map(section => section.replace(/^## .+\n+/, '').trim()).filter(Boolean).join('\n\n');
}

function adaptText(repoPath, text, chosen, profileText) {
  // the repo's own copies of the rules and helpers, not a config dir the cloud does not have
  const adapted = text.replace(/~\/\.claude\/(rules|agents)\//g, '.claude/$1/');
  if (repoPath === '.claude/skills/tech-guides/SKILL.md') return filterGuideTable(adapted, chosen.guides);
  if (!repoPath.startsWith('.claude/agents/')) return adapted;
  const facts = helperFacts(profileText, path.basename(repoPath, '.md'));
  return facts === '' ? adapted : `${adapted.trimEnd()}\n\n## This repo\n\n${facts}\n`;
}

// The rendered hooks as launcher calls that read the same in bash, PowerShell and cmd.
export function cloudHooks(hooks, hasSetup) {
  const result = {};
  for (const [event, entries] of Object.entries(hooks)) {
    for (const entry of entries) {
      const handlers = entry.hooks.map(handler => [HOOK_COMMAND.exec(handler.command)?.[1], handler])
        .filter(([file]) => file && !PC_ONLY_HOOKS.has(file))
        .map(([file, handler]) => ({ ...handler, command: `${LAUNCHER_COMMAND} ${file}` }));
      if (handlers.length > 0) (result[event] ??= []).push({ ...entry, hooks: handlers });
    }
  }
  if (hasSetup) {
    const setup = { type: 'command', command: `${LAUNCHER_COMMAND} setup`, timeout: SETUP_HOOK_TIMEOUT_S };
    (result.SessionStart ??= []).push({ matcher: 'startup|resume', hooks: [setup] });
  }
  return result;
}

// in the command, or in the `args` of an install before 2027-01-01
const isOwnHookEntry = entry => (entry.hooks ?? []).some(handler => [handler.command, ...(handler.args ?? [])].some(text => String(text).includes(LAUNCHER_PATH)));

// The repo's own settings stay: its keys win, its deny rules and hooks are kept beside ours.
export function mergeSettings(existing, source, hasSetup) {
  const merged = { ...existing };
  for (const key of KEPT_SETTINGS) {
    const isObject = typeof source[key] === 'object';
    merged[key] = isObject ? { ...source[key], ...existing[key] } : existing[key] ?? source[key];
  }
  const deny = [...new Set([...(existing.permissions?.deny ?? []), ...source.permissions.deny])];
  merged.permissions = { ...existing.permissions, deny };
  const hooks = {};
  for (const [event, entries] of Object.entries(existing.hooks ?? {})) {
    const foreignEntries = entries.filter(entry => !isOwnHookEntry(entry));
    if (foreignEntries.length > 0) hooks[event] = foreignEntries;
  }
  for (const [event, entries] of Object.entries(cloudHooks(source.hooks, hasSetup))) hooks[event] = [...(hooks[event] ?? []), ...entries];
  merged.hooks = hooks;
  return merged;
}

function setupScript(steps, variables) {
  const read = name => fs.readFileSync(path.join(SOURCE_DIR, 'setup', `${name}.sh`), 'utf8').replace(/\r\n/g, '\n');
  const exports = Object.entries(variables).map(([name, value]) => {
    if (!/^[A-Z_]+$/.test(name) || !/^[\w.-]+$/.test(value)) throw new InstallError(`${CONFIG_FILE}: setup ${name} is not a plain name and value`);
    return `export ${name}=${value}\n`;
  });
  return [read('common'), '\n', ...exports, ...steps.map(read), read('end')].join('');
}

// Repo path -> content of every file that is wholly ours.
function buildFiles(repoDir, config, chosen, rendered) {
  const profilePath = path.join(repoDir, PROFILE_FILE);
  const profileText = fs.existsSync(profilePath) ? fs.readFileSync(profilePath, 'utf8') : '';
  const files = new Map();
  for (const [installedPath, bytes] of rendered) {
    const repoPath = repoPathOf(installedPath, chosen);
    if (repoPath === null) continue;
    files.set(repoPath, repoPath.endsWith('.md') ? Buffer.from(adaptText(repoPath, bytes.toString('utf8'), chosen, profileText)) : bytes);
  }
  const preface = fs.readFileSync(path.join(SOURCE_DIR, 'rules-preface.md'), 'utf8');
  files.set(RULES_FILE, Buffer.from(preface + adaptText(RULES_FILE, rendered.get('CLAUDE.md').toString('utf8'), chosen, profileText)));
  files.set(`.claude/hooks/${LAUNCHER}`, fs.readFileSync(path.join(SOURCE_DIR, LAUNCHER)));
  files.set(HOOKS_PACKAGE_FILE, Buffer.from(toJson(HOOKS_PACKAGE)));
  files.set(ATTRIBUTES_FILE, Buffer.from(ATTRIBUTES_TEXT));
  if (chosen.setup.length > 0) files.set('.claude/cloud-setup.sh', Buffer.from(setupScript(chosen.setup, config.setup ?? {})));
  return files;
}

// What to do with each file: write it, remove it, or keep the repo's own version.
function planFiles(repoDir, files, lockedFiles) {
  const plan = { write: [], remove: [], kept: [], lock: {} };
  const currentHash = repoPath => {
    const filePath = path.join(repoDir, repoPath);
    return fs.existsSync(filePath) ? hashOf(fs.readFileSync(filePath)) : null;
  };
  for (const [repoPath, content] of files) {
    const current = currentHash(repoPath);
    const wanted = hashOf(content);
    if (current !== null && current !== wanted && current !== lockedFiles[repoPath]) {
      plan.kept.push(repoPath);
      if (lockedFiles[repoPath]) plan.lock[repoPath] = lockedFiles[repoPath];
      continue;
    }
    if (current !== wanted) plan.write.push(repoPath);
    plan.lock[repoPath] = wanted;
  }
  for (const [repoPath, hash] of Object.entries(lockedFiles)) {
    if (files.has(repoPath)) continue;
    const current = currentHash(repoPath);
    if (current === hash) plan.remove.push(repoPath);
    else if (current !== null) plan.kept.push(repoPath);
  }
  return plan;
}

// On this PC the global rules are loaded already: the repo's copy of them is left out there, not loaded twice.
function excludeRulesHere(repoDir, settings) {
  const excluded = path.join(repoDir, RULES_FILE).replace(/\\/g, '/');
  return { ...settings, claudeMdExcludes: [...new Set([...(settings.claudeMdExcludes ?? []), excluded])] };
}

function writeIfChanged(filePath, text) {
  const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n') : null;
  if (current === text) return;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

function applyPlan(repoDir, files, plan) {
  for (const repoPath of plan.write) {
    const filePath = path.join(repoDir, repoPath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, files.get(repoPath));
  }
  for (const repoPath of plan.remove) {
    fs.rmSync(path.join(repoDir, repoPath));
    // a folder left empty goes too
    for (let folder = path.dirname(path.join(repoDir, repoPath)); fs.readdirSync(folder).length === 0; folder = path.dirname(folder)) fs.rmdirSync(folder);
  }
}

// Installs into one repo and returns { written, removed, kept, skills, agents }.
export function installRepo(repoDir, { dryRun = false, homeDir = os.homedir() } = {}) {
  if (!fs.existsSync(path.join(repoDir, '.git'))) throw new InstallError(`${repoDir} is not the top folder of a git repo`);
  const config = readJsonFile(path.join(repoDir, CONFIG_FILE), null);
  if (config === null) throw new InstallError(`${repoDir}: no ${CONFIG_FILE}; write one first, for example {"packs": ["core"]}`);
  const packs = readJsonFile(path.join(SOURCE_DIR, 'packs.json'));
  const chosen = choosePart(config, packs);
  const rendered = renderForCloud();
  requireKnownParts(chosen, rendered);

  const files = buildFiles(repoDir, config, chosen, rendered);
  const lock = readJsonFile(path.join(repoDir, LOCK_FILE), { files: {} });
  const plan = planFiles(repoDir, files, lock.files);
  const settingsPath = path.join(repoDir, SETTINGS_FILE);
  const settings = mergeSettings(readJsonFile(settingsPath, {}), JSON.parse(rendered.get('settings.json').toString('utf8')), chosen.setup.length > 0);
  const mcpPath = path.join(repoDir, MCP_FILE);
  const mcp = readJsonFile(mcpPath, {});
  const summary = { written: plan.write.length, removed: plan.remove.length, kept: plan.kept, skills: chosen.skills.size, agents: chosen.agents.size };
  if (dryRun) return summary;

  applyPlan(repoDir, files, plan);
  writeIfChanged(settingsPath, toJson(settings));
  if (Object.keys(chosen.mcpServers).length > 0) writeIfChanged(mcpPath, toJson({ ...mcp, mcpServers: { ...chosen.mcpServers, ...mcp.mcpServers } }));
  writeIfChanged(path.join(repoDir, LOCK_FILE), toJson({ files: plan.lock }));
  if (fs.existsSync(path.join(homeDir, '.claude', 'CLAUDE.md'))) {
    const localPath = path.join(repoDir, LOCAL_SETTINGS_FILE);
    writeIfChanged(localPath, toJson(excludeRulesHere(repoDir, readJsonFile(localPath, {}))));
  }
  return summary;
}

function main(args) {
  const dryRun = args.includes('--dry-run');
  const folders = args.filter(argument => argument !== '--dry-run');
  if (folders.length === 0 || folders.some(folder => folder.startsWith('--'))) {
    console.error(USAGE_TEXT);
    return 2;
  }
  let exitCode = 0;
  for (const folder of folders) {
    try {
      const result = installRepo(path.resolve(folder), { dryRun });
      console.log(`${folder}: ${dryRun ? 'would write' : 'wrote'} ${result.written} files, removed ${result.removed}; ${result.skills} skills, ${result.agents} helpers`);
      for (const repoPath of result.kept) console.log(`  kept this repo's own version: ${repoPath}`);
    } catch (error) {
      if (!(error instanceof InstallError) && !(error instanceof RenderError)) throw error;
      console.error(`${folder}: ${error.message}`);
      exitCode = 1;
    }
  }
  return exitCode;
}

if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
