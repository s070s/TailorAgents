#!/usr/bin/env bash
# peek.sh <BATCH>: dry run of the landing, outcomes, files outside the list, and each added line that holds a skip in a test file the guard check names
W=@@WORK@@; b=$1; cd $W; N=/opt/node24/bin/node
out=$($N tools/land.mjs $b --dry 2>&1 | tail -6); echo "$out"
$N -e 'const r=require("./fix/"+process.argv[1]+".json");for(const f of r.findings)if(f.outcome!=="fixed"||(f.options||[]).length)console.log(" ",f.id,f.outcome,"|",String(f.why).slice(0,500),"| options:",JSON.stringify(f.options||[]).slice(0,500));console.log("needs_files:",JSON.stringify(r.needs_files).slice(0,900))' $b
base=$(cat fix/$b.base); for f in $(echo "$out" | grep -o "more skips: [^;]*" | sed 's/more skips: //'); do echo "== added skip lines in $f"; git -C wt/$b diff $base..HEAD -- "$f" | grep "^+.*\(\.skip(\|skip:\|\.todo(\|\.only(\)" | cut -c1-220; echo "-- removed:"; git -C wt/$b diff $base..HEAD -- "$f" | grep "^-.*\(\.skip(\|skip:\|\.todo(\|\.only(\|^-\s*test(\)" | cut -c1-200 | head; done
git -C wt/$b diff $base..HEAD --stat | tail -1
