#!/usr/bin/env bash
# usage: repeat_run.sh <N> [-L cpu_loops] [-P parallel_noise] [-z] [-p required_pass_regex] -- cmd [args...]
# Runs cmd N times sequentially (the "alone" proof), judging each run with gate-and-ci-verdict's verdict.sh
# (VERDICT_SH names another one): exit code, VERDICT_ERROR_RE and "0 tests ran" fail it; -z allows 0 tests and -p names
# a line that must be in the log, for example the line of the passed test. With -P K, K extra copies of the same
# command run concurrently as background load during every measured run (the "under load" proof):
# only for a test whose runs share no state. With -L K, K busy loops load the CPU instead, which fits every test.
# A copy that ended in the first half of the measured run, more than 2 s before its end, gets a warning line: that run
# had less load. A copy that failed gets one of its own: it is the test itself, so this is a red under load.
# Each copy and loop is stopped with all its child processes when its measured run ends (VERDICT_TIMEOUT, default 300 s,
# plus a 30 s kill grace at most). Its own timeout is only a backstop for a hard-killed script, set past that end, so
# the tree kill stops it and not its timeout: on Windows a timeout can miss a native grandchild such as node. A loop
# also ends itself once the script is gone: job control keeps it out of the process group a hard stop ends.
# Prints one line per run and a tally "PASS x/N"; exits 0 only when all N passed, 1 when not, 2 on a usage error.
# Needs bash 5 or newer (EPOCHREALTIME).
set -uo pipefail
usage() { echo "usage: repeat_run.sh N [-L K] [-P K] [-z] [-p re] -- cmd..." >&2; exit 2; }
n=${1:-}; shift; noise=0; loops=0; judge=()
while [ $# -gt 0 ]; do
  case $1 in
    -L) loops=${2:-}; shift 2 || usage ;;
    -P) noise=${2:-}; shift 2 || usage ;;
    -p) judge+=(-p "${2:-}"); shift 2 || usage ;;
    -z) judge+=(-z); shift ;;
    --) shift; break ;;
    *) break ;;
  esac
done
[ $# -gt 0 ] || usage
case $n in ''|0*|*[!0-9]*) usage ;; esac
case $noise in ''|*[!0-9]*) usage ;; esac
case $loops in ''|*[!0-9]*) usage ;; esac
[ -n "${EPOCHREALTIME:-}" ] || { echo "repeat_run.sh: needs bash 5 or newer (EPOCHREALTIME); this is bash ${BASH_VERSION:-unknown}" >&2; exit 2; }
verdict=${VERDICT_SH:-$(dirname "${BASH_SOURCE[0]//\\//}")/../../gate-and-ci-verdict/scripts/verdict.sh}
[ -f "$verdict" ] || { echo "repeat_run.sh: $verdict not found" >&2; exit 2; }
t=${VERDICT_TIMEOUT:-300}; err=${VERDICT_ERROR_RE:-}
case $t in ''|*[!0-9]*) echo "repeat_run.sh: VERDICT_TIMEOUT must be whole seconds" >&2; exit 2 ;; esac
noise_backstop=$((t + 40))
pass=0; warned_runs=0

# The direct children of a process. Git Bash has no pgrep; its ps lists PID and PPID first, after a status letter on
# some lines (S for a stopped process), native programs (node) started from its shells included.
child_pids() {
  if command -v pgrep > /dev/null; then pgrep -P "$1"; return; fi
  ps | awk -v parent="$1" 'NR > 1 { offset = ($1 ~ /^[0-9]+$/) ? 0 : 1; if ($(2 + offset) == parent) print $(1 + offset) }'
}

