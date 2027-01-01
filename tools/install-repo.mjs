// Installs the Claude Code set-up into repos, for cloud sessions (they see only what a repo holds) and for a PC without the
// global set-up. install.ps1 -Repo and uninstall.ps1 -Repo run it; on its own:
//   node tools/install-repo.mjs <repo folder> [<repo folder> ...] [--packs auto|<pack>,<pack>] [--workflow <key>=<value>,...]
//   node tools/install-repo.mjs --remove <repo folder> ...   takes the set-up out again
//   node tools/install-repo.mjs --commit <repo folder> ...   commits what an install or a removal left, nothing else
//   node tools/install-repo.mjs --remove-pc-copies           removes what cloud-hook.cjs copied into ~/.claude on a PC
// Every form takes --dry-run (not --commit) and --json (one result object per repo).
// Each repo chooses its parts in .claude/tailor-agents.json:
//   { "packs": ["core", "dotnet"], "skills": [], "agents": [], "guides": [], "rules": [], "without": [], "setup": { "NODE_MAJOR": "24" } }
// packs are the technology sets of clients/claude/repo/packs.json; the lists add single parts, `without` takes names out.
// "pushDeploys": true marks a repo whose push changes a live site (install.ps1 then asks for the repo's name).
// --packs writes that file: `auto` proposes the packs from the repo's files (detect-packs.mjs) when there is no choice yet.
// The tree is the render of the claude client; what differs in a repo:
//   CLAUDE.md -> .claude/rules/tailor-agents.md after clients/claude/repo/rules-preface.md; project/ -> .claude/tailor-agents/project/
//   settings.json: only env, attribution, outputStyle, permissions.deny and the hooks, merged into the repo's own file
//   (repo-settings.mjs); each hook starts through .claude/hooks/cloud-hook.cjs, which does nothing where the global set-up runs
//   agents: the sections "For every helper" and "For <agent>" of .claude/project-profile.md are added to each helper
//   .claude/cloud-setup.sh: the toolchain steps of the packs; .mcp.json: their documentation servers
// .claude/tailor-agents.lock.json records the hash of every installed file and the values added to shared files: a later run
// updates the files nobody changed, removes those no longer chosen, and keeps and names a file the repo has of its own or
// has changed.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectPacks } from './detect-packs.mjs';
import { isMainModule } from './main-module.mjs';
import { REPO_DIR, RenderError, collectFiles, readManifest, readPhrases, renderFiles } from './render.mjs';
import { commitFiles, committedText, isIgnored } from './repo-git.mjs';
import { addedValues, mergeSettings, ownServers, ownSettings, recordOfSource, withoutEmptyParts } from './repo-settings.mjs';

const CLIENT = 'claude';
const SOURCE_DIR = path.join(REPO_DIR, 'clients', CLIENT, 'repo');
const CONFIG_FILE = '.claude/tailor-agents.json';
const LOCK_FILE = '.claude/tailor-agents.lock.json';
const SETTINGS_FILE = '.claude/settings.json';
const LOCAL_SETTINGS_FILE = '.claude/settings.local.json';
const PROFILE_FILE = '.claude/project-profile.md';
const MCP_FILE = '.mcp.json';
const WORKFLOW_FILE = '.agents/project/workflow.json';
const RULES_FILE = '.claude/rules/tailor-agents.md';
const LAUNCHER = 'cloud-hook.cjs';
// the hooks are CommonJS, also in a repo whose package.json says "type": "module"
const HOOKS_PACKAGE_FILE = '.claude/hooks/package.json';
const HOOKS_PACKAGE = { type: 'commonjs' };
// the values of a cloud session's Linux container; cloud-hook.cjs links the skills folder there
const CLOUD_PHRASES = { temp: '/tmp/claude', 'skills-dir': '$HOME/.claude/tailor-agents/skills' };
const PART_LISTS = ['skills', 'agents', 'guides', 'rules'];
const CONFIG_KEYS = [...PART_LISTS, 'packs', 'without', 'setup', 'pushDeploys'];
const GUIDE_FILE = /^skills\/tech-guides\/(.+\/.+)\.md$/;
const GUIDE_LINK = /\]\(([^)]+\/[^)]+)\.md\)/;
// shell scripts need LF on Linux, whatever the repo's own rule is
const ATTRIBUTES_FILE = '.claude/.gitattributes';
const ATTRIBUTES_TEXT = '*.sh text eol=lf\n';
const AUTO_PACKS = 'auto';
// where cloud-hook.cjs records the files it copied on a PC
const PC_RECORD_FILE = 'tailor-agents/from-repo.json';
const USAGE_TEXT = 'usage: node tools/install-repo.mjs [--remove | --commit] <repo folder> [<repo folder> ...] [--packs auto|<names>] '
  + '[--workflow <key>=<value>,...] [--dry-run] [--json]';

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
  const currentHash = repoPath => hashOfFile(repoDir, repoPath);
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

