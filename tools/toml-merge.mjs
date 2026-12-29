// Codex config.toml: the keys this repo sets live in one managed block between two comment lines,
//   # >>> tailor-agents ...      (start marker)
//   # owned: [["agents","searcher"], ...]   (the tables the block holds, as key paths)
//   # repo-keys: {"[\"agents\",\"searcher\"]": {"[\"description\"]": "<hash>", ...}, ...}   (the key ids the repo wrote per
//       table, for an inline table one id per key inside it: ["set","CI"]; the hash of each written value tells a value
//       the PC changed from one an update of the repo changes; an older block has a list of key ids without hashes)
//   ...tables...
//   # <<< tailor-agents          (end marker)
// and everything outside the markers is the PC's own and stays byte for byte. Zero dependencies: a TOML 1.1 parser
// (validation, data and statement positions) is part of this file. Usage (JSON result on stdout and exit 0; wrong
// arguments exit 2; a file that cannot be read, or one export cannot use, exits 1 with one line: { error } on stdout
// from export, plain text on stderr from the others; a missing config.toml counts as empty, a missing template is an error, and a live file that is not UTF-8 is
// refused):
//   node tools/toml-merge.mjs merge <live config.toml> <block template> [--omit <table key>]...
//       -> { state: created|merged|unchanged|refused, text, notes[], kept[] }; the file is not written
//   node tools/toml-merge.mjs export <live config.toml> <repo template> <spec.json>
//       -> { text, secretPaths[], differingKeys[], notes[] }: the repo template with the live managed block's tables
//          (sync.ps1)
//   node tools/toml-merge.mjs remove <live config.toml> [<block template>] [--remove-changed] [--keep <root>]...
//       -> { state: removed|unchanged|refused, text, notes[], kept[] }: the managed block taken out (uninstall.ps1);
//          with the template, repo values the PC changed stay and are named in kept, unless --remove-changed; the
//          repo tables under a --keep root (mcp_servers) stay whole as the PC's own
//   node tools/toml-merge.mjs check <file>   -> { valid, error? }
// merge: a missing or empty file gets the block alone; a file without markers gets the block before its first table
// (TOML keys above any table belong to the root table, so the block never goes above them); a file with markers gets
// its block replaced. Tables inside the old markers that the old owned list does not name (Codex appends the tables it
// writes, such as [hooks.state."..."] or [projects."..."], at the end of the file, which can be inside the markers)
// are moved below the end marker, never dropped. A table the PC defines itself is left as it is and the block's copy
// of it is dropped (named in kept). A repo table that leaves the block leaves the PC's own keys below it; a repo agent
// or MCP server goes with its sub-tables, because Codex rejects a config.toml with a server that has no command or url.
// The result is parsed again and must hold exactly the PC's data plus the block's; any doubt refuses and leaves the file
// alone. A BOM and CRLF line endings are kept.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { isMainModule } from './main-module.mjs';

export const START_MARKER = '# >>> tailor-agents';
export const END_MARKER = '# <<< tailor-agents';
// the marker name before the repo was renamed from OptimizeAgentsForPc (2026-12-20), at the start of a line
const FORMER_MARKER_LINE = /^# (>>>|<<<) optimize-agents(?=$|[\s:(])/gm;
export const OWNED_PREFIX = '# owned: ';
const REPO_KEYS_PREFIX = '# repo-keys: ';
const START_LINE = `${START_MARKER}: written by install.ps1 (TailorAgents), which rewrites everything up to the end marker; put your own root keys above this line and your own tables below the end marker; a list in here goes back to the repo's, and a whole table of your own outside wins over the one in here`;
// Ends the start line when merge put a blank line above the block (the PC's text had none there), so remove takes that
// blank line out again and gives back the PC's text as it was.
const ADDED_BLANK_NOTE = ' (and the blank line above)';
const BOM = '﻿';
const HASH_LENGTH = 12;
const USAGE_EXIT_CODE = 2;
const FAILED_EXIT_CODE = 1;
// the template's path in the repo: the live file is called config.toml too, so a message about the template names it
const REPO_TEMPLATE = 'clients/codex/files/config.toml';

export class TomlError extends Error {
  constructor(message, line, column) {
    super(`line ${line}, column ${column}: ${message}`);
    this.line = line;
    this.column = column;
  }
}

// A TOML date, time or date-time, kept as its text.
export class TomlDateTime {
  constructor(text) {
    this.text = text;
  }
}

// --- parser

// table kinds: implicit (named on the way to a [header]), explicit ([header]), dotted (by a dotted key), inline ({ }),
// inline-dotted (by a dotted key inside { }, so a dotted key never extends a { } value written whole)
const TABLE_KINDS = new WeakMap();
// arrays of tables ([[header]]); every other array is static
const TABLE_ARRAYS = new WeakSet();

const isTable = value => value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof TomlDateTime);
const hasKey = (table, key) => Object.prototype.hasOwnProperty.call(table, key);
const BARE_KEY_CHARACTER = /[A-Za-z0-9_-]/;
const VALUE_TOKEN = /[0-9A-Za-z_:.+-]+/y;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:[Zz]|[+-](\d{2}):(\d{2}))?)?$/;
const LOCAL_TIME = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const DECIMAL_INTEGER = /^[+-]?(?:0|[1-9](?:_?\d)*)$/;
const PREFIXED_INTEGERS = [[/^0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*$/, 16], [/^0o[0-7](?:_?[0-7])*$/, 8], [/^0b[01](?:_?[01])*$/, 2]];
const FLOAT = /^[+-]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][+-]?\d(?:_?\d)*)?$/;
const SPECIAL_FLOAT = /^[+-]?(?:inf|nan)$/;
const ESCAPES = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', e: '\x1b', '"': '"', '\\': '\\' };
const CODE_POINT_ESCAPES = { x: 2, u: 4, U: 8 };
const MAX_CODE_POINT = 0x10ffff;
const SURROGATES = [0xd800, 0xdfff];
const MAX_QUOTE_RUN = 5;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const FEBRUARY = 2;

const isLeapYear = year => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const daysInMonth = (year, month) => (month === FEBRUARY && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1]);

function newTable(kind) {
  const table = Object.create(null);
  TABLE_KINDS.set(table, kind);
  return table;
}

// Control characters TOML allows nowhere outside multi-line strings (tab is allowed).
const isControl = character => {
  const code = character.charCodeAt(0);
  return (code < 0x20 && character !== '\t') || code === 0x7f;
};

class Parser {
  constructor(text) {
    this.text = text;
    this.pos = 0;
    this.root = newTable('explicit');
    this.statements = [];
    // every comment, also behind a value and inside an array: { text, start, end }
    this.comments = [];
  }

  fail(message, at = this.pos) {
    const before = this.text.slice(0, at);
    const line = before.split('\n').length;
    const column = at - before.lastIndexOf('\n');
    throw new TomlError(message, line, column);
  }

  peek(offset = 0) {
    return this.text[this.pos + offset];
  }

  startsWith(text) {
    return this.text.startsWith(text, this.pos);
  }

  expect(text) {
    if (!this.startsWith(text)) this.fail(`expected ${JSON.stringify(text)}`);
    this.pos += text.length;
  }

  skipSpaces() {
    while (this.peek() === ' ' || this.peek() === '\t') this.pos++;
  }

  // A newline (LF or CRLF) at pos: its length, else 0.
  newlineLength() {
    if (this.peek() === '\n') return 1;
    if (this.peek() === '\r' && this.peek(1) === '\n') return 2;
    return 0;
  }

  skipComment() {
    const start = this.pos;
    this.pos++;
    while (this.pos < this.text.length && this.newlineLength() === 0) {
      if (isControl(this.peek())) this.fail('control character in a comment');
      this.pos++;
    }
    this.comments.push({ text: this.text.slice(start, this.pos).trimEnd(), start, end: this.pos });
  }

  // After a key/value pair or a header: spaces, an optional comment, then a newline or the end.
  endLine() {
    this.skipSpaces();
    if (this.peek() === '#') this.skipComment();
    if (this.pos >= this.text.length) return;
    const length = this.newlineLength();
    if (length === 0) this.fail('expected the end of the line');
    this.pos += length;
  }

  // Spaces, newlines and comments (inside arrays and inline tables).
  skipBlank() {
    for (;;) {
      this.skipSpaces();
      if (this.peek() === '#') { this.skipComment(); continue; }
      const length = this.newlineLength();
      if (length === 0) return;
      this.pos += length;
    }
  }

  parse() {
    let current = this.root;
    let currentKey = [];
    while (this.pos < this.text.length) {
      const start = this.pos;
      this.skipSpaces();
      if (this.pos >= this.text.length) break;
      const newline = this.newlineLength();
      if (newline > 0) { this.pos += newline; continue; }
      if (this.peek() === '\r') this.fail('carriage return without a line feed');
      if (this.peek() === '#') {
        const commentStart = this.pos;
        this.skipComment();
        const text = this.text.slice(commentStart, this.pos);
        this.endLine();
        this.statements.push({ kind: 'comment', text, start, end: this.pos });
        continue;
      }
      if (this.peek() === '[') {
        const headerStart = this.pos;
        const isArray = this.peek(1) === '[';
        this.pos += isArray ? 2 : 1;
        this.skipSpaces();
        const key = this.parseKey();
        this.expect(isArray ? ']]' : ']');
        this.endLine();
        current = isArray ? this.defineTableArrayItem(key, headerStart) : this.defineTable(key, headerStart);
        currentKey = key;
        this.statements.push({ kind: isArray ? 'tableArray' : 'table', key, start, end: this.pos });
        continue;
      }
      const key = this.parseKey();
      this.expect('=');
      this.skipSpaces();
      const value = this.parseValue();
      this.assign(current, key, value, 'dotted', start);
      this.endLine();
      this.statements.push({ kind: 'pair', key, table: currentKey, start, end: this.pos });
    }
    return { data: this.root, statements: this.statements, comments: this.comments };
  }

  parseKey() {
    const segments = [];
    for (;;) {
      this.skipSpaces();
      const character = this.peek();
      if (character === '"') segments.push(this.parseBasicString());
      else if (character === "'") segments.push(this.parseLiteralString());
      else {
        const start = this.pos;
        while (this.pos < this.text.length && BARE_KEY_CHARACTER.test(this.peek())) this.pos++;
        if (this.pos === start) this.fail('expected a key');
        segments.push(this.text.slice(start, this.pos));
      }
      this.skipSpaces();
      if (this.peek() !== '.') return segments;
      this.pos++;
    }
  }

  // The table one step down a [header]'s path: created as implicit when missing, the last item of an array of tables.
  descendForHeader(table, key, at) {
    if (!hasKey(table, key)) {
      const created = newTable('implicit');
      table[key] = created;
      return created;
    }
    const existing = table[key];
    if (Array.isArray(existing)) {
      if (!TABLE_ARRAYS.has(existing)) this.fail(`${key} is an array, not a table`, at);
      return existing[existing.length - 1];
    }
    if (!isTable(existing)) this.fail(`${key} is a value, not a table`, at);
    if (TABLE_KINDS.get(existing) === 'inline') this.fail(`${key} is an inline table and cannot be extended`, at);
    return existing;
  }

