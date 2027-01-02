# Shared installer functions, dot-sourced by install.ps1 and sync.ps1 (the caller's strict mode and error preference
# apply). Functions read the caller's script-scope state: $RepoDir, $DryRun, $Timestamp, $Counts, $Issues,
# $ManualSteps, and per client $ClientId, $ConfigDir, $ClientTree, $ClientManifest.
#
# Client interface (how install.ps1 drives a client; Copilot and Codex plug in the same way):
# - clients/<client>/manifest.json "install" block:
#     configDir   { env, envChild?, default }: $env:<env> (joined with envChild) when set, else default (~ = $HOME)
#     tempName    the client's own folder under %TEMP% (browser-profiles is created there)
#     mergedFiles top-level files of the rendered tree that are merged or stay in the repo, never copied
#     machineRule installed path of the generated machine file ("" = the client writes it itself)
#     roots       optional [{ prefix, configDir }]: installed paths under prefix go into another folder, prefix
#                 removed, with that folder's own repo-files.json (Codex: skills/ -> ~/.agents/skills)
# - clients/<client>/install.ps1 is dot-sourced inside Invoke-ClientStep for each step and may define any of:
#     Test-ClientOption       check this client's parameters before anything is written (throw to stop)
#     Add-ClientInventoryItem  add client-only inventory items before the selection (Claude: plugins.json extras)
#     Install-ClientApp       install or check the client program, after the toolkit
#     Merge-ClientConfig      merge the native config (settings.json, opencode.json) after the tree is copied
#     Complete-ClientInstall  after the PC files: secrets and tokens still missing, manual steps
#   A step reads the script-scope state above plus $Inventory (this client's own; $MergedInventory is every chosen
#   client's), $Selection, $PcProfile and $ClientOptions.

$OwnManifestName = 'repo-files.json'
# What the merges of the native configs took from the repo, by file name, so uninstall.ps1 takes out what was written
# then, not what the checkout holds by now. Kept in the config dir beside repo-files.json; the repo copy holds no secret.
$RepoRecordName = 'repo-config.json'
# True while install.ps1 installs a client into a config dir that holds no set-up yet: only then is what a native config
# holds the PC's own, and recorded as that.
$IsFirstInstall = $false
# The repo files (names under clients/<client>/files) a step of this client's install did not apply.
$UnappliedRepoFiles = [System.Collections.Generic.List[string]]::new()
# What the last tree copy installed, for Move-RetiredTreeFile.
$TreeCopy = $null
# install.ps1's record of the PC's last choice; $null until it has read it.
$previousSelection = $null
# A replaced value under such a name is not written into the record.
$SecretNamePattern = '(?i)token|secret|key|password|credential|auth'
$RenderedMarkerName = '.rendered'
$ToolkitFolder = 'skills\fresh-pc-setup'
$ForwardToken = '<CFG>'
$BackslashToken = '<CFGW>'
# This PC's home dir (sync.ps1 writes them for clients that opt in, where the config holds paths under the home dir).
$HomeForwardToken = '<HOME>'
$HomeBackslashToken = '<HOMEW>'
# ... and the same two folders with doubled backslashes (C:\\Users\\me) and as Git Bash writes them (/c/Users/me).
$DoubledToken = '<CFGWW>'
$BashToken = '<CFGB>'
$HomeDoubledToken = '<HOMEWW>'
$HomeBashToken = '<HOMEB>'
$PhraseMarkerStart = '{{agents:'
$PhraseMarkerPattern = '\{\{agents:([a-z0-9]+(?:-[a-z0-9]+)*)\}\}'
# render.mjs allows the same nesting depth for slot values that hold markers of their own.
$MaximumPhraseNesting = 4
# Load limits derived from this PC: one CPU-heavy job per 3 hardware threads and at most one per 4 GB of RAM
# (6 threads, 32 GB -> 2), two subagents per heavy slot, and a free-RAM floor of one eighth of the RAM (32 GB -> 4 GB), never below 2 GB.
$ThreadsPerHeavySlot = 3
$RamPerHeavySlot = 4
$SubagentsPerHeavySlot = 2
$RamPerFreeRamFloor = 8
$MinimumFreeRamFloorGb = 2
$AntivirusStateEnabled = 1
$DefenderName = 'Windows Defender'
$UnknownValue = 'unknown'
# The real user config dirs: with AGENTS_INSTALL_TEST=1 no write may land in them, nor in one a variable of the user
# names (Get-RealConfigDir; tests hand over the variables of their own process in AGENTS_TEST_REAL_CONFIG_DIRS, a ';' list).
$RealConfigDirNames = @('.claude', '.config\opencode', '.copilot', '.codex', '.agents')
$RealConfigDirsVariable = 'AGENTS_TEST_REAL_CONFIG_DIRS'
# A menu number: ASCII digits, few enough for [int]; anything else in an answer is read as a name.
$MenuNumberPattern = '^[0-9]{1,4}$'
$SelectionFolderName = 'TailorAgents'
# The data folder's name before the repo was renamed from OptimizeAgentsForPc (2026-12-20); Move-FormerSelectionFolder.
$FormerSelectionFolderName = 'OptimizeAgentsForPc'
# Next to selection.json: every installed client's folders, which the guards of the others read (core/hooks/cc/foreign.js).
$ClientsFileName = 'clients.json'
# Next to selection.json: the SHA-256 of each repo client file as this PC last installed or synced it (sync.ps1).
$SyncStateFileName = 'sync-state.json'
$PluginRecordPrefix = 'claude-plugin:'
# Plugin ids that belong to one PC or come with Claude Code: not listed, offered or installed.
$PluginIdsNotPortable = '@synced$|@inline$|@skills-dir$|@builtin$'
# Claude plugins Codex and Copilot are not offered: covered otherwise (MCP servers, skill skill-authoring) or for
# building Claude Code plugins only.
$ClaudeOnlyPluginNames = @('github', 'microsoft-docs', 'playwright', 'skill-creator', 'plugin-dev')
# The oldest Node the scripts and hooks work with: older ones leave locks and folders behind, without an error, below a
# path with a non-ASCII letter, and read the pause between two tries of a removal wrong.
$MinimumNodeVersion = [version]'24.21.0'
# How long a run waits while another one changes the shared files of that folder (Invoke-WithStateLock).
$StateLockWaitSeconds = 60
$FileReadTries = 5
$FileReadWaitMilliseconds = 200

if (-not ('TailorAgents.NativeMethod' -as [type])) {
    Add-Type -Namespace TailorAgents -Name NativeMethod -MemberDefinition @'
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
public static extern uint GetLongPathNameW(string shortPath, System.Text.StringBuilder longPath, uint bufferLength);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
public static extern int GetCurrentPackageFullName(ref uint length, System.Text.StringBuilder name);
'@
}

# kernel32 answer of GetCurrentPackageFullName for a process that has no package identity.
$AppModelErrorNoPackage = 15700
# Tests: with AGENTS_INSTALL_TEST=1 this variable set to 1 makes Test-PackagedProcess answer $true.
$PackagedTestVariable = 'AGENTS_INSTALL_TEST_PACKAGED'

# kernel32 answer when the name buffer is too small; the length then holds the size needed.
$AppModelErrorInsufficientBuffer = 122
# The Microsoft Store PowerShell (and its preview) has package identity, but its manifest turns off file system and
# registry write virtualization (desktop6:FileSystemWriteVirtualization disabled), so its writes reach the real folders.
$UnvirtualizedPackagePattern = '^Microsoft\.PowerShell(Preview)?_[^_]+_[^_]+_[^_]*_8wekyb3d8bbwe$'

# This process's package full name; empty without package identity, '<error N>' when Windows gives no name.
function Get-CurrentPackageName {
    $length = [uint32]0
    $result = [TailorAgents.NativeMethod]::GetCurrentPackageFullName([ref]$length, $null)
    if ($result -eq $AppModelErrorNoPackage) { return '' }
    if ($result -ne $AppModelErrorInsufficientBuffer) { return "<error $result>" }
    $name = [Text.StringBuilder]::new([int]$length)
    $result = [TailorAgents.NativeMethod]::GetCurrentPackageFullName([ref]$length, $name)
    if ($result -ne 0) { return "<error $result>" }
    return $name.ToString()
}

# True for a package whose writes Windows redirects into the package's private copy: every package except the
# Microsoft Store PowerShell.
function Test-VirtualizedPackageName([string]$PackageName) {
    if (-not $PackageName) { return $false }
    return $PackageName -notmatch $UnvirtualizedPackagePattern
}

# True inside an MSIX/packaged app (the Claude desktop app): Windows redirects its %LOCALAPPDATA% writes into the
# package's private copy, so an install from there would not reach the real folders.
function Test-PackagedProcess {
    if ($env:AGENTS_INSTALL_TEST -eq '1' -and [Environment]::GetEnvironmentVariable($PackagedTestVariable) -eq '1') { return $true }
    return Test-VirtualizedPackageName (Get-CurrentPackageName)
}

# The path with 8.3 short names (C:\Users\LONGSE~1) spelled out; the path itself when it does not exist.
function Get-LongPath([string]$Path) {
    $buffer = [Text.StringBuilder]::new(32768)
    $length = [TailorAgents.NativeMethod]::GetLongPathNameW($Path, $buffer, [uint32]$buffer.Capacity)
    if ($length -eq 0 -or $length -gt $buffer.Capacity) { return $Path }
    return $buffer.ToString()
}

# Written to a temp file next to the target and moved over it, so an interrupted write never leaves half a file. A
# symlinked config is written at the file the link names (the temp file next to that file), and a hard-linked one in
# place, so the link to the person's own copy (dotfiles) stays.
function Write-Utf8LfFile([string]$Path, [string]$Text) {
    Write-RawFile $Path ([Text.UTF8Encoding]::new($false).GetBytes(($Text -replace "`r`n", "`n")))
}

# The same write for bytes taken as they are (a tree file, a text whose line ends stay).
function Write-RawFile([string]$Path, [byte[]]$Bytes) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $Path) | Out-Null
    $existing = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    $realPath = $Path
    if ($existing -and $existing.LinkType -eq 'SymbolicLink' -and $existing.ResolvedTarget) { $realPath = $existing.ResolvedTarget }
    # a read-only target takes neither a write nor a move onto it
    $target = Get-Item -LiteralPath $realPath -Force -ErrorAction SilentlyContinue
    if ($target -and $target.IsReadOnly) { $target.IsReadOnly = $false }
    if ($existing -and $existing.LinkType -eq 'HardLink') {
        [IO.File]::WriteAllBytes($Path, $Bytes)
        return
    }
    $temporaryPath = "$realPath.tmp-$PID"
    try {
        [IO.File]::WriteAllBytes($temporaryPath, $Bytes)
        Move-OverFile $temporaryPath $realPath
    }
    finally {
        Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue
    }
}

# A target another program holds for a moment (antivirus) is tried again; the last error goes out.
function Move-OverFile([string]$SourcePath, [string]$TargetPath) {
    for ($try = 1; ; $try++) {
        try {
            [IO.File]::Move($SourcePath, $TargetPath, $true)
            return
        }
        catch [IO.IOException], [UnauthorizedAccessException] {
            if ($try -ge $FileReadTries) { throw }
            Start-Sleep -Milliseconds $FileReadWaitMilliseconds
        }
    }
}

# Backs a file up next to itself as <file>.bak-<timestamp>. Older backups of it that an earlier run made are removed so
# repeated installs do not pile up copies: all of them, or with -OwnHash only those that hold a text this installer
# wrote (a backup that differs holds this PC's own edit and stays). -KeepOldest keeps the oldest one too: for a merged
# config it holds the PC's settings from before the first install. $HoldsEdit (gets a backup's path) keeps the ones it
# answers true for.
function Backup-File([string]$Path, [string[]]$OwnHash = @(), [switch]$KeepOwnEdit, [switch]$KeepOldest, [scriptblock]$HoldsEdit = $null) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    if ($DryRun) { return }
    # one stamp per run: a second write of the file (two clients sharing its folder) keeps the first copy
    $backupPath = "$Path.bak-$Timestamp"
    if (-not (Test-Path -LiteralPath $backupPath)) { Copy-Item -LiteralPath $Path -Destination $backupPath -Force }
    Clear-OlderBackup $Path -OwnHash $OwnHash -KeepOwnEdit:$KeepOwnEdit -KeepOldest:$KeepOldest -HoldsEdit $HoldsEdit
}

function Clear-OlderBackup([string]$Path, [string[]]$OwnHash = @(), [switch]$KeepOwnEdit, [switch]$KeepOldest, [scriptblock]$HoldsEdit = $null) {
    $newestName = "$(Split-Path -Leaf $Path).bak-$Timestamp"
    $backupPattern = '^' + [regex]::Escape((Split-Path -Leaf $Path)) + '\.bak-\d{8}-\d{6}-\d{3}-\d+$'
    # by name, which the timestamp orders: the first is the oldest
    $olderBackups = @(Get-ChildItem -LiteralPath (Split-Path -Parent $Path) -File -Force | Where-Object { $_.Name -match $backupPattern -and $_.Name -ne $newestName } | Sort-Object Name)
    if ($KeepOldest) { $olderBackups = @($olderBackups | Select-Object -Skip 1) }
    foreach ($backup in $olderBackups) {
        if ($KeepOwnEdit -and (Get-FileHash -LiteralPath $backup.FullName -Algorithm SHA256).Hash -notin $OwnHash) { continue }
        if ($HoldsEdit -and (& $HoldsEdit $backup.FullName)) { continue }
        Remove-Item -LiteralPath $backup.FullName -Force -ErrorAction SilentlyContinue
    }
}

function Read-JsonFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return $null }
    return ConvertFrom-JsonText (Get-Content -LiteralPath $Path -Raw)
}

# The text of a file, '' when there is none. One that another program holds for a moment (antivirus, backup) is tried
# again; the last error goes out with the path, so an unreadable file is never taken for an empty or a broken one.
function Read-TextFile([string]$Path) {
    for ($try = 1; ; $try++) {
        if (-not (Test-Path -LiteralPath $Path)) { return '' }
        try { return "$(Get-Content -LiteralPath $Path -Raw -ErrorAction Stop)" }
        catch [IO.IOException] {
            if ($try -ge $FileReadTries) { throw "$Path could not be read and was left as it is ($($_.Exception.Message))" }
            Start-Sleep -Milliseconds $FileReadWaitMilliseconds
        }
    }
}

# Read-JsonFile for a file this installer wrote: one that does not parse (an interrupted write) is reported with its
# path, set aside as <file>.broken-<timestamp> (not in a dry run) and read as absent, so the run goes on. One that
# cannot be read stops the step instead (Read-TextFile): its records are still good.
function Read-OwnJsonFile([string]$Path) {
    $text = Read-TextFile $Path
    try { return ConvertFrom-JsonText $text }
    catch {
        $brokenPath = "$Path.broken-$Timestamp"
        $lostText = if ((Split-Path -Leaf $Path) -eq $OwnManifestName) { '; files the repo dropped before this run are no longer known, so a leftover one stays until you delete it' } else { '' }
        $Issues.Add("$Path is not valid JSON ($($_.Exception.Message)); it $(if ($DryRun) { 'would be' } else { 'was' }) set aside as $brokenPath and written anew$lostText")
        if (-not $DryRun) { Move-Item -LiteralPath $Path -Destination $brokenPath -Force }
        return $null
    }
}

# JSON text as ConvertFrom-Json -AsHashtable reads it (case-sensitive ordered hashtables, object[] lists, Int64, Double,
# BigInteger), except that a date-like string stays the same string: ConvertFrom-Json turns it into a DateTime, which a
# rewrite gives back in this PC's time zone (its -DateKind String needs PowerShell 7.5; this repo supports 7.4).
# Comments and trailing commas are read as ConvertFrom-Json reads them; -Strict refuses them (a file that will be
# rewritten would lose its comments). Text only ConvertFrom-Json reads (single quotes) falls back to it. Empty text
# gives $null.
function ConvertFrom-JsonText([string]$Text, [switch]$Strict) {
    if (-not "$Text".Trim()) { return $null }
    $options = [System.Text.Json.JsonDocumentOptions]::new()
    if (-not $Strict) {
        $options.CommentHandling = [System.Text.Json.JsonCommentHandling]::Skip
        $options.AllowTrailingCommas = $true
    }
    try { $document = [System.Text.Json.JsonDocument]::Parse($Text, $options) }
    catch {
        if ($Strict) { throw }
        return $Text | ConvertFrom-Json -AsHashtable -Depth 50
    }
    try { return ConvertFrom-JsonElement $document.RootElement }
    finally { $document.Dispose() }
}

