#!/usr/bin/env python3
"""Parity checks between an original target and a rebuilt one (parts/verify.md).

Subcommands:
    bytes <a> <b>                       two files: equal, or the first difference
    tree <dirA> <dirB>                  two folders: missing, extra and different files. A link, also one to a folder,
                                        counts by its link text; empty folders are only counted in the result.
    run <cases.json> [--tolerance N] [--temp-name NAME] [--inherit-env]
                                        same inputs to both programs; exit code, stdout, written files.
                                        N (default 1e-6) covers numbers with a decimal point or exponent in
                                        stdout; 0 = equal bytes. Whole numbers and written files compare exactly
                                        unless the case sets tolerance_whole_numbers or tolerance_files.
                                        stderr is not compared; its last lines are shown for a program that fails.
                                        Nothing was compared (exit 2) when both programs time out, or both end with 0
                                        and neither writes a declared output, unless the case sets expect_timeout or
                                        expect_missing_outputs.
                                        Work folders: <temp>/<NAME>/re (NAME default {{agents:temp-name}}, this
                                        client's temp folder). The programs get a small environment (PATH, system
                                        folders, TEMP set to their work folder, plus the case's env), not yours:
                                        --inherit-env passes the whole environment. Run an untrusted original
                                        only inside the sandbox of parts/dynamic.md.
    funcs <original> <rebuilt> [--function NAME]   per function through rz-diff (rizin)

Add --parity <id> [--item TEXT] [--status green|yellow|red] [--evidence TEXT] to record the result
as one row of .agents/project/re/PARITY.md (under --repo, default the current folder, which must hold
.agents/project/re or .git). Status green is refused on a difference.

Exit code: 0 match, 1 difference, 2 cannot check.

Usage:
    uv run --no-project python -I parity.py <subcommand> ...
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import math
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import threading
import time

EXIT_MATCH, EXIT_DIFFERENT, EXIT_CANNOT = 0, 1, 2
CONTEXT_BYTES = 16
CHUNK_BYTES = 1 << 20
JUNCTION_TAG = 0xA0000003                                    # stat.IO_REPARSE_TAG_MOUNT_POINT, which only Windows has
TIMEOUT_EXIT_CODE = 124
KILL_WAIT_SECONDS = 5
DEFAULT_TIMEOUT_SECONDS = 30
LOCK_WAIT_SECONDS, LOCK_POLL_SECONDS = 30, 0.05
DEFAULT_TOLERANCE = 1e-6
# Case keys that let the tolerance cover more than decimal numbers in stdout.
WHOLE_NUMBERS_KEY, FILES_KEY = "tolerance_whole_numbers", "tolerance_files"
# Case keys that say a timeout of both programs, or an output neither writes, is what the original does.
EXPECT_TIMEOUT_KEY, EXPECT_MISSING_KEY = "expect_timeout", "expect_missing_outputs"
STDERR_LINES, STDERR_LINE_CHARS, STDERR_TAIL_BYTES = 3, 300, 4096
DEFAULT_TEMP_NAME = "{{agents:temp-name}}"
# What a program under test gets from the environment unless --inherit-env is given (TEMP, TMP and TMPDIR are the work folder).
SAFE_ENV_NAMES = ("PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "SYSTEMDRIVE", "OS", "NUMBER_OF_PROCESSORS",
                  "PROCESSOR_ARCHITECTURE", "LANG", "LC_ALL")
PARITY_RELATIVE_PATH = os.path.join(".agents", "project", "re", "PARITY.md")
# The same text as core/skills/reverse-engineer/templates/PARITY.md (a test compares them).
PARITY_HEADER = (
    "# Parity\n\n"
    "One row per requirement or function. green = matches the original, yellow = partial (gap named "
    "in the evidence), red = differs or not checked yet. Rows are written by `parity.py` (skill `reverse-engineer`).\n\n"
    "| id | item | status | evidence |\n"
    "|---|---|---|---|\n"
)
CELL_END_RE = re.compile(r"(?<!\\)\|")                       # cell() escapes a | inside a cell
NUMBER_RE = re.compile(r"[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?")


def read_head(path: str) -> bytes:
    with open(path, "rb") as handle:
        return handle.read()


# ---------- bytes ----------
def compare_bytes(path_a: str, path_b: str) -> tuple[bool, str]:
    for path in (path_a, path_b):
        if not os.path.isfile(path):
            raise FileNotFoundError(path)
    size_a, size_b = os.path.getsize(path_a), os.path.getsize(path_b)
    offset = 0
    with open(path_a, "rb") as file_a, open(path_b, "rb") as file_b:
        while True:
            chunk_a = file_a.read(CHUNK_BYTES)
            chunk_b = file_b.read(CHUNK_BYTES)
            if chunk_a != chunk_b:
                common = min(len(chunk_a), len(chunk_b))
                index = next((i for i in range(common) if chunk_a[i] != chunk_b[i]), common)
                at = offset + index
                with open(path_a, "rb") as again_a, open(path_b, "rb") as again_b:
                    start = max(0, at - CONTEXT_BYTES)
                    again_a.seek(start)
                    again_b.seek(start)
                    window_a = again_a.read(2 * CONTEXT_BYTES)
                    window_b = again_b.read(2 * CONTEXT_BYTES)
                text = (f"different at offset {at} ({at:#x}); sizes {size_a} and {size_b}\n"
                        f"  a [{start:#x}] " + " ".join(f"{b:02x}" for b in window_a) + "\n"
                        f"  b [{start:#x}] " + " ".join(f"{b:02x}" for b in window_b))
                if at >= min(size_a, size_b):
                    text = f"one file is a prefix of the other; sizes {size_a} and {size_b}; first extra byte at offset {at} ({at:#x})"
                return False, text
            if not chunk_a:
                return True, f"equal ({size_a} bytes)"
            offset += len(chunk_a)


# ---------- tree ----------
def is_link(path: str) -> bool:
    """True for a symlink and for a Windows junction, which os.path.islink does not know."""
    return os.path.islink(path) or getattr(os.lstat(path), "st_reparse_tag", 0) == JUNCTION_TAG


def stop_walk(error: OSError) -> None:
    """os.walk leaves out a folder it cannot list without a word; a compare without it would say nothing about it."""
    raise error


def list_files(root: str) -> tuple[dict[str, str], int, set[str]]:
    """(relative name -> path of every regular file and link, number of skipped pipes, devices and sockets, relative
    names of the empty folders). A link to a folder counts as a link; what lies behind it is not walked."""
    found = {}
    skipped = 0
    empty = set()
    for current, folders, names in os.walk(root, onerror=stop_walk):
        relative = os.path.relpath(current, root).replace(os.sep, "/")
        if not folders and not names and relative != ".":
            empty.add(relative)
        links = [name for name in folders if is_link(os.path.join(current, name))]
        folders[:] = [name for name in folders if name not in links]
        for name in links + names:
            full = os.path.join(current, name)
            if is_link(full) or stat.S_ISREG(os.lstat(full).st_mode):
                found[os.path.relpath(full, root).replace(os.sep, "/")] = full
            else:
                skipped += 1
    return found, skipped, empty


def sha256_of(path: str) -> str:
    """The content hash of a file; a link (to a folder too, also a dangling one) counts by its link text."""
    digest = hashlib.sha256()
    if is_link(path):
        digest.update(b"link:" + os.readlink(path).encode("utf-8", errors="replace"))
        return digest.hexdigest()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK_BYTES), b""):
            digest.update(chunk)
    return digest.hexdigest()


def compare_tree(dir_a: str, dir_b: str) -> tuple[bool, str]:
    for folder in (dir_a, dir_b):
        if not os.path.isdir(folder):
            raise FileNotFoundError(folder)
    (files_a, skipped_a, empty_a), (files_b, skipped_b, empty_b) = list_files(dir_a), list_files(dir_b)
    note = f" (skipped {skipped_a} and {skipped_b} pipes, devices or sockets)" if skipped_a or skipped_b else ""
    if empty_a != empty_b:
        note += f" (empty folders are not compared: {len(empty_a - empty_b)} empty only in A, {len(empty_b - empty_a)} empty only in B)"
    missing = sorted(set(files_a) - set(files_b))
    extra = sorted(set(files_b) - set(files_a))
    different = []
    for name in sorted(set(files_a) & set(files_b)):
        size_a, size_b = os.lstat(files_a[name]).st_size, os.lstat(files_b[name]).st_size
        if size_a != size_b or sha256_of(files_a[name]) != sha256_of(files_b[name]):
            different.append(f"{name} (size {size_a} vs {size_b})")
    lines = [f"missing in B: {name}" for name in missing]
    lines += [f"extra in B: {name}" for name in extra]
    lines += [f"different: {entry}" for entry in different]
    if not lines:
        return True, f"equal ({len(files_a)} files){note}"
    return False, "\n".join(lines) + f"\n{len(missing)} missing, {len(extra)} extra, {len(different)} different{note}"


# ---------- run ----------
def is_whole_number(number: str) -> bool:
    return not any(character in number for character in ".eE")


def numbers_close(text_a: str, text_b: str, tolerance: float, whole_numbers: bool = False) -> bool:
    """Same text around the numbers, and each pair of numbers has the same text or is close. A pair of whole numbers
    (counts, ids) is close only with whole_numbers; a number too large for a float is never close."""
    parts_a, parts_b = NUMBER_RE.split(text_a), NUMBER_RE.split(text_b)
    numbers_a, numbers_b = NUMBER_RE.findall(text_a), NUMBER_RE.findall(text_b)
    if parts_a != parts_b or len(numbers_a) != len(numbers_b):
        return False
    for number_a, number_b in zip(numbers_a, numbers_b):
        if number_a == number_b:
            continue
        if not whole_numbers and is_whole_number(number_a) and is_whole_number(number_b):
            return False
        value_a, value_b = float(number_a), float(number_b)
        if not (math.isfinite(value_a) and math.isfinite(value_b)):
            return False
        if abs(value_a - value_b) > tolerance * max(1.0, abs(value_a), abs(value_b)):
            return False
    return True


def close_content(data_a: bytes, data_b: bytes, tolerance: float, whole_numbers: bool = False) -> bool:
    """True when different bytes are the same text with close numbers; never with tolerance 0."""
    if tolerance == 0:
        return False
    try:
        return numbers_close(data_a.decode("utf-8"), data_b.decode("utf-8"), tolerance, whole_numbers)
    except UnicodeDecodeError:
        return False


def scratch_root(temp_name: str = DEFAULT_TEMP_NAME) -> str:
    """<temp>/<temp_name>/re: %TEMP% on Windows, else $TMPDIR or /tmp."""
    if os.name == "nt":
        base = os.environ.get("TEMP") or os.environ.get("TMP") or tempfile.gettempdir()
    else:
        base = os.environ.get("TMPDIR") or "/tmp"
    root = os.path.join(base, temp_name, "re")
    os.makedirs(root, exist_ok=True)
    return root


def inside_workdir(workdir: str, name: str) -> str:
    """The path of a case file name under the work folder; an absolute name or one leaving it is refused."""
    if not isinstance(name, str) or not name or os.path.isabs(name) or os.path.splitdrive(name)[0]:
        raise ValueError(f"case file name must be a relative path inside the work folder: {name!r}")
    root = os.path.realpath(workdir)
    target = os.path.realpath(os.path.join(root, name))
    if target == root or os.path.commonpath([root, target]) != root:
        raise ValueError(f"case file name leaves the work folder: {name!r}")
    return target


def program_environment(workdir: str, inherit_env: bool) -> dict:
    """The environment of a program under test: yours with --inherit-env, else a short allow-list with the work folder as temp."""
    if inherit_env:
        return dict(os.environ)
    env = {name: value for name, value in os.environ.items() if name.upper() in SAFE_ENV_NAMES}
    env.update({"TEMP": workdir, "TMP": workdir, "TMPDIR": workdir})
    return env


class WindowsJob:
    """A Windows job object for the program: it holds every process the program starts from hold() on, also after the
    program itself has ended, when taskkill /T finds no tree any more. Made before the program starts, so that hold() follows
    the start at once: a child started before it is not in the job, and a program that has already ended cannot be put
    in. For those, and where Windows refuses a job, taskkill is all there is."""

    def __init__(self) -> None:
        import ctypes
        from ctypes import wintypes
        self.kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        self.kernel32.CreateJobObjectW.argtypes = (wintypes.LPVOID, wintypes.LPCWSTR)
        self.kernel32.CreateJobObjectW.restype = wintypes.HANDLE
        self.kernel32.AssignProcessToJobObject.argtypes = (wintypes.HANDLE, wintypes.HANDLE)
        self.kernel32.TerminateJobObject.argtypes = (wintypes.HANDLE, wintypes.UINT)
        self.kernel32.CloseHandle.argtypes = (wintypes.HANDLE,)
        self.handle = self.kernel32.CreateJobObjectW(None, None)

    def hold(self, process: subprocess.Popen) -> None:
        if self.handle:
            self.kernel32.AssignProcessToJobObject(self.handle, int(process._handle))

    def end_processes(self) -> None:
        if self.handle:
            self.kernel32.TerminateJobObject(self.handle, 1)

    def close(self) -> None:
        if self.handle:
            self.kernel32.CloseHandle(self.handle)


def kill_process_tree(process: subprocess.Popen, job: WindowsJob | None) -> None:
    """Kill the program and the children it started: run()'s own timeout kills only the direct process."""
    if job is not None:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(process.pid)], capture_output=True, timeout=KILL_WAIT_SECONDS * 3)
        job.end_processes()
    else:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    process.kill()