  // at: where the header starts, so an error names its line and not the one after it
  defineTable(keys, at) {
    let table = this.root;
    for (const key of keys.slice(0, -1)) table = this.descendForHeader(table, key, at);
    const last = keys[keys.length - 1];
    if (!hasKey(table, last)) {
      const created = newTable('explicit');
      table[last] = created;
      return created;
    }
    const existing = table[last];
    if (isTable(existing) && TABLE_KINDS.get(existing) === 'implicit') {
      TABLE_KINDS.set(existing, 'explicit');
      return existing;
    }
    return this.fail(`table [${keys.join('.')}] is defined more than once`, at);
  }

  defineTableArrayItem(keys, at) {
    let table = this.root;
    for (const key of keys.slice(0, -1)) table = this.descendForHeader(table, key, at);
    const last = keys[keys.length - 1];
    const item = newTable('explicit');
    if (!hasKey(table, last)) {
      const list = [item];
      TABLE_ARRAYS.add(list);
      table[last] = list;
      return item;
    }
    const existing = table[last];
    if (!Array.isArray(existing) || !TABLE_ARRAYS.has(existing)) this.fail(`[[${keys.join('.')}]] names something that is not an array of tables`, at);
    existing.push(item);
    return item;
  }

  // key = value into a table; the tables a dotted key passes are created with the given kind.
  assign(table, keys, value, dottedKind, at) {
    let current = table;
    for (const key of keys.slice(0, -1)) {
      if (!hasKey(current, key)) {
        const created = newTable(dottedKind);
        current[key] = created;
        current = created;
        continue;
      }
      const existing = current[key];
      if (!isTable(existing) || TABLE_KINDS.get(existing) !== dottedKind) this.fail(`a dotted key cannot add to ${key}: it is defined elsewhere`, at);
      current = existing;
    }
    const last = keys[keys.length - 1];
    if (hasKey(current, last)) this.fail(`key ${keys.join('.')} is defined more than once`, at);
    current[last] = value;
  }

  parseValue() {
    const character = this.peek();
    if (character === '"') return this.startsWith('"""') ? this.parseMultilineString('"""') : this.parseBasicString();
    if (character === "'") return this.startsWith("'''") ? this.parseMultilineString("'''") : this.parseLiteralString();
    if (character === '[') return this.parseArray();
    if (character === '{') return this.parseInlineTable();
    if (this.startsWith('true') && !BARE_KEY_CHARACTER.test(this.peek(4) || '')) { this.pos += 4; return true; }
    if (this.startsWith('false') && !BARE_KEY_CHARACTER.test(this.peek(5) || '')) { this.pos += 5; return false; }
    return this.parseScalar();
  }

  // Numbers, dates and times: one token (a date and a time may be joined by one space).
  parseScalar() {
    const start = this.pos;
    VALUE_TOKEN.lastIndex = this.pos;
    const match = VALUE_TOKEN.exec(this.text);
    if (!match) this.fail('expected a value');
    let token = match[0];
    this.pos += token.length;
    if (DATE_ONLY.test(token) && this.peek() === ' ' && /\d{2}:/.test(this.text.slice(this.pos + 1, this.pos + 4))) {
      VALUE_TOKEN.lastIndex = this.pos + 1;
      const time = VALUE_TOKEN.exec(this.text);
      token = `${token} ${time[0]}`;
      this.pos += 1 + time[0].length;
    }
    if (DECIMAL_INTEGER.test(token)) return BigInt(token.replace(/_/g, ''));
    for (const [pattern, radix] of PREFIXED_INTEGERS) {
      if (pattern.test(token)) return BigInt(`0${'xob'[[16, 8, 2].indexOf(radix)]}${token.slice(2).replace(/_/g, '')}`);
    }
    if (SPECIAL_FLOAT.test(token)) return token.endsWith('nan') ? NaN : (token.startsWith('-') ? -Infinity : Infinity);
    if (FLOAT.test(token)) return Number(token.replace(/_/g, ''));
    if (this.isDateTime(token)) return new TomlDateTime(token);
    // the text itself stays out of the message: it can be a secret without its quotes
    return this.fail('not a TOML value (a text needs quotes)', start);
  }

  isDateTime(token) {
    const date = DATE_TIME.exec(token);
    if (date) {
      const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] = date.map(Number);
      const timeOk = date[4] === undefined || (hour < 24 && minute < 60 && (date[6] === undefined || second <= 60));
      const offsetOk = date[7] === undefined || (offsetHour < 24 && offsetMinute < 60);
      const monthOk = month >= 1 && month <= 12;
      return monthOk && day >= 1 && day <= daysInMonth(year, month) && timeOk && offsetOk;
    }
    const time = LOCAL_TIME.exec(token);
    return Boolean(time) && Number(time[1]) < 24 && Number(time[2]) < 60 && Number(time[3] ?? 0) <= 60;
  }

  parseEscape() {
    const at = this.pos;
    const character = this.peek(1);
    if (character in ESCAPES) { this.pos += 2; return ESCAPES[character]; }
    const length = CODE_POINT_ESCAPES[character];
    if (length === undefined) this.fail(`invalid escape \\${character}`, at);
    const digits = this.text.slice(this.pos + 2, this.pos + 2 + length);
    if (!/^[0-9A-Fa-f]+$/.test(digits) || digits.length !== length) this.fail('invalid unicode escape', at);
    const codePoint = parseInt(digits, 16);
    if (codePoint > MAX_CODE_POINT || (codePoint >= SURROGATES[0] && codePoint <= SURROGATES[1])) this.fail('escape is not a unicode scalar value', at);
    this.pos += 2 + length;
    return String.fromCodePoint(codePoint);
  }

  parseBasicString() {
    const start = this.pos;
    this.pos++;
    let value = '';
    for (;;) {
      const character = this.peek();
      if (character === undefined || character === '\n' || character === '\r') this.fail('unterminated string', start);
      if (character === '"') { this.pos++; return value; }
      if (character === '\\') { value += this.parseEscape(); continue; }
      if (isControl(character)) this.fail('control character in a string');
      value += character;
      this.pos++;
    }
  }

  parseLiteralString() {
    const start = this.pos;
    this.pos++;
    const close = this.text.indexOf("'", this.pos);
    const lineEnd = this.text.slice(this.pos).search(/[\r\n]/);
    if (close === -1 || (lineEnd !== -1 && this.pos + lineEnd < close)) this.fail('unterminated string', start);
    const value = this.text.slice(this.pos, close);
    if ([...value].some(isControl)) this.fail('control character in a string');
    this.pos = close + 1;
    return value;
  }

  // """...""" (escapes, line-ending backslash) or '''...''' (raw); a newline right after the opening is dropped.
  parseMultilineString(delimiter) {
    const start = this.pos;
    const isBasic = delimiter === '"""';
    const quote = delimiter[0];
    this.pos += 3;
    this.pos += this.newlineLength();
    let value = '';
    for (;;) {
      if (this.pos >= this.text.length) this.fail('unterminated multi-line string', start);
      if (this.startsWith(delimiter)) {
        let run = 0;
        while (this.peek(run) === quote) run++;
        if (run > MAX_QUOTE_RUN) this.fail('too many quotes at the end of a multi-line string');
        value += quote.repeat(run - 3);
        this.pos += run;
        return value;
      }
      const newline = this.newlineLength();
      if (newline > 0) { value += '\n'; this.pos += newline; continue; }
      const character = this.peek();
      if (isBasic && character === '\\') {
        if (this.skipLineEndingBackslash()) continue;
        value += this.parseEscape();
        continue;
      }
      if (isControl(character)) this.fail('control character in a string');
      value += character;
      this.pos++;
    }
  }

  // A backslash followed only by spaces up to the end of the line: it and every following space and newline go.
  skipLineEndingBackslash() {
    let probe = this.pos + 1;
    while (this.text[probe] === ' ' || this.text[probe] === '\t') probe++;
    const isNewline = this.text[probe] === '\n' || (this.text[probe] === '\r' && this.text[probe + 1] === '\n');
    if (!isNewline) return false;
    this.pos = probe;
    for (;;) {
      this.skipSpaces();
      const length = this.newlineLength();
      if (length === 0) return true;
      this.pos += length;
    }
  }

  parseArray() {
    this.pos++;
    const list = [];
    for (;;) {
      this.skipBlank();
      if (this.peek() === ']') { this.pos++; return list; }
      list.push(this.parseValue());
      this.skipBlank();
      if (this.peek() === ',') { this.pos++; continue; }
      if (this.peek() === ']') { this.pos++; return list; }
      this.fail('expected , or ] in an array');
    }
  }

  parseInlineTable() {
    this.pos++;
    const table = newTable('inline');
    for (;;) {
      this.skipBlank();
      if (this.peek() === '}') { this.pos++; return table; }
      const at = this.pos;
      const key = this.parseKey();
      this.expect('=');
      this.skipSpaces();
      this.assign(table, key, this.parseValue(), 'inline-dotted', at);
      this.skipBlank();
      if (this.peek() === ',') { this.pos++; continue; }
      if (this.peek() !== '}') this.fail('expected , or } in an inline table');
    }
  }
}

// The parsed data and the top-level statements ({ kind: comment|table|tableArray|pair, key, start, end }, offsets of
// whole lines) of a TOML text, and its comments; throws TomlError.
export function parseToml(text) {
  return new Parser(text).parse();
}

// "a.\"b c\"" -> ["a", "b c"]
export function parseDottedKey(text) {
  const parser = new Parser(text);
  const key = parser.parseKey();
  if (parser.pos !== text.length) parser.fail('not a single key');
  return key;
}

// --- managed block

class Refusal extends Error {}
// A file the command line names that cannot be read (locked, no access, a folder).
class ReadError extends Error {}
class EncodingError extends ReadError {}

// what merge and remove answer for a config.toml they must not write back
const notUtf8 = () => ({ state: 'refused', text: '', notes: ['config.toml was left alone: it is not UTF-8'], kept: [] });

const keyId = key => JSON.stringify(key);
const startsWithKey = (key, prefix) => prefix.length <= key.length && prefix.every((segment, index) => key[index] === segment);

// The text cut into sections: the part before the first header (header null) and each header with everything up to
// the next header.
function sections(text, statements, from = 0, to = text.length) {
  const inside = statements.filter(statement => statement.start >= from && statement.end <= to);
  const headers = inside.filter(statement => statement.kind === 'table' || statement.kind === 'tableArray');
  const result = [];
  const firstHeader = headers.length > 0 ? headers[0].start : to;
  result.push({ key: null, kind: null, text: text.slice(from, firstHeader), statements: inside.filter(statement => statement.end <= firstHeader) });
  headers.forEach((header, index) => {
    const end = index + 1 < headers.length ? headers[index + 1].start : to;
    result.push({ key: header.key, kind: header.kind, text: text.slice(header.start, end), statements: inside.filter(statement => statement.start >= header.start && statement.end <= end) });
  });
  return result;
}

