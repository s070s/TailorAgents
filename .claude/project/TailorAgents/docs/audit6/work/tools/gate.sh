#!/usr/bin/env bash
# gate.sh <sha> <name> [base]: full gate on one commit in the gate tree. Coordinator only, with no agent active.
# base = the last pushed commit (default origin/claude/brave-ride-lyec0d).
set -uo pipefail; W=@@WORK@@; G=$W/wt/gate; M=@@REPO@@; sha=$1; name=$2; base=${3:-$(git -C $M rev-parse origin/claude/brave-ride-lyec0d)}; bad=0; N=/opt/node24/bin/node
# the gate tree is a clone of its own: in a linked worktree the test user does not own the git dir and the git tests fail
[ -d $G ] || git clone -q --no-hardlinks $M $G; git -C $G fetch -q origin "+refs/heads/*:refs/remotes/origin/*"
git -C $G checkout -q --detach "$sha" && [ "$(git -C $G rev-parse HEAD)" = "$(git -C $M rev-parse "$sha")" ] || { echo "gate tree not at $sha"; exit 2; }
[ -z "$(git -C $G status --porcelain)" ] || { echo "gate tree is not clean"; exit 2; }
echo "== files"; while read -r f; do [ -f "$G/$f" ] || continue; case $f in
  *item-pipeline.js) ;; *.js|*.mjs|*.cjs) $N --check "$G/$f" || bad=1;; *.sh) bash -n "$G/$f" || bad=1;; *.py) python3 -I -c 'import ast,sys;ast.parse(open(sys.argv[1],encoding="utf-8").read())' "$G/$f" || bad=1;;
  *.json) case $f in clients/opencode/files/opencode.json|core/skills/fresh-pc-setup/inventory.json) ;; *) python3 -I -c 'import json,sys;json.load(open(sys.argv[1],encoding="utf-8"))' "$G/$f" || { echo "bad JSON $f"; bad=1; };; esac;;
  *.ps1) echo "changed without a Windows run: $f";; esac; done < <(git -C $G diff --name-only "$base..$sha")
echo "== powershell parse"; $W/tools/ps-parse.sh $G || bad=1
echo "== scan"; node $W/tools/scan.mjs $M $base $sha || bad=1
echo "== guards"; node $W/tools/guard-check.mjs $M $base $sha $W/allowed-changes.json || bad=1
echo "== tasks"; (cd $G && $N .claude/project/tools/tasks.mjs check | tail -1) || bad=1
echo "== suite"; $W/tools/a6-test.sh $G --full --uv --browser --conc 3 --minutes 180 --name "$name" > $W/logs/$name.out 2>&1; node $W/tools/gate-compare.mjs "$name" $W/renamed.json || bad=1
echo "gate $([ $bad = 0 ] && echo PASSED || echo FAILED) $sha"; exit $bad