def last_lines(handle) -> list[str]:
    """The last lines of text in an open file."""
    handle.seek(max(0, handle.seek(0, os.SEEK_END) - STDERR_TAIL_BYTES))
    lines = [line.strip()[:STDERR_LINE_CHARS] for line in handle.read().decode("utf-8", errors="replace").splitlines()]
    return [line for line in lines if line][-STDERR_LINES:]


def run_with_timeout(command: list[str], workdir: str, env: dict, stdin_bytes: bytes | None, timeout: float) -> dict:
    """Exit code, stdout, the last lines of stderr and whether the timeout ended the program. stderr goes to a file beside
    the work folder: a pipe nobody reads would stop a program that writes much to it."""
    with tempfile.TemporaryFile(dir=os.path.dirname(workdir)) as errors:
        result = run_program_group(command, workdir, env, stdin_bytes, timeout, errors)
        result["stderr"] = last_lines(errors)
        return result


def run_program_group(command: list[str], workdir: str, env: dict, stdin_bytes: bytes | None, timeout: float, errors) -> dict:
    group_options = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if os.name == "nt" else {"start_new_session": True}
    job = WindowsJob() if os.name == "nt" else None
    try:
        process = subprocess.Popen(command, cwd=workdir, env=env, stdout=subprocess.PIPE, stderr=errors,
                                   stdin=subprocess.DEVNULL if stdin_bytes is None else subprocess.PIPE, **group_options)
        if job is not None:
            job.hold(process)
        stdout, _ = process.communicate(input=stdin_bytes, timeout=timeout)
        return {"code": process.returncode, "stdout": stdout, "timed_out": False}
    except subprocess.TimeoutExpired:
        kill_process_tree(process, job)
        try:
            stdout, _ = process.communicate(timeout=KILL_WAIT_SECONDS)
        except subprocess.TimeoutExpired:                    # a child that escaped the kill still holds the pipe
            stdout = b""
            if job is None:                                  # on Windows a thread reads the pipe, and close() would wait for it
                process.stdout.close()
        return {"code": TIMEOUT_EXIT_CODE, "stdout": stdout or b"", "timed_out": True}
    finally:
        if job is not None:
            job.close()