// The managed block of a parsed text: { start, end, bodyStart, bodyEnd, owned } or null without markers.
function findBlock(statements) {
  const comments = statements.filter(statement => statement.kind === 'comment');
  const starts = comments.filter(comment => comment.text.startsWith(START_MARKER));
  const ends = comments.filter(comment => comment.text.startsWith(END_MARKER));
  if (starts.length === 0 && ends.length === 0) return null;
  const ownedLine = starts.length === 1 ? comments.find(comment => comment.start === starts[0].end && comment.text.startsWith(OWNED_PREFIX)) : undefined;
  const endMissing = ends.length === 0 && ownedLine !== undefined;
  if (!endMissing && (starts.length !== 1 || ends.length !== 1 || ends[0].start < starts[0].end)) {
    let missing = '';
    if (starts.length === 0) missing = `: the line "${START_MARKER}" is missing, add it right above the "${OWNED_PREFIX.trim()}" line`;
    else if (ends.length === 0) missing = `: the line "${END_MARKER}" is missing, add it below the block's last table`;
    throw new Refusal(`its "${START_MARKER}" and "${END_MARKER}" lines are not one pair in that order${missing}`);
  }
  let owned;
  try {
    owned = JSON.parse(ownedLine.text.slice(OWNED_PREFIX.length));
    if (!Array.isArray(owned) || !owned.every(key => Array.isArray(key) && key.every(segment => typeof segment === 'string'))) throw new Error('not a list of keys');
  } catch {
    throw new Refusal(`the "${OWNED_PREFIX.trim()}" line right after "${START_MARKER}" is missing or unreadable`);
  }
  // the repo's key names per table (an older block has no such line: every extra key then counts as the PC's)
  const repoKeysLine = comments.find(comment => comment.start === ownedLine.end && comment.text.startsWith(REPO_KEYS_PREFIX));
  const repoKeys = repoKeysLine ? readRepoKeys(repoKeysLine.text) : new Map();
  const addedBlank = starts[0].text.endsWith(ADDED_BLANK_NOTE);
  const bodyStart = (repoKeysLine || ownedLine).end;
  const bodyEnd = endMissing ? endOfLastOwnedTable(statements, bodyStart, owned) : ends[0].start;
  return { start: starts[0].start, end: endMissing ? bodyEnd : ends[0].end, bodyStart, bodyEnd, owned, repoKeys, addedBlank, endMissing };
}

// The repo-keys line as a map: table id -> (key id -> hash of the value the repo wrote, null from an older block's list).
function readRepoKeys(line) {
  try {
    const repoKeys = JSON.parse(line.slice(REPO_KEYS_PREFIX.length));
    if (!isTable(repoKeys)) throw new Error('not a map');
    return new Map(Object.entries(repoKeys).map(([tableId, keys]) => [tableId, readTableKeys(keys)]));
  } catch {
    throw new Refusal(`the "${REPO_KEYS_PREFIX.trim()}" line after "${OWNED_PREFIX.trim()}" is unreadable`);
  }
}

function readTableKeys(keys) {
  const entries = Array.isArray(keys) ? keys.map(id => [id, null]) : Object.entries(keys);
  if (!entries.every(([id, hash]) => typeof id === 'string' && (hash === null || typeof hash === 'string'))) throw new Error('not a map of keys');
  return new Map(entries);
}

// Where a block without its end marker ends (Codex removes the marker with the table below it, whose comment it is for
// Codex): after the last key of the last table the block owns, so the comments above the PC's next table stay the PC's.
function endOfLastOwnedTable(statements, bodyStart, owned) {
  const ownedIds = new Set(owned.map(keyId));
  let end = bodyStart;
  let inOwnedTable = false;
  for (const statement of statements.filter(candidate => candidate.start >= bodyStart && candidate.kind !== 'comment')) {
    if (statement.kind !== 'pair') inOwnedTable = ownedIds.has(keyId(statement.key));
    if (inOwnedTable) end = statement.end;
  }
  return end;
}

// The keys right after the end marker: TOML gives them to the last table above it, whatever they were meant for.
function keysAfterBlock(statements, block) {
  const after = statements.filter(statement => statement.start >= block.end && statement.kind !== 'comment');
  const firstHeader = after.findIndex(statement => statement.kind !== 'pair');
  return (firstHeader === -1 ? after : after.slice(0, firstHeader)).filter(pair => pair.table.length > 0);
}

// The value at a key path of parsed data, through inline tables too; undefined when there is none.
function valueAt(table, path) {
  let node = table;
  for (const segment of path) {
    if (!isTable(node) || !hasKey(node, segment)) return undefined;
    node = node[segment];
  }
  return node;
}

// A value at a key path of parsed data for a [header]: { found, value, blocked } (blocked: a non-table or an inline table, which no
// header may extend, sits on the way).
function lookUp(data, key) {
  let node = data;
  for (const segment of key) {
    if (Array.isArray(node) && TABLE_ARRAYS.has(node)) node = node[node.length - 1];
    if (!isTable(node) || TABLE_KINDS.get(node) === 'inline') return { found: false, blocked: true };
    if (!hasKey(node, segment)) return { found: false, blocked: false };
    node = node[segment];
  }
  return { found: true, value: node, blocked: false };
}

// The PC's data plus the block's tables, as a fresh tree (for the re-parse comparison).
function mergeData(base, addition) {
  const merged = Object.create(null);
  for (const key of Object.keys(base)) merged[key] = base[key];
  for (const key of Object.keys(addition)) {
    merged[key] = isTable(merged[key]) && isTable(addition[key]) ? mergeData(merged[key], addition[key]) : addition[key];
  }
  return merged;
}

const ensureNewline = text => (text === '' || text.endsWith('\n') ? text : `${text}\n`);

function blockText(blockSections, addedBlank = false) {
  const owned = blockSections.map(section => section.key);
  const body = ensureNewline(blockSections.map(section => section.text).join('')).replace(/\n+$/, '\n');
  // the keys the repo wrote per table, so a later install can tell a key the repo dropped from one the PC added
  const repoKeys = Object.fromEntries(blockSections.map(section => [keyId(section.key), Object.fromEntries(section.repoKeys || repoKeysOf(section))]));
  return `${START_LINE}${addedBlank ? ADDED_BLANK_NOTE : ''}\n${OWNED_PREFIX}${JSON.stringify(owned)}\n${REPO_KEYS_PREFIX}${JSON.stringify(repoKeys)}\n${body}${END_MARKER}\n`;
}

// Where a new block goes in a file without markers: before the first header and the comment lines right above it.
function insertionPoint(statements, textLength) {
  const index = statements.findIndex(statement => statement.kind === 'table' || statement.kind === 'tableArray');
  if (index === -1) return textLength;
  let point = statements[index].start;
  for (let previous = index - 1; previous >= 0; previous--) {
    const statement = statements[previous];
    if (statement.kind !== 'comment' || statement.end !== point) break;
    point = statement.start;
  }
  return point;
}

// The repo template parsed (merge and remove get a copy install.ps1 filled in, with the same lines).
function parseTemplate(template) {
  try {
    return parseToml(template);
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    throw new Refusal(`the repo's ${REPO_TEMPLATE} is not valid TOML (${error.message})`);
  }
}

// The block template's tables, without the omitted ones (and their sub-tables); refuses keys outside a table.
function templateSections(blockTemplate, omit) {
  const parsed = parseTemplate(blockTemplate);
  const [preamble, ...tables] = sections(blockTemplate, parsed.statements);
  if (preamble.statements.some(statement => statement.kind === 'pair')) throw new Refusal('the block template has keys outside a table');
  if (tables.some(section => section.kind !== 'table')) throw new Refusal('the block template may hold only [tables]');
  return tables.filter(section => !omit.some(prefix => startsWithKey(section.key, prefix)));
}

function detectLayout(rawText) {
  const hasBom = rawText.startsWith(BOM);
  const text = hasBom ? rawText.slice(1) : rawText;
  const crlfCount = (text.match(/\r\n/g) || []).length;
  const lfCount = (text.match(/\n/g) || []).length - crlfCount;
  return { hasBom, crlf: crlfCount > lfCount, raw: text, text: withCurrentMarkers(text.replace(/\r\n/g, '\n')) };
}

// A block written before the repo was renamed (2026-12-20) has the former marker lines: they count as the managed
// block's, and a merge writes them with the current name (raw keeps them, so the file reads as changed). Only comment
// lines count: the same words inside a multi-line string are the PC's text.
function withCurrentMarkers(text) {
  if (text.search(FORMER_MARKER_LINE) === -1) return text;
  let statements;
  try {
    statements = parseToml(text).statements;
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    // the caller parses it again and names the mistake
    return text;
  }
  let result = text;
  for (const comment of statements.filter(statement => statement.kind === 'comment').reverse()) {
    const line = text.slice(comment.start, comment.end).replace(FORMER_MARKER_LINE, (match, arrows) => (arrows === '>>>' ? START_MARKER : END_MARKER));
    result = result.slice(0, comment.start) + line + result.slice(comment.end);
  }
  return result;
}

const restoreLayout = (text, layout) => `${layout.hasBom ? BOM : ''}${layout.crlf ? text.replace(/\n/g, '\r\n') : text}`;

// The lines of a text with their endings ('\r\n', '\n', or '' for a last line without one).
const linesOf = text => (text.match(/[^\n]*\n|[^\n]+$/g) || []).map(line => {
  if (line.endsWith('\r\n')) return { text: line.slice(0, -2), ending: '\r\n' };
  if (line.endsWith('\n')) return { text: line.slice(0, -1), ending: '\n' };
  return { text: line, ending: '' };
});

// For each result line the index of the same original line, in order (a longest common subsequence); -1 for a new line.
// The unchanged lines before and after the block match one to one, so only the part between them is compared in full
// (a table of every line pair would cost seconds and hundreds of MB on a config with thousands of trust entries).
function matchLines(resultLines, originalLines) {
  const matches = new Array(resultLines.length).fill(-1);
  let prefix = 0;
  while (prefix < resultLines.length && prefix < originalLines.length && resultLines[prefix] === originalLines[prefix]) {
    matches[prefix] = prefix;
    prefix++;
  }
  let suffix = 0;
  while (suffix < resultLines.length - prefix && suffix < originalLines.length - prefix
    && resultLines[resultLines.length - 1 - suffix] === originalLines[originalLines.length - 1 - suffix]) {
    matches[resultLines.length - 1 - suffix] = originalLines.length - 1 - suffix;
    suffix++;
  }
  const middleResult = resultLines.slice(prefix, resultLines.length - suffix);
  const middleOriginal = originalLines.slice(prefix, originalLines.length - suffix);
  const lengths = Array.from({ length: middleResult.length + 1 }, () => new Uint32Array(middleOriginal.length + 1));
  for (let row = middleResult.length - 1; row >= 0; row--) {
    for (let column = middleOriginal.length - 1; column >= 0; column--) {
      lengths[row][column] = middleResult[row] === middleOriginal[column]
        ? lengths[row + 1][column + 1] + 1
        : Math.max(lengths[row + 1][column], lengths[row][column + 1]);
    }
  }
  for (let row = 0, column = 0; row < middleResult.length && column < middleOriginal.length;) {
    if (middleResult[row] === middleOriginal[column]) matches[prefix + row++] = prefix + column++;
    else if (lengths[row + 1][column] >= lengths[row][column + 1]) row++;
    else column++;
  }
  return matches;
}

