#!/usr/bin/env python3
# Copyright 2026 reverse-engineering skill contributors
# (https://github.com/EncidXVII/claude-reverse-engineering-skill). Licensed under the Apache
# License, Version 2.0; the full text is in docs/THIRD-PARTY-NOTICES.md of TailorAgents.
# Modified for TailorAgents, 2026-11-16: usage line runs under uv, the no-hit hint names
# this repo's re-* skills, stdout is written as UTF-8 on Windows consoles.
"""Scan a decompiled/source/extracted tree (or a single file) for an app's
network surface and other analysis anchors.

Built for the "I decompiled it, now where does it talk to the world?" step. Runs
over jadx/apktool output (Java, Kotlin, smali), beautified or minified JS bundles,
an extracted firmware root filesystem, or any source tree, and pulls out:

  - declared endpoints: Retrofit-style annotations (Java/Kotlin and smali),
    HTTP-client calls with literal paths (axios/ktor/okhttp-style .get("/x"),
    fetch("/x"))
  - URLs, WebSocket URLs, and hostnames found inside string literals
  - likely API path templates ("/v1/users/{id}")
  - auth/header markers, networking libraries, crypto markers
  - secret-shaped strings (masked by default; --show-secrets to reveal) and headers of private keys

Each hit carries file:line so you can jump straight to it. Files are read as
text (UTF-8, or UTF-16/32 with a byte order mark) and never executed. Any other file with a
NUL byte in its first 8 KiB (a program or firmware binary) is scanned only for runs of 6 or
more printable characters, ASCII or UTF-16LE; its hits carry file@0xOFFSET.
Treat results as leads to confirm, not conclusions.

Usage:
    uv run --no-project python -I extract_endpoints.py <dir-or-file> [--json] [--show-secrets]
           [--ext .java,.kt,.js] [--all-ext] [--max-bytes N] [--keep-noise]
"""
from __future__ import annotations

import argparse
import codecs
import importlib.util
import json
import os
import re
import stat
import sys


def _load_redact():
    """Load _redact.py from this script's folder by path: `python -I` removes the folder from sys.path."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_redact.py")
    spec = importlib.util.spec_from_file_location("_redact", path)
    module = importlib.util.module_from_spec(spec)
    sys.dont_write_bytecode = True   # a script run must leave no __pycache__ behind
    spec.loader.exec_module(module)
    return module


_redact = _load_redact()

MAX_LOCS = 8

TLDS = (r"com|net|org|io|dev|app|co|ai|cloud|gov|edu|me|xyz|tech|info|biz|us|uk|de|"
        r"cn|ru|jp|in|br|fr|it|nl|es|kr|tv|gg|so|sh|to|ly|internal|local|lan|corp")

URL_RE = re.compile(r"""\b(?:https?|wss?)://[^\s"'`<>\\\]]{3,}""")
ESCAPED_SLASH_RE = re.compile(r"\\{1,3}/")   # some JSON encoders write https:\/\/host; three backslashes: JSON inside JSON
HOST_RE = re.compile(r"""(?<![\w.-])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:%s))(?![\w-]|\.[a-z])""" % TLDS, re.I)
# A quote right after a backslash never opens a literal. Without that, every \" in an
# unterminated run was a fresh start that rescanned to the end of the line (quadratic on
# one long minified line); with it, at most one start per quote type fails per line.
STRING_LIT = re.compile(r'''(?<!\\)"((?:[^"\\\n]|\\.){3,})"|(?<!\\)'((?:[^'\\\n]|\\.){3,})'|`([^`\n]{3,})`''')

ANNOTATION_RE = re.compile(r"""@(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s*\(\s*(?:value\s*=\s*)?"([^"]*)\"""")
HTTP_ANNOT_RE = re.compile(r"""@HTTP\s*\(\s*method\s*=\s*"(\w+)"\s*,\s*path\s*=\s*"([^"]*)\"""")
SMALI_ANNOT_RE = re.compile(r"""Lretrofit2?/http/(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS|HTTP);""")
SMALI_VALUE_RE = re.compile(r"""^\s*(?:value|path)\s*=\s*"([^"]*)\"""")
CLIENT_CALL_RE = re.compile(r"""\.(get|post|put|delete|patch|head)\s*\(\s*["'`]((?:https?://|/)[^"'`\s]*)["'`]""", re.I)
FETCH_RE = re.compile(r"""\bfetch\s*\(\s*["'`]((?:https?://|/)[^"'`\s]*)["'`]""")

