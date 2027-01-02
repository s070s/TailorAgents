# Audit 6: fixes landed on the work branch

Written by the coordinator after each landing. Row ids are those of `registry.md`.

## Landed batches

| Batch | Rows | Commits | Count | Reviews | Two reviewers |
|---|---|---|---|---|---|
| H01 | R6-005, R6-007 | `c4b7673..f53d0a2` | 2 | 2 | yes |
| M01 | R6-023, R6-025, R6-026, R6-046, R6-105 | `f53d0a2..449ee10` | 6 | 2 | no |
| M06 | R6-096, R6-101, R6-102, R6-097, R6-117, R6-118, R6-122 | `449ee10..1bebe46` | 8 | 2 | no |
| M10 | R6-127, R6-129, R6-130 | `1bebe46..f7fc020` | 3 | 1 | no |
| M05 | R6-074, R6-075, R6-076, R6-079 | `f7fc020..3af1609` | 6 | 2 | no |
| M07 | R6-114, R6-115, R6-120, R6-121 | `3af1609..65afc64` | 6 | 4 | yes |
| M04 | R6-080, R6-078, R6-081, R6-082, R6-083, R6-086, R6-087 | `65afc64..d9a5e5a` | 12 | 2 | no |
| M09 | R6-091, R6-089, R6-090, R6-092, R6-095 | `d9a5e5a..6afde38` | 9 | 2 | no |
| H02 | R6-001, R6-003, R6-002 | `6afde38..5f7dc22` | 7 | 6 | yes |

## Intended guard verdict changes

