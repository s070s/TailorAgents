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
| L08 | R6-350, R6-351, R6-352, R6-353, R6-354, R6-359, R6-356, R6-357, R6-358, R6-414 | `a1c500c..b8007bf` | 10 | 2 | no |
| M03 | R6-109, R6-111, R6-112, R6-113, R6-128, R6-132 | `b8007bf..af14ba4` | 8 | 2 | no |
| L03 | R6-250, R6-256, R6-278, R6-254, R6-273, R6-274 | `af14ba4..44388c0` | 9 | 2 | no |
| M13 | R6-016, R6-077, R6-018, R6-021, R6-044 | `44388c0..f924d10` | 8 | 4 | yes |
| L13 | R6-297, R6-298, R6-299, R6-300, R6-292, R6-302, R6-303, R6-304 | `f924d10..d3f8084` | 10 | 4 | yes |
| M18 | R6-106, R6-110 | `d3f8084..8c4e83a` | 2 | 1 | no |
| M11 | R6-067, R6-068, R6-069, R6-070, R6-126, R6-071, R6-072 | `8c4e83a..0b3f575` | 9 | 2 | no |
| L07 | R6-293, R6-328, R6-411, R6-415, R6-294, R6-295, R6-296, R6-291 | `0b3f575..c792a49` | 10 | 2 | no |
| M22 | R6-094, R6-100, R6-098, R6-099 | `3ccc1b6..ae3c621` | 6 | 2 | no |
| M19 | R6-019, R6-022, R6-020, R6-024 | `ae3c621..25227ec` | 7 | 2 | no |
| M21 | R6-065, R6-066, R6-073 | `25227ec..22131e7` | 4 | 2 | no |
| M20 | R6-116, R6-123, R6-124, R6-125 | `22131e7..ccf4383` | 6 | 4 | yes |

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
- R6-077 (M13): land.mjs --gate: refused now (was run): ';' or a line break behind which a command can fail unseen, a single '&' (also trailing, as in 'sleep 60 & true'), '\|\| echo\|printf\|true\|:\|cat\|tail\|head\|exit 0' and groups of only those, outside quotes
- R6-077 (M13): gated-push.mjs on /bin/sh, --step/--chain part/--e2e: refused now: ';' or a line break outside if/for/while/until/case (also 'cd web; t', 't; exit $?', 'set -e; a; b', 'x=$(t); u'), a single '&' including '&>file', '\|\| echo\|printf\|true\|:\|exit 0' and groups that start with those and do not end in 'exit <n>'
- R6-077 (M13): gated-push.mjs on cmd.exe: refused now: a single '&' including '&>file', a line break, '\|\| echo\|rem\|type\|ver\|true\|exit 0\|exit /b 0'
- R6-077 (M13): Still accepted in both: '&&', '2>&1', '>&2', quoted or escaped separators, '\|\| <check>', '\|\| exit 1', '\|\| { echo x; exit 1; }'; on /bin/sh also a trailing ';', 'echo\|export\|set\|unset\|NAME=value' in front of ';', '\|\| exit 1; next'
- R6-077 (M13): gated-push.mjs on /bin/sh, refused now (was accepted): echo\|printf\|true\|:\|export\|set\|unset followed by "&&" or "\|\|" and a ";" or line break behind the list (e.g. "export CI=1 && t; u", "echo start && t; echo done", "set -u && t<newline>u")
- R6-077 (M13): gated-push.mjs on /bin/sh, refused now: a substitution in front of ";" or a line break ("export X=$(t); u", "echo $(t); u", "X=\"$(t)\"; u", "echo \"`t`\"; u", also "$((1+1))"), and "X=1&&t; u"
- R6-077 (M13): gated-push.mjs on /bin/sh, refused now: "\|\| cat", "\|\| tail", "\|\| head" (and groups that start with them and do not end in "exit <n>")
- R6-077 (M13): Still accepted: "echo start; t", "export CI=1; t", "CI=1; t", "echo '$(a)' \"\\$(b)\"; t"
- R6-044 (M13): review-kind under review=sized: payment, payments, billing, upload, uploads as file-name words and payments?/, billing/, uploads?/ folders: self -> agent
- R6-044 (M13): review-kind label of auth, secret, token, permission and security paths: 'guard and hook code' -> 'login, secrets and payments' (kind unchanged)
- R6-044 (M13): review-kind under review=sized: login, logins, logon, signin as file-name words, "sign in" and "log in" as two words, and login/, logins/, logon/, log-in/, signin/, sign-in/, sign_in/ folders: self -> agent
- R6-094 (M22): plan-check.mjs: exit 1 instead of 0 for a plan with a row of another cell count
- R6-094 (M22): plan-check.mjs: a six-column table whose header does not start with Requirement and have Level as third cell is no longer read as the plan (exit 1 "no rows under ... header" when it is the only table)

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
- R6-352 (L08): About 30 bytes in SKILL.md and about 900 bytes in files opened on demand.
- R6-353 (L08): A PC without WSL writes a short script; ImHex is no longer named for headers (it stays in section 2).
- R6-359 (L08): About 190 bytes in SKILL.md and 280 in native.md.
- R6-357 (L08): One extra short call per task; about 200 bytes in a body loaded on demand.
- R6-358 (L08): About 430 bytes in a body loaded on demand.
- R6-111 (M03): SKILL.md body grows by one table row and about three lines (loaded on demand). A faded and a solid text with the same painted colour are now two lines, so the count of failing pairs can be one higher for such a case.
- R6-112 (M03): A heading scan now loads every page twice by default, as the contrast scan does. A local() font face counts as a system font. While fonts-drawn still prints an empty font for deeply nested text (another finding, another batch), such a sample is listed as drawn with nothing.
- R6-113 (M03): About 0.4 KB more in the web-quality-audit body; the area rows are longer.
- R6-128 (M03): The lighthouse trigger words "Run Lighthouse ... read the scores" and "page-performance task" became "Lighthouse ... scores" and "page speed or SEO". The body also allows Lighthouse for an SEO task. finish-checklist still names only page performance (see needs_files).
- R6-132 (M03): In a cloud session the scripts still need to find a browser (another finding, another batch). references/font-match-and-preview.md does not name --local-root (not in this batch).
- R6-250 (L03): The source scripts can no longer be run unrendered without --temp-name (they would make a folder named after the slot), as with other slotted scripts.
- R6-016 (M13): One node call more per landing in which both sides changed a project folder with a task list. The built list is amended into the merge commit (as on the conflict path) instead of a commit of its own.
- R6-077 (M13): Test inputs changed because the old form is the defect: in land.test.mjs the background-program gate is now bash -c "sleep 60 & true"; in gated-push.test.mjs 'cd web; node check.mjs' and 'cd web 2>&1; node check.mjs' stay in the accepted list on Windows only, and 'cd web >out.txt & node check.mjs' left it (the & refusal is covered by the new test). gated-push is a little stricter than unseenFailure (a status saved and returned, set -e and a following 'exit 1' are refused); the message says to join with &&. The arithmetic $((...)) in front of ";" counts as a substitution, as in land.mjs.
- R6-018 (M13): -Set All and a kept group choice no longer install these plugins for Codex and Copilot; naming the plugin does. One already installed by an earlier run stays.
- R6-021 (M13): About 30 more characters in the line of Codex, Copilot and OpenCode sessions that set a helper key.
- R6-044 (M13): About 190 bytes in the reviewer body (per review, not every session); one more agent review for small payment or upload changes (the review key turns it off). The legal-reviewer has no such line (the finding's better fix names the security-reviewer only); an automatic second review stays an owner question. 14 tests of the risky-path table carry the new label in their names, so gate-compare lists the old names as missing.
- R6-297 (L13): About 220 bytes more in SKILL.md. A .docx master with neither Word nor LibreOffice is not covered by new text: the step 1 page count already converts it before the interview.
- R6-298 (L13): About 420 bytes more in SKILL.md (on demand); every-session description text is 40 characters shorter.
- R6-299 (L13): One more script file in each render; step 8 needs pwsh, which convert.ps1 already needs.
- R6-292 (L13): About 360 bytes on demand. No eval added: game-dev's evals.json is not in the batch's files.
- R6-303 (L13): A squash-merged remote branch stays for the user to delete.
- R6-304 (L13): About 170 bytes in SKILL.md. No eval added: branch-merge's evals.json is not in the batch's files.
- R6-106 (M18): About 30 characters added to one command line in each of two reference files that are opened on demand.
- R6-067 (M11): A page that is listed live but answers 404 (broken there) also reads NEW PAGE; so would every page under a wrong --live sub-path. Both still exit 1 and need the approved list.
- R6-068 (M11): A site that prints a build time in another meta or in JSON-LD shows a difference on every page (reference.md says to name it). The stamp filter goes by the meta name, so a content meta with such a word in its name is not read.
- R6-070 (M11): In a cloud session the script still has to find Playwright and a browser (R6-SK-DEPLOY-15, another batch). SKILL.md no longer names serve-static.mjs; the file stays.
- R6-126 (M11): A live-site deploy with a migration now reads one more skill file for the check. The guide tech-guides databases/sql is only in the aspnet pack, so in a repo without that pack the how-to pointer finds no file; the rule itself is complete without it. A hand-edited repo choice that leaves out core, or lists gated-ship under "without", would leave the pointer without a target. The eval from the test idea was not added (gated-ship evals are not in this batch).
- R6-072 (M11): The owner gets one more question after an answer that already said "put it live". No eval added (client-content-guard evals are not in this batch).
- R6-293 (L07): About 270 bytes in areas.md, read on demand.
- R6-328 (L07): Each auditor brief grows by its rows; the auditor no longer loads the 25 KB file. A request by domain name costs one search to find the section, not a second list of names that could drift from the headings.
- R6-411 (L07): The guide grows by about 2.5 KB (more than the 600 B estimate, mostly source links), read only for UI work. The Microsoft, Qt and Android pages were opened on the web. The Apple page shows only its title without JavaScript; its content (label of an accessibility element, derived from the title for standard controls, set by hand for custom ones) was then read on 2027-01-02 through the page's data address under developer.apple.com/tutorials/data/, so the 'checked 2027-01' in the header holds for it too.
- R6-415 (L07): About 1.1 KB in the guide and 150 bytes in row 1.3, read on demand.
- R6-294 (L07): About 120 bytes, read on demand.
- R6-295 (L07): Saves about 1.3 KB across the topic files.
- R6-296 (L07): About 370 bytes, read on demand.
- R6-291 (L07): About 120 bytes in stages-and-release.md.
- R6-094 (M22): A plan whose header row was translated or renamed now ends with "no rows under ... header" instead of being checked; the template's header is the contract. One line added to the template, read only when used.
- R6-100 (M22): A profile's own node_modules recipe now appears only as the install step of the "none" case. About 400 B more in a reference opened only when the skill is used.
- R6-098 (M22): A dependency copy costs time before the merge, only when the main checkout is busy. About 300 B more in the skill body.
- R6-099 (M22): About 1.4 KB across two bodies, one reference and the script, read only when used. Each parallel part gets the review the workflow line asks for at the moment it asks for it, which costs usage where review is on. A pipeline copy made from the template must fill one more field.
- R6-019 (M19): One more word per pick and record. A design, review, security or release call without --risk is now labelled high instead of low, so older record entries of those kinds labelled low no longer count for it. The existing tests now pass --risk low, because relying on the low fallback was the defect.
- R6-022 (M19): A record written outside the sandbox at the old Codex place is no longer read.
- R6-024 (M19): 'tune a slow database' (5th) and 'write tests for a web app' (12th) are still outside the first three; 'user interface design' lists ui-designer second. No length correction of the card body was added. The words lines cost a few hundred bytes in files no session loads. The pronoun 'it' counts as a word again, as before this batch, so 'fix it' or 'plan it' also list IT roles; 'deploy it to production' still puts deployment-automation-engineer first.
- R6-065 (M21): Three more installs of all packs in one test file (a few seconds). The test does not ask about the skill scripts of the other three clients until the installer gives them a rule.
- R6-073 (M21): When nothing else is found, browser.mjs starts npm once more (npm root -g) before it reports not found.
- R6-123 (M20): One more note line per run for each mise tool pinned to a fixed version without a choice.
- R6-124 (M20): fresh-pc-setup description reworded from a sentence to a list: every old trigger word kept ('Toolkit tool is missing' is now 'a missing tool'). It grew by 7 characters, paid for in gated-ship's description (commit of the publish finding); the three descriptions of the batch are 373 characters against 375 before. About 60 bytes more in the playwright-e2e body.
- R6-125 (M20): gated-ship description lost 'on a remote branch', 'known' and 'deploys' to pay for 'publish a version' (9 characters shorter than before). The reference is about 2 KB, read only for a publish. releaser.md body about 25 bytes longer.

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
- R6-350 (L08): not run on Windows: one raw import through analyzeHeadless.bat with the example options of references/ghidra-headless.md
- R6-352 (L08): not run on Windows: uv run --no-project --with pyinstxtractor-ng python -I -m pyinstxtractor_ng on a copy of a PyInstaller exe
- R6-353 (L08): not run: wsl dumpimage -l on a uImage (package u-boot-tools)
- R6-250 (L03): run tests/core/re-scripts.test.mjs and re-verify.test.mjs on Windows (the folder-name failure was reasoned from the colon, not run)
- R6-256 (L03): on the PC: add the private CV repo's name and its CV skill's name to <git dir>/info/private-names (the names are in HANDOFF.md history before this commit)
- R6-077 (M13): tests/skills/gated-push.test.mjs on Windows: the cmd.exe forms of hidingSeparator did not run here
- R6-018 (M13): changed without a Windows run: installer/common.ps1, run tests/install/shared-plugins.test.mjs, and install.ps1 -Clients codex,copilot -Optional gamedev -DryRun (expect 'left out: unity@...') and -Optional unity (expect the add line)
- R6-299 (L13): changed without a Windows run: core/skills/tailor-cv/scripts/docx-hidden.ps1 (parsed only), run node --test tests/skills/tailor-cv-convert.test.mjs and check that the docx-hidden test passes and does not skip; run the script on a CV .docx saved by Word with a photo, a comment and a tracked change
- R6-069 (M11): In Git Bash, run the step 3 command with --root-redirect /el and --prefixes /el,/en and no prefix: node must find heavy.mjs and the script must read /el.
- R6-070 (M11): Run page-compare with --local-root <out folder> --root-redirect /el from PowerShell and Git Bash, with a relative folder too; the process must end on its own.
- R6-071 (M11): Run the guardContext test with an installed Chrome or Edge: it relies on --host-resolver-rules, which a forced system proxy could bypass.
- R6-022 (M19): Codex workspace-write on Windows: run model-fit record from a session and see <CODEX_HOME>/projects/model-fit.json written without an approval
- R6-065 (M21): new tests not run on Windows: the parse test takes Git Bash, the stand-in run is skipped off Linux
- R6-073 (M21): new tests not run on Windows: they use a directory junction and an npm.cmd stand-in
- R6-123 (M20): changed without a Windows run: core/skills/fresh-pc-setup/scripts/setup.ps1, run node --test tests/install/toolkit.test.mjs (the new mise test and the R4-SKFRESH-08 test); on a PC with pnpm pinned in mise's global config, setup.ps1 -DryRun, then -SetVersions pnpm=latest and a run, and -SetVersions pnpm= and a run

## PowerShell files changed without a Windows run (parse check only)

- `.claude/project/TailorAgents/docs/audit6/work/tools/ps-parse.ps1`
- `core/skills/fresh-pc-setup/scripts/setup.ps1`
- `core/skills/tailor-cv/scripts/docx-hidden.ps1`
- `core/skills/windows-pc-diagnose/scripts/collect.ps1`
- `installer/common.ps1`

## Parts a fix left open

- R6-005 (H01, fixed): Windows session: let --remove-pc-copies (tools/install-repo.mjs removePcCopies) also clean tailor-agents/skills where repo-files.json exists, and let uninstall.ps1 remove these copies with the set-up

## Accepted lines of the guard check and the scan

- H01: `more skips: tests/skills/skill-scripts.test.mjs`. One new test (page-compare, live sitemap) skips when no browser is installed, the same condition as the five browser tests beside it (`noBrowserHere`). No existing test gained a skip.
- M07: `more skips: tests/skills/windows-pc-diagnose.test.mjs`. Two new tests (boot events) skip when PowerShell is missing, the same condition (`pwshMissingReason`) as the tests beside them. No existing test gained a skip.
- M05 (scan): `core/skills/tech-guides/games/godot.md:110` holds a Godot scene tree path (root node, then a name), not a folder of this container.
- M09: `more skips: tests/skills/long-run-skills.test.mjs` and `tests/skills/skill-scripts.test.mjs`. Four new tests skip when Python or bash is missing (`noPython()`, `bashPath`), the same conditions as the tests beside them. No existing test gained a skip.
- L08: `more skips: tests/core/re-scripts.test.mjs`. One new test (triage.py, PyInstaller) skips when Python is missing (`SKIP_REASON`), the same condition as the tests beside it. No existing test gained a skip.
- L03: `more skips: tests/core/re-verify.test.mjs`. One new test skips when Python is missing (`PYTHON_CASES_SKIP`), as the tests beside it. `more skips: tests/repo.test.mjs`: no skip at all; the new test that refuses a skip option without a reason holds the word in its own code.
- L03 (scan): `tests/repo.test.mjs:136` and `:137` hold invented sample PC names for the new test of the PC name pattern.
- M13: `more skips: tests/install/shared-plugins.test.mjs`. Two new installer tests skip when PowerShell is missing (`noPwsh`), as every test of that file. No existing test gained a skip.
- L13: `more skips: tests/skills/tailor-cv-convert.test.mjs`. One new test skips when PowerShell is not installed, as the tests beside it. No existing test gained a skip.
- M13 (renamed tests): 14 tests of `tests/core/workflow.test.mjs` ("review-kind: <path> is a risky path") now name the new risk group "login, secrets and payments" in place of "guard and hook code". The paths stay risky; the same assertions run under the new names.
- M20: `more skips: tests/install/toolkit.test.mjs`. One new test skips when PowerShell is missing (`noPwsh`), as the tests beside it. No existing test gained a skip.
- M21: `more skips: tests/tools/install-repo.test.mjs`. Two new tests: one needs bash, one runs the set-up steps, which are for Linux only. No existing test gained a skip.
- M20: `more skips: tests/skills/skill-scripts.test.mjs`. One new test (staged_files with a renamed file) skips when Python is missing. No existing test gained a skip.
