# Second verifier brief (audit 6)

The first verifiers of round 1 added findings of their own. Nobody has checked those yet. You check one group of them.
Follow `W/briefs/VERIFY.md` in full (`W` = `@@WORK@@`), with these differences:

1. Your unit is a group id (`V-A` to `V-D`). Its findings are in `W/results/<GROUP>.audit.json`; each keeps its first id (for example `R6-C-REPOPS-V2`) and names who found it (`found_by`).
2. For context you may read the audit and verify files of the unit a finding came from (`W/results/<UNIT>.audit.json`, `.verify.json`).
3. A full test run is in progress. Until the file `W/logs/base2.exit` exists, run no trial and no test (`a6-test.sh`); read only. When a finding can only be settled by a run, wait for that file with short checks (at most 40 minutes in all), then run the trial.
4. `new_findings` stays an empty list. Something new that you see goes into your one line of notes.
5. Write `W/results/<GROUP>.verify.json`, then run `node W/tools/check-result.mjs verify <GROUP>` until it prints ok.
