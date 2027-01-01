#Requires -Version 7.4
<#
.SYNOPSIS
Installs this repo's agent set-up on this PC, for one or more clients (Claude Code, OpenCode 2, GitHub Copilot CLI, OpenAI
Codex CLI), and inside repos (Claude Code), for cloud sessions and fitted to each repo.
.DESCRIPTION
What to set up: -Scope Pc (the default), Repo (the default with -Repo) or Both; a console run that names nothing asks.
Repos: -Repo names their folders, or "all" for every repo this PC installed into before (repos.json next to
selection.json). Each keeps its choice of parts in .claude/tailor-agents.json; the first time they are proposed from its
files. The files are written by tools/install-repo.mjs, which never replaces a file the repo changed. -Git says what
follows: a commit of those files only; a push is offered only in a console.
This PC:
Order: toolkit selection (PC-level) -> toolkit (setup.ps1, once for the PC) -> for each client: render its tree from
core/ and clients/<client>/files (node tools/render.mjs), its programs (the desktop app, then the CLI, from winget,
unless present), copy the tree into the client's own config dir, merge the
client's native config, write the per-PC files (pc-profile.json, rules/machine.md) into that dir, print the steps only
a person can do.
Safe to re-run: identical files are skipped, a file that would change is backed up next to itself as
<file>.bak-<timestamp> first (not one that still holds what an earlier run wrote there whole) (only the newest backup of a file is kept; of a config file it merges into, the oldest and the
newest; a backup that holds an edit of this PC to a file it writes whole stays), files that exist only on the PC are never deleted,
and secrets are never written. A file
an earlier run installed that the repo has since removed is moved to such a backup, unless it changed here
(repo-files.json in each client's config dir records what was installed for that client only).
The toolkit selection (-Set/-Optional, or a menu in an interactive console; else this PC's last choice; else the
essentials only; a group can leave members out: -Optional terminal-for-you:-bat) is stored once in %LOCALAPPDATA%\TailorAgents\selection.json and copied into each client's
pc-profile.json. A client installed without issues has its repo config files recorded next to it in sync-state.json,
so sync.ps1 can tell a later pull from this PC's own changes. -DryRun lists what would be written or merged and which
live files differ, and writes nothing.
.EXAMPLE
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Clients claude,opencode -DryRun
.EXAMPLE
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Repo "C:\path\to\repo" -DryRun
.EXAMPLE
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Repo all
.EXAMPLE
pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\install.ps1 -Clients all -Set Pick -Optional python,hyperfine
#>
[CmdletBinding(PositionalBinding = $false)]
param(
    # claude, opencode, copilot, codex or all; comma-separated works too. A menu asks when omitted in a console.
    [string[]]$Clients,
    # Pc, Repo or Both. Left out: Repo with -Repo, a question in a console that names nothing, else Pc.
    [ValidateSet('Pc', 'Repo', 'Both')]
    [string]$Scope,
    # Folders of Git repos (comma-separated works too), or all: every repo this PC installed into.
    [string[]]$Repo,
    # Repos: the technology parts (clients/claude/repo/packs.json). Left out: the repo's saved choice, else proposed.
    [string[]]$Packs,
    # Repos: workflow settings as key=value,key=value. Left out: a question for a new repo in a console, else unchanged.
    [string[]]$Workflow,
    # Repos: Ask (the default in a console) to commit and push, None (the default elsewhere) or Commit.
    [ValidateSet('Ask', 'None', 'Commit')]
    [string]$Git,
    [ValidateSet('All', 'Essentials', 'Pick')]
    [string]$Set,
    [string[]]$Optional,
    # Node, Java and .NET: Lts = the newest LTS the vendor's feed names at install time, Latest = the newest release.
    # Left out: this PC's saved version choice; without one, a question in a console (newest LTS for all, or a version for
    # each tool), else Lts.
    [ValidateSet('Lts', 'Latest')]
    [string]$RuntimeVersion,
    [switch]$SkipToolkit,
    [switch]$DryRun,
    # Claude Code, Codex, Copilot: no plugin commands.
    [switch]$SkipPlugins,
    # No check or install of the client programs: the desktop apps (Claude, Codex app, GitHub Copilot app, OpenCode
    # Desktop) and the CLIs (-SkipOpenCode is the old bootstrap name).
    [Alias('SkipOpenCode')]
    [switch]$SkipApp,
    # The desktop apps only, no CLI (Claude Code, Codex CLI, Copilot CLI, OpenCode CLI).
    [switch]$SkipCli,
    # OpenCode: the model (provider/model-id, optionally #variant) and per-agent models (searcher=provider/model,...).
    [string]$Model,
    [string[]]$AgentModel,
    # Codex: per-role models (-CodexAgentModel searcher=gpt-5.5,reviewer=gpt-5.5; the roles are the files in agents/).
    [string[]]$CodexAgentModel,
    # Tests: install this already-rendered tree instead of rendering one (exactly one client).
    [string]$TreeDir
)
# 3.0, not Latest: Latest can add checks in a newer PowerShell and break a working script; on 7.x both mean 3.0.
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$RepoDir = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\', '/')
. (Join-Path $RepoDir 'installer\common.ps1')
. (Join-Path $RepoDir 'installer\apps.ps1')
. (Join-Path $RepoDir 'installer\repos.ps1')
# any other parameter than a dry run or a repo one says that this PC is meant
$repoParameters = @('Scope', 'Repo', 'Packs', 'Workflow', 'Git', 'DryRun')
$isPcNamed = @($PSBoundParameters.Keys | Where-Object { $_ -notin $repoParameters }).Count -gt 0
$Scope = Resolve-InstallScope $Scope $Repo $isPcNamed
if ($Scope -eq 'Pc' -and ($Packs -or $Workflow -or $Git)) { throw '-Packs, -Workflow and -Git go with -Repo' }
if ($Scope -ne 'Repo' -and (Test-PackagedProcess)) {
    throw 'Run install.ps1 from a normal terminal, not from inside a packaged desktop app such as the Claude desktop app (its MSIX container redirects %LOCALAPPDATA%).'
}
if ($TreeDir) { $TreeDir = Resolve-ParameterPath $TreeDir }

$script:KnownClients = @('claude', 'opencode', 'copilot', 'codex')
# Milliseconds and the process id: two runs in the same second must not share a backup name.
$Timestamp = "$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')-$PID"
$Counts = [ordered]@{ created = 0; replaced = 0; backedUp = 0; merged = 0; unchanged = 0; removed = 0 }
$Issues = [System.Collections.Generic.List[string]]::new()
$PrintedIssueCount = 0
$ManualSteps = [System.Collections.Generic.List[string]]::new()
$SelectionPath = Join-Path $env:LOCALAPPDATA "$SelectionFolderName\selection.json"
$ClientsFilePath = Get-ClientsFilePath
# %TEMP% may be an 8.3 short path (C:\Users\LONGSE~1\...): the staging path is spelled in full.
$StagingDir = Join-Path (Get-LongPath $env:TEMP) "$SelectionFolderName\install-$Timestamp"
# The console's output encoding changes from here, so each way out restores it, a refusal included.
$PreviousOutputEncoding = [Console]::OutputEncoding
# What the client steps read besides the shared state.
$script:ClientOptions = [ordered]@{ SkipPlugins = [bool]$SkipPlugins; SkipApp = [bool]$SkipApp; SkipCli = [bool]$SkipCli; Model = $Model; AgentModel = @($AgentModel); CodexAgentModel = @($CodexAgentModel) }

# Names of tools, plugins and MCP servers this selection installs (essentials plus the chosen ones).
function Get-SelectedId($Items, [string[]]$ChosenOptional) {
    return @(@($Items) | Where-Object { $_ -and ($_['tier'] -eq 'essential' -or (Get-PluginName $_['id']) -in $ChosenOptional) } | ForEach-Object { $_['id'] })
}

# A chosen group keeps the left-out members of an earlier choice that this run's inventory does not know (another
# client's plugins): they could be neither shown nor named in this run.
function Add-UnknownLeftOut([string]$ChosenName, $Records, [string[]]$KnownNames) {
    $parts = @($ChosenName -split ':-')
    $earlierNames = @($Records | ForEach-Object { Get-SelectionName $_ } | Where-Object { ($_ -split ':-')[0] -eq $parts[0] })
    $unknown = @($earlierNames | ForEach-Object { $_ -split ':-' | Select-Object -Skip 1 } | Where-Object { $_ -and $_ -notin $KnownNames -and $_ -notin $parts })
    return (@($parts) + @($unknown | Select-Object -Unique)) -join ':-'
}

# Writes selection.json; names this run's inventory does not know (another client's plugins or groups) are kept, and
# the clients of this run join "migrated" (their pc-profile.json selection is taken in and never read again). The file is
# read again first: another run may have written it while this one asked its questions.
function Save-Selection($PreviousSelection, [string[]]$Clients) {
    $knownNames = Get-KnownInventoryName $Inventory
    Write-Output '--- selection.json'
    Invoke-WithStateLock {
        $current = if ($DryRun) { $null } else { Read-OwnJsonFile $SelectionPath }
        $records = @(@($PreviousSelection, $current) | Where-Object { $_ -is [System.Collections.IDictionary] })
        # a group with members left out (group:-item) counts as its group
        $keptNames = @($records | ForEach-Object { Get-SelectionName $_ } | Where-Object { ($_ -split ':-')[0] -notin $knownNames })
        $migrated = @(@($records | ForEach-Object { $_['migrated'] }) + $Clients | Where-Object { $_ } | Select-Object -Unique)
        $chosen = @($Selection.chosen | ForEach-Object { Add-UnknownLeftOut $_ $records $knownNames })
        $document = [ordered]@{ chosen = @($chosen + $keptNames | Select-Object -Unique); optional = @($Selection.optional); migrated = $migrated; runtimeVersion = $Selection.runtimeVersion }
        # absent until a version choice was made, so a later console run still asks; another run's choice is kept
        $toolVersions = $Selection['toolVersions']
        if ($null -eq $toolVersions -and $current -is [System.Collections.IDictionary]) { $toolVersions = $current['toolVersions'] }
        if ($null -ne $toolVersions) { $document.toolVersions = $toolVersions }
        # what earlier runs installed stays recorded
        $onDisk = try { Read-JsonFile $SelectionPath } catch { $null }
        if ($onDisk -is [System.Collections.IDictionary] -and $onDisk.Contains('installed')) { $document.installed = @($onDisk['installed']) }
        Install-GeneratedFile -Path $SelectionPath -Text (($document | ConvertTo-Json -Depth 5) + "`n") -Label $SelectionPath
    }
}

# Writes clients.json: each installed client's folders (config dir, install roots, temp folder, owned paths), so every
# client's guards know the others wherever they live; clients of earlier runs are kept, a broken file is started anew.
function Save-ClientFolder([string[]]$Clients) {
    Write-Output '--- clients.json'
    Invoke-WithStateLock {
        $known = [ordered]@{}
        $clientsText = Read-TextFile $ClientsFilePath
        try {
            $previous = ConvertFrom-JsonText $clientsText
            if ($previous -and $previous['clients'] -is [System.Collections.IDictionary]) { $known = $previous['clients'] }
        }
        catch { Write-Output "note: $ClientsFilePath could not be read ($($_.Exception.Message)); it is written anew" }
        foreach ($client in $Clients) {
            Select-Client $client
            $entry = Get-ClientFolder $client $ClientManifest $ConfigDir
            # an earlier config folder that still holds a set-up stays listed, so the other clients' guards still know it
            $formerFolders = @(if ($known.Contains($client)) { Get-FormerSetupFolder $known[$client] $entry })
            foreach ($folder in $formerFolders) { $FormerSetupSteps.Add((Get-FormerSetupStep $client $ClientManifest $folder $ConfigDir)) }
            $entry['roots'] = @(@($entry['roots']) + $formerFolders)
            $known[$client] = $entry
        }
        $sorted = [ordered]@{}
        foreach ($name in @($known.Keys | Sort-Object)) { $sorted[$name] = $known[$name] }
        Install-GeneratedFile -Path $ClientsFilePath -Text (([ordered]@{ clients = $sorted } | ConvertTo-Json -Depth 5) + "`n") -Label $ClientsFilePath
    }
}

# Records the repo's client files (the top level of clients/<client>/files, which holds the files sync.ps1 rebuilds) as
# this PC now has them installed, so a later sync.ps1 tells a pull from this PC's own changes (sync-state.json).
# plugins.json is left out of a run that skipped the plugin step: this PC has not applied it. So is a file a step left
# alone ($UnappliedRepoFiles), with the meta files that describe it: the old record stays, so sync.ps1 still sees a pull.
function Save-InstalledRepoState([string]$Client) {
    $texts = [ordered]@{}
    foreach ($file in @(Get-ChildItem -LiteralPath (Join-Path $RepoDir "clients\$Client\files") -File)) {
        if ($ClientOptions.SkipPlugins -and $file.Name -eq 'plugins.json') { continue }
        if ($UnappliedRepoFiles.Count -gt 0 -and ($file.Name -in $UnappliedRepoFiles -or $file.Name -like '*.meta.json')) { continue }
        $texts[$file.FullName] = [IO.File]::ReadAllText($file.FullName)
    }
    Save-SyncState $texts
}

# Prints each issue collected since the last call once, as an "issue:" line.
function Write-NewIssue {
    for ($index = $script:PrintedIssueCount; $index -lt $Issues.Count; $index++) { Write-Output "issue: $($Issues[$index])" }
    $script:PrintedIssueCount = $Issues.Count
}

# The repo part of a run; the repos are named (or asked for) before anything is written.
function Invoke-RepoInstall([string[]]$Folders) {
    try {
        [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
        Assert-RepoProgram
        Install-RepoSet $Folders $Packs $Workflow $Git
    }
    finally {
        Write-NewIssue
        [Console]::OutputEncoding = $PreviousOutputEncoding
    }
}

function Exit-OnIssue {
    if ($Issues.Count -eq 0) { return }
    Write-Output "$($Issues.Count) issue(s) above: fix what they name and run the same command again; finished parts are skipped"
    exit 1
}

function Install-Client([string]$Client) {
    Write-Output "=== $Client -> $ConfigDir$(if ($DryRun) { ' (dry run)' })"
    foreach ($key in @($Counts.Keys)) { $Counts[$key] = 0 }
    $script:ClientProgramChanged = $false
    $ManualSteps.Clear()
    $UnappliedRepoFiles.Clear()
    # The steps print even when a later step throws: an earlier one may have added a step the person still needs.
    try {
        # A dry toolkit step installs nothing, so on a PC without Node there is no tree to compare yet: no issue, the real
        # run renders it after the toolkit step brought Node.
        if ($DryRun -and -not $SkipToolkit -and -not $TreeDir -and -not (Get-Command node -ErrorAction SilentlyContinue)) {
            Write-Output "note: node is not on this PC yet; the toolkit step of a real run brings it, and only then can a dry run list the files and settings of $Client"
            Invoke-ClientStep $Client 'Install-ClientApp'
            return
        }
        $script:ClientTree = Get-ClientTree $Client 'install.ps1'
        if ($ClientTree) {
            Invoke-ClientStep $Client 'Install-ClientApp'
            # dot-sourced here (not only inside a step), so the client's Get-ClientTreeFileText is seen by the tree copy
            $clientScript = Join-Path $RepoDir "clients\$Client\install.ps1"
            if (Test-Path -LiteralPath $clientScript) { . $clientScript }
            # without a finished install yet (repo-files.json, and pc-profile.json written after the merge), what the native
            # configs hold is this PC's own (Save-RepoRecord)
            $script:IsFirstInstall = @($OwnManifestName, 'pc-profile.json' | Where-Object { -not (Test-Path -LiteralPath (Join-Path $ConfigDir $_)) }).Count -gt 0
            Install-ClientTree
            $issueCountBeforeMerge = $Issues.Count
            Invoke-ClientStep $Client 'Merge-ClientConfig'
            # only now, and after a merge that left nothing alone, does no config name a file the repo dropped
            Move-RetiredTreeFile -ConfigApplied ($Issues.Count -eq $issueCountBeforeMerge)
            Install-PcFile
            $profilesDir = Join-Path (Get-ClientTempDir $ClientManifest) 'browser-profiles'
            if (-not $DryRun) { New-Item -ItemType Directory -Force $profilesDir | Out-Null }
            Invoke-ClientStep $Client 'Complete-ClientInstall'
            # only a real run from this repo (a test tree is no repo copy)
            if (-not $DryRun -and -not $TreeDir) { Save-InstalledRepoState $Client }
            # not every replaced file is backed up (one that still held the installer's own text is not), a dry run none
            $backupText = if (-not $DryRun) { " ($($Counts['backedUp']) backed up as *.bak-$Timestamp)" }
            Write-Output "--- summary ($Client): $($Counts.created) created, $($Counts.replaced) replaced$backupText, $($Counts.merged) merged, $($Counts.unchanged) unchanged, $($Counts['removed']) removed"
        }
    }
    finally {
        Write-NewIssue
        Write-Output "--- steps only you can do ($Client)"
        # The window install.ps1 was started from keeps its old PATH, and the sign-in steps type the new commands.
        if ($script:ProgramChanged) { Write-Output '- open a new terminal window first: the new commands (claude, copilot, opencode, codex, gh) are not found in this one' }
        foreach ($step in $ManualSteps) { Write-Output "- $step" }
    }
}

$repoFolders = @()
if ($Scope -ne 'Pc') {
    Assert-GitChoice $Git
    if ($Clients -and $Scope -eq 'Repo' -and (@($Clients | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() }) -ne 'claude')) { throw 'a repo gets the Claude Code set-up only: leave -Clients out, or use -Scope Both' }
    $repoFolders = @(if ($Repo) { Resolve-RepoName $Repo } elseif (Test-InteractiveConsole) { Read-RepoChoice } else { throw "-Scope $Scope needs -Repo in a non-interactive run" })
    Assert-ScratchRepo $repoFolders
}
if ($Scope -eq 'Repo') {
    Invoke-RepoInstall $repoFolders
    Exit-OnIssue
    return
}

$tempDirs = @()
# Steps about set-ups in earlier config folders (Save-ClientFolder fills it), printed with this PC's steps.
$FormerSetupSteps = [System.Collections.Generic.List[string]]::new()
try {
    # Captured output (a pipe, a log) is read as UTF-8, not the console's code page.
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $requestedClients = @(Get-RequestedClient $Clients)
    if ($TreeDir -and $requestedClients.Count -ne 1) { throw '-TreeDir goes with exactly one client' }
    # an option only one client reads must not pass without a word when that client is not installed
    if (($Model -or $AgentModel) -and 'opencode' -notin $requestedClients) { throw '-Model and -AgentModel are OpenCode options: add opencode to -Clients (Codex takes -CodexAgentModel)' }
    if ($CodexAgentModel -and 'codex' -notin $requestedClients) { throw '-CodexAgentModel is a Codex option: add codex to -Clients (OpenCode takes -Model and -AgentModel)' }
    $writeRoots = @($SelectionPath, $ClientsFilePath, (Get-SyncStatePath))
    foreach ($client in $requestedClients) {
        Select-Client $client
        $writeRoots += @(Get-ClientRoot $ClientManifest $ConfigDir | ForEach-Object { $_.dir })
        $tempDirs += Get-ClientTempDir $ClientManifest
    }
    Assert-ScratchHome -WriteRoots $writeRoots -TempDirs $tempDirs
    Assert-SeparateClientFolder $requestedClients
    # The data folder of an install from before the rename moves to the current name first (a dry run reads it there).
    Move-FormerSelectionFolder -DryRun:$DryRun
    $SelectionPath = Join-Path $env:LOCALAPPDATA "$SelectionFolderName\selection.json"
    $ClientsFilePath = Get-ClientsFilePath
    # Every client checks its own parameters before anything is written.
    foreach ($client in $requestedClients) { Select-Client $client; Invoke-ClientStep $client 'Test-ClientOption' }
    Write-Output "install $($requestedClients -join ', ')$(if ($DryRun) { ' (dry run)' })"

    # The toolkit files are rendered in PowerShell: Node may not be installed before the toolkit step.
    $toolkitDirs = [ordered]@{}
    foreach ($client in $requestedClients) {
        $toolkitDirs[$client] = Expand-ToolkitTree $client (Join-Path $StagingDir "toolkit-$client") (Get-ConfigDirOverride (Read-ClientManifest $client))
    }
    $firstToolkit = $toolkitDirs[$requestedClients[0]]
    . (Join-Path $firstToolkit 'scripts\inventory.ps1')
    # Each client's shared.ps1: Claude's adds Invoke-ClaudeJson, the rest is the same.
    foreach ($toolkitDir in $toolkitDirs.Values) { . (Join-Path $toolkitDir 'scripts\shared.ps1') }
    # Each client keeps its own inventory for its steps (Copilot must not treat OpenCode's 'github' server as its own);
    # the merged one serves the menu, the selection, the toolkit and the machine rules.
    $clientInventory = @{}
    foreach ($client in $requestedClients) {
        Select-Client $client
        $Inventory = Read-JsonFile (Join-Path $toolkitDirs[$client] 'inventory.json')
        Invoke-ClientStep $client 'Add-ClientInventoryItem'
        $clientInventory[$client] = $Inventory
    }
    $MergedInventory = Merge-Inventory @($requestedClients | ForEach-Object { $clientInventory[$_] })
    $Inventory = $MergedInventory

    $profilePaths = [ordered]@{}
    foreach ($client in $requestedClients) { Select-Client $client; $profilePaths[$client] = Join-Path $ConfigDir 'pc-profile.json' }
    $previousSelection = Read-PreviousSelection -SelectionPath $SelectionPath -ProfilePaths $profilePaths
    $menuEntries = Get-MenuEntry $Inventory
    $chosenNames = @(Resolve-Selection -Inventory $Inventory -MenuEntries $menuEntries -PreviousSelection $previousSelection -SetChoice $Set -OptionalChoice $Optional -SkipToolkit:$SkipToolkit)
    $chosenOptional = @(Resolve-InventoryName -Inventory $Inventory -Names $chosenNames)
    $Selection = [ordered]@{
        chosen    = $chosenNames
        optional  = $chosenOptional
        toolIds   = Get-SelectedId $Inventory['tools'] $chosenOptional
        pluginIds = Get-SelectedId $(if ($Inventory.Contains('plugins')) { $Inventory['plugins'] }) $chosenOptional
        mcpIds    = Get-SelectedId $(if ($Inventory.Contains('mcp')) { $Inventory['mcp'] }) $chosenOptional
    }
    # the question only when the toolkit step runs
    $versionChoice = Resolve-VersionChoice -Inventory $Inventory -ToolIds $Selection.toolIds -RuntimeVersion $RuntimeVersion -PreviousSelection $previousSelection -Interactive ((Test-InteractiveConsole) -and -not $SkipToolkit)
    $Selection.runtimeVersion = $versionChoice.runtimeVersion
    $Selection.toolVersions = $versionChoice.toolVersions
    $toolVersionText = Get-ToolVersionText $Selection.toolVersions
    $lineText = if ($Selection.runtimeVersion -eq 'Latest') { 'newest release' } else { 'newest LTS, found at install time' }
    Write-Output "--- runtime versions: $lineText$(if ($toolVersionText -ne 'lts') { "; own versions: $toolVersionText" })"
    $optionalToolCount = @($Inventory['tools'] | Where-Object { $_['tier'] -eq 'optional' -and $_['id'] -in $chosenOptional -and (Test-InstallableItem $_) }).Count
    Write-Output "--- selection: essentials + $optionalToolCount optional tools; chosen: $(Get-ListText $chosenNames)"
    Save-Selection -PreviousSelection $previousSelection -Clients $requestedClients
    Save-ClientFolder -Clients $requestedClients

    if (-not $SkipToolkit) {
        # a window opened before winget or mise went onto the PATH cannot list what they installed: take the saved PATH in first
        if (-not $DryRun) { Add-RegistryPathToSession }
        $script:InstalledPackageCache = $null
        $presentBefore = @(if (-not $DryRun) { Get-ToolkitName })
        $unlistedKinds = @(if (-not $DryRun) { Get-UnlistedToolKind })
        Install-Toolkit -SetupScript (Join-Path $firstToolkit 'scripts\setup.ps1') -ToolIds $Selection.toolIds -RuntimeVersion $Selection.runtimeVersion -ToolVersions $toolVersionText
        if (-not $DryRun) { Save-NewToolRecord $presentBefore $unlistedKinds }
    }
    Write-NewIssue
    # After the toolkit, so a Git installed just now is found.
    $script:PcProfile = Get-PcProfile
    foreach ($client in $requestedClients) {
        Select-Client $client
        $Inventory = $clientInventory[$client]
        # One client's write error must not skip the clients after it.
        try { Install-Client $client }
        catch {
            $Issues.Add("$client`: install stopped: $($_.Exception.Message)")
            Write-NewIssue
        }
    }
}
finally {
    # what was collected before a run that stops is printed too
    Write-NewIssue
    if (Test-Path -LiteralPath $StagingDir) { Remove-Item -LiteralPath $StagingDir -Recurse -Force -ErrorAction SilentlyContinue }
    # The parent goes too when no other run is using it.
    $stagingParent = Split-Path -Parent $StagingDir
    if ((Test-Path -LiteralPath $stagingParent) -and -not (Get-ChildItem -LiteralPath $stagingParent -Force)) { Remove-Item -LiteralPath $stagingParent -Force -ErrorAction SilentlyContinue }
    [Console]::OutputEncoding = $PreviousOutputEncoding
}

Write-Output '--- steps only you can do (this PC)'
foreach ($step in $FormerSetupSteps) { Write-Output "- $step" }
if (-not (Test-GitHubLoginDone)) { Write-Output '- `gh auth login` then `gh auth setup-git` (so git push uses that login)' }
$gitIdentityStep = Get-GitIdentityStep
if ($gitIdentityStep) { Write-Output "- $gitIdentityStep" }
$oldNodeStep = Get-OldNodeStep
if ($oldNodeStep) { Write-Output "- $oldNodeStep" }
# the folders the tools of the toolkit fill with many small files, as far as this PC has them
$toolchainFolders = @((Join-Path $env:LOCALAPPDATA 'mise'), (Join-Path $HOME '.cargo'), (Join-Path $HOME '.rustup'), (Join-Path $HOME '.nuget\packages') | Where-Object { Test-Path -LiteralPath $_ })
$exclusionFolders = @($tempDirs | Select-Object -Unique) + $toolchainFolders
Write-Output "- optional antivirus exclusion for $($exclusionFolders -join ', ') (client temp folders with browser-profiles, and toolchain folders)"
Write-NewIssue
if ($Scope -eq 'Both') {
    # Node and Git may have come with this run
    Add-RegistryPathToSession
    Invoke-RepoInstall $repoFolders
}
elseif (-not $DryRun -and (Test-InteractiveConsole) -and 'claude' -in $requestedClients -and @(Read-RepoList).Count -gt 0) {
    if (Read-YesNo "Update the set-up inside your $(@(Read-RepoList).Count) repo(s) too?") { Invoke-RepoInstall @(Get-RememberedRepo) }
}
Exit-OnIssue
