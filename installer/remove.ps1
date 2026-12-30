# Uninstaller functions, dot-sourced by uninstall.ps1 after installer/common.ps1 (the caller's strict mode and error
# preference apply). Besides the state common.ps1 describes they read the caller's $ChangedItems (what the PC changed
# and so stayed, per client), $RemoveChangedValues (true: those go too), $KeepMcpServers (true: the repo's MCP server
# entries stay in the configs, -KeepMcpServers), $RemovedFiles (every file this run removed)
# $RemovedFolders (every folder this run removed: its path -> the files that were in it), $TouchedConfigFiles
# (every config file this run rewrote), $BackupRoot (this run's backup folder), $BackedUpCount (files copied there) and $BackupFailures (files
# whose copy failed, which therefore stay).
#
# Client interface (more steps of clients/<client>/install.ps1, run through Invoke-ClientStep):
#   Get-ClientApp         the client's programs: [ordered]@{ kind = desktop|cli; name; package (winget id); command;
#                         npm (global npm package, optional); nativeFiles (~/ paths, optional); processes (names) }
#   Get-ClientConfigFile  the native config files in the config dir (relative paths) that the health check reads
#   Clear-ClientConfig    take the repo's part out of the native config ($ClientTree holds the rendered repo copy)
#   Clear-ClientAppLink   files the installer added beside a program, removed before the program (optional)

# SHFileOperation: FO_DELETE with FOF_SILENT, FOF_NOCONFIRMATION, FOF_ALLOWUNDO (the Recycle Bin), FOF_NOCONFIRMMKDIR
# and FOF_NOERRORUI, so no dialog opens; FOF_WANTNUKEWARNING asks first when an item cannot go to the Recycle Bin (too
# big for it, a drive without one) and would be deleted for good: a No keeps it, reported as an issue.
$RecycleDeleteFunction = 3
$RecycleFlags = 0x0004 -bor 0x0010 -bor 0x0040 -bor 0x0200 -bor 0x0400 -bor 0x4000
# The Recycle Bin takes no path longer than MAX_PATH.
$RecyclePathLimit = 259
# Tests: with AGENTS_INSTALL_TEST=1 removed paths move into this folder instead of the Recycle Bin.
$TestTrashVariable = 'AGENTS_UNINSTALL_TRASH_DIR'
# Tests: the Recycle Bin size limit in MB that stands in for the registry's (not set: unknown, the shell decides).
$TestRecycleCapacityVariable = 'AGENTS_TEST_RECYCLE_CAPACITY_MB'
# The names of the plugin marketplaces settings.json held before the first install (Claude Code's Clear-ClientConfig reads
# them, since the record goes with the set-up).
$script:OwnMarketplaceNames = @()
# Old copies of configs the bin did not take: an issue each, but the config was cleaned (Uninstall-ClientSetup).
$script:OldCopyIssueCount = 0
# Why a path did not go to the Recycle Bin, by path (Move-ToRecycleBin fills it, Move-PathToBin reads it).
$script:RecycleRefusal = @{}
# The backup names install.ps1 writes (<file>.bak-<yyyyMMdd-HHmmss-fff>-<pid>; older runs left out the last part).
$BackupNamePattern = '\.bak-\d{8}-\d{6}(-\d{3}-\d+)?$'
# How long a client's `<command> --version` may take in the health check.
$CommandStartTimeoutMs = 60000

# Add-Type cannot redefine a type: a pwsh session that loaded an older remove.ps1 (without GetVolumeName) gets the new
# type under another name.
$RecycleBinTypeName = 'RecycleBin'
if (('TailorAgents.RecycleBin' -as [type]) -and -not [TailorAgents.RecycleBin].GetMethod('GetVolumeName')) { $RecycleBinTypeName = 'RecycleBin2' }
if (-not (('TailorAgents.' + $RecycleBinTypeName) -as [type])) {
    Add-Type -Namespace TailorAgents -Name $RecycleBinTypeName -MemberDefinition @'
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct FileOperation {
    public IntPtr Window;
    public uint Function;
    public string From;
    public string To;
    public ushort Flags;
    [MarshalAs(UnmanagedType.Bool)] public bool AnyOperationsAborted;
    public IntPtr NameMappings;
    public string ProgressTitle;
}
[DllImport("shell32.dll", CharSet = CharSet.Unicode)]
public static extern int SHFileOperation(ref FileOperation operation);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
private static extern bool GetVolumePathName(string fileName, System.Text.StringBuilder volumePathName, uint bufferLength);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
private static extern bool GetVolumeNameForVolumeMountPoint(string mountPoint, System.Text.StringBuilder volumeName, uint bufferLength);
// The \\?\Volume{guid}\ name of the volume a path lies on; null when Windows does not say.
public static string GetVolumeName(string path) {
    var mountPoint = new System.Text.StringBuilder(1024);
    if (!GetVolumePathName(path, mountPoint, 1024)) return null;
    var volumeName = new System.Text.StringBuilder(1024);
    if (!GetVolumeNameForVolumeMountPoint(mountPoint.ToString(), volumeName, 1024)) return null;
    return volumeName.ToString();
}
'@
}
$RecycleBinType = ('TailorAgents.' + $RecycleBinTypeName) -as [type]

# --- Recycle Bin