PATTERNS = {
    "api_path": re.compile(r"""["'`](/(?:api|v\d+|rest|graphql|oauth2?|auth|users?|login|logout|token|account|device|session)\b[A-Za-z0-9_\-/{}.:$]*)["'`]"""),
    "auth_header": re.compile(r"""\b(Authorization|Bearer|X-Api-Key|X-Auth-Token|apikey|api_key|access_token|refresh_token|client_secret|X-Signature|HMAC)\b""", re.I),
    # No trailing \b: these names routinely appear inside longer identifiers
    # (OkHttp in OkHttpClient, EVP_ in EVP_EncryptInit).
    "crypto": re.compile(r"""\b(AES|DES|RSA|ECB|CBC|GCM|PBKDF2|HMAC|SHA-?(?:1|256|512)|MD5|SecretKeySpec|Cipher\.getInstance|EVP_|CryptoKit|CommonCrypto|KeyStore|javax\.crypto|BCrypt)"""),
    "net_lib": re.compile(r"""\b(Retrofit|OkHttp|HttpURLConnection|Volley|Ktor|Apollo|URLSession|NSURLSession|Alamofire|axios|XMLHttpRequest|WebSocket|gRPC|grpc|socket\.io|HttpClient)"""),
    # The JWT branch may not start inside a longer [\w-] run: with only \b, every
    # "-eyJ" in one long run was a fresh start that rescanned the whole run.
    "secret_ish": _redact.SECRET_SHAPE_RE,
}

CODE_EXT = {".java", ".kt", ".kts", ".smali", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
            ".swift", ".m", ".mm", ".c", ".cc", ".cpp", ".h", ".hpp", ".go", ".rs", ".py",
            ".rb", ".php", ".cs", ".dart", ".lua", ".gradle", ".vue", ".svelte"}
DEFAULT_EXT = CODE_EXT | {".json", ".xml", ".plist", ".html", ".htm", ".cfg", ".conf", ".ini",
                          ".properties", ".txt", ".yaml", ".yml", ".env", ".sh", ".wat", ".proto",
                          ".graphql", ".gql", ".config", ".cgi", ".asp", ".aspx", ".jsp", ".strings",
                          ".pem", ".key", ".toml", ".resx", ""}  # "" = extensionless config/binaries in firmware roots
SKIP_DIRS = {".git", "node_modules", ".gradle", "build", "__pycache__", ".idea", ".svn"}
# build/ and .gradle/ are skipped only beside a Gradle project file: elsewhere "build" can be app code.
GRADLE_ONLY_DIRS = {"build", ".gradle"}
GRADLE_PROJECT_FILES = {"build.gradle", "build.gradle.kts", "settings.gradle", "settings.gradle.kts"}
BINARY_PEEK_BYTES = 8192
PRINTABLE_RUN_RE = re.compile(rb"[\x20-\x7e]{6,}")
# Windows API literals and .NET user strings. The last letter of an ASCII string and its end NUL are no part of the
# UTF-16 string right behind them; the length byte in front of a .NET string may be printable. Behind an ASCII string of
# fewer than 6 characters the two look the same, so that letter stays, except in front of a URL, which it would hide.
UTF16_RUN_RE = re.compile(rb"(?<![\x20-\x7e]{5})(?:[\x20-\x7e]\x00){6,}")
STRAY_LETTER_RE = re.compile(r"\w(?=(?:https?|wss?)://)")
# UTF-32LE first: its mark starts with the one of UTF-16LE.
WIDE_TEXT_MARKS = ((codecs.BOM_UTF32_LE, "utf-32"), (codecs.BOM_UTF32_BE, "utf-32"),
                   (codecs.BOM_UTF16_LE, "utf-16"), (codecs.BOM_UTF16_BE, "utf-16"))