function ConvertFrom-JsonElement([System.Text.Json.JsonElement]$Element) {
    switch ($Element.ValueKind) {
        'Object' {
            $map = [System.Management.Automation.OrderedHashtable]::new()
            foreach ($property in $Element.EnumerateObject()) { $map[$property.Name] = ConvertFrom-JsonElement $property.Value }
            return $map
        }
        # the comma keeps a list a list (also one of one item or none)
        'Array' { return , [object[]]@(foreach ($item in $Element.EnumerateArray()) { , (ConvertFrom-JsonElement $item) }) }
        'String' { return $Element.GetString() }
        'Number' { return ConvertFrom-JsonNumber $Element.GetRawText() }
        'True' { return $true }
        'False' { return $false }
        default { return $null }
    }
}

function ConvertFrom-JsonNumber([string]$RawText) {
    $integer = [long]0
    if ($RawText -notmatch '[.eE]' -and [long]::TryParse($RawText, [System.Globalization.NumberStyles]::AllowLeadingSign, [cultureinfo]::InvariantCulture, [ref]$integer)) { return $integer }
    if ($RawText -notmatch '[.eE]') { return [System.Numerics.BigInteger]::Parse($RawText, [cultureinfo]::InvariantCulture) }
    return [double]::Parse($RawText, [cultureinfo]::InvariantCulture)
}

# One line per change: "created: x" in a real run, "would create: x" in a dry run (which writes nothing).
function Write-Change([string]$State, [string]$Label) {
    if (-not $DryRun) { Write-Output "$State`: $Label"; return }
    $dryRunText = switch ($State) {
        'created' { 'would create' }
        'replaced' { 'would replace (live file differs)' }
        'merged' { 'would merge (live file differs)' }
        'removed' { 'would remove' }
        'reduced' { 'would take the repo''s part out of' }
        default { "would be $State" }
    }
    Write-Output "$dryRunText`: $Label"
}

function Test-InteractiveConsole {
    if ([Console]::IsInputRedirected) { return $false }
    return -not ([Environment]::GetCommandLineArgs() | Where-Object { $_ -match '^-noni' })
}

# y or n (empty = n), asked again until it is one of them.
function Read-YesNo([string]$Question) {
    for (;;) {
        $answer = (Read-Host -Prompt "$Question [y/N]").Trim().ToLowerInvariant()
        if ($answer -in @('', 'n', 'no')) { return $false }
        if ($answer -in @('y', 'yes')) { return $true }
    }
}

function Get-FullPath([string]$Path) {
    return [IO.Path]::GetFullPath($Path).TrimEnd('\', '/')
}

# A folder given as a parameter, as a full path: a relative one from the folder of the prompt (after Set-Location .NET
# still resolves from the folder the process started in). An empty one (an unset variable) is refused: it would mean the
# folder of the prompt.
function Resolve-ParameterPath([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path)) { throw 'an empty folder was given for -RepoDir, -ConfigDir or -TreeDir: name a folder or leave the parameter out' }
    return Get-FullPath $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
}