def run_program(command: list[str], case: dict, timeout: float, inherit_env: bool, temp_name: str) -> dict:
    workdir = tempfile.mkdtemp(prefix="parity-", dir=scratch_root(temp_name))
    try:
        for name in case.get("outputs") or []:
            inside_workdir(workdir, name)
        for name, content in (case.get("files") or {}).items():
            target = inside_workdir(workdir, name)
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "wb") as handle:
                handle.write(content.encode("utf-8") if isinstance(content, str) else bytes(content))
        env = {**program_environment(workdir, inherit_env), **(case.get("env") or {})}
        stdin_text = case.get("stdin")
        result = run_with_timeout(command + [str(arg) for arg in case.get("args", [])], workdir, env,
                                  None if stdin_text is None else stdin_text.encode("utf-8"), timeout)
        result["files"] = {}
        for name in case.get("outputs") or []:
            path = inside_workdir(workdir, name)
            result["files"][name] = read_head(path) if os.path.isfile(path) else None
        return result
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def compare_case(case: dict, original: dict, rebuilt: dict, tolerance: float) -> tuple[list[str], list[str], str]:
    """(differences, notes on how the case matched, the case key that allows it when nothing was compared, else "")."""
    problems, within, notes, uncompared = [], [], [], ""
    whole_numbers = bool(case.get(WHOLE_NUMBERS_KEY))

    def compare_output(label: str, data_a: bytes, data_b: bytes, use_tolerance: bool) -> None:
        if data_a == data_b:
            return
        if use_tolerance and close_content(data_a, data_b, tolerance, whole_numbers):
            within.append(label)
            return
        problem = f"{label} differs: " + first_text_difference(data_a, data_b)
        if close_content(data_a, data_b, tolerance, whole_numbers=True):
            # the case keys that would let this pass, so a stated tolerance never stops working without a word
            keys = [] if use_tolerance else [FILES_KEY]
            if not close_content(data_a, data_b, tolerance, whole_numbers):
                keys.append(WHOLE_NUMBERS_KEY)
            problem += f" (within the tolerance, but only a case with {' and '.join(keys)} uses it here)"
        problems.append(problem)

    if original["timed_out"] != rebuilt["timed_out"]:
        side = "original" if original["timed_out"] else "rebuilt"
        return [f"timeout in the {side} only"], [], ""
    if original["timed_out"]:
        return [], ["both timed out"], "" if case.get(EXPECT_TIMEOUT_KEY) else EXPECT_TIMEOUT_KEY
    if original["code"] != rebuilt["code"]:
        problems.append(f"exit code {original['code']} vs {rebuilt['code']}")
    elif original["code"] != 0:
        notes.append(f"both exit {original['code']}")
    compare_output("stdout", original["stdout"], rebuilt["stdout"], use_tolerance=True)
    for name in case.get("outputs") or []:
        data_a, data_b = original["files"].get(name), rebuilt["files"].get(name)
        if data_a is None or data_b is None:
            if data_a is not data_b:
                problems.append(f"file {name} written by {'original' if data_b is None else 'rebuilt'} only")
                continue
            notes.append(f"file {name} written by neither")
            # with an error exit code the missing file is part of the result
            if original["code"] == 0 and not case.get(EXPECT_MISSING_KEY):
                uncompared = EXPECT_MISSING_KEY
        else:
            compare_output(f"file {name}", data_a, data_b, use_tolerance=bool(case.get(FILES_KEY)))
    if within:
        notes.append(f"equal only within the tolerance: {', '.join(within)}")
    return problems, notes, uncompared


