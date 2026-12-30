# Client program functions, dot-sourced by install.ps1 and uninstall.ps1 after installer/common.ps1: which client
# programs and toolkit packages this PC has (winget, npm, mise, PowerShell modules, Claude Code plugins), whether a
# client is running, and the winget install of a client program.

# Tests: with AGENTS_INSTALL_TEST=1 these stand in for what winget, npm, mise, PowerShell and claude report
# (comma-separated: winget ids, npm:<package>, mise:<tool>, psmodule:<name>, plugin:<id>) and for running processes.
$TestPackagesVariable = 'AGENTS_TEST_INSTALLED_PACKAGES'
$TestProcessesVariable = 'AGENTS_TEST_RUNNING_PROCESSES'
# Marks an entry of the running programs that says what could not be checked, not what runs.
$UncheckedText = 'cannot be checked'
# Tests: the sources (mise, npm) that act as if they could not list what they installed.
$TestUnreadableVariable = 'AGENTS_TEST_UNREADABLE_SOURCES'
# The winget package of mise: with it installed, a mise or npm that lists nothing readable leaves its tools unknown.
$MisePackageId = 'jdx.mise'
# winget, npm, mise, psmodule: the sources that could not list their tools this time (filled as they are read).
$UnknownPackageSources = [System.Collections.Generic.List[string]]::new()
# winget exit codes that mean "nothing to do": already installed, no applicable update
$WingetNothingToDoExitCodes = @(-1978335135, -1978335189)
# winget exit code of an install that a restart of Windows finishes
$WingetRebootExitCode = -1978334967
# True when this run installed a client program or the toolkit changed programs or PATH: the closing steps then start with
# a new terminal window.
$ProgramChanged = $false
# True when the current client's own program was installed (install.ps1 resets it per client): only that client then asks
# for a restart, while a toolkit change ($ToolkitChanged in common.ps1) concerns every client (Test-ClientChanged).
$ClientProgramChanged = $false
# What Get-InstalledPackageSet found: one set of keys (winget ids, npm:, mise:, psmodule:, plugin:), each source read
# once per run, on first use (an install adds its id; an uninstall empties the cache).
$InstalledPackageCache = $null
$LoadedPackageSources = @{}
# `claude plugin list --json` as read by the 'plugin' source ($null: not read, or nothing came back).
$InstalledPluginList = $null
# True when `winget export` produced nothing, so a program is looked for with `winget list` one by one.
$WingetExportFailed = $false