// A shared file is rewritten only when its values change, so the repo's own formatting stays; null removes it.
function writeShared(filePath, document) {
  const current = readJsonFile(filePath, null);
  if (JSON.stringify(current) === JSON.stringify(document)) return;
  if (document === null) fs.rmSync(filePath);
  else writeIfChanged(filePath, toJson(document));
}

function removeFiles(repoDir, repoPaths) {
  for (const repoPath of repoPaths) {
    fs.rmSync(path.join(repoDir, repoPath));
    // a folder left empty goes too
    for (let folder = path.dirname(path.join(repoDir, repoPath)); fs.readdirSync(folder).length === 0; folder = path.dirname(folder)) fs.rmdirSync(folder);
  }
}

function applyPlan(repoDir, files, plan) {
  for (const repoPath of plan.write) {
    const filePath = path.join(repoDir, repoPath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, files.get(repoPath));
  }
  removeFiles(repoDir, plan.remove);
}

const hashOfFile = (repoDir, repoPath) => {
  const filePath = path.join(repoDir, repoPath);
  return fs.existsSync(filePath) ? hashOf(fs.readFileSync(filePath)) : null;
};

// Whether a shared file holds changes of the person that no commit has yet: neither the committed text nor our last one.
function hasOwnEdits(repoDir, repoPath, lock) {
  const current = hashOfFile(repoDir, repoPath);
  if (current === null || current === lock.shared?.[repoPath]) return false;
  const committed = committedText(repoDir, repoPath);
  return committed === null || hashOf(Buffer.from(committed)) !== current;
}

// The choice of parts: the repo's file, with the packs of this run when they are given.
function chooseConfig(repoDir, stored, packNames) {
  if (packNames === undefined) {
    if (stored === null) throw new InstallError(`${repoDir}: no ${CONFIG_FILE}; choose the packs with --packs (auto proposes them)`);
    return stored;
  }
  const isAuto = packNames.length === 1 && packNames[0] === AUTO_PACKS;
  if (isAuto && stored !== null) return stored;
  const packs = [...new Set(['core', ...packNames])];
  if (stored !== null) return { ...stored, packs };
  const { reasons, ...found } = detectPacks(repoDir);
  const proposed = Object.fromEntries(Object.entries(found).filter(([, value]) => Object.keys(value).length > 0));
  return isAuto ? proposed : { ...proposed, packs };
}

// Writes the repo's workflow settings with the script that knows the keys; a wrong one stops the install.
function setWorkflow(repoDir, pairs, homeDir) {
  const script = path.join(REPO_DIR, 'core', 'scripts', 'workflow.mjs');
  const args = [script, 'set', ...pairs, '--project', '--root', repoDir, '--config-dir', path.join(homeDir, '.claude')];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: repoDir });
  if (result.status !== 0) throw new InstallError(`workflow settings: ${(result.stderr || result.stdout || result.error?.message || '').trim()}`);
}

function requireRepo(repoDir) {
  if (!fs.existsSync(path.join(repoDir, '.git'))) throw new InstallError(`${repoDir} is not the top folder of a git repo`);
}

