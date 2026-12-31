# Copyright 2026 reverse-engineering skill contributors
# (https://github.com/EncidXVII/claude-reverse-engineering-skill). Licensed under the Apache
# License, Version 2.0; the full text is in docs/THIRD-PARTY-NOTICES.md of TailorAgents.
# Modified for TailorAgents, 2026-11-24: token shapes moved here from extract_endpoints.py and
# extended; the rest of the redaction was added.
"""Shared secret redaction for triage.py and extract_endpoints.py (one source, so the two never drift).

Both scripts load this file by path (importlib, from their own folder) because `python -I` removes the
script folder from sys.path. Masks show only the kind of a value (e.g. AKIA***), never its length or any of its characters.
"""
from __future__ import annotations

import base64
import binascii
import re

# A query or fragment parameter whose name contains one of these words has its value masked
# (api_token, x-api-key, sessionToken, oauth_signature, passwd ...); the name length is capped against backtracking.
SECRET_PARAM_WORDS = ("token", "key", "secret", "pass", "pwd", "sig", "auth", "credential", "session", "jwt",
                      "assertion", "code")
URL_USERINFO_RE = re.compile(r"(://[^/\s:@?#]*:)[^/\s?#]+(?=@)")
URL_TOKEN_USER_RE = re.compile(r"(://)[^/\s:@?#]{16,}(?=@)")   # a token used as the username; git@ stays
# An address whose last path part is the credential: Slack and Discord webhooks, Telegram bot calls. The slashes may be escaped.
SLASH = r"\\{0,3}/"
URL_PATH_SECRET_RE = re.compile(r"(\bhooks\.slack\.com%(s)s(?:services|workflows|triggers)%(s)s(?:[\w\-]{1,40}%(s)s){1,4}"
                                r"|\bdiscord(?:app)?\.com%(s)sapi%(s)s(?:v\d+%(s)s)?webhooks%(s)s\d+%(s)s"
                                r"|\bbot\d{5,}(?::|%%3A)(?=[\w\-]{10}))[\w\-]+" % {"s": SLASH}, re.I)
SECRET_PARAM_RE = re.compile(r"([?&;#][\w.\-\[\]]{0,40}?(?:%s)[\w.\-\[\]]{0,40}=)[^&#\s\"']+"
                             % "|".join(SECRET_PARAM_WORDS), re.I)
# A name that holds a secret, wherever it stands in a longer name (clientSecret, DB_PASSWORD, userAccessToken); also what
# triage.py calls secret-ish. Plain "token", "key" and "code" are left out: PublicKeyToken=... and the like are harmless.
# Every branch holds one of the stems; looking for those first keeps large files fast.
SECRET_NAME_STEMS = ("key", "pass", "pwd", "secret", "credential", "connection", "token")
SECRET_NAME = (r"(?:(?:api|access|account|private|secret|encryption|signing)[_-]?key|password|passwd|passphrase|passcode|pwd"
               r"|(?<=_)pass(?![a-z])|secret|credential|connection[_-]?string"
               r"|(?:access|auth|refresh|session|bearer|security|private|api|(?<!val)id)[_-]?token)")
SECRET_NAME_RE = re.compile(SECRET_NAME, re.I)
# The value behind such a name. In quotes (escaped ones too): up to the closing quote or the end of the line, at most
# 1000 characters. Without quotes, or with no closing quote in reach: up to the next separator. In every pattern below the
# value is what follows the last group; secret_spans() relies on that.
SECRET_VALUE = (r"""(?:(?P<quote>\\{0,3}["'])(?:(?!(?P=quote))(?:\\[^\r\n]|[^\\\r\n]|\\\Z)){1,1000}(?=(?P=quote)|[\r\n]|\Z)"""
                r"""|(?P<open>\\{0,3}["'])?[^\s"'&;,<]+)""")
