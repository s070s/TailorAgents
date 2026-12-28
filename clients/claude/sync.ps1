# Claude Code part of sync.ps1 (dot-sourced by it): settings.json, settings.meta.json and plugins.json rebuilt from
# the live config. Uses sync.ps1's helpers and state: $ConfigDir, $Target, ConvertTo-PortableNode, Get-SecretName,
# Clear-TokenValue, Clear-IncompleteListItem, Read-LiveConfig, Read-RepoJson, Read-SyncInventory, Read-ChosenName,
# Get-PreviousMetaList, Get-RepoOrderedNode, ConvertTo-ExportRecord, and Invoke-ClaudeJson from the rendered shared.ps1.

# Plugin ids that belong to one PC or come with Claude Code: not listed, offered or installed (sync.ps1 and install.ps1).
$PluginIdsNotPortable = '@synced$|@inline$|@skills-dir$|@builtin$'
# Keys the app regenerates per PC (autoMode holds a profile naming local repos); they never leave the PC.
$NonPortableTopLevelKeys = @('autoMode')
# env keys install.ps1 derives from each PC's hardware and Git install.
$PcDerivedEnvKeys = @('CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS', 'CLAUDE_CODE_GIT_BASH_PATH')
$LiveSettingsPath = Join-Path $ConfigDir 'settings.json'
# Where Claude Code keeps what plugins.json is rebuilt from: enabledPlugins, installed plugins, marketplaces.
$LivePluginStatePaths = @($LiveSettingsPath, (Join-Path $ConfigDir 'plugins\installed_plugins.json'), (Join-Path $ConfigDir 'plugins\known_marketplaces.json'))

function Get-InventoryPluginId {
    $inventory = Read-SyncInventory
    if (-not $inventory -or -not $inventory.Contains('plugins')) { return @() }
    return @($inventory['plugins'] | ForEach-Object { $_['id'] })
}

# True when a repo plugin this PC does not have stays in the repo copy: an inventory plugin always (a lean PC did not
# choose it), and any other plugin unless this PC's saved selection (selection.json) chose it and the record shows it was
# installed here, which means it was uninstalled here (a plugin another PC added and this PC never chose is not this PC's
# to drop, and one that was never installed here was not removed).
function Test-KeptRepoPlugin([string]$PluginId, [string[]]$InventoryIds, [string[]]$ChosenNames) {
    if ($PluginId -in $InventoryIds) { return $true }
    # selection.json names a plugin by the part before @, as install.ps1's menu does
    if ($PluginId.Split('@')[0] -notin $ChosenNames) { return $true }
    return -not (Test-PluginRecord $PluginId)
}

# Repo plugins this PC did not install that stay in plugins.json (Test-KeptRepoPlugin), so a sync from a lean PC does
# not drop them. An entry of another scope than user goes: a project's plugins are no part of the global set-up.
function Get-UninstalledRepoPlugin([string[]]$InstalledIds) {
    $previous = Read-RepoJson 'plugins.json'
    if ($previous -isnot [System.Collections.IDictionary]) { return @() }
    $inventoryIds = Get-InventoryPluginId
    $chosenNames = Read-ChosenName
    return @(@($previous['plugins']) | Where-Object { $_ -and $_['scope'] -eq 'user' -and $_['id'] -notin $InstalledIds -and (Test-KeptRepoPlugin $_['id'] $inventoryIds $chosenNames) })
}

# The marketplaces a list of plugin ids (<name>@<marketplace>) comes from.
function Get-MarketplaceName([string[]]$PluginIds) {
    return @($PluginIds | Where-Object { $_ -like '*@*' } | ForEach-Object { $_.Substring($_.LastIndexOf('@') + 1) } | Select-Object -Unique)
}

# The plugin ids a parsed settings.json names in enabledPlugins; none without one.
function Get-EnabledPluginId($Settings) {
    if ($Settings -isnot [System.Collections.IDictionary] -or $Settings['enabledPlugins'] -isnot [System.Collections.IDictionary]) { return @() }
    return @($Settings['enabledPlugins'].Keys)
}

