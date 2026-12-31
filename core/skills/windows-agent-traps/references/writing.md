# Writing files and scripts

| Trap | What happens | Do instead |
|---|---|---|
| Heredoc with backticks, `$`, backslashes or big bodies | "unexpected EOF"; backslash+newline collapsed; ~30 KB heredoc -> `ENAMETOOLONG` | write the script/content/commit message with the file-write tool, then run it or `git commit -F <file>` |
| Python heredoc containing `"C:\Users..."` or a literal `\uXXXX` | unicode-escape SyntaxError | write the script with the file-write tool; raw strings `r"..."` or forward slashes |
| Python default encoding | cp1252 read/write turns an em-dash into three odd letters (mojibake); `print` of non-ASCII raises `UnicodeEncodeError` | `open(..., encoding="utf-8", newline="")`; run `uv run --no-project python -I -X utf8` (`-I` ignores `PYTHONIOENCODING`/`PYTHONUTF8`; plain `python` may be missing or only open the Store) |
| Line endings | anchors written with `\n` never match a CRLF file: the edit is a silent no-op | `uv run --no-project python -I -X utf8 "{{agents:skills-dir}}/windows-agent-traps/scripts/safe_edit.py" <file> <edits.json> [--dry-run]`; `edits.json` (write it with the file-write tool) is `[{"old": "...", "new": "...", "count": 1}]`; keeps EOL/BOM/encoding, asserts every anchor count, writes once |
| `jq` output on Windows (jq.exe) | stdout gets CRLF: a generated file fails a CR check, and every `jq -r` value carries a trailing `\r`, so `[ -f "$path" ]` misses existing files | `jq -b` (`--binary`) whenever jq output is written to a file or read by the shell |
| Counting CRLF with `grep -c $'\r'` in Git Bash | matches every line, "confirms" CRLF that is not there | `uv run --no-project python -I -X utf8 "{{agents:skills-dir}}/windows-agent-traps/scripts/text_health.py" <files or dirs> [--ext .md,.ts] [--staged] [--verbose]` (prints the files with a problem and one total; exit 2 = nothing could be checked) or `git ls-files --eol` |
| Multi-edit scripts | an anchor matching 0 or 2 times; a script that writes at the end persists nothing on abort; a resumed script drops edits | assert each anchor exactly once, apply in memory, write once, then re-read; after a mass edit, count results (2,159 of 2,160 = find the one) |
| Editing with the file-edit tool after a scripted edit | stale view of the file | re-read the file before the next edit |
| Partial staging via scripts | mojibake in the INDEX while the working tree looks fine | split hunks with a UTF-8 patch and `git apply --cached --recount <patch>` (index only), or safer, commit whole-file intermediates; `text_health.py --staged` before commit; undo with `git reset --mixed HEAD~1` |
| Non-ASCII text in JSON/JS sources | may be stored as `\uXXXX` escapes, so a search for the literal word misses them | search both forms: the literal and `json.dumps(word)` (e.g. `\u039a\u03bb...`); count each |
| Rename by regex | `\bword\b` hits comments, strings, other identifiers; `grep -v` filters hide consumers | search the OLD identifier globally after the rename, read every hit |
