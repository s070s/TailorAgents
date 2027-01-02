"""Report line endings, BOM, encoding and mojibake for files (the reliable replacement for `grep -c $'\\r'`).

usage: uv run --no-project python -I -X utf8 text_health.py <file or dir> [...] [--ext .md,.gd,.ts] [--staged] [--verbose]
  --staged   check the staged versions (git show :path) of staged files instead (only those under the given paths,
             when there are any), to catch mojibake that a partial-staging script put into the INDEX while the
             working tree looks fine. --ext filters these too.
  --verbose  also print a line for every file that is fine (default: only the files with a problem, then one total).
Per file: CRLF count, LF-only count, BOM, UTF-8 validity, mojibake (UTF-8 of any language read as cp1252 or Latin-1,
e.g. an em-dash that shows as three odd letters; the first few pieces are printed). A file with a NUL byte is binary
and skipped. Skipped folders: .git, node_modules, dist, build, .next.
Not always reported: broken letters from outside Western European languages that each stand alone between plain ones
(Polish, Lithuanian, a lone Greek unit sign), and the French oe letter, since correct text can look the same.
Exit 0 = no problem found; 1 = a file is invalid UTF-8, has mixed endings or contains mojibake;
2 = nothing could be checked (a path does not exist, no path without --staged, an unknown option, git failed, no file
matches the paths or --ext) or a file could not be read. An empty index with --staged says "nothing staged", exit 0.
"""
import os
import re
import subprocess
import sys

# Turns text back into the bytes it was read from: the characters cp1252 shows for 0x80 to 0x9F become the character
# with the byte's number. Characters up to U+00FF stand for their own byte already, all others never match below.
CP1252_BYTES = {ord(bytes([byte]).decode("cp1252")): byte for byte in range(0x80, 0xA0)
                if byte not in (0x81, 0x8D, 0x8F, 0x90, 0x9D)}
# One UTF-8 character of two, three or four bytes, seen as one character per byte.
UTF8_CHARACTER = (r"(?:[\xc2-\xdf][\x80-\xbf]|\xe0[\xa0-\xbf][\x80-\xbf]|[\xe1-\xef][\x80-\xbf]{2}"
                  r"|\xf0[\x90-\xbf][\x80-\xbf]{2}|[\xf1-\xf4][\x80-\xbf]{3})")
MOJIBAKE_RUN = re.compile(UTF8_CHARACTER + "+")
# Correct text holds single pairs that look the same: a capital letter with an accent before a closing quote, an
# ellipsis or a dash. So a single one counts only when it starts as broken Latin letters, signs, dashes, quotes and
# emoji do, and not when it is a capital A with tilde that ends a word in capitals and has such a mark after it.
SINGLE_START = "\xc2\xc3\xe2\xf0"
CAPITALS_BEFORE = re.compile(r"[A-Z\xc0-\xde]{2}\Z")
WORD_END_MARK = re.compile(r"\xc3[\x85\x91-\x94\x96\x97\x9b\xbb](?![A-Za-z\xc0-\xff])")
# Never correct text: a curly quote whose third character got lost (cp1252 has none for the byte), and a broken BOM.
FIXED_MARKERS = ["\u00e2\u20ac", "\u00ef\u00bb\u00bf"]
MAX_SHOWN = 3
MAX_SHOWN_LENGTH = 20


def find_mojibake(text):
    """Return the first few different pieces of the text that are UTF-8 read as cp1252 or Latin-1."""
    as_bytes = text.translate(CP1252_BYTES)
    found = []
    for match in MOJIBAKE_RUN.finditer(as_bytes):
        start, end = match.span()
        piece = text[start:end]
        single = re.fullmatch(UTF8_CHARACTER, match.group()) is not None
        # A control character is never in correct text: Latin-1 shows it, and cp1252 for the five bytes it has no letter for.
        if single and not re.search(r"[\x80-\x9f]", piece):
            if match.group()[0] not in SINGLE_START:
                continue
            if CAPITALS_BEFORE.search(as_bytes, max(0, start - 2), start) and WORD_END_MARK.match(as_bytes, start):
                continue
        if piece[:MAX_SHOWN_LENGTH] not in found:
            found.append(piece[:MAX_SHOWN_LENGTH])
        if len(found) == MAX_SHOWN:
            return found
    return found or [marker for marker in FIXED_MARKERS if marker in text]