# The marketplaces of plugins.json by name (ordinal, as the plugins): this PC's, and the repo's own entry of one this PC
# lacks while an exported plugin comes from it (install.ps1 leaves it out on a PC that chose none of its plugins).
function Merge-RepoMarketplace($Live, [string[]]$UsedNames) {
    $liveNames = @($Live | ForEach-Object { $_['name'] })
    $previous = Read-RepoJson 'plugins.json'
    $repoEntries = @(if ($previous -is [System.Collections.IDictionary]) { @($previous['marketplaces']) | Where-Object { $_ } })
    $merged = @($Live) + @($repoEntries | Where-Object { $_['name'] -notin $liveNames -and $_['name'] -in $UsedNames })
    $names = [string[]]@($merged | ForEach-Object { $_['name'] })
    # without the cast on the items, pwsh sorts a converted copy when all of them have one type
    [Array]::Sort($names, [object[]]$merged, [StringComparer]::Ordinal)
    return , $merged
}

# enabledPlugins in the repo's order: the live values, the repo's entries for plugins this PC did not install that
# stay (Test-KeptRepoPlugin: install.ps1 leaves unchosen ones out here, but other PCs that chose them need the entry),
# then live entries the repo lacks.
function Merge-RepoEnabledPlugin($Live, $Repo) {
    $inventoryIds = Get-InventoryPluginId
    $chosenNames = Read-ChosenName
    $merged = [ordered]@{}
    foreach ($pluginId in @($Repo.Keys)) {
        if ($Live.Contains($pluginId)) { $merged[$pluginId] = $Live[$pluginId] }
        elseif (Test-KeptRepoPlugin $pluginId $inventoryIds $chosenNames) { $merged[$pluginId] = $Repo[$pluginId] }
    }
    foreach ($pluginId in @($Live.Keys)) { if (-not $merged.Contains($pluginId)) { $merged[$pluginId] = $Live[$pluginId] } }
    return $merged
}

# A live list in the repo's order, entries the repo lacks at the end: the install's union puts this PC's own rules
# first, which would reorder the repo copy on every sync. Rules are compared case-sensitively.
function Select-RepoOrder($Live, $Repo) {
    $liveItems = @($Live)
    $ordered = [System.Collections.Generic.List[object]]::new()
    foreach ($item in @($Repo)) { if ($item -cin $liveItems -and $item -cnotin $ordered) { $ordered.Add($item) } }
    foreach ($item in $liveItems) { if ($item -cnotin $ordered) { $ordered.Add($item) } }
    return , $ordered.ToArray()
}

# extraKnownMarketplaces with the repo's entry of each marketplace this PC lacks while an exported plugin comes from it: one
# this PC did not choose, or one it chose whose marketplace install.ps1 left out because its address is a secret not set
# here yet (Clear-IncompleteSetting). Returns the names of the entries it put back.
function Add-RepoMarketplaceSetting($Portable, $Repo) {
    if ($Repo['extraKnownMarketplaces'] -isnot [System.Collections.IDictionary]) { return }
    $live = if ($Portable['extraKnownMarketplaces'] -is [System.Collections.IDictionary]) { $Portable['extraKnownMarketplaces'] } else { [ordered]@{} }
    $usedNames = Get-MarketplaceName @(Get-EnabledPluginId $Portable)
    foreach ($name in @($Repo['extraKnownMarketplaces'].Keys | Where-Object { $_ -in $usedNames -and -not $live.Contains($_) })) {
        $live[$name] = $Repo['extraKnownMarketplaces'][$name]
        $Portable['extraKnownMarketplaces'] = $live
        $name
    }
}