def error_text(original: dict, rebuilt: dict) -> list[str]:
    """The last stderr lines of each program that did not end with 0."""
    return [f"{side} stderr: " + " | ".join(result["stderr"])
            for side, result in (("original", original), ("rebuilt", rebuilt)) if result["code"] != 0 and result["stderr"]]


def first_text_difference(data_a: bytes, data_b: bytes) -> str:
    limit = min(len(data_a), len(data_b))
    index = next((i for i in range(limit) if data_a[i] != data_b[i]), limit)
    return f"first byte difference at offset {index}; sizes {len(data_a)} vs {len(data_b)}; original {data_a[index:index + 24]!r} rebuilt {data_b[index:index + 24]!r}"


def run_cases(cases_path: str, tolerance_override: float | None, inherit_env: bool = False,
              temp_name: str = DEFAULT_TEMP_NAME) -> tuple[bool | None, str]:
    """Runs every case, printing each case line as it finishes; returns the verdict (None: no difference, but a case
    compared nothing) and the summary line."""
    with open(cases_path, encoding="utf-8") as handle:
        spec = json.load(handle)
    original, rebuilt = spec.get("original"), spec.get("rebuilt")
    if not original or not rebuilt or not spec.get("cases"):
        raise ValueError("cases file needs original, rebuilt and cases")
    tolerance = tolerance_override if tolerance_override is not None else float(spec.get("tolerance", DEFAULT_TOLERANCE))
    if not math.isfinite(tolerance) or tolerance < 0:
        raise ValueError(f"the tolerance must be a number of 0 or more: {tolerance}")
    if tolerance_override is None and "tolerance" not in spec and any(case.get(key) for case in spec["cases"] for key in (WHOLE_NUMBERS_KEY, FILES_KEY)):
        raise ValueError(f"a case with {WHOLE_NUMBERS_KEY} or {FILES_KEY}: state a tolerance in the cases file or with --tolerance")
    default_timeout = float(spec.get("timeout", DEFAULT_TIMEOUT_SECONDS))
    failed = empty = 0
    for index, case in enumerate(spec["cases"]):
        name = case.get("name", f"case-{index + 1}")
        timeout = float(case.get("timeout", default_timeout))
        result_a = run_program(list(original), case, timeout, inherit_env, temp_name)
        result_b = run_program(list(rebuilt), case, timeout, inherit_env, temp_name)
        problems, notes, uncompared = compare_case(case, result_a, result_b, tolerance)
        failed += bool(problems)
        empty += bool(uncompared and not problems)
        verdict = "FAIL" if problems else "NONE" if uncompared else "ok  "
        details = problems or ([f"nothing compared; {uncompared} in the case is only for an original that really does this"] if uncompared else [])
        print(f"{verdict} {name}" + "".join(f" ({note})" for note in notes if not problems)
              + "".join(f"\n       {line}" for line in details + error_text(result_a, result_b)), flush=True)
    total = len(spec["cases"])
    summary = f"{total - failed - empty} of {total} cases match{f', {empty} compared nothing' if empty else ''} (tolerance {tolerance:g})"
    return False if failed else None if empty else True, summary


