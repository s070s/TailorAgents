#!/usr/bin/env bash
# Coordinator only. checkpoint.sh "<message>" [--final]  Copies the work folder into handoffs and pushes to main.
set -euo pipefail
A=/home/user/a4; W=$A/work; H=/home/user/handoffs; N=/opt/node24/bin/node; msg="TailorAgents: $1"; final=${2:-}
exec 8>$A/scratch/checkpoint.lock; flock -w 600 8
# unpushed TailorAgents commits as patch series
rm -rf $W/wip; mkdir -p $W/wip
for c in /home/user/tailoragents $A/wt/chains/*; do [ -d "$c/.git" ] || continue
  n=$(basename "$c"); [ "$n" = tailoragents ] && { n=main; b=origin/main; } || b=$(cat "$c/.git/a4-base" 2>/dev/null || echo origin/main)
  if [ -n "$(git -C "$c" rev-list "$b"..HEAD)" ]; then mkdir -p "$W/wip/$n"; git -C "$c" rev-parse "$b" > "$W/wip/$n/BASE"; git -C "$c" format-patch -q -o "$W/wip/$n" "$b"..HEAD; fi; done
$N $W/tools/status.mjs
D=$H/TailorAgents/docs/audit4; case "$D" in */TailorAgents/docs/audit4) rm -rf "$D";; *) exit 9;; esac; cp -r "$W" "$D"
cd $H
for try in 1 2 3 4 5 6; do
  $N tools/tasks.mjs check TailorAgents | tail -1 | grep -q '^ok' || { $N tools/tasks.mjs check TailorAgents | tail -5; exit 3; }
  git add -A TailorAgents; [ "$final" = --final ] && git add RESUME.md || git checkout -q -- RESUME.md
  if ! git diff --cached --quiet; then git commit -q -m "$msg"; fi
  git fetch -q origin main
  if ! git rebase -q origin/main; then echo "REBASE CONFLICT" >&2; git rebase --abort; exit 4; fi
  bad=$(git diff --name-only origin/main..HEAD | grep -v '^TailorAgents/' | { [ "$final" = --final ] && grep -v '^RESUME.md$' || cat; } || true); [ -z "$bad" ] || { echo "foreign paths: $bad" >&2; exit 5; }
  me="$(git config user.name)|$(git config user.email)"
  git log --format='%an|%ae%n%cn|%ce' origin/main..HEAD | grep -vxF "$me" | grep . && { echo "wrong author" >&2; exit 6; } || true
  [ -n "$(git rev-list origin/main..HEAD)" ] || { echo "nothing to push"; exit 0; }
  if out=$(git push origin HEAD:main 2>&1); then echo "pushed $(git rev-parse --short HEAD)"; exit 0; fi
  echo "$out" | grep -qE 'fetch first|non-fast-forward|cannot lock ref|failed to update ref' || { echo "PUSH REFUSED: $out" >&2; exit 7; }
  sleep 3
done
echo "main moved six times" >&2; exit 8