# The parts of the portable settings whose order or lean-PC gaps would otherwise churn the repo copy; returns the names
# of the marketplaces it kept from the repo copy.
function Merge-RepoSetting($Portable, $Repo) {
    if ($Repo -isnot [System.Collections.IDictionary]) { return }
    if ($Repo['enabledPlugins'] -is [System.Collections.IDictionary]) {
        $live = if ($Portable['enabledPlugins'] -is [System.Collections.IDictionary]) { $Portable['enabledPlugins'] } else { [ordered]@{} }
        $merged = Merge-RepoEnabledPlugin $live $Repo['enabledPlugins']
        if ($merged.Count -gt 0) { $Portable['enabledPlugins'] = $merged }
    }
    Add-RepoMarketplaceSetting $Portable $Repo
    $livePermissions = $Portable['permissions']
    $repoPermissions = $Repo['permissions']
    if ($livePermissions -isnot [System.Collections.IDictionary] -or $repoPermissions -isnot [System.Collections.IDictionary]) { return }
    foreach ($key in @($livePermissions.Keys)) {
        if ($livePermissions[$key] -is [System.Collections.IList] -and $repoPermissions[$key] -is [System.Collections.IList]) {
            $livePermissions[$key] = Select-RepoOrder $livePermissions[$key] $repoPermissions[$key]
        }
    }
}

# The secret setting paths of the repo's meta file ($PreviousPaths) that stay recorded though this PC does not hold them
# (it never set the value, so install.ps1 left the setting out): one goes when this PC has a plain value there, when it
# points into a list (the position means another item after a change), or with a marketplace no exported plugin uses.
# The object the repo copy holds without its value (statusLine without its command) goes back into $Portable: the part
# install.ps1's Clear-IncompleteSetting takes out.
function Restore-RepoSecretSetting($Portable, $Repo, [string[]]$PreviousPaths, [string[]]$LiveSecretPaths, [string[]]$KeptMarketplaces) {
    foreach ($path in $PreviousPaths) {
        $parts = @($path -split '\.')
        if ($path -in $LiveSecretPaths -or @($parts -match '^\d+$').Count -gt 0 -or (Get-ConfigNode $Portable $parts).found) { continue }
        if ($parts[0] -eq 'extraKnownMarketplaces' -and $parts.Count -gt 1 -and $parts[1] -notin $KeptMarketplaces) { continue }
        $path
        if ($parts.Count -lt 2 -or $Repo -isnot [System.Collections.IDictionary] -or -not $Repo.Contains($parts[0])) { continue }
        if ($parts.Count -eq 2) {
            if (-not $Portable.Contains($parts[0])) { $Portable[$parts[0]] = $Repo[$parts[0]] }
            continue
        }
        $repoEntry = Get-ConfigNode $Repo $parts[0..1]
        if (-not $repoEntry.found) { continue }
        if (-not $Portable.Contains($parts[0])) { $Portable[$parts[0]] = [ordered]@{} }
        $parent = $Portable[$parts[0]]
        if ($parent -is [System.Collections.IDictionary] -and -not $parent.Contains($parts[1])) { $parent[$parts[1]] = $repoEntry.node }
    }
}

