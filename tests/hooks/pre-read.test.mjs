// Checks that hooks/cc/pre-read.js refuses a Read, Glob or Grep of another agent client's folders and files
// (client.json foreignRoots) and lets every other read through. It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { configSecretCases, credentialPathCases, readClient } from '../core/pre-bash-cases.mjs';
import { REPO_DIR, ALL_CLIENTS, describeEachClient, hookEnvironment, makeScratchTemp } from '../support/rendered-clients.mjs';

// The first PATH folder holding the command (rg), or null.
function lookupOnPath(name) {
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat'] : [''];
  for (const folder of (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const extension of extensions) if (fs.existsSync(path.join(folder, name + extension))) return path.join(folder, name + extension);
  }
  return null;
}

describeEachClient(ALL_CLIENTS, target => {
  const TREE_DIR = target.treeDir;
  // the hook's TEMP: a scratch folder, so no hook log reaches the real %TEMP%\<client>
  const TEMP_ROOT = makeScratchTemp('pre-read-temp');
  const HOOK = path.join(TREE_DIR, 'hooks', 'cc', 'pre-read.js');
  const CLIENT = readClient(TREE_DIR);
  const HOOK_TIMEOUT_MS = 10000;
  // proc.js BUDGET_MARGIN_MS: the part of a hook's budget kept back for start-up and exit
  const BUDGET_MARGIN_MS = 2000;
  // a path inside a foreign root "belongs to" it; a search folder that only contains one "holds" it
  const REFUSAL = /^hook pre-read: .* (?:holds a Windows device path .*Use: the plain path|(?:belongs to another agent client|may hold another agent client's folder \(.*\); name the file, or (?:give the search|search) a folder below it|may hold another agent client's folder \(.*\))\. Use: this client's own config dir)/;
  // another client's config dir below the home folder and its temp folder (the first such foreignRoots entries)
  const FOREIGN_CONFIG = path.join(os.homedir(), ...CLIENT.foreignRoots.find(root => root.startsWith('~/')).slice(2).split('/'));
  const FOREIGN_TEMP = path.join(TEMP_ROOT, CLIENT.foreignRoots.find(root => root.startsWith('<temp>/')).slice('<temp>/'.length));
  const forward = text => text.replace(/\\/g, '/');
  // that config dir below its drive root (Users/<user>/.claude), and the drive letter, for \\localhost\<drive>$ spellings
  const DRIVE = FOREIGN_CONFIG[0].toLowerCase();
  const FOREIGN_FROM_DRIVE = forward(FOREIGN_CONFIG).slice(3);
  // that config dir with its first name as * (.claude -> *, .config/opencode -> */opencode): the file tools' globs match
  // dot-names
  const FOREIGN_CONFIG_FIRST_GLOB = ['*', ...path.relative(os.homedir(), FOREIGN_CONFIG).split(path.sep).slice(1)].join('/');
  // the folder above that config dir: a search there reads it
  const FOREIGN_CONFIG_PARENT = path.dirname(FOREIGN_CONFIG);
  const HOME = os.homedir();
  // that config dir below the home folder (.config/opencode), and a project folder below the home folder for a glob
  // that limits a home-wide Grep to it (Desktop/Dev/<repo>/core/**)
  const FOREIGN_FROM_HOME = forward(path.relative(HOME, FOREIGN_CONFIG));
  const REPO_FROM_HOME = forward(path.relative(HOME, REPO_DIR));
  const REPO_BELOW_HOME = !REPO_FROM_HOME.startsWith('..') && !path.isAbsolute(REPO_FROM_HOME);
  // a path with its last character as a %xx URL escape (.claude -> .claud%65), as a browser decodes it
  const lastEscaped = text => `${text.slice(0, -1)}%${text.charCodeAt(text.length - 1).toString(16)}`;
  const FOREIGN_CONFIG_NAME = path.basename(FOREIGN_CONFIG);
  // Only Copilot's Grep and Glob search the folders of a paths field instead of the working directory (client.json
  // searchPathsField); a client without the field may drop it and search the working directory, so that stays checked.
  const PATHS_REPLACE_CWD = target.id === 'copilot' ? 0 : 2;

  function runHook(toolName, toolInput, cwd = REPO_DIR, env = {}) {
    const input = { tool_name: toolName, tool_input: toolInput, cwd };
    const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
      env: hookEnvironment(TEMP_ROOT, env) });
    return { status: result.status, stderr: (result.stderr || '').trim() };
  }

  // [name, tool, tool_input, cwd or null, expected exit code]
  const CASES = [
    ['Read of a file in another client\'s config dir', 'Read', { file_path: path.join(FOREIGN_CONFIG, 'settings.json') }, null, 2],
    ['Read with forward slashes', 'Read', { file_path: forward(path.join(FOREIGN_CONFIG, 'settings.json')) }, null, 2],
    ['Read of another client\'s temp folder', 'Read', { file_path: path.join(FOREIGN_TEMP, 'x.txt') }, null, 2],
    ['Read relative to a home working directory', 'Read', { file_path: path.relative(os.homedir(), path.join(FOREIGN_CONFIG, 'x')) }, os.homedir(), 2],
    ['Read through ..', 'Read', { file_path: [REPO_DIR, path.relative(REPO_DIR, FOREIGN_CONFIG), 'x'].join(path.sep) }, null, 2],
    ['Glob in another client\'s folder', 'Glob', { pattern: '**/*.json', path: FOREIGN_CONFIG }, null, 2],
    ['Glob whose pattern names the folder', 'Glob', { pattern: `${forward(FOREIGN_CONFIG).slice(0, -1)}*/**` }, null, 2],
    ['Grep in another client\'s folder', 'Grep', { pattern: 'x', path: FOREIGN_TEMP }, null, 2],
    ['Read of a project file', 'Read', { file_path: path.join(REPO_DIR, 'README.md') }, null, 0],
    ['Read of a relative project file', 'Read', { file_path: 'README.md' }, null, 0],
    ['Read of the own temp folder', 'Read', { file_path: path.join(TEMP_ROOT, CLIENT.tempName, 'x.txt') }, null, 0],
    ['Read of a folder named like the root plus a suffix', 'Read', { file_path: `${FOREIGN_CONFIG}-old${path.sep}x` }, null, 0],
    ['Grep whose pattern is the folder\'s path (a pattern is text)', 'Grep', { pattern: forward(FOREIGN_CONFIG), path: REPO_DIR }, null, 0],
    ['Glob of project files', 'Glob', { pattern: '**/*.md' }, null, 0],
    ['Grep whose paths list names the folder', 'Grep', { pattern: 'x', paths: [FOREIGN_CONFIG] }, null, 2],
    ['Grep with the folder in a nested field', 'Grep', { pattern: 'x', options: { roots: [forward(FOREIGN_TEMP)] } }, null, 2],
    ['Grep in the folder that holds another client\'s temp folder', 'Grep', { pattern: 'x', path: path.dirname(FOREIGN_TEMP) }, null, 2],
    ['Grep in the folder above another client\'s config dir', 'Grep', { pattern: 'x', path: FOREIGN_CONFIG_PARENT }, null, 2],
    ['Glob whose * matches a dot-name folder', 'Glob', { pattern: `${FOREIGN_CONFIG_FIRST_GLOB}/settings.json`, path: os.homedir() }, null, 2],
    // Grep runs rg --hidden: in the home folder it reads every client's folder, so only a glob that limits it to a
    // folder below lets it run; Glob there lists names only
    ['Grep in the home folder', 'Grep', { pattern: 'x', path: HOME }, null, 2],
    ['Grep in the home folder spelled ~', 'Grep', { pattern: 'x', path: '~' }, null, 2],
    ['Grep in the home folder with a trailing slash', 'Grep', { pattern: 'x', path: `${forward(HOME)}/` }, null, 2],
    ['Grep without a path in the home folder', 'Grep', { pattern: 'x' }, HOME, 2],
    ['Grep in the home folder whose glob limits it to a project below', 'Grep', { pattern: 'x', path: HOME, glob: `${REPO_FROM_HOME}/core/**` }, null,
      REPO_BELOW_HOME ? 0 : 2],
    ['Grep in the home folder whose glob reaches another client\'s folder', 'Grep', { pattern: 'x', path: HOME, glob: `${FOREIGN_FROM_HOME}/**` }, null, 2],
    ['Glob in the home folder (names only)', 'Glob', { pattern: '*.md', path: HOME }, null, 0],
    // the client expands ~ and opens /c/x as C:\x
    ['Read of another client\'s file as ~/', 'Read', { file_path: `~/${FOREIGN_FROM_HOME}/settings.json` }, null, 2],
    ['Read of another client\'s file in its Git Bash /c/ form', 'Read', { file_path: `/${DRIVE}/${FOREIGN_FROM_DRIVE}/settings.json` }, null, 2],
    ['Grep in the own temp folder', 'Grep', { pattern: 'x', path: path.join(TEMP_ROOT, CLIENT.tempName) }, null, 0],
    ['Glob of project files one folder down', 'Glob', { pattern: '*/*.md', path: REPO_DIR }, null, 0],
    // a drive's root holds every client's folder, in each spelling (a bare C: or /c is not the hook's own folder)
    ['Grep of the drive root C:/', 'Grep', { pattern: 'x', path: `${DRIVE.toUpperCase()}:/` }, null, 2],
    ['Grep of the drive root C:\\', 'Grep', { pattern: 'x', path: `${DRIVE.toUpperCase()}:\\` }, null, 2],
    ['Grep of the drive root as a bare C:', 'Grep', { pattern: 'x', path: `${DRIVE.toUpperCase()}:` }, null, 2],
    ['Grep of the drive root in its Git Bash /c form', 'Grep', { pattern: 'x', path: `/${DRIVE}` }, null, 2],
    ['Grep of the drive root spelled C:/.', 'Grep', { pattern: 'x', path: `${DRIVE.toUpperCase()}:/.` }, null, 2],
    ['Grep of the drive root through ..', 'Grep', { pattern: 'x', path: `${DRIVE.toUpperCase()}:/Users/..` }, null, 2],
    ['Glob of the drive root C:/', 'Glob', { pattern: '*.json', path: `${DRIVE.toUpperCase()}:/` }, null, 2],
    // the file tools' ** stands for any number of folders
    ['Glob whose ** spans the folders above another client\'s config dir', 'Glob', { pattern: `${DRIVE}:/**/${FOREIGN_CONFIG_NAME}/*.json` }, null, 2],
    ['Glob whose ** stays in the project', 'Glob', { pattern: `${forward(REPO_DIR)}/**/*.md` }, null, 0],
    // a path in a remote repository ({owner, repo, path}) is no folder on this disk; a local drive path still is
    ['an MCP repository read of the repository root /', 'mcp__github__get_file_contents', { owner: 'o', repo: 'r', path: '/' }, null, 0],
    ['an MCP repository read of /c (a repository folder)', 'mcp__github__get_file_contents', { owner: 'o', repo: 'r', path: `/${DRIVE}` }, null, 0],
    ['an MCP repository input naming a local drive root', 'mcp__github__get_file_contents', { owner: 'o', repo: 'r', path: `${DRIVE.toUpperCase()}:/` }, null, 2],
    ['an MCP file system listing of /', 'mcp__fs__list_directory', { path: '/' }, null, 2],
    // a file: URL is checked as a browser decodes it
    ['an MCP file URL of another client\'s folder with a %xx escape', 'mcp__plugin_playwright_playwright__browser_navigate',
      { url: `file:///${lastEscaped(forward(FOREIGN_CONFIG))}/auth.json` }, null, 2],
    ['an MCP file URL of another client\'s temp folder with a %xx escape', 'mcp__web__open', { url: `file:///${lastEscaped(forward(FOREIGN_TEMP))}/x` }, null, 2],
    ['an MCP file URL of a project file with a %xx escape', 'mcp__web__open', { url: `file:///${forward(REPO_DIR)}/READM%45.md` }, null, 0],
    // a search with no path field reads the working directory: refused when that folder holds another client's folder
    ['Grep without a path in a folder that holds another client\'s temp folder', 'Grep', { pattern: 'x' }, TEMP_ROOT, 2],
    ['Glob without a path in a folder that holds another client\'s temp folder', 'Glob', { pattern: '*.json' }, TEMP_ROOT, 2],
    ['Grep without a path in the project folder', 'Grep', { pattern: 'x' }, REPO_DIR, 0],
    ['List without a path in a folder that holds another client\'s temp folder', 'List', {}, TEMP_ROOT, 2],
    // Copilot's Grep and Glob name their folders in paths, as a text or a list; the working directory is searched only
    // when paths names none (an empty text is the working directory). For the other clients it is always searched too.
    ['Grep whose paths text names the project, in a folder that holds another client\'s temp folder', 'Grep', { pattern: 'x', paths: REPO_DIR }, TEMP_ROOT, PATHS_REPLACE_CWD],
    ['Grep whose paths list names the project, there', 'Grep', { pattern: 'x', paths: [REPO_DIR] }, TEMP_ROOT, PATHS_REPLACE_CWD],
    ['Glob whose paths text names the project, there', 'Glob', { pattern: '*.md', paths: REPO_DIR }, TEMP_ROOT, PATHS_REPLACE_CWD],
    ['Glob whose paths list names the project, there', 'Glob', { pattern: '*.md', paths: [REPO_DIR] }, TEMP_ROOT, PATHS_REPLACE_CWD],
    ['Grep whose path names the project and whose paths names it too, there', 'Grep', { pattern: 'x', path: REPO_DIR, paths: [REPO_DIR] }, TEMP_ROOT, 0],
    ['Grep with an empty paths list, there', 'Grep', { pattern: 'x', paths: [] }, TEMP_ROOT, 2],
    ['Glob with an empty paths text, there', 'Glob', { pattern: '*.md', paths: '' }, TEMP_ROOT, 2],
    ['Grep whose paths list holds the project and an empty text, there', 'Grep', { pattern: 'x', paths: [REPO_DIR, ''] }, TEMP_ROOT, 2],
    ['Glob whose paths list holds the project and another client\'s folder', 'Glob', { pattern: '*.md', paths: [REPO_DIR, FOREIGN_CONFIG] }, null, 2],
    // only the file tools search the working directory: a web search or an MCP tool named search or list does not
    ['web_search in a folder that holds another client\'s temp folder', 'web_search', { query: 'x' }, TEMP_ROOT, 0],
    ['an MCP search tool there', 'mcp__docs__search_docs', { query: 'x' }, TEMP_ROOT, 0],
    ['an MCP list tool there', 'mcp__sessions__list_sessions', {}, TEMP_ROOT, 0],
    ['an MCP tool whose input names another client\'s folder', 'mcp__fs__read_text', { path: path.join(FOREIGN_CONFIG, 'x') }, null, 2],
    ['an MCP text field holding a path word of another client\'s folder', 'mcp__docs__fetch', { text: `${forward(FOREIGN_CONFIG)}/x` }, null, 2],
    // prose is searched for a whole path of another client's folder too: it may be code that reads it
    ['an MCP docs text that names another client\'s folder', 'mcp__docs__fetch', { text: `the config is in ${forward(FOREIGN_CONFIG)}/config.toml` }, null, 2],
    ['an MCP text with a line break before the folder', 'mcp__docs__fetch', { text: `see:\n${forward(FOREIGN_CONFIG)}/x` }, null, 2],
    ['an MCP code string that reads a file of another client\'s folder', 'mcp__x__run', { code: `fs.readFileSync('${forward(FOREIGN_CONFIG)}/auth.json', 'utf8')` }, null, 2],
    ['an MCP code string that joins the home folder with another client\'s folder', 'mcp__x__run',
      { code: `fs.readFileSync(path.join(require('os').homedir(), ${FOREIGN_FROM_HOME.split('/').map(name => `'${name}'`).join(', ')}, 'auth.json'))` }, null, 2],
    // an escaped regular expression holds \\.\, a device path only when a device's name follows
    ['an MCP file text with an escaped regular expression', 'mcp__github__create_file', { content: '{"pattern": "^\\\\w+\\\\.\\\\w+$"}' }, null, 0],
    ['an MCP code string with an escaped regular expression', 'mcp__web__evaluate', { function: '() => new RegExp("\\\\s*\\\\.\\\\s*")' }, null, 0],
    ['an MCP code string that reads a device path', 'mcp__x__run', { code: "fs.readFileSync('//?/GLOBALROOT/Device/HarddiskVolume1/x')" }, null, 2],
    // no tool expands the braces of an MCP text
    ['an MCP JSON text with eight small objects', 'mcp__db__insert', { rows: JSON.stringify(Array.from({ length: 8 }, (unused, id) => ({ id, ok: true }))) }, null, 0],
    ['an MCP docs text that names a folder like it plus a suffix', 'mcp__docs__fetch', { text: `see ${forward(FOREIGN_CONFIG)}-old/x for that` }, null, 0],
    ['an MCP web address that ends in the folder\'s name', 'mcp__web__fetch', { url: `https://example.com/${path.basename(FOREIGN_CONFIG)}` }, null, 0],
    // a question tool only shows its text to the user: a recap may name any folder
    ...(CLIENT.questionTools || []).map(tool => [`the question tool ${tool.name} with text naming another client's folder`, tool.name,
      { recap: `installed into ${forward(FOREIGN_CONFIG)}/AGENTS.md`, question: `keep ${forward(FOREIGN_CONFIG)}/x?` }, null, 0]),
    // an administrative share of any host (this PC's LAN address too) is taken for the local drive
    // the name of a settings file is looked up too, on the local drive: the host that does not answer is never asked
    ['Read of a settings file elsewhere through the c$ share of another host name', 'Read', { file_path: `\\\\192.0.2.2\\${DRIVE}$\\no-such-folder\\settings.json` }, null, 0],
    ['Read of an 8.3 name through the c$ share of another host name', 'Read', { file_path: `\\\\192.0.2.3\\${DRIVE}$\\no-such-folder\\SETTIN~1.JSO` }, null, 0],
    ['Read through the c$ share of another host name', 'Read', { file_path: `\\\\192.0.2.1\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    // the same disk folder through the loopback administrative share (\\localhost\c$, \\127.0.0.1\c$, \\?\UNC\...)
    ['Read through the \\\\localhost\\c$ share', 'Read', { file_path: `//localhost/${DRIVE}$/${FOREIGN_FROM_DRIVE}/settings.json` }, null, 2],
    ['Read through the \\\\127.0.0.1\\c$ share with backslashes', 'Read', { file_path: `\\\\127.0.0.1\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read through the \\\\?\\UNC\\localhost share', 'Read', { file_path: `\\\\?\\UNC\\localhost\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read through the \\\\<computer name> share', 'Read', { file_path: `//${os.hostname()}/${DRIVE}$/${FOREIGN_FROM_DRIVE}/settings.json` }, null, 2],
    ['Read of a project file through the loopback share', 'Read', { file_path: `//localhost/${DRIVE}$/${forward(REPO_DIR).slice(3)}/README.md` }, null, 0],
    // Windows drops a trailing dot or space of a folder name
    ['Read with a trailing dot after the folder name', 'Read', { file_path: `${FOREIGN_CONFIG}.${path.sep}settings.json` }, null, 2],
    ['Read with a trailing space after the folder name', 'Read', { file_path: `${FOREIGN_CONFIG} /settings.json` }, null, 2],
    // device paths reach any file under another name: refused outright
    ['Read of a \\\\?\\GLOBALROOT device path', 'Read', { file_path: '\\\\?\\GLOBALROOT\\Device\\HarddiskVolume1\\x.txt' }, null, 2],
    ['Read of a \\\\?\\BootPartition device path', 'Read', { file_path: `\\\\?\\BootPartition\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read of a \\\\?\\Global\\C: device path', 'Read', { file_path: `\\\\?\\Global\\${DRIVE}:\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read that climbs out of \\\\.\\pipe\\ through a folder with a space', 'Read', { file_path: `\\\\.\\pipe\\a b\\..\\..\\BootPartition\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read through the \\\\::1\\c$ share', 'Read', { file_path: `\\\\::1\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read through \\\\?\\UNC\\0:0:0:0:0:0:0:1', 'Read', { file_path: `\\\\?\\UNC\\0:0:0:0:0:0:0:1\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read through the \\\\::0:0:0:0:0:0:1\\c$ share', 'Read', { file_path: `\\\\::0:0:0:0:0:0:1\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read through the \\\\[::0.0.0.1]\\c$ share', 'Read', { file_path: `\\\\[::0.0.0.1]\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read through the --0-0-0-0-0-0-1.ipv6-literal.net share', 'Read', { file_path: `\\\\--0-0-0-0-0-0-1.ipv6-literal.net\\${DRIVE}$\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read that climbs out of \\\\.\\pipe\\ through a folder with a quote', 'Read', { file_path: `\\\\.\\pipe\\a"b\\..\\..\\BootPartition\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read that climbs out of \\\\.\\pipe\\ through a folder with a line break', 'Read', { file_path: `\\\\.\\pipe\\a\nb\\..\\..\\BootPartition\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\x` }, null, 2],
    ['Read that climbs out of \\\\.\\pipe\\ with ..', 'Read',{ file_path: `\\\\.\\pipe\\..\\BootPartition\\${FOREIGN_FROM_DRIVE.replace(/\//g, '\\')}\\settings.json` }, null, 2],
    ['Read of a \\\\?\\Volume{GUID} device path', 'Read', { file_path: '\\\\?\\Volume{00000000-0000-0000-0000-000000000000}\\x.txt' }, null, 2],
    ['Read of a loopback share spelled \\\\127.1\\', 'Read', { file_path: `//127.1/${DRIVE}$/${FOREIGN_FROM_DRIVE}/settings.json` }, null, 2],
    ['Read of a named pipe', 'Read', { file_path: '\\\\.\\pipe\\x' }, null, 0],
    ['Read of a \\\\.\\ device path to a project file', 'Read', { file_path: `\\\\.\\${path.join(REPO_DIR, 'README.md')}` }, null, 2],
    ['Read of a \\\\?\\ path to a project file', 'Read', { file_path: `\\\\?\\${path.join(REPO_DIR, 'README.md')}` }, null, 0],
  ];

  for (const [name, tool, toolInput, cwd, expect] of CASES) {
    test(`${name} -> ${expect}`, () => {
      const result = runHook(tool, toolInput, cwd || REPO_DIR);
      assert.equal(result.status, expect, result.stderr || '(no stderr)');
      if (expect === 2) assert.match(result.stderr, REFUSAL);
    });
  }

  // secret files (core/hooks/cc/secrets.js) are refused in any folder; a tool that lists names only reads none
  const SECRET_REFUSAL = /^hook pre-read: .* is a secret file\. Use: leave secret files to me/;
  const OUTSIDE = path.join(os.homedir(), 'elsewhere');
  // Secret files in the hook's temp folder (beside this client's own temp folder, which another case searches): one
  // folder no ignore file hides them in, and a git repo that ignores them. Named by their 8.3 short names too: the
  // first .env and mise.local.toml of a new folder are ENV~1 and MISELO~1.TOM.
  const OPEN_SECRETS = path.join(TEMP_ROOT, 'open-secrets');
  const IGNORED_SECRETS = path.join(TEMP_ROOT, 'ignored-secrets');
  for (const folder of [OPEN_SECRETS, IGNORED_SECRETS]) {
    fs.mkdirSync(folder, { recursive: true });
    for (const name of ['.env', 'mise.local.toml', 'server.key', 'notes.md']) fs.writeFileSync(path.join(folder, name), 'SECRET=x\n');
  }
  fs.writeFileSync(path.join(IGNORED_SECRETS, '.gitignore'), '.env\nmise.local.toml\nserver.key\n');
  spawnSync('git', ['init', '-q', IGNORED_SECRETS], { timeout: HOOK_TIMEOUT_MS });
  // a drive with 8.3 short names off (fsutil 8dot3name) makes none: the cases that name the files by them skip there
  const SHORT_NAMES_SKIP = fs.existsSync(path.join(OPEN_SECRETS, 'ENV~1')) ? false : '8.3 short names are not enabled on this drive';
  const shortNameSkip = toolInput => (/~\d/.test(path.basename(toolInput.file_path ?? toolInput.path ?? '')) ? SHORT_NAMES_SKIP : false);
  const SECRET_CASES = [
    ['Read of .env in the project', 'Read', { file_path: path.join(REPO_DIR, '.env') }, 2],
    ['Read of .env.local outside the working directory', 'Read', { file_path: path.join(OUTSIDE, '.env.local') }, 2],
    ['Read of an SSH key outside the working directory', 'Read', { file_path: path.join(os.homedir(), '.ssh', 'id_ed25519') }, 2],
    ['Read of a .pem in any case', 'Read', { file_path: path.join(OUTSIDE, 'cert.PEM') }, 2],
    ['Read of .envrc', 'Read', { file_path: '.envrc' }, 2],
    ['Read of mise.local.toml', 'Read', { file_path: path.join(OUTSIDE, 'mise.local.toml') }, 2],
    ['Grep of a .env file', 'Grep', { pattern: 'TOKEN', path: path.join(REPO_DIR, '.env') }, 2],
    // Windows opens .env for .env\ and .env\. too, and for its 8.3 short name
    ['Read of .env with a trailing \\', 'Read', { file_path: `${path.join(REPO_DIR, '.env')}\\` }, 2],
    ['Read of .env with a trailing \\.', 'Read', { file_path: `${path.join(REPO_DIR, '.env')}\\.` }, 2],
    ['Read of .env by its 8.3 short name', 'Read', { file_path: path.join(OPEN_SECRETS, 'ENV~1') }, 2],
    ['Grep of mise.local.toml by its 8.3 short name', 'Grep', { pattern: 'x', path: path.join(OPEN_SECRETS, 'MISELO~1.TOM') }, 2],
    ['Read of an ordinary file by its 8.3 short name', 'Read', { file_path: path.join(IGNORED_SECRETS, 'GITIGN~1') }, 0],
    // Windows opens .env for an NTFS stream name and for a name with trailing dots or spaces
    ['Read of the .env data stream', 'Read', { file_path: 'C:/p/.env::$DATA' }, 2],
    ['Read of .env with an empty stream name', 'Read', { file_path: 'C:/p/.env:' }, 2],
    ['Read of .env with a trailing space', 'Read', { file_path: 'C:/p/.env ' }, 2],
    ['Read of .env with a trailing dot', 'Read', { file_path: 'C:/p/.env.' }, 2],
    ['Read of a Go file about SSH keys', 'Read', { file_path: path.join(OUTSIDE, 'id_rsa.go') }, 0],
    ['Read of a Go test file about SSH keys', 'Read', { file_path: path.join(OUTSIDE, 'id_rsa_test.go') }, 0],
    ['Grep whose {...} group names code files only', 'Grep', { pattern: 'x', glob: '*.{js,ts}' }, 0],
    ['Read of an env template', 'Read', { file_path: path.join(OUTSIDE, '.env.example') }, 0],
    ['Read of a .env.dist template', 'Read', { file_path: '.env.dist' }, 0],
    ['Read of a public SSH key', 'Read', { file_path: path.join(os.homedir(), '.ssh', 'id_ed25519.pub') }, 0],
    // key containers and credential stores by name, in any folder (SECRETS-06)
    ['Read of a .pfx key container', 'Read', { file_path: 'C:/x/server.pfx' }, 2],
    ['Read of a .p12 key container', 'Read', { file_path: path.join(OUTSIDE, 'client.P12') }, 2],
    ['Read of a PuTTY key', 'Read', { file_path: 'C:/x/putty.ppk' }, 2],
    ['Read of .git-credentials', 'Read', { file_path: path.join(OUTSIDE, '.git-credentials') }, 2],
    ['Read of a .credentials.json', 'Read', { file_path: path.join(OUTSIDE, '.credentials.json') }, 2],
    ['Read of an mcp-auth.json', 'Read', { file_path: path.join(OUTSIDE, 'mcp-auth.json') }, 2],
    // auth.json and .claude.json are secret only as a client's own store (credentialPaths), not in a project
    ['Read of a project auth.json', 'Read', { file_path: path.join(REPO_DIR, 'locales', 'auth.json') }, 0],
    ['Read of a project .claude.json', 'Read', { file_path: path.join(REPO_DIR, 'docs', '.claude.json') }, 0],
    ['Glob listing .env names reads no contents', 'Glob', { pattern: '**/.env' }, 0],
    // an MCP tool named list may read the file: only the file tools Glob and List list names alone
    ['an MCP list tool given a .env file', 'mcp__fs__list_files', { file: 'C:/p/.env' }, 2],
    ['an MCP path field holding a bare .env', 'mcp__fs__read_text', { path: '.env' }, 2],
    ['an MCP text field holding a .env path word', 'mcp__docs__fetch', { text: 'C:/p/.env' }, 2],
    ['an MCP file URL of a .env file', 'mcp__web__open', { url: 'file:///C:/p/.env' }, 2],
    ['an MCP file URL of a .env file spelled %2Eenv', 'mcp__web__open', { url: 'file:///C:/p/%2Eenv' }, 2],
    ['an MCP file URL of an SSH key spelled id%5Frsa', 'mcp__web__open', { url: 'file:///C:/p/.ssh/id%5Frsa' }, 2],
    ['an MCP file URL of a .env file with a legacy C| drive', 'mcp__web__open', { url: 'file:///C|/p/.%65nv' }, 2],
    // a path with a space is still a path: by its rooted start in any field, else in a field named for one
    ['an MCP path with a space to a .env file', 'mcp__filesystem__read_text_file', { path: 'C:/Users/Test User/app/.env' }, 2],
    ['an MCP path with a space and backslashes to an SSH key', 'mcp__filesystem__read_text_file', { path: 'C:\\Users\\Test User\\.ssh\\id_rsa' }, 2],
    ['an MCP upload of a .env file below a folder with a space', 'mcp__plugin_playwright_playwright__browser_file_upload', { paths: ['C:/p/a.png', 'C:/My Projects/app/.env'] }, 2],
    ['an MCP text field holding a path with a space to a .env file', 'mcp__docs__fetch', { text: 'C:/My Projects/app/.env' }, 2],
    ['an MCP home path with a space to a .pem file', 'mcp__x__open', { name: '~/my certs/server.pem' }, 2],
    ['an MCP $HOME path with a space to a .env file', 'mcp__x__open', { name: '$HOME/my app/.env' }, 2],
    ['an MCP %USERPROFILE% path with a space to a .env file', 'mcp__x__open', { name: '%USERPROFILE%\\my app\\.env' }, 2],
    ['an MCP Git Bash path with a space to a .env file', 'mcp__x__open', { name: '/c/My Projects/.env' }, 2],
    ['an MCP file URL with a space to a .env file', 'mcp__web__open', { url: 'file:///C:/My Projects/.env' }, 2],
    ['an MCP relative path with a space to a .env file', 'mcp__fs__read_text', { file: 'my app/.env' }, 2],
    ['an MCP path with a space to a project file', 'mcp__filesystem__read_text_file', { path: 'C:/Users/Test User/app/notes.md' }, 0],
    ['an MCP path with a space to an env template', 'mcp__filesystem__read_text_file', { path: 'C:/Users/Test User/app/.env.example' }, 0],
    ['an MCP issue body that ends in the name of a key', 'mcp__github__create_issue', { title: 'Rotate it', body: 'the build reads certs/server.key' }, 0],
    ['an MCP query with a space that names .env', 'mcp__docs__search', { query: 'how to load src/.env' }, 0],
    ['an MCP element text in a target field that names a key', 'mcp__browser__click', { target: 'button Upload server.key' }, 0],
    ['an MCP slash command that names a key', 'mcp__chat__send', { text: '/renew the server.pem' }, 0],
    ['an MCP slash command that names a key in a folder', 'mcp__chat__send', { text: '/renew the certs/server.pem' }, 0],
    ['an MCP code comment that names a path word .env', 'mcp__x__run', { code: '// reads ./.env' }, 0],
    ['an MCP block comment that names a .env file in a folder', 'mcp__x__run', { code: '/* reads config/.env' }, 0],
    ['an MCP text that starts with one path and ends in another', 'mcp__chat__send', { text: 'C:/app/a.js no longer reads C:/app/.env' }, 0],
    ['an MCP text that starts with one Git Bash path and ends in another', 'mcp__chat__send', { text: '/src/app/server.js reads ~/app/.env' }, 0],
    ['an MCP text that starts with a web route and names a .env file in a folder', 'mcp__chat__send', { text: '/zz-api/login reads config/.env' }, 0],
    ['an MCP text that starts with a web route on a line of its own', 'mcp__chat__send', { text: '/zz-api/login\nreads config/.env' }, 0],
    ['an MCP path field that starts like a web route', 'mcp__fs__read_text', { file: '/zz-api/my app/.env' }, 2],
    ['an MCP path field with a second rooted start', 'mcp__fs__read_text', { file: 'C:/app/a C:/app/.env' }, 2],
    ['an MCP Git Bash path with a space in its second folder to a .env file', 'mcp__x__open', { name: '/mnt/x y/.env' }, 2],
    ['an MCP share path with a space to a .env file', 'mcp__x__open', { name: '\\\\srv\\share\\My Dir\\.env' }, 2],
    ['an MCP text of two lines that starts with a path', 'mcp__chat__send', { text: 'C:/p/a.md\nand then read ./.env' }, 0],
    ['an MCP web address with a space ending in .pem', 'mcp__web__fetch', { uri: 'https://example.com/my certs/server.pem' }, 0],
    // a search query, typed text, prose and web addresses name no file
    ['an MCP docs search for .env', 'mcp__plugin_microsoft-docs_microsoft-learn__microsoft_docs_search', { query: '.env' }, 0],
    ['an MCP browser typing server.key', 'mcp__plugin_playwright_playwright__browser_type', { ref: 'e1', text: 'server.key' }, 0],
    ['an MCP docs text about .env files', 'mcp__docs__fetch', { text: 'put the token in .env and never commit it' }, 0],
    ['an MCP web address ending in .pem', 'mcp__web__fetch', { url: 'https://example.com/certs/server.pem' }, 0],
    ['an MCP web address ending in /.env', 'mcp__plugin_playwright_playwright__browser_navigate', { url: 'https://example.com/.env' }, 0],
    ['Grep whose pattern names .env (a pattern is text)', 'Grep', { pattern: '.env', path: REPO_DIR }, 0],
    // token files of other programs count by their place in the home folder, .netrc by its name
    ['Read of .docker/config.json in the home folder', 'Read', { file_path: path.join(os.homedir(), '.docker', 'config.json') }, 2],
    ['Read of a .netrc file', 'Read', { file_path: 'C:/app/.netrc' }, 2],
    ['Read of .cargo/credentials.toml in the home folder', 'Read', { file_path: path.join(os.homedir(), '.cargo', 'credentials.toml') }, 2],
    ["Read of a project's .kube/config", 'Read', { file_path: 'C:/app/.kube/config' }, 0],
    ["Read of a project's NuGet.Config", 'Read', { file_path: 'C:/app/NuGet.Config' }, 0],
    // names that end in .env, and .env with a - or _ (R5-G2-10)
    ['Read of prod.env', 'Read', { file_path: 'C:/app/prod.env' }, 2],
    ['Grep of prod.env', 'Grep', { pattern: 'x', path: 'C:/app/prod.env' }, 2],
    ['Read of .env-prod', 'Read', { file_path: 'C:/app/.env-prod' }, 2],
    ['Read of .dev.vars', 'Read', { file_path: 'C:/app/.dev.vars' }, 2],
    ['Read of example.env', 'Read', { file_path: 'C:/app/example.env' }, 0],
    ['Read of .env-example', 'Read', { file_path: 'C:/app/.env-example' }, 0],
    ['Read of app.env.ts', 'Read', { file_path: 'C:/app/app.env.ts' }, 0],
    ["Read of a project's .npmrc", 'Read', { file_path: 'C:/app/.npmrc' }, 0],
  ];
  for (const [name, tool, toolInput, expect] of SECRET_CASES) {
    test(`${name} -> ${expect}`, { skip: shortNameSkip(toolInput) }, () => {
      const result = runHook(tool, toolInput);
      assert.equal(result.status, expect, result.stderr || '(no stderr)');
      if (expect === 2) assert.match(result.stderr, SECRET_REFUSAL);
    });
  }

  // (R5-G2-05)
  for (const [file, hint] of [['.kube/config', 'kubectl config view '], ['.nuget/NuGet/NuGet.Config', 'dotnet nuget list source ']]) {
    test(`Read and Grep of ~/${file} are refused and name the command that hides the tokens`, () => {
      const target = path.join(os.homedir(), file);
      for (const [tool, toolInput] of [['Read', { file_path: target }], ['Grep', { pattern: 'x', path: target }]]) {
        const result = runHook(tool, toolInput);
        assert.equal(result.status, 2, result.stderr || '(no stderr)');
        assert.ok(result.stderr.includes(`is a secret file. Use: ${hint}`), result.stderr);
      }
    });
  }

  test('Read of ~/.npmrc is refused and names the command that hides the tokens', () => {
    const result = runHook('Read', { file_path: path.join(os.homedir(), '.npmrc') });
    assert.equal(result.status, 2, result.stderr || '(no stderr)');
    assert.match(result.stderr, /is a secret file\. Use: npm config list /);
  });

  // This client's own credential stores (client.json credentialPaths) in a scratch home, config dir and variable
  // folder: a Read is refused by the whole path and names the entry's `use`; a Grep of the folder that holds one reads
  // it (SECRETS-06).
  const CREDENTIALS_ROOT = makeScratchTemp('pre-read-credentials');
  const credentialStores = new Map(credentialPathCases(TREE_DIR, CREDENTIALS_ROOT).map(testCase => [testCase.file, testCase]));
  for (const { file, env, reason, inFolder } of credentialStores.values()) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{}\n');
    test(`Read of the credential store ${path.relative(CREDENTIALS_ROOT, file)} -> 2`, () => {
      const result = runHook('Read', { file_path: file }, REPO_DIR, env);
      assert.equal(result.status, 2, result.stderr || '(no stderr)');
      assert.match(result.stderr, /is a secret file\. Use: /);
      assert.ok(result.stderr.includes(reason === 'never read secrets from the shell' ? 'leave secret files to me' : reason), result.stderr);
    });
    // RR-FG-01: a variable segment followed by .. opens the store by text (Windows resolves .. before it expands anything)
    for (const variable of ['$NOPE_X', '%NOPE_X%', '$TEMP']) {
      test(`Read of the credential store ${path.relative(CREDENTIALS_ROOT, file)} spelled through ${variable}/.. -> 2`, () => {
        const spelled = `${forward(path.dirname(file))}/${variable}/../${path.basename(file)}`;
        const result = runHook('Read', { file_path: spelled }, REPO_DIR, env);
        assert.equal(result.status, 2, result.stderr || '(no stderr)');
        assert.match(result.stderr, /is a secret file\. Use: /);
      });
    }
    // the home folder itself holds the other clients' folders: a Grep there is refused for them already
    if (path.dirname(file) === path.join(CREDENTIALS_ROOT, 'home')) continue;
    const rgSkip = lookupOnPath('rg') ? false : 'rg is not installed (toolkit essential)';
    test(`Grep of the folder holding ${path.relative(CREDENTIALS_ROOT, file)} -> 2`, { skip: rgSkip }, () => {
      const result = runHook('Grep', { pattern: 'x', path: path.dirname(file) }, REPO_DIR, env);
      assert.equal(result.status, 2, result.stderr || '(no stderr)');
      // a folder below a store that is a folder is refused itself
      assert.match(result.stderr, inFolder ? /is a secret file\. Use: / : /is a secret file this search would read/);
    });
    if (!inFolder) continue;
    test(`Grep of the folder above the one holding ${path.relative(CREDENTIALS_ROOT, file)} -> 2`, { skip: rgSkip }, () => {
      const result = runHook('Grep', { pattern: 'x', path: path.dirname(path.dirname(file)) }, REPO_DIR, env);
      assert.equal(result.status, 2, result.stderr || '(no stderr)');
      assert.match(result.stderr, /is a secret file this search would read/);
    });
    test(`Glob of the folder holding ${path.relative(CREDENTIALS_ROOT, file)} -> 0`, () => {
      const result = runHook('Glob', { pattern: '*', path: path.dirname(path.dirname(file)) }, REPO_DIR, env);
      assert.equal(result.status, 0, result.stderr);
    });
  }

  // This client's settings files that may hold a secret (client.json configsWithSecrets): only a read that shows the
  // secret's line is refused.
  for (const testCase of configSecretCases(TREE_DIR, makeScratchTemp('pre-read-configs')).reads) {
    const skip = testCase.tool === 'Grep' && !lookupOnPath('rg') ? 'rg is not installed (toolkit essential)' : false;
    test(`settings file: ${testCase.name} -> ${testCase.expect}`, { skip }, () => {
      const result = runHook(testCase.tool, testCase.input, REPO_DIR, testCase.env);
      assert.equal(result.status, testCase.expect, result.stderr || '(no stderr)');
      if (testCase.expect === 2) assert.match(result.stderr, new RegExp(`${testCase.reason}\\. Use: `));
    });
  }

  // A folder without a secret file, one whose .env lies in b/, and a repo that ignores the whole folder its key lies in
  // and the .env in web/.
  const CLEAN_FOLDER = path.join(TEMP_ROOT, 'clean-folder');
  const SECRET_BELOW = path.join(TEMP_ROOT, 'secret-below');
  const IGNORED_FOLDER = path.join(TEMP_ROOT, 'ignored-folder');
  const IGNORED_WEB = path.join(IGNORED_FOLDER, 'web');
  const DEEP_SECRET = path.join(TEMP_ROOT, 'deep-secret');
  for (const file of [path.join(CLEAN_FOLDER, 'notes.md'), path.join(SECRET_BELOW, 'a', 'notes.md'), path.join(SECRET_BELOW, 'b', '.env'),
    path.join(DEEP_SECRET, 'cfg', 'live', '.env'),
    path.join(IGNORED_FOLDER, 'notes.md'), path.join(IGNORED_FOLDER, 'out', 'server.key'),
    path.join(IGNORED_WEB, '.env'), path.join(IGNORED_WEB, 'src', 'a.ts')]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'SECRET=x\n');
  }
  fs.writeFileSync(path.join(IGNORED_FOLDER, '.gitignore'), 'out/\n.env\n');
  spawnSync('git', ['init', '-q', IGNORED_FOLDER], { timeout: HOOK_TIMEOUT_MS });

  // A Grep reads the secret files rg lists where it searches (its glob overrides the ignore files, as rg's does): an
  // unignored .env is refused, a git-ignored one is not, and a broad glob is refused only where a secret matches it.
  const LISTING_REFUSAL = /^hook pre-read: .* is a secret file this search would read\. Use: leave secret files to me/;
  // The verdict on a Grep of . in IGNORED_WEB: rg 14 lists its .env there although the .gitignore above hides it, rg 15
  // does not.
  const listedByDot = spawnSync('rg', ['--files', '--hidden', '--glob', '!**/node_modules/**', '--', '.'],
    { cwd: IGNORED_WEB, encoding: 'utf8', timeout: HOOK_TIMEOUT_MS }).stdout || '';
  const DOT_READS_IGNORED = listedByDot.includes('.env') ? 2 : 0;
  // [name, tool_input, cwd, expected exit code]
  // Whether rg, run in `cwd` as a client runs it, gives a file whose name ends in `ending`.
  const rgLists = (target, glob, cwd, ending) => spawnSync('rg', ['--files', '--hidden', '--glob', glob, '--', target], { cwd, encoding: 'utf8', timeout: HOOK_TIMEOUT_MS })
    .stdout.split(/\r?\n/).some(line => line.endsWith(ending));
  const LISTING_CASES = [
    ['Grep of a folder whose .env no ignore file hides', { pattern: 'SECRET', path: OPEN_SECRETS }, REPO_DIR, 2],
    ['Grep without a path in that folder', { pattern: 'SECRET' }, OPEN_SECRETS, 2],
    ['Grep there with the glob *', { pattern: 'SECRET', path: OPEN_SECRETS, glob: '*' }, REPO_DIR, 2],
    // where rg takes the working directory off the path (not on Windows) it leaves ./x, which the glob matches
    ['Grep of a repo whose .env is ignored, its path ending in /., with the glob ./**', { pattern: 'SECRET', path: `${IGNORED_SECRETS}/.`, glob: './**' }, IGNORED_SECRETS,
      rgLists(`${IGNORED_SECRETS}/.`, './**', IGNORED_SECRETS, '.env') ? 2 : 0],
    ['Grep there with the glob **/*', { pattern: 'SECRET', path: OPEN_SECRETS, glob: '**/*' }, REPO_DIR, 2],
    ['Grep there with the glob !*.md', { pattern: 'SECRET', path: OPEN_SECRETS, glob: '!*.md' }, REPO_DIR, 2],
    ['Grep there whose glob reaches *.key files', { pattern: 'x', glob: '*.key' }, OPEN_SECRETS, 2],
    ['Grep there whose glob reaches .env through a {...} group', { pattern: 'x', glob: '*.{env,local}' }, OPEN_SECRETS, 2],
    ['Grep there whose glob reaches .env through a [...] class', { pattern: 'x', glob: '[.]env*' }, OPEN_SECRETS, 2],
    ['Grep there with the glob *.md', { pattern: 'SECRET', path: OPEN_SECRETS, glob: '*.md' }, REPO_DIR, 0],
    ['Grep of a repo whose secrets are git-ignored', { pattern: 'SECRET', path: IGNORED_SECRETS }, REPO_DIR, 0],
    ['Grep without a path in that repo', { pattern: 'SECRET' }, IGNORED_SECRETS, 0],
    // rg's --glob overrides the ignore files: **/* reads the ignored .env too
    ['Grep of that repo with the glob **/*', { pattern: 'SECRET', path: IGNORED_SECRETS, glob: '**/*' }, REPO_DIR, 2],
    ['Grep of that repo with the glob *.md', { pattern: 'SECRET', path: IGNORED_SECRETS, glob: '*.md' }, REPO_DIR, 0],
    ['Grep of that repo whose glob *.toml reaches the ignored mise.local.toml', { pattern: 'x', path: IGNORED_SECRETS, glob: '*.toml' }, REPO_DIR, 2],
    ['Grep with the glob *.toml in this repo', { pattern: 'x', glob: '*.toml' }, REPO_DIR, 0],
    // Codex grep_files and OpenCode grep name their filter include
    ['Grep there whose include limits it to *.md', { pattern: 'SECRET', path: OPEN_SECRETS, include: '*.md' }, REPO_DIR, 0],
    ['Grep there whose include reaches .env', { pattern: 'SECRET', path: OPEN_SECRETS, include: '*.env' }, REPO_DIR, 2],
    // Copilot's paths, as a text or a list: those folders are searched, not the working directory; for a client without
    // that field both are checked
    ['Grep whose paths text names a folder with an unignored .env', { pattern: 'SECRET', paths: OPEN_SECRETS }, REPO_DIR, 2],
    ['Grep whose paths list names that folder', { pattern: 'SECRET', paths: [OPEN_SECRETS] }, REPO_DIR, 2],
    ['Grep whose paths list names that folder second', { pattern: 'SECRET', paths: [CLEAN_FOLDER, OPEN_SECRETS] }, REPO_DIR, 2],
    ['Grep whose path is clean and whose paths names that folder', { pattern: 'SECRET', path: CLEAN_FOLDER, paths: [OPEN_SECRETS] }, REPO_DIR, 2],
    ['Grep whose paths names an ignored folder that holds a key', { pattern: 'SECRET', paths: path.join(IGNORED_FOLDER, 'out') }, IGNORED_FOLDER, 2],
    ['Grep whose paths text names a clean folder, in a folder with a .env', { pattern: 'SECRET', paths: CLEAN_FOLDER }, OPEN_SECRETS, PATHS_REPLACE_CWD],
    ['Grep whose paths list names clean folders, in a folder with a .env', { pattern: 'SECRET', paths: [CLEAN_FOLDER, path.join(SECRET_BELOW, 'a')] }, OPEN_SECRETS, PATHS_REPLACE_CWD],
    ['Grep whose paths names one plain file, in a folder with a .env', { pattern: 'SECRET', paths: [path.join(OPEN_SECRETS, 'notes.md')] }, OPEN_SECRETS, PATHS_REPLACE_CWD],
    ['Grep whose path and paths name clean folders, in a folder with a .env', { pattern: 'SECRET', path: CLEAN_FOLDER, paths: [path.join(SECRET_BELOW, 'a')] }, OPEN_SECRETS, 0],
    ['Grep whose paths names a clean folder, in a folder without a secret file', { pattern: 'SECRET', paths: [path.join(SECRET_BELOW, 'a')] }, CLEAN_FOLDER, 0],
    ['Grep with an empty paths list in a folder with a .env', { pattern: 'SECRET', paths: [] }, OPEN_SECRETS, 2],
    ['Grep whose paths list holds an empty text in a folder with a .env', { pattern: 'SECRET', paths: [CLEAN_FOLDER, ''] }, OPEN_SECRETS, 2],
    ['Grep of two paths with the glob *.md', { pattern: 'SECRET', paths: [CLEAN_FOLDER, OPEN_SECRETS], glob: '*.md' }, REPO_DIR, 0],
    ['Grep of two paths whose glob reaches *.key files', { pattern: 'x', paths: [CLEAN_FOLDER, OPEN_SECRETS], glob: '*.key' }, REPO_DIR, 2],
    ['Grep of two paths whose glob names the folder below that holds a .env', { pattern: 'x', paths: [CLEAN_FOLDER, SECRET_BELOW], glob: 'b/**' }, REPO_DIR, 2],
    ['Grep of two paths whose glob names a clean folder below', { pattern: 'x', paths: [CLEAN_FOLDER, SECRET_BELOW], glob: 'a/**' }, REPO_DIR, 0],
    // a glob with a slash is read from the search folder and from the working directory (docs/CLIENT-FACTS.md does not say
    // where each client starts rg)
    ['Grep of a folder whose glob repeats that folder, with a .env in it', { pattern: 'SECRET', path: path.join(SECRET_BELOW, 'b'), glob: 'b/**' }, SECRET_BELOW, 2],
    ['Grep of a relative folder whose glob repeats it', { pattern: 'SECRET', path: 'b', glob: 'b/**' }, SECRET_BELOW, 2],
    ['Grep of a folder whose glob repeats it among others', { pattern: 'SECRET', path: path.join(SECRET_BELOW, 'b'), glob: '{a,b}/**' }, SECRET_BELOW, 2],
    ['Grep of a folder whose glob repeats it down to the .env', { pattern: 'SECRET', path: path.join(DEEP_SECRET, 'cfg'), glob: 'cfg/*/.env' }, DEEP_SECRET, 2],
    ['Grep of a clean folder whose glob repeats it, next to a .env', { pattern: 'SECRET', path: path.join(SECRET_BELOW, 'a'), glob: 'a/**' }, SECRET_BELOW, 0],
    ['Grep of a clean folder whose glob names the folder next to it', { pattern: 'SECRET', path: path.join(SECRET_BELOW, 'a'), glob: 'b/**' }, SECRET_BELOW, 0],
    ['Grep whose glob names a clean folder, with a .env outside it', { pattern: 'SECRET', glob: 'a/**' }, SECRET_BELOW, 0],
    ['Grep whose glob reaches a .env two folders down', { pattern: 'SECRET', glob: 'cfg/*/.env' }, DEEP_SECRET, 2],
    ['Grep of a folder above with a glob that reaches the .env from there', { pattern: 'SECRET', path: DEEP_SECRET, glob: 'cfg/*/.env' }, REPO_DIR, 2],
    ['Grep of a folder whose {...} glob reaches the .env from there', { pattern: 'SECRET', path: DEEP_SECRET, glob: '{cfg,x}/**' }, REPO_DIR, 2],
    ['Grep of a missing folder whose glob repeats it', { pattern: 'SECRET', path: path.join(CLEAN_FOLDER, 'gone'), glob: 'gone/**' }, CLEAN_FOLDER, 0],
    // the ignore file at the repo's top holds for a search below it, whatever folder rg starts in
    ['Grep of a folder below the ignore file that hides its .env, with a slashed negation', { pattern: 'SECRET', path: IGNORED_WEB, glob: '!**/node_modules/**' }, IGNORED_FOLDER, 0],
    ['Grep without a path in that folder, with that glob', { pattern: 'SECRET', glob: '!**/node_modules/**' }, IGNORED_WEB, 0],
    ['Grep of that folder with a glob for one folder name', { pattern: 'SECRET', path: IGNORED_WEB, glob: '!node_modules/**' }, IGNORED_WEB, 0],
    ['Grep of that folder from a folder below it, with that glob', { pattern: 'SECRET', path: IGNORED_WEB, glob: '!./node_modules/**' }, path.join(IGNORED_WEB, 'src'), 0],
    ['Grep of that folder whose slashed glob reads past the ignore file', { pattern: 'SECRET', path: IGNORED_WEB, glob: 'web/**' }, IGNORED_FOLDER, 2],
    // a relative path is read as it is given too
    ['Grep of that folder as . from there, with a slashed negation', { pattern: 'SECRET', path: '.', glob: '!**/node_modules/**' }, IGNORED_WEB, DOT_READS_IGNORED],
    ['Grep of that folder as . from there, with a glob for one folder name', { pattern: 'SECRET', path: '.', glob: '!node_modules/**' }, IGNORED_WEB, DOT_READS_IGNORED],
    ['Grep of that folder as ../web, with a glob that repeats it', { pattern: 'SECRET', path: '../web', glob: '../web/**' }, IGNORED_WEB, 2],
    ['Grep of that folder as ../web, with a slashed negation', { pattern: 'SECRET', path: '../web', glob: '!**/node_modules/**' }, IGNORED_WEB, 0],
    ['Grep of that folder by its name from the top, with a slashed negation', { pattern: 'SECRET', path: 'web', glob: '!**/node_modules/**' }, IGNORED_FOLDER, 0],
    ['Grep of that folder as src/.. from there, with a glob that repeats src', { pattern: 'SECRET', path: 'src/..', glob: 'src/**' }, IGNORED_WEB, 2],
    // rg takes the working directory off an absolute path too: <web>/../web is ../web to the glob
    ['Grep of that folder by an absolute path out of it and back, with a glob that repeats it', { pattern: 'SECRET', path: `${IGNORED_WEB}/../web`, glob: '../web/**' }, IGNORED_WEB, 2],
    ['Grep of that folder by that path, with a glob for a clean folder below', { pattern: 'SECRET', path: `${IGNORED_WEB}/../web`, glob: '../web/src/**' }, IGNORED_WEB, 0],
    ['Grep of that folder by that path, with a slashed negation', { pattern: 'SECRET', path: `${IGNORED_WEB}/../web`, glob: '!**/node_modules/**' }, IGNORED_WEB, 0],
    ['Grep of that folder as src/./.. from there, with a glob that repeats src', { pattern: 'SECRET', path: 'src/./..', glob: 'src/**' }, IGNORED_WEB, 2],
    ['Grep of that folder as . from there, with a glob for a clean folder below', { pattern: 'SECRET', path: '.', glob: 'src/**' }, IGNORED_WEB, 0],
    // the Grep itself fails on these too
    ['Grep with a type rg does not know', { pattern: 'SECRET', path: OPEN_SECRETS, type: 'no-such-type' }, REPO_DIR, 0],
    ['Grep with a glob rg cannot parse', { pattern: 'SECRET', path: OPEN_SECRETS, glob: '{a' }, REPO_DIR, 0],
    ['Grep of a missing folder', { pattern: 'SECRET', path: path.join(CLEAN_FOLDER, 'gone') }, REPO_DIR, 0],
  ];
  const RG_MISSING_SKIP = lookupOnPath('rg') ? false : 'rg is not installed (toolkit essential)';

  // RR-FG-02: a Grep narrowed by a glob keeps no listing, so a secret file added in any subfolder is seen at once
  test('a Grep narrowed by a glob sees a secret file added in a subfolder at once', { skip: RG_MISSING_SKIP }, () => {
    const folder = makeScratchTemp('pre-read-narrowed');
    fs.mkdirSync(path.join(folder, 'src', 'deep'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'src', 'deep', 'a.txt'), 'line\n');
    const search = { pattern: 'BEGIN', path: folder, glob: '*.pem' };
    for (let run = 0; run < 2; run++) assert.equal(runHook('Grep', search).status, 0);
    fs.writeFileSync(path.join(folder, 'src', 'deep', 'k.pem'), 'BEGIN\n');
    const result = runHook('Grep', search);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, LISTING_REFUSAL);
  });

  // the guards resolve a relative word against a folder in its drive form only
  test('a Glob pattern is read from the folder paths names too', { skip: process.platform === 'win32' ? false : 'needs a drive path' }, () => {
    const result = runHook('Glob', { pattern: `${FOREIGN_FROM_HOME}/*.json`, paths: [HOME] });
    assert.equal(result.status, 2, result.stderr || '(no stderr)');
    assert.match(result.stderr, REFUSAL);
  });

  for (const [name, toolInput, cwd, expect] of LISTING_CASES) {
    test(`${name} -> ${expect}`, { skip: RG_MISSING_SKIP }, () => {
      const result = runHook('Grep', toolInput, cwd);
      assert.equal(result.status, expect, result.stderr || '(no stderr)');
      if (expect === 2) assert.match(result.stderr, LISTING_REFUSAL);
    });
  }

  // rg that ends with another error before it lists a file proves nothing (a stand-in rg, first on PATH)
  test('a Grep whose rg listing fails is refused, not taken for a folder without secret files', { skip: process.platform === 'win32' && 'a shell script stands in for rg' }, () => {
    const folder = makeScratchTemp('pre-read-rg-fails');
    fs.writeFileSync(path.join(folder, 'rg'), '#!/bin/sh\necho "rg: something else went wrong" >&2\nexit 2\n', { mode: 0o755 });
    const result = runHook('Grep', { pattern: 'SECRET', path: folder }, REPO_DIR, { PATH: `${folder}${path.delimiter}${process.env.PATH}` });
    assert.equal(result.status, 2, result.stderr || '(no stderr)');
    assert.match(result.stderr, /could not be checked for secret files, rg failed \(rg: something else went wrong\)\. Use: fix what rg reports/);
    assert.doesNotMatch(result.stderr, /in time/);
  });

  // The rg listing out of time is refused, not let through. The hook's budget is cut to just above proc.js's 2000 ms
  // margin in a scratch copy of the hooks, so no time is left at the listing on any PC speed. The input has no text to
  // check (a pattern only), so the text loop's own time guard never runs first.
  test('a Grep whose rg listing has no time left is refused as not listed in time', () => {
    const scratchRoot = makeScratchTemp('pre-read-no-time');
    const hooksDir = path.join(scratchRoot, 'hooks', 'cc');
    fs.cpSync(path.join(TREE_DIR, 'hooks', 'cc'), hooksDir, { recursive: true });
    const clientFile = path.join(hooksDir, 'client.json');
    const clientData = JSON.parse(fs.readFileSync(clientFile, 'utf8'));
    clientData.hookBudgetsMs['pre-read.js'] = BUDGET_MARGIN_MS + 1;
    fs.writeFileSync(clientFile, JSON.stringify(clientData, null, 2));
    const projectDir = path.join(scratchRoot, 'project');
    fs.mkdirSync(projectDir);
    fs.writeFileSync(path.join(projectDir, 'notes.md'), 'line\n');
    const input = { tool_name: 'Grep', tool_input: { pattern: 'line' }, cwd: projectDir };
    const result = spawnSync(process.execPath, [path.join(hooksDir, 'pre-read.js')], { input: JSON.stringify(input), encoding: 'utf8',
      timeout: HOOK_TIMEOUT_MS, env: hookEnvironment(TEMP_ROOT) });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr.trim(), /^hook pre-read: the files .* holds could not be listed in time for secret files \(rg\)\. Use: search a smaller folder or name a glob/);
  });

  test('an input of more texts than the guard checks is refused unchecked, one of fewer runs in time', () => {
    const paths = count => Array.from({ length: count }, (unused, index) => `${forward(REPO_DIR)}/missing-${index}.txt`);
    const many = runHook('mcp__filesystem__read_multiple_files', { paths: paths(5001) });
    assert.equal(many.status, 2, many.stderr);
    assert.match(many.stderr, /the input holds 5001 texts, more than the 5000 the guard checks\. Use: split the call/);
    const fewer = runHook('mcp__filesystem__read_multiple_files', { paths: [...paths(699), path.join(FOREIGN_CONFIG, 'auth.json')] });
    assert.equal(fewer.status, 2, fewer.stderr);
    assert.match(fewer.stderr, REFUSAL);
    assert.equal(runHook('mcp__filesystem__read_multiple_files', { paths: paths(700) }).status, 0, 'more than the old cap of 500');
  });

  test('a text repeated in one input counts once', () => {
    const repeated = Array.from({ length: 6000 }, () => `${forward(REPO_DIR)}/README.md`);
    const result = runHook('mcp__filesystem__read_multiple_files', { paths: repeated });
    assert.equal(result.status, 0, result.stderr);
  });

  test('a refusal quotes a long text cut to its start, with the folder it names', () => {
    const body = `${'word '.repeat(1200)}the config is in ${forward(FOREIGN_CONFIG)}/config.toml`;
    const result = runHook('mcp__github__create_issue', { owner: 'o', repo: 'r', title: 't', body });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, REFUSAL);
    assert.ok(result.stderr.length < 500, `${result.stderr.length} characters`);
    assert.match(result.stderr, /\.\.\. \(\d+ characters, naming [^)]+\) belongs to another agent client/);
  });

  test('a path with more {...} alternatives than the hook checks is refused for that, not as another client\'s folder', () => {
    const alternatives = Array.from({ length: 65 }, (unused, index) => `d${index}`).join(',');
    const read = runHook('Read', { file_path: `${forward(REPO_DIR)}/{${alternatives}}/x.txt` });
    const glob = runHook('Glob', { pattern: `src/${'{a,b}'.repeat(7)}`, path: REPO_DIR });
    for (const result of [read, glob]) {
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /has a \{\.\.\.\} group of more than 64 alternatives to check/);
    }
  });

  test('Grep in a folder that only holds another client\'s folder says it holds one, not that it belongs to one', () => {
    const result = runHook('Grep', { pattern: 'x', path: path.dirname(FOREIGN_TEMP) });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /may hold another agent client's folder \(.*\); name the file, or search a folder below it/);
  });

  test('a glob that only reaches another client\'s folder may hold it; one inside the folder belongs to it', () => {
    const reaching = runHook('Glob', { pattern: `${FOREIGN_CONFIG_FIRST_GLOB}/settings.json`, path: os.homedir() });
    assert.equal(reaching.status, 2, reaching.stderr);
    assert.match(reaching.stderr, /\/settings\.json may hold another agent client's folder \(.*\)\. Use: /);
    const inside = runHook('Glob', { pattern: `${forward(FOREIGN_CONFIG)}/*.json` });
    assert.equal(inside.status, 2, inside.stderr);
    assert.match(inside.stderr, /belongs to another agent client/);
  });

  // A junction to a folder with a secret file's name: Windows makes one without extra rights, and the hook asks the same
  // of it as of a file link (notes.txt -> .env).
  test('a link with an everyday name is refused when it leads to a secret name', () => {
    const links = makeScratchTemp('pre-read-links');
    for (const [name, targetName, expected] of [['notes.txt', 'server.key', 2], ['more.txt', 'server', 0]]) {
      fs.mkdirSync(path.join(links, targetName));
      fs.symlinkSync(path.join(links, targetName), path.join(links, name), 'junction');
      const result = runHook('Read', { file_path: name }, links);
      assert.equal(result.status, expected, `${name}: ${result.stderr}`);
    }
  });

  test('a stage\'s .env template is readable, a stage\'s .env is not', () => {
    assert.equal(runHook('Read', { file_path: '.env.local.example' }).status, 0);
    for (const name of ['.env.local', '.env.example.local', '.env.local.example.bak']) assert.equal(runHook('Read', { file_path: name }).status, 2, name);
  });

  // The installer's clients.json (AGENT_CLIENTS_FILE points the hook at a scratch copy): another client installed at a
  // custom path, through a variable this process does not have, is refused; a missing or broken file changes nothing.
  const CLIENTS_DIR = makeScratchTemp('pre-read-clients');
  const OTHER_ID = ALL_CLIENTS.find(id => id !== target.id);
  const CUSTOM_CONFIG = path.join(CLIENTS_DIR, 'custom', 'other-config');
  const CUSTOM_OWN = path.join(CLIENTS_DIR, 'custom', 'own-config');
  const clientsFile = (name, content) => {
    const filePath = path.join(CLIENTS_DIR, name);
    fs.writeFileSync(filePath, content);
    return filePath;
  };
  function readWith(clientsFilePath, filePath) {
    const input = { tool_name: 'Read', tool_input: { file_path: filePath }, cwd: REPO_DIR };
    const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
      env: hookEnvironment(TEMP_ROOT, { AGENT_CLIENTS_FILE: clientsFilePath }) });
    return { status: result.status, stderr: (result.stderr || '').trim() };
  }

  // A PC whose installer has not run since the rename (2026-12-20) keeps clients.json in %LOCALAPPDATA%\OptimizeAgentsForPc.
  test('clients.json: read from the data folder\'s former name while the current one has none; the current one wins', () => {
    const localAppData = path.join(CLIENTS_DIR, 'local-app-data');
    const writeRecord = (folderName, configDir) => {
      fs.mkdirSync(path.join(localAppData, folderName), { recursive: true });
      fs.writeFileSync(path.join(localAppData, folderName, 'clients.json'), JSON.stringify({ clients: { [OTHER_ID]: { configDir, roots: [] } } }));
    };
    const readThere = filePath => {
      const input = { tool_name: 'Read', tool_input: { file_path: filePath }, cwd: REPO_DIR };
      return spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
        env: hookEnvironment(TEMP_ROOT, { AGENT_CLIENTS_FILE: null, LOCALAPPDATA: localAppData }) }).status;
    };
    const formerConfig = path.join(CLIENTS_DIR, 'former-config');
    const currentConfig = path.join(CLIENTS_DIR, 'current-config');
    writeRecord('OptimizeAgentsForPc', formerConfig);
    assert.equal(readThere(path.join(formerConfig, 'settings.json')), 2, 'the former folder\'s record counts');
    writeRecord('TailorAgents', currentConfig);
    assert.equal(readThere(path.join(currentConfig, 'settings.json')), 2, 'the current folder\'s record counts');
    assert.equal(readThere(path.join(formerConfig, 'settings.json')), 0, 'the former folder is not read once the current one exists');
  });

  test('clients.json: another client\'s config dir at a custom path is refused; this client\'s own entry is not', () => {
    const record = folder => ({ configDir: folder, roots: [], tempDir: path.join(CLIENTS_DIR, 'other-temp'), ownedPaths: [path.join(CLIENTS_DIR, 'owned.json')] });
    const file = clientsFile('clients.json', JSON.stringify({ clients: { [OTHER_ID]: record(CUSTOM_CONFIG), [target.id]: record(CUSTOM_OWN) } }));
    const refused = readWith(file, path.join(CUSTOM_CONFIG, 'settings.json'));
    assert.equal(refused.status, 2, refused.stderr);
    assert.match(refused.stderr, REFUSAL);
    assert.equal(readWith(file, path.join(CLIENTS_DIR, 'owned.json')).status, 2, 'an owned path of the other client');
    assert.equal(readWith(file, path.join(CLIENTS_DIR, 'other-temp', 'x')).status, 2, 'the other client\'s temp folder');
    assert.equal(readWith(file, path.join(CUSTOM_OWN, 'settings.json')).status, 0, 'the own record is no foreign root');
  });

  test('clients.json: a missing, broken or odd file is ignored and the built-in foreign roots still apply', () => {
    const files = [path.join(CLIENTS_DIR, 'missing.json'), clientsFile('broken.json', '{ not json'),
      clientsFile('odd.json', JSON.stringify({ clients: { [OTHER_ID]: { configDir: 'relative/dir', roots: 'x', ownedPaths: [1, null] } } }))];
    for (const file of files) {
      const custom = readWith(file, path.join(CUSTOM_CONFIG, 'settings.json'));
      assert.equal(custom.status, 0, `${file}: ${custom.stderr}`);
      assert.equal(readWith(file, path.join(FOREIGN_CONFIG, 'settings.json')).status, 2, file);
    }
  });

  // A Grep with no rg on PATH: rg cannot be run, so only a kept listing lets it through.
  const PATH_WITHOUT_RG = [path.dirname(process.execPath), path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')]
    .filter(folder => !fs.existsSync(path.join(folder, process.platform === 'win32' ? 'rg.exe' : 'rg'))).join(path.delimiter);
  const RG_MISSING_REFUSAL = /rg is not installed, so the files .* holds cannot be checked for secret files\. Use: install the toolkit \(skill fresh-pc-setup\)/;
  function grepWithoutRg(folder) {
    const input = { tool_name: 'Grep', tool_input: { pattern: 'SECRET', path: folder }, cwd: REPO_DIR };
    const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
      env: hookEnvironment(TEMP_ROOT, { PATH: PATH_WITHOUT_RG }) });
    return { status: result.status, stderr: (result.stderr || '').trim() };
  }

  // A PC without rg: the Grep is refused (fail closed) for that cause, not as a listing that ran out of time. The folder
  // is one no Grep listed before, so no kept listing stands in for rg.
  test('a Grep on a PC without rg is refused because rg is not installed, not as a timeout', () => {
    const folder = makeScratchTemp('pre-read-no-rg');
    fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
    const result = grepWithoutRg(folder);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, RG_MISSING_REFUSAL);
    assert.doesNotMatch(result.stderr, /could not be listed in time/);
  });

  // A listing of a folder changed within the clock slack (100 ms) before the walk is not kept, and a fast hook start
  // can fall inside it: every time is set back, the files of a folder before the folder itself.
  function settle(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const below = path.join(folder, entry.name);
      if (entry.isDirectory()) settle(below);
      else fs.utimesSync(below, settledTime, settledTime);
    }
    fs.utimesSync(folder, settledTime, settledTime);
  }
  const settledTime = new Date(Date.now() - 10000);

  // A clean listing is kept: a second Grep of the same folder runs without rg (shown here with rg off PATH) until a
  // file is added in a folder it covers or an ignore file that shaped it changes; then the tree is walked again.
  test('a clean Grep listing is reused until a file is added below the folder', { skip: RG_MISSING_SKIP }, () => {
    const folder = makeScratchTemp('pre-read-kept');
    fs.mkdirSync(path.join(folder, 'sub'));
    fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
    fs.writeFileSync(path.join(folder, 'sub', 'a.md'), 'line\n');
    settle(folder);
    assert.equal(runHook('Grep', { pattern: 'SECRET', path: folder }).status, 0);
    assert.equal(grepWithoutRg(folder).status, 0, 'the kept listing is used');
    fs.writeFileSync(path.join(folder, 'sub', '.env'), 'SECRET=x\n');
    const voided = grepWithoutRg(folder);
    assert.equal(voided.status, 2, voided.stderr);
    assert.match(voided.stderr, RG_MISSING_REFUSAL);
    const walked = runHook('Grep', { pattern: 'SECRET', path: folder });
    assert.equal(walked.status, 2, walked.stderr);
    assert.match(walked.stderr, LISTING_REFUSAL);
  });

  // The kept listings lie in the installed hooks folder, which the guards keep the agent out of. A forged entry (the
  // agent rewrote the file anyway) still skips nothing unless its stamp holds the searched folder with its real time.
  const KEPT_LISTINGS_DIR = path.join(TREE_DIR, 'hooks', 'cc', 'pre-read-listings');
  const keptListingFileOf = folder => {
    const name = path.basename(folder).toLowerCase();
    return fs.readdirSync(KEPT_LISTINGS_DIR).map(file => path.join(KEPT_LISTINGS_DIR, file))
      .find(file => JSON.parse(fs.readFileSync(file, 'utf8')).key.includes(name));
  };
  const FORGED_STAMPS = [
    ['an empty stamp', () => []],
    ['a stamp without the searched folder', folder => [[path.dirname(folder), fs.statSync(path.dirname(folder)).mtimeMs]]],
    ['a stamp whose time for the folder is null', folder => [[path.resolve(folder), null]]],
  ];
  for (const [name, forgedStamp] of FORGED_STAMPS) {
    test(`a forged kept Grep listing with ${name} does not skip the secret listing`, { skip: RG_MISSING_SKIP }, () => {
      const folder = makeScratchTemp('pre-read-forged');
      fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
      settle(folder);
    assert.equal(runHook('Grep', { pattern: 'SECRET', path: folder }).status, 0);
      const file = keptListingFileOf(folder);
      assert.ok(file, 'the clean listing is kept');
      fs.writeFileSync(path.join(folder, '.env'), 'SECRET=x\n');
      const forged = { ...JSON.parse(fs.readFileSync(file, 'utf8')), startMs: Date.now(), stamp: forgedStamp(folder) };
      fs.writeFileSync(file, JSON.stringify(forged));
      const refused = grepWithoutRg(folder);
      assert.equal(refused.status, 2, refused.stderr);
      assert.match(refused.stderr, RG_MISSING_REFUSAL);
    });
  }

  test('the kept Grep listings are one small file per search, and old ones are deleted', { skip: RG_MISSING_SKIP }, () => {
    const folder = makeScratchTemp('pre-read-kept-many');
    fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
    settle(folder);
    assert.equal(runHook('Grep', { pattern: 'SECRET', path: folder }).status, 0);
    const file = keptListingFileOf(folder);
    assert.ok(file, 'the clean listing is kept');
    const stale = path.join(KEPT_LISTINGS_DIR, 'stale.json');
    fs.writeFileSync(stale, '{}');
    const old = new Date(Date.now() - 10 * 60000);
    fs.utimesSync(stale, old, old);
    const other = makeScratchTemp('pre-read-kept-many-b');
    fs.writeFileSync(path.join(other, 'notes.md'), 'line\n');
    settle(other);
    assert.equal(runHook('Grep', { pattern: 'SECRET', path: other }).status, 0);
    assert.equal(fs.existsSync(stale), false, 'a listing older than the time limit is deleted');
    assert.equal(grepWithoutRg(folder).status, 0, 'the other search kept its own file');
  });

  // HKFILES-14: one named file needs no listing: nothing to walk, nothing to keep
  test('a Grep of one file runs without rg and keeps no listing; a secret file by its path is refused', () => {
    const folder = makeScratchTemp('pre-read-one-file');
    fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
    fs.writeFileSync(path.join(folder, '.env'), 'SECRET=x\n');
    const kept = () => (fs.existsSync(KEPT_LISTINGS_DIR) ? fs.readdirSync(KEPT_LISTINGS_DIR).sort() : []);
    const before = kept();
    const clean = grepWithoutRg(path.join(folder, 'notes.md'));
    assert.equal(clean.status, 0, clean.stderr);
    assert.deepEqual(kept(), before);
    assert.equal(grepWithoutRg(path.join(folder, '.env')).status, 2);
  });

  // HKFILES-15: a tool that writes files is held off the installed guards, under any client's name for it
  // An MCP server's run_command took any command: only its paths were looked at.
  test('the command of an MCP tool that runs commands gets the shell tool\'s check; the same words elsewhere are text (R5-CLI-02)', () => {
    const answerOf = (tool, toolInput) => {
      const result = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name: tool, tool_input: toolInput, cwd: REPO_DIR, permission_mode: 'default' }),
        encoding: 'utf8', timeout: HOOK_TIMEOUT_MS, env: hookEnvironment(TEMP_ROOT) });
      const decision = result.stdout.trim() === '' ? null : JSON.parse(result.stdout).hookSpecificOutput;
      return { status: result.status, asks: decision?.permissionDecision === 'ask', stderr: result.stderr };
    };
    for (const [tool, toolInput] of [['mcp__shell__run_command', { command: 'git reset --hard' }], ['mcp__desktop__execute_command', { cmd: 'git reset --hard' }],
      ['mcp__terminal__run_in_terminal', { command: 'cd sub && git reset --hard' }], ['mcp__win__PowerShell', { command: 'git reset --hard' }]]) {
      const refused = answerOf(tool, toolInput);
      assert.equal(refused.status, 2, `${tool}: ${refused.stderr}`);
      assert.match(refused.stderr, /^hook pre-bash: /, tool);
    }
    const asked = answerOf('mcp__shell__run_command', { command: 'git push' });
    assert.deepEqual([asked.status, asked.asks], [0, true], asked.stderr);
    for (const [tool, toolInput] of [['mcp__shell__run_command', { command: 'git status' }], ['mcp__shell__run_command', { command: '' }],
      ['mcp__shell__run_command', { command: ['git', 'status'] }], ['mcp__github__create_issue', { title: 'x', body: 'git reset --hard' }],
      ['mcp__docs__search', { command: 'git reset --hard' }], ['mcp__shell__run_command', { description: 'git reset --hard', command: 'git status' }]]) {
      const passed = answerOf(tool, toolInput);
      assert.deepEqual([passed.status, passed.asks], [0, false], `${tool} ${JSON.stringify(toolInput)}: ${passed.stderr}`);
    }
  });

  test('a writing MCP tool is refused on an installed guard file; a reading one and other paths pass', () => {
    const configDir = makeScratchTemp('pre-read-guard-config');
    const guard = path.join(configDir, 'hooks', 'cc', 'pre-bash.js');
    const env = { [CLIENT.configDirEnv]: configDir };
    for (const tool of ['mcp__filesystem__write_file', 'mcp__filesystem__edit_file', 'filesystem-move_file', 'files_delete_file', 'mcp__fs__create_directory']) {
      for (const spelled of [guard, forward(guard)]) {
        const result = runHook(tool, { path: spelled, content: 'x' }, REPO_DIR, env);
        assert.equal(result.status, 2, `${tool} ${spelled}: ${result.stderr}`);
        assert.match(result.stderr, /is an installed guard file/);
      }
    }
    assert.equal(runHook('mcp__filesystem__write_file', { path: 'hooks/cc/pre-bash.js' }, configDir, env).status, 2, 'relative to the folder');
    for (const [tool, input] of [['mcp__filesystem__read_text_file', { path: guard }], ['mcp__filesystem__write_file', { path: path.join(REPO_DIR, 'a.txt'), content: 'x' }],
      ['mcp__filesystem__write_file', { path: path.join(configDir, 'projects', 'p', 'notes.md') }], ['mcp__notes__create_note', { text: `look at ${guard} later` }]]) {
      const result = runHook(tool, input, REPO_DIR, env);
      assert.equal(result.status, 0, `${tool}: ${result.stderr}`);
    }
  });

  test('a kept Grep listing is void once an ignore file that hid a secret changes', { skip: RG_MISSING_SKIP }, () => {
    const folder = makeScratchTemp('pre-read-kept-ignore');
    fs.writeFileSync(path.join(folder, '.env'), 'SECRET=x\n');
    fs.writeFileSync(path.join(folder, 'notes.md'), 'line\n');
    fs.writeFileSync(path.join(folder, '.gitignore'), '.env\n');
    spawnSync('git', ['init', '-q', folder], { timeout: HOOK_TIMEOUT_MS });
    settle(folder);
    assert.equal(runHook('Grep', { pattern: 'SECRET', path: folder }).status, 0);
    assert.equal(grepWithoutRg(folder).status, 0, 'the kept listing is used');
    fs.writeFileSync(path.join(folder, '.gitignore'), 'other\n');
    assert.equal(grepWithoutRg(folder).status, 2, 'the kept listing is void');
    const walked = runHook('Grep', { pattern: 'SECRET', path: folder });
    assert.equal(walked.status, 2, walked.stderr);
    assert.match(walked.stderr, LISTING_REFUSAL);
  });
});