# ---------- funcs ----------
# `rz-diff -j -t functions A B` (rizin 0.8.1, librz/main/rz-diff.c, and its real output in the tests) prints a list of
# pairs: {"similarity": 0..1, "type": "COMPLETE" | "PARTIAL" | "UNLIKE", "original": {"name", "addr", "size"}, "modified": {...}};
# the side that has no such function is null. Any other shape means "cannot check". An original function without a function
# of the same name is paired with a lookalike, also with one that has its own pair (librz/arch/similarity.c), so many pairs
# can hold the same rebuilt function. The list leaves out what rizin does not type as a function or symbol, main and entry0
# among them.
SIDES = ("original", "modified")
FULL_MATCH = "COMPLETE"


def function_names(entry: dict) -> tuple[str | None, str | None]:
    """The function's name in the original and in the rebuilt file; None where it does not exist."""
    return tuple(entry[side]["name"] if entry[side] else None for side in SIDES)


def is_function_entry(entry) -> bool:
    """The shape above, with a name on at least one side."""
    if not isinstance(entry, dict) or any(side not in entry for side in SIDES):
        return False
    found = [entry[side] for side in SIDES if entry[side] is not None]
    similarity = entry.get("similarity")
    return (bool(found) and all(isinstance(side, dict) and isinstance(side.get("name"), str) for side in found)
            and isinstance(similarity, (int, float)) and not isinstance(similarity, bool) and isinstance(entry.get("type"), str))


