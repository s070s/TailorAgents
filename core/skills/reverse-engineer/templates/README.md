# Templates of the reverse-engineering workspace

`re_workspace.py init <target-path>` (in `../scripts/`) copies `STATE.md`, `FINDINGS.md`, `CONTRACT.md` and `PARITY.md` into `.agents/project/re/` of the repo (an existing file is never overwritten; `<target-name>` and `<sha256>` in a new `STATE.md` are filled in).

## targets.json
`.agents/project/re/targets.json` lists the targets whose files must never be committed. A guard hook reads it.

```json
{"targets": [{"name": "app.exe", "path": "app.exe", "sha256": "<hex>", "size": 123456, "patterns": ["/app.exe", "/app-dump/"]}]}
```

- `name`: the target's file or folder name, or the label given with `--name`; one entry per name (a rerun updates it).
- `path`: where the target lies, relative to the repo or as `~/...` from the home folder. A different file of the same name is refused without `--name`; an entry without a path takes the one of the next run.
- `sha256`: hash of the target file; for a folder, a hash over its sorted relative paths and file hashes.
- `size`: bytes of the target file (a folder has none). The guard refuses a file with the size and `sha256` of a target under any name; an entry without a size gets it at the next run of `init`.
- `patterns`: `.gitignore`-style patterns (a trailing `/` = folder) relative to the repo root; the same lines are appended to the repo's `.gitignore`.
