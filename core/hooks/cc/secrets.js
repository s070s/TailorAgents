'use strict';
// The one list of secret file names, for every hook that guards a read or an edit (pre-bash, pre-read,
// pre-edit-write, and through them every client's adapter): .env and .env.* (not the templates), .envrc,
// mise.local.toml, *.pem, *.key, the key containers *.pfx, *.p12 and *.ppk, the SSH private keys id_rsa, id_dsa,
// id_ecdsa, id_ed25519 (their -sk and suffixed forms; the .pub halves are public) and the credential stores
// .git-credentials, .credentials.json and mcp-auth.json. Names are compared in lower case: Windows file names ignore
// case. The client's own credential stores (client.json credentialPaths, such as <config>/auth.json) count by their
// whole path, so an auth.json in a project stays readable. The client's settings files that may hold a token (client.json
// configsWithSecrets) stay readable too, but for the lines that hold one (configSecretsShown).
// Node built-ins, client.js, paths.js (the config dir) and foreign.js (brace groups, path spellings) only.

const fs = require('fs');
const os = require('os');
const path = require('path');
const client = require('./client');
const foreign = require('./foreign');
const paths = require('./paths');

// A file name that holds secrets; in .env* a glob character may follow .env (cat .env*).
// An id_rsa name with a code or text extension (id_rsa.go, id_rsa_test.go) is a source file about keys, not a key.
const SECRET_NAME = /^(\.env([.*?].*)?|\.envrc|mise\.local\.toml|.+\.pem|.+\.key|.+\.pfx|.+\.p12|.+\.ppk|\.git-credentials|\.credentials\.json|mcp-auth\.json|id_(rsa|dsa|ecdsa|ed25519)(?!.*\.(pub|go|js|ts|py|rs|cs|md|txt)$).*)$/;
// .env templates hold no secrets and stay readable and editable
const ENV_TEMPLATES = new Set(['.env.example', '.env.sample', '.env.template', '.env.dist']);
// Sample secret and everyday names: a glob that matches a secret but no everyday file is read as a secret path.
const SECRET_NAME_SAMPLES = ['.env', '.env.local', '.env.production', '.envrc', 'mise.local.toml', 'cert.pem',
  'server.key', 'cert.pfx', 'cert.p12', 'putty.ppk', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', '.git-credentials',
  '.credentials.json', 'mcp-auth.json'];
// The decoys only exempt catch-alls (*, *.*): a glob such as *.toml or .*rc can reach mise.local.toml or .envrc,
// so it stays a secret read; name the files instead.
const NON_SECRET_NAME_SAMPLES = ['readme.md', 'index.js', 'main.py', 'package.json', 'notes.txt', 'config.yaml',
  'styles.css', 'app.ts'];