# Reads one source into the cache: winget (one `winget export`), npm (global packages), mise, psmodule (the modules
# PowerShellGet installed, the only ones Uninstall-Module can remove) or plugin (Claude Code, user scope). Tests read
# AGENTS_TEST_INSTALLED_PACKAGES instead (and nothing else).
function Add-InstalledPackageSource([string]$SourceName) {
    $set = $script:InstalledPackageCache
    if ($env:AGENTS_INSTALL_TEST -eq '1') {
        foreach ($name in @("$([Environment]::GetEnvironmentVariable($TestPackagesVariable))" -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })) { [void]$set.Add($name) }
        if ($SourceName -in @("$([Environment]::GetEnvironmentVariable($TestUnreadableVariable))" -split ',')) { $UnknownPackageSources.Add($SourceName) }
        return
    }
    $PSNativeCommandUseErrorActionPreference = $false
    switch ($SourceName) {
        'winget' {
            if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { $UnknownPackageSources.Add('winget'); return }
            $exportPath = Join-Path $StagingDir 'winget-export.json'
            New-Item -ItemType Directory -Force $StagingDir | Out-Null
            Remove-Item -LiteralPath $exportPath -Force -ErrorAction SilentlyContinue
            $exportOutput = & winget export -o $exportPath --accept-source-agreements --disable-interactivity 2>&1
            $exportCode = $LASTEXITCODE
            $export = $null
            if (Test-Path -LiteralPath $exportPath) { try { $export = Read-JsonFile $exportPath } catch { $export = $null } }
            if (-not $export) {
                $script:WingetExportFailed = $true
                $UnknownPackageSources.Add('winget')
                $exportText = ($exportOutput -join ' ')
                $Issues.Add("winget could not list the installed packages (exit ${exportCode}: $($exportText.Substring(0, [Math]::Min(200, $exportText.Length)))); programs are looked for one by one, and an installed one may show as absent")
            }
            foreach ($wingetSource in @($(if ($export) { $export['Sources'] }))) {
                foreach ($package in @($wingetSource['Packages'])) { if ($package) { [void]$set.Add("$($package['PackageIdentifier'])") } }
            }
        }
        'npm' {
            if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { $UnknownPackageSources.Add('npm'); return }
            $npmText = (& npm ls -g --depth=0 --json 2>$null) -join "`n"
            try { $npm = ConvertFrom-JsonText $npmText } catch { $npm = $null }
            if ($npm -is [System.Collections.IDictionary] -and $npm['dependencies'] -is [System.Collections.IDictionary]) {
                foreach ($name in @($npm['dependencies'].Keys)) { [void]$set.Add("npm:$name") }
            }
            if ($npm -isnot [System.Collections.IDictionary]) { $UnknownPackageSources.Add('npm') }
        }
        'mise' {
            if (-not (Get-Command mise -ErrorAction SilentlyContinue)) { $UnknownPackageSources.Add('mise'); return }
            $miseText = (& mise ls -g --json 2>$null) -join "`n"
            try { $mise = ConvertFrom-JsonText $miseText } catch { $mise = $null }
            if ($mise -is [System.Collections.IDictionary]) { foreach ($name in @($mise.Keys)) { [void]$set.Add("mise:$name") } }
            else { $UnknownPackageSources.Add('mise') }
        }
        'psmodule' {
            # PowerShellGet's records, not Get-Module: a module that ships with Windows (Pester 3.4) cannot be uninstalled
            try { foreach ($module in @(Get-InstalledModule -ErrorAction Stop)) { [void]$set.Add("psmodule:$($module.Name)") } }
            catch {
                $UnknownPackageSources.Add('psmodule')
                Write-Verbose "no PowerShellGet module records: $($_.Exception.Message)"
            }
        }
        'plugin' {
            if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { return }
            $plugins = @(Invoke-ClaudeJsonSafe @('plugin', 'list', '--json'))
            # kept for Install-Plugin (id, scope, enabled), so the claude CLI lists the plugins once per run; an empty or
            # failed list is not kept (it cannot be told apart), the reader then asks claude itself
            if ($plugins.Count -gt 0) { $script:InstalledPluginList = $plugins }
            foreach ($plugin in $plugins) {
                if ($plugin -is [System.Collections.IDictionary] -and $plugin['scope'] -eq 'user') { [void]$set.Add("plugin:$($plugin['id'])") }
            }
        }
    }
}

# The cache with the given sources read (each only once); the other sources stay unread.
function Get-InstalledPackageSet([string[]]$Sources) {
    if ($null -eq $script:InstalledPackageCache) {
        $script:InstalledPackageCache = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $script:LoadedPackageSources = @{}
        $UnknownPackageSources.Clear()
    }
    foreach ($source in $Sources) {
        if ($script:LoadedPackageSources.ContainsKey($source)) { continue }
        $script:LoadedPackageSources[$source] = $true
        Add-InstalledPackageSource $source
    }
    return , $script:InstalledPackageCache
}

# The set of this PC's winget package ids, npm global packages and mise tools; with -Toolkit also the PowerShell modules
# and Claude Code plugins (the slow part, read only on request). The install steps read only the sources they need,
# through Get-InstalledPackageSet.
function Get-InstalledPackage([switch]$Toolkit) {
    $sources = @('winget', 'npm', 'mise')
    if ($Toolkit) { $sources += @('psmodule', 'plugin') }
    return , (Get-InstalledPackageSet $sources)
}

# mise and npm when their tools are unknown though winget lists mise (without mise there is nothing to miss).
function Get-UnknownToolSource {
    if (-not (Get-InstalledPackageSet @('winget', 'npm', 'mise')).Contains($MisePackageId)) { return @() }
    return @($UnknownPackageSources | Where-Object { $_ -in @('mise', 'npm') } | Select-Object -Unique)
}

# The kinds of toolkit item (winget, mise, psmodule) the last listing could not read, so an absent one may be there all
# the same. A mise that is not found counts only when it may be on the PC: winget lists it, or lists nothing itself.
function Get-UnlistedToolKind {
    $kinds = @('winget', 'psmodule' | Where-Object { $_ -in $UnknownPackageSources })
    $mayHaveMise = 'winget' -in $kinds -or (Get-InstalledPackageSet @('winget')).Contains($MisePackageId)
    if ('mise' -in $UnknownPackageSources -and $mayHaveMise) { $kinds += 'mise' }
    return $kinds
}

