---
name: re-triage
description: "RE: identify a file or app: format, packer, framework, engine."
---

# Reverse engineering: triage

Scope, guardrails and evidence rules: skill `re-start`. Scripts are standard-library Python; run each as `uv run --no-project python -I <script> ...` and save the output under `<temp>/re/<target>/`.

Scripts (in `{{agents:skills-dir}}/re-triage/scripts/`):
| Script | Use |
|---|---|
| `check_tools.py [--task <group>] [--json] [--all]` | which tools are installed (macOS/Linux-only tools are listed on Windows only with `--all`); groups: triage, native, debug, android, ios, dotnet, java, js, wasm, dynamic, network, firmware, game, emulation, diffing |
| `triage.py <path> [--json]` | file type by magic bytes and headers, hashes, entropy, packer and installer hints, framework fingerprints, longest strings; a folder is scanned file by file |
| `app_inspect.py <path> [--json]` | platform metadata of an app bundle, APK/IPA, PE or game folder: manifests, permissions and version, the engine of a game folder (for an APK, IPA or `.app` the engine is in the fingerprints of `triage.py`, which knows Unity and Flutter; no fingerprint there is no proof of a plain app: extract the APK or IPA, or copy the `.app`, into a fresh folder and run `app_inspect.py` on that folder; Godot and Unreal in an APK show only in the library names under `lib/`, such as `libgodot_android.so`, `libUnreal.so`, `libUE4.so`); exit 1 when the report holds an `error`; a folder of executables names the exe it chose and lists up to two others |
| `extract_endpoints.py <folder or file> [--json] [--all-ext] [--keep-noise]` | URLs, hosts, API paths and crypto use in decompiled or extracted sources; secret-shaped strings and secrets inside URLs are masked, a private key is listed by its header; a binary file is read as printable strings only, ASCII and UTF-16 (`file@0xOFFSET`); a folder scan takes source, config and extensionless files and counts what it leaves out by extension, `--all-ext` reads every file; well-known schema, documentation and library addresses are counted, `--keep-noise` lists them, and also dotted names in strings that are more likely identifiers than hosts |

Steps:
1. Record the target's hash and size in `STATE.md` (from `triage.py`).
2. Run `check_tools.py` once per PC. A tool it lists as not on PATH (7-Zip, Wireshark) is installed: call it by the printed path, also where a skill writes only `7z` or `tshark`. Install a missing tool from `re-start/tools.md` only after asking.
3. Run `triage.py`, then `app_inspect.py` for apps and game folders. Write each result as a finding with label `read`. For a folder, also run `triage.py` on its largest executable: the folder scan only says `native-pe`, and the `.NET single-file bundle` fingerprint appears only in the per-file run. For a .NET single-file bundle, `app_inspect.py` prints `dotnet: False` and the version info of the bundled runtime (for example `mscordaccore.dll`), not of the app: trust the `triage.py` fingerprint and take the app's name and version from the file name, the changelog or the managed entries (`re-managed`).
   Zip archives: when `7z` is missing, extract with `pwsh -NoProfile -NonInteractive -Command 'Expand-Archive -Path <zip> -DestinationPath <out>'` into a fresh folder under `<temp>/re/`.
4. Packed, encrypted or obfuscated content: record it as a finding and route on what can be read; do not unpack protection schemes.
5. Route with the table in `re-start`.
