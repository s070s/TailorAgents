# GitHub Copilot CLI steps of install.ps1 (dot-sourced per step by Invoke-ClientStep in installer/common.ps1): the
# Copilot CLI check, the settings.json and mcp-config.json merges, the hook config (hooks/tailor-agents.json) and
# the sign-in and secret reminders. config.json is the CLI's own state (sign-in, trusted folders) and is never touched;
# so are the PC's own hook files, instructions and copilot-instructions.md. Reads the shared state that common.ps1
# describes: $ConfigDir, $ClientTree, $Inventory, $Selection, $ClientOptions.

$CopilotPackageId = 'GitHub.Copilot'
# Where the winget package puts copilot.exe (it is not always on PATH).
$CopilotExeRelativePath = 'GitHubCopilotCLI\copilot.exe'
# The hook template of the rendered tree and where it goes: Copilot reads every *.json file below hooks/.
$HookTemplateName = 'tailor-agents.hooks.json'
$HookFileRelativePath = 'hooks\tailor-agents.json'
# The GitHub Copilot app runs only hooks of a repository or of a plugin, so the hooks also go into a local plugin: the
# marketplace folder of the config dir (its two manifests come with the tree, its hooks.json is written here).
$PluginFolderName = 'desktop-app'
$MarketplaceName = 'tailor-agents'
$HookPluginName = 'tailor-agents-hooks'
$HookPluginId = "$HookPluginName@$MarketplaceName"
$PluginHookRelativePath = "$PluginFolderName\plugins\$HookPluginName\hooks.json"
$AdapterNamePattern = 'copilot-adapter\.mjs'
$RepoHookDataFiles = @('hooks\cc\client.json', 'hooks\cc\shell-policy.json')
# The hook file's name before the repo was renamed from OptimizeAgentsForPc (2026-12-20). Copilot runs every
# hooks/*.json, so it goes (backed up) wherever the current one is written or removed, or each guard would run twice.
$FormerHookFileRelativePath = 'hooks\optimize-agents.json'
# settings.json lists that the repo and the PC both add to: their union is kept.
$UnionSettingKeys = @('ignoredSkillsLocations', 'disabledMcpServers')
$DisabledServersKey = 'disabledMcpServers'
# Inventory servers this run adds to mcp-config.json that start disabled; the settings.json merge adds them to
# disabledMcpServers (a later run leaves the PC's own enable or disable choice alone).
$NewlyDisabledServers = [System.Collections.Generic.List[string]]::new()
# Inventory servers this PC did not choose that stay because they hold something of its own.
$KeptOwnServers = [System.Collections.Generic.List[string]]::new()

# The MCP servers uninstall.ps1 took out of mcp-config.json (they leave disabledMcpServers too).
$RemovedServers = [System.Collections.Generic.List[string]]::new()

# The GitHub Copilot app (built on the CLI, docs/CLIENT-FACTS.md) first, then the CLI (-SkipApp: neither; -SkipCli: no
# CLI).
function Install-ClientApp {
    if ($ClientOptions.SkipApp) { return }
    $desktop = @(Get-ClientApp | Where-Object { $_['kind'] -eq 'desktop' })[0]
    Write-Output "--- $($desktop['name'])"
    Install-AppPackage $desktop
    if (-not $ClientOptions.SkipCli) { Install-CopilotApp }
}

function Get-ClientApp {
    return @(
        [ordered]@{ kind = 'desktop'; name = 'GitHub Copilot app'; package = 'GitHub.CopilotApp'; command = ''; processes = @('github', 'GitHub Copilot', 'GitHubCopilot') }
        [ordered]@{ kind = 'cli'; name = 'GitHub Copilot CLI'; package = $CopilotPackageId; command = 'copilot'; npm = '@github/copilot'; processes = @('copilot') }
    )
}

# The native config files, and every hook file Copilot reads (*.json below hooks/, subfolders included). The repo's own
# data files there are no hook files of the PC's: named here, they would keep the scripts they list.
function Get-ClientConfigFile {
    $hookFolder = Join-Path $ConfigDir 'hooks'
    $hookFiles = if (Test-Path -LiteralPath $hookFolder) {
        @(Get-ChildItem -LiteralPath $hookFolder -Filter '*.json' -File -Recurse | ForEach-Object { [IO.Path]::GetRelativePath($ConfigDir, $_.FullName) } | Where-Object { $_ -notin $RepoHookDataFiles })
    }
    else { @() }
    return @(@('settings.json', 'mcp-config.json') + $hookFiles)
}