# True when winget lists the package (used when `winget export` failed).
function Test-WingetListed([string]$PackageId) {
    if ($env:AGENTS_INSTALL_TEST -eq '1') { return $false }
    $PSNativeCommandUseErrorActionPreference = $false
    & winget list --id $PackageId -e --accept-source-agreements --disable-interactivity 2>&1 | Out-Null
    return $LASTEXITCODE -eq 0
}

# True when the last Invoke-ClaudeJsonSafe got no JSON, so its empty answer does not mean "none".
$ClaudeJsonFailed = $false

# `claude <args>` as parsed JSON; @() when it fails.
function Invoke-ClaudeJsonSafe([string[]]$Arguments) {
    $PSNativeCommandUseErrorActionPreference = $false
    $script:ClaudeJsonFailed = $true
    $text = (& claude @Arguments 2>$null) -join "`n"
    if ($LASTEXITCODE -ne 0 -or -not $text.Trim()) { return @() }
    try { $parsed = ConvertFrom-JsonText $text } catch { return @() }
    $script:ClaudeJsonFailed = $false
    # ConvertFrom-JsonText hands a JSON list back as one list: @() makes it the plugin items themselves
    return @($parsed)
}

# How a client program is installed here: winget, npm, native (its files), command (on PATH by another way) or ''.
# Tests count only what AGENTS_TEST_INSTALLED_PACKAGES names and the scratch home's files.
# Only the sources the app can come from are read (winget for its package, npm for its npm name).
function Get-AppSource($App) {
    if ($App['package']) {
        $installed = Get-InstalledPackageSet @('winget')
        if ($installed.Contains($App['package'])) { return 'winget' }
        if ($WingetExportFailed -and (Test-WingetListed $App['package'])) { return 'winget' }
    }
    if ($App.Contains('npm') -and $App['npm'] -and (Get-InstalledPackageSet @('npm')).Contains("npm:$($App['npm'])")) { return 'npm' }
    if ($App.Contains('nativeFiles') -and @(Get-AppNativePath $App | Where-Object { Test-Path -LiteralPath $_ }).Count -gt 0) { return 'native' }
    if ($env:AGENTS_INSTALL_TEST -ne '1' -and $App['command'] -and (Get-Command $App['command'] -CommandType Application -ErrorAction SilentlyContinue)) { return 'command' }
    return ''
}

# A program's own files (~/ = the home folder) as full paths.
function Get-AppNativePath($App) {
    return @(@($App['nativeFiles']) | Where-Object { $_ } | ForEach-Object { if ($_.StartsWith('~/')) { Get-FullPath (Join-Path $HOME $_.Substring(2)) } else { $_ } })
}