# Stops a process and everything it started, children first. On Windows (Git Bash/MSYS) a plain kill misses native
# programs such as node or npx, so each process's Windows tree goes too (taskkill /T). That tree alone is not enough:
# Windows does not see a native grandchild under timeout and bash -c as part of it, so the walk follows the shell's own
# parent links. The process is frozen during the walk, so a shell cannot start its next command meanwhile.
kill_tree() {
  local pid=$1 child winpid
  kill -STOP "$pid" 2> /dev/null
  for child in $(child_pids "$pid" 2> /dev/null); do kill_tree "$child"; done
  if [ -r "/proc/$pid/winpid" ]; then
    winpid=$(cat "/proc/$pid/winpid")
    MSYS_NO_PATHCONV=1 taskkill /T /F /PID "$winpid" > /dev/null 2>&1
  fi
  kill "$pid" 2> /dev/null
  kill -CONT "$pid" 2> /dev/null
}

pids=()
stop_noise() { for p in "${pids[@]+"${pids[@]}"}"; do kill_tree "$p"; done; }
# Ctrl+C or a TERM signal stops the measured run and the noise at once. Bash holds a trap back while a foreground
# command runs, so the measured run is a background job and the script waits for it.
measured=""; log=""
trap '[ -n "$measured" ] && kill_tree "$measured"; stop_noise; wait 2> /dev/null; [ -n "$log" ] && rm -f "$log".copy* "$log.verdict"; exit 130' INT TERM

for i in $(seq 1 "$n"); do
  pids=()
  scratch=${TMPDIR:-/tmp/{{agents:temp-name}}}; mkdir -p "$scratch"
  log=$(mktemp "$scratch/repeat.$i.XXXX.log")
  # EPOCHREALTIME without its decimal mark is the time in microseconds.
  started=${EPOCHREALTIME//[!0-9]/}
  # Job control gives each job a process group of its own. Without it, a signal to the group of this script (`timeout <n>
  # bash repeat_run.sh ...`) also ends the jobs' shells, and kill_tree no longer finds the timeouts they started.
  set -m
  for copy in $(seq 1 "$noise"); do
    ( timeout --kill-after=10 "$noise_backstop" "$@"; echo "$? ${EPOCHREALTIME//[!0-9]/}" > "$log.copy$copy" ) < /dev/null > /dev/null 2>&1 &
    pids+=($!)
  done
  for _ in $(seq 1 "$loops"); do
    ( end=$((SECONDS + noise_backstop)); while [ "$SECONDS" -lt "$end" ] && kill -0 "$$" 2> /dev/null; do :; done ) < /dev/null > /dev/null 2>&1 &
    pids+=($!)
  done
  bash "$verdict" -t "$t" ${err:+-e "$err"} "${judge[@]+"${judge[@]}"}" -l "$log" -- "$@" > "$log.verdict" &
  measured=$!; set +m
  wait "$measured"; rc=$?; measured=""
  line=$(< "$log.verdict")
  took=$((${EPOCHREALTIME//[!0-9]/} - started)); warnings=""
  for copy in $(seq 1 "$noise"); do
    read -r copy_rc copy_end 2> /dev/null < "$log.copy$copy" || continue # still running
    lasted=$((copy_end - started))
    times="after $((lasted / 1000)) of $((took / 1000)) ms"
    if [ "$copy_rc" -ne 0 ]; then
      warnings+="warning: run $i: copy $copy of the test failed with exit $copy_rc $times"$'\n'
    # $took also holds the start of bash and verdict.sh's greps, slow in Git Bash: 2 s of it count for nothing.
    elif [ $((2 * lasted)) -lt "$took" ] && [ $((took - lasted)) -gt 2000000 ]; then
      warnings+="warning: run $i: copy $copy ended $times: less load than asked"$'\n'
    fi
  done
  stop_noise; wait 2>/dev/null
  rm -f "$log".copy* "$log.verdict"
  [ $rc -eq 2 ] && exit 2 # verdict.sh refused its options and said why: no run would be judged
  [ $rc -eq 0 ] && pass=$((pass+1))
  echo "run $i/$n: $line"
  [ -n "$warnings" ] && { printf '%s' "$warnings"; warned_runs=$((warned_runs+1)); }
done
[ "$warned_runs" -gt 0 ] && warned="; $warned_runs run(s) with a warning about a copy" || warned=""
echo "PASS $pass/$n (noise copies: $noise, CPU loops: $loops$warned)"
[ "$pass" -eq "$n" ]
