# The set-up inside repos, for install.ps1 and uninstall.ps1 (-Repo, -Scope). The files themselves are the work of
# tools/install-repo.mjs; here are the questions, this PC's list of repos and the Git step. Dot-sourced after common.ps1;
# reads $RepoDir, $KnownClients, $DryRun, $Issues, $Counts and $Timestamp of the caller.

$RepoListFileName = 'repos.json'
$RepoChoiceFile = '.claude\tailor-agents.json'
$RepoWorkflowFile = '.agents\project\workflow.json'
$RepoFolderInPlan = 'all'
# what most repos want: the change's own tests, and a cloud session that pushes its own branch by itself
$CloudWorkflow = 'test_scope=related,push=auto'
$MaxListedCommits = 5
# what a person still does in an assistant before the repo's guards run there
$RepoClientSteps = [ordered]@{
    copilot = 'Copilot: open the repo once and trust the folder. Optional, for tools on the machine of its cloud agent: a GitHub Actions file .github/workflows/copilot-setup-steps.yml, which is not written here'
    codex   = 'Codex: open the repo once, trust it and approve its hooks with /hooks'
}

# --- this PC's list of repos

# %LOCALAPPDATA%\TailorAgents\repos.json: the repos this PC installed into, so -Repo all updates them. It never leaves the PC.
function Get-RepoListPath {
    return Join-Path $env:LOCALAPPDATA "$SelectionFolderName\$RepoListFileName"
}

function Read-RepoList {
    $document = Read-OwnJsonFile (Get-RepoListPath)
    if ($document -isnot [System.Collections.IDictionary]) { return @() }
    return @($document['repos'] | Where-Object { $_ })
}

# Adds and takes out repos in one step; the file is read again inside the lock, another run may have changed it.
function Save-RepoList([string[]]$Added = @(), [string[]]$Removed = @()) {
    if ($DryRun -or ($Added.Count -eq 0 -and $Removed.Count -eq 0)) { return }
    if (Test-PackagedProcess) {
        Write-Output 'note: the list for -Repo all was not changed, because Windows keeps this folder apart for a program started from a desktop app; run the same command once from a normal terminal to have it remembered'
        return
    }
    Invoke-WithStateLock {
        $names = @(@(Read-RepoList) + $Added | Where-Object { $_ -notin $Removed } | Sort-Object -Unique)
        Install-GeneratedFile -Path (Get-RepoListPath) -Text (([ordered]@{ repos = $names } | ConvertTo-Json -Depth 3) + "`n") -Label (Get-RepoListPath)
    }
}

# --- what to work on

# Pc (the default), Repo or Both; a console run that names nothing is asked.
function Resolve-InstallScope([string]$Scope, [string[]]$Repo, [bool]$IsPcNamed) {
    if ($Scope -eq 'Pc' -and $Repo) { throw '-Repo goes with -Scope Repo or Both' }
    if ($Scope) { return $Scope }
    if ($Repo) { return 'Repo' }
    if ($IsPcNamed -or -not (Test-InteractiveConsole)) { return 'Pc' }
    for (;;) {
        switch ((Read-Host -Prompt 'Set up 1 = this PC (every project), 2 = repos (for cloud sessions, fitted to each), 3 = both [1]').Trim()) {
            '' { return 'Pc' }
            '1' { return 'Pc' }
            '2' { return 'Repo' }
            '3' { return 'Both' }
        }
    }
}

# A folder as the top folder of its repo; throws when it is none.
function Resolve-RepoFolder([string]$Folder) {
    $fullPath = Resolve-ParameterPath $Folder.Trim().Trim('"')
    if (-not (Test-Path -LiteralPath $fullPath -PathType Container)) { throw "no folder $fullPath" }
    if (-not (Test-Path -LiteralPath (Join-Path $fullPath '.git'))) { throw "$fullPath is not the top folder of a Git repo" }
    return $fullPath
}