const readLock = repoDir => readJsonFile(path.join(repoDir, LOCK_FILE), null);

const ownEditsText = names => (names.length > 0 ? `${names.join(' and ')} also ${names.length > 1 ? 'hold' : 'holds'} changes of your own that are not committed` : null);

// Installs into one repo. `commitBlock` says why the result cannot be committed on its own, or is null.
export function installRepo(repoDir, { dryRun = false, homeDir = os.homedir(), packs: packNames, workflow = [] } = {}) {
  requireRepo(repoDir);
  const configPath = path.join(repoDir, CONFIG_FILE);
  const storedConfig = readJsonFile(configPath, null);
  const config = chooseConfig(repoDir, storedConfig, packNames);
  const packs = readJsonFile(path.join(SOURCE_DIR, 'packs.json'));
  const chosen = choosePart(config, packs);
  const rendered = renderForCloud();
  requireKnownParts(chosen, rendered);

  const files = buildFiles(repoDir, config, chosen, rendered);
  const lock = readLock(repoDir) ?? { files: {} };
  const plan = planFiles(repoDir, files, lock.files);
  const source = JSON.parse(rendered.get('settings.json').toString('utf8'));
  const recorded = lock.added ?? recordOfSource(source, chosen.mcpServers);
  const settingsPath = path.join(repoDir, SETTINGS_FILE);
  const mcpPath = path.join(repoDir, MCP_FILE);
  const mcp = readJsonFile(mcpPath, {});
  const settingsHere = ownSettings(readJsonFile(settingsPath, {}), recorded);
  const serversHere = ownServers(mcp.mcpServers, recorded);
  const sharedFiles = [SETTINGS_FILE, MCP_FILE, ...(workflow.length > 0 ? [WORKFLOW_FILE] : [])];
  const edited = sharedFiles.filter(name => hasOwnEdits(repoDir, name, lock));
  const result = {
    written: plan.write.length, removed: plan.remove.length, kept: plan.kept, packs: config.packs ?? [], skills: chosen.skills.size, agents: chosen.agents.size,
    commitBlock: ownEditsText(edited),
  };
  if (dryRun) return result;

  if (workflow.length > 0) setWorkflow(repoDir, workflow, homeDir);
  if (JSON.stringify(config) !== JSON.stringify(storedConfig)) writeIfChanged(configPath, toJson(config));
  applyPlan(repoDir, files, plan);
  writeShared(settingsPath, mergeSettings(settingsHere, source, chosen.setup.length > 0));
  writeShared(mcpPath, withoutEmptyParts({ ...mcp, mcpServers: { ...chosen.mcpServers, ...serversHere } }));
  const shared = { ...lock.shared };
  for (const name of sharedFiles) {
    if (edited.includes(name) || !fs.existsSync(path.join(repoDir, name))) delete shared[name];
    else shared[name] = hashOfFile(repoDir, name);
  }
  writeIfChanged(path.join(repoDir, LOCK_FILE), toJson({ files: plan.lock, shared, added: addedValues(settingsHere, serversHere, source, chosen.mcpServers) }));
  if (fs.existsSync(path.join(homeDir, '.claude', 'CLAUDE.md'))) {
    const localPath = path.join(repoDir, LOCAL_SETTINGS_FILE);
    writeIfChanged(localPath, toJson(excludeRulesHere(repoDir, readJsonFile(localPath, {}))));
  }
  return result;
}

// The shared files without our values: repo path -> document, or null for a file that goes.
function sharedWithoutOurs(settings, mcp, recorded) {
  return {
    ...(settings === null ? {} : { [SETTINGS_FILE]: withoutEmptyParts(ownSettings(settings, recorded)) }),
    ...(mcp === null ? {} : { [MCP_FILE]: withoutEmptyParts({ ...mcp, mcpServers: ownServers(mcp.mcpServers, recorded) }) }),
  };
}

