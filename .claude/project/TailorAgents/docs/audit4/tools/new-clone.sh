#!/usr/bin/env bash
# new-clone.sh <chain>: a clone of local main for one fix chain, push disabled, author and hook set.
set -euo pipefail; A=/home/user/a4; M=/home/user/tailoragents; c=$A/wt/chains/$1; [ ! -e "$c" ] || { echo "exists: $c"; exit 1; }
mkdir -p $A/wt/chains; git clone -q --no-hardlinks "$M" "$c"; git -C "$c" checkout -q -B "a4-$1" origin/main
"$A/work/tools/setup-clone.sh" "$c" --no-push; git -C "$c" rev-parse HEAD > "$c/.git/a4-base"; echo "$c at $(cat "$c/.git/a4-base")"
