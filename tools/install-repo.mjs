// Installs the agent set-up into repos, for cloud sessions (they see only what a repo holds) and for a PC without the
// global set-up. install.ps1 -Repo and uninstall.ps1 -Repo run it; on its own:
//   node tools/install-repo.mjs <repo folder> [<repo folder> ...] [--packs auto|<pack>,<pack>] [--clients all|<client>,<client>]
//                               [--workflow <key>=<value>,...]
//   node tools/install-repo.mjs --remove <repo folder> ...   takes the set-up out again
//   node tools/install-repo.mjs --commit <repo folder> ...   commits what an install or a removal left, nothing else
//   node tools/install-repo.mjs --remove-pc-copies           removes what a repo's hooks copied into the config dirs of a PC
// Every form takes --dry-run (not --commit) and --json (one result object per repo).
// Each repo chooses its parts in .claude/tailor-agents.json, whatever its clients are:
//   { "clients": ["claude"], "packs": ["core", "dotnet"], "skills": [], "agents": [], "guides": [], "rules": [], "without": [],
//     "setup": { "NODE_MAJOR": "24" } }
// clients: claude (also when left out), copilot, opencode, codex; where each one's files go: repo-clients.mjs.
// packs are the technology sets of clients/claude/repo/packs.json; the lists add single parts, `without` takes names out.
// "pushDeploys": true marks a repo whose push changes a live site (install.ps1 then asks for the repo's name).
// --packs writes that file: `auto` proposes the packs from the repo's files (detect-packs.mjs) when there is no choice yet.
// Three files are shared with the repo, and hold our values beside its own (repo-settings.mjs): .claude/settings.json (env,
// attribution, outputStyle, permissions.deny, hooks), .mcp.json (the packs' documentation servers, read by Claude Code and
// Copilot) and AGENTS.md (one marked block that names Codex's rules file).
// The sections "For every helper" and "For <agent>" of .claude/project-profile.md are added to each helper.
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
import { REPO_DIR, RenderError } from './render.mjs';
import { CLAUDE_RULES_FILE, InstallError, REPO_CLIENTS, clientConfigDir, clientFiles, readJsonFile, renderForRepo, requireKnownParts, toJson } from './repo-clients.mjs';
import { commitFiles, committedText, isIgnored } from './repo-git.mjs';
import { addedValues, mergeSettings, ownServers, ownSettings, recordOfSource, withoutEmptyParts } from './repo-settings.mjs';

const CLAUDE = 'claude';
const PACKS_FILE = path.join(REPO_DIR, 'clients', CLAUDE, 'repo', 'packs.json');
const ALL_CLIENTS = 'all';
const CONFIG_FILE = '.claude/tailor-agents.json';
const LOCK_FILE = '.claude/tailor-agents.lock.json';
const SETTINGS_FILE = '.claude/settings.json';
const LOCAL_SETTINGS_FILE = '.claude/settings.local.json';
const PROFILE_FILE = '.claude/project-profile.md';
const MCP_FILE = '.mcp.json';
const WORKFLOW_FILE = '.agents/project/workflow.json';
const AGENTS_FILE = 'AGENTS.md';
// the other clients read AGENTS.md too, so the block only names the file with the rules
const AGENTS_BLOCK = `<!-- >>> tailor-agents (managed by TailorAgents; edits inside are lost) -->
OpenAI Codex only: read \`.codex/tailor-agents/RULES.md\` before the first task and follow it, unless your instructions already hold its "Global rules". Every other assistant loads its own copy by itself.
<!-- <<< tailor-agents -->
`;
const AGENTS_BLOCK_PATTERN = /(?:^|\r?\n)<!-- >>> tailor-agents[\s\S]*?<!-- <<< tailor-agents -->\r?\n?/;
const PART_LISTS = ['skills', 'agents', 'guides', 'rules'];
const CONFIG_KEYS = [...PART_LISTS, 'clients', 'packs', 'without', 'setup', 'pushDeploys'];
const AUTO_PACKS = 'auto';
// where copy-parts.cjs records the files it copied on a PC
const PC_RECORD_FILE = 'tailor-agents/from-repo.json';
const USAGE_TEXT = 'usage: node tools/install-repo.mjs [--remove | --commit] <repo folder> [<repo folder> ...] [--packs auto|<names>] '
  + '[--clients all|<names>] [--workflow <key>=<value>,...] [--dry-run] [--json]';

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