// An install before 2027-01-01 recorded no values: those equal to ours count as ours.
function recordFor(lock, config) {
  if (lock.added) return lock.added;
  const packs = readJsonFile(path.join(SOURCE_DIR, 'packs.json'));
  const servers = Object.assign({}, ...Object.values(packs).map(pack => pack.mcpServers ?? {}));
  for (const name of config?.without ?? []) delete servers[name];
  return recordOfSource(JSON.parse(renderForCloud().get('settings.json').toString('utf8')), servers);
}

function includeRulesAgain(repoDir) {
  const localPath = path.join(repoDir, LOCAL_SETTINGS_FILE);
  const local = readJsonFile(localPath, null);
  if (local === null) return;
  const excluded = (local.claudeMdExcludes ?? []).filter(name => !name.endsWith(RULES_FILE));
  writeShared(localPath, withoutEmptyParts({ ...local, claudeMdExcludes: excluded }));
}

// Takes the set-up out of one repo. What the repo changed or had of its own stays and is named; so do its profile and
// workflow file, which hold the repo's facts and not ours.
export function removeRepo(repoDir, { dryRun = false } = {}) {
  requireRepo(repoDir);
  const lock = readLock(repoDir);
  if (lock === null) throw new InstallError(`${repoDir}: no set-up of TailorAgents here (${LOCK_FILE} is missing)`);
  const names = Object.keys(lock.files);
  const going = names.filter(name => hashOfFile(repoDir, name) === lock.files[name]);
  const kept = names.filter(name => !going.includes(name) && hashOfFile(repoDir, name) !== null);
  const ownFiles = [PROFILE_FILE, WORKFLOW_FILE].filter(name => fs.existsSync(path.join(repoDir, name)));
  const commitBlock = ownEditsText([SETTINGS_FILE, MCP_FILE].filter(name => hasOwnEdits(repoDir, name, lock)));
  const result = { written: 0, removed: going.length, kept: [...kept, ...ownFiles], commitBlock };
  if (dryRun) return result;

  const recorded = recordFor(lock, readJsonFile(path.join(repoDir, CONFIG_FILE), {}));
  const settings = readJsonFile(path.join(repoDir, SETTINGS_FILE), null);
  const mcp = readJsonFile(path.join(repoDir, MCP_FILE), null);
  for (const [name, document] of Object.entries(sharedWithoutOurs(settings, mcp, recorded))) writeShared(path.join(repoDir, name), document);
  includeRulesAgain(repoDir);
  removeFiles(repoDir, [...going, CONFIG_FILE, LOCK_FILE].filter(name => fs.existsSync(path.join(repoDir, name))));
  return result;
}

function parseCommitted(repoDir, name) {
  const text = committedText(repoDir, name);
  return text === null ? null : JSON.parse(text.replace(/^\uFEFF/, ''));
}

// The files an install or a removal changed since the last commit, and only those: never one the person edited.
function filesToCommit(repoDir) {
  const lock = readLock(repoDir);
  const committedLock = parseCommitted(repoDir, LOCK_FILE);
  const isGone = name => hashOfFile(repoDir, name) === null;
  const names = [CONFIG_FILE, LOCK_FILE, ...Object.keys(committedLock?.files ?? {}).filter(name => isGone(name) && !lock?.files[name])];
  if (lock !== null) {
    const ours = Object.entries({ ...lock.files, ...lock.shared });
    return [...names, ...ours.filter(([name, hash]) => hashOfFile(repoDir, name) === hash).map(([name]) => name)];
  }
  if (committedLock === null) return names;
  const expected = sharedWithoutOurs(parseCommitted(repoDir, SETTINGS_FILE), parseCommitted(repoDir, MCP_FILE), recordFor(committedLock, parseCommitted(repoDir, CONFIG_FILE)));
  const isExpected = ([name, document]) => JSON.stringify(readJsonFile(path.join(repoDir, name), null)) === JSON.stringify(document);
  return [...names, ...Object.entries(expected).filter(isExpected).map(([name]) => name)];
}