# Reverse-DNS package names (com.example.app, android.app, java.net) look like hosts.
# A real hostname essentially never starts with one of these labels.
REVERSE_DNS_FIRST = {"com", "org", "net", "io", "android", "androidx", "java", "javax", "kotlin",
                     "kotlinx", "dalvik", "sun", "edu", "gov", "okhttp3", "retrofit2", "dagger", "jakarta"}
# Two of them do start real hosts (android.googleapis.com, jakarta.apache.org); android.support.v4.net is a package.
PACKAGE_LIKE_HOST_RE = re.compile(r"(?:android|jakarta)\.(?!support\.)(?:[a-z0-9-]+\.)+(?:com|net|org)")
NOISE_HOSTS = {"schemas.android.com", "www.w3.org", "w3.org", "schemas.microsoft.com", "xmlpull.org",
               "java.sun.com", "www.apache.org", "apache.org", "json-schema.org", "purl.org",
               "ns.adobe.com", "www.gnu.org", "gnu.org", "opensource.org", "creativecommons.org",
               "developer.android.com", "developer.apple.com", "www.apple.com", "example.com",
               "www.example.com", "localhost", "schemas.xmlsoap.org", "www.mozilla.org",
               "reactjs.org", "react.dev", "github.com", "npmjs.org", "www.npmjs.com", "tc39.es",
               "jquery.com"}
# github.com is mostly licence and issue links, but an app takes its updates and downloads from these paths;
# registry.npmjs.org is an address to list, except the package archives of a lock file.
GITHUB_CONTENT_RE = re.compile(r"/(?:releases\b|(?:raw|archive|download)/)")


def is_noise(host: str, url: str = "") -> bool:
    """A well-known schema, documentation or library address, hidden (and counted) unless --keep-noise is given."""
    if host == "registry.npmjs.org":
        return "/-/" in url
    return host in NOISE_HOSTS and not (host == "github.com" and GITHUB_CONTENT_RE.search(url))


VALID_HOST = re.compile(r"(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|(?:\d{1,3}\.){3}\d{1,3}|localhost")


def host_of(url: str) -> str:
    """Hostname of a URL, or "" when it isn't a syntactically real host (pseudo-URLs,
    regex fragments, template placeholders)."""
    m = re.match(r"[a-z]+://([^/:?#]+)", url, re.I)
    h = m.group(1).lower() if m else ""
    return h if VALID_HOST.fullmatch(h) else ""


def clean_url(url: str) -> str:
    # Strip trailing punctuation and unbalanced closing brackets. Counts are taken
    # once and updated as we trim, so a match ending in a long run of ")" stays linear.
    opener = {")": "(", "}": "{", "]": "["}
    counts = {c: url.count(c) for c in "(){}[]"}
    end = len(url)
    while end:
        ch = url[end - 1]
        if ch in ".,;:":
            end -= 1
        elif ch in opener and counts[ch] > counts[opener[ch]]:
            counts[ch] -= 1
            end -= 1
        else:
            break
    return url[:end]


# Generic TLDs are rarely the tail of a dotted identifier; ccTLD-like ones (.de,
# .info, .local, .to ...) constantly are ("editor.language.de", minified "a.info").
STRONG_TLDS = {"com", "net", "org", "io", "dev", "app", "co", "ai", "cloud", "gov", "edu"}
# With one of these labels in front, a whole literal of three or more labels is a host with any ending (api.myservice.de).
SERVICE_LABELS = {"api", "www", "cdn", "auth", "ws", "push", "static", "img", "mail", "app"}


def plausible_host(h: str) -> bool:
    labels = h.lower().split(".")
    if labels[0] in REVERSE_DNS_FIRST and not PACKAGE_LIKE_HOST_RE.fullmatch(h.lower()):
        return False
    return not all(l.isdigit() for l in labels[:-1])