# uninstall.ps1: mcp-config.json and settings.json without the repo's part, and the repo's hook file.
function Clear-ClientConfig {
    Add-SharedPluginRemovalStep 'copilot' 'remove them with `copilot plugin uninstall`'
    $RemovedServers.Clear()
    $issuesBefore = $Issues.Count
    $oldCopiesBefore = $script:OldCopyIssueCount
    Clear-CopilotMcpConfig
    Clear-CopilotSetting
    # a config that could not be read still needs its guard hooks (an old copy the bin did not take says nothing about it)
    if ($Issues.Count - $issuesBefore -gt $script:OldCopyIssueCount - $oldCopiesBefore) { return }
    Clear-CopilotHookPlugin
    Clear-CopilotHook $HookFileRelativePath
    if (Test-Path -LiteralPath (Join-Path $ConfigDir $FormerHookFileRelativePath)) { Clear-CopilotHook $FormerHookFileRelativePath }
}

# The plugin leaves Copilot before its hooks.json goes; a failed command keeps the file, which the plugin still runs.
function Clear-CopilotHookPlugin {
    if (-not (Test-Path -LiteralPath (Join-Path $ConfigDir $PluginHookRelativePath))) { return }
    $program = Get-CopilotProgram
    if (-not $program) {
        $ManualSteps.Add("copilot: run ``copilot plugin uninstall $HookPluginName`` (the hooks plugin of the set-up)")
    }
    elseif ($HookPluginId -in (Read-CopilotPluginState).plugins) {
        if ($env:AGENTS_INSTALL_TEST -eq '1' -and -not $DryRun) { Write-Output "test: $HookPluginId stays registered"; return }
        $issueCountBefore = $Issues.Count
        Invoke-SharedPluginCommand $program @('plugin', 'uninstall', $HookPluginName) "uninstall $HookPluginName"
        if ($Issues.Count -gt $issueCountBefore) { return }
    }
    Clear-GeneratedFile $PluginHookRelativePath -Backup
}

# The repo's hook file goes; the PC's own entries stay in it (a copy of the whole file goes into the backup folder first).
function Clear-CopilotHook([string]$RelativePath) {
    $path = Join-Path $ConfigDir $RelativePath
    $own = Get-OwnHookEntry $path
    if ($own.Count -eq 0) { Clear-GeneratedFile $RelativePath -Backup; return }
    $document = Read-JsonFile $path
    $entryCount = @($document['hooks'].Values | ForEach-Object { $_ } | Where-Object { $null -ne $_ }).Count
    $ownCount = @($own.Values | ForEach-Object { $_ }).Count
    # a second pass finds only the PC's entries: its backup would replace that of the whole file
    if ($ownCount -eq $entryCount) { return }
    Save-BackupCopy @($path) $ConfigDir $ClientId
    if ($BackupFailures.Contains($path)) { return }
    $document['hooks'] = $own
    Save-RewrittenFile $path (($document | ConvertTo-Json -Depth 50) + "`n")
    $TouchedConfigFiles.Add($path)
    Write-Output "kept: $ownCount hook(s) of this PC in $($RelativePath.Replace('\', '/'))"
}

# The repo's servers go whole (with the PC's tokens for them) unless the PC changed their repo keys.
function Clear-CopilotMcpConfig {
    Write-Output '--- mcp-config.json'
    $incoming = Read-TreeJson 'mcp-config.json'
    if ($null -eq $incoming) { Write-Output 'absent in repo: mcp-config.json'; return }
    $record = Get-RepoRecord 'mcp-config.json'
    $incoming = Merge-Dictionary $(if ($record) { $record } else { $incoming }) ([ordered]@{})
    $repoServers = if ($incoming['mcpServers'] -is [System.Collections.IDictionary]) { $incoming['mcpServers'] } else { [ordered]@{} }
    $incoming.Remove('mcpServers')
    $withoutRepoServers = {
        param($Document)
        # -KeepMcpServers: the repo's servers stay as the PC's own
        if ($KeepMcpServers -or $Document['mcpServers'] -isnot [System.Collections.IDictionary]) { return $Document }
        $servers = Merge-Dictionary $Document['mcpServers'] ([ordered]@{})
        foreach ($name in (Clear-RepoEntry $servers $repoServers 'mcp-config.json: mcpServers' @('headers', 'env'))) { $RemovedServers.Add($name) }
        if ($servers.Count -eq 0) { $Document.Remove('mcpServers') } else { $Document['mcpServers'] = $servers }
        return $Document
    }
    Clear-RepoJson -Path (Join-Path $ConfigDir 'mcp-config.json') -Label 'mcp-config.json' -Incoming $incoming -Prepare $withoutRepoServers
}

