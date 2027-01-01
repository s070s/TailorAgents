// What a per-repo install (install-repo.mjs) puts into a repo for each client: the client's render, cut down to the chosen
// parts, at the paths where that client reads a repo's own set-up. Everything here is a file that is wholly ours; what goes
// into files the repo shares with us (.claude/settings.json, .mcp.json, AGENTS.md) is install-repo.mjs's work.
// Each client's preface to the rules, and Claude's launcher, packs and toolchain steps, are in clients/<client>/repo/.
// Claude starts its hooks through cloud-hook.cjs; the other three run their guards from the config dir, which
// repo-launcher/launch.cjs fills, and stay silent where the client's global set-up is installed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_DIR, collectFiles, readManifest, readPhrases, renderFiles } from './render.mjs';

export class InstallError extends Error {}

export function readJsonFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new InstallError(`${filePath}: ${error.message}`);
  }
}

export const toJson = value => `${JSON.stringify(value, null, 2)}\n`;

const LAUNCHER_DIR = path.join(REPO_DIR, 'tools', 'repo-launcher');
const TEMPLATE_DIR = name => path.join(REPO_DIR, 'clients', name, 'repo');
// the scripts are CommonJS, also in a repo whose package.json says "type": "module"
const PACKAGE_TEXT = `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`;
// shell scripts need LF on Linux, whatever the repo's own rule is
const ATTRIBUTES_TEXT = '*.sh text eol=lf\n';
const GUIDE_FILE = /^skills\/tech-guides\/(.+\/.+)\.md$/;
const GUIDE_LINK = /\]\(([^)]+\/[^)]+)\.md\)/;
const COPILOT_HOOKS_FILE = '.github/hooks/tailor-agents.json';

