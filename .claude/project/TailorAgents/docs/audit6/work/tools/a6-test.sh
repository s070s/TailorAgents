#!/usr/bin/env bash
# The only way to run tests, renders and hooks of TailorAgents in this container.
# It copies the tree, then runs in a private mount, process and network namespace as the unprivileged user "claude":
# clean environment, Node 24, scratch home with the Windows folder layout, private /tmp, no network, no pwsh.
#   a4-test.sh <tree> [options] <test files...>   scoped tests
#   a4-test.sh <tree> [options] --full            the whole suite
#   a4-test.sh <tree> [options] --cmd '<bash>'    any command, started in the copy of the repo; @@TRIAL@@/out is kept
# Options: --name <id> (results in logs/<id>.*), --conc <n>, --minutes <n> (limit of the whole run), --no-lock (coordinator only),
#          --no-lad (without LOCALAPPDATA/APPDATA), --uv (uv on PATH, offline: the Python script tests run instead of being skipped),
#          --browser (Playwright and Chromium of this container: the browser tests run)
# Test runs have 2 slots; --cmd trials have 3 slots of their own (default limit 10 minutes).
# Results: logs/<id>.log, .ndjson (one line per test), .exit (written last). Exit 75 = busy (no lock for 30 minutes).
set -uo pipefail
VERSION=4
A=@@WORK@@; here=$(cd "$(dirname "$0")" && pwd)
tree=$(cd "$1" && pwd) || exit 2; shift
name="t$(date +%H%M%S)-$$"; conc=2; minutes=40; lock=1; lad=1; uv=0; browser=0; mode=files; cmd=; files=()
while [ $# -gt 0 ]; do case $1 in
  --name) name=$2; shift 2;; --conc) conc=$2; shift 2;; --minutes) minutes=$2; shift 2;; --no-lock) lock=0; shift;;
  --no-lad) lad=0; shift;; --uv) uv=1; shift;; --browser) browser=1; shift;; --full) mode=full; shift;; --cmd) mode=cmd; cmd=$2; shift 2;; *) files+=("$1"); shift;; esac; done
[ $mode = cmd ] && [ $minutes = 40 ] && minutes=10
mkdir -p $A/logs $A/scratch/out; log=$A/logs/$name.log; nd=$A/logs/$name.ndjson; ex=$A/logs/$name.exit; rm -f "$ex" "$nd"; : > "$log"
finish() { echo "$1" > "$ex"; echo "exit $1  log $log"; exit "$1"; }
if [ $mode = files ] && [ ${#files[@]} -eq 0 ]; then echo "name test files, --full or --cmd" >&2; finish 2; fi
if [ $lock = 1 ] && [ $mode = cmd ]; then # short trials: up to 3 at once
  for ((i = 0; i < 900; i++)); do for k in 1 2 3; do exec 9>$A/scratch/cmd.$k.lock; flock -n 9 && break 2; done; sleep 2; done
  flock -n 9 || { echo "busy: no trial slot within 30 minutes" | tee -a "$log"; finish 75; }
elif [ $lock = 1 ]; then # test files: 2 runs at once
  for ((i = 0; i < 900; i++)); do for k in 1 2; do exec 9>$A/scratch/test.$k.lock; flock -n 9 && break 2; done; sleep 2; done
  flock -n 9 || { echo "busy: no test slot within 30 minutes" | tee -a "$log"; finish 75; }; fi
run=$(mktemp -d $A/scratch/run-XXXXXX); trap 'rm -rf "$run"' EXIT
mkdir -p "$run"/{repo,home/AppData/Local/Temp,home/AppData/Roaming,tmp,out,scratch}
cp -a "$tree/." "$run/repo/" || finish 2
chown -R claude:claude "$run"; chmod 755 "$run"; chmod 1777 "$run/tmp"
{ echo '#!/usr/bin/env bash'; echo 'cd @@TRIAL@@/repo || exit 2'
  case $mode in
    cmd) printf '%s\n' "$cmd";;
    full) echo 'node tools/run-tests.mjs --test-reporter=@@TRIAL@@/reporter.mjs --test-reporter-destination=@@TRIAL@@/out/tests.ndjson --test-reporter=dot --test-reporter-destination=@@TRIAL@@/out/dots.txt';;
    files) printf 'node tools/run-tests.mjs --test-reporter=@@TRIAL@@/reporter.mjs --test-reporter-destination=@@TRIAL@@/out/tests.ndjson --test-reporter=dot --test-reporter-destination=@@TRIAL@@/out/dots.txt'; printf ' %q' "${files[@]}"; echo;;
  esac; } > "$run/start.sh"