def entries_of(entries: list, function: str) -> list:
    """The entries of one function: by its name in the original, else by its name in the rebuilt file, where of the many
    originals paired with it the closest counts. A name also finds the one behind rizin's prefix (sym.helper)."""
    for side in SIDES:
        named = [entry for entry in entries if entry[side]]
        found = ([entry for entry in named if entry[side]["name"] == function]
                 or [entry for entry in named if entry[side]["name"].endswith("." + function)])
        if found and side == "modified":
            ranked = sorted(found, key=lambda entry: (entry["similarity"], entry["type"] == FULL_MATCH))
            found = list({entry[side]["name"]: entry for entry in ranked}.values())
        if found:
            return found
    return []


def judge_function_entries(entries: list) -> tuple[bool, str]:
    """True when every function exists in both files and matches in full."""
    differences = []
    for entry in entries:
        original, rebuilt = function_names(entry)
        if original is None or rebuilt is None:
            differences.append(f"{original or rebuilt}: only in the {'original' if rebuilt is None else 'rebuilt file'}")
        elif entry["similarity"] != 1 or entry["type"] != FULL_MATCH:
            label = original if original == rebuilt else f"{original} -> {rebuilt}"
            differences.append(f"{label}: similarity {entry['similarity']:g}")
    if differences:
        return False, "\n".join(differences)
    return True, f"{len(entries)} function(s) match (similarity 1.0)"


