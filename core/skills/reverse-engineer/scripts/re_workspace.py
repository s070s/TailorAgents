#!/usr/bin/env python3
"""Create the reverse-engineering workspace of a target (SKILL.md).

    uv run --no-project python -I re_workspace.py init <target-path> [--repo DIR] [--name LABEL] [--pattern GLOB ...] [--temp-name NAME]
                                                       [--json]

What `init` does (safe to run again):
  - .agents/project/re/ in the repo (default: the current folder) gets STATE.md, FINDINGS.md, CONTRACT.md
    and PARITY.md from ../templates; a file that exists is never overwritten.
  - <temp>/re/<target-name>/ is created for copies, dumps and decompiled code, with an empty ghidra/ in it:
    analyzeHeadless does not make its project folder and stops without it. When the target itself is that path, the
    scratch folder is <target-name>-work, so nothing written there changes the target
    (<temp> = %TEMP%\\<NAME> on Windows, $TMPDIR/<NAME> elsewhere; NAME = --temp-name, default
    {{agents:temp-name}}, this client's temp folder).
  - The SHA-256 of the target (a file; for a folder, a hash over its relative paths and file hashes) is
    recorded in .agents/project/re/targets.json: {"targets": [{"name", "path", "sha256", "size", "patterns": [...]}]}
    ("size" in bytes, only for a file: by size and hash the git guard knows a renamed copy).
    A link, also one to a folder, counts by its link text; pipes, devices and sockets are skipped and counted; a
    folder that cannot be listed stops the run. When the target changed since the last init, the old and new hash are
    printed and the "- SHA-256:" line of STATE.md is updated.
  - Another file of the same name (another path and other content, say a second build) is refused until --name gives it
    a label of its own for the entry, the scratch folder and STATE.md. Later runs find the entry by the path.
  - The target's ignore patterns are added to the repo's .gitignore (each line only once): `/<repo-relative path>`
    (escaped) for a target inside the repo, nothing for one outside it unless --pattern is given.

Exit code: 0 done, 2 cannot do it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
import tempfile

TEMPLATE_NAMES = ("STATE.md", "FINDINGS.md", "CONTRACT.md", "PARITY.md")
WORKSPACE_RELATIVE = os.path.join(".agents", "project", "re")
CHUNK_BYTES = 1 << 20
JUNCTION_TAG = 0xA0000003                                    # stat.IO_REPARSE_TAG_MOUNT_POINT, which only Windows has
GITIGNORE_HEADING = "# reverse-engineering targets (re_workspace.py)"
DEFAULT_TEMP_NAME = "{{agents:temp-name}}"
GHIDRA_PROJECT_FOLDER = "ghidra"                             # named in the export commands of parts/native.md
LABEL_RE = re.compile(r"""(?!\.)[^\\/:*?"<>|\x00-\x1f]*[^\\/:*?"<>|\x00-\x1f. ]""")   # a folder name Windows takes as it is
STATE_HASH_LINE_RE = re.compile(r"^(- SHA-256: )(.*?)(\r?)$", re.MULTILINE)


def temp_root(temp_name: str = DEFAULT_TEMP_NAME) -> str:
    if os.name == "nt":
        base = os.environ.get("TEMP") or os.environ.get("TMP") or tempfile.gettempdir()
    else:
        base = os.environ.get("TMPDIR") or "/tmp"
    return os.path.join(base, temp_name)


def sha256_of_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK_BYTES), b""):
            digest.update(chunk)
    return digest.hexdigest()


def is_link(path: str) -> bool:
    """True for a symlink and for a Windows junction, which os.path.islink does not know."""
    return os.path.islink(path) or getattr(os.lstat(path), "st_reparse_tag", 0) == JUNCTION_TAG


def stop_walk(error: OSError) -> None:
    """os.walk leaves out a folder it cannot list without a word; the hash would not cover it."""
    raise error


def sha256_of_folder(path: str) -> tuple[str, int]:
    """(hash, number of skipped entries): a regular file counts by content, a link (to a folder too) by its link text
    (a dangling one is fine); pipes, devices and sockets are skipped."""
    digest = hashlib.sha256()
    entries = []
    skipped = 0
    for current, folders, names in os.walk(path, onerror=stop_walk):
        links = [name for name in folders if is_link(os.path.join(current, name))]
        folders[:] = [name for name in folders if name not in links]
        for name in links + names:
            full = os.path.join(current, name)
            linked = is_link(full)
            if linked or stat.S_ISREG(os.lstat(full).st_mode):
                entries.append((os.path.relpath(full, path).replace(os.sep, "/"), full, linked))
            else:
                skipped += 1
    for relative, full, linked in sorted(entries):
        content_hash = "link:" + os.readlink(full) if linked else sha256_of_file(full)
        digest.update(f"{relative}\0{content_hash}\n".encode("utf-8"))
    return digest.hexdigest(), skipped


GITIGNORE_SPECIAL = "\\[]*?!# "


def escape_gitignore(text: str) -> str:
    """Backslash-escape what .gitignore reads as syntax."""
    return "".join("\\" + char if char in GITIGNORE_SPECIAL else char for char in text)


def default_patterns(target: str, repo: str) -> list[str]:
    """A rooted pattern for a target inside the repo; nothing for one outside (a bare name would hit other paths)."""
    target_real, repo_real = os.path.realpath(target), os.path.realpath(repo)
    try:
        if os.path.commonpath([target_real, repo_real]) != repo_real or target_real == repo_real:
            return []
    except ValueError:                                       # another drive
        return []
    relative = os.path.relpath(target_real, repo_real).replace(os.sep, "/")
    return ["/" + escape_gitignore(relative) + ("/" if os.path.isdir(target) else "")]


def holds(folder: str, path: str) -> bool:
    """True when path is folder or lies in it."""
    folder, path = (os.path.normcase(os.path.realpath(item)) for item in (folder, path))
    try:
        return os.path.commonpath([folder, path]) == folder
    except ValueError:                                       # another drive
        return False


def path_for_notes(target: str, repo: str) -> str:
    """The target's path as targets.json keeps it: relative to the repo, or from the home folder on as ~/..., because
    the file may be committed and a full path often holds the user name."""
    real = os.path.realpath(target)
    for base, prefix in ((repo, ""), (os.path.expanduser("~"), "~/")):
        if holds(base, real):
            return prefix + os.path.relpath(real, os.path.realpath(base)).replace(os.sep, "/")
    return real.replace(os.sep, "/")


def same_name(name_a, name_b: str) -> bool:
    return isinstance(name_a, str) and os.path.normcase(name_a) == os.path.normcase(name_b)


def find_entry(targets: list, label: str | None, basename: str, path: str) -> tuple[str, dict | None]:
    """(name, entry or None) of this target: the entry of the label or file name, or without a label the one with its path."""
    name = label or basename
    entry = next((item for item in targets if same_name(item.get("name"), name)), None)
    if label is None and (entry is None or not same_name(entry.get("path"), path)):
        entry = next((item for item in targets if same_name(item.get("path"), path)), entry)
    return (entry["name"] if entry else name), entry


def scratch_folder(target: str, name: str, temp_name: str) -> str:
    """<temp>/re/<name>, or <name>-work when a file or the target itself has that path. A target inside its scratch
    folder is fine: the hash covers only the target."""
    root = os.path.join(temp_root(temp_name), "re")
    if holds(target, root):
        raise ValueError(f"the target holds the scratch root {root}: name the folder of one target in it")
    scratch = os.path.join(root, name)
    return scratch + "-work" if holds(target, scratch) or os.path.isfile(scratch) else scratch


def copy_templates(templates_dir: str, workspace_dir: str, substitutions: dict[str, str]) -> list[str]:
    created = []
    os.makedirs(workspace_dir, exist_ok=True)
    for name in TEMPLATE_NAMES:
        destination = os.path.join(workspace_dir, name)
        if os.path.exists(destination):
            continue
        with open(os.path.join(templates_dir, name), encoding="utf-8", newline="") as handle:
            text = handle.read()
        for placeholder, value in substitutions.items():
            text = text.replace(placeholder, value)
        with open(destination, "w", encoding="utf-8", newline="") as handle:
            handle.write(text)
        created.append(name)
    return created


def read_targets(targets_path: str) -> dict:
    if not os.path.isfile(targets_path):
        return {"targets": []}
    with open(targets_path, encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data.get("targets"), list):
        raise ValueError(f"{targets_path} has no targets list")
    return data


def update_targets(targets_path: str, data: dict, entry: dict | None, new: dict) -> str | None:
    """Write the target's entry; returns the hash the entry held before when it differs from the new one."""
    old_sha256 = entry.get("sha256") if entry else None
    if entry is None:
        data["targets"].append(new)
    else:
        patterns = list(dict.fromkeys(list(entry.get("patterns", [])) + new["patterns"]))
        # a size left from a time when the target was a file goes: a folder has none
        merged = {**{key: value for key, value in entry.items() if key != "size"}, **new, "patterns": patterns}
        entry.clear()
        entry.update({key: merged[key] for key in dict.fromkeys([*new, *merged])})
    with open(targets_path, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(data, handle, indent=2)
        handle.write("\n")
    return old_sha256 if old_sha256 and old_sha256 != new["sha256"] else None


def refresh_state_hash(state_path: str, old_sha256: str, new_sha256: str) -> bool:
    """Replace the "- SHA-256:" line of STATE.md only when it still holds the old hash."""
    if not os.path.isfile(state_path):
        return False
    with open(state_path, encoding="utf-8", newline="") as handle:
        text = handle.read()
    match = STATE_HASH_LINE_RE.search(text)
    if not match or match.group(2) != old_sha256:
        return False
    text = text[:match.start(2)] + new_sha256 + text[match.end(2):]
    with open(state_path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)
    return True


def state_names(state_path: str, name: str) -> bool:
    """True when STATE.md holds the target's name as a whole word."""
    with open(state_path, encoding="utf-8", errors="replace") as handle:
        return re.search(rf"(?<![\w.-]){re.escape(name)}(?![\w-]|\.\w)", handle.read()) is not None


def append_gitignore(gitignore_path: str, patterns: list[str]) -> list[str]:
    text = ""
    if os.path.isfile(gitignore_path):
        with open(gitignore_path, encoding="utf-8", newline="") as handle:
            text = handle.read()
    newline = "\r\n" if "\r\n" in text else "\n"
    present = {line.strip() for line in text.splitlines()}
    added = [pattern for pattern in patterns if pattern not in present]
    if not added:
        return []
    prefix = "" if not text or text.endswith("\n") else newline
    heading = [] if GITIGNORE_HEADING in present else [GITIGNORE_HEADING]
    with open(gitignore_path, "a", encoding="utf-8", newline="") as handle:
        handle.write(prefix + "".join(line + newline for line in heading + added))
    return added


def init(target: str, repo: str, extra_patterns: list[str], temp_name: str = DEFAULT_TEMP_NAME,
         label: str | None = None) -> dict:
    if label is not None and not LABEL_RE.fullmatch(label):
        raise ValueError(f"--name must be a plain folder name: {label!r}")
    if not os.path.exists(target):
        raise FileNotFoundError(f"target not found: {target}")
    if not os.path.isdir(repo):
        raise FileNotFoundError(f"repo folder not found: {repo}")
    workspace_dir = os.path.join(repo, WORKSPACE_RELATIVE)
    targets_path = os.path.join(workspace_dir, "targets.json")
    targets, path = read_targets(targets_path), path_for_notes(target, repo)
    name, entry = find_entry(targets["targets"], label, os.path.basename(os.path.normpath(os.path.abspath(target))), path)
    skipped_special = 0
    if os.path.isdir(target):
        sha256, skipped_special = sha256_of_folder(target)
        size = {}
    else:
        sha256 = sha256_of_file(target)
        size = {"size": os.path.getsize(target)}
    patterns = list(dict.fromkeys(default_patterns(os.path.abspath(target), repo) + extra_patterns))

    # an entry without a path was written before the path was kept; the same content elsewhere is the same target, moved
    if entry and entry.get("path") and not same_name(entry["path"], path) and entry.get("sha256") != sha256:
        raise ValueError(f"{name} in targets.json is another target ({entry['path']}): pass --name <label> to add this one "
                         "(a second build, say), or delete the \"path\" line of that entry when it is the same target, moved")

    scratch_dir = scratch_folder(target, name, temp_name)
    os.makedirs(os.path.join(scratch_dir, GHIDRA_PROJECT_FOLDER), exist_ok=True)

    templates_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "templates")
    created = copy_templates(templates_dir, workspace_dir, {
        "<temp>/re/<target-name>/": f"<temp>/re/{os.path.basename(scratch_dir)}/", "<target-name>": name, "<sha256>": sha256})
    old_sha256 = update_targets(targets_path, targets, entry, {"name": name, "path": path, "sha256": sha256, **size, "patterns": patterns})
    state_path = os.path.join(workspace_dir, "STATE.md")
    state_updated = bool(old_sha256) and refresh_state_hash(state_path, old_sha256, sha256)
    ignored = append_gitignore(os.path.join(repo, ".gitignore"), patterns)
    return {"name": name, "sha256": sha256, "patterns": patterns, "workspace": workspace_dir,
            "scratch": scratch_dir, "created": created, "gitignore_added": ignored,
            "changed_from": old_sha256, "state_hash_updated": state_updated,
            "in_state": state_names(state_path, name), "skipped_special": skipped_special}


