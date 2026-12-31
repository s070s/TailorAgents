#!/usr/bin/env bash
# Usage: setup-clone.sh <clone> [--no-push]. Author from the newest commit, no signing, commit-msg hook.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); c=$1
name=$(git -C "$c" log -1 --format=%an origin/main 2>/dev/null || git -C "$c" log -1 --format=%an)
mail=$(git -C "$c" log -1 --format=%ae origin/main 2>/dev/null || git -C "$c" log -1 --format=%ae)
case "$name $mail" in *[Cc]laude*|*anthropic*) echo "newest commit is not the owner's" >&2; exit 1;; esac
git -C "$c" config user.name "$name"; git -C "$c" config user.email "$mail"
git -C "$c" config commit.gpgsign false; git -C "$c" config tag.gpgsign false
hooks=$(git -C "$c" rev-parse --absolute-git-dir)/hooks; mkdir -p "$hooks"
install -m 755 "$here/commit-msg" "$hooks/commit-msg"
if [ "${2:-}" = "--no-push" ]; then git -C "$c" remote set-url --push origin DISABLED; fi
echo "ok $c"
