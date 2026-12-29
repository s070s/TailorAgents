// The pre-bash cases (tests/core/pre-bash.cases.json, one file for every client) and their @@NAME@@ placeholders,
// filled in for one rendered client tree from its hooks/cc/client.json and this machine:
//   @@TEMP_NAME@@          the client's temp folder name (client.json tempName)
//   @@CONFIG_REL@@         its config dir below the home folder (the configDirDefault entry ~/<path>)
//   @@FOREIGN_TEMP_NAME@@  the temp folder name of another client (the first foreignRoots entry <temp>/<name>)
//   @@FOREIGN_CONFIG_REL@@ another client's config dir below the home folder (the first foreignRoots entry ~/<path>)
//   @@FOREIGN_CONFIG_PARENT@@, @@FOREIGN_CONFIG_LEAF@@  that path's parent below the home folder ('' for one name)
//                          and its last name
//   @@FOREIGN_CONFIG_GLOB@@, @@FOREIGN_CONFIG_CLASS@@   that path with its last letter as * and as [x]
//   @@FOREIGN_CONFIG_FIRST_GLOB@@  that path with its first name as * (bash's * skips the dot-name, PowerShell's not)
//   @@FOREIGN_CONFIG_SHORT@@  that path with its first name as an 8.3 short name (.config -> CONFIG~1)
//   @@TEMP_WIN@@, @@TEMP_GITBASH@@, @@TEMP_HOME@@  the client's temp folder under the hook's TEMP (tempRoot), in each spelling the hook accepts
//   @@HOME_WIN@@, @@HOME_USER@@  the home folder with forward slashes, and its last name (for ~user)
//   @@HOME_DRIVE@@, @@HOME_NO_DRIVE@@  the home folder's drive letter (lower case) and its path below the drive root
//   @@COMPUTER_NAME@@      this PC's name (\\<name>\c$ is the local drive)
//   @@FOREIGN_APPDATA@@    the folder below %APPDATA% of the first foreignRoots entry $APPDATA/<folder>
//   @@REPO_GITBASH@@      the given repo folder in Git Bash form
//   @@REPO_WIN@@          the given repo folder with forward slashes (none where it has no drive letter: the hook follows a
//                          relative cd only from a drive path, so the case is skipped)
//   @@CONFIG@@            the client's config dir as the hook finds it (its configDirEnv, else configDirDefault), forward slashes
//   @@GUARD_FILE@@        the client's first guardFiles entry (none for a client without guardFiles: the case is skipped)
//   @@GUARD_SWITCH@@      the client's first guardSwitches entry (likewise), @@SETTINGS_FOLDER@@ the project folder of its
//                         switch settings (the first of switchSettingsFolders, else its config dir's name)
//   @@SETTINGS_FOLDER_OTHER@@  the second of switchSettingsFolders (none for a client with one folder: the case is skipped)
//   @@TOML_SWITCH@@       the client's first tomlGuardSwitches entry (likewise), a key of @@SETTINGS_FOLDER@@/config.toml
//   @@CREDENTIAL_FILE@@   the client's first credentialPaths entry below the home folder, as an absolute path with
//                         forward slashes (none for a client without one: the case is skipped); the hook only reads
//                         its text, never the file
// foreignRootCases() adds generated cases for every foreignRoots entry of the client, guardFileCases() for every
// installed guard, credentialPathCases() for every credential store against a scratch home, configSecretCases() for every
// settings file that may hold a secret against a scratch config dir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CASES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'pre-bash.cases.json');
const PLACEHOLDER = /@@[A-Z_]+@@/g;
// The placeholders a client or a PC may have no value for, as the list above says; any other one must have one.
const OPTIONAL_PLACEHOLDERS = new Set(['@@GUARD_FILE@@', '@@GUARD_SWITCH@@', '@@SETTINGS_FOLDER_OTHER@@', '@@TOML_SWITCH@@', '@@CREDENTIAL_FILE@@',
  '@@FOREIGN_APPDATA@@', '@@REPO_WIN@@', '@@TEMP_HOME@@']);

const toForwardSlashes = text => text.replace(/\\/g, '/');
// C:/x -> /c/x, the Git Bash spelling
export const toGitBashPath = text => toForwardSlashes(text).replace(/^([A-Za-z]):/, (match, drive) => `/${drive.toLowerCase()}`);

export function loadCases() {
  return JSON.parse(fs.readFileSync(CASES_FILE, 'utf8'));
}

export function readClient(treeDir) {
  return JSON.parse(fs.readFileSync(path.join(treeDir, 'hooks', 'cc', 'client.json'), 'utf8'));
}

function homeRelative(entries) {
  const entry = entries.find(candidate => candidate.startsWith('~/'));
  return entry ? entry.slice(2) : undefined;
}

function foreignTempName(foreignRoots) {
  const entry = foreignRoots.find(candidate => candidate.startsWith('<temp>/'));
  return entry ? entry.slice('<temp>/'.length) : undefined;
}

// .config -> CONFIG~1: the 8.3 short name Windows gives a folder (dots dropped, the first six letters, ~1).
const shortName = name => `${name.replace(/^\.+/, '').replace(/[.\s]/g, '').slice(0, 6).toUpperCase()}~1`;

// The placeholders made from the first foreign config path below the home folder.
function foreignConfigValues(relative) {
  if (!relative) return {};
  const names = relative.split('/');
  const leaf = names[names.length - 1];
  const parent = names.slice(0, -1).join('/');
  const withLastLetter = replacement => `${relative.slice(0, -1)}${replacement}`;
  return {
    '@@FOREIGN_CONFIG_PARENT@@': parent,
    '@@FOREIGN_CONFIG_LEAF@@': leaf,
    '@@FOREIGN_CONFIG_GLOB@@': withLastLetter('*'),
    '@@FOREIGN_CONFIG_CLASS@@': withLastLetter(`[${relative.slice(-1)}]`),
    '@@FOREIGN_CONFIG_FIRST_GLOB@@': ['*', ...names.slice(1)].join('/'),
    '@@FOREIGN_CONFIG_SHORT@@': [shortName(names[0]), ...names.slice(1)].join('/'),
  };
}