# The Recycle Bin size limit in MB of the volume a path lies on; 0 when that drive has no bin (a network or removable
# drive, or a bin turned off for it: the shell would delete for good); $null when it is not known (the shell decides then).
function Get-RecycleCapacityMb([string]$Path) {
    if ($env:AGENTS_INSTALL_TEST -eq '1') {
        $standIn = [Environment]::GetEnvironmentVariable($TestRecycleCapacityVariable)
        if ($standIn) { return [long]$standIn }
        return $null
    }
    $root = [IO.Path]::GetPathRoot($Path)
    if ($root.StartsWith('\')) { return 0 }
    if ([IO.DriveInfo]::new($root).DriveType -in @([IO.DriveType]::Network, [IO.DriveType]::Removable)) { return 0 }
    $volumeName = $RecycleBinType::GetVolumeName($Path)
    if (-not $volumeName -or $volumeName -notmatch 'Volume(\{[0-9a-fA-F-]+\})') { return $null }
    $keyPath = "HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\BitBucket\Volume\$($Matches[1])"
    if ([Microsoft.Win32.Registry]::GetValue($keyPath, 'NukeOnDelete', 0) -eq 1) { return 0 }
    $limit = [Microsoft.Win32.Registry]::GetValue($keyPath, 'MaxCapacity', $null)
    if ($null -eq $limit) { return $null }
    return [long]$limit
}

# The size of a file, or of every file below a folder, in bytes.
function Get-PathSize([string]$Path) {
    if (Test-Path -LiteralPath $Path -PathType Leaf) { return [IO.FileInfo]::new($Path).Length }
    $options = [IO.EnumerationOptions]::new()
    $options.RecurseSubdirectories = $true
    $options.IgnoreInaccessible = $true
    # a folder link is not followed: the bin takes the link, not what it points at
    $options.AttributesToSkip = [IO.FileAttributes]::ReparsePoint
    $total = [long]0
    foreach ($file in [IO.DirectoryInfo]::new($Path).EnumerateFiles('*', $options)) { $total += $file.Length }
    return $total
}

# True when the path is larger than the Recycle Bin limit of its volume (the shell would delete it for good, not move
# it); the reason goes into $RecycleRefusal.
function Test-ExceedsRecycleBin([string]$Path) {
    $capacityMb = Get-RecycleCapacityMb $Path
    if ($null -eq $capacityMb) { return $false }
    if ($capacityMb -eq 0) {
        $script:RecycleRefusal[$Path] = "$Path cannot go to the Recycle Bin (it is turned off for that drive, or the drive has none): delete it by hand"
        return $true
    }
    $sizeMb = [Math]::Ceiling((Get-PathSize $Path) / 1MB)
    if ($sizeMb -le $capacityMb) { return $false }
    $script:RecycleRefusal[$Path] = "$Path is larger than the Recycle Bin ($sizeMb MB > $capacityMb MB): raise the Recycle Bin size of that drive, or delete it by hand, then run uninstall.ps1 again"
    return $true
}

# Moves files and folders to the Recycle Bin (tests: into the trash folder); returns the paths that are still there.
# Only full paths are taken: the shell would read a relative one against the current folder. A path the bin cannot
# take is not handed to the shell in a non-interactive run (its question would wait on a screen nobody watches);
# $RecycleRefusal says why a path stayed. In a console the shell's own question (delete for good?) is the last safety net.
function Move-ToRecycleBin([string[]]$Paths) {
    $existing = @($Paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique)
    if ($existing.Count -eq 0) { return @() }
    foreach ($path in $existing) { if (-not [IO.Path]::IsPathFullyQualified($path)) { throw "not a full path: $path" } }
    # the test trash folder takes any length
    $limit = if ($env:AGENTS_INSTALL_TEST -eq '1') { [int]::MaxValue } else { $RecyclePathLimit }
    $tooLong = @($existing | Where-Object { $_.Length -gt $limit })
    foreach ($path in $tooLong) { $script:RecycleRefusal[$path] = "$path is too long for the Recycle Bin (over $RecyclePathLimit characters): move or delete it by hand" }
    $fitting = @($existing | Where-Object { $_.Length -le $limit })
    $tooBig = @()
    # a dry run makes both checks, so it names what would stay, and moves nothing
    if ($DryRun -or -not (Test-InteractiveConsole)) {
        $tooBig = @($fitting | Where-Object { Test-ExceedsRecycleBin $_ })
        $fitting = @($fitting | Where-Object { $_ -notin $tooBig })
    }
    if ($DryRun) { return @($tooBig + $tooLong) }
    if ($env:AGENTS_INSTALL_TEST -eq '1') { return @(@(Move-ToTestTrash $fitting) + $tooBig + $tooLong) }
    if ($fitting.Count -gt 0) {
        $operation = [Activator]::CreateInstance($RecycleBinType.GetNestedType('FileOperation'))
        $operation.Function = $RecycleDeleteFunction
        # a list of paths, each ending in a NUL, and one more NUL at the end (the marshaller adds that one)
        $operation.From = ($fitting -join "`0") + "`0"
        $operation.Flags = $RecycleFlags
        $code = $RecycleBinType::SHFileOperation([ref]$operation)
        foreach ($path in @($fitting | Where-Object { Test-Path -LiteralPath $_ })) {
            $script:RecycleRefusal[$path] = if ($operation.AnyOperationsAborted) { "$path stayed: the delete was declined (a No to Windows' question about deleting for good) or stopped; run uninstall.ps1 again and answer Yes, or delete it by hand" }
            elseif ($code -ne 0) { "$path could not go to the Recycle Bin (Windows error code 0x$($code.ToString('X')): in use, or locked); close the program using it and run uninstall.ps1 again" }
            else { "$path could not go to the Recycle Bin (in use?); close the program using it and run uninstall.ps1 again" }
        }
    }
    return @(@($fitting | Where-Object { Test-Path -LiteralPath $_ }) + $tooBig + $tooLong)
}

function Move-ToTestTrash([string[]]$Paths) {
    $trash = [Environment]::GetEnvironmentVariable($TestTrashVariable)
    if (-not $trash) { throw "AGENTS_INSTALL_TEST=1 needs $TestTrashVariable, so nothing goes to the real Recycle Bin" }
    New-Item -ItemType Directory -Force $trash | Out-Null
    $left = [System.Collections.Generic.List[string]]::new()
    foreach ($path in $Paths) {
        $target = Join-Path $trash "$([guid]::NewGuid().ToString('N'))-$(Split-Path -Leaf $path)"
        try { Move-Item -LiteralPath $path -Destination $target -Force -ErrorAction Stop }
        catch { $left.Add($path) }
    }
    return @($left)
}

# Removes paths to the Recycle Bin and says so per path; the ones that stayed are an issue. $RemovedFiles collects
# every file that went (a folder counts with each file below it), $RemovedFolders each removed folder with its files.
function Move-PathToBin([string[]]$Paths, [string]$Root, [string]$What) {
    $existing = @($Paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) })
    if ($existing.Count -eq 0) { return }
    $filesOf = @{}
    $folders = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($path in $existing) {
        if (Test-Path -LiteralPath $path -PathType Leaf) { $filesOf[$path] = @(Get-FullPath $path); continue }
        [void]$folders.Add($path)
        $filesOf[$path] = @(Get-ChildItem -LiteralPath $path -Recurse -File -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    }
    $script:RecycleRefusal = @{}
    $left = @(Move-ToRecycleBin $existing)
    foreach ($path in $existing) {
        $label = if ($Root -and (Test-PathInside $path $Root)) { [IO.Path]::GetRelativePath($Root, $path) } else { $path }
        if ($path -in $left) {
            $reason = if ($script:RecycleRefusal.ContainsKey($path)) { $script:RecycleRefusal[$path] } else { "$path could not go to the Recycle Bin (in use?); close the program using it and run uninstall.ps1 again" }
            if ($DryRun) { Write-Output "would stay: $reason" }
            else { $Issues.Add("$What`: $reason") }
        }
        else { Write-Change 'removed' $label }
        # a path that is gone (a dry run counts as gone) took every file with it; one that stayed is checked file by file
        $gone = ($DryRun -and $path -notin $left) -or -not (Test-Path -LiteralPath $path)
        $removedHere = @($filesOf[$path] | Where-Object { $gone -or -not (Test-Path -LiteralPath $_) })
        foreach ($file in $removedHere) { $RemovedFiles.Add($file) }
        if ($gone -and $folders.Contains($path)) { $RemovedFolders[(Get-FullPath $path)] = $removedHere }
    }
}

# The folders the removed files were in, when nothing is left in them, up to (not including) the root.
function Clear-EmptyFolder([string[]]$FilePaths, [string]$Root) {
    if ($DryRun) { return }
    $folders = @($FilePaths | ForEach-Object { Split-Path -Parent $_ } | Select-Object -Unique | Sort-Object Length -Descending)
    foreach ($folder in $folders) {
        $current = $folder
        while ($current -and (Test-PathInside $current $Root) -and -not ((Get-FullPath $current) -ieq (Get-FullPath $Root))) {
            if (-not (Test-Path -LiteralPath $current)) { $current = Split-Path -Parent $current; continue }
            if (@(Get-ChildItem -LiteralPath $current -Force).Count -gt 0) { break }
            # a program whose current folder it is (a terminal, an Explorer window) holds an empty folder too
            try { Remove-Item -LiteralPath $current -Force }
            catch { Write-Output "kept: $current (the empty folder is in use: $($_.Exception.Message))"; break }
            $current = Split-Path -Parent $current
        }
    }
}

# A copy of a config file about to be rewritten goes to the Recycle Bin first, so the old version can be restored.
function Save-OldCopy([string]$Path) {
    if ($DryRun -or -not (Test-Path -LiteralPath $Path)) { return }
    $copy = "$Path.before-uninstall-$Timestamp"
    Copy-Item -LiteralPath $Path -Destination $copy -Force
    $left = @(Move-ToRecycleBin @($copy))
    if ($left.Count -eq 0) { return }
    $script:OldCopyIssueCount++
    # beside the config it would stay for good: it goes into this run's backup folder
    $saved = Join-Path $BackupRoot "old-copies\$(Split-Path -Leaf (Split-Path -Parent $Path))\$(Split-Path -Leaf $copy)"
    try {
        [void](New-Item -ItemType Directory -Force -Path (Split-Path -Parent $saved))
        Move-Item -LiteralPath $copy -Destination $saved -Force
        $Issues.Add("the old copy of $Path could not go to the Recycle Bin; it is in $saved")
    }
    catch { $Issues.Add("the old copy of $Path could not go to the Recycle Bin; it stays as $copy") }
}

# Copies files into this run's backup folder ($BackupRoot\<Label>\<path below $Root>) before they go, so what was
# edited by hand outlives the Recycle Bin (a dry run copies nothing). A file whose copy failed is an issue and joins
# $BackupFailures, and the caller keeps it. Prints one line per file, so it returns nothing.
function Save-BackupCopy([string[]]$Paths, [string]$Root, [string]$Label) {
    foreach ($path in @($Paths | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) })) {
        $relativePath = if (Test-PathInside $path $Root) { [IO.Path]::GetRelativePath($Root, $path) } else { Split-Path -Leaf $path }
        $backupLabel = Join-Path $Label $relativePath
        $target = Join-Path $BackupRoot $backupLabel
        if (-not $DryRun) {
            try {
                [void](New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target))
                Copy-Item -LiteralPath $path -Destination $target -Force
            }
            catch {
                $Issues.Add("$path could not be backed up to $target, so it stayed: $($_.Exception.Message)")
                [void]$BackupFailures.Add($path)
                continue
            }
        }
        Write-Change 'backed up' $backupLabel
        $script:BackedUpCount++
    }
}