// The merged LF text with the PC's line endings: a line outside the managed block that the PC's file had keeps its own
// ending (a file with mixed endings stays mixed); the block's lines and new lines get the ending most lines use.
function restoreLineEndings(text, layout) {
  const majority = layout.crlf ? '\r\n' : '\n';
  const original = linesOf(layout.raw);
  const result = linesOf(text);
  // a file with one kind of line ending gives every line that ending: no line needs matching
  const originalEndings = new Set(original.filter(line => line.ending !== '').map(line => line.ending));
  if (originalEndings.size <= 1) return `${layout.hasBom ? BOM : ''}${result.map(line => (line.ending === '' ? line.text : line.text + majority)).join('')}`;
  const matches = matchLines(result.map(line => line.text), original.map(line => line.text));
  // the block by its place in the parsed text: marker words inside a multi-line string are the PC's text
  const block = findBlock(parseToml(text).statements);
  let position = 0;
  const restored = result.map((line, index) => {
    const inBlock = block !== null && position >= block.start && position < block.end;
    position += line.text.length + line.ending.length;
    const originalLine = matches[index] === -1 ? null : original[matches[index]];
    const keepsOwn = !inBlock && originalLine !== null && originalLine.ending !== '';
    if (line.ending === '') return line.text;
    return line.text + (keepsOwn ? originalLine.ending : majority);
  });
  return `${layout.hasBom ? BOM : ''}${restored.join('')}`;
}

const pairsOf = section => section.statements.filter(statement => statement.kind === 'pair');
const tableOf = section => lookUp(parseToml(section.text).data, section.key).value;
const isFilledTable = value => isTable(value) && Object.keys(value).length > 0;
// The paths of the plain values and lists below a value: an inline table counts per key inside it.
const leafPaths = (value, path) => (isFilledTable(value) ? Object.keys(value).flatMap(key => leafPaths(value[key], [...path, key])) : [path]);

// A short fingerprint of a value the repo wrote, however the file spells it.
const valueHash = value => createHash('sha256').update(valueText(value)).digest('hex').slice(0, HASH_LENGTH);

// The ids of the keys a repo section sets, per key inside an inline table too, each with its value's hash. Key ids, not
// dotted names: a quoted "a.b" and a dotted a.b are different keys.
function repoKeysOf(section) {
  const table = tableOf(section);
  const paths = pairsOf(section).flatMap(pair => leafPaths(valueAt(table, pair.key), pair.key));
  return new Map(paths.map(path => [keyId(path), valueHash(valueAt(table, path))]));
}

// The keys the repo wrote into a live block table: its repo-keys entry, with the keys inside an inline table where an
// older block names only the whole table; without an entry the template's keys stand in for it, null without both. A key
// taken from the template has no hash: what the older block wrote there is not known.
function writtenKeys(entry, template) {
  if (!template) return entry ?? null;
  const templateIds = [...repoKeysOf(template).keys()];
  if (!entry) return new Map(templateIds.map(id => [id, null]));
  const inlineIds = new Set(pairsOf(template).map(pair => keyId(pair.key)).filter(id => !templateIds.includes(id) && entry.has(id)));
  if (inlineIds.size === 0) return entry;
  const inner = templateIds.filter(id => [...inlineIds].some(inlineId => startsWithKey(JSON.parse(id), JSON.parse(inlineId))));
  return new Map([...entry].filter(([id]) => !inlineIds.has(id)).concat(inner.map(id => [id, null])));
}

// Whether a live value is no longer the one the repo wrote there; without a hash (older block) every difference counts.
function isPcChange(written, path, liveValue) {
  const hash = written?.get(keyId(path));
  return !hash || hash !== valueHash(liveValue);
}

const isWrittenKey = (written, path) => path.some((segment, index) => written.has(keyId(path.slice(0, index + 1))));

// The part of a live value the repo did not write; undefined when all of it is the repo's.
function ownPart(value, path, written) {
  if (isWrittenKey(written, path)) return undefined;
  if (!isFilledTable(value)) return value;
  const own = Object.create(null);
  for (const key of Object.keys(value)) {
    const part = ownPart(value[key], [...path, key], written);
    if (part !== undefined) own[key] = part;
  }
  return isFilledTable(own) ? own : undefined;
}

// The lines of a section's statement, in the section's own text (its header is the first statement, at offset 0).
function lineOf(section, statement) {
  const sectionStart = section.statements[0].start;
  return ensureNewline(section.text.slice(statement.start - sectionStart, statement.end - sectionStart));
}

// The PC's own part of a live pair: { text (its line; written new when only some keys inside it are the PC's), names,
// isWhole }, or null when all of it is the repo's.
function ownPairOf(section, pair, value, written) {
  const own = ownPart(value, pair.key, written);
  if (own === undefined) return null;
  if (isDeepStrictEqual(own, value)) return { text: lineOf(section, pair), names: [pair.key.join('.')], isWhole: true };
  return { text: pairLine(pair.key, own), names: leafPaths(own, pair.key).map(path => path.join('.')), isWhole: false };
}

// A value as TOML text on one line.
function valueText(value) {
  if (typeof value === 'string') return stringText(value);
  if (value instanceof TomlDateTime) return value.text;
  if (Array.isArray(value)) return `[${value.map(valueText).join(', ')}]`;
  if (isTable(value)) return isFilledTable(value) ? `{ ${Object.keys(value).map(key => `${keyText([key])} = ${valueText(value[key])}`).join(', ')} }` : '{}';
  if (typeof value === 'number') return floatText(value);
  return String(value);
}

// JSON's escapes are TOML's too, but JSON leaves DEL as it is, which TOML allows only as an escape.
const stringText = text => JSON.stringify(text).replace(/\x7f/g, '\\u007f');

function floatText(value) {
  if (Number.isNaN(value)) return 'nan';
  if (!Number.isFinite(value)) return value > 0 ? 'inf' : '-inf';
  const text = String(value);
  return /[.e]/.test(text) ? text : `${text}.0`;
}

// The live section with its dotted keys below an inline table of the template (set.CI = "true" against set = { ... }) as
// that inline table: TOML reads both the same way, but one table cannot hold both.
function withInlineTables(live, template) {
  let section = live;
  const templateTable = tableOf(template);
  for (const { key } of pairsOf(template).filter(pair => isTable(valueAt(templateTable, pair.key)))) {
    const dottedPairs = pairsOf(section).filter(pair => pair.key.length > key.length && startsWithKey(pair.key, key));
    if (dottedPairs.length === 0) continue;
    const sectionStart = section.statements[0].start;
    const inlineLine = pairLine(key, valueAt(tableOf(section), key));
    let { text } = section;
    for (const pair of [...dottedPairs].reverse()) {
      text = text.slice(0, pair.start - sectionStart) + (pair === dottedPairs[0] ? inlineLine : '') + text.slice(pair.end - sectionStart);
    }
    section = { ...section, text, statements: parseToml(text).statements };
  }
  return section;
}

const keyText = key => key.map(segment => (/^[A-Za-z0-9_-]+$/.test(segment) ? segment : stringText(segment))).join('.');
const pairLine = (key, value) => `${keyText(key)} = ${valueText(value)}\n`;
// An MCP server's own `enabled` switch is the PC's (Codex's /mcp toggle writes it, and the repo ships it off).
const keepsPcValue = (tableKey, pairKey) => tableKey[0] === 'mcp_servers' && keyId(pairKey) === keyId(['enabled']);

// The repo's inline table with the keys the PC added to the live one: the repo's values win (noted when they differ), and
// a key the repo wrote earlier and dropped goes.
function mergeInlineTables(repoTable, liveTable, path, context) {
  const merged = Object.create(null);
  for (const key of Object.keys(repoTable)) merged[key] = repoTable[key];
  for (const key of Object.keys(liveTable)) {
    const keyPath = [...path, key];
    if (!hasKey(repoTable, key)) {
      const own = ownPart(liveTable[key], keyPath, context.written);
      if (own === undefined) context.note(keyPath, 'removed (no longer in the repo)');
      else merged[key] = own;
      continue;
    }
    merged[key] = mergedValue(repoTable[key], liveTable[key], keyPath, context);
  }
  return merged;
}

function mergedValue(repoValue, liveValue, path, context) {
  if (isDeepStrictEqual(repoValue, liveValue)) return repoValue;
  if (isTable(repoValue) && isTable(liveValue)) return mergeInlineTables(repoValue, liveValue, path, context);
  // a value the PC left as the repo wrote it just follows the repo's update
  if (isPcChange(context.written, path, liveValue)) context.note(path, 'reset to the repo value');
  return repoValue;
}

// The template section with the PC's edits of the old block's section of the same table: keys the template does not set
// stay, inside an inline table too, an MCP server's `enabled` stays, any other differing value goes back to the
// template's and is noted by its name only (the old value can hold a secret, and an agent may read the install's output).
function carryPcEdits(template, liveSection, notes, writtenEntry) {
  const live = withInlineTables(liveSection, template);
  const templatePairs = pairsOf(template);
  const templateTable = tableOf(template);
  const liveTable = tableOf(live);
  const context = {
    written: writtenKeys(writtenEntry, template),
    note: (path, message) => notes.push(`config.toml: ${[...template.key, ...path].join('.')} ${message}`),
  };
  const base = template.statements[0].start;
  const edits = [];
  const extraLines = [];
  for (const livePair of pairsOf(live)) {
    const liveValue = valueAt(liveTable, livePair.key);
    const match = templatePairs.find(pair => keyId(pair.key) === keyId(livePair.key));
    if (!match) {
      const own = ownPairOf(live, livePair, liveValue, context.written);
      if (!own?.isWhole) context.note(livePair.key, own ? 'keeps only your own keys (the rest is no longer in the repo)' : 'removed (no longer in the repo)');
      if (own) extraLines.push(own.text);
      continue;
    }
    const repoValue = valueAt(templateTable, match.key);
    if (isDeepStrictEqual(repoValue, liveValue)) continue;
    const merged = keepsPcValue(template.key, livePair.key) ? liveValue : mergedValue(repoValue, liveValue, match.key, context);
    if (isDeepStrictEqual(merged, repoValue)) continue;
    // a value that stays as it is keeps its spelling
    const mergedLine = isDeepStrictEqual(merged, liveValue) ? lineOf(live, livePair) : pairLine(match.key, merged);
    edits.push({ start: match.start - base, end: match.end - base, text: mergedLine });
  }
  // a server's switch the repo wrote and the PC took out: the server is on for Codex, and stays on
  const switchedOn = templatePairs.filter(pair => keepsPcValue(template.key, pair.key) && writtenEntry?.has(keyId(pair.key)) && valueAt(liveTable, pair.key) === undefined);
  for (const pair of switchedOn) edits.push({ start: pair.start - base, end: pair.end - base, text: pairLine(pair.key, true) });
  let text = template.text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  const body = ensureNewline(text).replace(/\n+$/, '\n');
  return { ...template, text: body + extraLines.join('') + ensureNewline(text).slice(body.length), repoKeys: repoKeysOf(template) };
}