def check(name, raw, verbose=False):
    """Print the verdict for one file; returns "ok", "bad" or "binary"."""
    if b"\0" in raw:
        if verbose:
            print(f"skip  {name} binary, skipped")
        return "binary"
    bad = []
    crlf = raw.count(b"\r\n")
    lf_only = raw.count(b"\n") - crlf
    bom = raw.startswith(b"\xef\xbb\xbf")
    try:
        moj = find_mojibake(raw.decode("utf-8"))
    except UnicodeDecodeError:
        moj = []
        bad.append("NOT-UTF8")
    if crlf and lf_only:
        bad.append("MIXED-EOL")
    if moj:
        bad.append("MOJIBAKE " + " ".join(repr(m) for m in moj))
    eol = "CRLF" if crlf and not lf_only else "LF" if lf_only and not crlf else "-" if not crlf and not lf_only else "mixed"
    if bad or verbose:
        print(f"{'BAD ' if bad else 'ok  '}{eol:<5} {'BOM ' if bom else ''}{name} {' '.join(bad)}")
    return "bad" if bad else "ok"


SKIPPED_FOLDERS = {".git", "node_modules", "dist", "build", ".next"}  # whole path components only, so .github/ is still checked


def fail(message):
    """Print why nothing was checked; returns the exit code for it."""
    print(f"text_health: {message}", file=sys.stderr)
    return 2


def parse_arguments(argv):
    """Return (paths, extensions or None, staged, verbose). --ext takes ".md,.gd" as the next word or after an equals sign."""
    paths, exts, staged, verbose = [], None, False, False
    index = 0
    while index < len(argv):
        arg = argv[index]
        if arg == "--staged":
            staged = True
        elif arg == "--verbose":
            verbose = True
        elif arg == "--ext" or arg.startswith("--ext="):
            if "=" in arg:
                value = arg.split("=", 1)[1]
            else:
                index += 1
                value = argv[index] if index < len(argv) else ""
            exts = tuple(e for e in value.split(",") if e) or None
        elif arg.startswith("--"):
            sys.exit(fail(f"unknown option {arg}"))
        else:
            paths.append(arg)
        index += 1
    return paths, exts, staged, verbose


def staged_files(paths):
    """Staged file names (only those under the given paths, when there are any), NUL-separated so spaces and
    non-ASCII names (which git quotes) survive. Without rename detection a renamed file is listed as added; T is a
    type change (a link that became a file)."""
    command = ["git", "diff", "--cached", "--name-only", "--no-renames", "--diff-filter=ACMT", "-z"]
    if paths:
        command += ["--", *paths]
    listing = subprocess.run(command, capture_output=True)
    if listing.returncode != 0:
        reason = listing.stderr.decode("utf-8", "replace").strip().split("\n")[0]
        sys.exit(fail(f"git diff failed: {reason}"))
    return [os.fsdecode(name) for name in listing.stdout.split(b"\0") if name]


def walk_files(root):
    found = []
    for folder, subfolders, names in os.walk(root):
        subfolders[:] = [d for d in subfolders if d not in SKIPPED_FOLDERS]
        found.extend(os.path.join(folder, name) for name in names)
    return found


def check_staged(files, verbose, counts):
    for f in files:
        shown = subprocess.run(["git", "show", f":{f}"], capture_output=True)
        # An empty stdout with exit 0 is a legitimately empty file (.gitkeep); only a git failure is an error.
        if shown.returncode != 0:
            print(f"BAD  {f}: git show :{f} failed (cannot check the staged version)")
            counts["bad"] += 1
            continue
        counts[check(f"(index) {f}", shown.stdout, verbose)] += 1


def named_files(paths):
    """Every file the paths name, the ones below a folder included."""
    found = []
    for p in paths:
        found.extend([p] if os.path.isfile(p) else sorted(walk_files(p)))
    return found


def check_paths(files, verbose, counts):
    for f in files:
        try:
            with open(f, "rb") as handle:
                raw = handle.read()
        except OSError as error:
            print(f"cannot read {f}: {error.strerror or error}", file=sys.stderr)
            counts["unreadable"] += 1
            continue
        counts[check(f, raw, verbose)] += 1


def main():
    paths, exts, staged, verbose = parse_arguments(sys.argv[1:])
    if not staged:
        if not paths:
            print("usage: text_health.py <file or dir> [...] [--ext .md,.gd] [--staged] [--verbose]", file=sys.stderr)
            return 2
        missing = [p for p in paths if not os.path.exists(p)]
        if missing:
            print(f"path does not exist: {', '.join(missing)}", file=sys.stderr)
            return 2
    counts = {"ok": 0, "bad": 0, "binary": 0, "unreadable": 0}
    files = staged_files(paths) if staged else named_files(paths)
    if staged and not paths and not files:
        print("nothing staged")
        return 0
    if exts:
        files = [f for f in files if f.endswith(exts)]
    if not files:
        return fail("no file matches the paths and --ext, so nothing was checked")
    if staged:
        check_staged(files, verbose, counts)
    else:
        check_paths(files, verbose, counts)
    total = counts["ok"] + counts["bad"]
    binary_note = f", {counts['binary']} binary skipped" if counts["binary"] else ""
    print(f"checked {total} text files, {counts['bad']} with problems{binary_note}")
    if counts["unreadable"]:
        return 2
    return 1 if counts["bad"] else 0


if __name__ == "__main__":
    sys.exit(main())