# --- repo files

# The repo files a folder's repo-files.json lists that are still there: same (as installed) and changed (on this PC).
function Get-InstalledRepoFile([string]$TargetDir) {
    $result = [ordered]@{ same = [System.Collections.Generic.List[string]]::new(); changed = [System.Collections.Generic.List[string]]::new() }
    $record = Read-JsonFile (Join-Path $TargetDir $OwnManifestName)
    if ($record -isnot [System.Collections.IDictionary]) { return $result }
    foreach ($relativePath in @($record.Keys)) {
        $fullPath = Join-Path $TargetDir $relativePath
        # a record that names a path outside its folder is not followed
        if (-not (Test-PathInside $fullPath $TargetDir) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) { continue }
        $hash = (Get-FileHash -LiteralPath $fullPath -Algorithm SHA256).Hash
        if ($hash -eq $record[$relativePath]) { $result.same.Add($fullPath) } else { $result.changed.Add($fullPath) }
    }
    return $result
}

# True when the client's set-up is on this PC: a repo-files.json in its config dir; or, once the config dir is gone, one
# in another of its folders (Codex's skills), unless a set-up is recorded elsewhere ($IsElsewhere): that one may use them.
function Test-ClientSetup($Manifest, [bool]$IsElsewhere = $false) {
    $configDir = Get-ClientConfigDir $Manifest
    if (Test-Path -LiteralPath (Join-Path $configDir $OwnManifestName)) { return $true }
    if ($IsElsewhere -or (Test-Path -LiteralPath $configDir)) { return $false }
    foreach ($root in (Get-ClientRoot $Manifest $configDir)) {
        if (Test-Path -LiteralPath (Join-Path $root.dir $OwnManifestName)) { return $true }
    }
    return $false
}

# True while the set-up's guards or scripts are still there, so what they need must stay: a record kept for a changed
# value or another file needs no tool. A record that cannot be read counts as active.
function Test-ClientSetupActive($Manifest) {
    foreach ($root in (Get-ClientRoot $Manifest (Get-ClientConfigDir $Manifest))) {
        $recordPath = Join-Path $root.dir $OwnManifestName
        if (-not (Test-Path -LiteralPath $recordPath)) { continue }
        try { $record = Read-JsonFile $recordPath } catch { return $true }
        if ($record -isnot [System.Collections.IDictionary]) { return $true }
        foreach ($relativePath in @($record.Keys | Where-Object { $_ -match '^(hooks|scripts)[\\/]' })) {
            if (Test-Path -LiteralPath (Join-Path $root.dir $relativePath) -PathType Leaf) { return $true }
        }
    }
    return $false
}

# install.ps1's backups (*.bak-<timestamp>) below a folder.
function Find-BackupFile([string]$Root) {
    if (-not (Test-Path -LiteralPath $Root)) { return @() }
    return @(Get-ChildItem -LiteralPath $Root -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $BackupNamePattern } | ForEach-Object { $_.FullName })
}

# --- config: the repo's part out

# One step of Select-NonRepoValue: the value left (when not removed whole) and the paths the PC changed.
function Get-Reduction($Value, [bool]$Removed, $Changed) {
    return [ordered]@{ value = $Value; removed = $Removed; changed = @($Changed | Where-Object { $_ }) }
}

function ConvertTo-CompactJson($Value) {
    return ConvertTo-Json -InputObject $Value -Depth 50 -Compress
}

