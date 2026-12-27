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
# 1000 characters. Without quotes, or with no closing quote in reach: up to the next separator.
SECRET_VALUE = (r"""(?:(?P<quote>\\{0,3}["'])(?:(?!(?P=quote))(?:\\[^\r\n]|[^\\\r\n]|\\\Z)){1,1000}(?=(?P=quote)|[\r\n]|\Z)"""
                r"""|(?P<open>\\{0,3}["'])?[^\s"'&;,<]+)""")
# "password=hunter2", "api_key: abc", 'dbPassword' => 'x y', cfg['password'] = 'x': the name and its separator stay, the value goes.
KEYWORD_VALUE_RE = re.compile("(" + SECRET_NAME + r"""\w{0,20}\\{0,3}["'>]?\]?\s{0,3}[=:]{1,2}>?\s{0,3})""" + SECRET_VALUE, re.I)
# The name is itself a value: <add key="SmtpPassword" value="x"/>, {"name":"DB_PASSWORD","value":"x"}.
NAMED_VALUE_RE = re.compile("(" + SECRET_NAME + r"""[\w.:\-]{0,40}\\{0,3}["'][^<>{}]{0,100}?\bvalue\\{0,3}["']?\s{0,3}[=:]\s{0,3})"""
                            + SECRET_VALUE, re.I)
# <dbPassword>x y</dbPassword>, and in a plist on one line <key>dbPassword</key><string>x y</string>
ELEMENT_VALUE_RE = re.compile("(" + SECRET_NAME + r"\w{0,20}(?:</key>\s{0,3}<string)?>)[^<\r\n]{1,1000}(?=</)", re.I)
# The first word after the name, even without "=" or ":" (set api_key "value"). Only for text shown because it holds such
# a name; what redact() has masked stays as it is.
KEYWORD_FOLLOWER_RE = re.compile("(" + SECRET_NAME + r"""\w{0,20}(?!\w)(?:\\{0,3}["'>]\]?|(?!\\{0,3}["'>]))\s{0,3}(?:[=:]{1,2}>?)?\s{0,3}<?)"""
                                 r"""(?![*=:>])""" + SECRET_VALUE, re.I)
# One-line PEM (escaped backslash-n, as in a service-account JSON): everything after the BEGIN header goes, up to the END.
PEM_INLINE_RE = re.compile(r"(-----BEGIN [A-Z ]*PRIVATE KEY-----)(?:(?!-----END ).)*(-----END [A-Z ]*PRIVATE KEY-----)?")
BEARER_RE = re.compile(r"(\bBearer\s+)[A-Za-z0-9._~+/=\-]{12,}", re.I)
BASIC_RE = re.compile(r"(\bBasic\s+)([A-Za-z0-9+/]{8,}={0,2})", re.I)

# Token shapes, each with the label its mask shows. The JWT branch may not start inside a longer [\w-] run:
# with only \b, every "-eyJ" in one long run was a fresh start that rescanned the whole run.
SECRET_SHAPES = [
    ("AKIA", r"AKIA[0-9A-Z]{16}"),
    ("AIza", r"AIza[0-9A-Za-z_\-]{35}"),
    ("sk_live", r"sk_live_[0-9A-Za-z]{10,}"),
    ("sk-", r"(?<![\w-])sk-[0-9A-Za-z_\-]{20,}"),
    ("gh_token", r"gh[pousr]_[0-9A-Za-z]{30,}"),
    ("github_pat", r"github_pat_[0-9A-Za-z_]{20,}"),
    ("xox", r"xox[baprs]-[0-9A-Za-z-]{10,}"),
    ("jwt", r"(?<![\w-])eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
]
SECRET_SHAPE_RE = re.compile(r"\b(%s)" % "|".join(pattern for _, pattern in SECRET_SHAPES))   # group 1 = the whole token
SECRET_SHAPE_LABELS = [(label, re.compile(pattern)) for label, pattern in SECRET_SHAPES]
PEM_BEGIN_RE = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")
PEM_END_RE = re.compile(r"-----END [A-Z ]*PRIVATE KEY-----")
REDACTED = "***"


def mask_shape(match: re.Match) -> str:
    """Kind of a token-shaped value, e.g. 'AKIA***'; no character of the value itself. No spaces or
    brackets, so a URL that holds the token stays one URL."""
    value = match.group(1)
    label = next(label for label, pattern in SECRET_SHAPE_LABELS if pattern.fullmatch(value))
    return label + REDACTED


def mask_value(match: re.Match) -> str:
    """The name, the separator and an opening quote stay, the value goes (SECRET_VALUE)."""
    return match.group(1) + (match.group("quote") or match.group("open") or "") + REDACTED


def is_basic_login(value: str) -> bool:
    """True when the word after "Basic" decodes to user:password; "Basic authentication" does not."""
    try:
        return b":" in base64.b64decode(value[:len(value) // 4 * 4])
    except binascii.Error:
        return False


def holds_login_header(text: str) -> bool:
    """An Authorization value: Bearer with a token, or Basic with a login."""
    return BEARER_RE.search(text) is not None or any(is_basic_login(m.group(2)) for m in BASIC_RE.finditer(text))


def holds_secret_name(text: str) -> bool:
    lowered = text.lower()
    return any(stem in lowered for stem in SECRET_NAME_STEMS) and SECRET_NAME_RE.search(text) is not None


def redact(text: str) -> str:
    """Hide secrets inside any printed value (URLs included): the userinfo password or token-shaped
    username, the value of a secret-named query parameter or fragment field, the value of a secret name
    ('name=value', attribute pairs, elements), Bearer tokens, Basic logins and every token shape. Host and path
    stay readable."""
    text = PEM_INLINE_RE.sub(lambda m: m.group(1) + REDACTED + (m.group(2) or ""), text)
    text = URL_USERINFO_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = URL_TOKEN_USER_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = SECRET_PARAM_RE.sub(lambda m: m.group(1) + REDACTED, text)
    if holds_secret_name(text):
        text = KEYWORD_VALUE_RE.sub(mask_value, text)
        text = NAMED_VALUE_RE.sub(mask_value, text)
        text = ELEMENT_VALUE_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = BEARER_RE.sub(lambda m: m.group(1) + REDACTED, text)
    text = BASIC_RE.sub(lambda m: m.group(1) + REDACTED if is_basic_login(m.group(2)) else m.group(0), text)
    return SECRET_SHAPE_RE.sub(mask_shape, text)


def drop_private_key_bodies(lines: list[str]) -> list[str]:
    """Keep the BEGIN line, drop every line up to and including the matching END line of a private key."""
    kept, inside = [], False
    for line in lines:
        if inside:
            inside = PEM_END_RE.search(line) is None
            continue
        kept.append(line)
        if PEM_BEGIN_RE.search(line) and not PEM_END_RE.search(line):
            inside = True
    return kept
