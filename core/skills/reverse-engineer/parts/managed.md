# Reverse engineering: managed code, web and protocols

Scope, guardrails and evidence rules: `SKILL.md`. Decompiled output goes to `<temp>/re/<target>/src/`; read it with `rg` and single files.

| Target | Tool | Command |
|---|---|---|
| .NET assembly | ILSpy command line | `ilspycmd -p -o <out> <assembly>` (toolkit: mise `dotnet:ilspycmd`; by hand: `dotnet tool install -g ilspycmd`) |
| Java JAR, Android APK | jadx | `jadx -d <out> <file>` |
| Android resources and manifest | apktool | `java -jar <apktool.jar> d <apk> -o <out>` (bare jar, by hand: `tools.md`) |
| Electron app | asar unpack | `npx --yes @electron/asar@4.3.4 extract <app.asar> <out>` (ask before the first `npx` download) |
| JavaScript bundle | source maps, prettier | read `*.map` first, then `npx --yes prettier@3.10.3 <file> > <out>` (ask before the first `npx` download) |
| WASM | WABT | `wasm2wat <file> -o <out>.wat` |
| Python (PyInstaller, wheel, `.pyc`) | pyinstxtractor-ng, 7-Zip | PyInstaller, run in the scratch folder: `uv run --no-project --with pyinstxtractor-ng python -I -m pyinstxtractor_ng <copy>` writes `<name>_extracted/` (ask before the first download); a wheel: `7z x` |
| iOS app | `app_inspect.py`, `parts/native.md` | unzip the IPA, run `app_inspect.py`, read the Mach-O with `parts/native.md`; only the developer's own unencrypted build |
| Web API, own app's traffic | mitmproxy, browser dev tools HAR | capture in `parts/dynamic.md` |
| Network protocol | Wireshark, mitmproxy | capture in `parts/dynamic.md`; one message table with framing, fields and sequence, using the method of `references/file-formats.md` |

Python: decompile a `.pyc` with a tool that supports its Python version. None does: read the bytecode listing, with `rizin` (it reads `.pyc`) or with `dis` under the same Python version (`uv run --no-project --python <version> python -I ...`; ask before it downloads that version), and mark meanings `inferred`.

.NET notes (measured on a self-contained single-file WPF app, ilspycmd 11.2.0.10050):
- The by-hand route `dotnet tool install -g ilspycmd` installs `ilspycmd.cmd` in `~/.dotnet/tools` (the measured route; the mise route is unmeasured, check `mise which ilspycmd`); Git Bash does not find a `.cmd`: run it as `pwsh -NoProfile -NonInteractive -Command 'ilspycmd ...'` with Windows paths in the arguments.
- A single-file bundle needs `--bundle-entry <name>`: run `ilspycmd -l c <exe>` once without it, it exits 1 and prints the managed entries (the app's own assemblies are the ones that are not `System.*`, `Microsoft.*` or a known library). Then `ilspycmd --bundle-entry <Name.dll> -p -o <out> <exe>`, one call per own assembly (a 27k-line library took seconds).
- Decompiled code has no comments or doc text: the reason behind a rule is `inferred` unless a string or caller confirms it.
- To get the original's behaviour for `parts/verify.md`, write a small console project that references the original assembly (a standalone `.dll` or a build output) and prints the result of one method per command line; build it into `<temp>/re/<target>/oracle/`. An assembly that exists only inside a single-file bundle: `ilspycmd --dump-package -o <out> <exe>` writes every file of the bundle into `<out>` (from the source of ILSpy 11.2, not run yet); reference the wanted `.dll` there and keep its neighbours beside it. Ask before the first run of extracted code (`parts/dynamic.md`).

Steps:
1. Decompile, then run `extract_endpoints.py <out>` (`parts/triage.md`) for URLs, API paths and crypto use.
2. Map the feature surface: entry points, UI screens or routes, data models (classes, JSON shapes, database schema), settings and file formats. One finding each, with label and source file.
3. APIs: record each call as method, path, request and response shape, auth type (never the secret value), errors seen. Prefer the app's own schema files (OpenAPI, protobuf, GraphQL) when they ship with it.
4. Obfuscated names: keep a rename table like `parts/native.md` and mark meanings `inferred` until a caller or string confirms them.