def compare_functions(original: str, rebuilt: str, function: str | None) -> tuple[bool | None, str]:
    rz_diff = shutil.which("rz-diff")
    if not rz_diff:
        return None, "rz-diff not found: install rizin (tools.md) or diff two Ghidra exports as text"
    # exit 0 only says rz-diff ran; the verdict comes from the similarity scores in the JSON
    done = subprocess.run([rz_diff, "-j", "-t", "functions", original, rebuilt], capture_output=True, text=True,
                          encoding="utf-8", errors="replace", timeout=600)
    if done.returncode != 0:
        return None, f"rz-diff failed (exit {done.returncode}): {((done.stdout or '') + (done.stderr or ''))[:300]}"
    try:
        entries = json.loads(done.stdout)
    except ValueError:
        entries = None
    if not isinstance(entries, list) or not entries or not all(is_function_entry(entry) for entry in entries):
        return None, f"rz-diff JSON output not understood: {(done.stdout or '')[:300]}"
    if function:
        entries = entries_of(entries, function)
        if not entries:
            return None, (f"function {function} is not in the rz-diff list, so it was not compared (rizin leaves out main "
                          "and entry0; diff two Ghidra exports as text instead)")
    return judge_function_entries(entries)


# ---------- PARITY.md ----------
def cell(text: str) -> str:
    return " ".join(str(text).split()).replace("|", "\\|")


def is_parity_repo(repo: str) -> bool:
    """True for a folder that already holds the RE workspace or is a git root: PARITY.md is never created in a random folder."""
    return os.path.isdir(os.path.join(repo, os.path.dirname(PARITY_RELATIVE_PATH))) or os.path.exists(os.path.join(repo, ".git"))