export function commitRepo(repoDir) {
  requireRepo(repoDir);
  if (isIgnored(repoDir, LOCK_FILE)) return { reason: 'git ignores .claude in this repo, so the set-up stays on this PC' };
  const isInstalled = readLock(repoDir) !== null;
  return commitFiles(repoDir, filesToCommit(repoDir), isInstalled ? 'Agent set-up: TailorAgents for Claude Code' : 'Agent set-up: TailorAgents removed');
}

// Removes the files cloud-hook.cjs copied into the config dir of a PC without the global set-up; an edited one stays.
export function removePcCopies({ dryRun = false, homeDir = os.homedir() } = {}) {
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude');
  const record = readJsonFile(path.join(configDir, PC_RECORD_FILE), { files: {} });
  const hashHere = name => {
    const filePath = path.join(configDir, name);
    return fs.existsSync(filePath) ? crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex') : null;
  };
  const names = Object.keys(record.files);
  const going = names.filter(name => hashHere(name) === record.files[name]);
  const kept = names.filter(name => !going.includes(name) && hashHere(name) !== null);
  if (!dryRun && names.length > 0) removeFiles(configDir, [...going, PC_RECORD_FILE]);
  return { written: 0, removed: going.length, kept };
}

const TEXT_OPTIONS = ['--packs', '--workflow'];
const FLAGS = ['--dry-run', '--json', '--remove', '--commit', '--remove-pc-copies'];

function parseArguments(args) {
  const parsed = { folders: [], flags: new Set(), texts: {} };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (FLAGS.includes(argument)) parsed.flags.add(argument);
    else if (TEXT_OPTIONS.includes(argument) && args[index + 1]) parsed.texts[argument] = args[index += 1];
    else if (argument.startsWith('--')) return null;
    else parsed.folders.push(path.resolve(argument));
  }
  const isAlone = parsed.flags.has('--remove-pc-copies');
  const hasConflict = parsed.flags.has('--remove') && parsed.flags.has('--commit');
  return hasConflict || isAlone === parsed.folders.length > 0 ? null : parsed;
}

function resultText(name, result, dryRun) {
  if (result.error) return `${name}: ${result.error}`;
  if ('committed' in result || 'reason' in result) return `${name}: ${result.committed ? `committed ${result.files} files as ${result.committed}` : `not committed: ${result.reason}`}`;
  const counts = `${dryRun ? 'would write' : 'wrote'} ${result.written} files, ${dryRun ? 'remove' : 'removed'} ${result.removed}`;
  const parts = result.skills === undefined ? '' : `; ${result.skills} skills, ${result.agents} helpers (${result.packs.join(', ')})`;
  return [`${name}: ${counts}${parts}`, ...result.kept.map(repoPath => `  kept this repo's own version: ${repoPath}`)].join('\n');
}

function main(args) {
  const parsed = parseArguments(args);
  if (parsed === null) {
    console.error(USAGE_TEXT);
    return 2;
  }
  const { flags, texts } = parsed;
  const dryRun = flags.has('--dry-run');
  const options = {
    dryRun,
    packs: texts['--packs']?.split(',').map(name => name.trim()).filter(Boolean),
    // a value may hold commas itself (companies=software,game)
    workflow: texts['--workflow']?.split(/,(?=\s*\w+=)/).map(pair => pair.trim()),
  };
  const run = flags.has('--remove') ? removeRepo : flags.has('--commit') ? commitRepo : installRepo;
  const results = [];
  for (const folder of flags.has('--remove-pc-copies') ? [null] : parsed.folders) {
    try {
      results.push({ repo: folder, ...(folder === null ? removePcCopies(options) : run(folder, options)) });
    } catch (error) {
      if (!(error instanceof InstallError) && !(error instanceof RenderError)) throw error;
      results.push({ repo: folder, error: error.message });
    }
  }
  if (flags.has('--json')) console.log(JSON.stringify(results));
  else for (const result of results) (result.error ? console.error : console.log)(resultText(result.repo ?? '~/.claude', result, dryRun));
  return results.some(result => result.error) ? 1 : 0;
}

if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
