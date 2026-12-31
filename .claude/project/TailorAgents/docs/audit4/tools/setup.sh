#!/usr/bin/env bash
# Rebuilds the audit 4 workspace in a new container. Needs /home/user/tailoragents cloned with full history and push access.
set -euo pipefail
A=/home/user/a4; src=$(cd "$(dirname "$0")/.." && pwd); mkdir -p $A/{wt/chains,scratch,logs,tools-bin,dl}
[ -d $A/work ] || cp -r "$src" $A/work
T=$A/work/tools; $T/setup-clone.sh /home/user/handoffs; $T/setup-clone.sh /home/user/tailoragents
for t in audit base gate; do [ -d $A/wt/$t ] || { git clone -q --no-hardlinks /home/user/tailoragents $A/wt/$t; git -C $A/wt/$t checkout -q --detach 7616908; $T/setup-clone.sh $A/wt/$t --no-push; }; done
for w in $A/work/wip/*/; do [ -d "$w" ] || continue; n=$(basename "$w"); b=$(cat "$w/BASE")
  if [ "$n" = main ]; then git -C /home/user/tailoragents am -q "$w"/*.patch; else c=$A/wt/chains/$n; git clone -q --no-hardlinks /home/user/tailoragents "$c"; $T/setup-clone.sh "$c" --no-push; git -C "$c" checkout -q -B chain "$b"; echo "$b" > "$c/.git/a4-base"; git -C "$c" am -q "$w"/*.patch; fi; done
echo "workspace ready. PowerShell 7 (packages.microsoft.com .deb, unpacked) goes to $A/tools-bin/pwsh, PSScriptAnalyzer 1.25.0 to $A/tools-bin/psmodules (see notes.md)."