// Tables under these roots are whole entries the repo defines (an agent role, an MCP server): a key or sub-table the PC
// added to one cannot work without the repo's keys, so it goes with them (noted). In any other repo table a key stays.
const ENTRY_TABLE_ROOTS = new Set(['agents', 'mcp_servers']);

// The sections of a part of the text without the sub-tables of the leaving entries (noted). The comment lines right
// above the next header belong to that header and stay.
function withoutEntryTables(partSections, leavingEntries, notes) {
  const isLeaving = section => section.key !== null && leavingEntries.some(entry => startsWithKey(section.key, entry));
  return partSections.flatMap(section => {
    if (!isLeaving(section)) return [section];
    const entry = leavingEntries.find(candidate => startsWithKey(section.key, candidate));
    notes.push(`[${section.key.join('.')}] went with the repo's [${entry.join('.')}]`);
    const comments = trailingComments(section);
    return comments === '' ? [] : [{ key: null, kind: null, text: comments, statements: [] }];
  });
}

// The comment lines at the very end of a section, right above the next header.
function trailingComments(section) {
  const endsBlank = /(^|\n)[ \t]*\n$/.test(section.text);
  if (endsBlank || section.statements.length === 0) return '';
  const { end } = section.statements.at(-1);
  let start = end;
  for (const statement of [...section.statements].reverse()) {
    if (statement.kind !== 'comment' || statement.end !== start) break;
    start = statement.start;
  }
  return start === end ? '' : section.text.slice(start - end);
}

// The block's sections with the comment lines right above a table of the PC as a part of their own, which stays with that
// table: sections() counts them to the repo table before it, which is written new.
function withPcComments(blockSections, ownedIds) {
  const isPcTable = section => section !== undefined && section.key !== null && !ownedIds.has(keyId(section.key));
  return blockSections.flatMap((section, index) => {
    const comments = !isPcTable(section) && isPcTable(blockSections[index + 1]) ? trailingComments(section) : '';
    if (comments === '') return [section];
    return [{ ...section, text: section.text.slice(0, -comments.length) }, { key: null, kind: null, text: comments, statements: [] }];
  });
}

const joinSections = list => list.map(section => section.text).join('');

// A repo entry's template section without the keys the PC wrote as tables of its own ([mcp_servers.x.env] against
// env = { ... }): TOML allows a key only once, and the entry needs its other keys.
function withoutPcTables(section, pcTable, notes) {
  const conflicting = pairsOf(section).filter(pair => hasKey(pcTable, pair.key[0]));
  let text = section.text;
  const sectionStart = section.statements[0].start;
  for (const pair of [...conflicting].reverse()) {
    notes.push(`config.toml: your own table [${[...section.key, pair.key[0]].join('.')}] stays, so the repo's ${pair.key.join('.')} is left out`);
    text = text.slice(0, pair.start - sectionStart) + text.slice(pair.end - sectionStart);
  }
  return { ...section, text, statements: parseToml(text).statements };
}

// The template's tables the block gets, next to the PC's data: { chosen, kept } (kept: the names of tables that are the
// PC's own, which the block leaves out with their sub-tables).
function chooseSections(templateTables, userData, notes) {
  const keptKeys = [];
  const chosen = templateTables.flatMap(section => {
    const lookup = lookUp(userData, section.key);
    if (!lookup.found && !lookup.blocked) return [section];
    // a table that exists only through a deeper header of the PC ([mcp_servers.x.env] alone) is not the PC's own:
    // the block's [mcp_servers.x] still defines it (a header may come before its sub-tables' headers), unless a key of
    // the block's table is already one of the PC's sub-tables ([shell_environment_policy.set] against `set = { ... }`);
    // an agent or MCP server then goes without that key, because Codex rejects one without its command or url
    const implicit = lookup.found && isTable(lookup.value) && TABLE_KINDS.get(lookup.value) === 'implicit';
    if (implicit && !pairsOf(section).some(pair => hasKey(lookup.value, pair.key[0]))) return [section];
    if (implicit && ENTRY_TABLE_ROOTS.has(section.key[0])) return [withoutPcTables(section, lookup.value, notes)];
    keptKeys.push(section.key);
    return [];
  });
  return {
    chosen: chosen.filter(section => !keptKeys.some(prefix => startsWithKey(section.key, prefix))),
    kept: keptKeys.map(key => key.join('.')),
  };
}

// What the old block's tables that are not written again leave: the PC's own keys as text (tables below the block).
function restOfLeavingTables(leaving, block, templates, notes) {
  return leaving.map(section => {
    const id = keyId(section.key);
    const written = writtenKeys(block.repoKeys.get(id), templates.get(id));
    if (!written) notes.push(`config.toml: [${section.key.join('.')}] went; its older block does not say which keys in it were yours`);
    return pcKeySection(section, written, notes);
  }).join('');
}

// The merge itself on LF text: { text, kept[], notes[] }.
function mergeText(liveText, blockTemplate, omit) {
  const notes = [];
  let parsed;
  try {
    parsed = parseToml(liveText);
  } catch (error) {
    throw new Refusal(`it is not valid TOML (${error.message})`);
  }
  const block = findBlock(parsed.statements);
  const placeAt = block ? block.start : insertionPoint(parsed.statements, liveText.length);
  let aboveSections = sections(liveText, parsed.statements, 0, placeAt);
  let belowSections = sections(liveText, parsed.statements, block ? block.end : placeAt);
  let foreign = [];
  let keptPreamble = '';
  const oldBlockSections = new Map();
  if (block) {
    refuseKeysAfterBlock(parsed.statements, block);
    if (block.endMissing) notes.push(`config.toml: the "${END_MARKER}" line was missing (Codex removes it with the table below it) and is written again`);
    const ownedIds = new Set(block.owned.map(keyId));
    const [preamble, ...inner] = withPcComments(sections(liveText, parsed.statements, block.bodyStart, block.bodyEnd), ownedIds);
    // keys right after the owned line belong to the table above the block: they stay above it
    keptPreamble = preamble.statements.some(statement => statement.kind === 'pair') ? preamble.text : '';
    for (const section of inner.filter(section => ownedIds.has(keyId(section.key)))) oldBlockSections.set(keyId(section.key), section);
    foreign = inner.filter(section => !ownedIds.has(keyId(section.key)));
  }
  const textAround = () => ({ before: joinSections(aboveSections) + keptPreamble, moved: joinSections(foreign), after: joinSections(belowSections) });
  const allTemplates = templateSections(blockTemplate, []);
  const templates = new Map(allTemplates.map(section => [keyId(section.key), section]));
  const wanted = allTemplates.filter(section => !omit.some(prefix => startsWithKey(section.key, prefix)));
  const { chosen, kept } = chooseSections(wanted, parsePcText(textAround()), notes);

  const chosenIds = new Set(chosen.map(section => keyId(section.key)));
  const leaving = [...oldBlockSections.values()].filter(section => !chosenIds.has(keyId(section.key)));
  const leavingEntries = leaving.map(section => section.key).filter(key => ENTRY_TABLE_ROOTS.has(key[0]));
  aboveSections = withoutEntryTables(aboveSections, leavingEntries, notes);
  belowSections = withoutEntryTables(belowSections, leavingEntries, notes);
  foreign = withoutEntryTables(foreign, leavingEntries, notes);
  for (const section of foreign.filter(section => section.key !== null)) notes.push(`[${section.key.join('.')}] was inside the managed block but is not the repo's: moved below it`);
  const around = textAround();
  const before = block ? ensureNewline(around.before) : around.before;
  const moved = ensureNewline(around.moved) + (block ? restOfLeavingTables(leaving, block, templates, notes) : '');
  const { after } = around;
  const userData = parsePcText({ before, moved, after });

  const finalSections = chosen.map(section => {
    const oldSection = oldBlockSections.get(keyId(section.key));
    return oldSection ? carryPcEdits(section, oldSection, notes, block.repoKeys.get(keyId(section.key))) : section;
  });
  const separator = before !== '' && !before.endsWith('\n\n') && finalSections.length > 0 ? '\n' : '';
  // a blank line an earlier merge added stays recorded, so a re-install leaves the start line as it was
  const addedBlank = separator !== '' || (Boolean(block?.addedBlank) && before.endsWith('\n\n'));
  const newBlock = finalSections.length > 0 ? blockText(finalSections, addedBlank) : '';
  const text = `${ensureNewline(before)}${separator}${newBlock}${moved}${after}`;
  verify(text, userData, finalSections);
  refuseBrokenServers(parsed.data, parseToml(text).data);
  return { text, kept, notes };
}

// The data of the PC's own text around the block.
function parsePcText({ before, moved, after }) {
  try {
    return parseToml(`${ensureNewline(before)}${ensureNewline(moved)}${after}`).data;
  } catch (error) {
    throw new Refusal(`without its managed block it is not valid TOML (${error.message})`);
  }
}

// A key right after the end marker works as a key of the table above it, whether it was meant so or as a root key: only
// its author knows, so the message names both places.
function refuseKeysAfterBlock(statements, block) {
  const strayKeys = keysAfterBlock(statements, block);
  if (strayKeys.length === 0) return;
  const names = strayKeys.map(pair => pair.key.join('.')).join(', ');
  throw new Refusal(`the key(s) ${names} right after the "${END_MARKER}" line belong to [${strayKeys[0].table.join('.')}] there: move them above the "${START_MARKER}" line to make them root keys, or above the "${END_MARKER}" line to keep them in that table`);
}

// Codex rejects the whole file for an MCP server without a command or url: a result that would take them from a server
// is refused (one that never had them is not this tool's doing).
function refuseBrokenServers(liveData, resultData) {
  const hasTransport = server => isTable(server) && (hasKey(server, 'command') || hasKey(server, 'url'));
  const liveServers = isTable(liveData.mcp_servers) ? liveData.mcp_servers : {};
  const resultServers = isTable(resultData.mcp_servers) ? resultData.mcp_servers : {};
  const broken = Object.keys(resultServers).filter(name => !hasTransport(resultServers[name]) && hasKey(liveServers, name) && hasTransport(liveServers[name]));
  if (broken.length > 0) throw new Refusal(`the MCP server(s) ${broken.join(', ')} would be left without a command or url, and Codex then rejects the whole file`);
}