# "password=hunter2", "api_key: abc", 'dbPassword' => 'x y', cfg['password'] = 'x': the name and its separator stay, the value goes.
KEYWORD_VALUE_RE = re.compile("(" + SECRET_NAME + r"""\w{0,60}\\{0,3}["'>]?\]?\s{0,3}[=:]{1,2}>?\s{0,3})""" + SECRET_VALUE, re.I)
# The name is itself a value: <add key="SmtpPassword" value="x"/>, {"name":"DB_PASSWORD","value":"x"}.
NAMED_VALUE_RE = re.compile("(" + SECRET_NAME + r"""[\w.:\-]{0,60}\\{0,3}["'][^<>{}]{0,100}?\bvalue\\{0,3}["']?\s{0,3}[=:]\s{0,3})"""
                            + SECRET_VALUE, re.I)
# <dbPassword>x y</dbPassword>, and in a plist on one line <key>dbPassword</key><string>x y</string>
ELEMENT_VALUE_RE = re.compile("(" + SECRET_NAME + r"\w{0,60}(?:</key>\s{0,3}<string)?>)[^<\r\n]{1,1000}(?=</)", re.I)
# The first word after the name, even without "=" or ":" (set api_key "value"). Only for text shown because it holds such
# a name: redact(text, followers=True).
KEYWORD_FOLLOWER_RE = re.compile("((?P<word>" + SECRET_NAME + r""")\w{0,60}(?!\w)(?:\\{0,3}["'>]\]?|(?!\\{0,3}["'>]))\s{0,3}(?:[=:]{1,2}>?)?\s{0,3}<?)"""
                                 r"""(?![*=:>])""" + SECRET_VALUE, re.I)
# One-line PEM (escaped backslash-n, as in a service-account JSON): everything after the BEGIN header goes, up to the END.
PEM_INLINE_RE = re.compile(r"(-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----)(?:(?!-----END ).)*(-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----)?")
BEARER_RE = re.compile(r"(\bBearer\s+)[A-Za-z0-9._~+/=\-]{12,}", re.I)
BASIC_RE = re.compile(r"(\bBasic\s+)[A-Za-z0-9+/]{8,}={0,2}", re.I)