def use_utf8_output() -> None:
    """Windows pipes default to the ANSI code page; the name of a target may not fit it."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")


def main() -> int:
    use_utf8_output()
    parser = argparse.ArgumentParser(description="Reverse-engineering workspace of a target.")
    sub = parser.add_subparsers(dest="command", required=True)
    init_parser = sub.add_parser("init")
    init_parser.add_argument("target")
    init_parser.add_argument("--repo", default=".", help="repo root (default: current folder)")
    init_parser.add_argument("--name", help="label of the target in the workspace (default: its file name); a second target "
                                             "with the same file name needs one")
    init_parser.add_argument("--pattern", action="append", default=[], help="extra ignore pattern (repeatable)")
    init_parser.add_argument("--temp-name", default=DEFAULT_TEMP_NAME,
                             help="the client's temp folder name under <temp> (default: {{agents:temp-name}})")
    init_parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        result = init(args.target, os.path.abspath(args.repo), args.pattern, args.temp_name, args.name)
    except (OSError, ValueError) as error:
        print(f"cannot init: {error}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"target {result['name']} sha256 {result['sha256']}")
        print(f"workspace {result['workspace']} (new: {', '.join(result['created']) or 'none'})")
        if result["changed_from"]:
            print(f"target changed: {result['changed_from']} -> {result['sha256']}"
                  + ("; STATE.md SHA-256 line updated" if result["state_hash_updated"] else "; STATE.md not touched, update its SHA-256 line"))
        if not result["in_state"]:
            print(f"STATE.md does not name {result['name']}: add its name, SHA-256 and scratch folder there")
        if result["skipped_special"]:
            print(f"skipped {result['skipped_special']} special files (pipes, devices, sockets) in the hash")
        print(f"scratch {result['scratch']}")
        print(f"gitignore added: {', '.join(result['gitignore_added']) or 'nothing'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