# The repo's own PreToolUse hooks refuse a call they cannot check; a PC that chose guard_failure=go-on has them without
# onFailure (install.ps1), which must not reach the other PCs.
function Restore-GuardRefusal($Settings) {
    if ($Settings['hooks'] -isnot [System.Collections.IDictionary]) { return }
    $ownFolder = $ConfigDir.Replace('\', '/').TrimEnd('/') + '/hooks/cc/'
    $entries = @($Settings['hooks']['PreToolUse']) | Where-Object { $_ -is [System.Collections.IDictionary] }
    foreach ($handler in @($entries | ForEach-Object { $_['hooks'] })) {
        if ("$($handler['command'])".Replace('\', '/').IndexOf($ownFolder, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $handler['onFailure'] = 'block' }
    }
}

# The settings.json text sync writes (secret-looking env values, other token values anywhere, per-PC keys left out,
# paths as tokens), the env names and the dotted paths of the other values it left out, and those the repo's meta file
# records and this PC does not hold (keptNames, keptPaths: other PCs still need the reminder); $null without a live
# settings.json or with an empty one. enabledPluginIds: the plugins the text names.
function Get-PortableSetting {
    $settings = Read-LiveConfig $LiveSettingsPath
    if ($null -eq $settings) { return $null }
    $previousMeta = Read-RepoJson 'settings.meta.json'
    $secretNames = @()
    $keptNames = @(Get-PreviousMetaList $previousMeta 'secretEnvKeys')
    if ($settings.Contains('env') -and $settings['env'] -is [System.Collections.IDictionary]) {
        $keptNames = @($keptNames | Where-Object { -not $settings['env'].Contains($_) })
        $secretNames = @(Get-SecretName $settings['env'])
        foreach ($name in $secretNames + $PcDerivedEnvKeys) { $settings['env'].Remove($name) }
    }
    foreach ($key in $NonPortableTopLevelKeys) { $settings.Remove($key) }
    Restore-GuardRefusal $settings
    $secretPaths = [System.Collections.Generic.List[string]]::new()
    Clear-TokenValue -Node $settings -Path '' -Removed $secretPaths
    Clear-IncompleteListItem $settings @($secretPaths)
    $portable = ConvertTo-PortableNode $settings
    $repo = Read-RepoJson 'settings.json'
    $keptMarketplaces = @(Merge-RepoSetting $portable $repo)
    $keptPaths = @(Restore-RepoSecretSetting -Portable $portable -Repo $repo -PreviousPaths (Get-PreviousMetaList $previousMeta 'secretSettingKeys') -LiveSecretPaths @($secretPaths) -KeptMarketplaces $keptMarketplaces)
    $enabledPluginIds = @(Get-EnabledPluginId $portable)
    $text = ((Get-RepoOrderedNode $portable $repo | ConvertTo-Json -Depth 50) + "`n") -replace "`r`n", "`n"
    return [ordered]@{ text = $text; secretNames = $secretNames; secretPaths = @($secretPaths | Sort-Object -Unique); keptNames = $keptNames; keptPaths = $keptPaths; enabledPluginIds = $enabledPluginIds }
}

# The plugins.json text sync writes (user-scope plugins only, the marketplaces' local folder paths left out), the dotted
# paths of the values it left out (a marketplace whose address holds a token goes whole, as a list item without its value
# does), and those the repo's meta file records for a marketplace this PC lacks and an exported plugin comes from
# (keptPaths); $null when claude is not on PATH. $EnabledPluginIds: the plugins the repo's settings.json
# names after this sync; a marketplace one of them comes from stays.
function Get-PortablePlugin([string[]]$EnabledPluginIds) {
    if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { return $null }
    $marketplaces = @(Invoke-ClaudeJson -Arguments @('plugin', 'marketplace', 'list', '--json') -Required)
    $plugins = @(Invoke-ClaudeJson -Arguments @('plugin', 'list', '--json') -Required)
    $portableMarketplaces = foreach ($marketplace in $marketplaces) {
        $entry = [ordered]@{}
        foreach ($key in @('name', 'source', 'repo', 'url', 'ref')) { if ($marketplace.Contains($key)) { $entry[$key] = $marketplace[$key] } }
        $entry
    }
    $portablePlugins = foreach ($plugin in $plugins) {
        # the list holds every scope (docs/CLIENT-FACTS.md); a project or local install belongs to that project
        if ($plugin['scope'] -ne 'user' -or $plugin['id'] -match $PluginIdsNotPortable) { continue }
        [ordered]@{ id = $plugin['id']; scope = $plugin['scope']; enabled = [bool]$plugin['enabled'] }
    }
    $installedIds = [string[]]@($portablePlugins | ForEach-Object { $_['id'] })
    if (-not $DryRun) { Save-PluginRecord $installedIds }
    $portablePlugins = @($portablePlugins) + @(Get-UninstalledRepoPlugin $installedIds)
    # by id (ordinal), so installed plugins and the ones kept from the repo copy do not trade places between PCs;
    # [object[]] as in Merge-RepoMarketplace
    $pluginIds = [string[]]@($portablePlugins | ForEach-Object { $_['id'] })
    [Array]::Sort($pluginIds, [object[]]$portablePlugins, [StringComparer]::Ordinal)
    $usedMarketplaces = Get-MarketplaceName @($pluginIds + $EnabledPluginIds)
    $exportedMarketplaces = Merge-RepoMarketplace @($portableMarketplaces) $usedMarketplaces
    $document = [ordered]@{ marketplaces = $exportedMarketplaces; plugins = @($portablePlugins) }
    $marketplaceNames = @($exportedMarketplaces | ForEach-Object { $_['name'] })
    $secretPaths = [System.Collections.Generic.List[string]]::new()
    Clear-TokenValue -Node $document -Path '' -Removed $secretPaths
    Clear-IncompleteListItem $document @($secretPaths)
    # a marketplace is named, not numbered, so another PC's install can say which one to add by hand
    $namedSecretPaths = foreach ($path in $secretPaths) {
        if ($path -match '^marketplaces\.(\d+)\.(.+)$') { "marketplaces.$($marketplaceNames[[int]$Matches[1]]).$($Matches[2])" } else { $path }
    }
    $liveMarketplaces = @($marketplaces | ForEach-Object { $_['name'] })
    $keptPaths = @(Get-PreviousMetaList (Read-RepoJson 'settings.meta.json') 'secretPluginKeys' |
        Where-Object { $_ -match '^marketplaces\.(.+)\.[^.]+$' -and $Matches[1] -in $usedMarketplaces -and $Matches[1] -notin $liveMarketplaces })
    # the url of a git marketplace can be a folder of this PC too
    $document = ConvertTo-PortableNode $document
    $text = (($document | ConvertTo-Json -Depth 10) + "`n") -replace "`r`n", "`n"
    $summary = "$(@($document.marketplaces).Count) marketplace(s), $(@($document.plugins).Count) plugin(s), $($secretPaths.Count) secret value(s) left out"
    return [ordered]@{ text = $text; summary = $summary; secretPaths = @($namedSecretPaths | Sort-Object -Unique); keptPaths = $keptPaths }
}

function Get-ClientExport {
    $setting = Get-PortableSetting
    if ($setting) { ConvertTo-ExportRecord 'settings.json' $setting.text @($LiveSettingsPath) $true "settings.json exported ($($setting.secretNames.Count) secret env key(s) left out, $($setting.secretPaths.Count) other secret value(s) left out)" }
    else { ConvertTo-ExportRecord 'settings.json' $null @() $false (Get-AbsentText $LiveSettingsPath) }
    $plugin = Get-PortablePlugin @(if ($setting) { $setting.enabledPluginIds } else { Get-EnabledPluginId (Read-RepoJson 'settings.json') })
    if ($plugin) { ConvertTo-ExportRecord 'plugins.json' $plugin.text $LivePluginStatePaths $true "plugins.json exported ($($plugin.summary))" }
    else { ConvertTo-ExportRecord 'plugins.json' $null @() $false 'skip: plugins.json (claude not on PATH)' }
    # the meta file only with an export; the names of a part not exported this time stay as the repo copy has them
    if (-not $setting -and -not $plugin) { return }
    $previous = Read-RepoJson 'settings.meta.json'
    $meta = [ordered]@{
        secretEnvKeys     = @(if ($setting) { $setting.secretNames + $setting.keptNames | Sort-Object -Unique } else { Get-PreviousMetaList $previous 'secretEnvKeys' })
        secretSettingKeys = @(if ($setting) { $setting.secretPaths + $setting.keptPaths | Sort-Object -Unique } else { Get-PreviousMetaList $previous 'secretSettingKeys' })
        secretPluginKeys  = @(if ($plugin) { $plugin.secretPaths + $plugin.keptPaths | Sort-Object -Unique } else { Get-PreviousMetaList $previous 'secretPluginKeys' })
        tokens            = [ordered]@{ $ForwardToken = 'config dir with forward slashes'; $BackslashToken = 'config dir with backslashes'; $HomeForwardToken = 'home dir with forward slashes'; $HomeBackslashToken = 'home dir with backslashes' }
    }
    $kept = @(if ($setting) { $setting.keptNames; $setting.keptPaths }) + @(if ($plugin) { $plugin.keptPaths })
    $keptText = if ($kept.Count -gt 0) { "settings.meta.json still names $($kept.Count) secret value(s) this PC does not hold, for the PCs that need them: $($kept -join ', '); delete a name there once no PC needs it" } else { '' }
    ConvertTo-ExportRecord 'settings.meta.json' (($meta | ConvertTo-Json -Depth 10) + "`n") @() $false $keptText
}