# Token shapes, each with the label its mask shows. The JWT branch may not start inside a longer [\w-] run:
# with only \b, every "-eyJ" in one long run was a fresh start that rescanned the whole run.
SECRET_SHAPES = [
    ("AKIA", r"AKIA[0-9A-Z]{16}"),
    ("AIza", r"AIza[0-9A-Za-z_\-]{35}"),
    ("sk_live", r"sk_live_[0-9A-Za-z]{10,}"),
    ("sk_test", r"sk_test_[0-9A-Za-z]{10,}"),
    ("rk_live", r"rk_live_[0-9A-Za-z]{10,}"),
    ("rk_test", r"rk_test_[0-9A-Za-z]{10,}"),
    ("sk-", r"(?<![\w-])sk-[0-9A-Za-z_\-]{20,}"),
    ("gh_token", r"gh[pousr]_[0-9A-Za-z]{30,}"),
    ("github_pat", r"github_pat_[0-9A-Za-z_]{20,}"),
    ("glpat-", r"glpat-[0-9A-Za-z_\-]{20,}"),
    ("npm_", r"npm_[0-9A-Za-z]{36,}"),
    ("telegram", r"\d{8,10}:AA[0-9A-Za-z_\-]{33,}"),
    ("xox", r"xox[baprs]-[0-9A-Za-z-]{10,}"),
    ("jwt", r"(?<![\w-])eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
]
SECRET_SHAPE_RE = re.compile(r"\b(%s)" % "|".join(pattern for _, pattern in SECRET_SHAPES))   # group 1 = the whole token
SECRET_SHAPE_LABELS = [(label, re.compile(pattern)) for label, pattern in SECRET_SHAPES]
PEM_BEGIN_RE = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----")   # " BLOCK": a PGP key
PEM_END_RE = re.compile(r"-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----")
PRIVATE_KEY_HEADER_RE = re.compile(PEM_BEGIN_RE.pattern + r"|PuTTY-User-Key-File-\d:")   # what the reports name as a private key
PGP_BEGIN_RE = re.compile(r"-----BEGIN PGP PRIVATE KEY BLOCK-----")
PGP_HEADER_RE = re.compile(r"\b(?:Version|Comment|Hash|MessageID|Charset): ")   # between the BEGIN line and the body
PUTTY_BODY_RE = re.compile(r"\bPrivate-Lines: \d")   # the line before the body of a PuTTY key
PUTTY_BODY_END = "Private-MAC:"
REDACTED = "***"


def mask_shape(match: re.Match) -> str:
    """Kind of a token-shaped value, e.g. 'AKIA***'; no character of the value itself. No spaces or
    brackets, so a URL that holds the token stays one URL."""
    value = match.group(1)
    label = next(label for label, pattern in SECRET_SHAPE_LABELS if pattern.fullmatch(value))
    return label + REDACTED


def is_basic_login(value: str) -> bool:
    """True when the word after "Basic" decodes to user:password; "Basic authentication" does not."""
    try:
        return b":" in base64.b64decode(value[:len(value) // 4 * 4])
    except binascii.Error:
        return False


def holds_login_header(text: str) -> bool:
    """An Authorization value: Bearer with a token, or Basic with a login."""
    return BEARER_RE.search(text) is not None or any(is_basic_login(text[m.end(1):m.end()]) for m in BASIC_RE.finditer(text))


def holds_secret_name(text: str) -> bool:
    lowered = text.lower()
    return any(stem in lowered for stem in SECRET_NAME_STEMS) and SECRET_NAME_RE.search(text) is not None


def secret_spans(text: str, followers: bool) -> list[tuple[int, int]]:
    """Start and end of every secret value. The search goes on behind the name, not behind the value: in
    {label:"Password:",password:"x"} the first name takes the closing quote for an opening one, and its value
    would hide the second name. Of a value longer than 1000 characters (never a quoted one) only the end can hold a
    name with a value beyond it; skipping the rest keeps a long line fast. Without "=" or ":" the search goes on right
    behind the secret word, because a second name can start in the ending of the first (clientSecret_auth-token x)."""
    patterns = [BEARER_RE, BASIC_RE]
    if holds_secret_name(text):
        patterns += [KEYWORD_VALUE_RE, NAMED_VALUE_RE, ELEMENT_VALUE_RE] + ([KEYWORD_FOLLOWER_RE] if followers else [])
    spans = []
    for pattern in patterns:
        name_group = "word" if pattern is KEYWORD_FOLLOWER_RE else 1
        match = pattern.search(text)
        while match:
            start = max(match.end(group) for group in range(1, pattern.groups + 1))
            if pattern is not BASIC_RE or is_basic_login(text[start:match.end()]):
                spans.append((start, match.end()))
            match = pattern.search(text, max(match.end(name_group), match.end() - 1000))
    return sorted(spans)


def mask_secret_values(text: str, followers: bool) -> str:
    """Every secret value becomes ***; values that overlap become one."""
    parts, done = [], 0
    for start, end in secret_spans(text, followers):
        if start > done:
            parts += [text[done:start], REDACTED]
        done = max(end, done)
    return "".join(parts) + text[done:]


def redact(text: str, followers: bool = False) -> str:
    """Hide secrets inside any printed value (URLs included): the userinfo password or token-shaped
    username, the credential at the end of a webhook address, the value of a secret-named query parameter or
    fragment field, the value of a secret name
    ('name=value', attribute pairs, elements), Bearer tokens, Basic logins and every token shape. Host and path
    stay readable. followers: also the first word after a secret name without "=" or ":"."""
    text = PEM_INLINE_RE.sub(lambda m: m.group(1) + REDACTED + (m.group(2) or ""), text)
    text = URL_USERINFO_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = URL_TOKEN_USER_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = URL_PATH_SECRET_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = SECRET_PARAM_RE.sub(lambda m: m.group(1) + REDACTED, text)
    return SECRET_SHAPE_RE.sub(mask_shape, mask_secret_values(text, followers))


# A line of a key body: base64 alone or with the quotes, commas and plus signs of source code around it, a long base64 run
# in any other wrapping, or a header of an encrypted key. A URL can hold a long run too, but is no key.
KEY_DECORATION_RE = re.compile(r"""\\[nr]|["'`,;()\\+]|(?<!\w)\s+|\s+(?!\w)""")   # a space between two words stays: a sentence is no key
KEY_BASE64_RE = re.compile(r"[A-Za-z0-9/]*={0,2}|=[A-Za-z0-9/]{1,4}")   # the second one: the checksum line of a PGP key
KEY_LONG_RUN_RE = re.compile(r"[A-Za-z0-9+/]{40}")
KEY_SHORT_RUN_RE = re.compile(r"[A-Za-z0-9+/]{24,}")
KEY_HEADER_RE = re.compile(r"\b(?:Proc-Type|DEK-Info):")
MAX_KEY_LINES = 250   # more than the 200 lines of a 16384-bit RSA key


def is_key_material(line: str) -> bool:
    if "://" in line:
        return False
    return (KEY_LONG_RUN_RE.search(line) is not None or KEY_HEADER_RE.search(line) is not None
            or KEY_BASE64_RE.fullmatch(KEY_DECORATION_RE.sub("", line)) is not None)


def holds_short_key_line(line: str) -> bool:
    """A base64 run of 24 characters or more with a digit and letters of both cases: a key wrapped by hand."""
    return "://" not in line and any(re.search(r"\d", run) and re.search("[a-z]", run) and re.search("[A-Z]", run)
                                     for run in KEY_SHORT_RUN_RE.findall(line))


def private_key_end(lines: list[str], start: int) -> int:
    """Index of the first line after the private key whose BEGIN line stands before start. A body that starts at once and has
    its END line goes as a whole, whatever stands between its lines: one of its first lines holds a long base64 run, or two
    hold a short one (one alone may be a name in a program). Otherwise (cut off, or a program that only holds the marker
    text, like GLib) the key ends at the first line that is no key material."""
    if PGP_BEGIN_RE.search(lines[start - 1]):
        while start < len(lines) and PGP_HEADER_RE.search(lines[start]):
            start += 1
    window = lines[start:start + MAX_KEY_LINES]
    marker = next((i for i, line in enumerate(window) if PEM_END_RE.search(line) or PEM_BEGIN_RE.search(line)), None)
    if marker is not None and PEM_END_RE.search(window[marker]):
        first_lines = window[:min(marker, 5)]
        if (any(KEY_LONG_RUN_RE.search(line) and is_key_material(line) for line in first_lines)
                or sum(holds_short_key_line(line) for line in first_lines) >= 2):
            return start + marker + 1
    end = start
    while end < len(lines) and is_key_material(lines[end]):
        end += 1
    return end + 1 if end < len(lines) and PEM_END_RE.search(lines[end]) else end


def drop_private_key_bodies(lines: list[str]) -> list[str]:
    """Keep the BEGIN line of a private key, drop its body and its END line. Of a PuTTY key only the private lines go."""
    kept, position = [], 0
    while position < len(lines):
        line = lines[position]
        kept.append(line)
        position += 1
        if PEM_BEGIN_RE.search(line) and not PEM_END_RE.search(line):
            position = private_key_end(lines, position)
        elif PUTTY_BODY_RE.search(line):
            while position < len(lines) and is_key_material(lines[position]) and PUTTY_BODY_END not in lines[position]:
                position += 1
    return kept