// The result must parse and hold exactly the PC's data plus the block's tables.
function verify(text, userData, blockSections) {
  let resultData;
  try {
    resultData = parseToml(text).data;
  } catch (error) {
    throw new Refusal(`the merged text would not be valid TOML (${error.message})`);
  }
  const blockData = blockSections.length > 0 ? parseToml(blockSections.map(section => ensureNewline(section.text)).join('')).data : Object.create(null);
  if (!isDeepStrictEqual(resultData, mergeData(userData, blockData))) throw new Refusal('the merged text would not hold the same keys as before plus the block');
}

// config.toml text (or '' when missing) + block template -> { state, text, notes, kept }.
export function mergeManagedBlock(rawLive, blockTemplate, { omit = [] } = {}) {
  const layout = detectLayout(rawLive || '');
  const template = blockTemplate.replace(/\r\n/g, '\n');
  try {
    // tested before --omit, so a PC that omits every server still merges; an empty template would take the block out
    if (templateSections(template, []).length === 0) throw new Refusal('the block template has no table');
    if (layout.text.trim() === '') {
      const sectionsToWrite = templateSections(template, omit);
      const text = sectionsToWrite.length > 0 ? blockText(sectionsToWrite) : '';
      verify(text, Object.create(null), sectionsToWrite);
      return { state: rawLive ? 'merged' : 'created', text: restoreLayout(text, layout), notes: [], kept: [] };
    }
    const result = mergeText(layout.text, template, omit);
    const text = restoreLineEndings(result.text, layout);
    return { state: text === rawLive ? 'unchanged' : 'merged', text, notes: result.notes, kept: result.kept };
  } catch (error) {
    if (!(error instanceof Refusal) && !(error instanceof TomlError)) throw error;
    return { state: 'refused', text: rawLive, notes: [`config.toml was left alone: ${error.message}`], kept: [] };
  }
}

// --- remove (uninstall.ps1): the managed block taken out

// The PC's own keys of a repo table (those the repo did not write), under the table's header; '' for none.
function pcKeySection(section, written, notes) {
  if (!written) return '';
  const table = tableOf(section);
  const ownPairs = pairsOf(section).map(pair => ownPairOf(section, pair, valueAt(table, pair.key), written)).filter(Boolean);
  if (ownPairs.length === 0) return '';
  const name = section.key.join('.');
  if (ENTRY_TABLE_ROOTS.has(section.key[0])) {
    notes.push(`config.toml: your own key(s) ${ownPairs.flatMap(pair => pair.names).join(', ')} of [${name}] went with the repo's table`);
    return '';
  }
  notes.push(`config.toml: your own key(s) of [${name}] stayed, in [${name}] below`);
  return lineOf(section, section.statements[0]) + ownPairs.map(pair => pair.text).join('');
}

// The keys of a live repo table, also inside an inline table, whose value is no longer the one the repo wrote; where that
// is not known (older block), the one of the repo's template section (an MCP server's own `enabled` is the PC's switch,
// not a change).
function changedRepoKeys(section, template, written) {
  if (!template) return [];
  const templateTable = tableOf(template);
  const liveTable = tableOf(section);
  return pairsOf(section)
    .filter(pair => !keepsPcValue(section.key, pair.key))
    .flatMap(pair => leafPaths(valueAt(liveTable, pair.key), pair.key))
    .filter(path => {
      const isRepoKey = written.get(keyId(path)) || valueAt(templateTable, path) !== undefined;
      return isRepoKey && !isDeepStrictEqual(valueAt(templateTable, path), valueAt(liveTable, path)) && isPcChange(written, path, valueAt(liveTable, path));
    });
}

// What a repo table leaves: { rest: the PC's own keys ('' for none), keptSection }. A table holding a repo value the PC
// changed (without removeChanged) stays whole as keptSection, which goes back into a smaller managed block with its repo
// key names, so a later run with removeChanged still finds it. Names of what stayed for a change go into kept.
function repoTableRest(section, template, written, { removeChanged, notes, kept }) {
  const changed = removeChanged ? [] : changedRepoKeys(section, template, written);
  if (changed.length === 0) return { rest: pcKeySection(section, written, notes), keptSection: null };
  const name = section.key.join('.');
  if (ENTRY_TABLE_ROOTS.has(section.key[0])) kept.push(name);
  else for (const key of changed) kept.push(`${name}.${key.join('.')}`);
  const text = `${section.text.replace(/\n+$/, '\n')}\n`;
  return { rest: '', keptSection: { key: section.key, text, repoKeys: written } };
}

// The text with the end marker below the keys that stand right after it: they belong to the block's last table there, so
// they are handled as that table's keys.
function withKeysAfterBlockInside(text, statements, block) {
  const lastKey = keysAfterBlock(statements, block).at(-1);
  if (!lastKey) return text;
  const keyLines = ensureNewline(text.slice(block.end, lastKey.end));
  return text.slice(0, block.bodyEnd) + keyLines + ensureNewline(text.slice(block.bodyEnd, block.end)) + text.slice(lastKey.end);
}

// The removal on LF text: { text, notes[], kept[] }, or null when the text has no managed block. With the block
// template, a repo value the PC changed stays and is named in kept (removeChanged: it goes too). The repo tables under
// keepRoots (first key, such as mcp_servers) stay whole as the PC's own text.
function removeText(originalText, blockTemplate, removeChanged, keepRoots) {
  const notes = [];
  const kept = [];
  const templates = new Map((blockTemplate ? templateSections(blockTemplate.replace(/\r\n/g, '\n'), []) : []).map(section => [keyId(section.key), section]));
  let parsed;
  try {
    parsed = parseToml(originalText);
  } catch (error) {
    throw new Refusal(`it is not valid TOML (${error.message})`);
  }
  let block = findBlock(parsed.statements);
  if (!block) return null;
  const liveText = withKeysAfterBlockInside(originalText, parsed.statements, block);
  if (liveText !== originalText) {
    parsed = parseToml(liveText);
    block = findBlock(parsed.statements);
  }
  const ownedIds = new Set(block.owned.map(keyId));
  const [preamble, ...inner] = withPcComments(sections(liveText, parsed.statements, block.bodyStart, block.bodyEnd), ownedIds);
  const keptPreamble = preamble.statements.some(statement => statement.kind === 'pair') ? preamble.text : '';
  const keptWhole = inner.filter(section => ownedIds.has(keyId(section.key)) && keepRoots.has(section.key[0]));
  for (const section of keptWhole) notes.push(`[${section.key.join('.')}] stayed as your own (kept on request)`);
  const leaving = inner.filter(section => ownedIds.has(keyId(section.key)) && !keepRoots.has(section.key[0]));
  const rests = leaving.map(section => {
    const template = templates.get(keyId(section.key));
    return repoTableRest(section, template, writtenKeys(block.repoKeys.get(keyId(section.key)), template), { removeChanged, notes, kept });
  });
  const leavingEntries = leaving.filter((section, index) => !rests[index].keptSection && ENTRY_TABLE_ROOTS.has(section.key[0])).map(section => section.key);
  const withoutEntries = partSections => withoutEntryTables(partSections, leavingEntries, notes);
  const foreign = withoutEntries(inner.filter(section => !ownedIds.has(keyId(section.key))));
  for (const section of foreign.filter(section => section.key !== null)) notes.push(`[${section.key.join('.')}] was inside the managed block but is not the repo's: it stayed`);
  const keptSections = rests.map(result => result.keptSection).filter(Boolean);
  // the PC's own keys, then the block of what stayed for a change
  const pcText = [...rests.map(result => result.rest), keptSections.length > 0 ? blockText(keptSections) : '']
    .filter(rest => rest !== '')
    .join('\n');
  // the blank line merge added above the block goes with it
  const beforeBlock = joinSections(withoutEntries(sections(liveText, parsed.statements, 0, block.start)));
  const afterBlock = joinSections(withoutEntries(sections(liveText, parsed.statements, block.end)));
  const before = (block.addedBlank && beforeBlock.endsWith('\n\n') ? beforeBlock.slice(0, -1) : beforeBlock) + keptPreamble;
  const moved = [...foreign, ...keptWhole].map(section => ensureNewline(section.text)).join('');
  const head = `${before}${moved !== '' ? ensureNewline(moved) : ''}`;
  // the blank line merge put after the block is not doubled
  const after = head.endsWith('\n\n') || head === '' ? afterBlock.replace(/^\n+/, '') : afterBlock;
  // a block at the end leaves no blank line behind it
  const userText = after === '' ? head.replace(/\n\n+$/, '\n') : `${head}${after}`;
  // the PC's kept keys go last, after a blank line
  let separator = '';
  if (userText.endsWith('\n')) separator = userText.endsWith('\n\n') ? '' : '\n';
  else separator = '\n\n';
  const text = userText.trim() === '' ? pcText : `${userText}${pcText !== '' ? separator : ''}${pcText}`;
  let userData;
  let resultData;
  try {
    userData = parseToml(userText).data;
    resultData = parseToml(text).data;
  } catch (error) {
    throw new Refusal(`without its managed block it is not valid TOML (${error.message})`);
  }
  const pcData = pcText !== '' ? parseToml(pcText).data : Object.create(null);
  if (!isDeepStrictEqual(resultData, mergeData(userData, pcData))) throw new Refusal('the text without the block would not hold the same keys as before');
  refuseBrokenServers(parsed.data, resultData);
  return { text: text.trim() === '' ? '' : text, notes, kept };
}

// config.toml text (or '' when missing) -> { state: removed|unchanged|refused, text, notes, kept }. blockTemplate (the
// rendered block, optional): repo values the PC changed stay and are listed in kept, unless removeChanged. keepRoots:
// the first keys (mcp_servers) whose repo tables stay as the PC's own.
export function removeManagedBlock(rawLive, { blockTemplate = '', removeChanged = false, keepRoots = [] } = {}) {
  const layout = detectLayout(rawLive || '');
  if (layout.text.trim() === '') return { state: 'unchanged', text: rawLive || '', notes: [], kept: [] };
  try {
    const result = removeText(layout.text, blockTemplate, removeChanged, new Set(keepRoots));
    if (!result) return { state: 'unchanged', text: rawLive, notes: ['config.toml has no managed block'], kept: [] };
    const text = result.text === '' ? '' : restoreLineEndings(result.text, layout);
    return { state: text === rawLive ? 'unchanged' : 'removed', text, notes: result.notes, kept: result.kept };
  } catch (error) {
    if (!(error instanceof Refusal) && !(error instanceof TomlError)) throw error;
    return { state: 'refused', text: rawLive, notes: [`config.toml was left alone: ${error.message}`], kept: [] };
  }
}

