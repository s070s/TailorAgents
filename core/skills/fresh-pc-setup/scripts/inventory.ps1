# Dot-sourced by setup.ps1 and install.ps1: reads ../inventory.json items, turns group or item names into item
# names and builds install.ps1's menu entries.

{{agents:fresh-pc-setup-inventory-ps1-1}}
function Get-PluginName([string]$PluginId) {
    return $PluginId.Split('@')[0]
}

# The mise tool name of an inventory package (node@lts -> node, npm:repomix -> npm:repomix, npm:@scope/name@1 ->
# npm:@scope/name): only an @ after the backend prefix and after the last / starts a version.
function Get-MiseToolName([string]$Package) {
    $at = $Package.LastIndexOf('@')
    $nameStart = [Math]::Max($Package.IndexOf(':') + 1, $Package.LastIndexOf('/') + 1)
    if ($at -gt $nameStart) { return $Package.Substring(0, $at) }
    return $Package
}

# The kinds of tool a version can be chosen for; a by-hand item, a pinned release zip and a part of another item have none.
$VersionedKinds = @('winget', 'mise', 'psmodule')
# A version as a package manager takes it (21.0.4, 0.12.0-7): it starts with a digit and holds nothing that could become
# another argument.
$VersionPattern = '\A[0-9]+(\.[0-9]+)*(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?\z'

function Get-ToolById($Inventory, [string]$Id) {
    return @($Inventory['tools'] | Where-Object { $_['id'] -eq $Id }) | Select-Object -First 1
}

# True when the parts a version names are below the floor's: 24.20 is below 24.21.0, 24 is not (its newest release).
function Test-VersionBelow([string]$Version, [string]$Floor) {
    $parts = @(($Version -split '-')[0] -split '\.')
    $floorParts = @($Floor -split '\.')
    for ($index = 0; $index -lt [Math]::Min($parts.Count, $floorParts.Count); $index++) {
        if ([long]$parts[$index] -ne [long]$floorParts[$index]) { return [long]$parts[$index] -lt [long]$floorParts[$index] }
    }
    return $false
}

# Why a tool cannot be given this version; '' when it can. 'latest' is the newest release, 'lts' the newest LTS.
function Get-VersionProblem($Tool, [string]$Version) {
    $id = $Tool['id']
    if ($Tool['kind'] -notin $VersionedKinds) { return "$id has no version to choose" }
    if ($Version -eq 'latest') { return '' }
    if ($Version -eq 'lts') {
        if ($Tool.Contains('versionLine')) { return '' }
        return "$id has no LTS line: give a version or latest"
    }
    if ($Version -notmatch $VersionPattern) { return "'$Version' is no version of $id`: digits and dots (21.0.4), latest, or lts for a tool with an LTS line" }
    if ($Tool.Contains('minimumVersion') -and (Test-VersionBelow $Version $Tool['minimumVersion'])) {
        $reason = if ($Tool.Contains('minimumReason')) { ": $($Tool['minimumReason'])" } else { '' }
        return "$id $Version is below $($Tool['minimumVersion'])$reason"
    }
    return ''
}

# "id=version,id=version" (and 'lts' for none) as id -> version; an unknown id or a refused version throws. An id with an
# empty version stays empty: it takes that tool back to the default.
function ConvertFrom-ToolVersionText($Inventory, [string]$Text) {
    $versions = [ordered]@{}
    foreach ($entry in @($Text -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -ne 'lts' })) {
        $id, $version = $entry -split '=', 2
        $tool = Get-ToolById $Inventory $id
        if (-not $tool -or $null -eq $version) { throw "'$entry' is not <tool id>=<version> with a tool of inventory.json" }
        $problem = if ($version) { Get-VersionProblem $tool $version } else { '' }
        if ($problem) { throw $problem }
        $versions[$id] = $version
    }
    return $versions
}

function Get-ToolVersionText([System.Collections.IDictionary]$Versions) {
    if (-not $Versions -or $Versions.Count -eq 0) { return 'lts' }
    return @($Versions.Keys | ForEach-Object { "$_=$($Versions[$_])" }) -join ','
}

# The group and item names this inventory knows.
function Get-KnownInventoryName($Inventory) {
    return @(Get-InventoryItem $Inventory | ForEach-Object { Get-PluginName $_['id'] }) + @($Inventory['groups'] | ForEach-Object { $_['id'] })
}

# A chosen name split into its group or item name and the group members left out (terminal-for-you:-bat:-delta).
function Split-ChosenName([string]$Name) {
    $parts = @($Name -split ':-')
    return [ordered]@{ name = $parts[0]; leftOut = @($parts | Select-Object -Skip 1 | Where-Object { $_ }) }
}

# The names this inventory knows, in the order given; names dropped from it since a choice was recorded are left out,
# and so is a left-out name that is no optional member of its group any more (Resolve-InventoryName refuses it).
function Select-KnownName($Inventory, [string[]]$Names) {
    $knownNames = Get-KnownInventoryName $Inventory
    return @(foreach ($name in $Names) {
            $parts = Split-ChosenName $name
            if ($parts.name -notin $knownNames) { continue }
            $memberNames = @(Get-GroupMember $Inventory $parts.name | ForEach-Object { Get-PluginName $_['id'] })
            (@($parts.name) + @($parts.leftOut | Where-Object { $_ -in $memberNames })) -join ':-'
        })
}

