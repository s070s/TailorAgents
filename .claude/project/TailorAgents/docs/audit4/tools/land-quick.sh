#!/usr/bin/env bash
# land-quick.sh <chain>: rebase on local main, scan, fast-forward local main. No scoped tests: the full gate on the final commit runs them all. Coordinator only.
set -uo pipefail; A=/home/user/a4; W=$A/work; M=/home/user/tailoragents; ch=${1:?}; C=$A/wt/chains/$ch
[ -x "$C/.git/hooks/commit-msg" ] || { echo "no commit-msg hook"; exit 2; }; [ -z "$(git -C "$C" status --porcelain)" ] || { echo "not clean"; git -C "$C" status --short; exit 2; }
b=$(cat "$C/.git/a4-base"); git -C "$C" tag -f a4-before-rebase >/dev/null; git -C "$C" fetch -q "$M" main || exit 3; t=$(git -C "$C" rev-parse FETCH_HEAD)
mb=$(git -C "$C" merge-base HEAD "$t")
git -C "$C" rebase -q "$t" >/dev/null 2>&1 || { echo "CONFLICT at: $(git -C "$C" log -1 --format=%s REBASE_HEAD)"; git -C "$C" diff --name-only --diff-filter=U; [ "${2:-}" = --keep ] || git -C "$C" rebase --abort; exit 3; }
echo "commits $(git -C "$C" rev-list --count "$t"..HEAD); changed by the rebase:"; git -C "$C" range-diff --no-color "$mb..a4-before-rebase" "$t..HEAD" | grep -E '^ *[0-9-]+: ' | grep -v ' = ' | cut -c1-160
node "$W/tools/scan.mjs" "$C" "$t" HEAD || exit 4
git -C "$M" fetch -q "$C" HEAD && git -C "$M" merge -q --ff-only FETCH_HEAD && echo "local main $(git -C "$M" rev-parse --short HEAD), ahead $(git -C "$M" rev-list --count origin/main..main)"