// The clients of a choice, in their fixed order.
function clientsOf(config) {
  const names = config.clients ?? [CLAUDE];
  const unknown = names.find(name => !REPO_CLIENTS.includes(name));
  if (unknown !== undefined || names.length === 0) throw new InstallError(`${CONFIG_FILE}: clients names ${unknown === undefined ? 'nothing' : `no client ${unknown}`} (clients: ${REPO_CLIENTS.join(', ')})`);
  return REPO_CLIENTS.filter(name => names.includes(name));
}

// On this PC the global rules are loaded already: the repo's copy of them is left out there, not loaded twice.
function excludeRulesHere(repoDir, settings) {
  const excluded = path.join(repoDir, CLAUDE_RULES_FILE).replace(/\\/g, '/');
  return { ...settings, claudeMdExcludes: [...new Set([...(settings.claudeMdExcludes ?? []), excluded])] };
}

function writeIfChanged(filePath, text) {
  const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n') : null;
  if (current === text) return;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

// A shared file as text: unchanged values keep the repo's own formatting, null is a file that goes.
function jsonText(currentText, document) {
  if (document === null) return null;
  return currentText !== null && JSON.stringify(parseJson(currentText)) === JSON.stringify(document) ? currentText : toJson(document);
}

const parseJson = text => JSON.parse(text.replace(/^\uFEFF/, ''));

function readText(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

function writeText(filePath, text) {
  const current = readText(filePath);
  if (current === text) return;
  if (text === null) fs.rmSync(filePath);
  else writeIfChanged(filePath, text);
}

// AGENTS.md with our block, or without it (null when nothing else is in it).
function agentsText(currentText, hasBlock) {
  const own = (currentText ?? '').replace(AGENTS_BLOCK_PATTERN, '');
  if (!hasBlock) return own.trim() === '' && currentText !== own ? null : own;
  if (AGENTS_BLOCK_PATTERN.test(currentText ?? '')) return currentText.replace(AGENTS_BLOCK_PATTERN, found => asIn(currentText, `${/^\r?\n/.test(found) ? '\n' : ''}${AGENTS_BLOCK}`));
  if (own === '') return AGENTS_BLOCK;
  return asIn(own, `${own.replace(/\r\n/g, '\n')}${own.endsWith('\n') ? '' : '\n'}\n${AGENTS_BLOCK}`);
}

// with the line ends of the file it goes into
const asIn = (fileText, text) => (fileText.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text);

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
function choosePacks(repoDir, stored, packNames) {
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

function chooseConfig(repoDir, stored, packNames, clientNames) {
  const config = choosePacks(repoDir, stored, packNames);
  if (clientNames === undefined) return config;
  const clients = clientNames.length === 1 && clientNames[0] === ALL_CLIENTS ? REPO_CLIENTS : clientNames;
  return { ...config, clients: clientsOf({ clients }) };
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

// The shared files with our values in them, and what of ours that added.
function sharedWithOurs(read, { clients, chosen, source, recorded }) {
  const json = name => (read(name) === null ? {} : parseJson(read(name)));
  const mcp = json(MCP_FILE);
  const settingsHere = ownSettings(json(SETTINGS_FILE), recorded);
  const serversHere = ownServers(mcp.mcpServers, recorded);
  const hasClaude = clients.includes(CLAUDE);
  const settings = hasClaude ? mergeSettings(settingsHere, source, chosen.setup.length > 0) : withoutEmptyParts(settingsHere);
  const servers = hasClaude || clients.includes('copilot') ? chosen.mcpServers : {};
  return {
    texts: {
      [SETTINGS_FILE]: jsonText(read(SETTINGS_FILE), settings),
      [MCP_FILE]: jsonText(read(MCP_FILE), withoutEmptyParts({ ...mcp, mcpServers: { ...servers, ...serversHere } })),
      [AGENTS_FILE]: read(AGENTS_FILE) === null && !clients.includes('codex') ? null : agentsText(read(AGENTS_FILE), clients.includes('codex')),
    },
    added: addedValues(settingsHere, serversHere, hasClaude ? source : { permissions: { deny: [] } }, servers),
  };
}

// The shared files without our values: repo path -> text, or null for a file that goes; a file that is not there is left out.
function sharedWithoutOurs(read, recorded) {
  const texts = {};
  const [settings, mcp, agents] = [SETTINGS_FILE, MCP_FILE, AGENTS_FILE].map(read);
  if (settings !== null) texts[SETTINGS_FILE] = jsonText(settings, withoutEmptyParts(ownSettings(parseJson(settings), recorded)));
  if (mcp !== null) texts[MCP_FILE] = jsonText(mcp, withoutEmptyParts({ ...parseJson(mcp), mcpServers: ownServers(parseJson(mcp).mcpServers, recorded) }));
  if (agents !== null) texts[AGENTS_FILE] = agentsText(agents, false);
  return texts;
}

// Installs into one repo. `commitBlock` says why the result cannot be committed on its own, or is null.
export function installRepo(repoDir, { dryRun = false, homeDir = os.homedir(), packs: packNames, clients: clientNames, workflow = [] } = {}) {
  requireRepo(repoDir);
  const configPath = path.join(repoDir, CONFIG_FILE);
  const storedConfig = readJsonFile(configPath, null);
  const config = chooseConfig(repoDir, storedConfig, packNames, clientNames);
  const clients = clientsOf(config);
  const chosen = choosePart(config, readJsonFile(PACKS_FILE));
  const claudeRender = renderForRepo(CLAUDE);
  requireKnownParts(chosen, claudeRender);

  const profileText = readText(path.join(repoDir, PROFILE_FILE)) ?? '';
  const files = new Map(clients.flatMap(client => [...clientFiles(client, { chosen, config, profileText })]));
  const lock = readLock(repoDir) ?? { files: {} };
  const plan = planFiles(repoDir, files, lock.files);
  const source = JSON.parse(claudeRender.get('settings.json').toString('utf8'));
  const read = name => readText(path.join(repoDir, name));
  const { texts, added } = sharedWithOurs(read, { clients, chosen, source, recorded: lock.added ?? recordOfSource(source, chosen.mcpServers) });
  // a shared file without anything of ours is the repo's alone: its changes are no reason against a commit
  const holdsOurs = { [SETTINGS_FILE]: clients.includes(CLAUDE), [MCP_FILE]: Object.keys(added.mcpServers).length > 0, [AGENTS_FILE]: clients.includes('codex') };
  const isOurs = name => holdsOurs[name] || texts[name] !== read(name);
  const sharedFiles = [...Object.keys(texts).filter(isOurs), ...(workflow.length > 0 ? [WORKFLOW_FILE] : [])];
  const edited = sharedFiles.filter(name => hasOwnEdits(repoDir, name, lock));
  const result = {
    written: plan.write.length, removed: plan.remove.length, kept: plan.kept, clients, packs: config.packs ?? [], skills: chosen.skills.size, agents: chosen.agents.size,
    commitBlock: ownEditsText(edited),
  };
  if (dryRun) return result;

  if (workflow.length > 0) setWorkflow(repoDir, workflow, homeDir);
  if (JSON.stringify(config) !== JSON.stringify(storedConfig)) writeIfChanged(configPath, toJson(config));
  applyPlan(repoDir, files, plan);
  for (const [name, text] of Object.entries(texts)) writeText(path.join(repoDir, name), text);
  const shared = { ...lock.shared };
  for (const name of sharedFiles) {
    if (edited.includes(name) || !fs.existsSync(path.join(repoDir, name))) delete shared[name];
    else shared[name] = hashOfFile(repoDir, name);
  }
  writeIfChanged(path.join(repoDir, LOCK_FILE), toJson({ files: plan.lock, shared, added }));
  if (!clients.includes(CLAUDE)) includeRulesAgain(repoDir);
  else if (fs.existsSync(path.join(homeDir, '.claude', 'CLAUDE.md'))) {
    const localPath = path.join(repoDir, LOCAL_SETTINGS_FILE);
    writeIfChanged(localPath, toJson(excludeRulesHere(repoDir, readJsonFile(localPath, {}))));
  }
  return result;
}

// An install before 2027-01-01 recorded no values: those equal to ours count as ours.
function recordFor(lock, config) {
  if (lock.added) return lock.added;
  const packs = readJsonFile(PACKS_FILE);
  const servers = Object.assign({}, ...Object.values(packs).map(pack => pack.mcpServers ?? {}));
  for (const name of config?.without ?? []) delete servers[name];
  return recordOfSource(JSON.parse(renderForRepo(CLAUDE).get('settings.json').toString('utf8')), servers);
}

function includeRulesAgain(repoDir) {
  const localPath = path.join(repoDir, LOCAL_SETTINGS_FILE);
  const local = readJsonFile(localPath, null);
  if (local === null) return;
  const excluded = (local.claudeMdExcludes ?? []).filter(name => !name.endsWith(CLAUDE_RULES_FILE));
  writeText(localPath, jsonText(readText(localPath), withoutEmptyParts({ ...local, claudeMdExcludes: excluded })));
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
  const commitBlock = ownEditsText(Object.keys(lock.shared ?? { [SETTINGS_FILE]: '', [MCP_FILE]: '' }).filter(name => name !== WORKFLOW_FILE && hasOwnEdits(repoDir, name, lock)));
  const result = { written: 0, removed: going.length, kept: [...kept, ...ownFiles], commitBlock };
  if (dryRun) return result;

  const recorded = recordFor(lock, readJsonFile(path.join(repoDir, CONFIG_FILE), {}));
  const texts = sharedWithoutOurs(name => readText(path.join(repoDir, name)), recorded);
  for (const [name, text] of Object.entries(texts)) writeText(path.join(repoDir, name), text);
  includeRulesAgain(repoDir);
  removeFiles(repoDir, [...going, CONFIG_FILE, LOCK_FILE].filter(name => fs.existsSync(path.join(repoDir, name))));
  return result;
}

function parseCommitted(repoDir, name) {
  const text = committedText(repoDir, name);
  return text === null ? null : parseJson(text);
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
  const expected = sharedWithoutOurs(name => committedText(repoDir, name), recordFor(committedLock, parseCommitted(repoDir, CONFIG_FILE)));
  const hashOfText = text => (text === null ? null : hashOf(Buffer.from(text)));
  const isOurChange = ([name, text]) => hashOfFile(repoDir, name) === hashOfText(text);
  return [...names, ...Object.entries(expected).filter(isOurChange).map(([name]) => name)];
}

export function commitRepo(repoDir) {
  requireRepo(repoDir);
  if (isIgnored(repoDir, LOCK_FILE)) return { reason: 'git ignores .claude in this repo, so the set-up stays on this PC' };
  const isInstalled = readLock(repoDir) !== null;
  return commitFiles(repoDir, filesToCommit(repoDir), isInstalled ? 'Agent set-up: TailorAgents' : 'Agent set-up: TailorAgents removed');
}

// Removes the files a repo's hooks copied into the config dirs of a PC without the global set-up; an edited one stays, and
// so does everything where the global set-up came later.
export function removePcCopies({ dryRun = false, homeDir = os.homedir() } = {}) {
  const result = { written: 0, removed: 0, kept: [] };
  for (const configDir of REPO_CLIENTS.map(client => clientConfigDir(client, homeDir))) {
    if (fs.existsSync(path.join(configDir, 'repo-files.json'))) continue;
    const record = readJsonFile(path.join(configDir, PC_RECORD_FILE), { files: {} });
    const hashHere = name => {
      const filePath = path.join(configDir, name);
      return fs.existsSync(filePath) ? crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex') : null;
    };
    const names = Object.keys(record.files);
    const going = names.filter(name => hashHere(name) === record.files[name]);
    result.removed += going.length;
    result.kept.push(...names.filter(name => !going.includes(name) && hashHere(name) !== null).map(name => path.join(configDir, name)));
    if (!dryRun && names.length > 0) removeFiles(configDir, [...going, PC_RECORD_FILE]);
  }
  return result;
}

const TEXT_OPTIONS = ['--packs', '--clients', '--workflow'];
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

const namesIn = text => text?.split(',').map(name => name.trim()).filter(Boolean);

function resultText(name, result, dryRun) {
  if (result.error) return `${name}: ${result.error}`;
  if ('committed' in result || 'reason' in result) return `${name}: ${result.committed ? `committed ${result.files} files as ${result.committed}` : `not committed: ${result.reason}`}`;
  const counts = `${dryRun ? 'would write' : 'wrote'} ${result.written} files, ${dryRun ? 'remove' : 'removed'} ${result.removed}`;
  const parts = result.skills === undefined ? '' : `; ${result.skills} skills, ${result.agents} helpers (${result.packs.join(', ')}) for ${result.clients.join(', ')}`;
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
    packs: namesIn(texts['--packs']),
    clients: namesIn(texts['--clients']),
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
  else for (const result of results) (result.error ? console.error : console.log)(resultText(result.repo ?? 'config dirs', result, dryRun));
  return results.some(result => result.error) ? 1 : 0;
}

if (isMainModule(import.meta.url)) process.exitCode = main(process.argv.slice(2));