# What the repo copy ($Incoming) put into the live value goes: a value equal to the repo's, the repo's items of a list
# and, in objects, key by key. A value the PC changed stays (its path is reported) unless $RemoveChangedValues. An
# object that is not a map of independent entries ($MapPaths, and the top level) stays whole when the PC changed any
# part of it: statusLine with the PC's own command keeps its type too.
function Select-NonRepoValue($Live, $Incoming, [string]$Path, [string[]]$MapPaths) {
    if ($Incoming -is [System.Collections.IDictionary] -and $Live -is [System.Collections.IDictionary]) {
        return Select-NonRepoDictionary $Live $Incoming $Path $MapPaths
    }
    if ($Incoming -is [System.Collections.IList] -and $Live -is [System.Collections.IList]) {
        $repoItems = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        foreach ($item in $Incoming) { [void]$repoItems.Add((ConvertTo-CompactJson $item)) }
        $kept = [System.Collections.Generic.List[object]]::new()
        foreach ($item in $Live) { if (-not $repoItems.Contains((ConvertTo-CompactJson $item))) { $kept.Add($item) } }
        if ($kept.Count -eq 0) { return Get-Reduction $null $true @() }
        return Get-Reduction $kept.ToArray() $false @()
    }
    if ((ConvertTo-CompactJson $Live) -ceq (ConvertTo-CompactJson $Incoming) -or $RemoveChangedValues) { return Get-Reduction $null $true @() }
    return Get-Reduction $Live $false @($Path)
}

function Select-NonRepoDictionary($Live, $Incoming, [string]$Path, [string[]]$MapPaths) {
    $isMap = $Path -eq '' -or $Path -in $MapPaths
    $reductions = [System.Management.Automation.OrderedHashtable]::new()
    $changed = [System.Collections.Generic.List[string]]::new()
    foreach ($key in @($Incoming.Keys)) {
        if (-not $Live.Contains($key)) { continue }
        $childPath = if ($Path) { "$Path.$key" } else { "$key" }
        $reduction = Select-NonRepoValue $Live[$key] $Incoming[$key] $childPath $MapPaths
        $reductions[$key] = $reduction
        foreach ($item in $reduction.changed) { $changed.Add($item) }
    }
    if (-not $isMap -and $changed.Count -gt 0) { return Get-Reduction $Live $false $changed }
    $result = Merge-Dictionary $Live ([ordered]@{})
    foreach ($key in @($reductions.Keys)) {
        if ($reductions[$key].removed) { $result.Remove($key) } else { $result[$key] = $reductions[$key].value }
    }
    if ($result.Count -eq 0) { return Get-Reduction $null $true $changed }
    return Get-Reduction $result $false $changed
}

# Named entries the repo defines whole (MCP servers, agents): an entry goes whole, the PC's own keys of it ($PcKeys:
# tokens, its model, its disabled choice) with it, unless the PC changed one of the repo's keys or added another one
# (then it stays and is reported, or goes with $RemoveChangedValues). Returns the names that went; $Live is changed in place.
function Clear-RepoEntry($Live, $Incoming, [string]$Path, [string[]]$PcKeys = @()) {
    $removed = [System.Collections.Generic.List[string]]::new()
    if ($Live -isnot [System.Collections.IDictionary] -or $Incoming -isnot [System.Collections.IDictionary]) { return , $removed }
    foreach ($name in @($Incoming.Keys)) {
        if (-not $Live.Contains($name)) { continue }
        $liveEntry = $Live[$name]
        $repoEntry = $Incoming[$name]
        $changedKeys = @(if ($liveEntry -is [System.Collections.IDictionary] -and $repoEntry -is [System.Collections.IDictionary]) {
                foreach ($key in @($repoEntry.Keys | Where-Object { $_ -notin $PcKeys })) {
                    # indexed, not taken from an if-expression, which would unroll a one-item list
                    $liveValue = $null
                    if ($liveEntry.Contains($key)) { $liveValue = $liveEntry[$key] }
                    if ((ConvertTo-CompactJson $liveValue) -cne (ConvertTo-CompactJson $repoEntry[$key])) { $key }
                }
                # a key the PC added to the entry is a change of it too
                foreach ($key in @($liveEntry.Keys | Where-Object { $_ -notin $PcKeys -and -not $repoEntry.Contains($_) })) { $key }
            }
            elseif ((ConvertTo-CompactJson $liveEntry) -cne (ConvertTo-CompactJson $repoEntry)) { '' })
        if ($changedKeys.Count -gt 0 -and -not $RemoveChangedValues) {
            foreach ($key in $changedKeys) { $ChangedItems.Add("$Path.$name$(if ($key) { ".$key" })") }
            continue
        }
        $Live.Remove($name)
        $removed.Add($name)
    }
    return , $removed
}

# What the installs on this PC wrote into a native config (Save-RepoRecord); $null without a record that can be read,
# as after an install from before the record: the caller then goes by the checkout's render.
# What the PC had of it before the first install is left out, so it stays.
function Get-RepoRecord([string]$Label) {
    try { $record = Read-JsonFile (Join-Path $ConfigDir $RepoRecordName) }
    catch { return $null }
    if ($record -isnot [System.Collections.IDictionary] -or $record[$Label] -isnot [System.Collections.IDictionary]) { return $null }
    $before = Get-BeforeRecord $Label
    if ($before) { Clear-OwnValue $record[$Label] $before['kept'] }
    return $record[$Label]
}

# What the record says the PC had before the first install; $null when that was not recorded.
function Get-BeforeRecord([string]$Label) {
    try { $record = Read-JsonFile (Join-Path $ConfigDir $RepoRecordName) }
    catch { return $null }
    if ($record -isnot [System.Collections.IDictionary] -or $record['before'] -isnot [System.Collections.IDictionary]) { return $null }
    if ($record['before'][$Label] -isnot [System.Collections.IDictionary]) { return $null }
    return $record['before'][$Label]
}

# Takes the PC's own values ($Kept, as Get-OwnValue returned them) out of the repo part.
function Clear-OwnValue($Repo, $Kept) {
    if ($Repo -isnot [System.Collections.IDictionary] -or $Kept -isnot [System.Collections.IDictionary]) { return }
    foreach ($key in @($Kept.Keys | Where-Object { $Repo.Contains($_) })) {
        if ($Kept[$key] -is [System.Collections.IDictionary] -and $Repo[$key] -is [System.Collections.IDictionary]) {
            Clear-OwnValue $Repo[$key] $Kept[$key]
            if ($Repo[$key].Count -eq 0) { $Repo.Remove($key) }
        }
        elseif ($Kept[$key] -is [System.Collections.IList] -and $Repo[$key] -is [System.Collections.IList]) {
            $ownItems = @($Kept[$key] | ForEach-Object { ConvertTo-CompactJson $_ })
            $others = @($Repo[$key] | Where-Object { (ConvertTo-CompactJson $_) -cnotin $ownItems })
            if ($others.Count -eq 0) { $Repo.Remove($key) } else { $Repo[$key] = $others }
        }
        elseif ((ConvertTo-CompactJson $Repo[$key]) -ceq (ConvertTo-CompactJson $Kept[$key])) { $Repo.Remove($key) }
    }
}

