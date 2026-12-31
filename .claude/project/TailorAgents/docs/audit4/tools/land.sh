#!/usr/bin/env bash
# land.sh <chain> <file with the chain's file list>: rebase the chain on local main, check its files, scoped tests, fast-forward main. Coordinator only.
set -uo pipefail; A=/home/user/a4; W=$A/work; M=/home/user/tailoragents; ch=$1; list=$2; C=$A/wt/chains/$ch
[ -x $C/.git/hooks/commit-msg ] || { echo "no commit-msg hook"; exit 2; }; [ -z "$(git -C $C status --porcelain)" ] || { echo "chain clone is not clean"; git -C $C status --short; exit 2; }
git -C $C fetch -q origin main && git -C $C rebase -q origin/main || { echo "CONFLICT"; git -C $C diff --name-only --diff-filter=U; git -C $C rebase --abort; exit 3; }
n=$(git -C $C rev-list --count origin/main..HEAD); [ "$n" -gt 0 ] || { echo "nothing to land"; exit 0; }
out=$(git -C $C diff --name-only origin/main..HEAD | grep -vxFf "$list" || true); [ -z "$out" ] || echo "OUTSIDE THE LIST: $out"
node $W/tools/scan.mjs $C origin/main HEAD || exit 4
T=$(git -C $C diff --name-only origin/main..HEAD | while read -r f; do case $f in tests/*.test.mjs) [ -f "$C/$f" ] && echo "$f";; esac; b=$(basename "$f"); case $b in SKILL.md|client.json|README.md) ;; *) (cd $C && grep -rlF --include='*.test.mjs' -- "$b" tests || true);; esac; done | sort -u | grep -v "tests/scripts/heavy.test.mjs" || true)
echo "scoped: $(echo $T | wc -w) test files"; [ -z "$T" ] || { $W/tools/a4-test.sh $C --uv --browser --conc 3 --minutes 60 --name "land-$ch" $T > $A/logs/land-$ch.out 2>&1; node -e '
const fs=require("fs");const n=s=>s.replace(/test-run-\d+-\w{6}/g,"test-run").replace(/(?<=\/[\w.-]+)-[A-Za-z0-9]{6}(?=\/)/g,"");const B=JSON.parse(fs.readFileSync("/home/user/a4/work/baseline.json"));const g=new Set(B.gate),k=new Set([...B.skip,...Object.keys(B.fail),...Object.keys(B.unstable)]);const r=fs.readFileSync(process.argv[1],"utf8").split("\n").filter(Boolean).map(JSON.parse);const bad=r.filter(x=>x.status==="fail"&&!k.has(n(x.id)));console.log(r.length+" tests, new failures "+bad.length);for(const b of bad.slice(0,30))console.log("FAILED "+b.id+" | "+(b.error||"").slice(0,200));process.exit(bad.length?1:0)' "$A/logs/land-$ch.ndjson" || { echo "scoped tests failed: not landed"; exit 5; }; }
git -C $M fetch -q $C "HEAD" && git -C $M merge -q --ff-only FETCH_HEAD && echo "landed $n commits of $ch: main at $(git -C $M rev-parse --short HEAD)"