# In a config file the chunk is the whole line. What stands around a value there that is nothing but a host:
# quotes or an XML element, or the sign after its key with the end of the line behind it.
VALUE_EDGES = {('"', '"'), ("'", "'"), ("`", "`"), (">", "<"), ("=", ""), (":", "")}
# "app.signed.in": or "app.signed.in" =, a name in quotes that is a key, no value, when it opens its line or stands behind
# { or , (the ':' of a ternary or the like comes after a value)
QUOTED_KEY_END_RE = re.compile(r"""\s{0,8}["'`]\s{0,8}[:=]""")
KEY_OPENERS = ("", "{", ",")


def is_quoted_key(chunk: str, start: int, end: int) -> bool:
    before_quote = chunk[max(0, start - 16):start].rstrip()[:-1].rstrip()
    return before_quote[-1:] in KEY_OPENERS and bool(QUOTED_KEY_END_RE.match(chunk, end))



def host_in_context(chunk: str, start: int, end: int, h: str) -> bool:
    """Accept a bare hostname only when it reads like one, not like a dotted identifier."""
    before, after = chunk[max(0, start - 2):start], chunk[end:end + 1]
    url_context = before.endswith("//") or before.endswith("@") or after in (":", "/")
    if url_context:
        return True
    tld = h.rsplit(".", 1)[-1].lower()
    edges = chunk[max(0, start - 8):start].rstrip()[-1:], chunk[end:end + 8].strip()[:1]
    whole = chunk.strip().lower() == h or (edges in VALUE_EDGES and not is_quoted_key(chunk, start, end))
    first = h.split(".", 1)[0]
    if tld in STRONG_TLDS:
        return whole or len(first) > 2
    return whole and first in SERVICE_LABELS and h.count(".") >= 2


REDACTED = _redact.REDACTED
URL_USERINFO_RE = _redact.URL_USERINFO_RE
redact = _redact.redact   # one redaction for triage.py and extract_endpoints.py


def redact_findings(findings: dict) -> dict:
    """The one masking step for every category; values that become equal merge their locations."""
    redacted = {}
    for cat, hits in findings.items():
        redacted[cat] = {}
        for val, locs in hits.items():
            merged = redacted[cat].setdefault(redact(val), [])
            merged.extend(loc for loc in locs if loc not in merged and len(merged) < MAX_LOCS)
    return redacted


class Results:
    def __init__(self):
        self.data = {k: {} for k in ("endpoint", "url", "host", "api_path", "net_lib", "auth_header", "crypto", "secret_ish")}
        self.hidden = {}   # well-known host -> the distinct addresses left out

    def hide(self, host: str, address: str) -> None:
        self.hidden.setdefault(host, set()).add(address)

    def add(self, cat: str, val: str, loc: str) -> None:
        locs = self.data[cat].setdefault(val, [])
        if len(locs) < MAX_LOCS and loc not in locs:
            locs.append(loc)