// * and ?, a [...] class ([.]env) and a {a,b} group (*.{env,local})
const GLOB_CHARACTER = /[*?[{]/;
// the separators, dots and spaces that end a path, which Windows drops (.env\. opens .env)
const TRAILING_SEPARATORS_DOTS_SPACES = /[\\/. ]+$/;
// an 8.3 short name somewhere in a path (ENV~1, MISELO~1.TOM)
const SHORT_NAME_PART = /~\d/;
// The refusal's Use: text for a secret file
const SECRET_HINT = 'leave secret files to me ("Steps only I can do")';
// credentialPaths and configsWithSecrets entries: <config>/<path> (the client's config dir), ~/<path> or $NAME/<path>
const CONFIG_ENTRY = /^<config>\/(.+)$/;
const HOME_ENTRY = /^~\/(.+)$/;
const VARIABLE_ENTRY = /^\$([A-Za-z_][A-Za-z0-9_]*)\/(.+)$/;

// The [...] class of a glob at `index`: { end, negated, body }, or null when no ] closes it (then [ is a character).
function classAt(pattern, index) {
  const end = pattern.indexOf(']', index + 2);
  if (end < 0) return null;
  const body = pattern.slice(index + 1, end);
  const negated = body.startsWith('!') || body.startsWith('^');
  return { end, negated, body: negated ? body.slice(1) : body };
}

// True when the class holds the character (a-z ranges included), or does not when it is negated ([!x], [^x]).
function classMatches(glyphClass, char) {
  const body = glyphClass.body;
  let found = false;
  for (let index = 0; index < body.length; index++) {
    const isRange = body[index + 1] === '-' && index + 2 < body.length;
    if (isRange ? char >= body[index] && char <= body[index + 2] : body[index] === char) found = true;
    if (isRange) index += 2;
  }
  return found !== glyphClass.negated;
}

// Shell glob match (* any run, ? one character, [...] one of a class), case-insensitive, over the whole name. A
// two-pointer match that backtracks only to the last *, so a word of many stars stays linear instead of the
// exponential cost of a regex.
function globMatches(glob, name) {
  const pattern = glob.toLowerCase();
  const text = name.toLowerCase();
  let patternIndex = 0;
  let textIndex = 0;
  let starIndex = -1;
  let starTextIndex = 0;
  while (textIndex < text.length) {
    const char = pattern[patternIndex];
    const glyphClass = char === '[' ? classAt(pattern, patternIndex) : null;
    if (glyphClass && classMatches(glyphClass, text[textIndex])) {
      patternIndex = glyphClass.end + 1;
      textIndex++;
    } else if (!glyphClass && (char === '?' || (char !== undefined && char !== '*' && char === text[textIndex]))) {
      patternIndex++;
      textIndex++;
    } else if (char === '*') {
      starIndex = patternIndex++;
      starTextIndex = textIndex;
    } else if (starIndex >= 0) {
      patternIndex = starIndex + 1;
      textIndex = ++starTextIndex;
    } else {
      return false;
    }
  }
  while (pattern[patternIndex] === '*') patternIndex++;
  return patternIndex === pattern.length;
}

// The last part of a path, in lower case, as Windows opens it: C:\Users\x\.ssh\ID_RSA gives id_rsa; . and ..
// segments, trailing separators (.env\, .env\.), an NTFS stream (.env::$DATA, .env:) and trailing dots and spaces
// (".env ", ".env.") are dropped. path.basename would give . for .env\. instead.
function baseNameOf(filePath) {
  const trimmed = path.win32.normalize(String(filePath)).replace(TRAILING_SEPARATORS_DOTS_SPACES, '');
  // C:.env is .env in drive C's current folder: the drive goes before the stream part
  return trimmed.split(/[\\/]/).pop().toLowerCase().replace(/^[a-z]:/, '').replace(/:.*$/, '')
    .replace(/[. ]+$/, '');
}

// The long name of an existing file a path names by an 8.3 short name (ENV~1 for .env, MISELO~1.TOM for
// mise.local.toml), in lower case; null when the path has no short name or does not exist. A relative path is
// resolved against `directory` (else the hook's own folder); ~ and set variables are expanded as a shell would.
function longBaseNameOf(filePath, directory) {
  const text = String(filePath);
  if (!SHORT_NAME_PART.test(text)) return null;
  const expanded = foreign.expandWord(text.replace(TRAILING_SEPARATORS_DOTS_SPACES, '')) || text;
  try {
    return baseNameOf(fs.realpathSync.native(path.resolve(directory || '.', expanded)));
  } catch {
    return null;
  }
}

let lastNames = { filePath: null, directory: null, names: [] };

// The names a path's file is opened by: its own name and, for an 8.3 short name, the long one. The last path's are kept:
// a file of a listing is asked about more than once.
function namesOf(filePath, directory) {
  if (lastNames.filePath !== filePath || lastNames.directory !== directory) {
    const longName = longBaseNameOf(filePath, directory);
    lastNames = { filePath, directory, names: longName ? [baseNameOf(filePath), longName] : [baseNameOf(filePath)] };
  }
  return lastNames.names;
}

// True when a glob name (.e*, id_*, *.pem, [.]env, *.{env,local}) could match a secret name but no everyday file, so
// a catch-all such as * or .* is not taken for a secret. Each {a,b} alternative is checked; too many count as a
// secret.
function globCouldMatchSecret(name) {
  if (!GLOB_CHARACTER.test(name)) return false;
  // a number range stands as a * for every name it makes (log{1..100}.txt as log*.txt, id_ed{1..30000} as id_ed*)
  const alternatives = name.includes('{') ? foreign.braceAlternatives(foreign.numberRangeGlob(name)) : [name];
  if (alternatives.truncated) return true;
  const matchesSecret = glob => SECRET_NAME.test(glob) && !ENV_TEMPLATES.has(glob);
  return alternatives.some(glob => matchesSecret(glob) || (SECRET_NAME_SAMPLES.some(sample => globMatches(glob, sample))
    && !NON_SECRET_NAME_SAMPLES.some(sample => globMatches(glob, sample))));
}

const isSecretName = name => !ENV_TEMPLATES.has(name) && SECRET_NAME.test(name);

// One entry's path as an absolute path; null when its config dir or variable is not known here.
function credentialAbsolute(entryPath) {
  const config = CONFIG_ENTRY.exec(entryPath);
  const home = HOME_ENTRY.exec(entryPath);
  const variable = VARIABLE_ENTRY.exec(entryPath);
  let base = null;
  let rest = '';
  if (config) {
    try {
      base = paths.configDir();
    } catch {
      base = null;
    }
    rest = config[1];
  } else if (home) {
    base = os.homedir();
    rest = home[1];
  } else if (variable) {
    base = process.env[variable[1]] || null;
    rest = variable[2];
  }
  return base ? path.resolve(base, ...rest.split('/')) : null;
}

// The forms a path is compared in: as written and with its existing part resolved (8.3 short names, junctions).
const comparableForms = absolute => [...new Set([absolute, foreign.canonical(absolute)]
  .map(form => foreign.comparable(form).replace(/\/$/, '')))];

// The files, and folders (a path that ends in /), a client.json list of entries names: { entry, name, isFolder, forms }.
function storesOf(entries) {
  return entries.flatMap(entry => {
    const absolute = credentialAbsolute(entry.path);
    if (!absolute) return [];
    return [{ entry, name: path.basename(absolute).toLowerCase(), isFolder: entry.path.endsWith('/'), forms: comparableForms(absolute) }];
  });
}

let credentialStores = null;

// The client's credential stores, worked out once.
function credentialStoresOf() {
  if (!credentialStores) credentialStores = storesOf(client.credentialPaths || []);
  return credentialStores;
}

// A path without an NTFS stream after its last name (auth.json::$DATA, auth.json:), which Windows opens as the file;
// the colon of a drive (C:auth.json) stays.
function withoutStream(text) {
  const lastSeparator = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
  const colon = text.indexOf(':', lastSeparator + 1);
  const isDrive = lastSeparator < 0 && colon === 1;
  return colon < 0 || isDrive ? text : text.slice(0, colon);
}

// The absolute paths Windows may open for a path: relative to `directory` (else the hook's own folder), an NTFS stream
// and the separators, dots and spaces that end it dropped. One reading is the text as written (`..` resolved by text,
// so `dir/$UNSET/../auth.json` is `dir/auth.json`), one has ~ and set variables expanded; a variable that is not set
// leaves only the text reading.
function openedAbsolutes(filePath, directory) {
  const trimmed = String(filePath).replace(TRAILING_SEPARATORS_DOTS_SPACES, '');
  const plain = withoutStream(trimmed).replace(TRAILING_SEPARATORS_DOTS_SPACES, '');
  const base = directory ? foreign.expandWord(String(directory)) || String(directory) : '.';
  const readings = [path.resolve(base, plain)];
  const expanded = foreign.expandWord(plain);
  if (expanded) readings.push(path.resolve(base, expanded));
  return readings;
}

// The credentialPaths entry a path names, else null: a store itself, or anything below a store that is a folder. Only a
// path whose file name is a store's name, or that has a folder store's name (or an 8.3 short name) in it, is resolved,
// so a listing of many files costs no disk lookups.
function credentialEntryOf(filePath, directory) {
  if (filePath === undefined || filePath === null) return null;
  // a client without credential stores (Copilot) needs no names, so no second realpath of an 8.3 name
  if (credentialStoresOf().length === 0) return null;
  const names = namesOf(filePath, directory);
  // the folder it is relative to may lie in a store, and a variable may hold the store's name
  const written = `${directory || process.cwd()}/${filePath}`.toLowerCase();
  const mayBeBelow = store => written.includes(store.name) || SHORT_NAME_PART.test(written) || /[$%]/.test(written);
  const stores = credentialStoresOf().filter(store => (store.isFolder ? mayBeBelow(store) : names.includes(store.name)));
  if (stores.length === 0) return null;
  const forms = openedAbsolutes(filePath, directory).flatMap(comparableForms);
  const store = stores.find(candidate => candidate.forms.some(form => (candidate.isFolder
    ? forms.some(opened => opened.startsWith(`${form}/`)) : forms.includes(form))));
  return store ? store.entry : null;
}

// True when the path's file name is a secret one (a template is not), by its own or its long name, or the path is one
// of the client's credential stores.
function isSecretPath(filePath, directory) {
  return namesOf(filePath, directory).some(isSecretName) || credentialEntryOf(filePath, directory) !== null;
}

// True when the path's file name is a secret one, or a glob that could match one.
function mayNameSecret(filePath, directory) {
  const name = baseNameOf(filePath);
  return isSecretPath(filePath, directory) || (!ENV_TEMPLATES.has(name) && globCouldMatchSecret(name));
}

// The Use: text of a refusal of a secret path: a credential store's own replacement first (its credentialPaths `use`,
// such as the client's command that lists its MCP servers), then the general one.
function secretHint(filePath, directory) {
  const entry = credentialEntryOf(filePath, directory);
  return entry && entry.use ? `${entry.use}; else ${SECRET_HINT}` : SECRET_HINT;
}

// --- A secret in the client's own settings files (client.json configsWithSecrets) ---
// Such a file is JSON (comments allowed) or TOML. What counts as a secret follows sync.ps1 and tools/toml-merge.mjs,
// which keep the same values out of the set-up repo: the value of a secret-looking name in a map of environment
// variables or headers, a value that looks like a token wherever it stands, a name=value pair or a flag with a secret
// name in a command. Not counted: a reference ({env:NAME}, $NAME, <placeholder>), a number or switch, a path.

// The copies the installer and hand edits leave beside a file: settings.json.bak-20260101-120000, config.toml.bak
const BACKUP_SUFFIX = /\.bak(?:[-.][^\\/]*)?$/i;
// a larger file is no settings file; it is judged by its first part
const MAX_CONFIG_CHARS = 2000000;
const SECRET_KEY_NAME = /KEY(?!BOARD|WORDS?)|TOKEN(?!S|_LIMIT|I[SZ])|SECRET|PASSWORD|PASSWD|CRED|AUTH(?!OR(?!I[SZ]))|HEADER|COOKIE|SESSION|(?:^|_)(?:PAT|PWD|DSN|CONN|CONNSTR|CONNECTION)(?:_|$)/i;
// outside such a map only a name that says it holds the value itself (apiKey, experimental_bearer_token), not one that
// is about secrets (apiKeyHelper, a permission rule for *token)
const SECRET_VALUE_KEY = /^[\w.-]*(?:(?:api|access|private|secret)[_-]?key|token|password|passwd|secret|cookie|authorization)$/i;
const VALUE_MAP = /^(?:env|environment|set|headers|http_headers)$/i;
// an environment variable's name, in a map or at the top of a file of variables
const ENVIRONMENT_NAME = /^[A-Z][A-Z0-9_]*$/;
// keys whose values are the names of environment variables (bearer_token_env_var, env_vars, env_http_headers)
const NAMES_VARIABLES = /(?:^|_)env_vars?$|^env_http_headers$/i;
const REFERENCES = /\{(?:env|file):[^}]*\}|\$\{(?:env:)?\w+\}|\$env:\w+|\$[A-Z_][A-Z0-9_]*\b|%[A-Za-z_]\w*%|<[^<>]*>/g;
const TOKEN_VALUES = [
  /\b(?:Bearer|Basic)\s+(?=\S*\d)[A-Za-z0-9]\S{7,}/i,
  /\bAuthorization['"]?\s*[:=]\s*(?:(?:Bearer|Basic|Token)\s+)?(?!(?:Bearer|Basic|Token)\b)[A-Za-z0-9]/i,
  /[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@/i,
  /(?<![A-Za-z0-9])(?:ghp_|gho_|ghs_|github_pat_|sk-|xox[abpsr]-|AKIA|AIza|glpat-|npm_)[A-Za-z0-9_-]{8,}/,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./,
];
const LONG_WORD = /^(?=[^0-9]*[0-9])(?=[^A-Za-z]*[A-Za-z])[A-Za-z0-9+/=_-]{32,}$/;
const EMBEDDED_ASSIGNMENT = /(?:^|[?&;#,\s("'])-*([A-Za-z0-9_.-]+)=["']?([^&?#,\s"']+)/g;
const FLAG_ITEM = /^-{1,2}([A-Za-z0-9_.-]+)$/;
// --no-auth, --use-keyring: the item after an on/off flag is no value of it
const SWITCH_FLAG = /^(?:no|use|enable|disable|with|without|skip)-/i;
const PLAIN_VALUE = /^(?:\d{1,6}|true|false|on|off|yes|no|none|null|allow|ask|deny)$/i;
const PATH_VALUE = /^(?:[A-Za-z]:|~|\.{1,2})[\\/]/;
// One token of the text: space, a comment, a string, a separator or a bare word.
const JSON_TOKEN = /\s+|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\]|\\[\s\S])*"|[{}[\]:,]|[^\s{}[\]:,"/]+|[\s\S]/g;
const TOML_TOKEN = /\n|[^\S\n]+|#[^\n]*|\"{3}[\s\S]*?\"{3}|'{3}[\s\S]*?'{3}|"(?:[^"\\\n]|\\.)*"|'[^'\n]*'|[{}[\]=,.]|[^\s{}[\]=,."'#]+|[\s\S]/g;
const QUOTED_TOKEN = /^("{3}|'{3}|"|')([\s\S]*)\1$/;

function unquoted(token) {
  try {
    return token.startsWith('"""') ? token.slice(3, -3) : JSON.parse(token);
  } catch {
    return QUOTED_TOKEN.exec(token)[2];
  }
}

// The strings and comments of a JSON or TOML text: { keys (the names of the keys that lead to it), value, previous (the
// item before it in a list), firstLine, lastLine }, and the names of all keys. Tolerant: a text that is not valid still
// gives what it holds.
function configStrings(text, toml) {
  const found = [];
  const names = new Set();
  const separator = toml ? '=' : ':';
  // the open tables and lists, the innermost last; `keyRead`: the pair's separator was seen, a value follows
  const frames = [{ keys: [], key: [], list: false, keyRead: false }];
  let inHeader = false;
  let lastLine = 1;
  for (const [token] of text.matchAll(toml ? TOML_TOKEN : JSON_TOKEN)) {
    const frame = frames[frames.length - 1];
    const firstLine = lastLine;
    for (const character of token) if (character === '\n') lastLine++;
    const atTop = toml && frames.length === 1;
    if (toml ? token.startsWith('#') : /^\/[/*]/.test(token)) {
      found.push({ keys: [], value: token, firstLine, lastLine });
    } else if (atTop && token === '\n') {
      if (inHeader) frame.keys = frame.key;
      Object.assign(frame, { key: [], keyRead: false });
      inHeader = false;
    } else if (/^\s+$/.test(token)) {
      continue;
    } else if (atTop && token === '[' && !frame.keyRead) {
      inHeader = true;
    } else if (inHeader && /^[\].]$/.test(token)) {
      continue;
    } else if (token === '{' || token === '[') {
      const list = token === '[';
      frames.push({ keys: frame.list ? frame.keys : [...frame.keys, ...frame.key], key: [], list, keyRead: list });
    } else if (token === '}' || token === ']') {
      if (frames.length > 1) frames.pop();
    } else if (token === separator) {
      frame.keyRead = true;
    } else if (token === ',') {
      if (!frame.list) Object.assign(frame, { key: [], keyRead: false });
    } else if (!frame.keyRead) {
      if (token === '.') continue;
      frame.key.push(QUOTED_TOKEN.test(token) ? unquoted(token) : token);
      names.add(frame.key[frame.key.length - 1]);
    } else if (QUOTED_TOKEN.test(token)) {
      const value = unquoted(token);
      found.push({ keys: [...frame.keys, ...frame.key], value, previous: frame.list ? frame.previous : undefined, firstLine, lastLine });
      frame.previous = value;
    }
  }
  return { strings: found, names };
}

// True when a value is more than a header name, a Bearer or Basic word, a switch or a path.
function isFilledValue(value) {
  const rest = value.trim().replace(/^[A-Za-z0-9-]+:\s+/, '').replace(/^(?:Bearer|Basic)(?:\s+|$)/i, '').trim();
  return /[A-Za-z0-9]/.test(rest) && !PLAIN_VALUE.test(rest) && !PATH_VALUE.test(rest);
}

const isSecretArgument = (name, value) => SECRET_KEY_NAME.test(name) && !SWITCH_FLAG.test(name) && isFilledValue(value);

// True when one of configStrings' texts holds a secret.
function holdsSecret({ keys, value, previous }) {
  const text = value.replace(REFERENCES, '').trim();
  if (TOKEN_VALUES.some(pattern => pattern.test(text))) return true;
  if ([...text.matchAll(EMBEDDED_ASSIGNMENT)].some(([, name, assigned]) => isSecretArgument(name, assigned))) return true;
  const flag = previous === undefined ? null : FLAG_ITEM.exec(previous);
  if (flag && !text.startsWith('-') && isSecretArgument(flag[1], text)) return true;
  const name = keys[keys.length - 1] || '';
  const map = keys[keys.length - 2] || '';
  if (NAMES_VARIABLES.test(name) || NAMES_VARIABLES.test(map) || !isFilledValue(text)) return false;
  if (SECRET_VALUE_KEY.test(name)) return true;
  return (VALUE_MAP.test(map) || ENVIRONMENT_NAME.test(name)) && (SECRET_KEY_NAME.test(name) || LONG_WORD.test(text));
}

let configStores = null;

// The path of the settings file (configsWithSecrets), or of a .bak copy of one, that a path opens; null for any other.
function configFileOf(filePath, directory) {
  if (!configStores) configStores = storesOf((client.configsWithSecrets || []).map(entry => ({ path: entry })));
  if (configStores.length === 0 || filePath === undefined || filePath === null) return null;
  const original = text => text.replace(BACKUP_SUFFIX, '');
  const names = namesOf(filePath, directory).map(original);
  const stores = configStores.filter(store => names.includes(store.name));
  if (stores.length === 0) return null;
  return openedAbsolutes(filePath, directory).find(absolute => comparableForms(absolute).map(original)
    .some(form => stores.some(store => store.forms.includes(form)))) || null;
}

const configsRead = new Map();

// What a settings file holds: { lines, secrets (configStrings' texts that hold one), names (of every key) }, read once;
// null when it cannot be read (then no reader shows it either).
function readConfig(file) {
  if (configsRead.has(file)) return configsRead.get(file);
  let config = null;
  try {
    const text = fs.readFileSync(file, 'utf8').slice(0, MAX_CONFIG_CHARS);
    const { strings, names } = configStrings(text, /\.toml$/i.test(file.replace(BACKUP_SUFFIX, '')));
    config = { lines: text.split('\n'), secrets: strings.filter(holdsSecret), names };
  } catch {
    config = null;
  }
  configsRead.set(file, config);
  return config;
}

// The rule of a refusal when a read of a settings file shows a secret it holds, else null. `isShown(secret, config)`
// says whether this read shows a secret's lines or value (default: it shows the whole file).
function configSecretsShown(filePath, directory, isShown = () => true) {
  const file = configFileOf(filePath, directory);
  const config = file ? readConfig(file) : null;
  const shown = config ? config.secrets.filter(secret => isShown(secret, config)) : [];
  if (shown.length === 0) return null;
  const lines = [...new Set(shown.map(secret => secret.firstLine))];
  return `${path.basename(file)} holds a secret value on line ${lines.slice(0, 5).join(', ')}${lines.length > 5 ? ', ...' : ''}`;
}

// isShown for a read of `count` lines from `first` on (both from 1; one line more, as some tools count from 0).
const linesShown = (first, count) => secret => secret.lastLine >= first && secret.firstLine <= first + count;

// isShown for a search: a line that holds the secret, or one within `context` lines of it, matches one of the patterns
// (letter case ignored, the stricter side; a pattern JavaScript cannot read may match any line).
function matchesShown(patterns, context = 0) {
  let expressions;
  try {
    expressions = patterns.map(pattern => new RegExp(pattern.replace(/^\(\?[a-z]+\)/, ''), 'i'));
  } catch {
    return () => true;
  }
  return (secret, { lines }) => lines.slice(Math.max(0, secret.firstLine - 1 - context), secret.lastLine + context)
    .some(line => expressions.some(expression => expression.test(line)));
}

// isShown for a query of single keys (a jq filter, a PowerShell member, code): the last key each of its key paths names
// (.env.CI: CI) decides. A path that ends at a key on the way to the secret (.env, .env.TOKEN) shows it; so does a query
// that names no key, or the whole file beside one (., .model). A bare word is a key only when the file has it; in a jq
// filter (`filter`) .name is one the file may lack.
function keysShown(query, filter = false) {
  const asksNamesOnly = /(?:^|[|\s])(?:keys|keys_unsorted|length)(?:\[\])?\s*$/.test(query);
  const wholeBesideKey = /(?:^\s*|,\s*)\.\s*(?:,|$)/.test(query);
  const keyPaths = query.split(/[\s,|;(){}]+/).map(part => [...part.matchAll(/(\.|\[?["'])?([\w-]+)/g)]);
  return (secret, { names }) => {
    if (asksNamesOnly) return false;
    const lastKeys = keyPaths.map(parts => parts.filter(([, mark, name]) => names.has(name) || (filter && mark)).pop())
      .filter(Boolean).map(([, , name]) => name);
    return wholeBesideKey || lastKeys.length === 0 || lastKeys.some(key => secret.keys.includes(key));
  };
}

module.exports = { SECRET_HINT, configFileOf, configSecretsShown, globMatches, isSecretPath, keysShown, linesShown, matchesShown,
  mayNameSecret, secretHint };
