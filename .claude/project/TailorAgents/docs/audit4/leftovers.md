# Review points left open on purpose (taken up by a later packet)

| From | Task | Point | Goes to |
|---|---|---|---|
| w2-skre-p1.r2a | OAP-AUD4-W2-SKRE-08 | second secret name inside the ending of the first | chain w2-skre2 |
| w2-skre-p2.r1a | OAP-AUD4-W2-SKRE-12 | UTF-16 string right after a short ASCII string | chain w2-skre2 |
| w2-skre-p2.r1a | OAP-AUD4-W2-SKRE-10 | complete key with short base64 lines printed whole | chain w2-skre2 |
| w1-gfirst-first1.r3a | OAP-AUD4-W1-GUARD-02 | git checkout $(..) $(..) no longer asks (must); env -S git $(echo stash); list of loosened forms | fix round after first3 |
| w2-skrun-p1.r1b | OAP-AUD4-W2-SKRUN-03, -04 | flake-triage: -p passes a skipped test and fails quiet runners; failing load copy reported as "less load"; early-end check counts verdict.sh start time | extra packet in w2-skrun after p4 |
| w2-inst-p3.r1b | OAP-AUD4-W2-INST-11 | point on tests/install/uninstall.test.mjs:495 | with the patch OAP-AUD4-W2-INST-11.patch (new WINFIX task at the next task update) |
| pre-push slice01/02 (c5de6a3) | - | pre-bash checkCandidateReading does not run checkConfigSecretReads (settings file with a token, named in a branch) | packet w1-gfirst-left3 |
| pre-push slice01 | - | pre-bash followPipeline: afterOperators/next instead of endOperators for a command that goes on after its $( ): `head -n $((1+2)) <settings> \| wc -c` refused | same |
| pre-push slice02 | - | pre-bash small doubles: viaXargs/runsByXargs, BLOCK_OPENING_WORDS/BLOCK_OPENER_WORDS, inputs resolved in two places | same |
| pre-push slice03 | - | tools/run-tests.mjs, tools/replay-pre-bash.mjs keep own isMainModule copies | cross-area chain |
| pre-push slice04 | - | pre-read.js:145 one-line MCP text that starts with a web route and names a secret file is refused | W3 HOOKS or cross-area chain |
| pre-push slice06 | - | codex adapter test does not run configSecretCases().shell; 5 Bash cases with @@SETTINGS_FOLDER_OTHER@@ run for no client | cross-area chain |
| pre-push slice07 | - | heavy.mjs:78 apostrophe in a config dir; heavy.mjs:1092 `grep -c "don't x"` turns --cache off | cross-area chain |
| pre-push slice08 | - | tasks.mjs import --force message names edit only; empty purpose refused; workflow.mjs review-kind --range --json kind with review_push=off | cross-area chain |
| pre-push slice10 | - | repeat_run.sh needs bash 5 (EPOCHREALTIME) | cross-area chain |
| pre-push slice11 | - | gated-push.mjs/land.mjs callerGone: note at the start whether the caller answers; Windows check | cross-area chain + windows-checks.md |
| pre-push fixes review (c5de6a3) | - | pre-bash checkSwitchSettingsWrites on Codex takes `$x -eq '.codex/config.toml'` / `if ($changed -contains $f)` for a write: skip it for a statement that starts with $ (no &) followed by a comparison operator or in | packet w1-gfirst-left3 |
| pre-push fixes review | - | pre-bash analyzeCommand: set sleepSeconds = waitedBefore before readAlso(whole): `bash -c "sleep 20; ls" (Get-Location) x` counts 40 s; and `sh -c 'sleep 20; docker exec "$@"' _ $(x) sleep 20` counts 20 instead of 40 | same |
| pre-push fixes review (old) | - | `timeout 60 bash -c "sleep 20"; sleep 20` passes; `n=web; bash -c "sleep 20; curl $n"` asks; `X=1 cat "${a[@]}"` over 1024 texts skips the refusal | same |
| own finding 2026-12-27 | - | test wrapper hid uv and Playwright: Python and page tests were skipped in every run before 72a5faa; fixed in the wrapper (--uv, --browser); WIN task must still run them on Windows | windows-checks.md |
| pre-push slice01 (e2303ba, old) | - | `cmd /k <command>` is not taken for a bare start (core/hooks/cc/bare-interpreter.js) | task on small points across areas |
| pre-push slice01/02 (e2303ba, old) | - | real-looking account names in home paths of tests, names of other projects in core skill files | OAP-AUD4-OWN-01 (private details in the public repo) |
