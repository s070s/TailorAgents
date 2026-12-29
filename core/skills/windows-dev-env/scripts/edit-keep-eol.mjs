// Find-and-replace in a text file that keeps the file's line endings (CRLF or LF) and its BOM.
// Usage: node edit-keep-eol.mjs --file <path> (--find "<text>" | --find-file <f>) (--replace "<text>" | --replace-file <f>) [--all] [--keep-final-newline]
// Texts are matched with LF line endings, so multi-line finds work on CRLF files. Without --all the find text must
// occur exactly once (a safety net against editing the wrong place). Refuses files with mixed line endings or that are
// not UTF-8 (a legal U+FFFD is fine); the write goes through a temp file and a rename. Non-ASCII text (Greek etc.):
// put it in --find-file/--replace-file (UTF-8, written with the file-write tool) instead of the command line,
// where the shell's code page can mangle it. A BOM in those two files is dropped. Tools often end a file with a newline
// that is not meant: when the find text is not in the file as given, both texts are tried without their closing
// newline; when it is, the output counts the places without a newline after the text, which stay as they are. A replace
// file that ends with a newline the find text does not end with is refused.
// --keep-final-newline takes both files exactly as they are. An argument it does not have ends it with exit 2 before any
// write (there is no dry run). A symbolic link stays a link: the file it leads to is edited.
import { readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const FLAGS = ["all", "keep-final-newline"];
const VALUE_OPTIONS = ["file", "find", "find-file", "replace", "replace-file"];

function readArguments(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index].replace(/^--/, "");
    if (argv[index].startsWith("--") && FLAGS.includes(key)) { options[key] = true; continue; }
    if (!argv[index].startsWith("--") || !VALUE_OPTIONS.includes(key)) { console.error(`unknown argument ${argv[index]}; nothing was changed`); process.exit(2); }
    options[key] = argv[++index];
  }
  return options;
}

const toLf = (text) => text.replace(/\r\n/g, "\n");
const withoutFinalNewline = (text) => text.replace(/\n$/, "");

// Not UTF-8 (e.g. Windows-1253 Greek): writing it back would turn every unreadable byte into U+FFFD. A file that
// legitimately holds U+FFFD is valid UTF-8 and is edited. ignoreBOM keeps the BOM character in the text.
function readUtf8(path, name, ignoreBOM) {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM }).decode(readFileSync(path)); } catch (error) {
    console.error(error.code === "ERR_ENCODING_INVALID_ENCODED_DATA" ? `${name} is not valid UTF-8; not editing the file` : `cannot read ${name}: ${error.message}`);
    process.exit(1);
  }
}

const options = readArguments(process.argv.slice(2));
const givenFind = options["find-file"] ? readUtf8(options["find-file"], "--find-file", false) : options.find;
const givenReplace = options["replace-file"] ? readUtf8(options["replace-file"], "--replace-file", false) : options.replace;
if (!options.file || givenFind === undefined || givenReplace === undefined) { console.error("usage: --file <path> --find <text> --replace <text> [--all] [--keep-final-newline]"); process.exit(2); }

const original = readUtf8(options.file, "file", true);
const hasBom = original.startsWith("\uFEFF");
const body = hasBom ? original.slice(1) : original;
const crlfCount = (body.match(/\r\n/g) || []).length;
const lfOnlyCount = (body.match(/(?<!\r)\n/g) || []).length;
// A file with both endings would be rewritten whole in one style — the very diff this script exists to avoid.
if (crlfCount && lfOnlyCount) { console.error(`mixed line endings (${crlfCount} CRLF, ${lfOnlyCount} LF); edit it with the file-edit tool`); process.exit(1); }
const usesCrlf = crlfCount > 0;
const text = toLf(body);
const countOf = (needle) => (needle ? text.split(needle).length - 1 : 0);
let find = toLf(givenFind);
let replace = toLf(givenReplace);
let occurrences = countOf(find);
let note = "";
if (!options["keep-final-newline"]) {
  if (options["find-file"] && !occurrences && find.endsWith("\n")) {
    find = withoutFinalNewline(find);
    replace = withoutFinalNewline(replace);
    occurrences = countOf(find);
    note = "; the texts were used without their closing newline";
  }
  if (options["replace-file"] && occurrences && replace.endsWith("\n") && !find.endsWith("\n")) {
    console.error("the replace file ends with a newline, the find text does not, so the line would be broken in two: end both or neither with one, or add --keep-final-newline when the break is meant");
    process.exit(1);
  }
  if (options["find-file"] && occurrences && find.endsWith("\n") && replace.endsWith("\n")) {
    const others = countOf(withoutFinalNewline(find)) - occurrences;
    if (others > 0) note = `; the text also stands ${others} time(s) where no newline follows, not changed: end neither file with a newline to change those too`;
  }
  if (options["find-file"] && find.endsWith("\n") && replace && !replace.endsWith("\n")) note = "; the newline at the end of the find text is replaced too, so the next line now follows on the same line";
}
if (occurrences === 0) { console.error("find text not found"); process.exit(1); }
if (occurrences > 1 && !options.all) { console.error(`find text occurs ${occurrences} times; add --all or make it unique`); process.exit(1); }
const changed = options.all ? text.split(find).join(replace) : text.replace(find, () => replace);
const restored = usesCrlf ? changed.replace(/\n/g, "\r\n") : changed;
// Written to a temp file in the same folder, then renamed over the original: a crash or a full disk never leaves a truncated file.
const target = realpathSync(options.file); // a rename over a link would put a plain file in its place
const temporary = join(dirname(target), `.${basename(target)}.edit-${process.pid}.tmp`);
// An antivirus scan or an editor can hold the file for a moment on Windows, so a refused rename is tried again.
function renameWithRetry(from, to) {
  for (let attempt = 1; ; attempt++) {
    try { renameSync(from, to); return; } catch (error) {
      if (attempt >= 10 || !["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
try {
  writeFileSync(temporary, (hasBom ? "\uFEFF" : "") + restored, { mode: statSync(target).mode });
  renameWithRetry(temporary, target);
} catch (error) {
  rmSync(temporary, { force: true });
  console.error(`could not write ${options.file}: ${error.message}; the file is unchanged`);
  process.exit(1);
}
console.log(`replaced ${options.all ? occurrences : 1} occurrence(s); line endings ${usesCrlf ? "CRLF" : "LF"} kept${hasBom ? ", BOM kept" : ""}${note}`);