# The repo's agents go whole (with the PC's model for them: the agent files go too); a removed server leaves
# disabledMcpServers; the rest as Select-NonRepoValue says (the union lists lose the repo's items).
function Clear-CopilotSetting {
    Write-Output '--- settings.json'
    $incoming = Read-TreeJson 'settings.json'
    if ($null -eq $incoming) { Write-Output 'absent in repo: settings.json'; return }
    $record = Get-RepoRecord 'settings.json'
    $incoming = Merge-Dictionary $(if ($record) { $record } else { $incoming }) ([ordered]@{})
    $repoAgents = [ordered]@{}
    if ($incoming['subagents'] -is [System.Collections.IDictionary]) {
        $incoming['subagents'] = Merge-Dictionary $incoming['subagents'] ([ordered]@{})
        if ($incoming['subagents']['agents'] -is [System.Collections.IDictionary]) { $repoAgents = $incoming['subagents']['agents'] }
        $incoming['subagents'].Remove('agents')
    }
    $withoutRepoEntries = {
        param($Document)
        if ($Document['subagents'] -is [System.Collections.IDictionary] -and $Document['subagents']['agents'] -is [System.Collections.IDictionary]) {
            $subagents = Merge-Dictionary $Document['subagents'] ([ordered]@{})
            $agents = Merge-Dictionary $subagents['agents'] ([ordered]@{})
            [void](Clear-RepoEntry $agents $repoAgents 'settings.json: subagents.agents' @('model'))
            if ($agents.Count -eq 0) { $subagents.Remove('agents') } else { $subagents['agents'] = $agents }
            if ($subagents.Count -eq 0) { $Document.Remove('subagents') } else { $Document['subagents'] = $subagents }
        }
        if ($Document[$DisabledServersKey] -is [System.Collections.IList]) {
            $kept = @($Document[$DisabledServersKey] | Where-Object { $_ -notin $RemovedServers })
            if ($kept.Count -eq 0) { $Document.Remove($DisabledServersKey) } else { $Document[$DisabledServersKey] = $kept }
        }
        return $Document
    }
    Clear-RepoJson -Path (Join-Path $ConfigDir 'settings.json') -Label 'settings.json' -Incoming $incoming -MapPaths @('subagents') -Prepare $withoutRepoEntries
}

function Merge-ClientConfig {
    Install-CopilotMcpConfig
    Install-CopilotSetting
    Install-CopilotHook
}

# A live config file for the checks after the merge: its parsed document ($null when missing or empty), and readable =
# $false for text that does not parse, which the merge reported and left alone: nothing can be checked in it.
function Read-MergedConfig([string]$FileName) {
    try { return [ordered]@{ readable = $true; document = Read-JsonFile (Join-Path $ConfigDir $FileName) } }
    catch { return [ordered]@{ readable = $false; document = $null } }
}

# The models of the subagents are per PC (the repo sets only their effort); without them every subagent runs on
# the session's model, so the tiers the instructions promise do not exist.
function Add-MissingModelStep {
    $settings = Read-MergedConfig 'settings.json'
    if (-not $settings.readable) { return }
    $missing = @('searcher', 'implementer', 'reviewer', 'researcher', 'planner', 'writer', 'media-maker', 'tester', 'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst' | Where-Object { -not (Test-ConfigPathSet $settings.document "subagents.agents.$_.model") })
    if ($missing.Count -eq 0) { return }
    $ManualSteps.Add("set a model for the subagents $($missing -join ', ') (settings.json subagents.agents.<name>.model, or /subagents in copilot): a cheap one for searcher, the strongest for reviewer, security-reviewer, legal-reviewer, planner and releaser, a mid one for the rest; without it they run on the session's model")
}

function Add-ClientInventoryItem {
    Add-SharedPluginItem
}

function Complete-ClientInstall {
    if (-not $ClientOptions.SkipPlugins) { Install-SharedPlugin 'copilot' 'install' }
    Register-CopilotHookPlugin
    Add-MissingSecretStep
    Add-MissingModelStep
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        $ManualSteps.Add('install Node.js (mise use -g node@lts): Copilot starts the guard hooks with node, and without it no guard runs')
    }
    if (Test-ClientChanged) { $ManualSteps.Add('quit every running copilot session and start it again, so the new hooks, instructions, skills and agents load') }
    $ManualSteps.Add('sign in: `copilot`, then `/login` (the sign-in stays in Copilot''s own store, never in this repo) (skip this when you are signed in already)')
}

