date -u; echo locks held
for i in $(seq 1 1800); do [ -s /home/user/a4/scratch/gate.sha ] && break; sleep 1; done
[ -s /home/user/a4/scratch/gate.sha ] || { echo "no commit named"; exit 9; }
bash /home/user/a4/work/tools/gate.sh "$(cat /home/user/a4/scratch/gate.sha)" "${GATE_NAME:-gate}"; r=$?; date -u; exit $r
