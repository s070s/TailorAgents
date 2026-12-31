#!/usr/bin/env bash
# gate.sh <sha of the main clone> <name> [--part scoped files...]: full gate on one commit in the gate tree. Coordinator only, with no agent active.
set -uo pipefail; A=/home/user/a4; W=$A/work; G=$A/wt/gate; M=/home/user/tailoragents; sha=$1; name=$2; base=$(git -C $M rev-parse origin/main); bad=0
git -C $G fetch -q $M main && git -C $G checkout -q --detach "$sha" && [ "$(git -C $G rev-parse HEAD)" = "$(git -C $M rev-parse "$sha")" ] || { echo "gate tree not at $sha"; exit 2; }
[ -z "$(git -C $G status --porcelain)" ] || { echo "gate tree is not clean"; exit 2; }
echo "== files"; while read -r f; do [ -f "$G/$f" ] || continue; case $f in
  *item-pipeline.js) ;; *.js|*.mjs|*.cjs) /opt/node24/bin/node --check "$G/$f" || bad=1;; *.sh) bash -n "$G/$f" || bad=1;; *.py) python3 -I -c 'import ast,sys;ast.parse(open(sys.argv[1],encoding="utf-8").read())' "$G/$f" || bad=1;; *.ps1) echo "$f" >> $A/scratch/ps.$name;; esac; done < <(git -C $G diff --name-only "$base..$sha")
[ -f $A/scratch/ps.$name ] && { $W/tools/ps-check.sh $G $(cat $A/scratch/ps.$name) | tail -5 || bad=1; rm -f $A/scratch/ps.$name; }
echo "== scan"; node $W/tools/scan.mjs $M $base $sha || bad=1
echo "== guards"; node $W/tools/guard-check.mjs $M $base $sha $W/allowed-changes.json || bad=1
echo "== suite"; $W/tools/a4-test.sh $G --full --uv --browser ${GATE_OPTS:-} --conc 3 --minutes 60 --name "$name" > $A/logs/$name.out 2>&1; node $W/tools/gate-compare.mjs "$name" $W/renamed.json || bad=1
echo "gate $([ $bad = 0 ] && echo PASSED || echo FAILED) $sha"; exit $bad