function Get-InventoryItem($Inventory) {
    return @(@($Inventory['tools']) + @($Inventory['plugins']) + @($Inventory['mcp']) | Where-Object { $null -ne $_ })
}

# What an item pulls in: the runtimes it needs and the item it comes with.
function Get-ItemDependency($Item) {
    $dependencies = @()
    if ($Item.Contains('needs')) { $dependencies += @($Item['needs']) }
    if ($Item.Contains('with')) { $dependencies += $Item['with'] }
    return $dependencies
}

function Test-InstallableItem($Item) {
    return -not ($Item.Contains('kind') -and $Item['kind'] -in @('reference', 'included'))
}

function Test-OptionalInstallItem($Item) {
    return $Item['tier'] -eq 'optional' -and (Test-InstallableItem $Item)
}

function Get-GroupMember($Inventory, [string]$GroupId) {
    return @(Get-InventoryItem $Inventory | Where-Object { $_.Contains('groups') -and $GroupId -in $_['groups'] -and (Test-OptionalInstallItem $_) })
}

# Menu entries (install.ps1): groups with something to install, then optional items without a group. A group's
# count includes the runtimes and tools its members pull in (security brings dotnet-sdk, llvm, rustup, go, ruby).
function Get-MenuEntry($Inventory) {
    $entries = [System.Collections.Generic.List[object]]::new()
    $itemsByName = @{}
    foreach ($item in Get-InventoryItem $Inventory) { $itemsByName[(Get-PluginName $item['id'])] = $item }
    foreach ($group in @($Inventory['groups'])) {
        $memberCount = @(Get-GroupMember $Inventory $group['id']).Count
        if ($memberCount -eq 0) { continue }
        $resolvedNames = @(Resolve-InventoryName -Inventory $Inventory -Names @($group['id']))
        $installCount = @($resolvedNames | Where-Object { Test-OptionalInstallItem $itemsByName[$_] }).Count
        $neededCount = $installCount - $memberCount
        $neededText = if ($neededCount -gt 0) { ", $neededCount of them needed by the group's tools" } else { '' }
        $entries.Add([ordered]@{ name = $group['id']; text = "$($group['title']) ($installCount to install$neededText)" })
    }
    $ungrouped = @(Get-InventoryItem $Inventory | Where-Object { $_['tier'] -eq 'optional' -and -not $_.Contains('groups') })
    foreach ($item in $ungrouped) {
        $entries.Add([ordered]@{ name = Get-PluginName $item['id']; text = $item['why'] })
    }
    return , $entries
}

# Item names for group or item names (comma-separated allowed), plus everything they need, in inventory order. A
# group name may leave optional members out (group:-item:-item); a left-out member still comes when another chosen
# name or a member's needs bring it. The programs it holds (kind included) leave with it: they would only bring it back.
function Resolve-InventoryName($Inventory, [string[]]$Names) {
    $items = Get-InventoryItem $Inventory
    $groupIds = @($Inventory['groups'] | ForEach-Object { $_['id'] })
    $itemsByName = @{}
    foreach ($item in $items) { $itemsByName[(Get-PluginName $item['id'])] = $item }
    # pwsh -File passes "a,b" as one string
    $requested = @($Names | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    $unknown = @($requested | ForEach-Object { (Split-ChosenName $_).name } | Where-Object { $_ -notin $groupIds -and -not $itemsByName.ContainsKey($_) })
    if ($unknown.Count -gt 0) { throw "unknown group or item name(s): $($unknown -join ', '); groups: $($groupIds -join ', ')" }

    $pending = [System.Collections.Generic.Queue[string]]::new()
    foreach ($token in $requested) {
        $parts = Split-ChosenName $token
        $name = $parts.name
        if ($itemsByName.ContainsKey($name)) {
            if ($parts.leftOut.Count -gt 0) { throw "only a group can leave members out, not the item $name" }
            $pending.Enqueue($name)
            continue
        }
        $optionalNames = @(Get-GroupMember $Inventory $name | ForEach-Object { Get-PluginName $_['id'] })
        $notMembers = @($parts.leftOut | Where-Object { $_ -notin $optionalNames })
        if ($notMembers.Count -gt 0) { throw "$($notMembers -join ', ') is not a member of group $name (members: $($optionalNames -join ', '))" }
        $members = @($items | Where-Object { $_.Contains('groups') -and $name -in $_['groups'] })
        foreach ($member in $members) {
            $memberName = Get-PluginName $member['id']
            $heldByLeftOut = $member['kind'] -eq 'included' -and $member['with'] -in $parts.leftOut
            if ($memberName -notin $parts.leftOut -and -not $heldByLeftOut) { $pending.Enqueue($memberName) }
        }
    }
    $chosen = [System.Collections.Generic.HashSet[string]]::new()
    while ($pending.Count -gt 0) {
        $name = $pending.Dequeue()
        if (-not $chosen.Add($name)) { continue }
        foreach ($dependency in Get-ItemDependency $itemsByName[$name]) { $pending.Enqueue($dependency) }
    }
    return @($items | ForEach-Object { Get-PluginName $_['id'] } | Where-Object { $chosen.Contains($_) })
}
