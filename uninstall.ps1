#Requires -Version 7.4
<#
.SYNOPSIS
Removes what install.ps1 set up, for one or more clients (Claude Code, OpenCode 2, GitHub Copilot CLI, OpenAI Codex CLI),
part by part, without breaking a client or anything else.
.DESCRIPTION
Parts, asked one by one in an interactive console (-Parts answers them; non-interactive runs need it):
  setup    the client's installed tree (only the files its repo-files.json lists, as installed), the repo's part of
           its native config (the PC's own keys, hooks, servers and text stay), pc-profile.json and the machine rules;
           a CLAUDE.md (Claude Code) or AGENTS.md (OpenCode) an install replaced is not put back: a step names its backup
  backups  the *.bak-<timestamp> files earlier installs left in the client's folders
  temp     the client's temp folder (%TEMP%\<client>: logs, caches, browser profiles). Your work there (*.reg,
           net.txt, re\, folders with a .git entry) stays unless a console question or -RemoveTempWork says so
  desktop  the client's desktop app;  cli  its command-line program (the program only: sign-in, sessions, history and
           the client's own settings always stay)
  toolkit  toolkit tools and Claude Code plugins you pick (-Tools), once for the PC
-KeepApps keeps every client program, toolkit tool and Claude Code plugin and removes only the set-up parts; -Keep
names the programs (claude-desktop, codex-cli, ...) and toolkit items to keep while the rest of the chosen parts go.
In a console without -Parts, a question offers to keep them all, else one list marks each program and tool keep and
you pick the ones to uninstall. -KeepMcpServers leaves the repo's MCP server entries in the OpenCode, Copilot and
Codex configs when their set-up goes (they become the PC's own).
A file or config value the PC changed since the install stays and is listed; a prompt (or -RemoveChanged) takes it too.
Before a changed file, a config holding changed values or a *.bak-* file goes, it is copied into
%USERPROFILE%\TailorAgents-backup\<timestamp>\<client>\, and the run prints that folder at the end.
Files and folders go to the Recycle Bin, a rewritten config file's old version too; programs, tools and plugins that
winget, npm, mise, PowerShell or Claude Code uninstall do not, and come back only with a new install. A client that is
running is left alone (close it first). A tool something still needs (Git, Node, mise, PowerShell 7, a tool another
tool needs) is refused, naming who needs it. At the end every client is checked: its config still reads, names no
removed file, and its command still starts. -DryRun lists what would go and writes nothing.
-Repo takes the set-up out of repos instead, and leaves this PC as it is: the files nobody changed, our values in the
shared settings files and the repo's place in this PC's list. What the repo changed, its project profile and its workflow
settings stay and are named. -Git Commit commits that; a push is offered only in a console.
.EXAMPLE
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Repo "C:\path\to\repo" -DryRun
.EXAMPLE
pwsh -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients codex -Parts setup,backups,temp -DryRun
.EXAMPLE
pwsh -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\uninstall.ps1 -Clients all -Parts toolkit -Tools hyperfine,python
#>
[CmdletBinding(PositionalBinding = $false)]
param(
    # claude, opencode, copilot, codex or all; comma-separated works too. A menu asks when omitted in a console.
    [string[]]$Clients,
    # setup, backups, temp, desktop, cli, toolkit, app (desktop and cli) or all; a question per part when omitted.
    [string[]]$Parts,
    # With the toolkit part: tool or plugin names, or all; a menu asks when omitted in a console.
    [string[]]$Tools,
    # Every client program, toolkit tool and Claude Code plugin stays: only the set-up, backups and temp parts go.
    [switch]$KeepApps,
    # Client programs (<client>-desktop, <client>-cli) and toolkit items that stay while the rest of the chosen parts go.
    [string[]]$Keep,
    # The repo's MCP server entries stay in the client configs (OpenCode, Copilot, Codex) when the set-up goes.
    [switch]$KeepMcpServers,
    # Files and config values changed on this PC since the install go too.
    [switch]$RemoveChanged,
    # The temp part takes your work in the temp folder too (*.reg, net.txt, re\, folders with a .git entry).
    [switch]$RemoveTempWork,
    # Folders of Git repos (comma-separated works too), or all: every repo this PC installed into. Not with the above.
    [string[]]$Repo,
    # Repos: Ask (the default in a console) to commit and push, None (the default elsewhere) or Commit.
    [ValidateSet('Ask', 'None', 'Commit')]
    [string]$Git,
    [switch]$DryRun
)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$PreviousOutputEncoding = [Console]::OutputEncoding
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$RepoDir = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\', '/')
. (Join-Path $RepoDir 'installer\common.ps1')
. (Join-Path $RepoDir 'installer\apps.ps1')
. (Join-Path $RepoDir 'installer\remove.ps1')
. (Join-Path $RepoDir 'installer\repos.ps1')
if ($Git -and -not $Repo) { throw '-Git goes with -Repo' }
if ($Repo -and @($PSBoundParameters.Keys | Where-Object { $_ -notin @('Repo', 'Git', 'DryRun') }).Count -gt 0) { throw '-Repo goes alone: run the removal from this PC as a command of its own' }
if (-not $Repo -and (Test-PackagedProcess)) {
    throw 'Run uninstall.ps1 from a normal terminal, not from inside the Claude desktop app (its MSIX container redirects %LOCALAPPDATA%).'
}

$KnownClients = @('claude', 'opencode', 'copilot', 'codex')
$script:TreeDir = ''
$AllParts = $ClientParts + @('toolkit')
$Timestamp = "$(Get-Date -Format 'yyyyMMdd-HHmmss-fff')-$PID"
$script:Counts = [ordered]@{ created = 0; replaced = 0; unchanged = 0 }
$Issues = [System.Collections.Generic.List[string]]::new()
$PrintedIssueCount = 0
$ManualSteps = [System.Collections.Generic.List[string]]::new()
$ChangedItems = [System.Collections.Generic.List[string]]::new()
# true only in the second pass of a set-up, after its changed files and configs were backed up (Uninstall-ClientSetup)
$RemoveChangedValues = $false
# -RemoveChanged: the changed files and values of every set-up go too, without a question
$RemoveChangedRequested = [bool]$RemoveChanged
# -RemoveTempWork: the PC's work in a temp folder goes too, without a question
$RemoveTempWorkRequested = [bool]$RemoveTempWork
$script:RemovedFiles = [System.Collections.Generic.List[string]]::new()
$script:RemovedFolders = [ordered]@{}
$script:TouchedConfigFiles = [System.Collections.Generic.List[string]]::new()
# clients with a set-up in a folder this run does not work on: clients.json keeps them
$script:ClientsElsewhere = [System.Collections.Generic.List[string]]::new()
$SelectionPath = Join-Path $env:LOCALAPPDATA "$SelectionFolderName\selection.json"
$ClientsFilePath = Get-ClientsFilePath
$SharedFolder = Split-Path -Parent $ClientsFilePath
$StagingDir = Join-Path (Get-LongPath $env:TEMP) "$SelectionFolderName\uninstall-$Timestamp"
# Files edited by hand, a config about to lose values changed by hand, and earlier installs' *.bak-* files are copied
# here before they go: one folder per run, in the home folder beside the clients' config folders.
$BackupRoot = Join-Path $HOME "$SelectionFolderName-backup\$Timestamp"
$script:BackedUpCount = 0
$BackupFailures = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$script:ClientOptions = [ordered]@{ SkipPlugins = $true; SkipApp = $true; SkipCli = $true; Model = ''; AgentModel = @(); CodexAgentModel = @() }
$script:Selection = [ordered]@{ chosen = @(); optional = @(); toolIds = @(); pluginIds = @(); mcpIds = @() }
$PcProfile = $null
$script:RemovalSucceeded = $false
# The tools every part of this PC's set-up runs on, and why (Get-ToolNeed adds the cases that depend on what stays).
$UninstallerTool = 'pwsh'
# The runtime each mise backend installs and runs its tools with (an npm: tool needs node, ...).
$BackendNeeds = [ordered]@{ 'npm:' = 'node'; 'pipx:' = 'uv'; 'dotnet:' = 'dotnet-sdk'; 'go:' = 'go-sdk'; 'cargo:' = 'rustup'; 'gem:' = 'ruby-runtime' }
# The programs an MCP server may start with, and the toolkit item each of them comes with.
$ServerPrograms = [ordered]@{ node = 'node'; npm = 'node'; npx = 'node'; uv = 'uv'; uvx = 'uv' }
$ProfileMarkers = [ordered]@{ mise = @('mise activate pwsh', 'mise activate bash'); direnv = @('direnv hook pwsh', 'direnv hook bash') }
# The trailing comment of setup.ps1's PATH repair line in the PowerShell profile (its $PathRepairMarker).
$PathRepairMarker = 'adds the saved PATH entries this window lacks'

function Write-NewIssue {
    for ($index = $script:PrintedIssueCount; $index -lt $Issues.Count; $index++) { Write-Output "issue: $($Issues[$index])" }
    $script:PrintedIssueCount = $Issues.Count
}

# -Parts as part names (app = desktop and cli, all = every part); $null when not given.
function Resolve-PartName([string[]]$Requested) {
    if (-not $Requested) { return $null }
    $names = @($Requested | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
    if ('all' -in $names) { return $AllParts }
    $expanded = @($names | ForEach-Object { if ($_ -eq 'app') { 'desktop'; 'cli' } else { $_ } })
    $unknown = @($expanded | Where-Object { $_ -notin $AllParts })
    if ($unknown.Count -gt 0) { throw "unknown part(s): $($unknown -join ', '); known: $($AllParts -join ', '), app, all" }
    return @($AllParts | Where-Object { $_ -in $expanded })
}

# --- what each client has on this PC

# A client's parts that are present here: set-up, backups, temp folder, and each of its programs. The backups (a
# recursive look through its folders) are searched only for a client whose parts are asked about (-WithBackups).
function Get-ClientInventory([string]$Client, [switch]$WithBackups) {
    Select-Client $Client
    $roots = Get-ClientRoot $ClientManifest $ConfigDir
    $backups = @(if ($WithBackups) { foreach ($root in $roots) { Find-BackupFile $root.dir } })
    $apps = @(Invoke-ClientStep $Client 'Get-ClientApp')
    $present = [ordered]@{}
    if (Test-ClientSetup $ClientManifest ($Client -in $script:ClientsElsewhere)) { $present['setup'] = "its set-up in $(@($roots | ForEach-Object { $_.dir }) -join ', ')" }
    if ($backups.Count -gt 0) { $present['backups'] = "$($backups.Count) backup file(s) (*.bak-*) of earlier installs" }
    $tempDir = Get-ClientTempDir $ClientManifest
    if (Test-Path -LiteralPath $tempDir) {
        $work = @(if ($WithBackups) { Get-TempWorkPath $tempDir })
        $workNote = if ($work.Count -gt 0) { "; your work there stays unless you say so: $(@($work | ForEach-Object { [IO.Path]::GetRelativePath($tempDir, $_) }) -join ', ')" } else { '' }
        $present['temp'] = "its temp folder $tempDir (logs, caches, browser profiles$workNote)"
    }
    foreach ($app in $apps) {
        $source = Get-AppSource $app
        if (-not $source) { continue }
        # a packaged desktop app's own data may go with it (Windows removes it), unless the facts say it stays
        $dataNote = if ($app['kind'] -eq 'desktop' -and -not ($app.Contains('dataStays') -and $app['dataStays'])) { '; Windows may remove its own data with it, so you may have to sign in again after a reinstall' } else { '' }
        $present[$app['kind']] = "$($app['name']) (installed by $source$dataNote)"
    }
    $active = $present.Contains('setup') -and (Test-ClientSetupActive $ClientManifest)
    return [ordered]@{ client = $Client; active = $active; present = $present; backups = $backups; apps = $apps; chosen = [System.Collections.Generic.List[string]]::new() }
}

# A step for each folder clients.json records for the client that this run does not work on but that still holds a
# set-up. It is only named: removing it takes a run with the variable set.
function Add-FormerSetupStep([string]$Client) {
    try { $document = Read-JsonFile $ClientsFilePath }
    catch { return }
    if ($document -isnot [System.Collections.IDictionary] -or $document['clients'] -isnot [System.Collections.IDictionary]) { return }
    Select-Client $Client
    $entry = Get-ClientFolder $Client $ClientManifest $ConfigDir
    foreach ($folder in @(Get-FormerSetupFolder $document['clients'][$Client] $entry)) {
        $ManualSteps.Add((Get-FormerSetupStep $Client $ClientManifest $folder $ConfigDir))
        $script:ClientsElsewhere.Add($Client)
    }
}

# --- toolkit

# A release-zip item: its folders (of any version) go to the Recycle Bin, then the folder around them when that is
# empty, and the user variable setup.ps1 set for it is cleared when it still points at one (tests leave the real variable
# alone).
function Uninstall-ReleaseZip($Tool) {
    $folders = @(Get-ReleaseZipFolderPresent $Tool)
    Move-PathToBin $folders $null "toolkit $($Tool['id'])"
    $script:RemovalSucceeded = $DryRun -or @($folders | Where-Object { Test-Path -LiteralPath $_ }).Count -eq 0
    $parent = Split-Path -Parent (Get-ReleaseZipFolder $Tool)
    Clear-EmptyFolder @($folders | ForEach-Object { Join-Path $_ 'removed' }) (Split-Path -Parent $parent)
    $variableName = $Tool['environmentVariable']
    if (-not $variableName) { return }
    if ($env:AGENTS_INSTALL_TEST -eq '1') { Write-Output "test: the user variable $variableName is left alone"; return }
    if ([Environment]::GetEnvironmentVariable($variableName, 'User') -notin $folders) { return }
    if (-not $DryRun) { [Environment]::SetEnvironmentVariable($variableName, $null, 'User') }
    Write-Change 'removed' "the user variable $variableName"
}

# The toolkit items that are the set-up's own: only what selection.json records as installed by it ("installed"). An
# essential or chosen tool without that record may have been on the PC before, so it does not count.
function Get-OwnedToolName {
    $document = try { Read-JsonFile $SelectionPath } catch { $null }
    if ($document -isnot [System.Collections.IDictionary] -or -not $document.Contains('installed')) { return @() }
    return @($document['installed'])
}

# Names the toolkit items that "all" and -Keep leave because the set-up is not recorded to have installed them.
function Write-NotOwnedTool($Candidates, [string[]]$OwnedNames) {
    $others = @($Candidates | ForEach-Object { $_['name'] } | Where-Object { $_ -notin $OwnedNames })
    if ($others.Count -gt 0) { Write-Output "toolkit: not recorded as installed by the set-up (here before it, or from a set-up that kept no record), so not taken by all or -Keep; name one with -Tools to uninstall it: $($others -join ', ')" }
}

# --- the temp folder

# What in a temp folder is the PC's work and not a log, cache or browser profile: registry and network undo files, the
# re skills' work (re\) and folders with a .git entry. A folder that cannot be looked into counts as work.
function Get-TempWorkPath([string]$TempDir) {
    if (Test-Path -LiteralPath (Join-Path $TempDir '.git')) { return @($TempDir) }
    $found = [System.Collections.Generic.List[string]]::new()
    $folders = [System.Collections.Generic.Stack[string]]::new()
    $folders.Push($TempDir)
    while ($folders.Count -gt 0) {
        $folder = $folders.Pop()
        try { $items = @(Get-ChildItem -LiteralPath $folder -Force -ErrorAction Stop) }
        catch { $found.Add($folder); continue }
        foreach ($item in $items) {
            if (-not $item.PSIsContainer) {
                if ($item.Extension -eq '.reg' -or $item.Name -eq 'net.txt') { $found.Add($item.FullName) }
                continue
            }
            # a link is not walked into: what it points at is elsewhere
            if ($item.Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) { continue }
            $isWork = ($folder -eq $TempDir -and $item.Name -eq 're') -or (Test-Path -LiteralPath (Join-Path $item.FullName '.git'))
            if ($isWork) { $found.Add($item.FullName) } else { $folders.Push($item.FullName) }
        }
    }
    return @($found)
}

# The largest paths under $Folder that hold none of $Work: what can go around it. A link beside kept work stays too.
function Get-PathAround([string]$Folder, [string[]]$Work) {
    if ($Folder -in $Work) { return }
    if (@($Work | Where-Object { $_.StartsWith("$Folder\", [StringComparison]::OrdinalIgnoreCase) }).Count -eq 0) { return $Folder }
    foreach ($item in @(Get-ChildItem -LiteralPath $Folder -Force)) {
        if ($item.Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) { continue }
        Get-PathAround $item.FullName $Work
    }
}

# Whether the PC's work in a temp folder goes too: -RemoveTempWork, else a question in a console.
function Test-TempWorkRemoval([string]$Client, [string[]]$Work) {
    if ($RemoveTempWorkRequested) { return $true }
    if ($DryRun -or -not (Test-InteractiveConsole)) {
        $ManualSteps.Add("$Client`: your work in its temp folder stayed (listed above as kept); run uninstall.ps1 again with -Parts temp -RemoveTempWork to remove it too")
        return $false
    }
    return Read-YesNo "$Client`: also remove your work in its temp folder: $($Work -join ', ')?"
}

# The temp part: everything goes but the PC's work, unless that goes too.
function Clear-TempFolder([string]$Client) {
    $tempDir = Get-ClientTempDir $ClientManifest
    $work = @(Get-TempWorkPath $tempDir)
    if ($work.Count -gt 0 -and (Test-TempWorkRemoval $Client $work)) { $work = @() }
    foreach ($path in $work) { Write-Output "kept (your work in the temp folder): $path" }
    Move-PathToBin @(Get-PathAround $tempDir $work) $env:TEMP 'temp folder'
}

# --- MCP servers

# The servers of one client's native config, as name and words of the command line.
function Get-ConfigServer([string]$Client) {
    if ($Client -eq 'codex') {
        $path = Join-Path $ConfigDir 'config.toml'
        if (-not (Test-Path -LiteralPath $path)) { return }
        $server = $null
        $inBlock = $false
        foreach ($line in @((Read-TextFile $path) -split '\r?\n')) {
            if ($line -match '^# (>>>|<<<) tailor-agents') { $inBlock = $Matches[1] -eq '>>>'; $server = $null }
            elseif ($line -match '^\s*\[') {
                $server = $null
                if ($line -match '^\s*\[mcp_servers\.["'']?([^\]."'']+)["'']?\]') { $server = [ordered]@{ name = $Matches[1]; words = @(); inBlock = $inBlock }; $server }
            }
            elseif ($server -and $line -match '^\s*(command|args)\s*=(.*)$') {
                $key = $Matches[1]
                $words = @([regex]::Matches($Matches[2], '"([^"]*)"|''([^'']*)''') | ForEach-Object { $_.Groups[1].Value + $_.Groups[2].Value })
                $server.words = @(if ($key -eq 'command') { $words + $server.words } else { $server.words + $words })
            }
        }
        return
    }
    $tables = @()
    if ($Client -eq 'claude') {
        $folder = if ($env:CLAUDE_CONFIG_DIR) { $ConfigDir } else { $HOME }
        $document = Read-JsonFile (Join-Path $folder '.claude.json')
        if ($document) {
            $tables += $document['mcpServers']
            if ($document['projects'] -is [System.Collections.IDictionary]) { $tables += @($document['projects'].Values | ForEach-Object { $_['mcpServers'] }) }
        }
    }
    elseif ($Client -eq 'copilot') {
        $document = Read-JsonFile (Join-Path $ConfigDir 'mcp-config.json')
        if ($document) { $tables += $document['mcpServers'] }
    }
    else {
        foreach ($file in @('opencode.json', 'opencode.jsonc')) {
            $document = Read-JsonFile (Join-Path $ConfigDir $file)
            if ($document -and $document['mcp'] -is [System.Collections.IDictionary]) { $tables += @($document['mcp'], $document['mcp']['servers']) }
        }
    }
    foreach ($table in @($tables | Where-Object { $_ -is [System.Collections.IDictionary] })) {
        foreach ($name in @($table.Keys)) {
            $entry = $table[$name]
            if ($entry -isnot [System.Collections.IDictionary] -or -not $entry.Contains('command')) { continue }
            $words = @($entry['command'])
            if ($entry.Contains('args')) { $words += @($entry['args']) }
            [ordered]@{ name = $name; words = $words; inBlock = $false }
        }
    }
}

# The repo's servers of this client that go with its set-up: unchanged since the install (Clear-RepoEntry decides that
# the same way for the removal itself). Codex: those of the managed block.
function Get-GoingServerName([string]$Client, $Servers) {
    if ($Client -eq 'codex') { return @($Servers | Where-Object { $_.inBlock } | ForEach-Object { $_.name }) }
    $label = @{ copilot = 'mcp-config.json'; opencode = 'opencode.json' }[$Client]
    if (-not $label) { return @() }
    $repo = Get-RepoRecord $label
    if (-not $repo) { $repo = Read-JsonFile (Join-Path $RepoDir "clients\$Client\files\$label") }
    $live = Read-JsonFile (Join-Path $ConfigDir $label)
    if (-not $live) { return @() }
    if ($Client -eq 'copilot') { $repoServers = $repo['mcpServers']; $liveServers = $live['mcpServers'] }
    else { $repoServers = $(if ($repo['mcp']) { $repo['mcp']['servers'] }); $liveServers = $(if ($live['mcp']) { $live['mcp']['servers'] }) }
    if ($repoServers -isnot [System.Collections.IDictionary] -or $liveServers -isnot [System.Collections.IDictionary]) { return @() }
    $changedBefore = $ChangedItems.Count
    # assigned first: the list comes wrapped, and passing it straight on would hand the caller one item
    $names = Clear-RepoEntry (Merge-Dictionary $liveServers ([ordered]@{})) $repoServers $label @('headers', 'env', 'environment', 'disabled')
    # this look must not add to what the run reports as changed
    $ChangedItems.RemoveRange($changedBefore, $ChangedItems.Count - $changedBefore)
    return $names
}

# What the MCP servers that stay after this run start with: the toolkit item and the words for the refusal.
function Get-KeptServerProgram($Plans) {
    foreach ($plan in $Plans) {
        Select-Client $plan.client
        try {
            $servers = @(Get-ConfigServer $plan.client)
            $going = @(if ('setup' -in $plan.chosen -and -not $KeepMcpServers) { Get-GoingServerName $plan.client $servers })
        }
        catch {
            foreach ($tool in @($ServerPrograms.Values | Select-Object -Unique)) { [ordered]@{ tool = $tool; text = "MCP servers of $($plan.client) (its config cannot be read)" } }
            continue
        }
        foreach ($server in $servers) {
            if ($server.name -in $going) { continue }
            $words = @($server.words | Where-Object { $_ })
            # cmd /c npx ... starts npx
            if ($words.Count -gt 2 -and [IO.Path]::GetFileNameWithoutExtension("$($words[0])") -eq 'cmd') { $words = @($words[2..($words.Count - 1)]) }
            if ($words.Count -eq 0) { continue }
            $program = [IO.Path]::GetFileNameWithoutExtension("$($words[0])")
            if ($ServerPrograms.Contains($program)) { [ordered]@{ tool = $ServerPrograms[$program]; text = "MCP server $($server.name) of $($plan.client)" } }
        }
    }
}

# The clients whose set-up stays after this run, and the client programs that stay.
function Get-RemainingClient($Plans) {
    $setups = @($Plans | Where-Object { $_.active -and 'setup' -notin $_.chosen } | ForEach-Object { $_.client })
    $apps = @(foreach ($plan in $Plans) {
            foreach ($app in $plan.apps) {
                if ($plan.present.Contains($app['kind']) -and $app['kind'] -notin $plan.chosen) { [ordered]@{ client = $plan.client; app = $app; source = Get-AppSource $app } }
            }
        })
    # every client program's npm package, the ones this run removes too (a removed program needs no Node)
    $appNpmPackages = @(foreach ($plan in $Plans) { foreach ($app in $plan.apps) { if ($app.Contains('npm') -and $app['npm']) { $app['npm'] } } })
    return [ordered]@{ setups = $setups; apps = $apps; appNpmPackages = $appNpmPackages; servers = @(Get-KeptServerProgram $Plans) }
}

# The guard hooks send these commands to the tool (inventory ids), so a set-up that stays loses a command when it goes.
# Only ripgrep: pre-bash.js gives an install hint and a fallback when fd, eza or tokei are missing.
$GuardRedirects = [ordered]@{ ripgrep = 'grep, find and wc to rg' }

# What PC-own tools (not inventory items) depend on a runtime: mise tools of its backends, and for Node the npm globals.
function Get-OwnToolDependent([string]$Runtime, $Remaining, $StayingTools, $GoingTools) {
    $installed = Get-InstalledPackage
    $goingMiseTools = @($GoingTools | Where-Object { $_['kind'] -eq 'mise' } | ForEach-Object { "mise:$(Get-MiseToolName $_['package'])" })
    # the inventory tools that stay are named by Get-ToolNeed already
    $stayingMiseTools = @($StayingTools | Where-Object { $_['kind'] -eq 'mise' } | ForEach-Object { "mise:$(Get-MiseToolName $_['package'])" })
    $dependents = [System.Collections.Generic.List[string]]::new()
    foreach ($prefix in @($BackendNeeds.Keys | Where-Object { $BackendNeeds[$_] -eq $Runtime })) {
        foreach ($entry in @($installed | Where-Object { $_.StartsWith("mise:$prefix") -and $_ -notin $goingMiseTools -and $_ -notin $stayingMiseTools })) { $dependents.Add($entry.Substring(5)) }
    }
    if ($Runtime -eq 'node') {
        # npm itself and corepack come with Node; a client program's package is covered by its own rule
        $ignored = @('npm', 'corepack') + @($Remaining.appNpmPackages)
        foreach ($entry in @($installed | Where-Object { $_.StartsWith('npm:') })) {
            if ($entry.Substring(4) -notin $ignored) { $dependents.Add("$($entry.Substring(4)) (npm global)") }
        }
    }
    return @($dependents)
}

# Why a picked tool must stay ('' when it may go): what the set-up, the programs and the other tools that stay need.
function Get-ToolNeed($Candidate, $Remaining, $StayingTools, $GoingTools) {
    $name = $Candidate['name']
    $setupText = if ($Remaining.setups.Count -gt 0) { "the set-up of $($Remaining.setups -join ', ')" } else { '' }
    if ($name -eq $UninstallerTool) { return 'uninstall.ps1 runs on it (remove it afterwards: winget uninstall Microsoft.PowerShell)' }
    if ($name -eq 'git') {
        if ($setupText) { return "$setupText (Git Bash runs the guard hooks and the shell rules)" }
        $claudeApps = @($Remaining.apps | Where-Object { $_.client -eq 'claude' })
        if ($claudeApps.Count -gt 0) { return 'Claude Code (it needs Git for Windows on Windows)' }
    }
    if ($name -eq 'node') {
        if ($setupText) { return "$setupText (every guard hook runs on Node)" }
        $npmApps = @($Remaining.apps | Where-Object { $_.source -eq 'npm' } | ForEach-Object { $_.app['name'] })
        if ($npmApps.Count -gt 0) { return "$($npmApps -join ', ') (installed with npm)" }
    }
    if ($name -eq 'uv' -and $setupText) { return "$setupText (uv runs the skills' Python scripts)" }
    if ($GuardRedirects.Contains($name) -and $setupText) { return "$setupText (the guard hooks send $($GuardRedirects[$name]))" }
    if ($Candidate['kind'] -eq 'plugin' -and -not (Get-Command claude -ErrorAction SilentlyContinue)) { return 'claude is not on PATH, so the plugin cannot be uninstalled' }
    if ($name -in @('mise', 'node')) {
        # node's own dependents come from mise and npm, mise's from mise
        $unknown = @(Get-UnknownToolSource | Where-Object { $name -eq 'node' -or $_ -eq 'mise' })
        if ($unknown.Count -gt 0) { return "tools that $($unknown -join ' and ') could not list (open a new terminal, then run uninstall.ps1 again)" }
    }
    $dependents = @($StayingTools | Where-Object { $name -in @(Get-ToolDependency $_) } | ForEach-Object { $_['name'] })
    $dependents += @(Get-OwnToolDependent $name $Remaining $StayingTools $GoingTools)
    $dependents += @($Remaining.servers | Where-Object { $_.tool -eq $name } | ForEach-Object { $_.text })
    if ($name -eq 'mise') {
        # every mise tool that stays, the PC's own ones too, runs through mise
        $goingMiseTools = @($GoingTools | Where-Object { $_['kind'] -eq 'mise' } | ForEach-Object { "mise:$(Get-MiseToolName $_['package'])" })
        $installed = Get-InstalledPackage
        $dependents += @($installed | Where-Object { $_.StartsWith('mise:') -and $_ -notin $goingMiseTools } | ForEach-Object { $_.Substring(5) })
    }
    $dependents = @($dependents | Select-Object -Unique)
    if ($dependents.Count -gt 0) { return "$($dependents -join ', ') (they need it)" }
    return ''
}

# What a toolkit item needs: its inventory needs, the runtime its mise backend runs on, and Git for direnv's hook.
function Get-ToolDependency($Candidate) {
    $needs = @(Get-ItemDependency $Candidate['item'])
    foreach ($prefix in @($BackendNeeds.Keys)) {
        if ($Candidate['kind'] -eq 'mise' -and "$($Candidate['package'])".StartsWith($prefix)) { $needs += $BackendNeeds[$prefix] }
    }
    if ($Candidate['name'] -eq 'direnv') { $needs += 'git' }
    return @($needs | Select-Object -Unique)
}

# The picked tools split into those that may go and those that stay (with why), repeated until nothing changes: a
# refused tool stays, so what it needs stays too.
function Split-PickedTool($Candidates, [string[]]$PickedNames, $Remaining) {
    $refused = [ordered]@{}
    for (;;) {
        $going = @($Candidates | Where-Object { $_['name'] -in $PickedNames -and -not $refused.Contains($_['name']) })
        $staying = @($Candidates | Where-Object { $_['name'] -notin @($going | ForEach-Object { $_['name'] }) })
        $newlyRefused = 0
        foreach ($candidate in $going) {
            $need = Get-ToolNeed $candidate $Remaining $staying $going
            if ($need) { $refused[$candidate['name']] = $need; $newlyRefused++ }
        }
        if ($newlyRefused -eq 0) { return [ordered]@{ going = $going; refused = $refused } }
    }
}

# Tool names or numbers (all = every candidate); throws on an unknown one.
function Resolve-ToolName($Candidates, [string[]]$Requested) {
    $tokens = @($Requested | ForEach-Object { $_ -split '[,\s]+' } | Where-Object { $_ })
    $known = @($Candidates | ForEach-Object { $_['name'] })
    if ('all' -in $tokens) { return $known }
    $names = @($tokens | ForEach-Object {
            if ($_ -match $MenuNumberPattern -and [int]$_ -ge 1 -and [int]$_ -le $Candidates.Count) { $known[[int]$_ - 1] } else { $_ }
        })
    $unknown = @($names | Where-Object { $_ -notin $known })
    if ($unknown.Count -gt 0) {
        throw "not a toolkit item on this PC: $($unknown -join ', '); on this PC: $(Get-ListText $known)"
    }
    return @($names | Select-Object -Unique)
}

# --- removal steps

# Runs one removal command; $RemovalSucceeded says whether it worked (a dry run counts as worked). Functions that
# print lines return nothing: a returned value would carry the printed lines with it.
function Invoke-RemovalCommand([string]$Program, [string[]]$Arguments, [string]$Label) {
    $script:RemovalSucceeded = $false
    if ($DryRun) { Write-Output "dry-run: $Program $($Arguments -join ' ')"; $script:RemovalSucceeded = $true; return }
    Assert-NotTestInstall $Label
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & $Program @Arguments 2>&1
    if ($LASTEXITCODE -eq 0) { Write-Output "done: $Label"; $script:RemovalSucceeded = $true; return }
    $text = ($output -join ' ')
    $reason = if ($Program -eq 'winget') { Get-TextTail $text } else { $text.Substring(0, [Math]::Min(200, $text.Length)) }
    $Issues.Add("$Label failed (exit $LASTEXITCODE): $reason")
}

# Whether the changed files and values of the set-up just reduced go too: -RemoveChanged, else a question in a
# console; otherwise they stay and a step says how to remove them.
function Test-ChangedRemoval([string]$Client, [int]$Count) {
    if ($Count -eq 0) { return $false }
    if ($RemoveChangedRequested) { return $true }
    if ($DryRun -or -not (Test-InteractiveConsole)) {
        $ManualSteps.Add("$Client`: $Count file(s) and config value(s) changed on this PC stayed (listed above as kept); run uninstall.ps1 again with -RemoveChanged to remove them too")
        return $false
    }
    return Read-YesNo "$Client`: remove these $Count changed file(s) and value(s) too?"
}

# The step for files that stay because the PC's own config names them.
function Add-OwnNamedStep([string]$Client, [int]$Count) {
    $ManualSteps.Add("$Client`: $Count file(s) stayed because your own config names them (-RemoveChanged cannot take them); remove that reference from the config, then run uninstall.ps1 again")
}

# The set-up of the selected client: config first (so nothing names a file that is gone), then the files; the client
# joins $RemovedSetups when its set-up went.
function Uninstall-ClientSetup([string]$Client, $RemovedSetups) {
    Write-Output '--- set-up'
    $script:ClientTree = Get-ClientTree $Client 'uninstall.ps1'
    if (-not $ClientTree) {
        $Issues.Add("$Client`: its set-up stayed: without the repo's rendered copy its config cannot be told apart from yours; once the cause above is fixed, run uninstall.ps1 -Clients $Client -Parts setup again")
        return
    }
    # a broken record is found before the config is touched
    foreach ($root in (Get-ClientRoot $ClientManifest $ConfigDir)) {
        $recordPath = Join-Path $root.dir $OwnManifestName
        if (-not (Test-Path -LiteralPath $recordPath)) { continue }
        $record = try { Read-JsonFile $recordPath } catch { $null }
        if ($record -is [System.Collections.IDictionary]) { continue }
        $Issues.Add("$recordPath cannot be read, so nothing of the set-up was removed: run install.ps1 -Clients $Client again (it writes the record anew), then uninstall.ps1")
        return
    }
    $script:RemoveChangedValues = $false
    $ChangedItems.Clear()
    $issuesBefore = $Issues.Count
    $oldCopiesBefore = $script:OldCopyIssueCount
    Invoke-ClientStep $Client 'Clear-ClientConfig'
    # an old copy the bin did not take says nothing about the config itself
    if ($Issues.Count - $issuesBefore -gt $script:OldCopyIssueCount - $oldCopiesBefore) {
        # a config that still names the hooks and files must keep them, or the client breaks
        $Issues.Add("$Client`: its set-up files stayed, because its config could not be cleaned (see above); fix that file, then run uninstall.ps1 again")
        return
    }
    $roots = Get-ClientRoot $ClientManifest $ConfigDir
    $states = foreach ($root in $roots) { [ordered]@{ root = $root; files = Get-InstalledRepoFile $root.dir } }
    $configFiles = @(Invoke-ClientStep $Client 'Get-ClientConfigFile')
    $repoFiles = @(foreach ($state in $states) { $state.files.same; $state.files.changed })
    # a file a kept config value names stays with it (a dry run rewrote no config, so it cannot tell)
    $named = @(if (-not $DryRun) { Get-StillNamedFile $ConfigDir $configFiles $repoFiles })
    $loaded = @(Get-ScriptSupportFile $states $named)
    foreach ($state in $states) { Move-PathToBin @($state.files.same | Where-Object { $_ -notin $named -and $_ -notin $loaded }) $state.root.dir 'set-up' }
    $changedFiles = @(foreach ($state in $states) { foreach ($path in $state.files.changed) { "$($state.root.prefix)$([IO.Path]::GetRelativePath($state.root.dir, $path))" } })
    # with -RemoveChanged they go after the backup below, so they are not called kept
    $changedState = if ($RemoveChangedRequested) { 'changed on this PC (backed up before it goes)' } else { 'kept (changed on this PC)' }
    foreach ($item in @($changedFiles) + @($ChangedItems)) { Write-Output "$changedState`: $item" }
    $namedOnly = @($named | Where-Object { $_ -notin @($states | ForEach-Object { $_.files.changed }) })
    if (-not $RemoveChangedRequested) { foreach ($path in $namedOnly) { Write-Output "kept (a kept config value names it): $path" } }
    $keptCount = $changedFiles.Count + $ChangedItems.Count + $namedOnly.Count
    # -RemoveChanged takes only the changed files and values; a file only the PC's own config names stays whatever is passed
    $removableCount = $changedFiles.Count + $ChangedItems.Count
    if (Test-ChangedRemoval $Client $removableCount) {
        $script:RemoveChangedValues = $true
        try {
            # what was edited by hand goes into the backup folder first; what could not be copied stays
            if ($ChangedItems.Count -gt 0) {
                # each item starts with the config file that holds it ("settings.json: model"); only those files are copied
                $configPaths = @($ChangedItems | ForEach-Object { ($_ -split ': ', 2)[0] } | Select-Object -Unique | ForEach-Object { Join-Path $ConfigDir $_ } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
                Save-BackupCopy $configPaths $ConfigDir $Client
                if (@($configPaths | Where-Object { $BackupFailures.Contains($_) }).Count -eq 0) {
                    # a dry run wrote no config, so a second pass would only repeat the first one's lines
                    if ($DryRun) { foreach ($item in $ChangedItems) { Write-Output "would remove (changed on this PC): $item" } }
                    $ChangedItems.Clear()
                    if (-not $DryRun) { Invoke-ClientStep $Client 'Clear-ClientConfig' }
                }
            }
            foreach ($state in $states) { Save-BackupCopy @($state.files.changed) $state.root.dir (Join-Path $Client $state.root.prefix) }
            $unsaved = @(foreach ($state in $states) { $state.files.changed | Where-Object { $BackupFailures.Contains($_) } })
            $named = @(if (-not $DryRun) { Get-StillNamedFile $ConfigDir $configFiles $repoFiles })
            $loaded = @(Get-ScriptSupportFile $states $named)
            foreach ($state in $states) { Move-PathToBin @(@($state.files.same) + @($state.files.changed) | Where-Object { $_ -notin $named -and $_ -notin $unsaved -and $_ -notin $loaded }) $state.root.dir 'set-up' }
        }
        # also after an error: the next client's changed values must not go without a backup
        finally { $script:RemoveChangedValues = $false }
        foreach ($path in $named) { Write-Output "kept (a kept config value names it): $path" }
        $keptCount = $ChangedItems.Count + $named.Count + @($unsaved | Where-Object { $_ -notin $named }).Count
        # -RemoveChanged took the repo values the PC changed; what stays is named by the PC's own config
        if ($named.Count -gt 0) { Add-OwnNamedStep $Client $named.Count }
    }
    elseif ($removableCount -eq 0 -and $namedOnly.Count -gt 0) {
        # with -RemoveChanged the lines above left them out, and no second pass names them
        if ($RemoveChangedRequested) { foreach ($path in $namedOnly) { Write-Output "kept (a kept config value names it): $path" } }
        Add-OwnNamedStep $Client $namedOnly.Count
    }
    # a file that is still there (in use, too long, too big for the bin) keeps the records, so a later run takes it
    $stillThere = @(if (-not $DryRun) { $repoFiles | Where-Object { Test-Path -LiteralPath $_ } })
    $keptCount += $stillThere.Count
    $loadedOnly = @($loaded | Where-Object { $_ -notin $named })
    if ($loadedOnly.Count -gt 0) { Write-Output "kept (a kept script of the set-up loads them): $($loadedOnly.Count) file(s) under hooks\cc and scripts" }
    $machineRule = $ClientManifest['install']['machineRule']
    if ($machineRule) { Clear-GeneratedFile $machineRule }
    Clear-GeneratedFile 'pc-profile.json'
    foreach ($state in $states) { Clear-EmptyFolder (@($state.files.same) + @($state.files.changed)) $state.root.dir }
    # with changed items kept, the records stay too: a later -RemoveChanged run finds them through those. repo-files.json
    # goes last, so a run that stops before it still sees the set-up.
    if ($keptCount -eq 0) {
        Move-PathToBin @(Join-Path $ConfigDir $RepoRecordName) $ConfigDir 'set-up'
        foreach ($state in $states) { Move-PathToBin @(Join-Path $state.root.dir $OwnManifestName) $state.root.dir 'set-up' }
    }
    if ($keptCount -eq 0) { $RemovedSetups.Add($Client) }
}

# The backups of the rules file the set-up just lost, oldest first. Claude Code's CLAUDE.md and OpenCode's AGENTS.md are
# whole files of the repo, so the text one held before an install is only in these; Codex's AGENTS.md is a merged file
# that keeps the PC's text, and Copilot's rules have a file name of the repo's own.
function Find-RulesBackup {
    $name = "$($ClientManifest['targets']['rules/global.md'])"
    if (-not $name -or $name.Contains('/') -or $name -in @($ClientManifest['install']['mergedFiles'])) { return @() }
    if ($RemovedFiles -notcontains (Get-FullPath (Join-Path $ConfigDir $name))) { return @() }
    return @(Get-ChildItem -LiteralPath $ConfigDir -File -Force -Filter "$name.bak-*" | Where-Object { $_.Name -match $BackupNamePattern } | Sort-Object Name | ForEach-Object { $_.FullName })
}

# The step that names those backups: in the backup folder when the backups part took them (-BackupsWent; a dry run makes
# no such folder), else in place.
function Add-RulesBackupStep([string]$Client, [string[]]$Backups, [switch]$BackupsWent) {
    if ($Backups.Count -eq 0) { return }
    $name = $ClientManifest['targets']['rules/global.md']
    $paths = @(foreach ($backup in $Backups) { if ($BackupsWent -and -not $DryRun -and -not $BackupFailures.Contains($backup)) { Join-Path $BackupRoot $Client (Split-Path -Leaf $backup) } else { $backup } })
    $ManualSteps.Add("$Client`: the text $name held before an install replaced it (your own rules) is not put back; it is in $($paths -join ', ')$(if ($paths.Count -gt 1) { ' (oldest first)' }): copy it to $(Join-Path $ConfigDir $name) to use it again")
}

# One client program: winget, npm or its own files; a program found only on PATH is a step for you.
function Uninstall-ClientApp([string]$Client, $App) {
    Write-Output "--- $($App['name'])"
    $source = Get-AppSource $App
    $removedBefore = $RemovedFiles.Count
    $script:RemovalSucceeded = $false
    # only winget's program has the added link; elsewhere the link may be the command itself, which must stay findable
    if ($App['kind'] -eq 'cli' -and $source -eq 'winget') { Invoke-ClientStep $Client 'Clear-ClientAppLink' }
    switch ($source) {
        'winget' { Invoke-RemovalCommand 'winget' @('uninstall', '-e', '--id', $App['package'], '--disable-interactivity', '--accept-source-agreements') "winget uninstall $($App['package'])" }
        'npm' { Invoke-RemovalCommand 'npm' @('uninstall', '-g', $App['npm']) "npm uninstall -g $($App['npm'])" }
        'native' { Move-PathToBin @(Get-AppNativePath $App) $HOME $App['name'] }
        'command' {
            $path = (Get-Command $App['command'] -CommandType Application | Select-Object -First 1).Source
            $ManualSteps.Add("remove $($App['name']) yourself: it is at $path, installed neither by winget, npm nor its own installer")
        }
        default { Write-Output "absent: $($App['name'])" }
    }
    $linkGone = $RemovedFiles.Count -gt $removedBefore
    if ($linkGone -and $source -in @('winget', 'npm') -and -not $RemovalSucceeded) {
        $Issues.Add("$($App['name'])`: its command link went but the program stayed; run install.ps1 -Clients $Client again to bring the command back")
    }
}

# By its name alone: `mise unuse -g node@lts` leaves a node written there as another version. Checked afterwards.
function Uninstall-MiseTool([string]$Name) {
    Invoke-RemovalCommand 'mise' @('unuse', '-g', $Name) "mise unuse -g $Name"
    if ($DryRun -or -not $RemovalSucceeded) { return }
    $script:InstalledPackageCache = $null
    if (-not (Get-InstalledPackageSet @('mise')).Contains("mise:$Name")) { return }
    $script:RemovalSucceeded = $false
    $Issues.Add("$Name stayed: mise still lists it after mise unuse -g $Name (another mise config may name it: mise ls -g)")
}

# A picked toolkit item; it joins $RemovedTools when it went, and its PC settings go with it.
function Uninstall-ToolkitItem($Candidate, $RemovedTools) {
    $package = $Candidate['package']
    $script:RemovalSucceeded = $false
    switch ($Candidate['kind']) {
        'plugin' { Invoke-RemovalCommand 'claude' @('plugin', 'uninstall', $package, '--scope', 'user') "claude plugin uninstall $package" }
        'mise' { Uninstall-MiseTool (Get-MiseToolName $package) }
        'winget' { Invoke-RemovalCommand 'winget' @('uninstall', '-e', '--id', $package, '--disable-interactivity', '--accept-source-agreements') "winget uninstall $package" }
        'release-zip' { Uninstall-ReleaseZip $Candidate['item'] }
        'psmodule' {
            if ($DryRun) { Write-Output "dry-run: Uninstall-Module $package -AllVersions"; $script:RemovalSucceeded = $true }
            else {
                Assert-NotTestInstall "Uninstall-Module $package"
                try { Uninstall-Module -Name $package -AllVersions -Force -ErrorAction Stop; Write-Output "done: Uninstall-Module $package"; $script:RemovalSucceeded = $true }
                catch { $Issues.Add("Uninstall-Module $package failed: $($_.Exception.Message)") }
            }
        }
        default { $Issues.Add("$($Candidate['name'])`: no way to uninstall a $($Candidate['kind']) item") }
    }
    if (-not $RemovalSucceeded) { return }
    $RemovedTools.Add($Candidate['name'])
    if ($Candidate.Contains('otherIds')) {
        foreach ($id in $Candidate['otherIds']) { $ManualSteps.Add("$($Candidate['name'])`: $id is installed too and stayed, as it may be yours; to remove it: winget uninstall -e --id $id") }
    }
    Clear-ToolSetting $Candidate['name']
}

# One picked toolkit item; a failure (a refused test step, a command that throws) is an issue, and the next item runs.
function Invoke-ToolkitRemoval($Candidate, $RemovedTools) {
    try { Uninstall-ToolkitItem $Candidate $RemovedTools }
    catch { $Issues.Add("toolkit: $($Candidate['name']) stayed: $($_.Exception.Message)") }
}

# What of these client programs runs now: their processes, and for an npm-installed one the node process running it.
function Get-RunningApp($Apps) {
    $names = @($Apps | ForEach-Object { @($_['processes']) } | Where-Object { $_ } | Select-Object -Unique)
    $npmPackages = @($Apps | Where-Object { $_.Contains('npm') -and (Get-AppSource $_) -eq 'npm' } | ForEach-Object { $_['npm'] })
    return @(@(Get-RunningClientProcess $names) + @(Get-RunningNpmProgram $npmPackages))
}

# Whether Claude Code plugins may be removed now. `claude plugin uninstall` is built to run beside live sessions, and an
# agent running this script is one (CLAUDECODE=1 in its shell): then they go and a step says to restart. From a plain
# terminal, a running Claude Code leaves its plugins alone, as it leaves the rest of its set-up.
function Test-PluginRemovalAllowed($Plans) {
    $claudePlan = @($Plans | Where-Object { $_.client -eq 'claude' }) | Select-Object -First 1
    if (-not $claudePlan) { return $true }
    $running = @(Get-RunningApp $claudePlan.apps)
    if ($running.Count -eq 0) { return $true }
    if ($env:CLAUDECODE -eq '1') {
        if (-not $DryRun) { $ManualSteps.Add("claude: its plugins were removed while it runs ($($running -join ', ')); restart it so it stops loading them") }
        return $true
    }
    $Issues.Add("claude: it is running ($($running -join ', ')), so its plugins stayed: close every window and terminal of it, then run uninstall.ps1 again")
    return $false
}

# setup.ps1's PC settings for a removed tool: its shell profile lines, and for mise its shims folder on the PATH.
function Clear-ToolSetting([string]$Name) {
    Clear-GitToolSetting $Name
    if (-not $ProfileMarkers.Contains($Name)) { return }
    Clear-ProfileLine $PROFILE $ProfileMarkers[$Name][0]
    Clear-PathRepairLine $PROFILE $PathRepairMarker @($ProfileMarkers.Values | ForEach-Object { $_[0] }) $ProfileMarkers[$Name][0]
    Clear-ProfileLine (Join-Path $HOME '.bashrc') $ProfileMarkers[$Name][1]
    if ($Name -eq 'mise') { Clear-UserPathEntry (Join-Path $env:LOCALAPPDATA 'mise\shims') }
}

# selection.json without the removed items, so the next install does not bring back an optional one it chose (an
# essential tool, or one of a chosen group, comes back unless that install runs with -SkipToolkit).
function Save-SelectionWithout([string[]]$Names) {
    Invoke-WithStateLock {
        $document = try { Read-JsonFile $SelectionPath }
        catch { $Issues.Add("$SelectionPath cannot be read, so it was left as it is: $($_.Exception.Message)") }
        if ($document -isnot [System.Collections.IDictionary]) { return }
        if ($document.Contains('chosen')) { $document['chosen'] = @(Get-ChosenWithout $Inventory @($document['chosen']) $Names) }
        foreach ($key in @('optional', 'installed')) {
            if ($document.Contains($key)) { $document[$key] = @(@($document[$key]) | Where-Object { $_ -notin $Names }) }
        }
        Save-RewrittenFile $SelectionPath (($document | ConvertTo-Json -Depth 5) + "`n")
    }
}

# A set-up that stays says which tools are chosen: its pc-profile.json and its machine rules lose the removed ones too.
function Save-ClientSelectionWithout([string]$Client, [string[]]$Names) {
    Select-Client $Client
    $profilePath = Join-Path $ConfigDir 'pc-profile.json'
    try {
        $document = Read-JsonFile $profilePath
        if ($document -isnot [System.Collections.IDictionary] -or $document['selection'] -isnot [System.Collections.IDictionary]) { return }
        $selection = $document['selection']
        $before = ConvertTo-CompactJson $selection
        $selection['chosen'] = @(Get-ChosenWithout $Inventory @(Get-SelectionName $selection) $Names)
        $selection['optional'] = @(@($selection['optional']) | Where-Object { $_ -and $_ -notin $Names })
        if ((ConvertTo-CompactJson $selection) -ceq $before) { return }
        Install-GeneratedFile -Path $profilePath -Text (($document | ConvertTo-Json -Depth 10) + "`n") -Label $profilePath
        $machineRule = $ClientManifest['install']['machineRule']
        if (-not $machineRule) { return }
        $machineRulePath = Join-Path $ConfigDir $machineRule.Replace('/', '\')
        if (-not (Test-Path -LiteralPath $machineRulePath)) { return }
        Install-GeneratedFile -Path $machineRulePath -Text (Get-MachineRuleText -PcProfile $document -Inventory $Inventory -ChosenNames $selection['chosen']) -Label $machineRulePath
    }
    catch { $Issues.Add("$Client`: pc-profile.json and the machine rules could not be rewritten without the removed tools: $($_.Exception.Message)") }
}

# selection.json with no set-up left: only its record of the installed tools stays, while such tools do, so a later run
# with -Tools all still knows them; without one it goes.
function Clear-SharedSelection {
    $document = try { Read-JsonFile $SelectionPath } catch { $null }
    $names = @(if ($document -is [System.Collections.IDictionary] -and $document.Contains('installed')) { @($document['installed']) | Where-Object { $_ } })
    if ($names.Count -eq 0) { Move-PathToBin @($SelectionPath) $SharedFolder 'shared'; return }
    Save-RewrittenFile $SelectionPath (([ordered]@{ installed = $names } | ConvertTo-Json -Depth 5) + "`n")
    Write-Output "kept: $SelectionPath (which tools the set-up installed: $($names -join ', '))"
}

# clients.json without the clients whose set-up went; with no set-up left, it and sync-state.json go too, and
# selection.json as Clear-SharedSelection says.
function Save-SharedState([string[]]$RemovedSetups, [bool]$AnySetupLeft, [bool]$RemoveBackups) {
    Write-Output '--- this PC'
    $goneClients = @($RemovedSetups | Where-Object { $_ -notin $script:ClientsElsewhere })
    if (-not $AnySetupLeft -and $script:ClientsElsewhere.Count -eq 0) {
        Move-PathToBin @($ClientsFilePath, (Get-SyncStatePath)) $SharedFolder 'shared'
        Clear-SharedSelection
    }
    elseif ($goneClients.Count -gt 0 -and (Test-Path -LiteralPath $ClientsFilePath)) {
        try {
            $document = Read-JsonFile $ClientsFilePath
            if ($document -is [System.Collections.IDictionary] -and $document['clients'] -is [System.Collections.IDictionary]) {
                foreach ($client in $goneClients) { $document['clients'].Remove($client) }
                Save-RewrittenFile $ClientsFilePath (($document | ConvertTo-Json -Depth 5) + "`n")
            }
        }
        catch { $Issues.Add("$ClientsFilePath cannot be read, so it was left as it is: $($_.Exception.Message)") }
    }
    if ($RemoveBackups) {
        $backupFiles = @(Find-BackupFile $SharedFolder)
        Save-BackupCopy $backupFiles $SharedFolder 'shared'
        Move-PathToBin @($backupFiles | Where-Object { -not $BackupFailures.Contains($_) }) $SharedFolder 'backups'
    }
    if (-not $DryRun -and (Test-Path -LiteralPath $SharedFolder) -and @(Get-ChildItem -LiteralPath $SharedFolder -Force).Count -eq 0) {
        try { Remove-Item -LiteralPath $SharedFolder -Force }
        catch { Write-Output "kept: $SharedFolder (the empty folder is in use: $($_.Exception.Message))" }
    }
}

# Every client after the run: its config reads and names no removed file; with its set-up left, Node (and for Claude
# Code Git Bash) is there; each of its programs that stays still starts.
function Test-PcHealth($Plans) {
    Write-Output '--- check'
    # a dry run rewrote no config, so the configs still name the files it only listed
    if ($DryRun) { Write-Output 'skipped in a dry run: nothing changed'; return }
    $before = $Issues.Count
    $removedIndex = Get-RemovedPathIndex
    foreach ($plan in $Plans) {
        Select-Client $plan.client
        $configFiles = @(Invoke-ClientStep $plan.client 'Get-ClientConfigFile')
        Test-ClientConfigHealth $plan.client $ClientManifest $configFiles $removedIndex
        if (Test-ClientSetupActive $ClientManifest) {
            if (-not (Get-Command node -ErrorAction SilentlyContinue)) { $Issues.Add("$($plan.client)`: its set-up stays but node is not on PATH, so its guard hooks cannot run") }
            if ($plan.client -eq 'claude' -and -not (Get-GitBashPath)) { $Issues.Add('claude: its set-up stays but Git Bash was not found') }
        }
        foreach ($app in $plan.apps) {
            if ($app['kind'] -ne 'cli' -or -not $app['command'] -or $app['kind'] -in $plan.chosen) { continue }
            $started = Test-CommandStart $app['command']
            if ($started -eq $false) { $Issues.Add("$($plan.client)`: ``$($app['command']) --version`` failed after the uninstall") }
        }
    }
    if ($Issues.Count -eq $before) { Write-Output "ok: every client's config reads and names no removed file, and the programs that stay start" }
}

# --- run

if ($Repo) {
    try {
        Assert-GitChoice $Git
        Assert-RepoProgram
        Uninstall-RepoSet $Repo $Git
    }
    finally {
        Write-NewIssue
        [Console]::OutputEncoding = $PreviousOutputEncoding
    }
    if ($Issues.Count -gt 0) { exit 1 }
    return
}

$requestedClients = @(Get-RequestedClient $Clients)
$requestedParts = Resolve-PartName $Parts
$AllPartsAsked = 'all' -in @($Parts | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() })
if ($null -eq $requestedParts -and -not (Test-InteractiveConsole)) { throw "-Parts is required in a non-interactive run: $($AllParts -join ', '), app or all" }
$keepAll = [bool]$KeepApps
$keepNames = @($Keep | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($keepAll -and ($Tools -or $keepNames.Count -gt 0)) { throw '-KeepApps keeps every client program and toolkit item: leave out -Tools and -Keep' }
if ($keepAll -and $null -ne $requestedParts) { $requestedParts = @($requestedParts | Where-Object { $_ -in $SetupParts }) }
$writeRoots = @($SelectionPath, $ClientsFilePath, $BackupRoot)
$tempDirs = @()
foreach ($client in $KnownClients) {
    if (-not (Read-ClientManifest $client)) { continue }
    Select-Client $client
    $writeRoots += @(Get-ClientRoot $ClientManifest $ConfigDir | ForEach-Object { $_.dir })
    $tempDirs += Get-ClientTempDir $ClientManifest
}
Assert-ScratchHome -WriteRoots $writeRoots -TempDirs $tempDirs
Write-Output "uninstall $($requestedClients -join ', ')$(if ($DryRun) { ' (dry run)' })"
# The data folder of an install from before the rename moves to the current name first (a dry run reads it there).
Move-FormerSelectionFolder -DryRun:$DryRun
$SelectionPath = Join-Path $env:LOCALAPPDATA "$SelectionFolderName\selection.json"
$ClientsFilePath = Get-ClientsFilePath
$SharedFolder = Split-Path -Parent $ClientsFilePath

try {
    # read before anything goes: clients.json itself may go at the end of this run
    foreach ($client in @(Get-AvailableClient)) { Add-FormerSetupStep $client }
    # Every client is looked at: what stays decides which tools must stay, and the check covers them all.
    $plans = @(foreach ($client in @(Get-AvailableClient)) { Get-ClientInventory $client -WithBackups:($client -in $requestedClients) })
    $chosenPlans = @($plans | Where-Object { $_.client -in $requestedClients })
    # a console run without -Parts first offers to keep every program and tool
    $keepAll = Test-KeepAll $keepAll $requestedParts
    Select-ClientPart $chosenPlans $requestedParts
    $appItems = @(Get-AppPickItem $chosenPlans)
    # the programs -Keep names stay out of the chosen parts
    foreach ($item in @($appItems | Where-Object { $_.name -in $keepNames })) {
        [void]@($chosenPlans | Where-Object { $_.client -eq $item.client })[0].chosen.Remove($item.kind)
    }

    $toolkitWanted = if ($keepAll) { $false } elseif ($null -ne $requestedParts) { 'toolkit' -in $requestedParts } else { $true }
    if ($Tools -and -not $toolkitWanted) { throw '-Tools goes with the toolkit part: add toolkit to -Parts, or leave -Tools out' }
    $toolPlan = [ordered]@{ going = @(); refused = [ordered]@{} }
    $candidates = @()
    if ($toolkitWanted) {
        $toolkitDirs = @(foreach ($client in @(Get-AvailableClient)) { Expand-ToolkitTree $client (Join-Path $StagingDir "toolkit-$client") (Get-ConfigDirOverride (Read-ClientManifest $client)) })
        . (Join-Path $toolkitDirs[0] 'scripts\inventory.ps1')
        . (Join-Path $toolkitDirs[0] 'scripts\shared.ps1')
        # a window opened before mise or Node went onto the PATH cannot find them: take the saved PATH in first
        if ($env:AGENTS_INSTALL_TEST -ne '1') {
            Add-RegistryPathToSession
            $script:InstalledPackageCache = $null
        }
        $Inventory = Merge-Inventory @($toolkitDirs | ForEach-Object { Read-JsonFile (Join-Path $_ 'inventory.json') })
        foreach ($client in @(Get-AvailableClient)) { Select-Client $client; Invoke-ClientStep $client 'Add-ClientInventoryItem' }
        $candidates = Get-ToolkitCandidate
        foreach ($source in @(Get-UnknownToolSource)) { $Issues.Add("$source could not list its tools, so what needs mise or Node is not known and they stay: open a new terminal, then run uninstall.ps1 again") }
    }
    # a name is checked against every client's programs, also outside the chosen clients and parts; after the console's
    # "keep every program and tool" there is nothing left to check it against
    if ($keepNames.Count -gt 0 -and -not $keepAll) { Assert-KeepName $keepNames @(Get-AppPickItem $plans) $candidates -ToolkitLookedAt:$toolkitWanted }
    if ($toolkitWanted) {
        $picked = @()
        $ownedNames = @(Get-OwnedToolName)
        $toolTokens = @($Tools | ForEach-Object { $_ -split '[,\s]+' } | Where-Object { $_ })
        # with all parts, a kept program alone does not ask for the toolkit
        $keptToolNames = @($candidates | ForEach-Object { $_['name'] } | Where-Object { $_ -in $keepNames })
        $givenTools = @()
        if ($Tools) {
            $givenTools = @(Resolve-ToolName $candidates $Tools)
            if ('all' -in $toolTokens) {
                Write-NotOwnedTool $candidates $ownedNames
                $namedTools = @(Resolve-ToolName $candidates @($toolTokens | Where-Object { $_ -ne 'all' }))
                $givenTools = @($givenTools | Where-Object { $_ -in $ownedNames -or $_ -in $namedTools })
            }
            $givenTools = @($givenTools | Where-Object { $_ -notin $keepNames })
        }
        if ($null -eq $requestedParts -and -not $Tools) { Write-NotOwnedTool $candidates $ownedNames }
        if ($null -eq $requestedParts) { $picked = @(Add-PickedApp $chosenPlans @(Read-ItemPick $appItems $candidates $ownedNames $keepNames $givenTools)) }
        elseif ($Tools) { $picked = $givenTools }
        elseif ($keepNames.Count -gt 0 -and (-not $AllPartsAsked -or $keptToolNames.Count -gt 0)) {
            Write-NotOwnedTool $candidates $ownedNames
            $picked = @($candidates | ForEach-Object { $_['name'] } | Where-Object { $_ -in $ownedNames -and $_ -notin $keepNames })
        }
        elseif ($keepNames.Count -eq 0 -and (Test-InteractiveConsole)) { $picked = @(Read-ItemPick @() $candidates $ownedNames) }
        elseif ($AllPartsAsked) { Write-Output 'toolkit: left out (-Parts all without -Tools in a run that is not interactive: name the tools with -Tools, or the toolkit items to keep with -Keep)' }
        else { throw '-Parts toolkit needs -Tools <names>, -Tools all or -Keep <names> in a non-interactive run' }
        $toolPlan = Split-PickedTool $candidates $picked (Get-RemainingClient $plans)
    }

    Write-Output '--- plan'
    foreach ($plan in $chosenPlans) {
        foreach ($part in $plan.chosen) { Write-Output "$($plan.client): $($plan.present[$part])" }
    }
    foreach ($tool in $toolPlan.going) { Write-Output "toolkit: $($tool['name']) ($($tool['kind']))" }
    if ($keepAll) { Write-Output 'keeps: every client program, toolkit tool and Claude Code plugin (-KeepApps)' }
    if ($KeepMcpServers) { Write-Output "keeps: the repo's MCP servers in the client configs (-KeepMcpServers)" }
    if ($keepAll -or $keepNames.Count -gt 0 -or $null -eq $requestedParts) {
        foreach ($item in $appItems) {
            if ($item.kind -notin @($chosenPlans | Where-Object { $_.client -eq $item.client })[0].chosen) { Write-Output "keeps: $($item.name) ($($item.label))" }
        }
        $goingNames = @($toolPlan.going | ForEach-Object { $_['name'] })
        foreach ($candidate in $candidates) {
            if ($candidate['name'] -notin $goingNames -and -not $toolPlan.refused.Contains($candidate['name'])) { Write-Output "keeps: $($candidate['name'])" }
        }
    }
    foreach ($name in @($toolPlan.refused.Keys)) {
        $needText = $toolPlan.refused[$name]
        # a tool a set-up needs goes after that set-up does
        $removeFirst = if ($needText -match '^the set-up of ([a-z, ]+) \(') { "; remove that set-up first: uninstall.ps1 -Clients $($Matches[1] -replace ', ', ',') -Parts setup" } else { '' }
        Write-Output "stays: $name, needed by $needText$removeFirst"
    }
    $anything = @($chosenPlans | Where-Object { $_.chosen.Count -gt 0 }).Count -gt 0 -or $toolPlan.going.Count -gt 0
    if (-not $anything) { Write-Output 'nothing to remove' }
    elseif (-not (Test-GoAhead $requestedParts)) { Write-Output 'stopped: nothing was removed'; $anything = $false }

    if ($anything) {
        if (@($chosenPlans | Where-Object { 'setup' -in $_.chosen }).Count -gt 0) { $script:PcProfile = Get-PcProfile }
        $removedSetups = [System.Collections.Generic.List[string]]::new()
        foreach ($plan in $chosenPlans) {
            if ($plan.chosen.Count -eq 0) { continue }
            Select-Client $plan.client
            Write-Output "=== $($plan.client)$(if ($DryRun) { ' (dry run)' })"
            $running = @(Get-RunningApp $plan.apps)
            if ($running.Count -gt 0) {
                $Issues.Add("$($plan.client)`: $(Get-BusyReason $running), so nothing of it was removed: close every window and terminal of it, then run uninstall.ps1 again")
                $plan.chosen.Clear()
                Write-NewIssue
                continue
            }
            try {
                if ('setup' -in $plan.chosen) {
                    Uninstall-ClientSetup $plan.client $removedSetups
                    if ($plan.client -notin $removedSetups) { [void]$plan.chosen.Remove('setup') }
                }
                # looked up before the backups part moves them
                $rulesBackups = @(Find-RulesBackup)
                if ('backups' -in $plan.chosen) {
                    Write-Output '--- backups'
                    foreach ($root in (Get-ClientRoot $ClientManifest $ConfigDir)) {
                        $backupFiles = @(Find-BackupFile $root.dir)
                        Save-BackupCopy $backupFiles $root.dir (Join-Path $plan.client $root.prefix)
                        Move-PathToBin @($backupFiles | Where-Object { -not $BackupFailures.Contains($_) }) $root.dir 'backups'
                        Clear-EmptyFolder @($backupFiles | Where-Object { -not (Test-Path -LiteralPath $_) }) $root.dir
                    }
                }
                Add-RulesBackupStep $plan.client $rulesBackups -BackupsWent:('backups' -in $plan.chosen)
                if ('temp' -in $plan.chosen) {
                    Write-Output '--- temp folder'
                    Clear-TempFolder $plan.client
                }
            }
            catch { $Issues.Add("$($plan.client)`: uninstall stopped: $($_.Exception.Message)") }
            Write-NewIssue
        }
        # Plugins go while claude is still there; tools after the programs that may need them.
        $removedTools = [System.Collections.Generic.List[string]]::new()
        $plugins = @($toolPlan.going | Where-Object { $_['kind'] -eq 'plugin' })
        if ($plugins.Count -gt 0 -and (Test-PluginRemovalAllowed $plans)) {
            foreach ($tool in $plugins) { Invoke-ToolkitRemoval $tool $removedTools }
        }
        # while claude is still there; with -Parts setup alone the marketplaces stay, as the plugins do
        if ($toolkitWanted -and 'claude' -in $removedSetups) {
            Select-Client 'claude'
            Invoke-ClientStep 'claude' 'Clear-RepoMarketplace'
        }
        foreach ($plan in $chosenPlans) {
            foreach ($app in @($plan.apps | Where-Object { $_['kind'] -in $plan.chosen })) {
                $running = @(Get-RunningApp @($app))
                if ($running.Count -gt 0) { $Issues.Add("$($app['name'])`: $(Get-BusyReason $running) since the uninstall started, so it stayed: close it, then run uninstall.ps1 again"); continue }
                try { Uninstall-ClientApp $plan.client $app } catch { $Issues.Add("$($app['name'])`: uninstall stopped: $($_.Exception.Message)") }
            }
        }
        $remainingTools = @($toolPlan.going | Where-Object { $_['kind'] -ne 'plugin' })
        if ($remainingTools.Count -gt 0 -and -not $DryRun) {
            # what really stays now (a running client, a failed uninstall) decides again which tools may go
            $script:InstalledPackageCache = $null
            $actual = @(foreach ($client in @(Get-AvailableClient)) { Get-ClientInventory $client })
            $recheck = Split-PickedTool (Get-ToolkitCandidate) @($remainingTools | ForEach-Object { $_['name'] }) (Get-RemainingClient $actual)
            foreach ($name in @($recheck.refused.Keys)) { $Issues.Add("toolkit: $name stayed, needed by $($recheck.refused[$name])") }
            $remainingTools = @($recheck.going)
        }
        # dependents first: mise tools, modules and release zips, then winget packages (mise itself among them)
        $orderedTools = @($remainingTools | Where-Object { $_['kind'] -eq 'mise' }) + @($remainingTools | Where-Object { $_['kind'] -eq 'psmodule' }) + @($remainingTools | Where-Object { $_['kind'] -eq 'release-zip' }) + @($remainingTools | Where-Object { $_['kind'] -eq 'winget' })
        foreach ($tool in $orderedTools) { Invoke-ToolkitRemoval $tool $removedTools }
        Write-NewIssue
        $anySetupLeft = @($plans | Where-Object { $_.present.Contains('setup') -and $_.client -notin $removedSetups }).Count -gt 0
        $backupsChosen = @($chosenPlans | Where-Object { 'backups' -in $_.chosen }).Count -gt 0
        # before the shared state, whose record of installed tools goes with the last of them
        if ($removedTools.Count -gt 0) { Save-SelectionWithout @($removedTools) }
        $isLastToolRun = -not $anySetupLeft -and $removedTools.Count -gt 0
        if ($removedSetups.Count -gt 0 -or $backupsChosen -or $isLastToolRun) { Invoke-WithStateLock { Save-SharedState @($removedSetups) $anySetupLeft $backupsChosen } }
        if ($anySetupLeft -and $removedTools.Count -gt 0) {
            $stayingClients = @($plans | Where-Object { $_.present.Contains('setup') -and $_.client -notin $removedSetups } | ForEach-Object { $_.client })
            foreach ($client in $stayingClients) { Save-ClientSelectionWithout $client @($removedTools) }
            Write-NewIssue
        }
        Test-PcHealth $plans
    }
}
finally {
    if (Test-Path -LiteralPath $StagingDir) { Remove-Item -LiteralPath $StagingDir -Recurse -Force -ErrorAction SilentlyContinue }
    $stagingParent = Split-Path -Parent $StagingDir
    if ((Test-Path -LiteralPath $stagingParent) -and -not (Get-ChildItem -LiteralPath $stagingParent -Force)) { Remove-Item -LiteralPath $stagingParent -Force -ErrorAction SilentlyContinue }
    [Console]::OutputEncoding = $PreviousOutputEncoding
}

Write-NewIssue
if ($script:BackedUpCount -gt 0) {
    Write-Output "$(if ($DryRun) { 'would back up' } else { 'backed up' }) $($script:BackedUpCount) file(s) before the uninstall changed or removed them, to: $BackupRoot"
    Write-Output 'those copies can hold tokens and keys: delete that folder once you no longer need it'
}
Write-Output '--- steps only you can do'
$oldNodeStep = Get-OldNodeStep
if ($oldNodeStep) { $ManualSteps.Add($oldNodeStep) }
# a step a second config pass added again is printed once
foreach ($step in @($ManualSteps | Select-Object -Unique)) { Write-Output "- $step" }
# a dry run and a run that removed nothing have nothing to restart for and nothing in the Recycle Bin
if ($anything -and -not $DryRun) { Write-Output '- restart each client whose set-up or tools changed, so it loads what is left; removed files and folders are in the Recycle Bin; programs, tools and plugins that winget, npm, mise, PowerShell or Claude Code uninstalled are not, and come back only with a new install' }
if ($Issues.Count -gt 0) { exit 1 }