function Test-PathInside([string]$Path, [string]$Root) {
    $fullPath = Get-FullPath $Path
    $fullRoot = Get-FullPath $Root
    return $fullPath -ieq $fullRoot -or $fullPath.StartsWith("$fullRoot\", [StringComparison]::OrdinalIgnoreCase)
}

# --- clients

function Read-ClientManifest([string]$Client) {
    $manifestPath = Join-Path $RepoDir "clients\$Client\manifest.json"
    $manifest = Read-JsonFile $manifestPath
    if (-not $manifest -or -not $manifest.Contains('install')) { return $null }
    return $manifest
}

# A config dir spec of a manifest: $env:<env> (plus envChild) when set, else the default with ~ as $HOME.
function Resolve-ConfigDirSpec($Spec) {
    $envName = if ($Spec.Contains('env')) { $Spec['env'] } else { '' }
    $envValue = if ($envName) { [Environment]::GetEnvironmentVariable($envName) } else { '' }
    if ($envValue) {
        $directory = if ($Spec.Contains('envChild')) { Join-Path $envValue $Spec['envChild'] } else { $envValue }
        return Get-FullPath $directory
    }
    # A literal replacement: -replace would read a '$' in $HOME as a group reference.
    $defaultDir = $Spec['default']
    if ($defaultDir.StartsWith('~')) { $defaultDir = $HOME + $defaultDir.Substring(1) }
    return Get-FullPath $defaultDir
}

function Get-ClientConfigDir($Manifest) {
    return Resolve-ConfigDirSpec $Manifest['install']['configDir']
}

# The config dir when its environment variable sets it (the render's --config-dir), else ''.
function Get-ConfigDirOverride($Manifest) {
    $spec = $Manifest['install']['configDir']
    $envName = if ($spec.Contains('env')) { $spec['env'] } else { '' }
    if (-not $envName -or -not [Environment]::GetEnvironmentVariable($envName)) { return '' }
    return Get-ClientConfigDir $Manifest
}

# The folders a client's tree is installed into: the config dir, plus any extra roots its manifest names.
function Get-ClientRoot($Manifest, [string]$MainConfigDir) {
    $roots = [System.Collections.Generic.List[object]]::new()
    $install = $Manifest['install']
    foreach ($root in @($(if ($install.Contains('roots')) { $install['roots'] }))) {
        $roots.Add([ordered]@{ prefix = $root['prefix'].Replace('/', '\'); dir = Resolve-ConfigDirSpec $root['configDir'] })
    }
    $roots.Add([ordered]@{ prefix = ''; dir = $MainConfigDir })
    return , $roots
}

# The folder a path really is: every link on the way (the folder itself or a parent) followed.
function Get-RealFolderPath([string]$Path) {
    $folder = [IO.DirectoryInfo]::new([IO.Path]::GetFullPath($Path))
    if (-not $folder.Parent) { return $folder.FullName }
    $candidate = Join-Path (Get-RealFolderPath $folder.Parent.FullName) $folder.Name
    $item = Get-Item -LiteralPath $candidate -Force -ErrorAction SilentlyContinue
    if ($item -and $item.LinkType -in @('Junction', 'SymbolicLink') -and $item.ResolvedTarget) { return Get-RealFolderPath $item.ResolvedTarget }
    return (Get-LongPath $candidate).TrimEnd('\')
}

# Two clients that install into one folder (a junction, or two config-dir variables with one value) would overwrite each
# other's files, so the run is refused. Each client's install folders count, and what a linked folder in them names;
# only different clients are compared, so a config dir that is itself a link stays allowed.
function Assert-SeparateClientFolder([string[]]$Clients) {
    $ownerByFolder = @{}
    foreach ($client in $Clients) {
        Select-Client $client
        foreach ($root in (Get-ClientRoot $ClientManifest $ConfigDir)) {
            $linked = @(Get-ChildItem -LiteralPath $root.dir -Directory -Force -ErrorAction SilentlyContinue | Where-Object { $_.LinkType -in @('Junction', 'SymbolicLink') })
            foreach ($folder in @($root.dir) + @($linked | ForEach-Object { $_.FullName })) {
                $realFolder = Get-RealFolderPath $folder
                if ($ownerByFolder.ContainsKey($realFolder) -and $ownerByFolder[$realFolder] -ne $client) {
                    throw "$($ownerByFolder[$realFolder]) and $client would install into the same folder ($realFolder) and overwrite each other: give each its own folder (remove the link or change the variable), or install only one of them"
                }
                $ownerByFolder[$realFolder] = $client
            }
        }
    }
}

# %TEMP%\<tempName>, as the rendered trees name it (GetTempPath() would prefer TMP).
function Get-ClientTempDir($Manifest) {
    return Join-Path $env:TEMP $Manifest['install']['tempName']
}

# Moves %LOCALAPPDATA%\OptimizeAgentsForPc (selection.json, clients.json, sync-state.json) to %LOCALAPPDATA%\TailorAgents
# once, before install.ps1, uninstall.ps1 or sync.ps1 read them. A dry run moves nothing and reads the former folder.
# With both present the current one is used and the former stays, with a line saying so.
function Move-FormerSelectionFolder([switch]$DryRun) {
    $former = Join-Path $env:LOCALAPPDATA $FormerSelectionFolderName
    if (-not (Test-Path -LiteralPath $former -PathType Container)) { return }
    $current = Join-Path $env:LOCALAPPDATA $SelectionFolderName
    if (Test-Path -LiteralPath $current) {
        Write-Output "kept: $former (its files are from before the rename; $current is used, so delete the former folder)"
        return
    }
    if ($DryRun) {
        Write-Output "would move: $former -> $current"
        $script:SelectionFolderName = $FormerSelectionFolderName
        return
    }
    Move-Item -LiteralPath $former -Destination $current
    Write-Output "moved: $former -> $current"
}

# %LOCALAPPDATA%\TailorAgents\clients.json, which only the installer writes.
function Get-ClientsFilePath {
    return Join-Path $env:LOCALAPPDATA "$SelectionFolderName\$ClientsFileName"
}

# %LOCALAPPDATA%\TailorAgents\sync-state.json, which install.ps1 and sync.ps1 write: for each repo file under
# clients/<client>/files, the SHA-256 of its text as this PC last installed or synced it, so sync.ps1 can tell a repo
# file changed since (a pull install.ps1 has not applied) from one this PC's own sync wrote. Kept on the PC, never in
# the repo: a record committed with the files would always match them after a pull.
function Get-SyncStatePath {
    return Join-Path $env:LOCALAPPDATA "$SelectionFolderName\$SyncStateFileName"
}

# The record's key of a repo file: its full path in lower case (Windows paths ignore case).
function Get-SyncStateKey([string]$Path) {
    return [IO.Path]::GetFullPath($Path).ToLowerInvariant()
}

# The SHA-256 of a text with LF line endings (a checkout may have turned them into CRLF).
function Get-TextHash([string]$Text) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($Text -replace "`r`n", "`n"))
    return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

# Runs one read-change-write of the files all clients share in %LOCALAPPDATA%\TailorAgents (selection.json, clients.json,
# sync-state.json) while no other install, uninstall or sync run is in one, so two runs do not lose each other's entries.
# Held for that step only: a second client's install does not wait for the first one's downloads. The name comes from the
# data folder, so the scratch homes of the tests do not wait for each other.
function Invoke-WithStateLock([scriptblock]$StateChange) {
    $stateFolder = Get-FullPath (Join-Path $env:LOCALAPPDATA $SelectionFolderName)
    $stateMutex = [Threading.Mutex]::new($false, "Local\TailorAgents-state-$((Get-TextHash $stateFolder.ToLowerInvariant()).Substring(0, 16))")
    $stateLockHeld = $false
    try {
        try { $stateLockHeld = $stateMutex.WaitOne([TimeSpan]::FromSeconds($StateLockWaitSeconds)) }
        # its owner ended without giving it back: it is this run's now
        catch [Threading.AbandonedMutexException] { $stateLockHeld = $true }
        if (-not $stateLockHeld) { throw "another install.ps1, uninstall.ps1 or sync.ps1 run has been changing the files in $stateFolder for $StateLockWaitSeconds s; run this again once it has ended" }
        & $StateChange
    }
    finally {
        if ($stateLockHeld) { $stateMutex.ReleaseMutex() }
        $stateMutex.Dispose()
    }
}

# The recorded hashes by key; empty when there is no record. One that does not parse, or that cannot be read, is empty
# with a warning (sync then falls back to file times); with -ForUpdate an unreadable one throws, because the write after
# it would drop the records of every other file.
function Read-SyncState([switch]$ForUpdate) {
    $statePath = Get-SyncStatePath
    try { $text = Read-TextFile $statePath }
    catch {
        if ($ForUpdate) { throw }
        Write-Warning "$($_.Exception.Message); without its records file times decide which side changed"
        return [ordered]@{}
    }
    if (-not $text.Trim()) { return [ordered]@{} }
    $document = try { ConvertFrom-JsonText $text } catch { $null }
    if ($document -is [System.Collections.IDictionary]) { return $document }
    Write-Warning "$statePath holds no valid JSON record$(if ($ForUpdate) { ' and is written anew' }): for the files it named, file times decide which side changed until their client is installed or synced again"
    return [ordered]@{}
}

# Records repo files as this PC now has them ($Texts: path -> text); other files' records stay.
function Save-SyncState([System.Collections.IDictionary]$Texts) {
    $hashes = [ordered]@{}
    foreach ($path in @($Texts.Keys)) { $hashes[(Get-SyncStateKey $path)] = Get-TextHash $Texts[$path] }
    Invoke-WithStateLock {
        $state = Read-SyncState -ForUpdate
        foreach ($key in @($hashes.Keys)) { $state[$key] = $hashes[$key] }
        Write-Utf8LfFile (Get-SyncStatePath) (($state | ConvertTo-Json -Depth 3) + "`n")
    }
}

# sync-state.json also records each user plugin this PC has had installed (install.ps1 or sync.ps1 saw it): sync.ps1
# drops a repo plugin this PC chose only with that record.
function Save-PluginRecord([string[]]$PluginIds, [string]$Prefix = $PluginRecordPrefix) {
    if (-not $PluginIds) { return }
    Invoke-WithStateLock {
        $state = Read-SyncState -ForUpdate
        $newIds = @($PluginIds | Where-Object { -not $state.Contains("$Prefix$_") })
        if ($newIds.Count -eq 0) { return }
        foreach ($pluginId in $newIds) { $state["$Prefix$pluginId"] = 'installed' }
        Write-Utf8LfFile (Get-SyncStatePath) (($state | ConvertTo-Json -Depth 3) + "`n")
    }
}

function Test-PluginRecord([string]$PluginId) {
    return (Read-SyncState).Contains("$PluginRecordPrefix$PluginId")
}

# The step to update the node on PATH when it is older than $MinimumNodeVersion; '' when it is new enough, when there is
# none or when it names no version (a run that needs node reports those where they fail). Node is never replaced here.
function Get-OldNodeStep {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return '' }
    $PSNativeCommandUseErrorActionPreference = $false
    $versionText = "$(& node --version 2>$null)"
    if ($versionText -notmatch '^v(\d+\.\d+\.\d+)') { return '' }
    $found = $Matches[1]
    if ([version]$found -ge $MinimumNodeVersion) { return '' }
    return "update Node.js $found to $MinimumNodeVersion or later with the tool that installed it (e.g. ``mise use -g node@lts`` or ``winget upgrade OpenJS.NodeJS.LTS``): with an older one, locks and temp folders can stay behind without an error"
}

# A client.json ownedPaths entry (~/<path>, <temp>/<path>, $NAME[/<path>]) as an absolute path; '' for an unset variable.
function Resolve-OwnedPath([string]$Entry) {
    if ($Entry -match '^~/(.+)$') { return Get-FullPath (Join-Path $HOME $Matches[1]) }
    if ($Entry -match '^<temp>/(.+)$') { return Get-FullPath (Join-Path $env:TEMP $Matches[1]) }
    if ($Entry -match '^\$([A-Za-z_][A-Za-z0-9_]*)(?:/(.+))?$') {
        $value = [Environment]::GetEnvironmentVariable($Matches[1])
        if (-not $value) { return '' }
        $folder = if ($Matches[2]) { Join-Path $value $Matches[2] } else { $value }
        return Get-FullPath $folder
    }
    return ''
}

# One client's entry of clients.json: its config dir, the other roots its tree goes to, its temp folder and its
# client.json ownedPaths, all as absolute paths.
function Get-ClientFolder([string]$Client, $Manifest, [string]$MainConfigDir) {
    $clientFile = Read-JsonFile (Join-Path $RepoDir "clients\$Client\files\hooks\cc\client.json")
    $ownedEntries = @(if ($clientFile -and $clientFile.Contains('ownedPaths')) { $clientFile['ownedPaths'] })
    $roots = [System.Collections.Generic.List[string]]::new()
    foreach ($root in (Get-ClientRoot $Manifest $MainConfigDir)) { if ($root['prefix']) { $roots.Add($root['dir']) } }
    return [ordered]@{
        configDir  = $MainConfigDir
        roots      = @($roots)
        tempDir    = Get-ClientTempDir $Manifest
        ownedPaths = @($ownedEntries | ForEach-Object { Resolve-OwnedPath $_ } | Where-Object { $_ })
    }
}

# The folders a client's clients.json entry names that this run does not install into but that still hold a set-up (a
# repo-files.json): its config-dir variable had another value when that one was installed.
function Get-FormerSetupFolder($Record, $Entry) {
    if ($Record -isnot [System.Collections.IDictionary]) { return @() }
    $current = @(@($Entry['configDir']) + @($Entry['roots']) | ForEach-Object { Get-FullPath $_ })
    $recorded = @(@($Record['configDir']) + @($Record['roots']) | Where-Object { $_ -is [string] -and [IO.Path]::IsPathFullyQualified($_) })
    return @($recorded | ForEach-Object { Get-FullPath $_ } | Select-Object -Unique | Where-Object { $_ -notin $current -and (Test-Path -LiteralPath (Join-Path $_ $OwnManifestName)) })
}

# The step that names such a folder, the folder this run works on, and how to remove the other set-up.
function Get-FormerSetupStep([string]$Client, $Manifest, [string]$FormerFolder, [string]$MainConfigDir) {
    $spec = $Manifest['install']['configDir']
    $variableValue = if ($spec.Contains('envChild')) { Split-Path -Parent $FormerFolder } else { $FormerFolder }
    return "$Client`: a set-up is still in $FormerFolder (installed while $($spec['env']) named that folder); this run works on $MainConfigDir. It stays there; to remove it, run uninstall.ps1 -Clients $Client -Parts setup with $($spec['env']) set to $variableValue"
}

# A variable as the user and the machine environment store it, its %NAME% parts not filled in.
function Get-StoredVariable([string]$Name) {
    foreach ($key in @('HKCU:\Environment', 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment')) {
        $value = (Get-Item -LiteralPath $key).GetValue($Name, '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        if ($value) { "$value" }
    }
}

# Fills in the %NAME% parts of a stored variable. Those a test run points at its scratch home get the real folder.
function Expand-StoredVariable([string]$Value, [string]$RealProfile) {
    $realFolders = @{
        USERPROFILE = $RealProfile; HOME = $RealProfile
        APPDATA = Join-Path $RealProfile 'AppData\Roaming'; LOCALAPPDATA = Join-Path $RealProfile 'AppData\Local'
    }
    foreach ($name in $realFolders.Keys) { $Value = $Value.Replace("%$name%", $realFolders[$name], [StringComparison]::OrdinalIgnoreCase) }
    return [Environment]::ExpandEnvironmentVariables($Value)
}

# The real user's config folders: the default ones below the profile, and for each client the folder its variable names in
# the user or machine environment or in the test runner's own ($RealConfigDirsVariable).
function Get-RealConfigDir([string]$RealProfile) {
    $folders = [System.Collections.Generic.List[string]]::new()
    foreach ($name in $RealConfigDirNames) { $folders.Add((Join-Path $RealProfile $name)) }
    foreach ($manifestFile in @(Get-ChildItem -Path (Join-Path $RepoDir 'clients\*\manifest.json') -File)) {
        $manifest = Read-JsonFile $manifestFile.FullName
        if (-not $manifest.Contains('install')) { continue }
        $spec = $manifest['install']['configDir']
        if (-not $spec.Contains('env')) { continue }
        foreach ($stored in @(Get-StoredVariable $spec['env'])) {
            $value = Expand-StoredVariable $stored $RealProfile
            $folders.Add($(if ($spec.Contains('envChild')) { Join-Path $value $spec['envChild'] } else { $value }))
        }
    }
    foreach ($folder in @("$([Environment]::GetEnvironmentVariable($RealConfigDirsVariable))" -split ';' | Where-Object { $_ })) { $folders.Add($folder) }
    return @($folders)
}

# With AGENTS_INSTALL_TEST=1 (set by every test), a run whose home, app-data or temp folder, or any folder it writes,
# is the real user's is refused before anything is written. The real profile comes from Windows, not from the
# environment the test overrides.
function Assert-ScratchHome([string[]]$WriteRoots, [string[]]$TempDirs) {
    if ($env:AGENTS_INSTALL_TEST -ne '1') { return }
    $realProfile = [Environment]::GetFolderPath('UserProfile')
    $realLocalAppData = Join-Path $realProfile 'AppData\Local'
    $realTemp = Join-Path $realLocalAppData 'Temp'
    $problems = [System.Collections.Generic.List[string]]::new()
    foreach ($pair in @(@('HOME', $HOME), @('USERPROFILE', $env:USERPROFILE), @('LOCALAPPDATA', $env:LOCALAPPDATA),
            @('TEMP', $env:TEMP), @('TMP', $env:TMP))) {
        if (-not $pair[1]) { $problems.Add("$($pair[0]) is not set"); continue }
        foreach ($real in @($realProfile, $realLocalAppData, $realTemp)) {
            if ((Get-FullPath $pair[1]) -ieq (Get-FullPath $real)) { $problems.Add("$($pair[0]) is the real $real") }
        }
    }
    $forbidden = @(Get-RealConfigDir $realProfile) + @($SelectionFolderName, $FormerSelectionFolderName | ForEach-Object { Join-Path $realLocalAppData $_ })
    foreach ($root in $WriteRoots) {
        foreach ($real in $forbidden) { if (Test-PathInside $root $real) { $problems.Add("$root is inside the real $real") } }
    }
    foreach ($tempDir in $TempDirs) {
        $realClientTemp = Join-Path $realTemp (Split-Path -Leaf $tempDir)
        if ((Get-FullPath $tempDir) -ieq (Get-FullPath $realClientTemp)) { $problems.Add("$tempDir is the real $realClientTemp") }
    }
    if ($problems.Count -gt 0) { throw "AGENTS_INSTALL_TEST=1 and this run would touch the real user's folders: $($problems -join '; ')" }
}

# With AGENTS_INSTALL_TEST=1 a step that installs programs PC-wide (winget, mise, claude plugin) runs only as a dry run.
function Assert-NotTestInstall([string]$What) {
    if ($env:AGENTS_INSTALL_TEST -eq '1' -and -not $DryRun) { throw "AGENTS_INSTALL_TEST=1: $What installs programs on this PC; use -DryRun or skip it" }
}

# Runs one step of a client's install.ps1. Dot-sourcing inside this function keeps each client's functions apart:
# they vanish when the step returns, so two clients may use the same step names.
function Invoke-ClientStep([string]$Client, [string]$Step) {
    $clientScript = Join-Path $RepoDir "clients\$Client\install.ps1"
    if (-not (Test-Path -LiteralPath $clientScript)) { return }
    . $clientScript
    if (Get-Command -Name $Step -CommandType Function -ErrorAction SilentlyContinue) { & $Step }
}

# --- client choice (install.ps1, uninstall.ps1: they set $KnownClients, $TreeDir, $StagingDir)

function Get-AvailableClient {
    return @($KnownClients | Where-Object { Read-ClientManifest $_ })
}

function Read-ClientChoice([string[]]$Available) {
    $prompt = "Clients: $($Available -join ', '); names or numbers (1-$($Available.Count)), comma-separated, or all"
    for (;;) {
        $answer = (Read-Host -Prompt $prompt).Trim()
        if ($answer) {
            $names = @($answer -split '[,\s]+' | Where-Object { $_ } | ForEach-Object {
                    if ($_ -match $MenuNumberPattern -and [int]$_ -ge 1 -and [int]$_ -le $Available.Count) { $Available[[int]$_ - 1] } else { $_ }
                })
            try { return @(Resolve-ClientName $names) } catch { $prompt = "$($_.Exception.Message); names or numbers, comma-separated, or all" }
        }
    }
}

# The requested clients in a fixed order; an empty choice (a lone comma) is refused, a client without an installer yet is refused.
function Resolve-ClientName([string[]]$Requested) {
    $available = Get-AvailableClient
    $names = @($Requested | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
    if ($names.Count -eq 0) { throw "no client named; available: $($available -join ', '), all" }
    if ('all' -in $names) { return $available }
    $unknown = @($names | Where-Object { $_ -notin $KnownClients })
    if ($unknown.Count -gt 0) { throw "unknown client(s): $($unknown -join ', '); known: $($KnownClients -join ', '), all" }
    $missing = @($names | Where-Object { $_ -notin $available })
    if ($missing.Count -gt 0) {
        throw "no installer yet for: $($missing -join ', '); available: $($available -join ', ')"
    }
    return @($KnownClients | Where-Object { $_ -in $names })
}

function Get-RequestedClient([string[]]$Requested) {
    if ($Requested) { return @(Resolve-ClientName $Requested) }
    if (-not (Test-InteractiveConsole)) { throw "-Clients is required in a non-interactive run: $((Get-AvailableClient) -join ', ') or all" }
    return @(Read-ClientChoice (Get-AvailableClient))
}

# Sets the script-scope state the common functions and client steps read for one client.
function Select-Client([string]$Client) {
    $script:ClientId = $Client
    $script:ClientManifest = Read-ClientManifest $Client
    $script:ConfigDir = Get-ClientConfigDir $ClientManifest
    $script:ClientFiles = if ($TreeDir) { Get-FullPath $TreeDir } else { Join-Path $RepoDir "clients\$Client\files" }
    $script:ClientTree = $null
}

# The client's full tree: the given -TreeDir, else a render into the staging folder; $null when it cannot be built.
# $RunnerScript (install.ps1 or uninstall.ps1) is the script a message tells the user to run again.
function Get-ClientTree([string]$Client, [string]$RunnerScript) {
    if ($TreeDir) { return Get-FullPath $TreeDir }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        $Issues.Add("$Client`: node is not on PATH, so the tree could not be rendered; install Node, then run $RunnerScript again")
        return $null
    }
    $outputDir = Join-Path $StagingDir "tree-$Client"
    $PSNativeCommandUseErrorActionPreference = $false
    # A config dir set by its variable is named in the rendered text instead of the default one.
    $configDirOverride = Get-ConfigDirOverride $ClientManifest
    $renderArgs = @($Client, $outputDir) + $(if ($configDirOverride) { @('--config-dir', $configDirOverride) } else { @() })
    $output = & node (Join-Path $RepoDir 'tools\render.mjs') @renderArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
        $Issues.Add("$Client`: render failed: $(($output | ForEach-Object { "$_" }) -join ' ')")
        return $null
    }
    # render.mjs writes the marker last: without it the tree is missing or incomplete, whatever the exit code says
    if (-not (Test-Path -LiteralPath (Join-Path $outputDir $RenderedMarkerName) -PathType Leaf)) {
        $Issues.Add("$Client`: render wrote no complete tree to $outputDir; run node tools\render.mjs $Client <output folder> in the repo to see why, then run $RunnerScript again")
        return $null
    }
    return $outputDir
}

# --- toolkit render (PowerShell, no Node needed: the toolkit step installs Node)

# The text with every {{agents:<slot>}} marker filled from the phrases, as tools/render.mjs fills it.
function Expand-PhraseSlot([string]$Text, $Phrases, [string]$Where, [int]$Depth = 0) {
    if ($Depth -gt $MaximumPhraseNesting) { throw "${Where}: slots nested deeper than $MaximumPhraseNesting (a cycle?)" }
    $markerCount = ($Text.Length - $Text.Replace($PhraseMarkerStart, '').Length) / $PhraseMarkerStart.Length
    $markerMatches = [regex]::Matches($Text, $PhraseMarkerPattern)
    if ($markerCount -ne $markerMatches.Count) { throw "${Where}: malformed $PhraseMarkerStart...}} marker" }
    $builder = [Text.StringBuilder]::new()
    $position = 0
    foreach ($match in $markerMatches) {
        $name = $match.Groups[1].Value
        if (-not $Phrases.Contains($name)) { throw "${Where}: unknown slot $name" }
        $value = $Phrases[$name]
        $valueText = if ($value -is [string]) { $value } else { @($value) -join "`n" }
        [void]$builder.Append($Text.Substring($position, $match.Index - $position))
        [void]$builder.Append((Expand-PhraseSlot -Text $valueText -Phrases $Phrases -Where "$Where (slot $name)" -Depth ($Depth + 1)))
        $position = $match.Index + $match.Length
    }
    [void]$builder.Append($Text.Substring($position))
    return $builder.ToString()
}

# The phrases with the config-dir slots naming <ConfigDir>, as tools/render.mjs --config-dir sets them: ~/<path> and
# $HOME/<path> below the home folder, else the absolute path with forward slashes; skills-dir too when it lies inside
# the config dir.
function Get-ConfigDirPhrase($Phrases, [string]$ConfigDir) {
    $result = [ordered]@{}
    foreach ($key in $Phrases.Keys) { $result[$key] = $Phrases[$key] }
    $absolute = Get-FullPath $ConfigDir
    $homeDir = Get-FullPath $HOME
    if ($absolute.StartsWith("$homeDir\", [StringComparison]::OrdinalIgnoreCase)) {
        $below = $absolute.Substring($homeDir.Length + 1).Replace('\', '/')
        $tildeText = "~/$below"
        $homeText = "`$HOME/$below"
    }
    else {
        $tildeText = $absolute.Replace('\', '/')
        $homeText = $tildeText
    }
    $oldHome = [string]$Phrases['config-dir-home']
    $skillsDir = if ($Phrases.Contains('skills-dir')) { [string]$Phrases['skills-dir'] } else { '' }
    if ($skillsDir.StartsWith("$oldHome/", [StringComparison]::Ordinal)) { $result['skills-dir'] = $homeText + $skillsDir.Substring($oldHome.Length) }
    $result['config-dir'] = $tildeText
    $result['config-dir-home'] = $homeText
    return $result
}

# Renders a client's skills/fresh-pc-setup folder (core, then the client's own files) into <Destination>, byte for
# byte as tools/render.mjs does (with --config-dir <ConfigDir> when one is given); returns the rendered toolkit folder.
function Expand-ToolkitTree([string]$Client, [string]$Destination, [string]$ConfigDir = '') {
    $phrases = Read-JsonFile (Join-Path $RepoDir "clients\$Client\phrases.json")
    if ($ConfigDir) { $phrases = Get-ConfigDirPhrase -Phrases $phrases -ConfigDir $ConfigDir }
    $utf8 = [Text.UTF8Encoding]::new($false)
    foreach ($layer in @('core', "clients\$Client\files")) {
        $layerToolkit = Join-Path $RepoDir "$layer\$ToolkitFolder"
        if (-not (Test-Path -LiteralPath $layerToolkit)) { continue }
        foreach ($file in @(Get-ChildItem -LiteralPath $layerToolkit -Recurse -File)) {
            $relativePath = $file.FullName.Substring($layerToolkit.Length + 1)
            $targetPath = Join-Path $Destination "$ToolkitFolder\$relativePath"
            New-Item -ItemType Directory -Force (Split-Path -Parent $targetPath) | Out-Null
            $bytes = [IO.File]::ReadAllBytes($file.FullName)
            # GetString keeps a BOM as U+FEFF, so a BOM survives the round trip like render.mjs's toString('utf8').
            $text = $utf8.GetString($bytes)
            if (-not $text.Contains($PhraseMarkerStart)) { [IO.File]::WriteAllBytes($targetPath, $bytes); continue }
            $installedPath = "$ToolkitFolder\$relativePath".Replace('\', '/')
            [IO.File]::WriteAllBytes($targetPath, $utf8.GetBytes((Expand-PhraseSlot -Text $text -Phrases $phrases -Where $installedPath)))
        }
    }
    return Join-Path $Destination $ToolkitFolder
}

# One inventory for every chosen client: the first client's, plus groups and items only another client has.
function Merge-Inventory($Inventories) {
    $merged = [ordered]@{}
    foreach ($inventory in $Inventories) {
        foreach ($key in @($inventory.Keys)) {
            if (-not $merged.Contains($key)) { $merged[$key] = @($inventory[$key]); continue }
            if ($inventory[$key] -isnot [System.Collections.IList]) { continue }
            $knownIds = @($merged[$key] | ForEach-Object { if ($_ -is [System.Collections.IDictionary]) { $_['id'] } })
            $merged[$key] = @($merged[$key]) + @($inventory[$key] | Where-Object { $_ -is [System.Collections.IDictionary] -and $_['id'] -notin $knownIds })
        }
    }
    return $merged
}

# --- plugins of Claude Code's marketplaces, also offered to Codex and Copilot (one list: clients/claude)

# A plugin in plugins.json that the inventory lacks (sync can add one) is an optional item without a group.
function Add-PluginListItem($Target, [string]$FilesDir) {
    $pluginsDocument = Read-JsonFile (Join-Path $FilesDir 'plugins.json')
    if (-not $Target.Contains('plugins')) { $Target['plugins'] = @() }
    $knownPluginIds = @($Target['plugins'] | ForEach-Object { $_['id'] })
    foreach ($plugin in @($(if ($pluginsDocument) { $pluginsDocument['plugins'] }) | Where-Object { $_ -and $_['id'] -notin $knownPluginIds -and $_['id'] -notmatch $PluginIdsNotPortable })) {
        $item = [ordered]@{ id = $plugin['id']; tier = 'optional'; why = 'not in inventory.json yet'; fromPluginList = $true }
        # the source PC's disabled state; an entry of another scope than user says nothing about this install
        if ($plugin['scope'] -eq 'user' -and $plugin.Contains('enabled')) { $item['enabled'] = $plugin['enabled'] }
        $Target['plugins'] += , $item
    }
}

# Add-ClientInventoryItem of Codex and Copilot: Claude's plugins as optional items, with the groups they name. In a run
# with Claude, its own items come first and win (Merge-Inventory).
function Add-SharedPluginItem {
    $toolkitDir = Expand-ToolkitTree 'claude' (Join-Path $StagingDir 'toolkit-shared-plugins')
    $source = Read-JsonFile (Join-Path $toolkitDir 'inventory.json')
    Add-PluginListItem $source (Join-Path $RepoDir 'clients\claude\files')
    if (-not $Inventory.Contains('plugins')) { $Inventory['plugins'] = @() }
    $knownPluginIds = @($Inventory['plugins'] | ForEach-Object { $_['id'] })
    $knownGroupIds = @($Inventory['groups'] | ForEach-Object { $_['id'] })
    foreach ($item in @($source['plugins'])) {
        if ($item['id'] -in $knownPluginIds -or (Get-PluginName $item['id']) -in $ClaudeOnlyPluginNames) { continue }
        # nothing is installed unless chosen; the "off until a project enables it" notes are Claude Code's
        $item['tier'] = 'optional'
        $item['why'] = $item['why'] -replace ';\s*(off|disabled|stays disabled)\b.*$', ''
        $Inventory['plugins'] += , $item
    }
    $usedGroupIds = @($Inventory['plugins'] | ForEach-Object { if ($_.Contains('groups')) { $_['groups'] } })
    foreach ($group in @($source['groups'] | Where-Object { $_['id'] -in $usedGroupIds -and $_['id'] -notin $knownGroupIds })) {
        $group['title'] = $group['title'] -replace '^Claude plugins', 'Plugins'
        $Inventory['groups'] += , $group
    }
    $Inventory['pluginNote'] = 'Plugins add skills, and Codex and Copilot have little room for skill descriptions: pick only what you use.'
}

# What copilot's own commands recorded in its settings.json (read only); empty when it cannot be read.
function Read-CopilotPluginState {
    $state = [ordered]@{ plugins = @(); marketplaces = @() }
    try { $settings = Read-JsonFile (Join-Path $ConfigDir 'settings.json') }
    catch { return $state }
    if ($settings -isnot [System.Collections.IDictionary]) { return $state }
    if ($settings['enabledPlugins'] -is [System.Collections.IDictionary]) { $state.plugins = @($settings['enabledPlugins'].Keys) }
    if ($settings['extraKnownMarketplaces'] -is [System.Collections.IDictionary]) { $state.marketplaces = @($settings['extraKnownMarketplaces'].Keys) }
    return $state
}

# Runs one `<program> plugin ...` command; a failure is an issue and the next command still runs.
function Invoke-SharedPluginCommand([string]$Program, [string[]]$Arguments, [string]$Label) {
    if ($DryRun) { Write-Output "dry-run: $Program $($Arguments -join ' ')"; return }
    Assert-NotTestInstall 'the plugin step'
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & $Program @Arguments 2>&1
    if ($LASTEXITCODE -eq 0) { Write-Output "done: $Label"; return }
    $text = ($output -join ' ')
    if ($text -match 'already') { Write-Output "done: $Label (already)"; return }
    $Issues.Add("$Program`: $Label failed: $($text.Substring(0, [Math]::Min(200, $text.Length)))")
}

# The chosen plugins for Codex (`codex plugin add`) or Copilot (`copilot plugin install`).
function Install-SharedPlugin([string]$Program, [string]$InstallVerb) {
    $pluginIds = [System.Collections.Generic.List[string]]::new()
    $leftOutIds = [System.Collections.Generic.List[string]]::new()
    foreach ($item in @($Inventory['plugins'] | Where-Object { $_ -and (Get-PluginName $_['id']) -in $Selection.optional })) {
        # a plugin Claude Code keeps off until a project enables it would load in every session here: only by its own name
        $isOff = $item.Contains('enabled') -and -not $item['enabled']
        if ($isOff -and (Get-PluginName $item['id']) -notin $Selection.chosen) { $leftOutIds.Add($item['id']) }
        else { $pluginIds.Add($item['id']) }
    }
    if ($pluginIds.Count + $leftOutIds.Count -eq 0) { return }
    Write-Output '--- plugins'
    foreach ($pluginId in $leftOutIds) {
        Write-Output "left out: $pluginId (Claude Code keeps it off until a project enables it; here its skills would load in every session). Name it itself to install it: -Optional $(Get-PluginName $pluginId)"
    }
    if ($pluginIds.Count -eq 0) { return }
    $document = Read-JsonFile (Join-Path $RepoDir 'clients\claude\files\plugins.json')
    $sources = @{}
    foreach ($marketplace in @($document['marketplaces'])) {
        # a pinned ref has no documented form for these clients
        if ($marketplace.Contains('ref') -and $marketplace['ref']) { continue }
        $sources[$marketplace['name']] = if ($marketplace['source'] -eq 'github') { $marketplace['repo'] } else { $marketplace['url'] }
    }
    $state = if ($Program -eq 'copilot') { Read-CopilotPluginState } else { [ordered]@{ plugins = @(); marketplaces = @() } }
    $isProgramPresent = [bool](Get-Command $Program -ErrorAction SilentlyContinue)
    $installedIds = [System.Collections.Generic.List[string]]::new()
    foreach ($group in @($pluginIds | Group-Object { $_.Substring($_.LastIndexOf('@') + 1) })) {
        $name = $group.Name
        $source = $sources[$name]
        if (-not $source) { $ManualSteps.Add("$Program`: add marketplace $name by hand, then install $($group.Group -join ', ') with ``$Program plugin $InstallVerb``"); continue }
        if (-not $isProgramPresent) {
            $installCommands = @($group.Group | ForEach-Object { "``$Program plugin $InstallVerb $_``" }) -join ', '
            $ManualSteps.Add("install $Program, then run ``$Program plugin marketplace add $source`` and $installCommands")
            continue
        }
        if ($name -notin $state.marketplaces) { Invoke-SharedPluginCommand $Program @('plugin', 'marketplace', 'add', $source) "marketplace add $name" }
        foreach ($pluginId in $group.Group) {
            if ($pluginId -in $state.plugins) { Write-Output "present: $pluginId"; continue }
            $issueCountBefore = $Issues.Count
            Invoke-SharedPluginCommand $Program @('plugin', $InstallVerb, $pluginId) "$InstallVerb $pluginId"
            if ($Issues.Count -eq $issueCountBefore) { $installedIds.Add($pluginId) }
        }
    }
    if (-not $DryRun) { Save-PluginRecord $installedIds "$Program-plugin:" }
}

# uninstall.ps1: how these clients remove a plugin is not recorded in docs/CLIENT-FACTS.md, so it is left to the person.
function Add-SharedPluginRemovalStep([string]$Program, [string]$How) {
    $prefix = "$Program-plugin:"
    $pluginIds = @((Read-SyncState).Keys | Where-Object { $_.StartsWith($prefix) } | ForEach-Object { $_.Substring($prefix.Length) })
    if ($pluginIds.Count -gt 0) { $ManualSteps.Add("$Program`: the plugins the set-up installed stayed ($($pluginIds -join ', ')); $How") }
}

# --- selection

# Numbers pick menu entries; any other word is a group or item name, checked against the inventory.
function Read-OptionalPick($Inventory, $MenuEntries) {
    $lines = for ($index = 0; $index -lt $MenuEntries.Count; $index++) {
        '{0,3}. {1}: {2}' -f ($index + 1), $MenuEntries[$index]['name'], $MenuEntries[$index]['text']
    }
    $note = if ($Inventory.Contains('pluginNote')) { "`n$($Inventory['pluginNote'])" }
    $prompt = "Optional groups:`n$($lines -join "`n")$note`nNumbers or group/tool names, comma-separated (empty = none)"
    for (;;) {
        $answer = (Read-Host -Prompt $prompt).Trim()
        if ($answer -eq '') { return @() }
        $tokens = @($answer -split '[,\s]+' | Where-Object { $_ })
        $outOfRange = @($tokens | Where-Object { $_ -match $MenuNumberPattern -and ([int]$_ -lt 1 -or [int]$_ -gt $MenuEntries.Count) })
        if ($outOfRange.Count -gt 0) {
            $prompt = "Numbers go from 1 to $($MenuEntries.Count); numbers or group/tool names, comma-separated (empty = none)"
            continue
        }
        $names = @($tokens | ForEach-Object { if ($_ -match $MenuNumberPattern) { $MenuEntries[[int]$_ - 1]['name'] } else { $_ } } | Select-Object -Unique)
        try { Resolve-InventoryName -Inventory $Inventory -Names $names | Out-Null }
        catch {
            $prompt = "$($_.Exception.Message)`nNumbers or group/tool names, comma-separated (empty = none)"
            continue
        }
        $groupIds = @($Inventory['groups'] | ForEach-Object { $_['id'] })
        return @($names | ForEach-Object { if ($_ -in $groupIds) { Read-GroupMemberPick $Inventory $_ } else { $_ } })
    }
}

# A chosen group's optional members, all chosen; the answer names the ones to leave out. Returns the group name, with
# :-<member> for each left out (terminal-for-you:-bat). Essentials are never listed: they always install.
function Read-GroupMemberPick($Inventory, [string]$GroupId) {
    $members = @(Get-GroupMember $Inventory $GroupId)
    if ($members.Count -lt 2) { return $GroupId }
    $names = @($members | ForEach-Object { Get-PluginName $_['id'] })
    $lines = for ($index = 0; $index -lt $members.Count; $index++) { '{0,3}. {1}: {2}' -f ($index + 1), $names[$index], $members[$index]['why'] }
    $prompt = "$GroupId members, all chosen:`n$($lines -join "`n")`nNumbers or names to leave out, comma-separated (empty = keep all)"
    for (;;) {
        $tokens = @((Read-Host -Prompt $prompt).Trim() -split '[,\s]+' | Where-Object { $_ })
        $leftOut = @($tokens | ForEach-Object { if ($_ -match $MenuNumberPattern -and [int]$_ -ge 1 -and [int]$_ -le $names.Count) { $names[[int]$_ - 1] } else { $_ } } | Select-Object -Unique)
        if (@($leftOut | Where-Object { $_ -notin $names }).Count -eq 0) { return (@($GroupId) + $leftOut) -join ':-' }
        $prompt = "Numbers go from 1 to $($names.Count), names as listed; numbers or names to leave out, comma-separated (empty = keep all)"
    }
}

# $KeptNames: this PC's last choice; when there is one, Enter (or 4) keeps it and 2 is "essentials only".
function Read-SetChoice($Inventory, $MenuEntries, [string[]]$KeptNames = @()) {
    $allNames = @(Get-AllOptionalName $Inventory)
    $installableCount = @(Get-InventoryItem $Inventory | Where-Object { $_['tier'] -eq 'optional' -and (Test-InstallableItem $_) }).Count
    $keepText = if ($KeptNames.Count -gt 0) { ", 4 = keep this PC's last choice ($($KeptNames -join ', ')) [4]" } else { ' [2]' }
    $prompt = "Install 1 = everything ($installableCount optional items, many GB; Docker Desktop, PostgreSQL, MySQL and others ask for admin), " +
    "2 = essentials only, 3 = essentials + groups you pick$keepText"
    for (;;) {
        $answer = (Read-Host -Prompt $prompt).Trim()
        if ($answer -eq '') { $answer = if ($KeptNames.Count -gt 0) { '4' } else { '2' } }
        switch ($answer) {
            '1' { return $allNames }
            '2' { return @() }
            '3' { return @(Read-OptionalPick $Inventory $MenuEntries) }
            '4' { if ($KeptNames.Count -gt 0) { return $KeptNames } }
        }
        $prompt = "Answer 1, 2, 3$(if ($KeptNames.Count -gt 0) { ' or 4' })"
    }
}

# Everything optional, named as the menu names it: every group, then the items without a group.
function Get-AllOptionalName($Inventory) {
    $entries = Get-MenuEntry $Inventory
    return @($entries | ForEach-Object { $_['name'] })
}

# Names chosen: -Optional, else -Set, else the menu (interactive), else this PC's last choice, else none.
function Resolve-Selection($Inventory, $MenuEntries, $PreviousSelection, [string]$SetChoice, [string[]]$OptionalChoice, [switch]$SkipToolkit) {
    if ($OptionalChoice) {
        if ($SetChoice -and $SetChoice -ne 'Pick') { throw "-Optional goes with -Set Pick or alone, not with -Set $SetChoice" }
        # pwsh -File passes "a,b" as one string
        $requested = @($OptionalChoice | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        Resolve-InventoryName -Inventory $Inventory -Names $requested | Out-Null
        return @($requested | Select-Object -Unique)
    }
    if ($SetChoice -eq 'All') { return @(Get-AllOptionalName $Inventory) }
    if ($SetChoice -eq 'Essentials') { return @() }
    $interactive = Test-InteractiveConsole
    if ($SetChoice -eq 'Pick') {
        if (-not $interactive) { throw '-Set Pick needs -Optional <groups or names> or an interactive console' }
        return @(Read-OptionalPick $Inventory $MenuEntries)
    }
    $previousNames = @(if ($PreviousSelection) { Get-SelectionName $PreviousSelection })
    # Names not in this run's inventory (dropped since, or another client's plugins) are ignored here; selection.json keeps them.
    $keptNames = @(Select-KnownName $Inventory $previousNames)
    # a run that installs no program asks only while nothing is recorded (-Set Pick opens the menu all the same)
    $isKeptSilently = $SkipToolkit -and $PreviousSelection
    if ($interactive -and -not $isKeptSilently) {
        if ($SkipToolkit) { Write-Information 'no program is installed in this run (-SkipToolkit): the choice decides the plugins, MCP servers and machine rules' -InformationAction Continue }
        return @(Read-SetChoice -Inventory $Inventory -MenuEntries $MenuEntries -KeptNames $keptNames)
    }
    $ignoredNames = @($previousNames | Where-Object { @(Select-KnownName $Inventory @($_)).Count -eq 0 })
    if ($ignoredNames.Count -gt 0) { Write-Information "ignored (not in this run's inventory; kept in selection.json for other clients): $($ignoredNames -join ', ')" -InformationAction Continue }
    return $keptNames
}

# The version choice for the picked tools: the runtime line (Lts or Latest) and the own versions by tool id, $null while
# nothing was chosen. -RuntimeVersion or a saved choice answers; else a console asks once; else newest LTS.
function Resolve-VersionChoice($Inventory, [string[]]$ToolIds, [string]$RuntimeVersion, $PreviousSelection, [bool]$Interactive) {
    $previous = if ($PreviousSelection -is [System.Collections.IDictionary]) { $PreviousSelection } else { @{} }
    $saved = $previous['toolVersions']
    if ($saved -isnot [System.Collections.IDictionary]) { $saved = $null }
    if (-not $RuntimeVersion -and $null -eq $saved -and $Interactive) { return Read-VersionChoice $Inventory $ToolIds }
    $line = if ($RuntimeVersion) { $RuntimeVersion } elseif ($previous['runtimeVersion'] -eq 'Latest') { 'Latest' } else { 'Lts' }
    return [ordered]@{ runtimeVersion = $line; toolVersions = $saved }
}

# One question after the tools are picked; with "a version for each tool", one per tool that has a version to choose.
function Read-VersionChoice($Inventory, [string[]]$ToolIds) {
    $versions = [ordered]@{}
    $choice = [ordered]@{ runtimeVersion = 'Lts'; toolVersions = $versions }
    $prompt = 'Versions of the picked tools: 1 = newest LTS for all (a tool without an LTS line gets its newest stable release), 2 = a version for each tool [1]'
    for (;;) {
        $answer = (Read-Host -Prompt $prompt).Trim()
        if ($answer -in @('', '1')) { return $choice }
        if ($answer -eq '2') { break }
        $prompt = 'Answer 1 (newest LTS for all) or 2 (a version for each tool)'
    }
    foreach ($tool in @($Inventory['tools'] | Where-Object { $_['id'] -in $ToolIds -and $_['kind'] -in $VersionedKinds })) {
        $newest = if ($tool.Contains('versionLine')) { 'newest LTS' } else { 'newest stable release, it has no LTS line' }
        $question = "Version of $($tool['id']) (Enter = $newest)"
        for (;;) {
            $version = (Read-Host -Prompt $question).Trim()
            if (-not $version) { break }
            $problem = Get-VersionProblem $tool $version
            if (-not $problem) { $versions[$tool['id']] = $version; break }
            $question = "$problem. Version of $($tool['id']) (Enter = $newest)"
        }
    }
    return $choice
}

# The names a recorded selection chose (older profiles kept only the expanded item names).
function Get-SelectionName($Selection) {
    if ($Selection -isnot [System.Collections.IDictionary]) { return @() }
    if ($Selection.Contains('chosen')) { return @($Selection['chosen']) }
    if ($Selection.Contains('optional')) { return @($Selection['optional']) }
    return @()
}

# This PC's last choice ([ordered]@{ chosen; migrated }, $null when nothing is recorded): selection.json's names plus
# those of each requested client's pc-profile.json that selection.json has not taken in yet (an older bootstrap.ps1
# kept the choice only there, one per client); "migrated" lists the clients whose profile it took in. $ProfilePaths
# maps each requested client to its pc-profile.json.
function Read-PreviousSelection([string]$SelectionPath, [System.Collections.IDictionary]$ProfilePaths) {
    $document = Read-OwnJsonFile $SelectionPath
    # uninstall.ps1 leaves "installed" alone in the file when the last set-up goes: no choice
    $found = $document -is [System.Collections.IDictionary] -and @($document.Keys | Where-Object { $_ -ne 'installed' }).Count -gt 0
    $names = [System.Collections.Generic.List[string]]::new()
    $migrated = [System.Collections.Generic.List[string]]::new()
    $runtimeVersion = $null
    $toolVersions = $null
    if ($found) {
        foreach ($name in @(Get-SelectionName $document)) { if (-not $names.Contains("$name")) { $names.Add("$name") } }
        foreach ($client in @($(if ($document.Contains('migrated')) { $document['migrated'] }))) { $migrated.Add("$client") }
        if ($document.Contains('runtimeVersion')) { $runtimeVersion = "$($document['runtimeVersion'])" }
        $toolVersions = $document['toolVersions']
    }
    foreach ($client in @($ProfilePaths.Keys)) {
        if ($migrated.Contains($client)) { continue }
        $pcProfile = Read-OwnJsonFile $ProfilePaths[$client]
        if ($pcProfile -isnot [System.Collections.IDictionary] -or $pcProfile['selection'] -isnot [System.Collections.IDictionary]) { continue }
        $found = $true
        foreach ($name in @(Get-SelectionName $pcProfile['selection'])) { if (-not $names.Contains("$name")) { $names.Add("$name") } }
    }
    if (-not $found) { return $null }
    return [ordered]@{ chosen = @($names); migrated = @($migrated); runtimeVersion = $runtimeVersion; toolVersions = $toolVersions }
}

# --- this PC

function Invoke-Probe([string]$Name, [scriptblock]$Probe, $Fallback) {
    try { return & $Probe }
    catch {
        Write-Warning "probe: $Name $UnknownValue ($($_.Exception.Message))"
        return $Fallback
    }
}

# Names of the Storage CIM enum numbers, as Get-PhysicalDisk prints them (MSFT_PhysicalDisk.BusType, MediaType).
$StorageBusTypeName = @{ 1 = 'SCSI'; 2 = 'ATAPI'; 3 = 'ATA'; 4 = '1394'; 5 = 'SSA'; 6 = 'Fibre Channel'; 7 = 'USB'; 8 = 'RAID'; 9 = 'iSCSI'; 10 = 'SAS'; 11 = 'SATA'; 12 = 'SD'; 13 = 'MMC'; 14 = 'MAX'; 15 = 'File Backed Virtual'; 16 = 'Storage Spaces'; 17 = 'NVMe'; 18 = 'SCM'; 19 = 'UFS' }
$StorageMediaTypeName = @{ 3 = 'HDD'; 4 = 'SSD'; 5 = 'SCM' }

# The name of a CIM enum value: the number looked up, or the name itself once the Storage module is loaded (CIM then
# gives the enum's own name).
function Get-StorageEnumName($Names, $Value) {
    if ("$Value" -match '^\d+$') { return $Names[[int]$Value] }
    return "$Value"
}

function Get-DriveKind($Disk) {
    if ("$($Disk.MediaType)" -eq 'HDD') { return 'HDD (slow)' }
    if ("$($Disk.BusType)" -eq 'NVMe') { return 'NVMe SSD' }
    if ("$($Disk.MediaType)" -eq 'SSD') { return "$($Disk.BusType) SSD" }
    return "$($Disk.BusType) drive"
}

# One CIM query each for the disks and the partitions: Get-PhysicalDisk and Get-Partition load the Storage module,
# which takes over a second, the same CIM classes answer in about 0.1 s.
function Get-DriveSummary {
    $storageNamespace = 'root/Microsoft/Windows/Storage'
    $partitions = @(Get-CimInstance -Namespace $storageNamespace -ClassName MSFT_Partition | Where-Object { $_.DriveLetter -and [int]$_.DriveLetter -ne 0 })
    $entries = foreach ($disk in @(Get-CimInstance -Namespace $storageNamespace -ClassName MSFT_PhysicalDisk)) {
        $kind = Get-DriveKind ([pscustomobject]@{ MediaType = Get-StorageEnumName $StorageMediaTypeName $disk.MediaType; BusType = Get-StorageEnumName $StorageBusTypeName $disk.BusType })
        foreach ($partition in @($partitions | Where-Object { "$($_.DiskNumber)" -eq "$($disk.DeviceId)" })) {
            "$([char][int]$partition.DriveLetter): $kind"
        }
    }
    return (@($entries) | Sort-Object) -join ', '
}

# Security Center productState: bits 12-15 equal to 1 mean the product is on. A third-party product wins over Defender.
function Get-AntivirusName {
    $products = @(Get-CimInstance -Namespace 'root/SecurityCenter2' -ClassName AntiVirusProduct)
    $enabled = @($products | Where-Object { (($_.productState -shr 12) -band 0xF) -eq $AntivirusStateEnabled } | ForEach-Object { $_.displayName })
    $thirdParty = @($enabled | Where-Object { $_ -ne $DefenderName })
    if ($thirdParty.Count -gt 0) { return $thirdParty -join ', ' }
    if ($enabled.Count -gt 0) { return $enabled -join ', ' }
    return 'none detected'
}

# Git's own bash, found like the hooks' findGitBash does: next to the git on PATH (git --exec-path is
# <Git>\<mingw64|ucrt64>\libexec\git-core, so a Scoop shim or another first git on PATH still leads to the real one),
# then Git's default install folder, then bin\bash.exe one to three folders above git.exe (<Git>\cmd, <Git>\bin).
function Get-GitBashPath {
    $git = Get-Command git -ErrorAction SilentlyContinue
    if (-not $git) { return $null }
    $PSNativeCommandUseErrorActionPreference = $false
    $execPath = "$(& git --exec-path 2>$null)".Trim()
    $candidates = [System.Collections.Generic.List[string]]::new()
    if ($execPath) { $candidates.Add([IO.Path]::GetFullPath((Join-Path $execPath '..\..\..\bin\bash.exe'))) }
    $programFiles = if ($env:ProgramFiles) { $env:ProgramFiles } else { 'C:\Program Files' }
    $candidates.Add((Join-Path $programFiles 'Git\bin\bash.exe'))
    $folder = Split-Path -Parent $git.Source
    for ($level = 0; $level -lt 3; $level++) {
        $folder = Split-Path -Parent $folder
        if (-not $folder) { break }
        $candidates.Add((Join-Path $folder 'bin\bash.exe'))
    }
    return $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}

# One slot per 3 threads, at most one per 4 GB of RAM, at least 1; RAM 0 (probe failed) leaves the threads to decide.
function Get-HeavySlotCount {
    param([int]$Threads, [int]$RamGb)
    $threadSlots = [Math]::Max(1, [Math]::Floor($Threads / $ThreadsPerHeavySlot))
    if ($RamGb -le 0) { return [int]$threadSlots }
    return [int][Math]::Max(1, [Math]::Min($threadSlots, [Math]::Floor($RamGb / $RamPerHeavySlot)))
}

function Get-PcProfile {
    $processors = @(Invoke-Probe -Name 'cpu' -Probe { @(Get-CimInstance Win32_Processor) } -Fallback @())
    $threads = if ($processors.Count -gt 0) { [int]($processors | Measure-Object -Property NumberOfLogicalProcessors -Sum).Sum } else { [Environment]::ProcessorCount }
    $cores = if ($processors.Count -gt 0) { [int]($processors | Measure-Object -Property NumberOfCores -Sum).Sum } else { $threads }
    $ramGb = Invoke-Probe -Name 'ram' -Probe { [int][Math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB) } -Fallback 0
    $heavySlots = Get-HeavySlotCount -Threads $threads -RamGb $ramGb
    return [ordered]@{
        os             = Invoke-Probe -Name 'os' -Probe { $os = Get-CimInstance Win32_OperatingSystem; "$($os.Caption) build $($os.BuildNumber)" } -Fallback $UnknownValue
        cpu            = if ($processors.Count -gt 0) { "$($processors[0].Name)".Trim() } else { $UnknownValue }
        cores          = $cores
        threads        = $threads
        ramGb          = $ramGb
        drives         = Invoke-Probe -Name 'drives' -Probe { Get-DriveSummary } -Fallback $UnknownValue
        homeDrive      = Split-Path -Qualifier $HOME
        pwsh           = $PSVersionTable.PSVersion.ToString()
        antivirus      = Invoke-Probe -Name 'antivirus' -Probe { Get-AntivirusName } -Fallback $UnknownValue
        gitBash        = Get-GitBashPath
        heavySlots     = $heavySlots
        maxSubagents   = $heavySlots * $SubagentsPerHeavySlot
        freeRamFloorGb = [int][Math]::Max($MinimumFreeRamFloorGb, [Math]::Floor($ramGb / $RamPerFreeRamFloor))
    }
}

function Get-ListText([string[]]$Names) {
    if ($Names.Count -eq 0) { return 'none' }
    return $Names -join ', '
}

# The optional tools that install on their own (winget, mise) and answer on PATH although this PC did not choose them
# (installed by hand or by an earlier set-up): the machine rules name them, so an agent uses them instead of asking
# before an install. The command is the tool's id unless the table below says otherwise; a tool whose command differs
# from its id is not seen (a missing mention only costs a question).
$OptionalToolCommand = @{ 'dotnet-sdk' = 'dotnet'; 'llvm' = 'clang' }
$script:PathCommandNames = $null

# The command names found on PATH, read once per run: one Get-Command per tool took about 23 s each for 241 tools, one
# folder scan takes well under a second. $env:AGENTS_OPTIONAL_TOOL_PATH (a ';' list of folders) replaces PATH, so a test
# decides exactly which tools are present.
function Get-PathCommandName {
    # the comma keeps the set a set: unrolled, it would compare with letter case, and a single name would be a plain text
    if ($script:PathCommandNames) { return , $script:PathCommandNames }
    $names = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    $pathText = if ($env:AGENTS_OPTIONAL_TOOL_PATH) { $env:AGENTS_OPTIONAL_TOOL_PATH } else { $env:PATH }
    $extensions = @("$env:PATHEXT" -split ';' | Where-Object { $_ })
    $folders = @($pathText -split ';' | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) } | Select-Object -Unique)
    foreach ($folder in $folders) {
        try {
            foreach ($file in [IO.Directory]::EnumerateFiles($folder)) {
                if ([IO.Path]::GetExtension($file) -in $extensions) { [void]$names.Add([IO.Path]::GetFileNameWithoutExtension($file)) }
            }
        }
        catch { continue }
    }
    $script:PathCommandNames = $names
    return , $names
}

# The ids the installer treats as chosen: the chosen names with groups expanded and what the tools need
# (Resolve-InventoryName of the toolkit's inventory.ps1, which install.ps1 loads first).
function Get-ChosenToolId($Inventory, [string[]]$ChosenNames) {
    return @(Resolve-InventoryName -Inventory $Inventory -Names $ChosenNames) + $ChosenNames
}

function Get-PresentOptionalTool($Inventory, [string[]]$ChosenNames) {
    $chosenIds = @(Get-ChosenToolId $Inventory $ChosenNames)
    $commandNames = Get-PathCommandName
    $present = foreach ($tool in @($Inventory['tools'] | Where-Object { $_['tier'] -eq 'optional' -and $_['kind'] -in @('winget', 'mise') -and $_['id'] -notin $chosenIds })) {
        $command = if ($OptionalToolCommand.ContainsKey($tool['id'])) { $OptionalToolCommand[$tool['id']] } else { $tool['id'] }
        if ($commandNames.Contains($command)) { $tool['id'] }
    }
    return @($present)
}

function Get-MachineRuleText($PcProfile, $Inventory, [string[]]$ChosenNames) {
    $groupIds = @($Inventory['groups'] | ForEach-Object { $_['id'] })
    # a group with members left out (group:-a:-b) reads "group (without a, b)"
    $chosenGroups = @($ChosenNames | Where-Object { ($_ -split ':-')[0] -in $groupIds } | ForEach-Object {
            $parts = @($_ -split ':-')
            if ($parts.Count -gt 1) { "$($parts[0]) (without $(@($parts | Select-Object -Skip 1) -join ', '))" } else { $_ }
        })
    $chosenItems = @($ChosenNames | Where-Object { ($_ -split ':-')[0] -notin $groupIds })
    $presentItems = @(Get-PresentOptionalTool $Inventory $ChosenNames)
    $ramText = if ($PcProfile.ramGb -gt 0) { "$($PcProfile.ramGb) GB RAM" } else { "RAM $UnknownValue" }
    return @(
        '# This PC'
        ''
        'Generated by install.ps1 from this PC''s hardware; run it again after a hardware change instead of editing this file.'
        ''
        "- $($PcProfile.os), $($PcProfile.cpu) $($PcProfile.cores)C/$($PcProfile.threads)T, $ramText; drives: $($PcProfile.drives); home on $($PcProfile.homeDrive). pwsh $($PcProfile.pwsh) default."
        "- Heavy slots: $($PcProfile.heavySlots) (CPU-heavy jobs, and agents that build or test, at once PC-wide). Free-RAM floor: $($PcProfile.freeRamFloorGb) GB."
        "- Antivirus: $($PcProfile.antivirus)."
        "- Optional toolkit chosen here (skill fresh-pc-setup's inventory.json, with the runtimes they need): groups $(Get-ListText $chosenGroups); single items $(Get-ListText $chosenItems). Optional items not chosen but already on this PC (use them, no question): $(Get-ListText $presentItems). Any other optional item is not chosen and may be missing: ask me before installing one."
        ''
    ) -join "`n"
}

# Writes a per-PC generated file (never synced back to the repo); unchanged text is left alone. With -KeepOwnEdit the
# backups that hold an edit of this PC stay, as in the tree copy; $PreviousHash is what the earlier run wrote there.
function Install-GeneratedFile([string]$Path, [string]$Text, [string]$Label, [switch]$KeepOwnEdit, [string]$PreviousHash = '') {
    # ConvertTo-Json writes CRLF on Windows; the file is stored with LF.
    $Text = $Text -replace "`r`n", "`n"
    if ((Test-Path -LiteralPath $Path) -and ((Get-Content -LiteralPath $Path -Raw) -ceq $Text)) { $Counts.unchanged++; return }
    $state = if (Test-Path -LiteralPath $Path) { 'replaced' } else { 'created' }
    # a target that still holds the installer's own earlier text needs no backup: nothing of the PC is in it
    $holdsOwnText = $state -eq 'replaced' -and $KeepOwnEdit -and (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -eq $PreviousHash
    if (-not $holdsOwnText) {
        Backup-File $Path -OwnHash @($PreviousHash, (Get-TextHash $Text)) -KeepOwnEdit:$KeepOwnEdit
        if ($state -eq 'replaced') { $Counts['backedUp']++ }
    }
    if (-not $DryRun) { Write-Utf8LfFile $Path $Text }
    $Counts[$state]++
    Write-Change $state $Label
}

# The client's machine rules file and pc-profile.json (hardware, limits and the PC-level toolkit selection).
function Install-PcFile {
    Write-Output '--- this PC'
    Write-Output "$($PcProfile.os) | $($PcProfile.cpu) $($PcProfile.cores)C/$($PcProfile.threads)T | $($PcProfile.ramGb) GB | $($PcProfile.drives) | antivirus $($PcProfile.antivirus) | heavy slots $($PcProfile.heavySlots), subagents $($PcProfile.maxSubagents), free-RAM floor $($PcProfile.freeRamFloorGb) GB"
    $machineRule = $ClientManifest['install']['machineRule']
    if ($machineRule) {
        $machineRulePath = Join-Path $ConfigDir $machineRule.Replace('/', '\')
        Install-GeneratedFile -Path $machineRulePath -Text (Get-MachineRuleText -PcProfile $PcProfile -Inventory $MergedInventory -ChosenNames $Selection.chosen) -Label $machineRule
    }
    $document = [ordered]@{}
    foreach ($key in @($PcProfile.Keys)) { $document[$key] = $PcProfile[$key] }
    # chosen = the names picked; optional = those names expanded to items and the runtimes they need.
    $document['selection'] = [ordered]@{ chosen = @($Selection.chosen); optional = @($Selection.optional); runtimeVersion = $Selection.runtimeVersion }
    Install-GeneratedFile -Path (Join-Path $ConfigDir 'pc-profile.json') -Text (($document | ConvertTo-Json -Depth 10) + "`n") -Label 'pc-profile.json'
}

# --- tree copy

# Copies the rendered tree (without the merged files) into the client's folders. Identical files are skipped, a file
# that changes is backed up first, files that exist only on the PC are never touched.
function Install-ClientTree {
    Write-Output '--- config files'
    $mergedFiles = @($ClientManifest['install']['mergedFiles']) + @($RenderedMarkerName)
    # Files are listed from the canonical root and made relative to it, so a root spelled differently from the file
    # paths (8.3 short names, '..', forward slashes, a trailing separator) cannot shift the relative paths.
    $treeRoot = (Get-LongPath (Get-FullPath $ClientTree))
    $files = @(Get-ChildItem -LiteralPath $treeRoot -Recurse -File | Where-Object { $_.Name -notin $mergedFiles -or $_.DirectoryName -ne $treeRoot })
    $roots = Get-ClientRoot $ClientManifest $ConfigDir
    # per root: relative path -> SHA-256 of the file as installed (the record repo-files.json keeps)
    $hashesByRoot = @{}
    $previousByRoot = @{}
    foreach ($root in $roots) {
        $hashesByRoot[$root.dir] = [ordered]@{}
        $previousByRoot[$root.dir] = Read-OwnJsonFile (Join-Path $root.dir $OwnManifestName)
    }
    $script:TreeCopy = $null
    $allCopied = $false
    try {
        foreach ($file in $files) {
            $installedPath = [IO.Path]::GetRelativePath($treeRoot, $file.FullName)
            # The first root whose prefix matches; the config dir (prefix '') comes last and takes the rest.
            $root = @($roots | Where-Object { $installedPath.StartsWith($_.prefix, [StringComparison]::OrdinalIgnoreCase) })[0]
            $relativePath = $installedPath.Substring($root.prefix.Length)
            Copy-TreeFile -SourcePath $file.FullName -TargetPath (Join-Path $root.dir $relativePath) -Label $installedPath -Record $hashesByRoot[$root.dir] -RecordKey $relativePath -PreviousHash $(if ($previousByRoot[$root.dir] -and $previousByRoot[$root.dir].Contains($relativePath)) { $previousByRoot[$root.dir][$relativePath] } else { '' })
        }
        $allCopied = $true
    }
    finally {
        # a copy that stopped the run still leaves a record of what is on disk, so uninstall and the next run know it
        if (-not $allCopied -and -not $DryRun) {
            foreach ($root in $roots) { Save-CopiedRecord $root.dir $hashesByRoot[$root.dir] $previousByRoot[$root.dir] }
        }
    }
    # the files the repo dropped stay recorded until Move-RetiredTreeFile runs, after the config merge
    if (-not $DryRun) {
        foreach ($root in $roots) { Save-CopiedRecord $root.dir $hashesByRoot[$root.dir] $previousByRoot[$root.dir] }
    }
    $script:TreeCopy = [ordered]@{ roots = $roots; hashesByRoot = $hashesByRoot; mergedFiles = $mergedFiles }
}

# The second half of the tree step: what the repo dropped goes (Move-RetiredRepoFile). While the config merge left
# something alone, a config of the PC may still name such a file, so only plugins go: OpenCode loads them by their
# place, and a kept one would run beside its successor.
function Move-RetiredTreeFile([bool]$ConfigApplied) {
    if (-not $TreeCopy) { return }
    foreach ($root in $TreeCopy.roots) {
        # A merged file (written by the client's own merge step) is never retired, even if an older record lists it.
        $keptPaths = if ($root.prefix -eq '') { $TreeCopy.mergedFiles } else { @() }
        $onlyUnder = if ($ConfigApplied) { '' } else { 'plugins\' }
        Move-RetiredRepoFile -TargetDir $root.dir -RepoHashes $TreeCopy.hashesByRoot[$root.dir] -KeepPaths $keptPaths -RootPrefix $root.prefix -OnlyUnder $onlyUnder
    }
}

# repo-files.json after a tree copy that did not finish: the earlier record, with the files copied this time on top.
function Save-CopiedRecord([string]$TargetDir, [System.Collections.IDictionary]$CopiedHashes, $Previous) {
    $manifest = [ordered]@{}
    if ($Previous) { foreach ($relativePath in $Previous.Keys) { $manifest[$relativePath] = $Previous[$relativePath] } }
    foreach ($relativePath in $CopiedHashes.Keys) { $manifest[$relativePath] = $CopiedHashes[$relativePath] }
    if ($manifest.Count -eq 0) { return }
    Save-RecordFile (Join-Path $TargetDir $OwnManifestName) $manifest
}

# Rewritten only when the content changed.
function Save-RecordFile([string]$Path, [System.Collections.IDictionary]$Manifest) {
    $manifestText = (($Manifest | ConvertTo-Json -Depth 50) -replace "`r`n", "`n") + "`n"
    if ((Test-Path -LiteralPath $Path) -and ((Get-Content -LiteralPath $Path -Raw) -ceq $manifestText)) { return }
    Write-Utf8LfFile $Path $manifestText
}

# Puts the SHA-256 of the file as installed into $Record[$RecordKey] (the source is hashed once). A client may define
# Get-ClientTreeFileText <source> <target>: for a file it installs with a per-PC change it returns @{ Text; Note }
# (the text to install and a line to print when it is written), else $null; the copy then compares and writes that text.
# $PreviousHash: what the earlier run recorded for the file; a backup of the file is pruned only when it holds that
# text or the repo's (anything else in it is this PC's own edit); a target that still holds that text gets no backup.
function Copy-TreeFile([string]$SourcePath, [string]$TargetPath, [string]$Label, [System.Collections.IDictionary]$Record, [string]$RecordKey, [string]$PreviousHash = '') {
    $override = if (Get-Command Get-ClientTreeFileText -CommandType Function -ErrorAction SilentlyContinue) { Get-ClientTreeFileText $SourcePath $TargetPath } else { $null }
    $sourceHash = if ($override) { [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.UTF8Encoding]::new($false).GetBytes($override.Text))) } else { (Get-FileHash -LiteralPath $SourcePath -Algorithm SHA256).Hash }
    $targetExists = Test-Path -LiteralPath $TargetPath
    # a different length means different content: the target is hashed only when the lengths match
    $sourceLength = if ($override) { [Text.UTF8Encoding]::new($false).GetByteCount($override.Text) } else { (Get-Item -LiteralPath $SourcePath).Length }
    if ($targetExists -and $sourceLength -eq (Get-Item -LiteralPath $TargetPath).Length -and (Get-FileHash -LiteralPath $TargetPath -Algorithm SHA256).Hash -eq $sourceHash) {
        $Record[$RecordKey] = $sourceHash
        $Counts.unchanged++
        return
    }
    $state = if ($targetExists) { 'replaced' } else { 'created' }
    # A target that still holds the installer's own earlier text (in git history) needs no backup: nothing of the PC is in it.
    $holdsOwnText = $targetExists -and $PreviousHash -and (Get-FileHash -LiteralPath $TargetPath -Algorithm SHA256).Hash -eq $PreviousHash
    if (-not $holdsOwnText) {
        Backup-File $TargetPath -OwnHash @($PreviousHash, $sourceHash) -KeepOwnEdit
        if ($targetExists) { $Counts['backedUp']++ }
    }
    if (-not $DryRun) {
        $bytes = if ($override) { [Text.UTF8Encoding]::new($false).GetBytes($override.Text) } else { [IO.File]::ReadAllBytes($SourcePath) }
        Write-RawFile $TargetPath $bytes
    }
    # recorded only now: a copy that failed must not count as installed
    $Record[$RecordKey] = $sourceHash
    $Counts[$state]++
    Write-Change $state $Label
    if ($override -and $override.Note -and -not $DryRun) { Write-Output $override.Note }
}

# Each target folder's repo-files.json records each repo file installed there with its hash, so a later run touches
# only its own files. A file the repo has since removed goes too (as a backup copy), unless it was changed on this
# PC; files that never came from the repo are never touched.
# $RepoHashes: each repo file installed in the folder (relative path) with its SHA-256 (what Copy-TreeFile recorded).
# $RootPrefix: the root's manifest prefix (Codex: skills\), so a printed path reads like the lines of Copy-TreeFile.
function Move-RetiredRepoFile([string]$TargetDir, [System.Collections.IDictionary]$RepoHashes, [string[]]$KeepPaths = @(), [string]$RootPrefix = '', [string]$OnlyUnder = '') {
    $manifestPath = Join-Path $TargetDir $OwnManifestName
    $previous = Read-OwnJsonFile $manifestPath
    $manifest = [ordered]@{}
    foreach ($relativePath in $RepoHashes.Keys) { $manifest[$relativePath] = $RepoHashes[$relativePath] }
    if ($previous) {
        foreach ($relativePath in @($previous.Keys | Where-Object { $_ -notin $RepoHashes.Keys -and $_ -notin $KeepPaths })) {
            $targetPath = Join-Path $TargetDir $relativePath
            # a record that names a path outside its folder is not followed, and the entry goes from the record
            if (-not (Test-PathInside $targetPath $TargetDir)) {
                $ManualSteps.Add("$manifestPath names $relativePath, which is outside $TargetDir`: it was left alone and dropped from the record")
                continue
            }
            if (-not (Test-Path -LiteralPath $targetPath)) { continue }
            if ($OnlyUnder -and -not "$RootPrefix$relativePath".StartsWith($OnlyUnder, [StringComparison]::OrdinalIgnoreCase)) {
                $manifest[$relativePath] = $previous[$relativePath]
                continue
            }
            if ((Get-FileHash -LiteralPath $targetPath -Algorithm SHA256).Hash -ne $previous[$relativePath]) {
                $ManualSteps.Add("$targetPath was removed from the repo but changed on this PC, so it stayed; delete it if unneeded")
                # still recorded, so the notice comes back each run and uninstall -RemoveChanged finds the file
                $manifest[$relativePath] = $previous[$relativePath]
                continue
            }
            if (-not $DryRun) {
                Move-Item -LiteralPath $targetPath -Destination "$targetPath.bak-$Timestamp" -Force
                Clear-OlderBackup $targetPath -OwnHash @($previous[$relativePath]) -KeepOwnEdit
            }
            # by key: a caller's counters may lack it
            $Counts['removed']++
            Write-Change 'removed (backed up)' "$RootPrefix$relativePath"
        }
    }
    if (-not $DryRun) { Save-RecordFile $manifestPath $manifest }
}

# --- the record of what the merges wrote

# The record with $Incoming added: objects key by key, so a key the repo has dropped since stays known; the lists at
# $UnionPaths (dotted keys) as a union; the repo's newest value everywhere else.
function Add-RecordedValue($Recorded, $Incoming, [string]$Path, [string[]]$UnionPaths) {
    if ($Incoming -is [System.Collections.IDictionary]) {
        $result = Merge-Dictionary $Recorded ([ordered]@{})
        foreach ($key in @($Incoming.Keys)) {
            $childPath = if ($Path) { "$Path.$key" } else { "$key" }
            $result[$key] = Add-RecordedValue $(if ($result.Contains($key)) { , $result[$key] }) $Incoming[$key] $childPath $UnionPaths
        }
        return $result
    }
    if ($Path -in $UnionPaths -and $Incoming -is [System.Collections.IList]) { return , (Merge-UniqueList $Recorded $Incoming) }
    return , $Incoming
}

# What of the repo part ($Incoming) the PC had already ($Live, before the merge): returns the equal values and list items;
# $Replaced collects the other values by dotted path ('' for one that is not one plain value or may be a secret). An
# entry below one of $EntryPaths (an MCP server, an agent) counts as one value.
function Get-OwnValue($Live, $Incoming, [string]$Path, [string[]]$EntryPaths, $Replaced, [bool]$IsEntry = $false) {
    if (-not $IsEntry -and $Incoming -is [System.Collections.IDictionary] -and $Live -is [System.Collections.IDictionary]) {
        $kept = [System.Management.Automation.OrderedHashtable]::new()
        foreach ($key in @($Incoming.Keys | Where-Object { $Live.Contains($_) })) {
            $childPath = if ($Path) { "$Path.$key" } else { "$key" }
            $child = Get-OwnValue $Live[$key] $Incoming[$key] $childPath $EntryPaths $Replaced ($Path -in $EntryPaths)
            if ($null -ne $child) { $kept[$key] = $child }
        }
        if ($kept.Count -gt 0) { return $kept }
        return $null
    }
    if (-not $IsEntry -and $Incoming -is [System.Collections.IList] -and $Live -is [System.Collections.IList]) {
        $repoItems = @($Incoming | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress })
        $kept = @($Live | Where-Object { (ConvertTo-Json -InputObject $_ -Depth 50 -Compress) -cin $repoItems })
        if ($kept.Count -gt 0) { return , $kept }
        return $null
    }
    if ((ConvertTo-Json -InputObject $Live -Depth 50 -Compress) -ceq (ConvertTo-Json -InputObject $Incoming -Depth 50 -Compress)) { return , $Incoming }
    $isPlain = $Live -isnot [System.Collections.IDictionary] -and $Live -isnot [System.Collections.IList]
    $Replaced[$Path] = if ($isPlain -and $Path -notmatch $SecretNamePattern) { "$Live" } else { '' }
    return $null
}

# The record's key for the configs a first install had to leave alone (Add-PendingBefore).
$PendingBeforeKey = 'pendingBefore'
# The record entries Clear-DroppedRepoValue took a value out of ("<config dir>|<label>"), for Save-RepoRecord.
$ReducedRecords = @{}

# A config the first install left alone (it could not be read) holds only the PC's own values until an install merges it:
# the record names it, so that install records what it held.
function Add-PendingBefore([string]$Label) {
    if ($DryRun -or -not $IsFirstInstall) { return }
    $path = Join-Path $ConfigDir $RepoRecordName
    $record = Read-OwnJsonFile $path
    if ($record -isnot [System.Collections.IDictionary]) { $record = [ordered]@{} }
    $record[$PendingBeforeKey] = @(@($record[$PendingBeforeKey]) + $Label | Where-Object { $_ } | Select-Object -Unique)
    Save-RecordFile $path $record
}

# True when no install has merged this config yet, so all it holds is the PC's own.
function Test-FirstMerge([string]$Label) {
    if ($IsFirstInstall) { return $true }
    $record = Read-OwnJsonFile (Join-Path $ConfigDir $RepoRecordName)
    return $record -is [System.Collections.IDictionary] -and $Label -in @($record[$PendingBeforeKey])
}

# Adds what a merge just wrote into $Label to the config dir's record (a dry run writes nothing). On the config's first
# merge also what the PC had of it before ($LiveJson, the config as it was), the list items the merge dropped ($Dropped,
# by dotted path), the other values it took away ($Removed) and further values of the PC's own ($Own).
function Save-RepoRecord([string]$Label, $Incoming, [string[]]$UnionPaths = @(), [string]$LiveJson = '', [string[]]$EntryPaths = @(), $Dropped = $null, $Removed = $null, $Own = $null) {
    if ($DryRun) { return }
    $isFirstMerge = Test-FirstMerge $Label
    $path = Join-Path $ConfigDir $RepoRecordName
    $record = Read-OwnJsonFile $path
    if ($record -isnot [System.Collections.IDictionary]) { $record = [ordered]@{} }
    # the config was written without the values the repo dropped, so they leave the record now
    $reducedKey = "$ConfigDir|$Label"
    if ($ReducedRecords.ContainsKey($reducedKey)) { $record[$Label] = $ReducedRecords[$reducedKey]; $ReducedRecords.Remove($reducedKey) }
    $record[$Label] = Add-RecordedValue $(if ($record.Contains($Label)) { $record[$Label] }) $Incoming '' $UnionPaths
    if ($isFirstMerge) {
        if (-not $record.Contains('before')) { $record['before'] = [ordered]@{} }
        if (-not $record['before'].Contains($Label)) {
            $replaced = [ordered]@{}
            $live = ConvertFrom-JsonText $LiveJson
            $kept = if ($live) { Get-OwnValue $live $Incoming '' $EntryPaths $replaced }
            if ($Own -and $Own.Count -gt 0) { $kept = Merge-Dictionary $kept $Own }
            if ($Removed) { foreach ($name in @($Removed.Keys)) { $replaced[$name] = $Removed[$name] } }
            $record['before'][$Label] = [ordered]@{ kept = $kept; dropped = $Dropped; replaced = $replaced }
        }
        $stillPending = @(@($record[$PendingBeforeKey]) | Where-Object { $_ -and $_ -ne $Label })
        if ($stillPending.Count -gt 0) { $record[$PendingBeforeKey] = $stillPending } else { $record.Remove($PendingBeforeKey) }
    }
    $text = (($record | ConvertTo-Json -Depth 50) -replace "`r`n", "`n") + "`n"
    if ((Read-TextFile $path) -replace "`r`n", "`n" -cne $text) { Write-Utf8LfFile $path $text }
}

# True when two parsed config values are the same, whatever the order of their keys.
function Test-SameConfigValue($First, $Second) {
    if ($First -is [System.Collections.IDictionary] -and $Second -is [System.Collections.IDictionary]) {
        if ($First.Count -ne $Second.Count) { return $false }
        foreach ($key in @($First.Keys)) {
            if (-not $Second.Contains($key) -or -not (Test-SameConfigValue $First[$key] $Second[$key])) { return $false }
        }
        return $true
    }
    return (ConvertTo-Json -InputObject $First -Depth 50 -Compress) -ceq (ConvertTo-Json -InputObject $Second -Depth 50 -Compress)
}

# What an earlier install wrote into $Label and the repo no longer holds leaves the live config ($Live, changed in
# place), so a removed setting does not stay here and go back into the repo with this PC's next sync. Only a value that
# is still what was written goes, never one the PC had before the first install, and without a record nothing does.
# Rules (dotted paths): mapPaths = objects whose entries go one by one even when the repo dropped the whole object;
# listPaths = lists whose items go one by one; warnPaths = lists whose dropped items are only named; keptPaths = values
# the repo leaves out on purpose (secrets).
function Clear-DroppedRepoValue($Live, [string]$Label, $Incoming, [System.Collections.IDictionary]$Rules) {
    $record = Read-OwnJsonFile (Join-Path $ConfigDir $RepoRecordName)
    if ($record -isnot [System.Collections.IDictionary] -or $record[$Label] -isnot [System.Collections.IDictionary]) { return }
    $own = $null
    if ($record['before'] -is [System.Collections.IDictionary] -and $record['before'][$Label] -is [System.Collections.IDictionary]) { $own = $record['before'][$Label]['kept'] }
    Clear-DroppedEntry $Live $record[$Label] $Incoming $own '' ($Rules + @{ label = $Label })
    # a dropped value leaves the record too (set again on this PC, it is the PC's own), but only once the config is
    # written without it (Save-RepoRecord): after a write that failed the next run takes it out
    $ReducedRecords["$ConfigDir|$Label"] = $record[$Label]
}

function Clear-DroppedEntry($Live, $Written, $Incoming, $Own, [string]$Path, [System.Collections.IDictionary]$Rules) {
    if ($Live -isnot [System.Collections.IDictionary]) { return }
    foreach ($key in @($Written.Keys | Where-Object { $Live.Contains($_) })) {
        $childPath = if ($Path) { "$Path.$key" } else { "$key" }
        if ($childPath -in $Rules['keptPaths']) { continue }
        $inRepo = $Incoming -is [System.Collections.IDictionary] -and $Incoming.Contains($key)
        $isOwn = $Own -is [System.Collections.IDictionary] -and $Own.Contains($key)
        $isObject = $Live[$key] -is [System.Collections.IDictionary] -and $Written[$key] -is [System.Collections.IDictionary]
        $goesByEntry = $isObject -and ($inRepo -or $childPath -in $Rules['mapPaths'])
        # a value that holds a kept one stays whole, unless its entries are looked at one by one
        if (-not $goesByEntry -and @($Rules['keptPaths'] | Where-Object { $_ -and $_.StartsWith("$childPath.") }).Count -gt 0) { continue }
        if ($childPath -in $Rules['listPaths']) {
            Clear-DroppedItem $Live $Written $key @(if ($inRepo) { $Incoming[$key] }) @(if ($isOwn) { $Own[$key] }) $childPath $Rules
            continue
        }
        if ($goesByEntry) {
            Clear-DroppedEntry $Live[$key] $Written[$key] $(if ($inRepo) { $Incoming[$key] }) $(if ($isOwn) { $Own[$key] }) $childPath $Rules
            if (-not $inRepo -and $Live[$key].Count -eq 0) { $Live.Remove($key) }
            continue
        }
        if ($inRepo -or $isOwn -or -not (Test-SameConfigValue $Live[$key] $Written[$key])) { continue }
        $Live.Remove($key)
        $Written.Remove($key)
        Write-Output "removed (the repo dropped it): $($Rules['label']) $childPath"
    }
}

# Clear-DroppedEntry for a list: the written items that neither the repo holds nor the PC had before.
function Clear-DroppedItem($Live, $Written, [string]$Key, $RepoItems, $OwnItems, [string]$Path, [System.Collections.IDictionary]$Rules) {
    if ($Live[$Key] -isnot [System.Collections.IList]) { return }
    $staying = @(@($RepoItems) + @($OwnItems) | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress })
    $liveItems = @($Live[$Key] | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress })
    $dropped = @(@($Written[$Key]) | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress } | Where-Object { $_ -cnotin $staying -and $_ -cin $liveItems })
    if ($dropped.Count -eq 0) { return }
    # a deny or ask rule protects: taking it away is the person's choice (decision D-06)
    if ($Path -in $Rules['warnPaths']) {
        foreach ($item in $dropped) { Write-Output "note: $($Rules['label']) $Path still has $item, which the repo no longer holds: remove it by hand if it is not wanted" }
        return
    }
    $Live[$Key] = [object[]]@($Live[$Key] | Where-Object { (ConvertTo-Json -InputObject $_ -Depth 50 -Compress) -cnotin $dropped })
    $Written[$Key] = [object[]]@($Written[$Key] | Where-Object { (ConvertTo-Json -InputObject $_ -Depth 50 -Compress) -cnotin $dropped })
    foreach ($item in $dropped) { Write-Output "removed (the repo dropped it): $($Rules['label']) $Path $item" }
}

# --- JSON merge helpers

# The text as bash reads it inside a double-quoted string: a double quote, a dollar sign or a backtick would otherwise
# end the string or start an expansion (a config dir with a dollar sign in it would make every hook fail), and a
# backslash before one of those or before another backslash would be taken for an escape; any other backslash stays.
function ConvertTo-BashDoubleQuoted([string]$Text) {
    return $Text -replace '(\\(?=[\\"$`])|["$`])', '\$1'
}

# Puts this PC's config-dir path back where sync.ps1 wrote tokens (in values and in object keys). -BashCommand: the
# values of keys named command run in Git Bash inside double quotes (Claude Code's hooks and status line), so the
# paths put there are escaped for that.
function ConvertFrom-PortableNode($Node, [switch]$BashCommand) {
    if ($Node -is [string]) { return Expand-PortableToken $Node -BashQuoted:$BashCommand }
    if ($Node -is [System.Collections.IDictionary]) {
        $copy = [System.Management.Automation.OrderedHashtable]::new()
        foreach ($key in @($Node.Keys)) {
            $isCommand = $BashCommand -and $key -eq 'command' -and $Node[$key] -is [string]
            $copy[(ConvertFrom-PortableNode $key)] = if ($isCommand) { Expand-PortableToken $Node[$key] -BashQuoted } else { ConvertFrom-PortableNode $Node[$key] -BashCommand:$BashCommand }
        }
        return $copy
    }
    if ($Node -is [System.Collections.IList]) {
        $list = [System.Collections.Generic.List[object]]::new()
        foreach ($item in $Node) { $list.Add((ConvertFrom-PortableNode $item -BashCommand:$BashCommand)) }
        return , $list
    }
    return $Node
}

# A Windows path as Git Bash writes it: C:\Users\me -> /c/Users/me; a path without a drive only gets forward slashes.
function Get-BashPath([string]$Path) {
    $forward = $Path.Replace('\', '/')
    if ($forward -notmatch '^[A-Za-z]:/') { return $forward }
    return "/$($forward.Substring(0, 1).ToLowerInvariant())$($forward.Substring(2))"
}

function Expand-PortableToken([string]$Text, [switch]$BashQuoted) {
    $configForward = $ConfigDir.Replace('\', '/')
    $configBackward = $ConfigDir.Replace('/', '\')
    $homeForward = $HOME.Replace('\', '/')
    $homeBackward = $HOME.Replace('/', '\')
    $configBash = Get-BashPath $ConfigDir
    $homeBash = Get-BashPath $HOME
    $configDoubled = $configBackward.Replace('\', '\\')
    $homeDoubled = $homeBackward.Replace('\', '\\')
    if ($BashQuoted) {
        $configBash = ConvertTo-BashDoubleQuoted $configBash
        $homeBash = ConvertTo-BashDoubleQuoted $homeBash
        # the doubled backslashes are what bash reads as single ones already
        $configDoubled = $configDoubled -replace '(["$`])', '\$1'
        $homeDoubled = $homeDoubled -replace '(["$`])', '\$1'
        $configForward = ConvertTo-BashDoubleQuoted $configForward
        $configBackward = ConvertTo-BashDoubleQuoted $configBackward
        $homeForward = ConvertTo-BashDoubleQuoted $homeForward
        $homeBackward = ConvertTo-BashDoubleQuoted $homeBackward
    }
    $expanded = $Text.Replace($ForwardToken, $configForward).Replace($BackslashToken, $configBackward).Replace($HomeForwardToken, $homeForward).Replace($HomeBackslashToken, $homeBackward)
    return $expanded.Replace($DoubledToken, $configDoubled).Replace($BashToken, $configBash).Replace($HomeDoubledToken, $homeDoubled).Replace($HomeBashToken, $homeBash)
}

# The existing entries with the incoming ones on top. Keys that differ only in letter case stay apart, except that an
# incoming key replaces an existing spelling of it that the incoming side lacks (env names ignore case on Windows).
function Merge-Dictionary($Existing, $Incoming) {
    $merged = [System.Management.Automation.OrderedHashtable]::new()
    if ($Existing -is [System.Collections.IDictionary]) { foreach ($key in @($Existing.Keys)) { $merged[$key] = $Existing[$key] } }
    $incomingKeys = @($Incoming.Keys)
    foreach ($key in $incomingKeys) {
        foreach ($otherSpelling in @($merged.Keys | Where-Object { $_ -ieq $key -and $_ -cnotin $incomingKeys })) { $merged.Remove($otherSpelling) }
        $merged[$key] = $Incoming[$key]
    }
    return $merged
}

# --- Claude Code's hook commands (its install.ps1 and sync.ps1 tell the repo's own the same way)

# The repo's own hook handlers are recognised by their installed path: "<config dir>/hooks/cc/ (settings.json writes
# node "<CFG>/hooks/cc/<hook>.js"), so a hooks/cc/ folder of the PC's own elsewhere is not taken for the repo's.
$OwnHookFolder = 'hooks/cc/'

# True when a command names a script of the repo's hook folder, with the config dir written as it is or escaped for bash
# (a dollar sign in it is written \$).
function Test-OwnHookCommand([string]$Command) {
    $ownFolder = $ConfigDir.Replace('\', '/').TrimEnd('/') + '/' + $OwnHookFolder
    $commandText = $Command.Replace('\', '/')
    foreach ($folder in @($ownFolder, (ConvertTo-BashDoubleQuoted $ownFolder))) {
        if ($commandText.IndexOf('"' + $folder.Replace('\', '/'), [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { return $true }
    }
    return $false
}

# --- Codex's config.toml (clients/codex install.ps1 and sync.ps1)

# Runs tools/toml-merge.mjs with its two streams apart, because Node's own warnings go to stderr and would break the
# JSON on stdout. result: the parsed answer; failure: why there is none ($null when it worked).
function Invoke-TomlMerge([string[]]$Arguments) {
    $PSNativeCommandUseErrorActionPreference = $false
    $lines = @(& node (Join-Path $RepoDir 'tools\toml-merge.mjs') @Arguments 2>&1)
    $exitCode = $LASTEXITCODE
    $output = @($lines | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
    $errorText = @($lines | Where-Object { $_ -is [System.Management.Automation.ErrorRecord] } | ForEach-Object { "$_" }) -join ' '
    $result = $null
    try { $result = $output | ConvertFrom-Json -AsHashtable } catch { Write-Verbose "no JSON: $($_.Exception.Message)" }
    if ($exitCode -eq 0 -and $result) { return [ordered]@{ result = $result; failure = $null } }
    # a file it cannot read gives one { error } line; anything else is shown as it came
    $failure = if ($result) { $result['error'] }
    if (-not $failure) { $failure = "toml-merge.mjs $($Arguments[0]) failed: $("$errorText $output".Trim() -replace "`n", ' ')" }
    return [ordered]@{ result = $null; failure = $failure }
}

# --- OpenCode's MCP servers (its install.ps1 and sync.ps1 read an OpenCode 1 config the same way)

# A 1.x time-out is one number for the start, the tool catalog and each call; OpenCode 2 names the three.
function ConvertFrom-V1McpTimeout($Timeout) {
    if ($Timeout -is [System.Collections.IDictionary]) { return $Timeout }
    return [ordered]@{ startup = $Timeout; catalog = $Timeout; execution = $Timeout }
}

# The OAuth settings of a server under their OpenCode 2 names; "oauth": false stays.
function ConvertFrom-V1McpOAuth($OAuth) {
    if ($OAuth -isnot [System.Collections.IDictionary]) { return $OAuth }
    $newKeys = @{ clientId = 'client_id'; clientSecret = 'client_secret'; callbackPort = 'callback_port'; redirectUri = 'redirect_uri' }
    $converted = [ordered]@{}
    foreach ($key in @($OAuth.Keys)) {
        $newKey = if ($newKeys.ContainsKey($key)) { $newKeys[$key] } else { $key }
        $converted[$newKey] = $OAuth[$key]
    }
    return $converted
}

# An OpenCode 1 mcp server entry as OpenCode 2 writes it: "enabled" becomes its inverse "disabled".
function ConvertFrom-V1McpServer($Server) {
    if ($Server -isnot [System.Collections.IDictionary]) { return $Server }
    $entry = [ordered]@{}
    foreach ($key in @($Server.Keys)) {
        switch ($key) {
            'enabled' { $entry['disabled'] = -not [bool]$Server[$key] }
            'oauth' { $entry['oauth'] = ConvertFrom-V1McpOAuth $Server[$key] }
            'timeout' { $entry['timeout'] = ConvertFrom-V1McpTimeout $Server[$key] }
            default { $entry[$key] = $Server[$key] }
        }
    }
    return $entry
}

# OpenCode 2 keeps servers under mcp.servers; OpenCode 1 kept them directly under mcp. Both count: on a name in both
# places mcp.servers wins, as in OpenCode, and an entry that only holds "enabled" is no server.
function Get-McpServerMap($Mcp) {
    # OpenCode tells server names apart by letter case, which [ordered]@{} does not
    $servers = [System.Management.Automation.OrderedHashtable]::new()
    if ($Mcp -isnot [System.Collections.IDictionary]) { return $servers }
    if ($Mcp['servers'] -is [System.Collections.IDictionary]) {
        foreach ($name in @($Mcp['servers'].Keys)) { $servers[$name] = $Mcp['servers'][$name] }
    }
    foreach ($name in @($Mcp.Keys | Where-Object { $_ -notin @('servers', 'timeout') })) {
        $entry = $Mcp[$name]
        $isSwitchOnly = $entry -is [System.Collections.IDictionary] -and $entry.Count -eq 1 -and $entry.Contains('enabled')
        if ($isSwitchOnly -or $servers.Contains($name)) { continue }
        $servers[$name] = ConvertFrom-V1McpServer $entry
    }
    return $servers
}

# The "mcp" object in its OpenCode 2 form.
function ConvertFrom-V1Mcp($Mcp) {
    $converted = [ordered]@{}
    if ($Mcp.Contains('timeout')) { $converted['timeout'] = ConvertFrom-V1McpTimeout $Mcp['timeout'] }
    $converted['servers'] = Get-McpServerMap $Mcp
    return $converted
}

# What a meta file (copilot.meta.json, opencode.meta.json) records as secret under a list path (ListPath
# mcpServers.ctx.args, meta paths mcpServers.ctx.args.2): flags = the flag names it records in the secretListFlags map
# (--api-key, API_KEY), found in the PC's list by name; index = the positions of the paths without a flag name (an old
# meta, or a bare token item), taken as they are.
function Get-SecretListSpec([string]$MetaPath, [string]$MetaKey, [string]$ListPath) {
    $spec = [ordered]@{ index = @(); flags = @() }
    $meta = Read-JsonFile $MetaPath
    if (-not $meta -or -not $meta.Contains($MetaKey)) { return $spec }
    $pattern = '^' + [regex]::Escape($ListPath) + '\.(\d+)$'
    $flagMap = if ($meta['secretListFlags'] -is [System.Collections.IDictionary]) { $meta['secretListFlags'] } else { @{} }
    $index = [System.Collections.Generic.List[int]]::new()
    $flags = [System.Collections.Generic.List[string]]::new()
    foreach ($path in @($meta[$MetaKey] | Where-Object { $_ -match $pattern })) {
        $flag = if ($flagMap.Contains($path)) { "$($flagMap[$path])" } else { '' }
        if ($flag) { if ($flag -notin $flags) { $flags.Add($flag) } }
        else { $index.Add([int][regex]::Match($path, $pattern).Groups[1].Value) }
    }
    $spec.index = $index.ToArray()
    $spec.flags = $flags.ToArray()
    return $spec
}

# {env:NAME} and {file:path} only name where a value comes from; they hold no secret themselves.
$ReferencePattern = '\{(env|file):[^}]*\}'

# True when the value of a secret-named flag or name=value item is more than a reference: {env:NAME}/{file:path}
# hold no secret, nor do a header name before them (Authorization:) or a Bearer/Basic word.
function Test-SecretArgumentValue([string]$Value) {
    $rest = ([regex]::Replace($Value, $ReferencePattern, '')).Trim()
    $rest = ($rest -replace '^[A-Za-z0-9-]+:\s*', '').Trim()
    $rest = ($rest -replace '(?i)^(Bearer|Basic)\b', '').Trim()
    return $rest.Length -gt 0
}

# The positions in a list of the items a secret flag stands for: the flag and the item after it, or a --flag=value item;
# only those whose value is more than a reference (the ones sync took out), as sync.ps1 counts them. -AnyValue also
# takes a reference value ({env:NAME}): the way a PC holds its key as a reference. A word without dashes (the NAME of a
# NAME=value item) is no flag in a pair (sync never reads it as one): the bare NAME item alone is the passthrough form.
function Find-SecretFlagPosition($List, [string]$Flag, [switch]$AnyValue) {
    $positions = [System.Collections.Generic.List[int]]::new()
    for ($position = 0; $position -lt $List.Count; $position++) {
        if ($List[$position] -isnot [string]) { continue }
        if (-not $Flag.StartsWith('-') -and $List[$position] -ceq $Flag) { $positions.Add($position) }
        elseif ($List[$position] -ceq $Flag) {
            $next = if ($position + 1 -lt $List.Count) { $List[$position + 1] } else { $null }
            if ($next -is [string] -and -not $next.StartsWith('-') -and ($AnyValue -or (Test-SecretArgumentValue $next))) { $positions.Add($position); $positions.Add($position + 1); $position++ }
        }
        elseif ($List[$position].StartsWith("$Flag=", [StringComparison]::Ordinal) -and ($AnyValue -and $List[$position].Length -gt $Flag.Length + 1 -or (Test-SecretArgumentValue $List[$position].Substring($Flag.Length + 1)))) { $positions.Add($position) }
    }
    return $positions.ToArray()
}

# The list a merge writes: the PC's own when sync took secret items out of it (their positions: the spec's indexes and
# the places of its flags) and, without them, it is the repo's list, so install keeps the PC's key; else the repo's list.
function Resolve-SecretList($PcList, $RepoList, $Spec) {
    # the commas keep a list of one item or none a list
    if (($Spec.index.Count + $Spec.flags.Count) -eq 0 -or $PcList -isnot [System.Collections.IList]) { return , $RepoList }
    $secretPositions = @($Spec.index) + @($Spec.flags | ForEach-Object { Find-SecretFlagPosition $PcList $_ })
    $rest = @(for ($position = 0; $position -lt $PcList.Count; $position++) { if ($position -notin $secretPositions) { $PcList[$position] } })
    $sameAsRepo = (ConvertTo-Json -InputObject $rest -Compress -Depth 50) -ceq (ConvertTo-Json -InputObject @($RepoList) -Compress -Depth 50)
    if ($sameAsRepo) { return , $PcList }
    # the PC may hold its key as a reference ({env:NAME}): leave out every occurrence of the flags on both sides
    $restWithoutFlags = Get-ListWithoutFlag $rest $Spec.flags
    $repoWithoutFlags = Get-ListWithoutFlag @($RepoList) $Spec.flags
    if ((ConvertTo-Json -InputObject $restWithoutFlags -Compress -Depth 50) -ceq (ConvertTo-Json -InputObject $repoWithoutFlags -Compress -Depth 50)) { return , $PcList }
    return , $RepoList
}

# A list without the pairs and --flag=value items of the given flags, whatever their value.
function Get-ListWithoutFlag($List, $Flags) {
    $positions = @($Flags | ForEach-Object { Find-SecretFlagPosition $List $_ -AnyValue })
    return @(for ($position = 0; $position -lt $List.Count; $position++) { if ($position -notin $positions) { $List[$position] } })
}

# The flag a meta file's secretListFlags map records for a dotted path ('' for none, or an old meta).
function Get-SecretListFlag($Meta, [string]$DottedPath) {
    if ($Meta['secretListFlags'] -isnot [System.Collections.IDictionary] -or -not $Meta['secretListFlags'].Contains($DottedPath)) { return '' }
    return "$($Meta['secretListFlags'][$DottedPath])"
}

# True when the dotted path (mcpServers.x.headers.Authorization, mcpServers.x.args.2) names a value in a parsed config;
# a list item path with a recorded flag counts as set when the list holds that flag with its value, wherever it stands.
# A flag also counts as set when the list holds more occurrences of it (any non-flag value, a reference too) than the
# repo copy of the config ($RepoConfig) does: the PC's own setting, not the repo's.
function Test-ConfigPathSet($Config, [string]$DottedPath, [string]$Flag = '', $RepoConfig = $null) {
    $parts = @($DottedPath -split '\.')
    $lastIsIndex = $parts.Count -gt 1 -and $parts[-1] -match '^\d+$'
    $walk = if ($Flag -and $lastIsIndex) { $parts | Select-Object -SkipLast 1 } else { $parts }
    $found = Get-ConfigNode $Config $walk
    if (-not $found.found) { return $false }
    if (-not ($Flag -and $lastIsIndex)) { return $true }
    $node = $found.node
    if ($node -isnot [System.Collections.IList]) { return $false }
    if (@(Find-SecretFlagPosition $node $Flag).Count -gt 0) { return $true }
    $repoFound = Get-ConfigNode $RepoConfig $walk
    $repoList = if ($repoFound.found -and $repoFound.node -is [System.Collections.IList]) { $repoFound.node } else { @() }
    return @(Find-SecretFlagPosition $node $Flag -AnyValue).Count -gt @(Find-SecretFlagPosition $repoList $Flag -AnyValue).Count
}

# How many of the path parts, from the first on, name one key of the node: a key can hold dots itself (an MCP server
# io.example.docs), and the dotted path was split at each of them, so the longest run counts. 1 for a list index, 0 for none.
function Get-KeyPartCount($Node, [string[]]$Parts) {
    $index = 0
    if ($Node -is [System.Collections.IList]) { return [int]([int]::TryParse($Parts[0], [ref]$index) -and $index -ge 0 -and $index -lt $Node.Count) }
    if ($Node -isnot [System.Collections.IDictionary]) { return 0 }
    for ($length = $Parts.Count; $length -gt 0; $length--) {
        if ($Node.Contains((@($Parts | Select-Object -First $length) -join '.'))) { return $length }
    }
    return 0
}

# The node a list of path parts reaches in a parsed config: @{ found; node }.
function Get-ConfigNode($Config, $Parts) {
    $node = $Config
    $rest = @($Parts)
    while ($rest.Count -gt 0) {
        $length = Get-KeyPartCount $node $rest
        if ($length -eq 0) { return @{ found = $false; node = $null } }
        if ($node -is [System.Collections.IList]) { $node = $node[[int]$rest[0]] }
        else { $node = $node[(@($rest | Select-Object -First $length) -join '.')] }
        $rest = @($rest | Select-Object -Skip $length)
    }
    return @{ found = $true; node = $node }
}

function Merge-UniqueList($Existing, $Incoming) {
    $list = [System.Collections.Generic.List[object]]::new()
    foreach ($item in @($Existing) + @($Incoming)) { if ($null -ne $item -and -not $list.Contains($item)) { $list.Add($item) } }
    return , $list
}

# The end of a tool's output: winget puts its reason last, after its license notice and progress lines.
function Get-TextTail([string]$Text, [int]$Length = 200) {
    $trimmed = $Text.Trim()
    return $trimmed.Substring([Math]::Max(0, $trimmed.Length - $Length))
}

# True when a value is set in the given env map (a config's env block), in this process, or for the user or machine.
function Test-EnvValueSet([string]$Name, $Environment = $null) {
    if ($Environment -is [System.Collections.IDictionary] -and $Environment.Contains($Name) -and "$($Environment[$Name])") { return $true }
    foreach ($scope in @('Process', 'User', 'Machine')) {
        if ([Environment]::GetEnvironmentVariable($Name, $scope)) { return $true }
    }
    return $false
}

# A live native config file: its text, the parsed document ($null when missing or empty) and that document as JSON
# before any merge changes it. A file that is not plain JSON (comments, a trailing comma) is reported and $null is
# returned: PowerShell would read it and drop the comments on the rewrite.
function Read-LiveJson([string]$Path, [string]$Label) {
    $live = [ordered]@{ text = ''; document = [ordered]@{}; json = '' }
    if (-not (Test-Path -LiteralPath $Path)) { return $live }
    $live.text = Get-Content -LiteralPath $Path -Raw
    if (-not "$($live.text)".Trim()) { $live.text = ''; return $live }
    try { $live.document = ConvertFrom-JsonText $live.text -Strict }
    catch {
        # the live file has the repo file's name (Codex's hooks.json aside, which its own step adds)
        $UnappliedRepoFiles.Add($Label)
        Add-PendingBefore $Label
        $Issues.Add("$Label on this PC is not plain JSON (comments or a trailing comma?), so it was left alone: remove the comments or the trailing comma from $Path (a rewrite would lose them) and run install.ps1 -Clients $ClientId again")
        return $null
    }
    $live.json = $live.document | ConvertTo-Json -Depth 50
    return $live
}

# Writes a merged native config (after a backup) unless it equals what the PC has.
function Save-MergedJson([string]$Path, $Live, $Merged, [string]$Label) {
    $mergedJson = $Merged | ConvertTo-Json -Depth 50
    if ($Live.text -and $Live.json -ceq $mergedJson) { Write-Output "unchanged: $Label"; return }
    Backup-File $Path -KeepOldest
    if (-not $DryRun) { Write-Utf8LfFile $Path ($mergedJson + "`n") }
    $state = if ($Live.text) { 'merged' } else { 'created' }
    $Counts[$state]++
    Write-Change $state $Label
}

# True when this client's part of the run changed something: a file written, merged or removed, its program installed, or
# the toolkit (which every client uses) changed.
function Test-ClientChanged {
    return ($Counts.created + $Counts.replaced + $Counts.merged + $Counts['removed']) -gt 0 -or $script:ClientProgramChanged -or $script:ToolkitChanged
}

# --- toolkit

# True when the toolkit step changed programs, PATH or a shell profile.
$ToolkitChanged = $false

function Install-Toolkit([string]$SetupScript, [string[]]$ToolIds, [string]$RuntimeVersion, [string]$ToolVersions) {
    Write-Output '--- toolkit (setup.ps1)'
    Assert-NotTestInstall 'the toolkit step'
    if (-not (Test-Path -LiteralPath $SetupScript)) { $Issues.Add('toolkit: setup.ps1 not in the repo'); return }
    $arguments = @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', $SetupScript, '-Only', ($ToolIds -join ','), '-RuntimeVersion', $RuntimeVersion, '-ToolVersions', $ToolVersions)
    if ($DryRun) { $arguments += '-DryRun' }
    $PSNativeCommandUseErrorActionPreference = $false
    # setup.ps1 ends with a "toolkit changed" line when it installed programs or changed PATH or a shell profile.
    & pwsh @arguments | ForEach-Object {
        if ($_ -match '^toolkit changed:') { $script:ProgramChanged = $true; $script:ToolkitChanged = $true }
        $_
    }
    if ($LASTEXITCODE -ne 0) { $Issues.Add("toolkit: setup.ps1 exited with $LASTEXITCODE (see its output above)") }
    # New installs changed the registry PATH; this process keeps its old PATH unless refreshed (keeping its own entries).
    Add-RegistryPathToSession
}

# selection.json "installed": the toolkit items and plugins a run of install.ps1 put on this PC (absent before, present
# after), which are what uninstall.ps1 takes with "all". Added to, never replaced; no names write no empty record.
function Add-InstalledRecord([string[]]$Names) {
    if (@($Names | Where-Object { $_ }).Count -eq 0) { return }
    Invoke-WithStateLock {
        $document = Read-OwnJsonFile $SelectionPath
        if ($document -isnot [System.Collections.IDictionary]) { return }
        $document['installed'] = @(@($document['installed']) + @($Names) | Where-Object { $_ } | Select-Object -Unique)
        Write-Utf8LfFile $SelectionPath (($document | ConvertTo-Json -Depth 5) + "`n")
    }
}

# True when gh is signed in and git has a credential helper (what `gh auth login` then `gh auth setup-git` leave), so
# the closing "steps only you can do" does not ask for it again. Tests never ask the real gh.
function Test-GitHubLoginDone {
    if ($env:AGENTS_INSTALL_TEST -eq '1') { return $false }
    if (-not ((Get-Command gh -ErrorAction SilentlyContinue) -and (Get-Command git -ErrorAction SilentlyContinue))) { return $false }
    $PSNativeCommandUseErrorActionPreference = $false
    gh auth status 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { return $false }
    $helpers = @(git config --get-all 'credential.helper') + @(git config --get-all 'credential.https://github.com.helper')
    return @($helpers | Where-Object { $_ }).Count -gt 0
}

# The closing step for a PC whose Git has no user.name or user.email (`gh auth login` and `gh auth setup-git` set
# neither), else ''. Asked in the home folder, so an identity set only in the repo install.ps1 runs from does not
# count. Tests never read the real Git config.
function Get-GitIdentityStep {
    if ($env:AGENTS_INSTALL_TEST -eq '1') { return '' }
    $PSNativeCommandUseErrorActionPreference = $false
    $hasGit = [bool](Get-Command git -ErrorAction SilentlyContinue)
    $examples = [ordered]@{ 'user.name' = 'Your Name'; 'user.email' = 'you@example.com' }
    $commands = @(foreach ($key in $examples.Keys) {
            $value = if ($hasGit) { "$(git -C $HOME config --get $key)".Trim() } else { '' }
            if (-not $value) { "``git config --global $key `"$($examples[$key])`"``" }
        })
    if ($commands.Count -eq 0) { return '' }
    $privateAddress = if ($commands[-1].Contains('user.email')) { '; to keep your address private, use the noreply address GitHub shows under Settings > Emails' } else { '' }
    return "tell Git who you are, else no commit works: $($commands -join ' and ')$privateAddress"
}