cp "$here/reporter.mjs" "$run/reporter.mjs"; chmod 644 "$run/start.sh" "$run/reporter.mjs"
E=(HOME=@@TRIAL@@/home USERPROFILE=@@TRIAL@@/home TEMP=@@TRIAL@@/home/AppData/Local/Temp TMP=@@TRIAL@@/home/AppData/Local/Temp
   PATH=/opt/node24/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=C.UTF-8 USER=claude LOGNAME=claude SHELL=/bin/bash TERM=dumb
   AGENTS_TEST_SCRATCH_DIR=@@TRIAL@@/scratch AGENTS_TEST_CONCURRENCY=$conc AGENTS_TEST_TIMEOUT_MS=300000)
# start.sh stays the first process of the namespace (no exec): bash collects ended orphans, else they look alive
E+=(AGENT_GIT_BASH_PATH=/usr/bin/bash)
[ $lad = 1 ] && E+=(LOCALAPPDATA=@@TRIAL@@/home/AppData/Local APPDATA=@@TRIAL@@/home/AppData/Roaming)
[ $uv = 1 ] && { mkdir -p "$run/uvbin"; cp "$(command -v uv || echo @@HOME@@/.local/bin/uv)" "$run/uvbin/uv"; chmod 755 "$run/uvbin" "$run/uvbin/uv"; E+=(PATH=@@TRIAL@@/uvbin:/opt/node24/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin UV_OFFLINE=1 UV_PYTHON_DOWNLOADS=never); }
[ $browser = 1 ] && E+=(PLAYWRIGHT_CORE_DIR=/opt/node-tools/node_modules/playwright-core PLAYWRIGHT_CORE=/opt/node-tools/node_modules/playwright-core CHROME_PATH=/opt/pw-browsers/chromium PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers)
start=$(date +%s)
timeout -k 20 "${minutes}m" unshare --mount --pid --fork --kill-child --net bash -c '
  mount --make-rprivate / && mkdir -p @@TRIAL@@ && mount --bind "$0" @@TRIAL@@ && mount --bind "$0/tmp" /tmp && mount -t proc proc /proc && python3 -I -c "import fcntl,socket,struct;s=socket.socket();r=struct.pack(\"16sh14x\",b\"lo\",0x49);fcntl.ioctl(s,0x8914,r)"
  shift 0; exec setpriv --reuid=claude --regid=claude --clear-groups --no-new-privs env -i "$@" bash @@TRIAL@@/start.sh' "$run" "${E[@]}" >> "$log" 2>&1 9>&-
rc=$?; took=$(( $(date +%s) - start ))
[ $rc = 124 ] && echo "TIME LIMIT of $minutes minutes reached" | tee -a "$log"
[ -f "$run/out/tests.ndjson" ] && cp "$run/out/tests.ndjson" "$nd"
if [ $mode = cmd ]; then rm -rf "$A/scratch/out/$name"; cp -r "$run/out" "$A/scratch/out/$name"; tail -c 6000 "$log"; echo "files kept in $A/scratch/out/$name"; fi
if [ -f "$nd" ]; then node "$here/summary.mjs" "$nd" | tee -a "$log"; fi
echo "wrapper v$VERSION, $took s" | tee -a "$log"
finish $rc