// --- export (sync.ps1): the live managed block's tables back into the repo template

// A pattern of the export spec: a regular expression text, or { source, flags }.
const toRegExp = pattern => (typeof pattern === 'string' ? new RegExp(pattern) : new RegExp(pattern.source, pattern.flags || ''));
const QUOTED_TEXT = /"((?:[^"\\]|\\.)*)"|'([^']*)'/g;
// Keys whose values name environment variables (bearer_token_env_var = "MS_TOKEN", env_vars = [...],
// env_http_headers = { Authorization = "MY_VAR" }): like {env:NAME} on the other clients they hold no secret, so their
// names are not tested (a real token pasted there is still caught by its value).
const NAMES_ONLY_KEY = /(^|_)env_var$|^env_vars$|^env_http_headers$/i;
// In an argument list: a flag (--api-key, -token) whose next item is its value, and a name=value item (--token=...).
const FLAG_ITEM = /^-{1,2}([A-Za-z0-9_.-]+)$/;
const NAME_VALUE_ITEM = /^-*([A-Za-z0-9_.-]+)=/;
// Tables whose values are a name -> value map (environment variables, HTTP headers): a long random word there is a
// token, as sync.ps1 treats env and header maps.
const MAP_TABLE = /^(env|http_headers|headers)$/i;
// Characters that end a path inside TOML text (the next one is a separator, a quote, a bracket, space or the end).
const WHOLE_PATH_END = '(?=$|[\\\\/\\s"\'`;,|()<>\\[\\]{}*?:])';

// The texts inside quotes of a TOML value.
const quotedTexts = value => [...value.matchAll(QUOTED_TEXT)].map(match => match[1] ?? match[2]);

// The keys of the tables inside a parsed value, at any depth (env = { TOKEN = "..." }); none for a plain value.
function innerKeyNames(value) {
  if (Array.isArray(value)) return value.flatMap(innerKeyNames);
  if (!isTable(value)) return [];
  return Object.keys(value).flatMap(name => [name, ...innerKeyNames(value[name])]);
}

// On/off flags (--no-auth, --use-keyring): the item after one is an ordinary argument, not its value.
const SWITCH_FLAG = /^(no|use|enable|disable|with|without|skip)-/i;
// {env:NAME} and {file:path} only name where a value comes from; they hold no secret themselves.
const REFERENCE = /\{(env|file):[^}]*\}/g;

// True when the value of a secret-named argument is more than a reference, a header name before it (Authorization:)
// or a Bearer/Basic word.
function isSecretArgumentValue(value) {
  const rest = value.replace(REFERENCE, '').trim().replace(/^[A-Za-z0-9-]+:\s*/, '').trim().replace(/^(Bearer|Basic)/i, '').trim();
  return rest.length > 0;
}

// True when an argument list of the value, at any depth, passes a secret: a flag with a secret name followed by its
// value (["--api-key", "..."]) or a name=value item with a secret name (["--token=..."]); not an on/off flag
// (--no-auth) and not a value that is only a reference.
function hasSecretArgument(value, namePattern) {
  if (isTable(value)) return Object.values(value).some(item => hasSecretArgument(item, namePattern));
  if (!Array.isArray(value)) return false;
  return value.some((item, index) => {
    if (typeof item !== 'string') return hasSecretArgument(item, namePattern);
    const nameValue = NAME_VALUE_ITEM.exec(item);
    if (nameValue) return namePattern.test(nameValue[1]) && !SWITCH_FLAG.test(nameValue[1]) && isSecretArgumentValue(item.slice(nameValue[0].length));
    const flag = FLAG_ITEM.exec(item);
    const next = value[index + 1];
    return Boolean(flag) && namePattern.test(flag[1]) && !SWITCH_FLAG.test(flag[1]) && typeof next === 'string' && !next.startsWith('-') && isSecretArgumentValue(next);
  });
}