# List items the first install dropped from the PC's config go back ($Dropped: dotted path -> items).
function Add-DroppedValue($Document, $Dropped) {
    if ($Dropped -isnot [System.Collections.IDictionary]) { return }
    foreach ($path in @($Dropped.Keys)) {
        $parts = @($path -split '\.')
        $node = $Document
        foreach ($part in @($parts | Select-Object -SkipLast 1)) {
            if ($node[$part] -isnot [System.Collections.IDictionary]) { $node[$part] = [ordered]@{} }
            $node = $node[$part]
        }
        $node[$parts[-1]] = Merge-UniqueList $node[$parts[-1]] $Dropped[$path]
    }
}

# A step for what cannot come back: the values the first install replaced, or, without a record of them, where the
# config as it was before is.
function Add-BeforeStep([string]$Path, [string]$Label, $Before) {
    if ($Before) {
        if ($Before['replaced'] -isnot [System.Collections.IDictionary] -or $Before['replaced'].Count -eq 0) { return }
        $names = @($Before['replaced'].Keys | ForEach-Object { if ($Before['replaced'][$_]) { "$_ (was `"$($Before['replaced'][$_])`")" } else { $_ } })
        $ManualSteps.Add("$ClientId`: $Label`: the install replaced these values of yours, and they are not put back: $($names -join ', ')")
        return
    }
    $pattern = '^' + [regex]::Escape((Split-Path -Leaf $Path)) + $BackupNamePattern.TrimStart('^')
    $oldest = @(Get-ChildItem -LiteralPath (Split-Path -Parent $Path) -File -Force | Where-Object { $_.Name -match $pattern } | Sort-Object Name) | Select-Object -First 1
    if (-not $oldest) { return }
    $ManualSteps.Add("$ClientId`: what $Label held before the set-up is not recorded, so an own value equal to the repo's went too; $Label as it was before an install first changed it is in $($oldest.FullName) (with the backups part: in the backup folder)")
}

# A native JSON config as it is on this PC ($null when it is not plain JSON: reported, left alone).
function Read-ConfigJson([string]$Path, [string]$Label) {
    $live = [ordered]@{ text = ''; document = [ordered]@{}; json = '' }
    if (-not (Test-Path -LiteralPath $Path)) { return $live }
    $live.text = Get-Content -LiteralPath $Path -Raw
    if (-not "$($live.text)".Trim()) { $live.text = ''; return $live }
    try { $live.document = ConvertFrom-JsonText $live.text -Strict }
    catch {
        $Issues.Add("$Label on this PC is not plain JSON (comments or a trailing comma?), so it was left alone: remove the comments or the trailing comma from $Path, then run uninstall.ps1 again (or take the repo's keys out by hand)")
        return $null
    }
    if ($live.document -isnot [System.Collections.IDictionary]) {
        $Issues.Add("$Label on this PC is not a JSON object, so it was left alone")
        return $null
    }
    $live.json = $live.document | ConvertTo-Json -Depth 50
    return $live
}

# Writes the reduced config (its old copy to the Recycle Bin first); a config left empty goes whole.
function Save-ReducedJson([string]$Path, $Live, $Document, [string]$Label) {
    if (-not $Live.text) { return }
    if ($null -eq $Document -or $Document.Count -eq 0) {
        Move-PathToBin @($Path) (Split-Path -Parent $Path) $Label
        return
    }
    $json = $Document | ConvertTo-Json -Depth 50
    if ($Live.json -ceq $json) { Write-Output "unchanged: $Label (none of the repo's keys left)"; return }
    Save-OldCopy $Path
    if (-not $DryRun) { Write-Utf8LfFile $Path ($json + "`n") }
    $TouchedConfigFiles.Add($Path)
    Write-Change 'reduced' $Label
}

# A file of this PC's shared state rewritten without the removed entries: its old copy to the Recycle Bin, no backup.
function Save-RewrittenFile([string]$Path, [string]$Text) {
    # Write-Utf8LfFile writes LF ends, so a file with CRLF ends counts as unchanged when only the ends differ
    $lfText = $Text -replace "`r`n", "`n"
    if ((Test-Path -LiteralPath $Path) -and ([IO.File]::ReadAllText($Path) -replace "`r`n", "`n") -ceq $lfText) { return }
    Save-OldCopy $Path
    if (-not $DryRun) { Write-Utf8LfFile $Path $Text }
    Write-Change 'reduced' $Path
}

# The usual case of Clear-ClientConfig: one JSON file; $Prepare may take out what needs its own rule first (it
# gets and returns the document); $MapPaths as Select-NonRepoValue reads them.
function Clear-RepoJson([string]$Path, [string]$Label, $Incoming, [string[]]$MapPaths = @(), [scriptblock]$Prepare = $null) {
    $live = Read-ConfigJson $Path $Label
    if (-not $live -or -not $live.text) { return }
    $document = Merge-Dictionary $live.document ([ordered]@{})
    if ($Prepare) { $document = & $Prepare $document }
    $repoCopy = if ($Incoming -is [System.Collections.IDictionary]) { $Incoming } else { [ordered]@{} }
    $reduction = Select-NonRepoValue $document $repoCopy '' $MapPaths
    foreach ($changedPath in $reduction.changed) { $ChangedItems.Add("$Label`: $changedPath") }
    $result = if ($reduction.removed) { [ordered]@{} } else { $reduction.value }
    # Codex's only JSON config is its hook file, of which the repo's part is the adapter's groups
    if ($ClientId -ne 'codex') {
        $before = Get-BeforeRecord $Label
        if ($before) { Add-DroppedValue $result $before['dropped'] }
        Add-BeforeStep $Path $Label $before
    }
    Save-ReducedJson -Path $Path -Live $live -Document $result -Label $Label
}

# A file install.ps1 generated for this PC (pc-profile.json, rules/machine.md, a hook file): it goes. -Backup copies it
# into the backup folder first (a hook file the user may have added hooks to); one whose copy failed stays.
function Clear-GeneratedFile([string]$RelativePath, [switch]$Backup) {
    $path = Join-Path $ConfigDir $RelativePath.Replace('/', '\')
    if ($Backup) {
        Save-BackupCopy @($path) $ConfigDir $ClientId
        if ($BackupFailures.Contains($path)) { return }
    }
    Move-PathToBin @($path) $ConfigDir $RelativePath
    Clear-EmptyFolder @($path) $ConfigDir
}

# --- git settings and the chosen names

# What setup.ps1 writes into git's global config for delta (its $DeltaGitSettings).
$DeltaGitSettings = [ordered]@{ 'core.pager' = 'delta'; 'interactive.diffFilter' = 'delta --color-only'; 'delta.navigate' = 'true' }
# Where `gh auth setup-git` puts itself as git's credential helper.
$GitHelperKeys = @('credential.https://github.com.helper', 'credential.https://gist.github.com.helper', 'credential.helper')
$GhHelperPattern = 'auth git-credential'

# Git must not go on calling a removed tool. delta's settings go while they still hold setup.ps1's values; of gh, the
# credential helper entries that call it go.
function Clear-GitToolSetting([string]$Name) {
    if ($Name -notin @('delta', 'gh') -or -not (Get-Command git -ErrorAction SilentlyContinue)) { return }
    $PSNativeCommandUseErrorActionPreference = $false
    if ($Name -eq 'delta') {
        foreach ($key in @($DeltaGitSettings.Keys)) {
            $values = @(git config --global --get-all $key)
            if ($values.Count -ne 1 -or $values[0] -cne $DeltaGitSettings[$key]) { continue }
            Invoke-GitSettingRemoval @('--unset', $key) "git config --global $key ($($values[0]))"
        }
        return
    }
    foreach ($key in $GitHelperKeys) {
        $values = @(git config --global --get-all $key)
        if (@($values | Where-Object { $_ -match $GhHelperPattern }).Count -eq 0) { continue }
        # gh writes an empty entry before its own (it drops the helpers of wider settings): without another helper the
        # whole key goes, or git would be left with none for that host
        $otherHelpers = @($values | Where-Object { $_ -and $_ -notmatch $GhHelperPattern })
        $arguments = if ($otherHelpers.Count -eq 0) { @('--unset-all', $key) } else { @('--unset-all', $key, $GhHelperPattern) }
        Invoke-GitSettingRemoval $arguments "git config --global $key (gh auth git-credential)"
    }
}

function Invoke-GitSettingRemoval([string[]]$Arguments, [string]$Label) {
    if (-not $DryRun) {
        git config --global @Arguments
        if ($LASTEXITCODE -ne 0) { $Issues.Add("$Label could not be removed (git config exit code $LASTEXITCODE)"); return }
    }
    Write-Change 'removed' $Label
}

# The chosen names without the removed items: an item's own name goes, and a chosen group leaves a removed member out
# (group:-item), so the next install does not bring it back.
function Get-ChosenWithout($Inventory, [string[]]$ChosenNames, [string[]]$Removed) {
    return @(foreach ($chosenName in @($ChosenNames | Where-Object { $_ })) {
            $parts = @($chosenName -split ':-')
            if ($parts[0] -in $Removed) { continue }
            $memberNames = @(Get-GroupMember $Inventory $parts[0] | ForEach-Object { Get-PluginName $_['id'] })
            $leftOut = @(@($parts | Select-Object -Skip 1) + @($Removed | Where-Object { $_ -in $memberNames }) | Select-Object -Unique)
            (@($parts[0]) + $leftOut) -join ':-'
        })
}

# --- health check

# Runs `<command> --version` (at most a minute); $true when it ends with exit code 0, $null when not on PATH (tests:
# also when it is not inside the scratch home, so no real program of this PC runs).
function Test-CommandStart([string]$Command) {
    $application = Get-Command $Command -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $application) { return $null }
    if ($env:AGENTS_INSTALL_TEST -eq '1' -and -not (Test-PathInside $application.Source $HOME)) { return $null }
    $startInfo = [Diagnostics.ProcessStartInfo]::new($application.Source, '--version')
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.CreateNoWindow = $true
    try {
        $process = [Diagnostics.Process]::Start($startInfo)
        $null = $process.StandardOutput.ReadToEndAsync()
        $null = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit($CommandStartTimeoutMs)) {
            $process.Kill($true)
            return $false
        }
        return $process.ExitCode -eq 0
    }
    catch { return $false }
}

# The forms a file path takes inside config text: forward and back slashes, and JSON-escaped back slashes.
function Get-PathForm([string]$Path) {
    $forward = $Path.Replace('\', '/')
    # the last: as a hook command holds it, escaped for bash
    return @($forward, $Path.Replace('/', '\'), $Path.Replace('/', '\').Replace('\', '\\'), (ConvertTo-BashDoubleQuoted $forward))
}

# The set-up's hook and script files, when a kept file of it is a script: it loads them, and would fail without them.
function Get-ScriptSupportFile($States, [string[]]$KeptFiles) {
    if (@($KeptFiles | Where-Object { $_ -match '\.m?js$' }).Count -eq 0) { return @() }
    return @(foreach ($state in $States) {
            foreach ($path in @($state.files.same) + @($state.files.changed)) {
                if ([IO.Path]::GetRelativePath($state.root.dir, $path) -match '^(hooks[\\/]cc|scripts)[\\/]') { $path }
            }
        })
}

# The files among $Candidates that a native config file of the client still names (a full path in any slash form, or a
# path relative to the config dir that has a folder in it, as Codex's config_file = "agents/x.toml"): a value the PC
# changed keeps an agent or a hook, and the files it names must stay with it.
function Get-StillNamedFile([string]$ConfigRoot, [string[]]$ConfigFiles, [string[]]$Candidates) {
    $texts = @(foreach ($relativePath in $ConfigFiles) {
            $path = Join-Path $ConfigRoot $relativePath
            if (Test-Path -LiteralPath $path -PathType Leaf) { [IO.File]::ReadAllText($path) }
        })
    if ($texts.Count -eq 0) { return @() }
    return @(foreach ($candidate in @($Candidates | Where-Object { $_ })) {
            $forms = @(Get-PathForm $candidate)
            $relative = [IO.Path]::GetRelativePath($ConfigRoot, $candidate)
            if ((Test-PathInside $candidate $ConfigRoot) -and $relative.Contains('\')) { $forms += @(Get-PathForm $relative) }
            foreach ($text in $texts) {
                $named = @($forms | Where-Object { $text.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
                if ($named.Count -gt 0) { $candidate; break }
            }
        })
}

# What this run removed, ready for the config check (built once per run, not per client): the files that went one by
# one with the forms of their paths, and each removed folder with its files. A config that names a file below a folder
# names the folder too, so a folder's files are looked at only when a config text names the folder.
function Get-RemovedPathIndex {
    $seen = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $inFolder = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $folders = [System.Collections.Generic.List[object]]::new()
    foreach ($folder in @($RemovedFolders.Keys)) {
        foreach ($file in $RemovedFolders[$folder]) { [void]$inFolder.Add($file) }
        $folders.Add([ordered]@{ forms = @(Get-PathForm $folder); files = @($RemovedFolders[$folder]) })
    }
    $loose = [System.Collections.Generic.List[object]]::new()
    foreach ($file in $RemovedFiles) {
        if ($inFolder.Contains($file) -or -not $seen.Add($file)) { continue }
        $loose.Add(@(Get-PathForm $file))
    }
    return [ordered]@{ loose = $loose; folders = $folders }
}

# The path forms of the first removed file a config text still names ($null when it names none).
function Find-NamedRemovedFile([string]$Text, $Index) {
    foreach ($forms in $Index.loose) {
        foreach ($form in $forms) { if ($Text.IndexOf($form, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $forms } }
    }
    foreach ($folder in $Index.folders) {
        $folderNamed = @($folder.forms | Where-Object { $Text.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 }).Count -gt 0
        if (-not $folderNamed) { continue }
        foreach ($file in $folder.files) {
            $forms = @(Get-PathForm $file)
            foreach ($form in $forms) { if ($Text.IndexOf($form, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $forms } }
        }
    }
    return $null
}

# Issues for a client whose config this run touched or whose files it removed: each native config file still reads,
# and none names a file this run removed ($RemovedIndex comes from Get-RemovedPathIndex).
function Test-ClientConfigHealth([string]$Client, $Manifest, [string[]]$ConfigFiles, $RemovedIndex) {
    $clientConfigDir = Get-ClientConfigDir $Manifest
    foreach ($relativePath in $ConfigFiles) {
        $path = Join-Path $clientConfigDir $relativePath
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
        $text = [IO.File]::ReadAllText($path)
        if ($path -in $TouchedConfigFiles -and $path.EndsWith('.json')) {
            try { ConvertFrom-JsonText $text -Strict | Out-Null }
            catch { $Issues.Add("$Client`: $relativePath no longer reads as JSON after the uninstall; restore it from the Recycle Bin") }
        }
        if ($path -in $TouchedConfigFiles -and $path.EndsWith('.toml') -and (Get-Command node -ErrorAction SilentlyContinue)) {
            $PSNativeCommandUseErrorActionPreference = $false
            $check = (& node (Join-Path $RepoDir 'tools\toml-merge.mjs') check $path 2>&1) -join "`n"
            if ($check -notmatch '"valid":true') { $Issues.Add("$Client`: $relativePath no longer reads as TOML after the uninstall; restore it from the Recycle Bin") }
        }
        # Codex's own [hooks.state."<path>"] trust tables may name a removed hooks file; they are harmless records
        $searchText = $text
        if ($path.EndsWith('.toml')) { $searchText = (@($text -split '\r?\n') | Where-Object { -not $_.TrimStart().StartsWith('[hooks.state.') }) -join "`n" }
        $namedForms = Find-NamedRemovedFile $searchText $RemovedIndex
        if ($namedForms) { $Issues.Add("$Client`: $relativePath still names $($namedForms[0]), which this run removed") }
    }
}

# --- PC settings of the toolkit (setup.ps1)

# Takes the lines holding $Marker out of a shell profile (its old copy to the Recycle Bin first).
function Clear-ProfileLine([string]$Path, [string]$Marker) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { return }
    # tests: $PROFILE lies in the real Documents folder whatever HOME says
    if ($env:AGENTS_INSTALL_TEST -eq '1' -and -not (Test-PathInside $Path $HOME)) { Write-Output "test: $Path left alone (outside the scratch home)"; return }
    $text = [IO.File]::ReadAllText($Path)
    $lines = @($text -split '(?<=\n)')
    $setup = Get-SetupProfileLine
    $kept = @($lines | Where-Object { -not ($_.Contains($Marker) -and (Test-SetupProfileLine $_ $setup)) })
    foreach ($line in @($kept | Where-Object { $_.Contains($Marker) })) {
        $ManualSteps.Add("$Path`: the line ``$($line.Trim())`` holds $Marker but is not a line the set-up writes, so it stayed; take it out by hand if it is no longer needed")
    }
    if ($kept.Count -eq $lines.Count) { return }
    # shared.ps1, as setup.ps1 writes the profile: $null when the encoding cannot be told for sure
    $encoding = Get-TextFileEncoding $Path
    if (-not $encoding) {
        $ManualSteps.Add("$Path is not saved as UTF-8 (nor as Unicode with a byte order mark), so it was left alone: take the $Marker line of the set-up out by hand")
        return
    }
    Save-OldCopy $Path
    if (-not $DryRun) { Write-RawFile $Path ([byte[]]@($encoding.GetPreamble()) + $encoding.GetBytes(($kept -join ''))) }
    Write-Change 'reduced' "$Path (the $Marker line)"
}

# The profile lines setup.ps1 writes or wrote, read from its own assignments, and its PATH repair comment.
function Get-SetupProfileLine {
    $setupPath = Join-Path $RepoDir 'core\skills\fresh-pc-setup\scripts\setup.ps1'
    $ast = [Management.Automation.Language.Parser]::ParseFile($setupPath, [ref]$null, [ref]$null)
    $names = @('$PathRepairMarker', '$PwshProfileLines', '$PwshPathRepairLine', '$BashProfileLines', '$OldProfileLines')
    foreach ($statement in $ast.EndBlock.Statements) {
        if ($statement -is [Management.Automation.Language.AssignmentStatementAst] -and $statement.Left.Extent.Text -in $names) { . ([scriptblock]::Create($statement.Extent.Text)) }
    }
    return [ordered]@{
        lines        = @($PwshProfileLines.Values) + @($BashProfileLines.Values) + @($PwshPathRepairLine) + @($OldProfileLines)
        repairEnding = "# $PathRepairMarker"
    }
}

# True for a line that is the set-up's own: unindented and as setup.ps1 writes or wrote it (the PATH repair line: by its
# comment). Anything else is the owner's: taking a line out of the owner's if block would break the profile.
function Test-SetupProfileLine([string]$Line, $Setup) {
    $text = $Line.TrimEnd()
    return $text -cin $Setup.lines -or ($text.StartsWith('$env:Path') -and $text.EndsWith($Setup.repairEnding))
}

# setup.ps1's PATH repair line serves the hook lines after it, so it goes with the last of them: when no line holding
# one of $HookMarkers is left besides the ones of $RemovedMarker (being removed now; a dry run has not removed them).
function Clear-PathRepairLine([string]$Path, [string]$Marker, [string[]]$HookMarkers, [string]$RemovedMarker) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { return }
    $setup = Get-SetupProfileLine
    $keptLines = @([IO.File]::ReadAllText($Path) -split '\n' | Where-Object { -not ($_.Contains($RemovedMarker) -and (Test-SetupProfileLine $_ $setup)) })
    $hookLines = @($keptLines | Where-Object { $line = $_; @($HookMarkers | Where-Object { $line.Contains($_) }).Count -gt 0 })
    if ($hookLines.Count -gt 0) { return }
    Clear-ProfileLine $Path $Marker
}

# Takes one folder out of the user PATH, stored as written (REG_EXPAND_SZ, %VAR% entries unexpanded).
function Clear-UserPathEntry([string]$Folder) {
    if ($env:AGENTS_INSTALL_TEST -eq '1') { Write-Output "test: the user PATH is left alone ($Folder)"; return }
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    try {
        $rawPath = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $entries = @($rawPath -split ';' | Where-Object { $_ })
        $kept = @($entries | Where-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\') -ine $Folder.TrimEnd('\') })
        if ($kept.Count -eq $entries.Count) { return }
        if (-not $DryRun) { $key.SetValue('Path', ($kept -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString) }
    }
    finally { $key.Dispose() }
    # setting (here: removing) a variable broadcasts the settings change that running programs listen for
    if (-not $DryRun) { [Environment]::SetEnvironmentVariable('AGENTS_PATH_REFRESH', $null, 'User') }
    Write-Change 'removed' "$Folder from the user PATH"
}

# --- the questions of a console run (here and not in uninstall.ps1, so that a test can load and answer them)

$ClientParts = @('setup', 'backups', 'temp', 'desktop', 'cli')
# The parts that are not programs or tools: all that -KeepApps removes, and the per-part questions of a console run.
$SetupParts = @('setup', 'backups', 'temp')

# y or n (empty = n), asked again until it is one of them.
function Read-YesNo([string]$Question) {
    for (;;) {
        $answer = (Read-Host -Prompt "$Question [y/N]").Trim().ToLowerInvariant()
        if ($answer -in @('', 'n', 'no')) { return $false }
        if ($answer -in @('y', 'yes')) { return $true }
    }
}

# Whether every program and tool stays: -KeepApps, else a question in a console run without -Parts.
function Test-KeepAll([bool]$KeepApps, $RequestedParts) {
    if ($KeepApps) { return $true }
    if ($null -ne $RequestedParts) { return $false }
    return Read-YesNo 'Keep every client program, toolkit tool and Claude Code plugin (remove only set-up, backups or temp folders)?'
}

# The parts to remove per client: -Parts where given, else a question per present set-up part (the programs are
# picked in one list with the toolkit items, Read-ItemPick).
function Select-ClientPart($Plans, $RequestedParts) {
    foreach ($plan in $Plans) {
        if ($plan.present.Count -eq 0) { Write-Output "$($plan.client): nothing of it on this PC"; continue }
        foreach ($part in $ClientParts) {
            if (-not $plan.present.Contains($part)) { continue }
            $wanted = if ($null -ne $RequestedParts) { $part -in $RequestedParts } elseif ($part -in $SetupParts) { Read-YesNo "$($plan.client): remove $($plan.present[$part])?" } else { $false }
            if ($wanted) { $plan.chosen.Add($part) }
        }
    }
}

# Whether the printed plan is carried out: a dry run and a run with -Parts do not ask.
function Test-GoAhead($RequestedParts) {
    if ($DryRun -or $null -ne $RequestedParts) { return $true }
    return Read-YesNo 'Go ahead? Files and folders go to the Recycle Bin; programs, tools and plugins are uninstalled and come back only with a new install'
}

# --- programs and tools to keep

# The name a client program is kept or picked by: <client>-desktop or <client>-cli.
function Get-AppPickName([string]$Client, $App) { return "$Client-$($App['kind'])" }

# The client programs of these plans that are on this PC, as pick items (name, label, client, kind).
function Get-AppPickItem($Plans) {
    return @(foreach ($plan in $Plans) {
            foreach ($app in $plan.apps) {
                if ($plan.present.Contains($app['kind'])) { [ordered]@{ name = Get-AppPickName $plan.client $app; label = $app['name']; client = $plan.client; kind = $app['kind'] } }
            }
        })
}

# -Keep checked against the programs and toolkit items on this PC; throws on a name that is neither.
function Assert-KeepName([string[]]$Names, $AppItems, $Candidates, [switch]$ToolkitLookedAt) {
    $known = @(@($AppItems | ForEach-Object { $_.name }) + @($Candidates | ForEach-Object { $_['name'] }))
    $unknown = @($Names | Where-Object { $_ -notin $known })
    if ($unknown.Count -eq 0) { return }
    if (-not $ToolkitLookedAt) {
        throw "not a client program on this PC: $($unknown -join ', '); on this PC: $(Get-ListText $known) (toolkit items are looked at only with the toolkit part)"
    }
    throw "not a client program or toolkit item on this PC: $($unknown -join ', '); on this PC: $(Get-ListText $known)"
}

# One list of the client programs and toolkit items on this PC, each marked keep; the answer names the ones to
# uninstall (numbers or names, comma-separated, or all; empty = keep everything).
# $OwnedNames: the toolkit items "all" takes (what the set-up is recorded to have installed); $null takes every one.
function Read-ItemPick($AppItems, $Candidates, $OwnedNames = $null, [string[]]$KeepNames = @(), [string[]]$GivenTools = @()) {
    # the -Keep names are not offered, and with -Tools its names stand for the toolkit items
    $AppItems = @($AppItems | Where-Object { $_.name -notin $KeepNames })
    $listed = @(if ($GivenTools.Count -eq 0) { $Candidates | Where-Object { $_['name'] -notin $KeepNames } })
    $entries = @(@($AppItems | ForEach-Object { [ordered]@{ name = $_.name; text = "$($_.label), $($_.kind)" } }) +
        @($listed | ForEach-Object { [ordered]@{ name = $_['name']; text = "$($_['kind'])$(if ($_['item'].Contains('why')) { ": $($_['item']['why'])" })" } }))
    if ($entries.Count -eq 0) { return $GivenTools }
    $lines = for ($index = 0; $index -lt $entries.Count; $index++) { '{0,3}. [keep] {1} ({2})' -f ($index + 1), $entries[$index].name, $entries[$index].text }
    $known = @($entries | ForEach-Object { $_.name })
    $prompt = "Client programs and toolkit items on this PC, all kept:`n$($lines -join "`n")`nNumbers or names to uninstall, comma-separated, or all (empty = keep everything)"
    for (;;) {
        $tokens = @((Read-Host -Prompt $prompt).Trim() -split '[,\s]+' | Where-Object { $_ })
        if ($tokens.Count -eq 0) { return $GivenTools }
        if ('all' -in $tokens) {
            $owned = @($known | Where-Object { $null -eq $OwnedNames -or $_ -in $OwnedNames -or $_ -in @($AppItems | ForEach-Object { $_.name }) })
            $named = @($tokens | Where-Object { $_ -ne 'all' -and $_ -in $known })
            return @($owned + $named + $GivenTools | Select-Object -Unique)
        }
        $names = @($tokens | ForEach-Object { if ($_ -match $MenuNumberPattern -and [int]$_ -ge 1 -and [int]$_ -le $entries.Count) { $known[[int]$_ - 1] } else { $_ } })
        if (@($names | Where-Object { $_ -notin $known }).Count -eq 0) { return @($names + $GivenTools | Select-Object -Unique) }
        $prompt = "Numbers go from 1 to $($entries.Count), names as listed; numbers or names, comma-separated, or all (empty = keep everything)"
    }
}

# The picked programs join their plans' chosen parts; the other names are returned (the toolkit items picked).
function Add-PickedApp($Plans, [string[]]$Names) {
    foreach ($item in @(Get-AppPickItem $Plans | Where-Object { $_.name -in $Names })) {
        $plan = @($Plans | Where-Object { $_.client -eq $item.client })[0]
        if ($item.kind -notin $plan.chosen) { $plan.chosen.Add($item.kind) }
    }
    $appNames = @(Get-AppPickItem $Plans | ForEach-Object { $_.name })
    return @($Names | Where-Object { $_ -notin $appNames })
}
