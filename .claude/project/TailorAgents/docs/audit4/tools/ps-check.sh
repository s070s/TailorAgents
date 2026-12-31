#!/usr/bin/env bash
# Usage: ps-check.sh <repo tree> [file.ps1 ...]  Parses .ps1 files and runs PSScriptAnalyzer. No repo script is executed.
set -euo pipefail
B=/home/user/a4/tools-bin; tree=$(cd "$1" && pwd); shift
mkdir -p "$B/pwhome"
cd "$tree"
if [ $# -eq 0 ]; then mapfile -t F < <(git ls-files '*.ps1'); else F=("$@"); fi
env -i HOME=$B/pwhome PATH=/usr/bin:/bin POWERSHELL_TELEMETRY_OPTOUT=1 POWERSHELL_UPDATECHECK=Off PSModulePath=$B/psmodules \
  "$B/pwsh/opt/microsoft/powershell/7/pwsh" -NoProfile -NonInteractive -File /home/user/a4/work/tools/ps-check.ps1 "${F[@]}"