# The remembered repos that are still there; a missing one is named and left out.
function Get-RememberedRepo {
    foreach ($folder in @(Read-RepoList)) {
        try { Resolve-RepoFolder $folder }
        catch { $Issues.Add("$($_.Exception.Message): left out (moved or deleted? uninstall.ps1 -Repo `"$folder`" takes it off the list)") }
    }
}

# -Repo as folders: "all" is the remembered ones; a comma separates folders unless the whole text is a folder.
function Resolve-RepoName([string[]]$Repo) {
    $names = @($Repo | ForEach-Object { if (Test-Path -LiteralPath $_) { $_ } else { $_ -split ',' } } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    if ($names.Count -eq 0) { throw '-Repo names no folder' }
    return @($names | ForEach-Object { if ($_ -eq $RepoFolderInPlan) { Get-RememberedRepo } else { Resolve-RepoFolder $_ } } | Select-Object -Unique)
}

function Read-RepoChoice {
    $remembered = @(Get-RememberedRepo)
    for ($index = 0; $index -lt $remembered.Count; $index++) { "  $($index + 1). $($remembered[$index])" | Out-Host }
    $prompt = if ($remembered.Count -gt 0) { 'Repos: numbers, all, or folders, comma-separated' } else { 'Folder of the repo (several: comma-separated)' }
    for (;;) {
        $answer = (Read-Host -Prompt $prompt).Trim()
        if (-not $answer) { continue }
        $names = @(if (Test-Path -LiteralPath $answer.Trim('"')) { $answer } else { $answer -split ',' })
        try {
            return @(Resolve-RepoName @($names | ForEach-Object { $_.Trim() } | ForEach-Object {
                        if ($_ -match $MenuNumberPattern -and [int]$_ -ge 1 -and [int]$_ -le $remembered.Count) { $remembered[[int]$_ - 1] } else { $_ }
                    }))
        }
        catch { $_.Exception.Message | Out-Host }
    }
}

# With AGENTS_INSTALL_TEST=1 only a repo inside the scratch home may be written to.
function Assert-ScratchRepo([string[]]$Folders) {
    if ($env:AGENTS_INSTALL_TEST -ne '1') { return }
    Assert-ScratchHome -WriteRoots @(Get-RepoListPath) -TempDirs @()
    foreach ($folder in $Folders) { if (-not (Test-PathInside $folder $HOME)) { throw "AGENTS_INSTALL_TEST=1: $folder is not inside the scratch home" } }
}

# --- the tool

function Assert-RepoProgram {
    foreach ($program in 'git', 'node') {
        if (-not (Get-Command $program -ErrorAction SilentlyContinue)) { throw "$program is not on PATH: set up this PC first (install.ps1 -Clients claude), then open a new terminal" }
    }
}

# Runs a script of tools/ and returns what it printed as JSON.
function Invoke-RepoScript([string]$Script, [string[]]$Arguments) {
    $PSNativeCommandUseErrorActionPreference = $false
    $errorLines = [System.Collections.Generic.List[string]]::new()
    $lines = @(& node (Join-Path $RepoDir "tools\$Script") @Arguments 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) { $errorLines.Add("$_") } else { "$_" }
        })
    if ($lines.Count -eq 0) { throw "tools/$Script failed: $($errorLines -join ' ')" }
    # through a variable: the list comes back wrapped once more, and its items are what the callers read
    $result = ConvertFrom-JsonText ($lines -join "`n")
    return $result
}

function Invoke-RepoTool([string]$Folder, [string[]]$Arguments = @()) {
    $dryRunArgument = @(if ($DryRun) { '--dry-run' })
    return @(Invoke-RepoScript 'install-repo.mjs' (@($Folder) + $Arguments + $dryRunArgument + '--json'))[0]
}

function Write-KeptFile($Result) {
    foreach ($name in @($Result['kept'])) { Write-Output "kept (the repo's own): $name" }
}

# --- clients, parts and workflow

# The clients for --clients: -Clients, else for a repo without a choice yet a question in a console; '' keeps the choice.
function Resolve-RepoClient([string]$Folder, [string[]]$Clients) {
    if ($Clients) { return @($Clients | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ }) -join ',' }
    if ((Test-Path -LiteralPath (Join-Path $Folder $RepoChoiceFile)) -or -not (Test-InteractiveConsole)) { return '' }
    for (;;) {
        $answer = (Read-Host -Prompt "Assistants for $(Split-Path -Leaf $Folder): $($KnownClients -join ', ') or all, comma-separated [claude]").Trim().ToLowerInvariant()
        if (-not $answer) { return '' }
        $names = @($answer -split '[,\s]+' | Where-Object { $_ })
        $unknown = @($names | Where-Object { $_ -notin @($KnownClients) + 'all' })
        if ($unknown.Count -eq 0) { return $names -join ',' }
        "no assistant $($unknown -join ', ')" | Out-Host
    }
}

# The packs for --packs: -Packs, else for a repo without a choice yet what its files show, confirmed in a console.
function Resolve-RepoPack([string]$Folder, [string[]]$Packs) {
    if ($Packs) { return @($Packs | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ }) -join ',' }
    if ((Test-Path -LiteralPath (Join-Path $Folder $RepoChoiceFile)) -or -not (Test-InteractiveConsole)) { return 'auto' }
    $found = Invoke-RepoScript 'detect-packs.mjs' @($Folder)
    foreach ($pack in @($found['reasons'].Keys)) { "  found $pack ($($found['reasons'][$pack]))" | Out-Host }
    $known = @((Read-JsonFile (Join-Path $RepoDir 'clients\claude\repo\packs.json')).Keys)
    "  all parts: $($known -join ', ')" | Out-Host
    for (;;) {
        $answer = (Read-Host -Prompt "Parts for $(Split-Path -Leaf $Folder), comma-separated [$(@($found['packs']) -join ', ')]").Trim()
        if (-not $answer) { return 'auto' }
        $names = @($answer -split '[,\s]+' | Where-Object { $_ })
        $unknown = @($names | Where-Object { $_ -notin $known })
        if ($unknown.Count -eq 0) { return $names -join ',' }
        "no part $($unknown -join ', ')" | Out-Host
    }
}

# The workflow settings for --workflow: -Workflow for every repo, else one question for the repos without a workflow file.
function Resolve-RepoWorkflow([string[]]$Workflow, [string[]]$NewRepos) {
    if ($Workflow) { return $Workflow -join ',' }
    if ($NewRepos.Count -eq 0 -or -not (Test-InteractiveConsole)) { return '' }
    "Workflow settings for $(@($NewRepos | ForEach-Object { Split-Path -Leaf $_ }) -join ', '):" | Out-Host
    for (;;) {
        $answer = (Read-Host -Prompt "1 = leave the defaults, 2 = for cloud sessions ($CloudWorkflow), or type key=value,key=value [1]").Trim()
        if ($answer -in @('', '1')) { return '' }
        if ($answer -eq '2') { return $CloudWorkflow }
        if ($answer -match '^\w+=') { return $answer }
    }
}

# --- git

function Invoke-RepoGit([string]$Folder, [string[]]$Arguments) {
    $PSNativeCommandUseErrorActionPreference = $false
    $output = @(& git -C $Folder @Arguments 2>&1 | ForEach-Object { "$_" })
    return [ordered]@{ ok = $LASTEXITCODE -eq 0; lines = $output }
}

# A repo whose push changes a live site asks for its name instead of a yes.
function Read-PushConsent([string]$Folder, [string]$Target) {
    $name = Split-Path -Leaf $Folder
    $choice = Read-JsonFile (Join-Path $Folder $RepoChoiceFile)
    if (-not $choice -or -not $choice['pushDeploys']) { return Read-YesNo "$name`: push to $Target now?" }
    $answer = (Read-Host -Prompt "$name`: a push to $Target REDEPLOYS THE LIVE SITE. Type $name to push, or Enter to leave it").Trim()
    return $answer -ceq $name
}

function Push-Repo([string]$Folder) {
    $name = Split-Path -Leaf $Folder
    $branch = Invoke-RepoGit $Folder @('symbolic-ref', '--short', 'HEAD')
    $upstream = Invoke-RepoGit $Folder @('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}')
    if (-not $branch.ok -or -not $upstream.ok) { Write-Output "$name`: not pushed, its branch has no remote branch yet"; return }
    $commits = @((Invoke-RepoGit $Folder @('log', '--format=%h %s', '@{upstream}..HEAD')).lines)
    if ($commits.Count -gt 1) {
        "$name`: the push also holds $($commits.Count - 1) earlier commit(s):" | Out-Host
        foreach ($commit in @($commits | Select-Object -Skip 1 -First $MaxListedCommits)) { "  $commit" | Out-Host }
    }
    if (-not (Read-PushConsent $Folder $upstream.lines[0])) { Write-Output "$name`: not pushed; later: git -C `"$Folder`" push"; return }
    # the remote and its branch come from the branch's own settings, so push.default does not matter
    $remote = (Invoke-RepoGit $Folder @('config', "branch.$($branch.lines[0]).remote")).lines[0]
    $target = (Invoke-RepoGit $Folder @('config', "branch.$($branch.lines[0]).merge")).lines[0]
    $push = Invoke-RepoGit $Folder @('push', $remote, "HEAD:$target")
    if ($push.ok) { Write-Output "$name`: pushed to $($upstream.lines[0])" }
    else { $Issues.Add("$name`: the push failed: $($push.lines -join ' ')") }
}

# After the files: commits them (and in a console asks to push), or prints the commands.
function Complete-RepoGit([string]$Folder, $Result, [string]$Git) {
    $name = Split-Path -Leaf $Folder
    if ($DryRun) { return }
    if ($Result['commitBlock']) { Write-Output "$name`: not committed, $($Result['commitBlock']): commit it yourself"; return }
    $changes = Invoke-RepoGit $Folder @('status', '--porcelain', '--', '.claude', '.agents', '.github', '.opencode', '.codex', '.mcp.json', 'AGENTS.md')
    if ($changes.ok -and $changes.lines.Count -eq 0) { Write-Output "$name`: nothing to commit"; return }
    $isAsking = $Git -eq 'Ask' -or (-not $Git -and (Test-InteractiveConsole))
    if ($Git -ne 'Commit' -and -not ($isAsking -and (Read-YesNo "$name`: commit the set-up's files (only those)?"))) {
        Write-Output "$name`: not committed; later: node `"$(Join-Path $RepoDir 'tools\install-repo.mjs')`" --commit `"$Folder`""
        return
    }
    $commit = @(Invoke-RepoScript 'install-repo.mjs' @('--commit', $Folder, '--json'))[0]
    if ($commit['error'] -or -not $commit['committed']) { Write-Output "$name`: not committed: $($commit['error'])$($commit['reason'])"; return }
    Write-Output "$name`: committed $($commit['files']) files as $($commit['committed'])"
    # only a person at the console sends it out
    if ($isAsking) { Push-Repo $Folder }
}

function Assert-GitChoice([string]$Git) {
    if ($Git -eq 'Ask' -and -not (Test-InteractiveConsole)) { throw '-Git Ask needs a console; use None or Commit' }
}

# --- install and removal

function Install-RepoSet([string[]]$Folders, [string[]]$Clients, [string[]]$Packs, [string[]]$Workflow, [string]$Git) {
    Assert-ScratchRepo $Folders
    $workflowFile = { param($folder) Test-Path -LiteralPath (Join-Path $folder $RepoWorkflowFile) }
    $newRepos = @($Folders | Where-Object { -not (& $workflowFile $_) })
    $workflowText = Resolve-RepoWorkflow $Workflow $newRepos
    $done = [System.Collections.Generic.List[string]]::new()
    foreach ($folder in $Folders) {
        Write-Output "=== $folder$(if ($DryRun) { ' (dry run)' })"
        try {
            $clientText = Resolve-RepoClient $folder $Clients
            $arguments = @('--packs', (Resolve-RepoPack $folder $Packs))
            if ($clientText) { $arguments += @('--clients', $clientText) }
            if ($workflowText -and ($Workflow -or $folder -in $newRepos)) { $arguments += @('--workflow', $workflowText) }
            $result = Invoke-RepoTool $folder $arguments
            if ($result['error']) { $Issues.Add("$folder`: $($result['error'])"); continue }
            Write-Output "$(if ($DryRun) { 'would write' } else { 'wrote' }) $($result['written']) files, $(if ($DryRun) { 'remove' } else { 'removed' }) $($result['removed']); $($result['skills']) skills, $($result['agents']) helpers; parts: $(@($result['packs']) -join ', '); for $(@($result['clients']) -join ', ')"
            Write-KeptFile $result
            foreach ($client in $RepoClientSteps.Keys) { if ($client -in @($result['clients'])) { Write-Output $RepoClientSteps[$client] } }
            $done.Add($folder)
            Complete-RepoGit $folder $result $Git
        }
        catch { $Issues.Add("$folder`: $($_.Exception.Message)") }
    }
    Save-RepoList -Added @($done)
}

# After the last repo went, the copies its hooks made on a PC without a global set-up go too.
function Clear-RepoPcCopy {
    if ($DryRun -or (Test-PackagedProcess) -or @(Read-RepoList).Count -gt 0) { return }
    $result = @(Invoke-RepoScript 'install-repo.mjs' @('--remove-pc-copies', '--json'))[0]
    if ($result['removed'] -gt 0) { Write-Output "removed $($result['removed']) copies from the assistants' config folders" }
    Write-KeptFile $result
}

function Uninstall-RepoSet([string[]]$Repo, [string]$Git) {
    $gone = [System.Collections.Generic.List[string]]::new()
    $names = @($Repo | ForEach-Object { if (Test-Path -LiteralPath $_) { $_ } else { $_ -split ',' } } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    # a remembered folder that is no longer there only leaves the list
    $missing = @($names | Where-Object { $_ -in @(Read-RepoList) -and -not (Test-Path -LiteralPath $_) })
    foreach ($folder in $missing) { Write-Output "$folder is not there any more: taken off the list"; $gone.Add($folder) }
    $present = @($names | Where-Object { $_ -notin $missing })
    $folders = @(if ($present.Count -gt 0) { Resolve-RepoName $present })
    Assert-ScratchRepo $folders
    foreach ($folder in $folders) {
        Write-Output "=== $folder$(if ($DryRun) { ' (dry run)' })"
        if (-not $DryRun -and (Test-InteractiveConsole) -and -not (Read-YesNo "take the TailorAgents set-up out of $(Split-Path -Leaf $folder)?")) { continue }
        try {
            $result = Invoke-RepoTool $folder @('--remove')
            if ($result['error']) { $Issues.Add("$folder`: $($result['error'])"); continue }
            Write-Output "$(if ($DryRun) { 'would remove' } else { 'removed' }) $($result['removed']) files and our values in the shared settings files"
            Write-KeptFile $result
            $gone.Add($folder)
            Complete-RepoGit $folder $result $Git
        }
        catch { $Issues.Add("$folder`: $($_.Exception.Message)") }
    }
    Save-RepoList -Removed @($gone)
    Clear-RepoPcCopy
}