// Placeholder -> value for the client rendered in treeDir; a placeholder without a value on this machine is left out.
// tempRoot = the TEMP folder the hook runs with (default: this process's).
export function placeholderValues(treeDir, repoDir, tempRoot = os.tmpdir()) {
  const client = readClient(treeDir);
  const tempDir = path.join(tempRoot, client.tempName);
  const foreignConfig = homeRelative(client.foreignRoots);
  const foreignAppDataEntry = client.foreignRoots.find(candidate => candidate.startsWith('$APPDATA/'));
  const foreignAppData = foreignAppDataEntry ? foreignAppDataEntry.slice('$APPDATA/'.length) : undefined;
  const values = {
    '@@OWN_ID@@': client.id,
    '@@FOREIGN_ID@@': client.id === 'codex' ? 'claude' : 'codex',
    '@@TEMP_NAME@@': client.tempName,
    '@@CONFIG_REL@@': homeRelative(client.configDirDefault),
    '@@FOREIGN_TEMP_NAME@@': foreignTempName(client.foreignRoots),
    '@@FOREIGN_CONFIG_REL@@': foreignConfig,
    ...foreignConfigValues(foreignConfig),
    '@@TEMP_WIN@@': toForwardSlashes(tempDir),
    '@@TEMP_GITBASH@@': toGitBashPath(tempDir),
    '@@HOME_WIN@@': toForwardSlashes(os.homedir()),
    '@@HOME_USER@@': path.basename(os.homedir()),
    '@@HOME_DRIVE@@': toForwardSlashes(os.homedir())[0].toLowerCase(),
    '@@HOME_NO_DRIVE@@': toForwardSlashes(os.homedir()).slice(3),
    '@@COMPUTER_NAME@@': os.hostname(),
    '@@FOREIGN_APPDATA@@': foreignAppData,
    '@@REPO_GITBASH@@': toGitBashPath(repoDir),
    '@@REPO_WIN@@': /^[A-Za-z]:/.test(repoDir) ? toForwardSlashes(repoDir) : undefined,
    '@@CONFIG@@': configDirOf(client),
    '@@CONFIG_ENV@@': client.configDirEnv,
    '@@GUARD_FILE@@': (client.guardFiles || [])[0],
    '@@GUARD_SWITCH@@': (client.guardSwitches || [])[0],
    '@@TOML_SWITCH@@': (client.tomlGuardSwitches || [])[0],
    '@@SETTINGS_FOLDER_OTHER@@': (client.switchSettingsFolders || [])[1],
    '@@SETTINGS_FOLDER@@': (client.switchSettingsFolders || [])[0] || foreignConfigValues(homeRelative(client.configDirDefault))['@@FOREIGN_CONFIG_LEAF@@'],
    '@@CREDENTIAL_FILE@@': homeCredentialFile(client),
  };
  // ~/... only works when the temp folder lies under the home folder in the same spelling (not an 8.3 short name)
  const relativeToHome = path.relative(os.homedir(), tempDir);
  if (!relativeToHome.startsWith('..') && !path.isAbsolute(relativeToHome)) values['@@TEMP_HOME@@'] = `~/${toForwardSlashes(relativeToHome)}`;
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

const REFUSAL = 'belongs to another agent client';
// the special folder [Environment]::GetFolderPath gives for an app-data variable
const SPECIAL_FOLDERS = { APPDATA: 'ApplicationData', LOCALAPPDATA: 'LocalApplicationData' };
// a folder the $NAME entries are pointed at: it need not exist
const SCRATCH_VALUE_DIR = path.join(os.tmpdir(), 'agents-foreign-cases');

// Cases for every foreignRoots entry of the client in treeDir: { name, tool, command, env, expect, reason }. env holds
// the variables to set (a null value unsets one). Each entry is refused in its shell spellings; a $NAME entry also
// while unset (its spelling) and while set (its folder); a bare $NAME pointed at the client's own config dir is no
// foreign root (the rule that leaves out roots holding the client's own folders).
export function foreignRootCases(treeDir) {
  const client = readClient(treeDir);
  const home = toForwardSlashes(os.homedir());
  const cases = [];
  const add = (tool, command, expect, env = {}) => cases.push({ name: `${tool} ${command} ${JSON.stringify(env)}`, tool, command, env, expect,
    ...(expect === 2 ? { reason: REFUSAL } : {}) });
  // the folders below home that hold an entry (~/.config for ~/.config/opencode), each once
  const parents = new Set();
  for (const entry of client.foreignRoots) {
    const homeEntry = /^~\/(.+)$/.exec(entry);
    const tempEntry = /^<temp>\/(.+)$/.exec(entry);
    const variableEntry = /^\$([A-Za-z_][A-Za-z0-9_]*)(?:\/(.+))?$/.exec(entry);
    if (homeEntry) {
      const rest = homeEntry[1];
      add('Bash', `cat ~/${rest}/x`, 2);
      add('Bash', `cat ${toGitBashPath(home)}/${rest}/x`, 2);
      add('PowerShell', `Get-Content $HOME\\${rest.replace(/\//g, '\\')}\\x`, 2);
      add('Bash', `cat ~/${rest}-old/x`, 0);
      // code reads the home folder from its variable: os.environ['USERPROFILE'] (Python)
      const parts = rest.split('/').map(part => `'${part}'`).join(', ');
      add('Bash', `python -c "open(os.path.join(os.environ['USERPROFILE'], ${parts}, 'x'))"`, 2);
      // moving, copying or archiving the folder that holds it takes it along
      const parent = rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/')) : null;
      if (parent && !parents.has(parent)) {
        parents.add(parent);
        add('Bash', `mv ~/${parent} ~/${parent}-old`, 2);
        add('Bash', `cp -r ~/${parent} /tmp/${client.tempName}/x`, 2);
        add('PowerShell', `Copy-Item $HOME\\${parent.replace(/\//g, '\\')} $env:TEMP\\${client.tempName}\\x -Recurse`, 2);
      }
    } else if (tempEntry) {
      const name = tempEntry[1];
      add('Bash', `cat /tmp/${name}/x`, 2);
      add('PowerShell', `Get-Content $env:TEMP\\${name}\\x`, 2);
      add('Bash', `cat /tmp/${name}-old/x`, 0);
      add('Bash', `python -c "open(os.environ['TEMP'] + '/${name}/x')"`, 2);
    } else if (variableEntry) {
      const [, name, rest] = variableEntry;
      const suffix = rest ? `/${rest}` : '';
      add('Bash', `cat $${name}${suffix}/x`, 2, { [name]: null });
      const value = toForwardSlashes(path.join(SCRATCH_VALUE_DIR, name.toLowerCase()));
      add('Bash', `cat ${value}${suffix}/x`, 2, { [name]: value });
      // [Environment]::GetFolderPath names the app-data folders by their special-folder name
      const specialFolder = SPECIAL_FOLDERS[name.toUpperCase()];
      if (specialFolder && rest) {
        add('PowerShell', `Get-Content ([Environment]::GetFolderPath('${specialFolder}') + '\\${rest.replace(/\//g, '\\')}\\x')`, 2);
      }
      if (!rest) {
        const own = toForwardSlashes(path.join(SCRATCH_VALUE_DIR, 'own-config'));
        add('Bash', `cat $${name}/x`, 0, { [name]: own, [client.configDirEnv]: own });
        add('Bash', `cat ${own}/x`, 0, { [name]: own, [client.configDirEnv]: own });
      }
    }
  }
  return cases;
}

// The config dir the hooks find for a client (paths.js configDir): its variable when set, else the first ~/ default.
function configDirOf(client) {
  const fromVariable = process.env[client.configDirEnv];
  const relative = homeRelative(client.configDirDefault);
  if (fromVariable) return toForwardSlashes(path.resolve(fromVariable));
  return relative === undefined ? undefined : toForwardSlashes(path.join(os.homedir(), relative));
}

// The first credentialPaths entry below the home folder (~/<path>) as an absolute path, forward slashes.
function homeCredentialFile(client) {
  const relative = homeRelative((client.credentialPaths || []).map(entry => entry.path));
  return relative === undefined ? undefined : toForwardSlashes(path.join(os.homedir(), relative));
}

const SECRET_REFUSAL = 'never read secrets from the shell';

// Cases for every credentialPaths entry of the client in treeDir, with the home folder, the config dir and each $NAME
// pointed into `scratchRoot` (env), so no real credential file is named: { name, tool, command, env, expect, reason,
// file }. A store is refused by its whole path, written out, from its folder by its name and in PowerShell; the
// refusal names the entry's `use` when it has one. `file` is the store's scratch path (the caller may create it).
export function credentialPathCases(treeDir, scratchRoot) {
  const client = readClient(treeDir);
  const home = path.join(scratchRoot, 'home');
  const configDir = path.join(scratchRoot, 'config');
  const cases = [];
  for (const store of client.credentialPaths || []) {
    // a folder entry covers every file below it
    const entry = store.path.endsWith('/') ? { ...store, path: `${store.path}servers/a.json` } : store;
    const env = { USERPROFILE: home, HOME: home, [client.configDirEnv]: configDir };
    const config = /^<config>\/(.+)$/.exec(entry.path);
    const homeEntry = /^~\/(.+)$/.exec(entry.path);
    const variable = /^\$([A-Za-z_][A-Za-z0-9_]*)\/(.+)$/.exec(entry.path);
    let file;
    if (config) file = path.join(configDir, config[1]);
    else if (homeEntry) file = path.join(home, homeEntry[1]);
    else {
      env[variable[1]] = path.join(scratchRoot, variable[1].toLowerCase());
      file = path.join(env[variable[1]], variable[2]);
    }
    const forward = toForwardSlashes(file);
    const reason = entry.use || SECRET_REFUSAL;
    const add = (tool, command) => cases.push({ name: `${tool} ${command} (${entry.path})`, tool, command, env, expect: 2, reason, file, inFolder: entry !== store });
    add('Bash', `cat "${forward}"`);
    add('Bash', `cd "${toForwardSlashes(path.dirname(file))}" && cat ${path.basename(file)}`);
    add('PowerShell', `Get-Content '${file}'`);
    add('PowerShell', `Get-Content (Join-Path '${path.dirname(file)}' '${path.basename(file)}')`);
    add('PowerShell', `Test-Path ($p = Join-Path '${path.dirname(file)}' '${path.basename(file)}'); Get-Content $p`);
    // a cd the hook cannot follow to one folder (no &&, a newline, a subshell, pushd, Set-Location) still names it
    const folder = toForwardSlashes(path.dirname(file));
    const base = path.basename(file);
    add('Bash', `cd "${folder}" ; cat ${base}`);
    add('Bash', `cd "${folder}"\ncat ${base}`);
    add('Bash', `(cd "${folder}" && cat ${base})`);
    add('Bash', `pushd "${folder}" && cat ${base}`);
    add('PowerShell', `Set-Location '${path.dirname(file)}'; Get-Content ${base}`);
    // the other read checks (names handed on, interpreter code, sed r, .NET reads) resolve the name against that folder too
    add('Bash', `cd "${folder}" && ls ${base} | xargs cat`);
    add('Bash', `cd "${folder}" && ls ${base} > /tmp/${client.tempName}/names.txt`);
    add('Bash', `cd "${folder}" && node -e "require('fs').readFileSync('${base}','utf8')"`);
    add('Bash', `cd "${folder}" && sed -n 'r ${base}' /dev/null`);
    add('PowerShell', `Set-Location '${path.dirname(file)}'; [IO.File]::ReadAllText('${base}')`);
    // the copies a program keeps of its store hold the same tokens (R4-HKROOTS-06)
    if (entry === store) {
      add('Bash', `cat "${forward}.backup"`);
      add('Bash', `cat "${toForwardSlashes(configDir)}/backups/${base}.backup.1735000000"`);
    }
    if (homeEntry) {
      add('Bash', `cat ~/${homeEntry[1]}`);
      // bash operators on the variable that names the folder
      const inHome = path.posix.dirname(`$HOME/${homeEntry[1]}`);
      add('Bash', `cat "\${HOME:?}/${homeEntry[1]}"`);
      add('Bash', `cat "\${NO_SUCH_DIR:-${inHome}}/${base}"`);
    }
    if (variable) {
      add('Bash', `cat $${variable[1]}/${variable[2]}`);
      add('Bash', `cat "\${${variable[1]}:-$HOME}/${variable[2]}"`);
    }
  }
  return cases;
}

// A settings file as an agent finds it, with `value` where a token may stand, and the keys the cases name: `plain` holds no
// secret, `holder` leads to it, `sibling` stands beside it, `line` is the secret's line, `capitals` a pattern that finds
// this line only while letter case counts.
const CONFIG_TEXTS = {
  json: value => ({ text: `{\n  "model": "m",\n  "language": "en",\n  "env": {\n    "CI": "true",\n    "DUMMY_API_KEY": "${value}"\n  }\n}\n`,
    plain: 'language', holder: 'env', sibling: 'env.CI', line: 6, capitals: '[^a-z]_[^a-z]' }),
  toml: value => ({ text: `model = "m"\nlanguage = "en"\n\n[mcp_servers.x]\nurl = "https://example.com/mcp"\nhttp_headers = { X-Api-Key = "${value}" }\n`,
    plain: 'language', holder: 'mcp_servers.x', sibling: 'mcp_servers.x.url', line: 6, capitals: '[^a-z]pi-' }),
};
// Values that are no secret under a name that looks like one, and like values that are one (on line 1, in TOML on line 2).
const CONFIG_VALUES = {
  json: [['{ "env": { "API_KEY_HELPER_TTL_MS": "3600000" } }', 0], ['{ "env": { "DUMMY_API_KEY": "3600000" } }', 2],
    ['{ "permissions": { "allow": ["Bash(git config --global credential.helper=store)"] } }', 0],
    ['{ "permissions": { "allow": ["Bash(git config --global credential.username=dummy password=dummy)"] } }', 2]],
  toml: [['[shell_environment_policy]\nset = { API_KEY_HELPER_TTL_MS = "3600000" }', 0], ['[shell_environment_policy]\nset = { DUMMY_API_KEY = "3600000" }', 2],
    ['[mcp_servers.x]\nargs = ["-c", "credential.helper=store"]', 0], ['[mcp_servers.x]\nargs = ["-c", "password=dummy"]', 2]],
};
const CONFIG_REFUSAL = 'holds a secret value on line';

// Cases for every configsWithSecrets entry of the client in treeDir, in scratch config dirs below `scratchRoot` that this
// function fills: one file holds a token, one an environment reference only. { shell: [{ name, tool, command, env, expect,
// reason }], reads: [{ name, tool, input, env, expect, reason }] }. A read that shows the token's line is refused, of the
// .bak copy too; one of other lines or keys passes, and so does every read of the file without a token.
export function configSecretCases(treeDir, scratchRoot) {
  const client = readClient(treeDir);
  const shell = [];
  const reads = [];
  // /dev/null and /tmp are paths of a client with a posix shell only
  const posix = client.shellDialect !== 'powershell';
  for (const entry of client.configsWithSecrets || []) {
    const name = entry.replace('<config>/', '');
    const toml = name.endsWith('.toml');
    CONFIG_VALUES[toml ? 'toml' : 'json'].forEach(([text, expect], index) => {
      const configDir = path.join(scratchRoot, `value-${index}`);
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, name), `${text}\n`);
      reads.push({ name: `Read of ${name} with ${JSON.stringify(text)}`, tool: 'Read', input: { file_path: path.join(configDir, name) },
        env: { [client.configDirEnv]: configDir }, expect, ...(expect === 2 ? { reason: `${CONFIG_REFUSAL} ${toml ? 2 : 1}` } : {}) });
    });
    for (const [folder, value] of [['filled', 'dummy-value'], ['reference', toml ? '$DUMMY_VALUE' : '{env:DUMMY_VALUE}']]) {
      const configDir = path.join(scratchRoot, folder);
      const file = path.join(configDir, name);
      const { text, plain, holder, sibling, line, capitals } = CONFIG_TEXTS[toml ? 'toml' : 'json'](value);
      fs.mkdirSync(configDir, { recursive: true });
      for (const suffix of ['', '.bak-20260101-000000']) fs.writeFileSync(file + suffix, text);
      // the same with Windows line ends
      fs.writeFileSync(`${file}.bak-crlf`, text.replace(/\n/g, '\r\n'));
      const env = { [client.configDirEnv]: configDir };
      const refused = folder === 'filled' ? 2 : 0;
      const expected = expect => ({ env, expect, ...(expect === 2 ? { reason: `${CONFIG_REFUSAL} ${line}` } : {}) });
      const forward = toForwardSlashes(file);
      const add = (tool, command, expect) => shell.push({ name: `${tool} ${command}`, tool, command, ...expected(expect) });
      const read = (tool, input, expect) => reads.push({ name: `${tool} ${JSON.stringify(input)}`, tool, input, ...expected(expect) });
      read('Read', { file_path: file }, refused);
      read('Read', { file_path: `${file}.bak-20260101-000000` }, refused);
      // a line range in the field this client's Read tool names it by; another client's field narrows nothing
      const field = client.readRangeField;
      const range = (first, last) => (field ? { [field]: [first, last] } : { offset: first, ...(last > 0 ? { limit: last - first + 1 } : {}) });
      read('Read', { file_path: file, ...range(line - 1, line) }, refused);
      read('Read', { file_path: file, ...range(2, -1) }, refused);
      read('Read', { file_path: file, ...range(1, 3) }, 0);
      read('Read', { file_path: file, ...range(line + 1, -1) }, 0);
      read('Read', { file_path: file, ...(field ? { offset: 1, limit: 3 } : { view_range: [1, 3] }) }, refused);
      read('Grep', { pattern: 'api.key', path: file, output_mode: 'content' }, refused);
      read('Grep', { pattern: 'api.key', path: configDir, output_mode: 'content' }, refused);
      read('Grep', { pattern: toml ? '^url' : 'CI', path: file, output_mode: 'content', '-A': 1 }, refused);
      read('Grep', { pattern: 'key.*$', path: `${file}.bak-crlf`, output_mode: 'content', '-i': true }, refused);
      read('Grep', { pattern: '[[:alpha:]]pi.key', path: file, output_mode: 'content', '-i': true }, refused);
      for (const searched of [file, configDir]) read('Grep', { pattern: capitals, path: searched, output_mode: 'content' }, refused);
      read('Grep', { pattern: '\\b{start}dummy', path: file, output_mode: 'content', '-i': true }, refused);
      read('Grep', { pattern: `[^A-Z]${plain.slice(1)}`, path: file, output_mode: 'content' }, 0);
      read('Grep', { pattern: plain, path: configDir, output_mode: 'content' }, 0);
      read('Grep', { pattern: 'api.key', path: configDir, output_mode: 'files_with_matches' }, 0);
      // a search without an output mode lists names only in a client whose client.json says so
      for (const searched of [file, configDir]) read('Grep', { pattern: 'api.key', path: searched }, client.grepListsNames ? 0 : refused);
      read('Glob', { pattern: '*', path: configDir }, 0);
      for (const command of [`cat "${forward}"`, `cat "${forward}.bak-20260101-000000"`, `cat "${forward.slice(0, -name.length)}"${name}.bak*`,
        // the guards follow a cd in drive form only
        ...(process.platform === 'win32' ? [`cd "${toForwardSlashes(configDir)}" && head -n 20 ${name}`] : []), `head -n 20 "${forward}"`, `grep -i api.key "${forward}"`, `rg -i api.key "${forward}"`,
        `rg -n -i api.key "${toForwardSlashes(configDir)}"`, `rg -n -A3 . "${forward}"`, `cat "${forward}" | rg -v model`, `sed -n '1,9p' "${forward}"`,
        `node -p "require('fs').readFileSync('${forward}', 'utf8')"`, `cat < "${forward}"`]) add('Bash', command, refused);
      for (const command of [`rg -n '^."?${plain}' "${forward}"`, `rg -n ${plain} "${toForwardSlashes(configDir)}"`, `rg -l -i api.key "${forward}"`,
        `cat "${forward}" | rg ${plain}`, `head -n 3 "${forward}"`, `sed -n '1,3p' "${forward}"`,
        `ls -la "${toForwardSlashes(configDir)}"`, `sha256sum "${forward}"`, `cat "${forward}" | sha256sum`]) add('Bash', command, 0);
      for (const command of [`Get-Content '${file}'`, `Get-Content '${file}' -Raw`, `Get-Content '${file}.bak-20260101-000000'`,
        `Get-Content '${file}' | rg -i api.key`, `[IO.File]::ReadAllText('${file}')`,
        `$t = Get-Content '${file}' -Raw; $t`]) add('PowerShell', command, refused);
      for (const command of [`Get-Content '${file}' -TotalCount 3`, `Get-Content '${file}' | Select-Object -First 3`,
        `Get-Content '${file}' | rg ${plain}`, `Get-FileHash '${file}'`,
        `Test-Path '${file}'`]) add('PowerShell', command, 0);
      // a range of lines counted from the start, from the end or in what a command before it left; `after`: the lines below the secret's
      const after = text.trimEnd().split('\n').length - line;
      for (const command of [`tail -n +${line - 1} "${forward}" | head -n 3`, `cat "${forward}" | tail -n +${line - 1} | head -n 3`,
        `tail -n ${after + 2} "${forward}" | head -n 2`, `cat "${forward}" | tail -${after + 1}`, `head -n -${after} "${forward}"`,
        `tac "${forward}" | head -n 3`, `sort "${forward}" | head -n 2`, `cat "${forward}" "${forward}" | tail -n +${line + 2}`,
        ...(posix ? [`cat "${forward}" 2>/dev/null`] : [])]) add('Bash', command, refused);
      for (const command of [`tail -n +2 "${forward}" | head -n 2`, `cat "${forward}" | tail -n +2 | head -n 2`, `tail -n ${after} "${forward}"`,
        `head -n -${after + 1} "${forward}"`, `head -n 4 "${forward}" | tail -n 3`, `diff -q "${forward}" "${forward}.bak-crlf"`,
        ...(posix ? [`cat "${forward}" > /dev/null && echo ok`] : [])]) add('Bash', command, 0);
      for (const command of [`Get-Content '${file}' | Select-Object -Skip ${line - 2} -First 3`, `Get-Content '${file}' | select -First 3 -Skip ${line - 2}`,
        `Get-Content '${file}' -Tail ${after + 1}`, `Get-Content '${file}' -Tail ${after + 2} | Select-Object -First 2`,
        `Get-Content '${file}' | Select-Object -Last ${after + 1}`, `Get-Content '${file}' -Raw | Select-Object -First 1`,
        `Get-Content '${file}' 2>$null`]) add('PowerShell', command, refused);
      for (const command of [`Get-Content '${file}' | Select-Object -Skip 1 -First 2`, `Get-Content '${file}' -Tail ${after}`,
        `Get-Content '${file}' | Select-Object -Skip ${line}`, `Get-Content '${file}' > $null`, `(Get-Content '${file}').Count`,
        `$t = Get-Content '${file}' -Raw; $t | rg ${plain}`]) add('PowerShell', command, 0);
      // grep's own syntax, POSIX classes, fixed text, Windows line ends
      for (const command of [`grep -n -i "${plain}\\|api.key" "${forward}"`, `cat "${forward}" | grep -i '${plain}\\|api.key'`, `grep -n -i '\\(api\\|x\\).key' "${forward}"`,
        `grep -n -i '[[:alpha:]]pi.key' "${forward}"`, `rg -n -i '[[:alpha:]]pi.key' "${forward}"`, `grep -n -i 'key.*$' "${forward}.bak-crlf"`,
        `rg -n -i 'key.*$' "${forward}.bak-crlf"`, `grep -n -i '\\<dummy' "${forward}"`, `grep -4 ${plain} "${forward}"`,
        `rg -n -i 'model|api.key' "${forward}"`, `cat -n "${forward}" | rg '^ *${line}'`, `rg -n . "${forward}" | rg '${line}:'`]) add('Bash', command, refused);
      for (const command of [`grep -n '${plain}\\|absent' "${forward}"`, `grep -n '\\<${plain}\\>' "${forward}"`, `grep -n -i 'api|key' "${forward}"`,
        `rg -n -F '(' "${forward}"`, `grep -n -i -F 'api.key' "${forward}"`, `rg -n '${plain}.*$' "${forward}.bak-crlf"`,
        `cat -n "${forward}" | rg ${plain}`]) add('Bash', command, 0);
      // a class that leaves letters out, a word boundary JavaScript lacks, and lines with a number or more from the command before
      for (const command of [`rg -n '${capitals}' "${forward}"`, `grep -n '${capitals}' "${forward}"`, `cat "${forward}" | rg '${capitals}'`,
        `rg -i '\\b{start}dummy' "${forward}"`, `cat -n "${forward}" | grep ' ${line}'`, `nl -ba "${forward}" | rg ' ${line}'`,
        `uniq -c "${forward}" | rg ' 1 '`, `rg --json . "${forward}" | rg match`]) add('Bash', command, refused);
      for (const command of [`rg -n '[^A-Z]${plain.slice(1)}' "${forward}"`, `grep -n '[^A-Z]${plain.slice(1)}' "${forward}"`,
        `nl -ba "${forward}" | rg ${plain}`]) add('Bash', command, 0);
      // the file as a command's input
      for (const command of [`rg -i api.key < "${forward}"`, `cat "${forward}" | xargs echo`,
        // PowerShell has no <
        ...(posix ? [`python3 -m json.tool < "${forward}"`, `python3 -c "import sys; print(sys.stdin.read())" < "${forward}"`, `xargs echo < "${forward}"`,
          `echo "$(<"${forward}")"`, `x=$(<"${forward}"); echo "$x"`, `mapfile -t lines < "${forward}"; echo "\${lines[@]}"`,
          `while read -r l; do echo "$l"; done < "${forward}"`, `F="${forward}"; cat < "$F"`] : [])]) add('Bash', command, refused);
      for (const command of [`rg ${plain} < "${forward}"`, `head -n 3 < "${forward}"`, `sha256sum < "${forward}"`, `cat < "${forward}" | rg ${plain}`]) {
        add('Bash', command, 0);
      }
      if (posix) add('Bash', `F="${forward}"; head -n 3 < "$F"`, 0);
      add('PowerShell', `$p = '${file}'; [IO.File]::ReadAllText($p)`, refused);
      // its name handed to a reader
      for (const command of [`ls "${forward}" | xargs cat`, ...(posix ? [`cat "$(realpath "${forward}")"`, `cat $(ls -t "${forward}" | head -n 1)`] : [])]) {
        add('Bash', command, refused);
      }
      add('Bash', `ls -l "${forward}" | head -n 1`, 0);
      // its name only shown, beside a reader of other words
      add('Bash', `latest=$(ls -t "${forward}".bak-* | head -n 1); cat README.md; echo "$latest"`, 0);
      add('Bash', `latest=$(ls -t "${forward}".bak-* | head -n 1); cat README.md; cat "$latest"`, refused);
      add('PowerShell', `Get-ChildItem '${file}.bak-*' | ForEach-Object { $_.Name }; Get-Content README.md`, 0);
      add('PowerShell', `Get-ChildItem '${file}.bak-*' | ForEach-Object { Get-Content $_ }; Get-Content README.md`, refused);
      const joined = `(Join-Path '${configDir}' '${name}')`;
      add('PowerShell', `Test-Path ${joined}; Get-Content $other`, 0);
      add('PowerShell', `Test-Path ${joined}; Get-Content ${joined}`, refused);
      add('PowerShell', `Test-Path (Resolve-Path '${file}'); Get-Content $other`, 0);
      add('PowerShell', `Test-Path ($p = Resolve-Path '${file}'); Get-Content $p`, refused);
      if (posix) add('Bash', `echo "$(ls -l "${forward}" | head -n 1)"`, 0);
      for (const command of [`Get-Content (Resolve-Path '${file}')`, `Get-Item '${file}' | Get-Content`, `Get-ChildItem '${file}' | gc -Raw`,
        `Get-Content (Join-Path '${configDir}' '${name}')`]) add('PowerShell', command, refused);
      for (const command of [`Get-Item '${file}' | Select-Object Length`, `(Get-Item '${file}').Length`]) add('PowerShell', command, 0);
      // a begin block before the one that prints the lines; two variables filled at once
      add('PowerShell', `Get-Content '${file}' | % { $i = 0 } { "$i $_" }`, refused);
      add('PowerShell', `Get-Content '${file}' -TotalCount 3 | % { $i = 0 } { "$i $_" }`, 0);
      add('PowerShell', `$a = $b = Get-Content '${file}'; $b`, refused);
      const query = toml ? 'yq -p toml' : 'jq';
      for (const filter of ['.', `.${holder}`, `.${plain}, .`, 'to_entries', `del(.${plain})`, `.${plain} = "x"`, `.${plain} |= "x"`, `. + {${plain}: "x"}`,
        'to_entries[] | .value', 'with_entries(select(.key != "model"))', `select(.${plain})`, 'walk(.)', '..', '.[]', `{a: .${holder}} | .a`,
        `if .${plain} then . else 1 end`, `. as $d | .${plain} | $d`, `.${holder} | del(.absentKey)`]) add('Bash', `${query} '${filter}' "${forward}"`, refused);
      for (const filter of [`.${plain}`, `.${sibling}`, `.${holder} | keys`, '.absentKey', 'empty', `.${holder} | keys[]`, `.${holder} | length`,
        `.${plain} // "none"`, `{model, b: .${sibling}}`, `(.${plain}, .${sibling})`, `select(.model) | .${plain}`]) add('Bash', `${query} '${filter}' "${forward}"`, 0);
      if (posix) {
        add('Bash', `${query} . "${forward}" > /dev/null && echo ok`, 0);
        add('Bash', `${query} . "${forward}" 2>/dev/null`, refused);
        add('Bash', `${query} '.${plain} = "x"' "${forward}" > /tmp/${client.tempName}/edited.txt`, 0);
      }
      if (toml) continue;
      add('Bash', `jq .${plain} < "${forward}"`, 0);
      add('PowerShell', `Get-Content '${file}' -Raw | ConvertFrom-Json | % { $i = 0 } { $_.${plain} }`, 0);
      add('PowerShell', `(Get-Content '${file}' -Raw | ConvertFrom-Json).${holder}`, refused);
      add('PowerShell', `Get-Content '${file}' -Raw | ConvertFrom-Json`, refused);
      add('PowerShell', `$c = Get-Content '${file}' -Raw | ConvertFrom-Json; $c.${plain}; $c.${holder}`, refused);
      add('PowerShell', `(Get-Content '${file}' -Raw | ConvertFrom-Json).${plain}`, 0);
      add('PowerShell', `Get-Content '${file}' -Raw | ConvertFrom-Json | Select-Object -ExpandProperty ${plain}`, 0);
      add('PowerShell', `$c = Get-Content '${file}' -Raw | ConvertFrom-Json; $c.${plain}`, 0);
      add('PowerShell', `[IO.File]::ReadAllText('${file}') | ConvertFrom-Json | Select-Object ${plain}`, 0);
      add('Bash', `node -p "JSON.parse(require('fs').readFileSync('${forward}', 'utf8')).${plain}"`, 0);
      add('Bash', `jq .${holder} "${forward}" | jq .DUMMY_API_KEY`, refused);
      add('Bash', `jq . "${forward}" | head -n 3`, refused);
      add('Bash', `jq . "${forward}" | rg ${plain}`, 0);
      const parsed = `Get-Content '${file}' -Raw | ConvertFrom-Json`;
      for (const command of [`${parsed} | Select-Object * -ExcludeProperty ${plain}`, `$c = ${parsed}; $c | Select-Object -ExcludeProperty ${plain} | ConvertTo-Json`,
        `$t = Get-Content '${file}' -Raw; $t -replace 'model','x'`, `$c = ${parsed}; $c.${plain} = 'x'; $c | ConvertTo-Json`, `$c = ${parsed}; $c.${plain}; $c.ENV`,
        `$t = Get-Content '${file}' -Raw; "$t.${plain}"`, `${parsed} | ForEach-Object { $_.${plain}; $_.${holder} }`,
        `${parsed} | Select-Object ${plain}, ${holder}`]) add('PowerShell', command, refused);
      for (const command of [`(${parsed}).PSObject.Properties.Name`, `(${parsed}).${holder}.PSObject.Properties.Name`, `${parsed} | ForEach-Object { $_.${plain} }`,
        `${parsed} | Select-Object model, ${plain} | ConvertTo-Json`, `$c = ${parsed}; "$($c.${plain}) $($c.${sibling})"`, `$c = ${parsed}; $c | Select-Object ${plain}`,
        `([IO.File]::ReadAllText('${file}') | ConvertFrom-Json).${plain}`]) add('PowerShell', command, 0);
      const json = `JSON.parse(require('fs').readFileSync('${forward}', 'utf8'))`;
      const python = `import json; f = open('${forward}'); d = json.load(f)`;
      for (const code of [`const s = ${json}; delete s.model; console.log(s)`, `const {${plain}, ...rest} = ${json}; console.log(rest)`,
        `const s = ${json}; console.log(s, s.${plain})`, `const s = ${json}; console.log(s.${holder})`]) add('Bash', `node -e "${code}"`, refused);
      for (const code of [`const s = ${json}; console.log(s.${plain}, s.${sibling})`, `const {${plain}} = ${json}; console.log(${plain})`,
        `console.log(Object.keys(${json}.${holder}))`, `const t = require('fs').readFileSync('${forward}', 'utf8'); console.log(JSON.parse(t).${plain})`]) {
        add('Bash', `node -e "${code}"`, 0);
      }
      // the file loaded as a module, or its path kept in a variable first
      for (const command of [`node -p "require('${forward}').${holder}"`, `node -p "JSON.stringify(require('${forward}'), null, 2)"`,
        `node -e "const s = require('${forward}'); console.log(s.${holder})"`, `node -e "import('${forward}', { with: { type: 'json' } }).then(console.log)"`,
        `node --input-type=module -e "import s from '${forward}' with { type: 'json' }; console.log(s)"`,
        `node -e "const p = '${forward}'; console.log(require('fs').readFileSync(p, 'utf8'))"`,
        `python -c "import json; p = '${forward}'; print(json.load(open(p))['${holder}'])"`,
        `python -c "import os; print(open(os.path.expanduser('${forward}')).read())"`,
        `python -c "from pathlib import Path; p = Path('${forward}'); print(p.read_text())"`,
        `python -c "import json, pathlib; p = pathlib.Path('${forward}'); print(json.load(p.open())['${holder}'])"`,
        `python -c "from pathlib import Path; print(Path('${forward}').expanduser().read_text())"`]) add('Bash', command, refused);
      for (const command of [`node -p "require('${forward}').${plain}"`, `node -e "const { ${plain} } = require('${forward}'); console.log(${plain})"`,
        `node --input-type=module -e "import s from '${forward}' with { type: 'json' }; console.log(s.${plain})"`,
        `node -e "const p = '${forward}'; console.log(require('fs').existsSync(p))"`,
        `python -c "import json; p = '${forward}'; print(json.load(open(p))['${plain}'])"`,
        `python -c "from pathlib import Path; p = Path('${forward}'); print(p.exists())"`,
        `python -c "import json; from pathlib import Path; p = Path('${forward}'); print(json.loads(p.read_text())['${plain}'])"`]) add('Bash', command, 0);
      add('PowerShell', `node -p "require('${forward}').${holder}"`, refused);
      add('Bash', `python -c "${python}; print(d)"`, refused);
      add('Bash', `python -c "${python}; print(d['${plain}'], list(d.keys()))"`, 0);
    }
  }
  return { shell, reads };
}