def scan_text(text: str, rel: str, is_code: bool, res: Results, keep_noise: bool, offsets: list | None = None) -> None:
    """offsets: for a binary's printable runs (one per line), the file offset of each run, used instead of the line number."""
    pending_smali = None
    # only at a line feed, as rg and editors count: splitlines() also ends a line at a form feed or U+2028
    for lineno, line in enumerate(text.split("\n"), 1):
        line = ESCAPED_SLASH_RE.sub("/", line)
        loc = "%s:%d" % (rel, lineno) if offsets is None else "%s@%#x" % (rel, offsets[lineno - 1])
        # smali Retrofit annotations span lines: the annotation type, then `value = "..."`
        m = SMALI_ANNOT_RE.search(line)
        if m:
            pending_smali = m.group(1)
        elif pending_smali:
            v = SMALI_VALUE_RE.match(line)
            if v:
                res.add("endpoint", "%s %s" % (pending_smali, v.group(1)), loc)
                pending_smali = None
            elif line.strip().startswith(".end annotation"):
                pending_smali = None
        # Each line is scanned whole, once per regex. (Overlapping fixed-size windows
        # over long minified lines reported matches cut at the window edge as extra,
        # truncated URLs and hosts.) Keep every pattern free of quadratic backtracking on
        # multi-MB lines (see the secret_ish JWT note).
        for m in ANNOTATION_RE.finditer(line):
            res.add("endpoint", "%s %s" % (m.group(1), m.group(2)), loc)
        for m in HTTP_ANNOT_RE.finditer(line):
            res.add("endpoint", "%s %s" % (m.group(1).upper(), m.group(2)), loc)
        for m in CLIENT_CALL_RE.finditer(line):
            res.add("endpoint", "%s %s" % (m.group(1).upper(), m.group(2)), loc)
        for m in FETCH_RE.finditer(line):
            res.add("endpoint", "FETCH %s" % m.group(1), loc)
        url_hosts = set()
        for m in URL_RE.finditer(line):
            url = clean_url(m.group(0))
            h = host_of(url)
            url_hosts.add(h)
            if not keep_noise and is_noise(h, url):
                res.hide(h, url)
            else:
                res.add("url", url, loc)
                if h:
                    res.add("host", h, loc)   # hosts taken from URLs are high-precision
        # Hostnames: only inside string literals in code (identifiers and package
        # names produce endless false positives); anywhere in config/text files.
        if is_code:
            chunks = [next(g for g in sm.groups() if g is not None) for sm in STRING_LIT.finditer(line)]
        else:
            chunks = [line]
        for chunk in chunks:
            # Mask a userinfo password first, so a host-shaped password is not listed as a host.
            chunk = URL_USERINFO_RE.sub(lambda m: m.group(1) + REDACTED, chunk)
            for hm in HOST_RE.finditer(chunk):
                h = hm.group(1).lower()
                if not keep_noise and not (plausible_host(h) and host_in_context(chunk, hm.start(1), hm.end(1), h)):
                    continue
                if keep_noise or not is_noise(h):
                    res.add("host", h, loc)
                elif h not in url_hosts:   # an address of its own, not the host of a URL judged above
                    res.hide(h, h)
        for cat, pat in PATTERNS.items():
            for pm in pat.finditer(line):
                res.add(cat, pm.group(1), loc)
        for pm in _redact.PRIVATE_KEY_HEADER_RE.finditer(line):
            res.add("secret_ish", pm.group(0), loc)


def decode_wide_text(data: bytes) -> str | None:
    """Text of a file with a UTF-16 or UTF-32 byte order mark; None for every other file and for a binary that only starts like one."""
    for mark, encoding in WIDE_TEXT_MARKS:
        if data.startswith(mark):
            try:
                return data.decode(encoding)
            except UnicodeDecodeError:
                continue
    return None


def printable_runs(data: bytes) -> list[tuple[int, str]]:
    """(file offset, text) of every ASCII and UTF-16LE run of a binary, in file order."""
    runs = [(m.start(), m.group().decode("ascii")) for m in PRINTABLE_RUN_RE.finditer(data)]
    for m in UTF16_RUN_RE.finditer(data):
        text = m.group()[::2].decode("ascii")
        stray = 1 if STRAY_LETTER_RE.match(text) else 0
        runs.append((m.start() + 2 * stray, text[stray:]))
    return sorted(runs)


def _inside(path: str, root_real: str) -> bool:
    real = os.path.realpath(path)
    return real == root_real or real.startswith(root_real.rstrip(os.sep) + os.sep)