# The client processes running now (tests: AGENTS_TEST_RUNNING_PROCESSES), by the app's process names.
function Get-RunningClientProcess([string[]]$Names) {
    if ($env:AGENTS_INSTALL_TEST -eq '1') {
        $running = @("$([Environment]::GetEnvironmentVariable($TestProcessesVariable))" -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        return @($Names | Where-Object { $_ -in $running })
    }
    return @(Get-Process -Name $Names -ErrorAction SilentlyContinue | ForEach-Object { "$($_.ProcessName) (PID $($_.Id))" } | Select-Object -Unique)
}

# The node processes running an npm-installed program now (tests: npm:<package> in AGENTS_TEST_RUNNING_PROCESSES): an
# npm CLI runs as node.exe with its package folder on the command line.
function Get-RunningNpmProgram([string[]]$Packages) {
    $Packages = @($Packages | Where-Object { $_ })
    if ($Packages.Count -eq 0) { return @() }
    if ($env:AGENTS_INSTALL_TEST -eq '1') {
        $running = @("$([Environment]::GetEnvironmentVariable($TestProcessesVariable))" -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        return @($Packages | Where-Object { "npm:$_" -in $running } | ForEach-Object { "node ($_)" })
    }
    try { $nodes = @(Get-CimInstance -ClassName Win32_Process -Filter "Name = 'node.exe'" -ErrorAction Stop) }
    catch { return @("node $UncheckedText`: the process list could not be read ($($_.Exception.Message)); close every node program, then run uninstall.ps1 again") }
    # Windows withholds the command line of an elevated or another account's process: it may or may not be a client
    $withheld = @($nodes | Where-Object { -not $_.CommandLine } | ForEach-Object { "node (PID $($_.ProcessId)) $UncheckedText`: run uninstall.ps1 from an elevated terminal, or close it" })
    return @($withheld) + @(foreach ($package in $Packages) {
            # the folder name ends at a "/": node_modules/@openai/codex-sdk is not node_modules/@openai/codex
            $folder = "node_modules/$package/".ToLowerInvariant()
            foreach ($node in $nodes) {
                if ("$($node.CommandLine)".Replace('\', '/').ToLowerInvariant().Contains($folder)) { "node $package (PID $($node.ProcessId))" }
            }
        })
}

# Why nothing of a client goes now, from its running entries: what runs, and what could not be checked.
function Get-BusyReason([string[]]$Entries) {
    $unchecked = @($Entries | Where-Object { $_.Contains($UncheckedText) })
    $running = @($Entries | Where-Object { -not $_.Contains($UncheckedText) })
    if ($running.Count -eq 0) { return "whether it runs is not known ($($unchecked -join '; '))" }
    return @("it is running ($($running -join ', '))") + $unchecked -join '; '
}

# Installs a client program with winget unless it is present (its command on PATH, or its winget package).
function Install-AppPackage($App) {
    $present = Get-AppSource $App
    if ($present) { Write-Output "present: $($App['name'])$(if ($present -eq 'winget') { " ($($App['package']))" })"; return }
    Install-MissingProgram -PackageId $App['package'] -Name $App['name']
}

# The winget step for a program that was not found. Without winget it is a step to do by hand, also in a dry run, which
# would otherwise name a command this PC cannot run. $Download: where else it comes from.
function Install-MissingProgram([string]$PackageId, [string]$Name, [string]$Download = '') {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        $otherWay = if ($Download) { "$Download, or " }
        $ManualSteps.Add("install $Name (${otherWay}winget install -e --id $PackageId once winget is available)")
        return
    }
    if ($DryRun) { Write-Output "dry-run: winget install -e --id $PackageId"; return }
    Assert-NotTestInstall "the $Name step"
    Invoke-WingetInstall -PackageId $PackageId -Name $Name | Out-Null
}

# The one winget install of a client program (the desktop apps and every CLI use it): a package already there is left
# alone (--no-upgrade, like setup.ps1), "nothing to do" exit codes count as done and the session PATH is refreshed.
# Prints "done: ..." or adds an issue with the exit code and the last 200 characters of winget's text; returns whether it worked (the
# line goes to the information stream, not the output, which carries the result). $ProgramChanged and
# $ClientProgramChanged are set only by a real install.
function Invoke-WingetInstall([string]$PackageId, [string]$Name) {
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & winget install -e --no-upgrade --id $PackageId --disable-interactivity --accept-package-agreements --accept-source-agreements 2>&1
    $exitCode = $LASTEXITCODE
    $needsRestart = $exitCode -eq $WingetRebootExitCode
    if ($exitCode -eq 0 -or $needsRestart -or $exitCode -in $WingetNothingToDoExitCodes) {
        Write-Information "done: winget install $PackageId" -InformationAction Continue
        if ($needsRestart) { $ManualSteps.Add("restart Windows to finish installing $Name") }
        if ($exitCode -eq 0 -or $needsRestart) { $script:ProgramChanged = $true; $script:ClientProgramChanged = $true }
        # the next Get-AppSource of this run sees it without another `winget export`
        if ($null -ne $script:InstalledPackageCache) { [void]$script:InstalledPackageCache.Add($PackageId) }
        # its command is on the registry PATH now; the later steps of this run look for it here
        if (Get-Command Add-RegistryPathToSession -ErrorAction SilentlyContinue) { Add-RegistryPathToSession }
        return $true
    }
    $Issues.Add("$Name install failed (exit $exitCode): $(Get-TextTail ($output -join ' '))")
    return $false
}

# --- toolkit items on this PC (they need the inventory: $Inventory and inventory.ps1)

# Where setup.ps1 unpacks a release-zip item.
function Get-ReleaseZipFolder($Tool) { return Join-Path $env:LOCALAPPDATA "Programs\$($Tool['id'])\$($Tool['folder'])" }

# The folders of a release-zip item that are there, whatever version they are of: the inventory's folder name with any
# version number in its place. Other folders beside them are the owner's.
function Get-ReleaseZipFolderPresent($Tool) {
    $current = Get-ReleaseZipFolder $Tool
    $parent = Split-Path -Parent $current
    if (-not (Test-Path -LiteralPath $parent)) { return @() }
    $namePattern = [regex]::Escape($Tool['folder'])
    if ($Tool.Contains('version')) { $namePattern = $namePattern.Replace([regex]::Escape($Tool['version']), '\d+(\.\d+)*') }
    return @(Get-ChildItem -LiteralPath $parent -Directory -Force | Where-Object { $_.Name -match "^$namePattern`$" } | ForEach-Object { $_.FullName })
}

# A winget item's installed package id: the pinned one, or for a runtime with an LTS line (installed at the major its
# vendor's feed named then) the newest installed id of that line; the pinned id when none is installed.
function Get-InstalledWingetPackage($Tool, $Installed) {
    if (-not $Tool.Contains('versionLine') -or $Installed.Contains($Tool['package'])) { return $Tool['package'] }
    $pattern = '^' + [regex]::Escape($Tool['versionLine']['package']).Replace('\{major}', '(\d+)') + '$'
    $matching = @($Installed | Where-Object { $_ -match $pattern } | Sort-Object { [int]([regex]::Match($_, $pattern).Groups[1].Value) } -Descending)
    if ($matching.Count -eq 0) { return $Tool['package'] }
    return $matching[0]
}

# The other installed ids of a runtime line: the majors beside the one the uninstall takes.
function Get-OtherLineId($Tool, $Installed, [string]$Chosen) {
    if (-not $Tool.Contains('versionLine')) { return @() }
    $pattern = '^' + [regex]::Escape($Tool['versionLine']['package']).Replace('\{major}', '(\d+)') + '$'
    return @($Installed | Where-Object { $_ -match $pattern -and $_ -ne $Chosen })
}

# The toolkit items of the inventory that are on this PC: tools (winget, mise, PowerShell module) and Claude plugins.
function Get-ToolkitCandidate {
    $installed = Get-InstalledPackage -Toolkit
    $candidates = [System.Collections.Generic.List[object]]::new()
    foreach ($tool in @($Inventory['tools'] | Where-Object { $_ -and (Test-InstallableItem $_) })) {
        if ($tool['kind'] -eq 'release-zip') {
            if (@(Get-ReleaseZipFolderPresent $tool).Count -gt 0) { $candidates.Add([ordered]@{ name = $tool['id']; kind = 'release-zip'; package = $tool['id']; item = $tool }) }
            continue
        }
        $key = switch ($tool['kind']) {
            'winget' { Get-InstalledWingetPackage $tool $installed }
            'mise' { "mise:$(Get-MiseToolName $tool['package'])" }
            'psmodule' { "psmodule:$($tool['package'])" }
            default { '' }
        }
        if (-not $key -or -not $installed.Contains($key)) { continue }
        $package = if ($tool['kind'] -eq 'winget') { $key } else { $tool['package'] }
        $candidate = [ordered]@{ name = $tool['id']; kind = $tool['kind']; package = $package; item = $tool }
        if ($tool['kind'] -eq 'winget') { $candidate['otherIds'] = @(Get-OtherLineId $tool $installed $package) }
        $candidates.Add($candidate)
    }
    foreach ($plugin in @($(if ($Inventory.Contains('plugins')) { $Inventory['plugins'] }) | Where-Object { $_ })) {
        if ($installed.Contains("plugin:$($plugin['id'])")) { $candidates.Add([ordered]@{ name = Get-PluginName $plugin['id']; kind = 'plugin'; package = $plugin['id']; item = $plugin }) }
    }
    return , $candidates
}

# The names alone. Get-ToolkitCandidate hands its list over in one piece, so it goes into a pipe only in ( ).
function Get-ToolkitName {
    return @((Get-ToolkitCandidate) | ForEach-Object { $_['name'] })
}

# After the toolkit step: records the tools that are here now and were not before it. A kind the listing before could not
# read is left out and named, so uninstall.ps1 never takes a tool that may have been the PC's own; a plugin is no work of
# this step (Install-Plugin records the plugins it adds).
function Save-NewToolRecord([string[]]$NamesBefore, [string[]]$UnlistedKinds) {
    $script:InstalledPackageCache = $null
    $new = @((Get-ToolkitCandidate) | Where-Object { $_['name'] -notin $NamesBefore -and $_['kind'] -ne 'plugin' })
    $unsure = @($new | Where-Object { $_['kind'] -in $UnlistedKinds } | ForEach-Object { $_['name'] } | Sort-Object)
    if ($unsure.Count -gt 0) {
        Write-Output "note: $($unsure -join ', ') $(if ($unsure.Count -eq 1) { 'was' } else { 'were' }) not recorded as installed by the set-up: what $($UnlistedKinds -join ', ') had installed before could not be listed; uninstall.ps1 takes them only by name (-Tools)"
    }
    Add-InstalledRecord @($new | ForEach-Object { $_['name'] } | Where-Object { $_ -notin $unsure })
}