// roots: folder of the render -> folder of the repo (a folder not named here is left out). phrases: what the texts say
// instead of the PC's folders: the values of a cloud session's Linux container. ownFolders: the repo's own copies of the
// rules and helpers, not a config dir a cloud session does not have.
const LAYOUTS = {
  claude: {
    rules: { source: 'CLAUDE.md', target: '.claude/rules/tailor-agents.md' },
    roots: {
      skills: '.claude/skills', agents: '.claude/agents', rules: '.claude/rules',
      hooks: '.claude/hooks', scripts: '.claude/scripts', project: '.claude/tailor-agents/project',
    },
    phrases: { temp: '/tmp/claude', 'skills-dir': '$HOME/.claude/tailor-agents/skills' },
    ownFolders: [/~\/\.claude\/(rules|agents)\//g, '.claude/$1/'],
    configDir: { env: 'CLAUDE_CONFIG_DIR', fallback: '.claude' },
    extra: claudeExtra,
  },
  copilot: {
    rules: { source: 'instructions/tailor-agents.instructions.md', target: '.github/instructions/tailor-agents.instructions.md' },
    roots: {
      skills: '.github/skills', agents: '.github/agents', instructions: '.github/instructions',
      hooks: '.github/tailor-agents/hooks', scripts: '.github/tailor-agents/scripts', project: '.github/tailor-agents/project',
    },
    phrases: { temp: '/tmp/copilot', 'skills-dir': '$HOME/.copilot/tailor-agents/skills' },
    ownFolders: [/~\/\.copilot\/(instructions|agents)\//g, '.github/$1/'],
    configDir: { env: 'COPILOT_HOME', fallback: '.copilot' },
    launcher: { adapter: 'hooks/copilot-adapter.mjs' },
    extra: copilotExtra,
  },
  opencode: {
    rules: { source: 'AGENTS.md', target: '.opencode/tailor-agents/RULES.md' },
    roots: {
      skills: '.opencode/skills', agents: '.opencode/agents',
      hooks: '.opencode/tailor-agents/hooks', scripts: '.opencode/tailor-agents/scripts', project: '.opencode/tailor-agents/project',
    },
    phrases: { temp: '/tmp/opencode', 'skills-dir': '$HOME/.config/opencode/tailor-agents/skills' },
    ownFolders: [/~\/\.config\/opencode\/agents\//g, '.opencode/agents/'],
    configDir: { env: 'XDG_CONFIG_HOME', child: 'opencode', fallback: '.config/opencode' },
    launcher: { adapter: 'hooks/guard-core.mjs', files: ['env.json'] },
    extra: opencodeExtra,
  },
  codex: {
    rules: { source: 'AGENTS.md', target: '.codex/tailor-agents/RULES.md' },
    roots: {
      skills: '.agents/skills', agents: '.codex/agents', rules: '.codex/rules',
      hooks: '.codex/tailor-agents/hooks', scripts: '.codex/tailor-agents/scripts', project: '.codex/tailor-agents/project',
    },
    phrases: { temp: '/tmp/codex', 'skills-dir': '$HOME/.codex/tailor-agents/skills' },
    ownFolders: [/~\/\.codex\/(agents|rules)\//g, '.codex/$1/'],
    configDir: { env: 'CODEX_HOME', fallback: '.codex' },
    launcher: { adapter: 'hooks/codex-adapter.mjs' },
    extra: codexExtra,
  },
};
export const REPO_CLIENTS = Object.keys(LAYOUTS);
export const CLAUDE_RULES_FILE = LAYOUTS.claude.rules.target;

export function clientConfigDir(client, homeDir = os.homedir()) {
  const { env, child = '', fallback } = LAYOUTS[client].configDir;
  return process.env[env] ? path.join(process.env[env], child) : path.join(homeDir, fallback);
}

export function renderForRepo(client) {
  const manifest = readManifest(client);
  const phrases = new Map([...readPhrases(manifest), ...Object.entries(LAYOUTS[client].phrases)]);
  return renderFiles(collectFiles(manifest), phrases, manifest.phrases);
}

// Which chosen part a rendered file belongs to: [list, name]; null for a file every repo gets with its folder.
function partOf(installedPath) {
  const [top, name] = installedPath.split('/');
  const guide = GUIDE_FILE.exec(installedPath);
  if (guide) return ['guides', guide[1]];
  // OpenCode and Codex have these rules as skills
  if (top === 'skills') return name.startsWith('rules-') ? ['rules', name.slice('rules-'.length)] : ['skills', name];
  if (top === 'agents') return ['agents', name.split('.')[0]];
  if (top === 'instructions' || (top === 'rules' && name.endsWith('.md'))) return ['rules', name.split('.')[0]];
  return null;
}

function repoPathOf(installedPath, layout, chosen) {
  const [top, ...rest] = installedPath.split('/');
  if (!layout.roots[top] || rest.length === 0) return null;
  const part = partOf(installedPath);
  const isChosen = part === null || (chosen[part[0]].has(part[1]) && (part[0] !== 'guides' || chosen.skills.has('tech-guides')));
  return isChosen ? `${layout.roots[top]}/${rest.join('/')}` : null;
}

// A name in the choice that the render does not have is a typing mistake, never skipped in silence.
export function requireKnownParts(chosen, rendered) {
  const fileOf = {
    skills: name => `skills/${name}/SKILL.md`, agents: name => `agents/${name}.md`,
    guides: name => `skills/tech-guides/${name}.md`, rules: name => `rules/${name}.md`,
  };
  for (const list of Object.keys(fileOf)) {
    for (const name of chosen[list]) if (!rendered.has(fileOf[list](name))) throw new InstallError(`no ${list} entry ${name} (chosen in tailor-agents.json)`);
  }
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

// A helper's own text ends its file, or in Codex the last text value of it.
function withFacts(text, facts) {
  const section = `\n\n## This repo\n\n${facts}\n`;
  const end = text.trimEnd();
  if (!end.endsWith("'''")) return `${end}${section}`;
  return `${end.slice(0, -3).trimEnd()}${section.replaceAll("'''", '```')}'''\n`;
}

function adaptText(installedPath, text, context) {
  const adapted = text.replace(...context.layout.ownFolders);
  if (installedPath === 'skills/tech-guides/SKILL.md') return filterGuideTable(adapted, context.chosen.guides);
  const [list, name] = partOf(installedPath) ?? [];
  const facts = list === 'agents' ? helperFacts(context.profileText, name) : '';
  return facts === '' ? adapted : withFacts(adapted, facts);
}

// The rules after the client's preface; a front matter (Copilot's applyTo) stays first.
function rulesText(client, context) {
  const text = adaptText(context.layout.rules.source, context.rendered.get(context.layout.rules.source).toString('utf8'), context);
  const frontMatter = /^---\n[\s\S]*?\n---\n+/.exec(text)?.[0] ?? '';
  return frontMatter + fs.readFileSync(path.join(TEMPLATE_DIR(client), 'rules-preface.md'), 'utf8').replace(/\r\n/g, '\n') + text.slice(frontMatter.length);
}

function setupScript(steps, variables) {
  const read = name => fs.readFileSync(path.join(TEMPLATE_DIR('claude'), 'setup', `${name}.sh`), 'utf8').replace(/\r\n/g, '\n');
  const exports = Object.entries(variables).map(([name, value]) => {
    if (!/^[A-Z_]+$/.test(name) || !/^[\w.-]+$/.test(value)) throw new InstallError(`tailor-agents.json: setup ${name} is not a plain name and value`);
    return `export ${name}=${value}\n`;
  });
  return [read('common'), '\n', ...exports, ...steps.map(read), read('end')].join('');
}

function claudeExtra({ chosen, config }) {
  return {
    '.claude/hooks/cloud-hook.cjs': fs.readFileSync(path.join(TEMPLATE_DIR('claude'), 'cloud-hook.cjs')),
    '.claude/hooks/copy-parts.cjs': fs.readFileSync(path.join(LAUNCHER_DIR, 'copy-parts.cjs')),
    '.claude/hooks/package.json': PACKAGE_TEXT,
    '.claude/.gitattributes': ATTRIBUTES_TEXT,
    ...(chosen.setup.length > 0 ? { '.claude/cloud-setup.sh': setupScript(chosen.setup, config.setup ?? {}) } : {}),
  };
}

// The launcher of the other three, with what it copies into the config dir.
function launcherFiles(client, { layout, rendered }) {
  const folder = path.posix.dirname(layout.roots.hooks);
  const { adapter, files = [] } = layout.launcher;
  const parts = [
    ...['hooks', 'scripts', 'project'].map(name => [layout.roots[name], name]),
    [layout.roots.skills, 'tailor-agents/skills'], ...files.map(name => [`${folder}/${name}`, name]),
  ];
  return {
    ...Object.fromEntries(['launch.cjs', 'copy-parts.cjs'].map(name => [`${folder}/${name}`, fs.readFileSync(path.join(LAUNCHER_DIR, name))])),
    ...Object.fromEntries(files.map(name => [`${folder}/${name}`, rendered.get(name)])),
    [`${folder}/launch.json`]: toJson({ client, configDir: layout.configDir, adapter, parts }),
    [`${folder}/package.json`]: PACKAGE_TEXT,
    [`${folder}/.gitattributes`]: ATTRIBUTES_TEXT,
  };
}

// Copilot's cloud agent reads only `bash` (or `command`) of a hook; the CLI on Windows takes `powershell`. Both start in
// the repo's top folder.
function copilotExtra(context) {
  const document = JSON.parse(context.rendered.get('tailor-agents.hooks.json').toString('utf8'));
  for (const handlers of Object.values(document.hooks)) {
    for (const handler of handlers) {
      const command = `node .github/tailor-agents/launch.cjs ${handler.args.at(-1)}`;
      delete handler.exec;
      delete handler.args;
      Object.assign(handler, { bash: command, powershell: command });
    }
  }
  return { ...launcherFiles('copilot', context), [COPILOT_HOOKS_FILE]: toJson(document) };
}

function opencodeExtra(context) {
  const servers = Object.entries(context.chosen.mcpServers).map(([name, server]) => [name, server.url
    ? { type: 'remote', url: server.url } : { type: 'local', command: [server.command, ...(server.args ?? [])] }]);
  return {
    ...launcherFiles('opencode', context),
    '.opencode/plugins/tailor-agents.js': fs.readFileSync(path.join(TEMPLATE_DIR('opencode'), 'plugin.js')),
    '.opencode/opencode.json': toJson({
      $schema: 'https://opencode.ai/config.json',
      instructions: [context.layout.rules.target],
      ...(servers.length > 0 ? { mcp: { servers: Object.fromEntries(servers) } } : {}),
    }),
  };
}

const tomlText = value => (Array.isArray(value) ? `[${value.map(tomlText).join(', ')}]` : JSON.stringify(value));

// Codex runs a hook in the folder of the session, so the command looks the repo's top folder up; the line reads the same
// in PowerShell and bash.
function codexExtra(context) {
  const hooks = JSON.parse(context.rendered.get('codex-hooks.json').toString('utf8'));
  for (const groups of Object.values(hooks.hooks)) {
    for (const handler of groups.flatMap(group => group.hooks)) {
      const event = /codex-adapter\.mjs' ([\w-]+)/.exec(handler.command)[1];
      handler.command = `node "$(git rev-parse --show-toplevel)/.codex/tailor-agents/launch.cjs" ${event}`;
    }
  }
  const template = context.rendered.get('config.toml').toString('utf8');
  const helpers = template.split(/^(?=\[)/m).filter(section => context.chosen.agents.has(/^\[agents\.([\w-]+)\]/.exec(section)?.[1]));
  const servers = Object.entries(context.chosen.mcpServers).map(([name, server]) => [`[mcp_servers.${name}]`,
    ...['url', 'command', 'args'].filter(key => server[key]).map(key => `${key} = ${tomlText(server[key])}`), ''].join('\n'));
  return {
    ...launcherFiles('codex', context),
    '.codex/hooks.json': toJson(hooks),
    '.codex/config.toml': `# Installed by TailorAgents; Codex reads it once you trust this repo.\n\n${[...helpers, ...servers].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`,
  };
}

// Repo path -> content of every file of one client that is wholly ours.
export function clientFiles(client, { chosen, config, profileText }) {
  const layout = LAYOUTS[client];
  const rendered = renderForRepo(client);
  const context = { layout, rendered, chosen, config, profileText };
  const files = new Map();
  for (const [installedPath, bytes] of rendered) {
    const repoPath = installedPath === layout.rules.source ? null : repoPathOf(installedPath, layout, chosen);
    if (repoPath === null) continue;
    const isText = /\.(md|toml)$/.test(repoPath);
    files.set(repoPath, isText ? Buffer.from(adaptText(installedPath, bytes.toString('utf8'), context)) : bytes);
  }
  files.set(layout.rules.target, Buffer.from(rulesText(client, context)));
  for (const [repoPath, content] of Object.entries(layout.extra(context))) files.set(repoPath, Buffer.from(content));
  return files;
}