def iter_files(root: str, exts, max_bytes: int, skipped: dict):
    """Yield regular files under root. Never follows a symlink out of the scanned tree
    (extracted firmware roots are full of absolute links into the analyst's own /etc,
    /tmp ...) and never opens FIFOs, sockets or device nodes (open().read() on those
    blocks forever or never ends). Skips are tallied in skipped[reason]."""
    if os.path.isfile(root):
        yield root
        return
    root_real = os.path.realpath(root)

    def note_unreadable(error: OSError) -> None:
        skipped["unreadable"].append((error.filename or root, error.strerror or str(error)))

    for dirpath, dirnames, filenames in os.walk(root, onerror=note_unreadable, followlinks=False):
        is_gradle_project = bool(GRADLE_PROJECT_FILES & set(filenames))
        kept = []
        for d in dirnames:
            if d in SKIP_DIRS and (d not in GRADLE_ONLY_DIRS or is_gradle_project):
                skipped["dirs"][d] = skipped["dirs"].get(d, 0) + 1
            else:
                kept.append(d)
        dirnames[:] = kept
        for fn in filenames:
            ext = os.path.splitext(fn)[1].lower()
            if exts is not None and ext not in exts:
                skipped["extensions"][ext] = skipped["extensions"].get(ext, 0) + 1
                continue
            path = os.path.join(dirpath, fn)
            try:
                st = os.lstat(path)
                if stat.S_ISLNK(st.st_mode):
                    if not _inside(path, root_real):
                        skipped["symlink_out_of_tree"].append(path)
                        continue
                    if not os.path.exists(path):   # a link to nothing holds nothing to scan
                        continue
                    st = os.stat(path)    # in-tree link: judge what it points at
                if not stat.S_ISREG(st.st_mode):
                    skipped["special"].append(path)
                    continue
                if st.st_size > max_bytes:
                    skipped["large"].append(path)
                    continue
            except OSError as error:
                skipped["unreadable"].append((path, error.strerror or str(error)))
                continue
            yield path


def tally_text(counts: dict, shown: int = 6) -> str:
    """The highest counts of a tally as ".so x12, .cgi x3, +4 more"."""
    ordered = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    return ", ".join(["%s x%d" % item for item in ordered[:shown]] + (["+%d more" % (len(ordered) - shown)] if len(ordered) > shown else []))


