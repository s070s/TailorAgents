#!/bin/bash
# usage: ps-parse.sh <tree> [files...]   (PowerShell 7.4.6 unpacked in the scratch folder; parse only, nothing is run)
W=@@WORK@@
tree=$1; shift
PS_PARSE_FILES=$(printf '%s\n' "$@") DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1 POWERSHELL_TELEMETRY_OPTOUT=1 NO_COLOR=1 HOME=$W/pwsh-home $W/pwsh/pwsh -NoProfile -NoLogo -File $W/tools/ps-parse.ps1 -Root "$tree"