# The GitHub Copilot CLI from winget; a copy on PATH or in the winget folder counts as present.
function Install-CopilotApp {
    Write-Output '--- GitHub Copilot CLI'
    $wingetExe = Join-Path $env:LOCALAPPDATA $CopilotExeRelativePath
    $onPath = Get-Command copilot -ErrorAction SilentlyContinue
    if ($onPath) { Write-Output "present: copilot ($($onPath.Source))"; return }
    if (Test-Path -LiteralPath $wingetExe) { Write-Output "present: copilot ($wingetExe)"; return }
    Install-MissingProgram -PackageId $CopilotPackageId -Name 'GitHub Copilot CLI'
}

# The command that runs the Copilot CLI: `copilot` on PATH, else the winget copy (not on PATH right after its install);
# $null when there is neither.
function Get-CopilotProgram {
    if (Get-Command copilot -ErrorAction SilentlyContinue) { return 'copilot' }
    $wingetExe = Join-Path $env:LOCALAPPDATA $CopilotExeRelativePath
    if (Test-Path -LiteralPath $wingetExe) { return $wingetExe }
    return $null
}

# Registers the hooks plugin once. -SkipPlugins does not skip it: it carries the guards, it is no optional plugin.
function Register-CopilotHookPlugin {
    Write-Output '--- hooks plugin (GitHub Copilot app)'
    $state = Read-CopilotPluginState
    if ($HookPluginId -in $state.plugins) { Write-Output "present: $HookPluginId"; return }
    $marketplaceFolder = Join-Path $ConfigDir $PluginFolderName
    $program = Get-CopilotProgram
    if (-not $program) {
        $ManualSteps.Add("install the GitHub Copilot CLI, then run ``copilot plugin marketplace add `"$marketplaceFolder`"`` and ``copilot plugin install $HookPluginId`` (without them the GitHub Copilot app runs no guard)")
        return
    }
    if ($env:AGENTS_INSTALL_TEST -eq '1' -and -not $DryRun) { Write-Output "test: $HookPluginId is not registered"; return }
    if ($MarketplaceName -notin $state.marketplaces) {
        Invoke-SharedPluginCommand $program @('plugin', 'marketplace', 'add', $marketplaceFolder) "marketplace add $MarketplaceName"
    }
    Invoke-SharedPluginCommand $program @('plugin', 'install', $HookPluginId) "install $HookPluginId"
}

# A rendered tree's JSON file with the config-dir tokens filled in; $null when the tree lacks it (the caller says so:
# a line written here would join the returned value).
function Read-TreeJson([string]$Name) {
    $path = Join-Path $ClientTree $Name
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    return ConvertFrom-PortableNode (ConvertFrom-JsonText (Get-Content -LiteralPath $path -Raw))
}

# The inventory's MCP entries by id.
function Get-InventoryServer {
    $servers = @{}
    foreach ($server in @($(if ($Inventory.Contains('mcp')) { $Inventory['mcp'] }) | Where-Object { $_ })) { $servers[$server['id']] = $server }
    return $servers
}

# The repo's value over the PC's: objects key by key at every depth, so the PC's own keys stay (and the values sync.ps1
# keeps out of the repo: tokens). A list is the repo's, unless the PC's is that list plus items sync left out of it
# ($SecretPaths: the dotted paths copilot.meta.json records).
function Merge-CopilotValue($Existing, $Incoming, [string]$Path, [string[]]$SecretPaths) {
    if ($Incoming -is [System.Collections.IDictionary] -and $Existing -is [System.Collections.IDictionary]) {
        $merged = Merge-Dictionary $Existing $Incoming
        foreach ($key in @($Incoming.Keys | Where-Object { $Existing.Contains($_) })) {
            $merged[$key] = Merge-CopilotValue $Existing[$key] $Incoming[$key] "$Path.$key".TrimStart('.') $SecretPaths
        }
        return $merged
    }
    if ($Incoming -is [System.Collections.IList] -and $Existing -is [System.Collections.IList] -and (Test-ListWithSecretItem $Existing $Incoming $Path $SecretPaths)) {
        return , $Existing
    }
    return , $Incoming
}

# True when the PC's list without the items at the recorded secret positions is the repo's list.
function Test-ListWithSecretItem($PcList, $RepoList, [string]$Path, [string[]]$SecretPaths) {
    $pattern = '^' + [regex]::Escape($Path) + '\.(\d+)(\.|$)'
    $secretPositions = @($SecretPaths | ForEach-Object { if ($_ -match $pattern) { [int]$Matches[1] } })
    if ($secretPositions.Count -eq 0) { return $false }
    $rest = @(for ($position = 0; $position -lt $PcList.Count; $position++) { if ($position -notin $secretPositions) { , $PcList[$position] } })
    if ($rest.Count -ne $RepoList.Count) { return $false }
    for ($position = 0; $position -lt $rest.Count; $position++) {
        if (-not (Test-SameConfigValue $rest[$position] $RepoList[$position])) { return $false }
    }
    return $true
}

# One server: the repo wins per key it sets (command, args, type), as Merge-CopilotValue says; the args list sync took a
# token out of stays the PC's own.
function Merge-CopilotServer([string]$Name, $Existing, $Incoming) {
    # a copy: the repair below must not change the repo's part, which is recorded
    $merged = Merge-Dictionary (Merge-CopilotValue $Existing $Incoming "mcpServers.$Name" (Get-SecretKeyPath 'secretConfigKeys')) ([ordered]@{})
    # an args list that sync took a key out of stays the PC's own, key included
    if ($Existing -is [System.Collections.IDictionary] -and $Existing.Contains('args') -and $Incoming.Contains('args')) {
        $secretList = Get-SecretListSpec (Join-Path $ClientTree 'copilot.meta.json') 'secretConfigKeys' "mcpServers.$Name.args"
        $merged['args'] = Resolve-SecretList $Existing['args'] $Incoming['args'] $secretList
    }
    # an earlier install could leave a one-item list as a string and an empty one as null
    if ($merged.Contains('args') -and $merged['args'] -isnot [System.Collections.IList]) {
        $merged['args'] = [object[]]@($merged['args'] | Where-Object { $null -ne $_ })
    }
    return $merged
}

# True when a server holds something the repo never writes: a key its entry lacks, or a header or env entry of the PC's
# own. Without a repo entry to compare with, everything is the PC's.
function Test-OwnServerContent($Server, $RepoServer) {
    if ($Server -isnot [System.Collections.IDictionary] -or $RepoServer -isnot [System.Collections.IDictionary]) { return $true }
    if (@($Server.Keys | Where-Object { -not $RepoServer.Contains($_) }).Count -gt 0) { return $true }
    foreach ($mapName in @('headers', 'env')) {
        if ($Server[$mapName] -isnot [System.Collections.IDictionary]) { continue }
        foreach ($name in @($Server[$mapName].Keys)) {
            if ($RepoServer[$mapName] -isnot [System.Collections.IDictionary] -or "$($RepoServer[$mapName][$name])" -cne "$($Server[$mapName][$name])") { return $true }
        }
    }
    return $false
}

# The repo's server definitions replace this PC's per key (Merge-CopilotServer); its own servers stay. An inventory server left out of this PC's
# choice goes, even if an earlier run added it, unless it holds something of the PC's own; either way a line says so. Returns the merged document and the inventory servers that are new on
# this PC and start disabled (the inventory's "disabled").
function Merge-CopilotMcpConfig($Existing, $Incoming, [bool]$CanDisable = $true) {
    $inventoryServers = Get-InventoryServer
    $existingServers = if ($Existing.Contains('mcpServers') -and $Existing['mcpServers'] -is [System.Collections.IDictionary]) { $Existing['mcpServers'] } else { [ordered]@{} }
    $incomingServers = if ($Incoming.Contains('mcpServers')) { $Incoming['mcpServers'] } else { [ordered]@{} }
    $servers = Merge-Dictionary $existingServers ([ordered]@{})
    $newlyDisabled = [System.Collections.Generic.List[string]]::new()
    foreach ($name in @($incomingServers.Keys)) {
        $chosen = -not $inventoryServers.ContainsKey($name) -or $name -in $Selection.mcpIds
        if (-not $chosen) { continue }
        $startsDisabled = $inventoryServers.ContainsKey($name) -and $inventoryServers[$name].Contains('disabled') -and $inventoryServers[$name]['disabled']
        if (-not $servers.Contains($name) -and $startsDisabled) {
            # added enabled, it would count as this PC's choice and stay enabled
            if (-not $CanDisable) { Write-Information "not added yet: the MCP server $name starts disabled, which settings.json must say (see the issue about it)" -InformationAction Continue; continue }
            $newlyDisabled.Add($name)
        }
        $existingServer = if ($servers.Contains($name)) { $servers[$name] } else { $null }
        $servers[$name] = Merge-CopilotServer $name $existingServer $incomingServers[$name]
    }
    foreach ($name in @($servers.Keys)) {
        if (-not $inventoryServers.ContainsKey($name) -or $name -in $Selection.mcpIds) { continue }
        if (Test-OwnServerContent $servers[$name] $(if ($incomingServers.Contains($name)) { $incomingServers[$name] })) {
            $KeptOwnServers.Add($name)
            Write-Information "kept: mcpServers.$name in mcp-config.json (not chosen, but it holds settings of this PC)" -InformationAction Continue
            continue
        }
        $servers.Remove($name)
        Write-Information "removed: mcpServers.$name from mcp-config.json (not chosen on this PC)" -InformationAction Continue
    }
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($key in @($Incoming.Keys | Where-Object { $_ -ne 'mcpServers' })) {
        $merged[$key] = Merge-CopilotValue $(if ($merged.Contains($key)) { , $merged[$key] }) $Incoming[$key] $key (Get-SecretKeyPath 'secretConfigKeys')
    }
    $merged['mcpServers'] = $servers
    return [ordered]@{ document = $merged; newlyDisabled = $newlyDisabled }
}

# The dotted paths copilot.meta.json lists under a key: values sync.ps1 left out of the repo.
function Get-SecretKeyPath([string]$MetaKey) {
    $meta = Read-JsonFile (Join-Path $ClientTree 'copilot.meta.json')
    if (-not $meta) { return @() }
    return @($meta[$MetaKey])
}

# False when the settings.json merge will leave this PC's file alone (not plain JSON).
function Test-SettingFileMergeable {
    try { [void](ConvertFrom-JsonText (Read-TextFile (Join-Path $ConfigDir 'settings.json')) -Strict) }
    catch { return $false }
    return $true
}

function Install-CopilotMcpConfig {
    Write-Output '--- mcp-config.json'
    $incoming = Read-TreeJson 'mcp-config.json'
    if ($null -eq $incoming) { Write-Output 'absent in repo: mcp-config.json'; return }
    $targetPath = Join-Path $ConfigDir 'mcp-config.json'
    $live = Read-LiveJson $targetPath 'mcp-config.json'
    if (-not $live) { return }
    Clear-DroppedRepoValue $live.document 'mcp-config.json' $incoming @{ mapPaths = @('mcpServers'); listPaths = @(); warnPaths = @(); keptPaths = Get-SecretKeyPath 'secretConfigKeys' }
    $result = Merge-CopilotMcpConfig $live.document $incoming -CanDisable (Test-SettingFileMergeable)
    foreach ($name in $result.newlyDisabled) { $NewlyDisabledServers.Add($name) }
    Save-MergedJson -Path $targetPath -Live $live -Merged $result.document -Label 'mcp-config.json'
    Save-RepoRecord 'mcp-config.json' $incoming -LiveJson $live.json -EntryPaths 'mcpServers'
}

# Existing keys stay, inside objects too; the repo wins per key it defines (Merge-CopilotValue); the lists in
# $UnionSettingKeys are unioned. An inventory server removed from mcp-config.json also leaves disabledMcpServers.
function Merge-CopilotSetting($Existing, $Incoming, [string[]]$NewlyDisabledServers) {
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($key in @($Incoming.Keys)) {
        $existingValue = if ($merged.Contains($key)) { $merged[$key] } else { $null }
        if ($key -in $UnionSettingKeys) { $merged[$key] = Merge-UniqueList $existingValue $Incoming[$key] }
        else { $merged[$key] = Merge-CopilotValue $(if ($merged.Contains($key)) { , $merged[$key] }) $Incoming[$key] $key (Get-SecretKeyPath 'secretSettingKeys') }
    }
    # a kept server keeps its switch too
    $inventoryServerIds = @((Get-InventoryServer).Keys | Where-Object { $_ -notin $KeptOwnServers })
    $existingDisabled = if ($merged.Contains($DisabledServersKey)) { $merged[$DisabledServersKey] } else { @() }
    $disabled = @(@($existingDisabled) | Where-Object { $_ -notin $inventoryServerIds -or $_ -in $Selection.mcpIds })
    $disabled = Merge-UniqueList $disabled $NewlyDisabledServers
    if ($disabled.Count -gt 0) { $merged[$DisabledServersKey] = $disabled }
    elseif ($merged.Contains($DisabledServersKey)) { $merged.Remove($DisabledServersKey) }
    return $merged
}

function Install-CopilotSetting {
    Write-Output '--- settings.json'
    $incoming = Read-TreeJson 'settings.json'
    if ($null -eq $incoming) { Write-Output 'absent in repo: settings.json'; return }
    $targetPath = Join-Path $ConfigDir 'settings.json'
    $live = Read-LiveJson $targetPath 'settings.json'
    if (-not $live) { return }
    Clear-DroppedRepoValue $live.document 'settings.json' $incoming @{ mapPaths = @('subagents', 'subagents.agents'); listPaths = $UnionSettingKeys; warnPaths = @(); keptPaths = Get-SecretKeyPath 'secretSettingKeys' }
    $merged = Merge-CopilotSetting -Existing $live.document -Incoming $incoming -NewlyDisabledServers @($NewlyDisabledServers)
    Save-MergedJson -Path $targetPath -Live $live -Merged $merged -Label 'settings.json'
    Save-RepoRecord 'settings.json' $incoming $UnionSettingKeys -LiveJson $live.json -EntryPaths 'subagents.agents'
    Add-DisabledHookIssue $merged
}

# The PC's own settings that keep Copilot from running this repo's hooks (and with them every guard): those are
# this PC's choice, so they are reported, not changed. disabledHooks holds content-hash keys, which do not say which
# hook file they disable.
function Add-DisabledHookIssue($Settings) {
    if ($Settings.Contains('disableAllHooks') -and $Settings['disableAllHooks'] -eq $true) {
        $Issues.Add('settings.json has "disableAllHooks": true, so Copilot runs no hook and none of the guards in hooks/tailor-agents.json: set it to false')
    }
    $disabledHooks = @()
    if ($Settings.Contains('disabledHooks')) { $disabledHooks = @($Settings['disabledHooks'] | Where-Object { $_ }) }
    # A note, not an issue: the keys may name the PC's own hooks, and an issue would fail every install on this PC.
    if ($disabledHooks.Count -gt 0) {
        Write-Output "note: settings.json lists $($disabledHooks.Count) hook(s) in ""disabledHooks"": if one of them is hooks/tailor-agents.json, its guards do not run (/env in copilot lists the hooks that load); remove that entry"
    }
}

# The full path of the node executable that `node` on PATH runs (a version manager's shim resolves to the real one);
# $null when there is none.
function Get-NodeExecutablePath {
    $command = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $command) { return $null }
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & $command.Source -p 'process.execPath' 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    $nodePath = "$output".Trim()
    if (-not $nodePath -or -not (Test-Path -LiteralPath $nodePath -PathType Leaf)) { return $null }
    return (Resolve-NodeVersionAlias $nodePath).Replace('\', '/')
}

# mise keeps node in installs/node/<x.y.z>/ and a routine upgrade plus prune deletes that folder, while its alias folder
# installs/node/<major>/ stays. The alias path when it holds the same node.exe, else the versioned path as it is.
function Resolve-NodeVersionAlias([string]$NodePath) {
    $forwardPath = $NodePath.Replace('\', '/')
    if ($forwardPath -notmatch '^(?<root>.+/installs/node)/(?<major>\d+)\.\d+\.\d+/(?<file>[^/]+)$') { return $NodePath }
    $aliasPath = "$($Matches['root'])/$($Matches['major'])/$($Matches['file'])"
    if (-not (Test-Path -LiteralPath $aliasPath -PathType Leaf)) { return $NodePath }
    $sameFile = (Get-FileHash -LiteralPath $aliasPath -Algorithm SHA256).Hash -eq (Get-FileHash -LiteralPath $NodePath -Algorithm SHA256).Hash
    if ($sameFile) { return $aliasPath }
    return $NodePath
}

# Each hook entry that starts `node` gets the node executable's full path, so Copilot does not depend on the PATH it
# inherits (another or no node there would run a different or no guard). Without a node the template's `node` stays,
# and Complete-ClientInstall lists the Node.js install step.
function Resolve-HookNodePath($Hooks) {
    $nodePath = Get-NodeExecutablePath
    if (-not $nodePath) { return }
    foreach ($entries in @($Hooks['hooks'].Values)) {
        foreach ($entry in @($entries)) {
            if ($entry -is [System.Collections.IDictionary] -and $entry.Contains('exec') -and $entry['exec'] -eq 'node') { $entry['exec'] = $nodePath }
        }
    }
}

# The entries of an installed hook file, by event, that do not run the repo's adapter: they are the PC's own. A file that
# cannot be read as JSON has none (its edit stays in the backup the callers make).
function Get-OwnHookEntry([string]$HookPath) {
    $own = [ordered]@{}
    try { $installed = Read-JsonFile $HookPath }
    catch { return $own }
    if ($installed -isnot [System.Collections.IDictionary] -or $installed['hooks'] -isnot [System.Collections.IDictionary]) { return $own }
    foreach ($eventName in @($installed['hooks'].Keys)) {
        $entries = @($installed['hooks'][$eventName] | Where-Object { $null -ne $_ -and (ConvertTo-Json -InputObject $_ -Depth 50 -Compress) -notmatch $AdapterNamePattern })
        if ($entries.Count -gt 0) { $own[$eventName] = [object[]]$entries }
    }
    return $own
}

# The PC's own entries of the installed hook files (the current one, and the one from before the rename, which goes) stay
# in the file, after the repo's; one that both hold stays once.
function Add-OwnHookEntry($Hooks, [string[]]$HookPaths) {
    $ownCount = 0
    foreach ($hookPath in $HookPaths) {
        $own = Get-OwnHookEntry $hookPath
        foreach ($eventName in @($own.Keys)) {
            $present = @(if ($Hooks['hooks'].Contains($eventName)) { $Hooks['hooks'][$eventName] })
            $presentTexts = @($present | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress })
            $added = @($own[$eventName] | Where-Object { (ConvertTo-Json -InputObject $_ -Depth 50 -Compress) -cnotin $presentTexts })
            if ($added.Count -eq 0) { continue }
            $Hooks['hooks'][$eventName] = [object[]]@($present + $added)
            $ownCount += $added.Count
        }
    }
    if ($ownCount -gt 0) { Write-Output "kept: $ownCount hook(s) of this PC in $($HookFileRelativePath.Replace('\', '/'))" }
}

# hooks/tailor-agents.json: the tree's hook template with this PC's config dir and node path, plus the PC's own entries
# of that file. Every other hook file in hooks/ is the PC's own and stays.
function Install-CopilotHook {
    Write-Output '--- hooks'
    $hooks = Read-TreeJson $HookTemplateName
    if ($null -eq $hooks) { Write-Output "absent in repo: $HookTemplateName"; return }
    Resolve-HookNodePath $hooks
    # the plugin gets the repo's hooks only, before the PC's own entries join: those already run from hooks/
    Install-GeneratedFile -Path (Join-Path $ConfigDir $PluginHookRelativePath) -Text (($hooks | ConvertTo-Json -Depth 50) + "`n") -Label ($PluginHookRelativePath.Replace('\', '/'))
    $hookPath = Join-Path $ConfigDir $HookFileRelativePath
    Add-OwnHookEntry $hooks @($hookPath, (Join-Path $ConfigDir $FormerHookFileRelativePath))
    $text = ($hooks | ConvertTo-Json -Depth 50) + "`n"
    # what the earlier run wrote there (sync-state.json), so a backup holding this PC's edit is told from the installer's text
    $previousHash = (Read-SyncState)[(Get-SyncStateKey $hookPath)]
    Install-GeneratedFile -Path $hookPath -Text $text -Label ($HookFileRelativePath.Replace('\', '/')) -KeepOwnEdit -PreviousHash $previousHash
    if (-not $DryRun) { Save-SyncState ([ordered]@{ $hookPath = $text }) }
    Move-FormerCopilotHook
}

# The hook file of an install from before the rename goes, as a backup beside it (hooks/*.json.bak-* is not a hook file).
function Move-FormerCopilotHook {
    $formerPath = Join-Path $ConfigDir $FormerHookFileRelativePath
    if (-not (Test-Path -LiteralPath $formerPath)) { return }
    if (-not $DryRun) { Move-Item -LiteralPath $formerPath -Destination "$formerPath.bak-$Timestamp" -Force }
    Write-Change 'removed (backed up)' ($FormerHookFileRelativePath.Replace('\', '/'))
}

# A step for each secret value sync.ps1 left out of settings.json or mcp-config.json (dotted paths in
# copilot.meta.json: secretSettingKeys, secretConfigKeys) that this PC has not set yet. Only names are printed.
function Add-MissingSecretStep {
    $meta = Read-JsonFile (Join-Path $ClientTree 'copilot.meta.json')
    if (-not $meta) { return }
    foreach ($pair in @(@('secretSettingKeys', 'settings.json'), @('secretConfigKeys', 'mcp-config.json'))) {
        $metaKey, $fileName = $pair
        if (-not $meta.Contains($metaKey)) { continue }
        # A dry run wrote nothing: the file as the merge would leave it is not on disk, so the PC's present one is read.
        $config = Read-MergedConfig $fileName
        if (-not $config.readable) { continue }
        $repoConfig = Read-JsonFile (Join-Path $ClientTree $fileName)
        foreach ($dottedPath in @($meta[$metaKey] | Where-Object { $_ })) {
            if (Test-ConfigPathSet $config.document $dottedPath (Get-SecretListFlag $meta $dottedPath) $repoConfig) { continue }
            $ManualSteps.Add("set `"$dottedPath`" in $fileName on this PC; sync.ps1 keeps secret values out of the repo")
        }
    }
}