def use_utf8_output() -> None:
    """Windows pipes default to the ANSI code page; strings taken from a target may not fit it."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")


def main(argv=None) -> int:
    use_utf8_output()
    ap = argparse.ArgumentParser(description="Extract an app's network/crypto surface from a source tree.")
    ap.add_argument("path", help="directory (e.g. jadx output) or a single file")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--ext", help="comma-separated extensions to include (default: a built-in text/code set)")
    ap.add_argument("--all-ext", action="store_true", help="scan every file regardless of extension")
    ap.add_argument("--max-bytes", type=int, default=25_000_000, help="skip files larger than this (default 25MB)")
    ap.add_argument("--show-secrets", action="store_true", help="print secret-shaped strings in full (masked by default)")
    ap.add_argument("--keep-noise", action="store_true", help="keep well-known schema/doc/library hosts and dotted names that may be no host")
    ap.add_argument("--top", type=int, default=20, help="entries shown per category in the text report (default 20)")
    args = ap.parse_args(argv)

    if not os.path.exists(args.path):
        print("error: no such path: %s" % args.path, file=sys.stderr)
        return 2
    if args.all_ext:
        exts = None
    elif args.ext:
        exts = {e if e.startswith(".") else "." + e for e in args.ext.lower().split(",")}
    else:
        exts = DEFAULT_EXT

    base = args.path if os.path.isdir(args.path) else (os.path.dirname(args.path) or ".")
    res, n = Results(), 0
    skipped_all = {"large": [], "special": [], "symlink_out_of_tree": [], "unreadable": [], "dirs": {}, "extensions": {}}
    skipped = skipped_all["large"]
    binary_files = 0
    for path in iter_files(args.path, exts, args.max_bytes, skipped_all):
        try:
            with open(path, "rb") as f:
                data = f.read()
        except OSError as error:   # locked by another process, no read right, or a path too long for the PC
            skipped_all["unreadable"].append((path, error.strerror or str(error)))
            continue
        n += 1
        rel = os.path.relpath(path, base).replace("\\", "/")
        text = decode_wide_text(data)
        if text is None and b"\0" in data[:BINARY_PEEK_BYTES]:
            binary_files += 1
            runs = printable_runs(data)
            if not runs:
                continue
            scan_text("\n".join(run for _, run in runs), rel, False, res, args.keep_noise, [offset for offset, _ in runs])
            continue
        if text is None:
            text = data.decode("utf-8", errors="replace")
        scan_text(text, rel, os.path.splitext(path)[1].lower() in CODE_EXT, res, args.keep_noise)

    unreadable = skipped_all["unreadable"]
    if unreadable and unreadable[0][0] == args.path:   # the target itself
        print("error: cannot read %s: %s" % unreadable[0], file=sys.stderr)
        return 2
    findings = res.data
    hidden = {host: len(addresses) for host, addresses in sorted(res.hidden.items())}
    if not args.show_secrets:
        findings = redact_findings(findings)

    if args.json:
        print(json.dumps({"files_scanned": n, "skipped_large": len(skipped),
                          "skipped_unreadable": len(unreadable),
                          "skipped_special": len(skipped_all["special"]),
                          "skipped_symlink_out_of_tree": len(skipped_all["symlink_out_of_tree"]),
                          "skipped_dirs": skipped_all["dirs"], "skipped_extensions": skipped_all["extensions"],
                          "binary_files_scanned_as_strings": binary_files,
                          "hidden_well_known": hidden, "findings": findings}, indent=2))
        return 0

    titles = {
        "endpoint": "Declared endpoints (annotations / client calls)", "url": "URLs (http/https/ws)",
        "host": "Hostnames in string literals", "api_path": "API path templates",
        "net_lib": "Networking libraries", "auth_header": "Auth / header markers",
        "crypto": "Crypto markers",
        "secret_ish": "Secret-shaped strings (VERIFY — may be false positives%s)" % ("" if args.show_secrets else "; masked"),
    }
    print("=" * 70)
    print("NETWORK/CRYPTO SURFACE  (%d files scanned%s)" % (n, ", %d skipped as too large" % len(skipped) if skipped else ""))
    print("=" * 70)
    any_hits = False
    for cat, title in titles.items():
        hits = findings.get(cat)
        if not hits:
            continue
        any_hits = True
        print("\n[%s]  %d distinct" % (title, len(hits)))
        # Most-referenced first, capped: this output lands in the agent's context,
        # so show the entries that matter and leave the long tail to --json.
        for val in sorted(hits, key=lambda v: (-len(hits[v]), v))[:args.top]:
            locs = ", ".join(hits[val][:3])
            more = "" if len(hits[val]) <= 3 else " (+%d more)" % (len(hits[val]) - 3)
            shown = val if len(val) <= 100 else val[:97] + "..."
            print("  %s\n      %s%s" % (shown, locs, more))
        if len(hits) > args.top:
            print("  ... %d more (full list: --json > endpoints.json, then grep it)" % (len(hits) - args.top))
    if not any_hits:
        print("\nNo network/crypto markers found. If this was a binary, decompile or extract it "
              "first (parts/native.md or parts/managed.md), then re-run on the output directory.")
    if unreadable:
        print("\nnote: could not read %d file(s) or folder(s), so the scan is not complete, e.g. %s: %s" % ((len(unreadable),) + unreadable[0]))
    if skipped:
        print("\nnote: skipped %d file(s) over --max-bytes, e.g. %s" % (len(skipped), skipped[0]))
    if skipped_all["dirs"]:
        print("note: skipped folders: " + ", ".join("%s x%d" % item for item in sorted(skipped_all["dirs"].items())))
    if skipped_all["extensions"]:
        print("note: skipped %d file(s) by extension: %s; --all-ext scans them"
              % (sum(skipped_all["extensions"].values()), tally_text({ext or "(none)": n for ext, n in skipped_all["extensions"].items()})))
    if hidden:
        print("note: %d well-known address(es) hidden: %s; --keep-noise shows them" % (sum(hidden.values()), tally_text(hidden)))
    if binary_files:
        print("note: %d binary file(s) scanned as printable strings only (ASCII and UTF-16); hits show file@0xOFFSET" % binary_files)
    if skipped_all["special"]:
        print("note: skipped %d non-regular file(s) (FIFO/socket/device), e.g. %s"
              % (len(skipped_all["special"]), skipped_all["special"][0]))
    if skipped_all["symlink_out_of_tree"]:
        print("note: skipped %d symlink(s) pointing outside the scanned tree, e.g. %s"
              % (len(skipped_all["symlink_out_of_tree"]), skipped_all["symlink_out_of_tree"][0]))
    print("\n" + "-" * 70)
    print("Leads, not conclusions: confirm each against the code or live traffic.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