def try_lock(lock_path: str) -> int | None:
    """An open, locked lock file, or None while another run holds it. The system drops the lock when its process ends."""
    try:
        handle = os.open(lock_path, os.O_RDWR | os.O_CREAT)
    except PermissionError:
        if os.name != "nt" or os.path.isdir(lock_path):
            raise
        return None                                          # Windows: the other run is deleting it
    try:
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(handle, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if os.path.samestat(os.fstat(handle), os.stat(lock_path)):
            return handle
    except OSError:                                          # locked, or deleted by the run that held it
        pass
    os.close(handle)
    return None


@contextlib.contextmanager
def file_lock(path: str):
    """Only one run at a time changes path; the others wait."""
    lock_path = path + ".lock"
    deadline = time.monotonic() + LOCK_WAIT_SECONDS
    while (handle := try_lock(lock_path)) is None:
        if time.monotonic() > deadline:
            raise TimeoutError(f"another run holds {lock_path} for more than {LOCK_WAIT_SECONDS} seconds")
        time.sleep(LOCK_POLL_SECONDS)
    try:
        yield
    finally:
        if os.name != "nt":                                  # before the lock goes, so no run locks a file that is deleted later
            os.unlink(lock_path)
        os.close(handle)
        if os.name == "nt":                                  # Windows deletes no open file: the last run removes it
            with contextlib.suppress(OSError):
                os.unlink(lock_path)


def replace_text(path: str, text: str) -> None:
    """Write a file in one step: a run that is ended half-way leaves the old text."""
    draft = f"{path}.{os.getpid()}.tmp"
    try:
        with open(draft, "w", encoding="utf-8", newline="") as handle:
            handle.write(text)
        for attempts_left in reversed(range(20)):
            try:
                os.replace(draft, path)
                return
            except PermissionError:                          # Windows: an editor or a scanner has the file open
                if os.name != "nt" or not attempts_left:
                    raise
                time.sleep(LOCK_POLL_SECONDS)
    finally:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(draft)


def record_row(repo: str, row_id: str, item: str | None, command: str, status: str, evidence: str) -> str:
    path = os.path.join(repo, PARITY_RELATIVE_PATH)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with file_lock(path):
        write_row(path, row_id, item, command, status, evidence)
    return path


def write_row(path: str, row_id: str, item: str | None, command: str, status: str, evidence: str) -> None:
    """Replace or add the row of the id. Without an item the row keeps its text, and a row without one gets the command."""
    text = PARITY_HEADER
    if os.path.isfile(path):
        with open(path, encoding="utf-8", newline="") as handle:
            text = handle.read()
    newline = "\r\n" if "\r\n" in text else "\n"
    lines = text.replace("\r\n", "\n").split("\n")
    prefix = f"| {cell(row_id)} |"

    def new_row(old_item: str = "") -> str:
        return f"{prefix} {cell(item or '') or old_item or command} | {status} | {cell(evidence)} |"

    for position, line in enumerate(lines):
        if line.startswith(prefix):
            lines[position] = new_row(CELL_END_RE.split(line[len(prefix):])[0].strip())
            break
    else:
        while lines and lines[-1] == "":
            lines.pop()
        lines.append(new_row())
        lines.append("")
    replace_text(path, newline.join(lines))


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description="Parity checks between an original and a rebuilt target.")
    sub = parser.add_subparsers(dest="command", required=True)
    for name, arguments in (("bytes", ["a", "b"]), ("tree", ["dir_a", "dir_b"]), ("run", ["cases"]),
                            ("funcs", ["original", "rebuilt"])):
        command = sub.add_parser(name)
        for argument in arguments:
            command.add_argument(argument)
        command.add_argument("--parity", help="row id to write into .agents/project/re/PARITY.md")
        command.add_argument("--item", help="what the row checks (default: the text the row has, else the command)")
        command.add_argument("--status", choices=["green", "yellow", "red"])
        command.add_argument("--evidence", help="default: the command line")
        command.add_argument("--repo", default=".", help="repo root holding .agents/ (default: current folder)")
        if name == "run":
            command.add_argument("--tolerance", type=float, default=None)
            command.add_argument("--temp-name", default=DEFAULT_TEMP_NAME, help="the client's temp folder name under <temp> (default: {{agents:temp-name}})")
            command.add_argument("--inherit-env", action="store_true", help="give the programs your whole environment")
        if name == "funcs":
            command.add_argument("--function")
    args = parser.parse_args()

    if args.parity and not is_parity_repo(args.repo):
        print(f"cannot check: --repo {os.path.abspath(args.repo)} holds neither .agents/project/re nor .git; "
              "pass --repo <repo root> to record a row", file=sys.stderr)
        return EXIT_CANNOT
    try:
        if args.command == "bytes":
            matched, text = compare_bytes(args.a, args.b)
        elif args.command == "tree":
            matched, text = compare_tree(args.dir_a, args.dir_b)
        elif args.command == "run":
            matched, text = run_cases(args.cases, args.tolerance, args.inherit_env, args.temp_name)
        else:
            matched, text = compare_functions(args.original, args.rebuilt, args.function)
    # TypeError and AttributeError: a badly formed cases file (files as a list, a content of null) is "cannot check"
    except (OSError, ValueError, TypeError, AttributeError, json.JSONDecodeError, subprocess.SubprocessError) as error:
        print(f"cannot check: {error}", file=sys.stderr)
        return EXIT_CANNOT

    print(text)
    if matched is None:
        if args.parity:
            print(f"not recorded: nothing to say about {args.parity}, its row stays as it is", file=sys.stderr)
        return EXIT_CANNOT
    if args.parity:
        status = args.status or ("green" if matched else "red")
        if status == "green" and not matched:
            print("not recorded: status green is refused on a difference (use yellow or red)", file=sys.stderr)
            return EXIT_DIFFERENT
        evidence = args.evidence or "parity.py " + " ".join(sys.argv[1:])
        try:
            path = record_row(args.repo, args.parity, args.item, args.command, status, evidence)
        except (OSError, ValueError) as error:
            print(f"not recorded: {error}", file=sys.stderr)
            return EXIT_CANNOT
        print(f"recorded {args.parity} = {status} in {path}")
    return EXIT_MATCH if matched else EXIT_DIFFERENT


def leave(code: int) -> None:
    """Exit. A thread that still reads the pipe of a child that escaped the kill (Windows) would hold a normal exit."""
    sys.stdout.flush()
    sys.stderr.flush()
    if any(thread.daemon for thread in threading.enumerate()):
        os._exit(code)
    sys.exit(code)


if __name__ == "__main__":
    leave(main())