Each line is a command form whose verdict a fix changed on purpose (from the fix agent's result, checked by the reviewers).

- R6-080 (M04): heavy.mjs --gate: exit 2, not run, for a command with ";" or a line break before a further command, a single "&", or "\|\| echo\|printf\|true\|:\|cat\|tail\|head\|exit 0" (also a group of only these, with a following "exit" or "exit $?") outside quotes
- R6-080 (M04): heavy.mjs --cache: the same forms run, but "cache off for this run (a failure before ... would not show; join the commands with &&)": no pass stored or reused
- R6-080 (M04): accepted: "&&", "\|", quoted or escaped separators, redirects (2>&1, &>, >\|), comments, here-document bodies, ";" inside if/for/while/case/function, after set -e without "&&", "t; rc=$?; ...; exit $rc", "t; exit $?", "t; exit", after echo/export/set/NAME=value, "a \|\| exit", "a \|\| exit 1", "a \|\| exit $?" and "a \|\| { ...; exit 1; }" also with commands after them, a separator in front of "exit <n>" or of a last "false", --pwsh, runs without --cache and --gate
- R6-091 (M09): --root <relative> --tests <relative>/<folder>: warning and no TEST-ONLY row -> the same rows as with an absolute root
- R6-092 (M09): lone cargo 'test result: ok. 0 passed; ...': PASS -> FAIL
- R6-092 (M09): only go '[no tests to run]' lines: PASS -> FAIL
- R6-092 (M09): only go '[no test files]' lines: PASS -> FAIL
- R6-092 (M09): the same beside a go ok line, a cargo 'N passed' line or a go -json test pass event: stays PASS
- R6-092 (M09): any of them with -z: stays PASS
- R6-092 (M09): cargo bench '0 passed; ...; N measured;' alone: stays PASS as at the base (failed between the two commits)
- R6-092 (M09): go lines behind a task runner's prefix, one package with tests: stays PASS as at the base (failed between the two commits)
- R6-095 (M09): 'Tests: N skipped[, M todo], K total' (Jest) alone: PASS -> FAIL
- R6-095 (M09): 'Tests  N skipped [\| M todo] (K)' (Vitest) alone: PASS -> FAIL
- R6-095 (M09): a totals line with a passed count: stays PASS
- R6-095 (M09): with -z: stays PASS
- R6-001 (H02): allow -> block: docker exec web env \| grep DB_ (\| rg -i postgres), docker compose config \| grep -i postgres
- R6-001 (H02): allow -> block: any grep or rg with context or passthru behind a credential output, whatever the pattern: docker compose config \| grep -A10 environment, \| grep -A3 ports, \| rg -C 2 image, \| rg --passthru image, docker inspect web \| grep -A20 Env (also -A5 State), env \| grep -A20 PATH, env \| grep -A3 proxy
- R6-001 (H02): allow -> block: kubectl get secret db -o yaml \| grep password, heroku config -a app \| grep 'DB_PASSWORD: ', terraform output -json \| grep '"db_password": '
- R6-001 (H02): allow -> block (local environment too, also where no such variable exists): env \| grep ROOT, env \| grep -i db\|redis\|aws\|jwt\|stripe\|postgres\|mysql, gci env:*ROOT*, gci env:AWS*
- R6-001 (H02): unchanged free: docker compose config \| rg image, docker inspect web \| rg IPAddress, env \| grep -i proxy, docker exec web env \| grep -i proxy, docker compose config \| grep -c -A2 password
- R6-001 (H02): allow -> block (review repair): behind another program's credential output, a search whose pattern has a word that names a credential: grep MYSQL_PASSWORD, GITHUB_TOKEN, OPENAI_API_KEY, SMTP_PASSWORD, db-password, -E '^MYSQL_(USER\|PASSWORD)', and PowerShell \| Where-Object { $_ -match 'GITHUB_TOKEN' }
- R6-001 (H02): allow -> block (review repair): patterns anchored or quoted to the printed lines: compose config '^\s+POSTGRES_', ' DB_', '^      DB_', '^ +[A-Z_]+:'; docker inspect '^\s+"DB_', '"[A-Z_]+=', -o '"[A-Z_]*=[^"]*"'; kubectl -o yaml '^  password', '^  [a-z_]+:'; dotnet user-secrets list 'password =', '^[A-Z_]+ = '
- R6-001 (H02): unchanged free: docker compose config \| grep -E '^  [a-z]+:' (service names), '^    [a-z]+:', docker inspect web \| grep '"Name":', env \| grep -i proxy
- R6-003 (H02): allow -> block: docker compose config \| yq .services.web, .services, '.services[]'; docker compose config --format json \| jq .services.web; kubectl get secrets -o json \| jq .items, '.items[0]'
- R6-003 (H02): allow -> block: kubectl get secret(s) with -o jsonpath '{.items[0]}', '{.items[*]}', '{.metadata}', '{.metadata.annotations}' (also the single last-applied annotation and inside range), jsonpath-as-json '{.items[*]}', go-template '{{.items}}' or '{{printf "%v" .}}', custom-columns=A:.metadata.annotations (also without the dot), --template='{{.metadata.annotations}}'
- R6-003 (H02): allow -> block: docker inspect --format json web, -f json web, -f '{{printf "%v" .Config}}', '{{println .}}', '{{with .Config}}...{{end}}'
- R6-003 (H02): allow -> block by the same rule: terraform output -json \| jq .services.value (an output that happens to be named services)
- R6-003 (H02): unchanged free: yq .services.web.ports and .image, '.services[].image', jq '.[0].State', docker inspect -f '{{json .Config.Labels}}', '{{.Config.Image}}', range over .NetworkSettings.Networks, jsonpath {.metadata.name}, {.items[0].metadata.name}, {range .items[*]}{.metadata.name}{end}, go-template range over .items printing .metadata.name, custom-columns=NAME:.metadata.name,TYPE:.type
- R6-003 (H02): block -> allow again (free before the batch): kubectl get secret db -o jsonpath='{.metadata.annotations.cert-manager\.io/issuer-name}' and other dotted single annotations
- R6-003 (H02): unchanged block: {.items[[[...x} with 30 brackets (now judged at once, it took 47 s)
- R6-002 (H02): allow -> block (PowerShell): (kubectl get secret db -o json \| ConvertFrom-Json).data.password, (docker inspect web \| ConvertFrom-Json)[0].Config.Env, docker inspect web \| ConvertFrom-Json (also \| ConvertTo-Json, \| Format-List, \| Out-File, \| Select-Object -ExpandProperty Config), (terraform output -json \| ConvertFrom-Json).db_password.value, (docker compose config --format json \| ConvertFrom-Json).services.web, (az keyvault secret show ... \| ConvertFrom-Json).value, \| ForEach-Object { $_.data }
- R6-002 (H02): allow -> block (PowerShell), by the same words jq already refuses: a member such as .database_url.value
- R6-002 (H02): allow -> block (Bash): kubectl get secret db -o json \| python3 -m json.tool, docker inspect web \| python3 -m json.tool
- R6-002 (H02): unchanged free: (docker inspect web \| ConvertFrom-Json)[0].State.Status, $t = terraform output -json \| ConvertFrom-Json, $x = (...).Config.Env, .metadata.name, .url.value, \| Select-Object Name, State, \| Format-Table Name, \| ForEach-Object { $env:DB = $_.SecretString }, python3 -c code that reads the pipe
- R6-002 (H02): allow -> block (review repair, PowerShell): ... \| Select-Object -ExpandProperty services \| Select-Object -ExpandProperty web, (...).services \| ForEach-Object { $_.web }, \| % services \| % web, (...).data \| Select-Object -ExpandProperty connstr, (...).data \| Format-List username, url
- R6-002 (H02): allow -> block (review repair, Bash): jq .services \| jq .web and other chains that add up to a parent or a secret
- R6-002 (H02): allow -> block (review repair): (terraform output -json \| ConvertFrom-Json).PSObject.Properties, .Properties.Value, \| Select-Object Name, Value, -AsHashtable .Values, (...).services.PSObject.Properties.Value
- R6-002 (H02): allow -> block (review repair): % { $c = $_.Config; $c.Env }, % { $d = $_.data; $d.password }
- R6-002 (H02): allow -> block (review repair): \| Get-Member or gm, Write-Output, echo, write, Group-Object, group behind a parsed credential; Write-Output, Write-Host, Group-Object and json_pp behind any printed credential
- R6-002 (H02): block -> allow (review repair, free before the batch): % { $x = $_; $x.Name }, and % { $x = $_ } whose variable the block does not read
- R6-002 (H02): unchanged free: (...).PSObject.Properties.Name, .PSObject.Properties \| Select-Object Name, \| ForEach-Object { $_.Name }, -AsHashtable .Keys, .items \| Select-Object -ExpandProperty metadata \| Select-Object name, [0] \| Select-Object -ExpandProperty Config \| Select-Object Image, jq .services \| jq .web.ports, jq .metadata \| jq .name
- R6-002 (H02): allow -> block (second repair, PowerShell): (docker inspect web \| ConvertFrom-Json)[0].Config.PSObject.Properties, .Value of it, \| Select-Object Name, Value, \| ForEach-Object { "$($_.Name)=$($_.Value)" }, -AsHashtable .Config.Values, .Config[0], .ContainerConfig
- R6-002 (H02): allow -> block (second repair, Bash): docker inspect web \| jq '.[0].Config[]', jq '.[0].ContainerConfig', jq .[0].Config \| jq -s .[0] and az keyvault secret show \| jq .value \| jq -s .[0] (both blocked before the batch), docker compose config --format json \| jq .services \| jq -s .[0].web
- R6-002 (H02): allow -> block (second repair): (terraform output -json \| ConvertFrom-Json).PSObject.Members, .Members.Value, .Members \| Format-Table Name, Value
- R6-002 (H02): allow -> block (second repair): ForEach-Object -Begin { } -Process { $_.Config.Env } (also with -End, and -Process { }, { }); % { ($x = $_) }, % { ($c = $_.Config.Env) }, % { $x = $y = $_; $y }
- R6-002 (H02): block -> allow (second repair, free before the batch): \| ForEach-Object -Process { $_ } \| Select-Object Name, -Process { $_.Config } \| Select-Object Image (the pipe behind the block is now followed)
- R6-002 (H02): unchanged free: .Config.PSObject.Properties.Name, .Config.PSObject.Members.Name, .Config.Labels, .Config.Image, jq .[0].Config \| jq .Image, jq .services \| jq -s .[0].web.ports, % { if ($c = $_.Config) { $c.Image } }, % { $x = $y = $_.Config; $x.Image }, { $env:DB = $_.SecretString }, -Begin { $n = 0 } -Process { $n++; $_.Name } -End { $n }
- R6-002 (H02): block -> allow against the state before the batch, prints nothing (the filter fails or gives null): jq .[0].Config \| jq .value, az keyvault secret show \| jq .value \| jq .value

## Costs and trade-offs the fixes name

- R6-005 (H01): One hash compare of the repo's skill files per session start; one line more in three repo rules prefaces; copies remain in <config>/tailor-agents/skills after an uninstall of the set-up until --remove-pc-copies runs.
- R6-007 (H01): One more GET of the live sitemap (and its children) per run; SKILL.md body +about 370 B, no every-session text.
- R6-023 (M01): Many department 20 cards move from the planner (strongest model) to the implementer (cheaper model); design cards keep the planner. About 200 B more in the orchestrator body, opened on use.
- R6-025 (M01): About 130 B more in a body opened on use.
- R6-026 (M01): About 300 B in two bodies opened on use.
- R6-046 (M01): About 370 B in the releaser body, loaded only when a release runs, and about 240 B in the parallel-helpers body; no every-session number grows.
- R6-105 (M01): About 350 B in two bodies and one reference.
- R6-096 (M06): The condition words are an English heuristic. A Done line in a section above the entries wins over a later reopening written below it. program-ledger body grows slightly; no every-session byte. "merged <ID>" in the middle of a sentence part ("Today merged P-1") or after ":" now stays open; the preferred form "<ID> merged" is not affected.
- R6-101 (M06): About 450 bytes in two bodies; no description changed. No eval was added (evals.json is not in the batch files).
- R6-102 (M06): About 400 bytes in one body.
- R6-117 (M06): A TEMP/TMP override folder cannot be removed while TEMP still names it (it is the temp folder then); the variable must be restored first.
- R6-122 (M06): Git-ignored files of a worktree are not checked (worktree.mjs does check them). One to two git calls per worktree found.
- R6-127 (M10): The skill body grows by 311 B, loaded only when the skill is used; no every-session number changes.
- R6-129 (M10): About 150 B more per client in a skill body loaded only with the skill.
- R6-074 (M05): Description is 127 characters instead of 130: 'or release a game' became 'release', 'engine code' became 'coding', 'reversing' became 'RE'. The guide grew by about 100 bytes, read on demand.
- R6-075 (M05): godot.md grows from 18,978 to 22,033 bytes for Godot work; code-review.md shrinks from 8,226 to 6,773 bytes. A Godot review now needs the engine guide open, which code-review.md tells the agent to do. The project.godot rule is read only with the engine-settings steps of game-dev, not in the Godot guide.
- R6-076 (M05): The same three-line ask text now sits in three phrases.json files.
- R6-079 (M05): git-gh description dropped the words 'commands' and 'shell' to pay for 'pull requests' (105 characters instead of 108). The reference is 2,089 bytes (about 600 more than first written), read only for pull-request work. No git-gh evals were added: the skill has no evals folder and that file is not in this batch.
- R6-114 (M07): SKILL.md grows on demand only; no every-session text changed.
- R6-120 (M07): One more section and up to 400 more events in an elevated report; skill body bytes grow, on demand only.
- R6-121 (M07): A flood of corrected WHEA errors is capped at the newest 200 events of that provider.
- R6-080 (M04): Refused although sometimes meant: "cd dir; t", "rm -rf x \|\| true && t", "server & t; exit $rc", "x \|\| cat y" as a real fallback, "if ! t; then exit 1; fi; u" and "{ t \|\| exit 1; }; u" (join with && or use a script). A command line quoted inside the command (bash -c "a; b") stays unseen. Loaded by heavy.mjs only for the check, no session text.
- R6-078 (M04): About 300 bytes in a reference that is opened only after the yes.
- R6-081 (M04): Word overlap is a heuristic: one question phrased very differently in two places shows twice with the hint, and a task naming the ID waits for both. A question made of small words only is compared with all its text.
- R6-082 (M04): A status written only in a quote or the resume line, or a bare "blocked", closes nothing: the question is shown again and collect step 3 drops it (the safe direction).
- R6-083 (M04): An A- item under an open heading or with an open mark never counts. A DESIGN.md already written with the old single section still lists its risk rows.
- R6-086 (M04): An undated "... decided: x" in the middle of a sentence is no longer taken as an answer and shows as open (the safe direction).
- R6-087 (M04): In a ledger a cell mark is left out when an entry above names the item with a status; a row with a filled answer cell closes its cell marks.
- R6-091 (M09): Where --root holds a folder of its own name, a value that repeats the --root argument is read as a path under the root; if nothing is there it only gets the warning line.
- R6-089 (M09): security-audit leads with 'Security check:' instead of 'Use for a security check or audit'; 'audit' stays in the name and the pointer. Both bodies grow by about 300-430 bytes, loaded only on use.
- R6-090 (M09): SKILL.md grows by 774 bytes (the finding estimated 150), loaded once per task; no every-session number grows.
- R6-092 (M09): A crate or module without tests now needs -z, its documented use.
- R6-095 (M09): Known rest: a Jest file that also has a todo test may still print 'Test Suites: 1 passed', which the positive pattern accepts.
- R6-001 (H02): Friction: a sample name can match a harmless filter on the local environment (env \| grep ROOT hits MYSQL_ROOT_PASSWORD). The batch's better_fix asked for the wider samples there too; giving the local environment only its real names plus the four old samples would remove this. Context flags block free forms such as grep -A3 ports; the refusal still only speaks about env (the hint is another finding, not in this batch). A search for a word such as secrets, secretName or CredentialSpec behind a program's output is refused although its lines may hold no value.
- R6-003 (H02): {{with .metadata}}{{.name}}{{end}}, {{(index .items 0).metadata.name}} and {.metadata['name']} are refused although they show only a name; the dotted forms stay free. A single annotation written with a quoted bracket key or go-template's index stays refused.
- R6-002 (H02): OWN_METADATA frees metadata names for the PowerShell member path only (they were free before); jq .metadata.name is still refused and belongs to the finding about jq false blocks, which can reuse PARENT_OF_SECRETS. A calculated property of Select-Object or Format-Table (@{n='S';e={$_.State.Status}}) is refused whatever it reads (free before the batch); ForEach-Object { [pscustomobject]@{...} } is the free form. The lexer splits such a hashtable, so reading it was not a few lines. An assignment in parentheses inside a block counts as printed also where another command or target takes it ([void]($x = $_), $y = ($x = $_)).

## Checks to run on Windows (task OAP-AUD6-WIN)

- R6-005 (H01): run node --test tests/tools/repo-clients.test.mjs on Windows (the new tests start the hook lines with pwsh there)
- R6-005 (H01): on a PC with the Copilot, OpenCode or Codex set-up, start a session in a repo that carries its set-up and check that <config>/tailor-agents/skills fills and no guard of the repo answers
- R6-097 (M06): remove-folder.mjs --path on a log in %TEMP% that a running process holds open: expect a "locked" line
- R6-117 (M06): --path "%TEMP%" and "%TEMP%\<client>" in short (8.3) and long spelling: refused
- R6-117 (M06): --path on a Documents folder redirected into OneDrive: refused
- R6-118 (M06): --path on a fresh clone in %TEMP% (read-only pack files): deleted, exit 0
- R6-122 (M06): a clean worktree with a node_modules junction that .gitignore names: git status stays empty and the folder goes
- R6-122 (M06): a worktree with core.autocrlf=true and no edits: not reported as uncommitted
- R6-130 (M10): changed without a Windows run: core/skills/stop-stale-processes/scripts/stale-processes.mjs, on an installed Codex run the list command (no option) and check that it lists instead of ending with a module error
- R6-076 (M05): not run on Windows: in Claude Code on a PC without Poppler, Read a CV PDF without the pages option and check that the pages show
- R6-120 (M07): changed without a Windows run: core/skills/windows-pc-diagnose/scripts/collect.ps1; run tests/skills/windows-pc-diagnose.test.mjs on Windows (its pwsh tests are skipped here)
- R6-120 (M07): run collect.ps1 without elevation: bootPerformance must be skipped with 'no boot events read without an elevated prompt' (or ok with events when the log is readable)
- R6-120 (M07): run collect.ps1 elevated and check the event field names, which are not verified on an installed PC: event 100 BootTime, MainPathBootTime, BootPostBootTime; events 101 to 110 Name, FriendlyName, TotalTime, DegradationTime; then run the fourth jq query of SKILL.md on that report and record the result
- R6-121 (M07): changed without a Windows run: core/skills/windows-pc-diagnose/scripts/collect.ps1; run it and check that systemEvents has no notRead entry for Microsoft-Windows-WHEA-Logger (queried without Id) or disk
- R6-121 (M07): check the owner steps on Windows: the Minidump copy from an elevated prompt (also one opened with another administrator account) into the first report folder, that the normal user can open the copy, WinDbg File > Open dump file with !analyze -v, and that the mdsched result stands in the System log under MemoryDiagnostics-Results
- R6-080 (M04): changed without a Windows run: core/scripts/heavy.mjs, in a clean checkout run heavy.mjs --cache -- "node -e \"process.exit(3)\"; echo done" twice (no "cached" line) and the same with --gate (exit 2)
- R6-080 (M04): changed without a Windows run: core/scripts/git-bash.mjs, in a clean checkout run heavy.mjs --gate -- "cd nowhere \|\| exit 1; echo x" (runs, exit 1) and heavy.mjs --gate -- "node -e \"process.exit(3)\" \|\| tail -1 README.md" (exit 2)

## PowerShell files changed without a Windows run (parse check only)

- `core/skills/windows-pc-diagnose/scripts/collect.ps1`

## Parts a fix left open

- R6-005 (H01, fixed): Windows session: let --remove-pc-copies (tools/install-repo.mjs removePcCopies) also clean tailor-agents/skills where repo-files.json exists, and let uninstall.ps1 remove these copies with the set-up

## Accepted lines of the guard check and the scan

- H01: `more skips: tests/skills/skill-scripts.test.mjs`. One new test (page-compare, live sitemap) skips when no browser is installed, the same condition as the five browser tests beside it (`noBrowserHere`). No existing test gained a skip.
- M07: `more skips: tests/skills/windows-pc-diagnose.test.mjs`. Two new tests (boot events) skip when PowerShell is missing, the same condition (`pwshMissingReason`) as the tests beside them. No existing test gained a skip.
- M05 (scan): `core/skills/tech-guides/games/godot.md:110` holds a Godot scene tree path (root node, then a name), not a folder of this container.
- M09: `more skips: tests/skills/long-run-skills.test.mjs` and `tests/skills/skill-scripts.test.mjs`. Four new tests skip when Python or bash is missing (`noPython()`, `bashPath`), the same conditions as the tests beside them. No existing test gained a skip.