// A name with its value inside a longer text, as sync.ps1 $EmbeddedSecretPatterns has them: name=value
// (https://x/mcp?token=..., "--api-key=... --other"), a flag and its value (--token abc), a PowerShell variable
// ($env:TOKEN = 'abc'), a header or JSON key ("X-Api-Key: abc").
const EMBEDDED_PATTERNS = [
  /(?:^|[?&;#,\s"'])-*([A-Za-z0-9_.-]+)=("[^"]*"|'[^']*'|[^&?#,\s"']+)/g,
  /(?:^|[\s"'(])-{1,2}([A-Za-z0-9_.-]+)\s+("[^"]*"|'[^']*'|[^\s"'-][^\s"']*)/g,
  /\$env:([A-Za-z0-9_]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"';]+)/gi,
  /(?:^|["'])([A-Za-z0-9_-]+)["']?\s*:\s*("[^"]*"|'[^']*'|[^\s"',]+)/g,
];
// --header "Accept: x" names no secret itself: the header in its value is tested on its own.
const HEADER_FLAG = /^headers?$/i;
// $NAME, ${NAME}, $env:NAME, %NAME% or the output of a command: the value only names where the secret comes from.
const SHELL_REFERENCE = /^(?:\$\{?(?:env:)?[A-Za-z_]\w*\}?|%[A-Za-z_]\w*%|\$\(.*|`.*)$/i;

// The texts of a parsed value, at any depth.
function stringsOf(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  return isTable(value) ? Object.values(value).flatMap(stringsOf) : [];
}

// True when a text holds such a pair with a secret name and a value that is more than a reference.
function hasEmbeddedSecret(texts, namePattern) {
  const isSecret = ([, name, quotedValue]) => {
    const value = quotedValue.replace(/^["']|["']$/g, '');
    return namePattern.test(name) && !SWITCH_FLAG.test(name) && !HEADER_FLAG.test(name) && !SHELL_REFERENCE.test(value) && isSecretArgumentValue(value);
  };
  return texts.some(text => EMBEDDED_PATTERNS.some(pattern => [...text.matchAll(pattern)].some(isSecret)));
}

// A pair whose key, a key inside its inline-table value (env = { TOKEN = "..." }), an argument of a list in it or its
// value looks secret; a value of a map table, or of an inline table, is secret as one long random word too
// (secrets: { namePattern, valuePatterns[], longWordPattern? }). Keys that name environment variables are tested by
// value only. isInMap: the pair stands inside an inline table.
function isSecretPair(statementText, key, secrets, sectionKey, isInMap = false) {
  const namePattern = toRegExp(secrets.namePattern);
  const value = statementText.slice(statementText.indexOf('=') + 1);
  // a {env:NAME}/{file:path} reference holds no secret: each text sees the patterns without it, as sync.ps1 does
  // (per quoted text, so the closing quote does not stand after "Bearer")
  const texts = quotedTexts(value).length > 0 ? quotedTexts(value) : [value];
  const withoutReferences = texts.map(text => text.replace(REFERENCE, '').trim());
  if (secrets.valuePatterns.some(pattern => withoutReferences.some(text => toRegExp(pattern).test(text)))) return true;
  if ([...sectionKey, ...key].some(segment => NAMES_ONLY_KEY.test(segment))) return false;
  // the value as TOML, so names come from its tables' keys and never from the text of a string
  let parsedValue = parseToml(ensureNewline(statementText)).data;
  for (const segment of key) parsedValue = parsedValue[segment];
  // the map's own name (http_headers) says nothing about its entries: they are tested by theirs, as in a [x.http_headers] table
  if ([...key, ...innerKeyNames(parsedValue)].some(name => namePattern.test(name) && !MAP_TABLE.test(name))) return true;
  if (hasSecretArgument(parsedValue, namePattern)) return true;
  if (hasEmbeddedSecret(stringsOf(parsedValue), namePattern)) return true;
  if (!secrets.longWordPattern) return false;
  // the table holding the value: the section, or the table a dotted key names inside it (env.OTHER = "...")
  const parentName = String([...sectionKey, ...key.slice(0, -1)].at(-1) || '');
  const isMapValue = isInMap || value.trim().startsWith('{') || MAP_TABLE.test(parentName);
  const longWord = toRegExp(secrets.longWordPattern);
  return isMapValue && quotedTexts(value).some(text => longWord.test(text.trim()));
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The patterns per [pc path, token] of spec.paths: the path as a whole path in any letter case, written with /, with \
// or with the \\ of a TOML basic string; every form becomes the token (Codex reads / paths on Windows). The Git Bash form
// (/c/Users/me) becomes a token of its own (<HOME> -> <HOMEB>), because only bash reads it.
function pathPatterns(spec) {
  return (spec.paths || []).flatMap(([pcPath, token]) => {
    const forward = pcPath.replace(/\\/g, '/').replace(/\/+$/, '');
    const forms = [forward, forward.replace(/\//g, '\\'), forward.replace(/\//g, '\\\\')];
    const wholePath = texts => new RegExp(`(?:${texts.map(escapeRegExp).join('|')})${WHOLE_PATH_END}`, 'gi');
    const patterns = [{ pattern: wholePath(forms), token }];
    if (/^[A-Za-z]:\//.test(forward)) patterns.push({ pattern: wholePath([`/${forward[0]}${forward.slice(2)}`]), token: token.replace(/>$/, 'B>') });
    return patterns;
  });
}

// The text of a section's pair with the given key id; null when the section has none.
function pairTextOf(section, id) {
  const pair = pairsOf(section).find(statement => keyId(statement.key) === id);
  return pair ? lineOf(section, pair) : null;
}

// What the repo gets for a pair that holds a secret: an inline table without its secret keys, else nothing; a key the
// repo file has keeps the repo's value there. The paths of what was left out go into secretPaths.
function shareablePairText(pairText, pair, section, templateSection, secrets, secretPaths) {
  const templatePairText = templateSection ? pairTextOf(templateSection, keyId(pair.key)) : null;
  const value = valueAt(parseToml(pairText).data, pair.key);
  const pairPath = [...section.key, ...pair.key];
  const namePattern = toRegExp(secrets.namePattern);
  const innerKeys = isTable(value) && !pair.key.some(name => namePattern.test(name) && !MAP_TABLE.test(name)) ? Object.keys(value) : [];
  const secretKeys = innerKeys.filter(key => isSecretPair(pairLine([key], value[key]), [key], secrets, pairPath, true));
  if (secretKeys.length === 0) {
    secretPaths.push(pairPath.join('.'));
    return templatePairText ?? '';
  }
  const templateValue = templateSection ? valueAt(tableOf(templateSection), pair.key) : undefined;
  const shared = Object.create(null);
  for (const key of innerKeys) {
    const repoValue = valueAt(templateValue, [key]);
    if (!secretKeys.includes(key)) shared[key] = value[key];
    else if (repoValue !== undefined) shared[key] = repoValue;
  }
  secretPaths.push(...secretKeys.map(key => [...pairPath, key].join('.')));
  return isFilledTable(shared) ? pairLine(pair.key, shared) : '';
}

const withPathTokens = (text, spec) => pathPatterns(spec).reduce((result, { pattern, token }) => result.replace(pattern, () => token), text);

// A live section without the comments the repo file's section lacks, behind values and inside lists too: a comment can
// hold a secret no pattern knows (a commented-out key). A line that held only such a comment goes whole.
function withoutPcComments(section, spec, templateSection) {
  const repoComments = new Set(templateSection ? parseToml(templateSection.text).comments.map(comment => comment.text) : []);
  let text = section.text;
  for (const comment of parseToml(text).comments.reverse()) {
    if (repoComments.has(withPathTokens(comment.text, spec))) continue;
    const lineStart = text.lastIndexOf('\n', comment.start - 1) + 1;
    const before = text.slice(lineStart, comment.start).trimEnd();
    const end = before === '' && text[comment.end] === '\n' ? comment.end + 1 : comment.end;
    text = text.slice(0, lineStart + before.length) + text.slice(end);
  }
  return { ...section, text, statements: parseToml(text).statements };
}

// A live section with this PC's own comments and the secret pairs removed, a value that is this PC's own switch (an MCP server's `enabled`) as the
// template has it, and this PC's paths turned back into tokens; secret paths are collected.
function portableSection(liveSection, spec, secretPaths, templateSection) {
  const section = withoutPcComments(templateSection ? withInlineTables(liveSection, templateSection) : liveSection, spec, templateSection);
  let text = section.text;
  const pairs = pairsOf(section);
  const sectionStart = section.statements.length > 0 ? section.statements[0].start : 0;
  if (templateSection) {
    // a switch this PC took out (Codex then turns the server on) goes back in as the template has it, after the last
    // pair, which the loop below never moves
    const liveIds = new Set(pairs.map(pair => keyId(pair.key)));
    const missing = pairsOf(templateSection).filter(pair => keepsPcValue(section.key, pair.key) && !liveIds.has(keyId(pair.key)));
    const lastStatement = pairs.at(-1) || section.statements[0];
    const insertAt = lastStatement ? lastStatement.end - sectionStart : text.length;
    const added = missing.map(pair => pairTextOf(templateSection, keyId(pair.key))).join('');
    text = text.slice(0, insertAt) + added + text.slice(insertAt);
  }
  for (const pair of [...pairs].reverse()) {
    const start = pair.start - sectionStart;
    const end = pair.end - sectionStart;
    const pairText = text.slice(start, end);
    const templatePairText = templateSection && keepsPcValue(section.key, pair.key) ? pairTextOf(templateSection, keyId(pair.key)) : null;
    if (templatePairText !== null) {
      text = text.slice(0, start) + templatePairText + text.slice(end);
      continue;
    }
    if (!isSecretPair(pairText, pair.key, spec.secrets, section.key)) continue;
    text = text.slice(0, start) + shareablePairText(pairText, pair, section, templateSection, spec.secrets, secretPaths) + text.slice(end);
  }
  return withPathTokens(text, spec);
}

// The dotted names of the keys in which the repo file and the export differ (a list counts as one value), for the message
// of sync.ps1; names only, because a value can be a secret. sync.ps1 Get-DifferingKey does the same for JSON.
function differingKeys(repo, exported, path = []) {
  return [...new Set([...Object.keys(repo), ...Object.keys(exported)])].flatMap(key => {
    const name = [...path, key];
    if (!hasKey(exported, key)) return [`${name.join('.')} (only in the repo)`];
    if (!hasKey(repo, key)) return [`${name.join('.')} (only on this PC)`];
    if (isTable(repo[key]) && isTable(exported[key])) return differingKeys(repo[key], exported[key], name);
    return isDeepStrictEqual(repo[key], exported[key]) ? [] : [name.join('.')];
  });
}

// `codex mcp add` and `remove` write every server again, a template's inline table (env = { ... }) as a table of its own
// ([mcp_servers.x.env]) that the "owned" line does not name: such a table goes back into its section as the inline table.
function withSubTables(live, template, liveData) {
  const lastStatement = live.statements.at(-1);
  const liveTable = valueAt(liveData, live.key);
  const rewritten = pairsOf(template).filter(pair => isTable(valueAt(tableOf(template), pair.key))
    && !hasKey(tableOf(live), pair.key[0]) && isTable(valueAt(liveTable, pair.key)));
  if (rewritten.length === 0) return live;
  const insertAt = lastStatement.end - live.statements[0].start;
  const lines = rewritten.map(pair => pairLine(pair.key, valueAt(liveTable, pair.key))).join('');
  const text = `${ensureNewline(live.text.slice(0, insertAt))}${lines}${live.text.slice(insertAt)}`;
  return { ...live, text, statements: parseToml(text).statements };
}

// spec: { paths: [[pc path, token]], secrets: { namePattern, valuePatterns[], longWordPattern? } }; a pattern is a
// regular expression text or { source, flags }.
export function exportManagedBlock(rawLive, rawTemplate, spec) {
  const live = detectLayout(rawLive).text;
  const template = rawTemplate.replace(/\r\n/g, '\n');
  const parsed = parseToml(live);
  const block = findBlock(parsed.statements);
  if (!block) return { text: null, secretPaths: [], differingKeys: [], notes: ['config.toml has no managed block (install.ps1 has not run here)'] };
  const ownedIds = new Set(block.owned.map(keyId));
  const liveSections = sections(live, parsed.statements, block.bodyStart, block.bodyEnd).slice(1).filter(section => ownedIds.has(keyId(section.key)));
  const templateParsed = parseTemplate(template);
  const [templatePreamble, ...templateTables] = sections(template, templateParsed.statements);
  const secretPaths = [];
  const liveById = new Map(liveSections.map(section => [keyId(section.key), section]));
  const pieces = templateTables.map(section => {
    const liveSection = liveById.get(keyId(section.key));
    liveById.delete(keyId(section.key));
    return liveSection ? portableSection(withSubTables(liveSection, section, parsed.data), spec, secretPaths, section) : section.text;
  });
  for (const section of liveById.values()) pieces.push(portableSection(section, spec, secretPaths));
  const body = pieces.map(ensureNewline).join('');
  const text = ensureNewline(`${templatePreamble.text}${body}`.replace(/\n+$/, '\n'));
  let exportedData;
  try {
    exportedData = parseToml(text).data;
  } catch (error) {
    throw new Refusal(`the exported text would not be valid TOML (${error.message})`);
  }
  return { text, secretPaths, differingKeys: differingKeys(templateParsed.data, exportedData), notes: [] };
}

// --- command line

// The text of a file, '' when there is none.
function readText(filePath) {
  let bytes;
  try {
    bytes = fs.readFileSync(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw new ReadError(`${filePath} cannot be read: ${error.code ?? error.message}`);
  }
  try {
    // strict: a file saved in an ANSI code page would come back with its non-ASCII letters replaced
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new EncodingError(`${filePath} cannot be read: it is not UTF-8`);
  }
}

// a template is written by the installer: a missing one is no empty one
function readTemplate(filePath) {
  if (!fs.existsSync(filePath)) throw new ReadError(`${filePath} cannot be read: ENOENT`);
  return readText(filePath);
}

function readSpec(filePath) {
  const text = readText(filePath).replace(/^﻿/, '');
  try {
    return JSON.parse(text);
  } catch {
    throw new ReadError(`${filePath} cannot be read: not valid JSON`);
  }
}

function main(args) {
  try {
    return runCommand(args);
  } catch (error) {
    if (!(error instanceof ReadError)) throw error;
    // one line naming the file instead of a stack trace
    console.error(error.message);
    return FAILED_EXIT_CODE;
  }
}

function runCommand(args) {
  const [command, ...rest] = args;
  if (command === 'merge' && rest.length >= 2) {
    const omit = [];
    for (let index = 2; index < rest.length; index += 2) {
      if (rest[index] !== '--omit' || rest[index + 1] === undefined) return usage();
      try {
        omit.push(parseDottedKey(rest[index + 1]));
      } catch (error) {
        if (!(error instanceof TomlError)) throw error;
        return usage(`--omit "${rest[index + 1]}" is not a table key (${error.message})`);
      }
    }
    return printForLive(rest[0], live => mergeManagedBlock(live, readTemplate(rest[1]), { omit }));
  }
  if (command === 'remove') return removeCommand(rest);
  if (command === 'export' && rest.length === 3) {
    try {
      return print(exportManagedBlock(readText(rest[0]), readTemplate(rest[1]), readSpec(rest[2])));
    } catch (error) {
      if (!(error instanceof TomlError) && !(error instanceof Refusal) && !(error instanceof ReadError)) throw error;
      // one line naming the problem instead of a stack trace
      print({ error: error instanceof ReadError ? error.message : `config.toml: ${error.message}` });
      return FAILED_EXIT_CODE;
    }
  }
  if (command === 'check' && rest.length === 1) {
    try {
      parseToml(detectLayout(readText(rest[0])).text);
      return print({ valid: true });
    } catch (error) {
      if (error instanceof EncodingError) return print({ valid: false, error: 'it is not UTF-8' });
      if (!(error instanceof TomlError)) throw error;
      return print({ valid: false, error: error.message });
    }
  }
  return usage();
}

// Prints what `answer` makes of the live file's text; a live file that is not UTF-8 is refused.
function printForLive(livePath, answer) {
  let live;
  try {
    live = readText(livePath);
  } catch (error) {
    if (!(error instanceof EncodingError)) throw error;
    return print(notUtf8());
  }
  return print(answer(live));
}

// remove <live> [<block>], then the flags: --remove-changed and --keep <root> (any number, any order).
function removeCommand(args) {
  const firstFlag = args.findIndex(argument => argument.startsWith('--'));
  const files = firstFlag === -1 ? args : args.slice(0, firstFlag);
  const flags = firstFlag === -1 ? [] : args.slice(firstFlag);
  if (files.length < 1 || files.length > 2) return usage();
  let removeChanged = false;
  const keepRoots = [];
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === '--remove-changed') removeChanged = true;
    else if (flags[index] === '--keep' && flags[index + 1] !== undefined && !flags[index + 1].startsWith('--')) keepRoots.push(flags[++index]);
    else return usage();
  }
  return printForLive(files[0], live => removeManagedBlock(live, { blockTemplate: files[1] ? readTemplate(files[1]) : '', removeChanged, keepRoots }));
}

function usage(problem) {
  if (problem) console.error(problem);
  console.error('usage: node tools/toml-merge.mjs merge <live> <block> [--omit <key>]... | remove <live> [<block>] [--remove-changed] [--keep <root>]... | export <live> <template> <spec.json> | check <file>');
  return USAGE_EXIT_CODE;
}

// Non-ASCII as \u escapes, so a PowerShell reading the output with another code page gets the same text.
function print(result) {
  process.stdout.write(JSON.stringify(result).replace(/[^ -~]/g, character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`));
  return 0;
}

if (isMainModule(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