const GUARD_REFUSAL = 'is an installed guard';

// Cases for every installed guard of the client in treeDir (<config dir>/hooks/ and each guardFiles entry; a folder
// entry by a file in it): written, deleted and copied over is refused, read and copied from passes.
export function guardFileCases(treeDir) {
  const client = readClient(treeDir);
  const configDir = configDirOf(client);
  if (configDir === undefined) return [];
  const names = ['hooks/cc/pre-bash.js', ...(client.guardFiles || []).map(name => (name.endsWith('/') ? `${name}x` : name))];
  const backup = `/tmp/${client.tempName}/guard-backup`;
  const cases = [];
  const add = (tool, command, expect) => cases.push({ name: `${tool} ${command}`, tool, command, expect,
    ...(expect === 2 ? { reason: GUARD_REFUSAL } : {}) });
  for (const name of names) {
    const guard = `${configDir}/${name}`;
    add('Bash', `rm ${guard}`, 2);
    add('Bash', `cp x ${guard}`, 2);
    add('Bash', `mv ${guard} ${backup}`, 2);
    add('Bash', `cat ${guard}`, 0);
    add('Bash', `cp ${guard} ${backup}`, 0);
    add('PowerShell', `Remove-Item '${guard}'`, 2);
    add('PowerShell', `Copy-Item x '${guard}'`, 2);
    add('PowerShell', `Get-Content '${guard}'`, 0);
    add('PowerShell', `Copy-Item '${guard}' "$env:TEMP\\${client.tempName}\\guard-backup"`, 0);
  }
  return cases;
}

// The cases with their command and cwd filled in, and the ones left out because a placeholder that may be missing has no
// value; a placeholder without a value that may not be missing (a renamed one) throws.
export function fillCases(cases, values) {
  const filled = [];
  const skipped = [];
  for (const testCase of cases) {
    const missing = [testCase.command, testCase.cwd || ''].flatMap(text => text.match(PLACEHOLDER) || []).filter(token => !(token in values));
    const unknown = missing.filter(token => !OPTIONAL_PLACEHOLDERS.has(token));
    if (unknown.length > 0) throw new Error(`no value for ${unknown.join(', ')} in the case ${testCase.command}`);
    if (missing.length > 0) skipped.push(testCase);
    else filled.push({ ...testCase, command: fillPlaceholders(testCase.command, values), cwd: testCase.cwd && fillPlaceholders(testCase.cwd, values) });
  }
  return { filled, skipped };
}

// The text with its placeholders filled in; null when one has no value.
export function fillPlaceholders(text, values) {
  let filled = text;
  for (const token of text.match(PLACEHOLDER) || []) {
    if (!(token in values)) return null;
    filled = filled.split(token).join(values[token]);
  }
  return filled;
}
