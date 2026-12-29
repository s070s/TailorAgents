# OpenCode part of sync.ps1 (dot-sourced by it): opencode.json, env.json and opencode.meta.json rebuilt from the live
# config. Left out: the per-PC keys (model, small_model, provider, providers, enabled_providers, disabled_providers,
# username, shell and each agent's model and variant) and secret-looking values. Uses sync.ps1's helpers and state:
# $ConfigDir, Read-LiveConfig, Get-RepoOrderedNode, ConvertTo-PortableNode, Clear-TokenValue, Clear-IncompleteListItem, Get-SecretName, Read-RepoLayout,
# Format-LayoutJson, Read-RepoJson, Get-PreviousMetaList, $SlotSentinelPrefix, Read-SyncInventory,
# ConvertTo-ExportRecord. opencode.json keeps the repo copy's layout and its {{agents:opencode-shell-asks}} line, so a
# sync that changes nothing leaves the repo file byte for byte as it was.

# Per-PC keys of opencode.json: providers and models differ on every PC (credentials are in OpenCode's data folder),
# username is the person, and shell is this PC's Git Bash path (install.ps1 writes it). OpenCode 2 names agents
# `agents` (OpenCode 1: `agent`); a model there carries its variant as provider/model#variant.
$NonPortableTopLevelKeys = @('model', 'small_model', 'provider', 'providers', 'enabled_providers', 'disabled_providers', 'username', 'shell')
$NonPortableAgentKeys = @('model', 'variant')
$AgentMapKeys = @('agents', 'agent')
$LiveConfigPath = Join-Path $ConfigDir 'opencode.json'
$LiveEnvPath = Join-Path $ConfigDir 'env.json'
# The repo's opencode.json is a template: this marker line in "permissions" becomes the shell "ask" rules that
# tools/generators.mjs builds from core/policy/shell-policy.json. The export takes those rules out of the live list
# and puts the marker back in their place.
$ShellAskSlot = 'opencode-shell-asks'
# The policy installed on this PC: the live asks were generated from it, which may be older than the repo's.
$LivePolicyPath = Join-Path $ConfigDir 'hooks\cc\shell-policy.json'
# node prints the slot text as one JSON string, non-ASCII characters escaped, so no console code page can alter it.
# With a policy file as third argument, the shell asks are built from that file instead of the repo's policy.
$GeneratedSlotScript = @'
const fs = await import('node:fs');
const generators = await import(process.argv[1]);
const policyPath = process.argv[3];
const withoutBom = text => (text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text);
const readPolicy = () => JSON.parse(withoutBom(fs.readFileSync(policyPath, 'utf8')));
const text = JSON.stringify(policyPath ? generators.openCodeShellAsks(readPolicy()) : generators.GENERATORS[process.argv[2]]());
process.stdout.write(text.replace(/[^ -~]/g, character => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0')));
'@

function Get-InventoryMcpId {
    $inventory = Read-SyncInventory
    if (-not $inventory -or -not $inventory.Contains('mcp')) { return @() }
    return @($inventory['mcp'] | ForEach-Object { $_['id'] })
}

# Switching a server on or off is this PC's own choice, which install.ps1 keeps: the repo copy's stays.
function Get-ServerWithRepoSwitch($Live, $Repo) {
    if ($Live -isnot [System.Collections.IDictionary] -or $Repo -isnot [System.Collections.IDictionary]) { return $Live }
    $server = Merge-Dictionary $Live ([ordered]@{})
    if ($Repo.Contains('disabled')) { $server['disabled'] = $Repo['disabled'] } else { $server.Remove('disabled') }
    return $server
}

# Inventory MCP servers this PC did not choose stay in the repo copy, so a sync from a lean PC does not drop them;
# the repo's order is kept, servers the repo lacks come last.
function Merge-RepoMcp($Live, $Repo) {
    $inventoryIds = Get-InventoryMcpId
    $merged = [System.Management.Automation.OrderedHashtable]::new()
    foreach ($name in @($Repo.Keys)) {
        if ($Live.Contains($name)) { $merged[$name] = Get-ServerWithRepoSwitch $Live[$name] $Repo[$name] }
        elseif ($name -in $inventoryIds) { $merged[$name] = $Repo[$name] }
    }
    foreach ($name in @($Live.Keys)) { if (-not $merged.Contains($name)) { $merged[$name] = $Live[$name] } }
    return $merged
}

# The parts of the portable config whose lean-PC gaps would otherwise churn the repo copy.
function Merge-RepoConfig($Portable, $Repo) {
    if ($Repo -isnot [System.Collections.IDictionary] -or $Repo['mcp'] -isnot [System.Collections.IDictionary]) { return }
    $merged = Merge-RepoMcp (Get-McpServerMap $Portable['mcp']) (Get-McpServerMap $Repo['mcp'])
    if ($merged.Count -eq 0) { return }
    if ($Portable['mcp'] -isnot [System.Collections.IDictionary]) { $Portable['mcp'] = [ordered]@{} }
    $Portable['mcp']['servers'] = $merged
}

# The default config dir's external_directory allow rule. When XDG_CONFIG_HOME moves the config dir, the render names
# the real folder instead (tools/render.mjs configDirGlob); sync puts the default back so the repo copy is the same on
# every PC.
$DefaultConfigDirGlob = '*/.config/opencode/*'

# The glob tools/render.mjs writes for this config dir: */<path below home>/*, else <absolute path>/*.
function Get-ConfigDirGlob {
    $homeDir = [IO.Path]::GetFullPath($env:USERPROFILE).TrimEnd('\', '/')
    $relative = [IO.Path]::GetRelativePath($homeDir, $ConfigDir)
    $isBelowHome = $relative -ne '.' -and -not $relative.StartsWith('..') -and -not [IO.Path]::IsPathRooted($relative)
    if ($isBelowHome) { return '*/' + ($relative -replace '\\', '/') + '/*' }
    return ($ConfigDir -replace '\\', '/') + '/*'
}

function Restore-DefaultConfigDirGlob($Config) {
    $glob = Get-ConfigDirGlob
    if ($glob -eq $DefaultConfigDirGlob -or $Config['permissions'] -isnot [System.Collections.IList]) { return }
    foreach ($rule in $Config['permissions']) {
        if ($rule -isnot [System.Collections.IDictionary]) { continue }
        if ($rule['action'] -eq 'external_directory' -and $rule['resource'] -eq $glob) { $rule['resource'] = $DefaultConfigDirGlob }
    }
}

# The opencode.json text sync writes and the dotted paths of the values it left out; $null without a live opencode.json
# or with an empty one.
function Get-PortableConfig {
    $config = Read-LiveConfig $LiveConfigPath
    if ($null -eq $config) { return $null }
    foreach ($key in $NonPortableTopLevelKeys) { $config.Remove($key) }
    # OpenCode 1 servers in their 2.x form from here on, so the secret walk records the places the exported file has
    if ($config['mcp'] -is [System.Collections.IDictionary]) { $config['mcp'] = ConvertFrom-V1Mcp $config['mcp'] }
    foreach ($mapKey in $AgentMapKeys) {
        if (-not $config.Contains($mapKey) -or $config[$mapKey] -isnot [System.Collections.IDictionary]) { continue }
        foreach ($agentName in @($config[$mapKey].Keys)) {
            $agent = $config[$mapKey][$agentName]
            if ($agent -is [System.Collections.IDictionary]) { foreach ($key in $NonPortableAgentKeys) { $agent.Remove($key) } }
            if ($agent -is [System.Collections.IDictionary] -and $agent.Count -eq 0) { $config[$mapKey].Remove($agentName) }
        }
        if ($config[$mapKey].Count -eq 0) { $config.Remove($mapKey) }
    }
    $secretPaths = [System.Collections.Generic.List[string]]::new()
    $SecretListFlagByPath.Clear()
    if ($config['mcp'] -is [System.Collections.IDictionary]) {
        $servers = $config['mcp']['servers']
        foreach ($serverName in @($servers.Keys)) {
            $server = $servers[$serverName]
            if ($server -isnot [System.Collections.IDictionary]) { continue }
            foreach ($mapName in @('headers', 'environment')) {
                if (-not $server.Contains($mapName) -or $server[$mapName] -isnot [System.Collections.IDictionary]) { continue }
                foreach ($name in @(Get-SecretName $server[$mapName])) {
                    $server[$mapName].Remove($name)
                    $secretPaths.Add("mcp.servers.$serverName.$mapName.$name")
                }
                if ($server[$mapName].Count -eq 0) { $server.Remove($mapName) }
            }
        }
    }
    Clear-TokenValue -Node $config -Path '' -Removed $secretPaths
    # a permission rule without its resource would match every call: the rule goes whole
    Clear-IncompleteListItem $config @($secretPaths)
    Restore-DefaultConfigDirGlob -Config $config
    $portable = ConvertTo-PortableNode $config
    $repoLayout = Read-RepoLayout 'opencode.json'
    $repoDocument = if ($repoLayout) { $repoLayout.document } else { $null }
    Merge-RepoConfig -Portable $portable -Repo $repoDocument
    if ($portable['mcp'] -is [System.Collections.IDictionary] -and $repoDocument -is [System.Collections.IDictionary]) {
        Restore-RepoReference -Servers $portable['mcp']['servers'] -RepoServers (Get-McpServerMap $repoDocument['mcp']) -MapNames @('headers', 'environment') -Prefix 'mcp.servers' -SecretPaths $secretPaths
    }
    Restore-ShellAskSlot -Portable $portable -Repo $repoDocument
    return [ordered]@{ text = Format-LayoutJson -Document $portable -Template $repoLayout; secretPaths = @($secretPaths | Sort-Object -Unique -CaseSensitive); listFlags = Get-SecretListFlagMap $secretPaths }
}

# The rules a slot stands for, as tools/generators.mjs builds them (node runs it; install.ps1 renders with node too).
function Get-GeneratedSlotRule([string]$Slot, [string]$PolicyPath) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw "sync.ps1 -Client opencode needs node on PATH: the {{agents:$Slot}} rules of opencode.json come from tools/generators.mjs"
    }
    $generatorsUrl = [Uri]::new((Join-Path $RepoDir 'tools\generators.mjs')).AbsoluteUri
    $nodeArguments = @($generatorsUrl, $Slot)
    if ($PolicyPath) { $nodeArguments += $PolicyPath }
    $slotText = (& node --input-type=module -e $GeneratedSlotScript @nodeArguments) -join '' | ConvertFrom-Json
    return @(ConvertFrom-Json -InputObject "[$slotText]" -AsHashtable)
}

# The rule texts the marker stands for: the repo policy's asks ($RepoAsks, built once by the caller), plus those of the
# policy installed on this PC (an ask a later policy dropped is still a generated rule there, not a rule of this PC's own).
function Get-GeneratedRuleTextSet($RepoAsks) {
    $texts = [System.Collections.Generic.HashSet[string]]::new()
    foreach ($rule in @($RepoAsks)) { [void]$texts.Add((Get-RuleText $rule)) }
    if (Test-Path -LiteralPath $LivePolicyPath) {
        foreach ($rule in @(Get-GeneratedSlotRule -Slot $ShellAskSlot -PolicyPath $LivePolicyPath)) { [void]$texts.Add((Get-RuleText $rule)) }
    }
    return , $texts
}

function Get-RuleText($Rule) {
    if ($Rule -isnot [System.Collections.IDictionary] -or $Rule.Count -ne 3) { return '' }
    return "$($Rule['action'])|$($Rule['resource'])|$($Rule['effect'])"
}

# Takes the generated shell "ask" rules out of the live permissions list and puts the slot marker where the first of
# them stood, so a render of the exported file gives the live list again. With none of them on this PC the marker
# keeps its place from the repo copy (render.mjs needs it); without either the list stays as it is.
function Restore-ShellAskSlot($Portable, $Repo) {
    $sentinel = "$SlotSentinelPrefix$ShellAskSlot"
    $repoRules = @(if ($Repo -is [System.Collections.IDictionary] -and $Repo['permissions'] -is [System.Collections.IList]) { $Repo['permissions'] })
    $repoSlotIndex = [array]::IndexOf($repoRules, $sentinel)
    $liveRules = @()
    if ($Portable.Contains('permissions')) { $liveRules = $Portable['permissions'] }
    if ($liveRules -isnot [System.Collections.IList]) { return }
    # one generator run for the repo policy's asks (each run starts node)
    $repoAsks = @(Get-GeneratedSlotRule -Slot $ShellAskSlot)
    $generated = Get-GeneratedRuleTextSet $repoAsks
    $kept = [System.Collections.Generic.List[object]]::new()
    $slotIndex = -1
    $askTargets = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($ask in $repoAsks) { [void]$askTargets.Add("$($ask['action'])|$($ask['resource'])") }
    $liveTexts = [System.Collections.Generic.HashSet[string]]::new()
    # This PC's own rules that stand between generated ones: after the next render they follow all of them.
    $movedRules = [System.Collections.Generic.List[string]]::new()
    $betweenRules = [System.Collections.Generic.List[string]]::new()
    foreach ($rule in @($liveRules)) {
        $ruleText = Get-RuleText $rule
        [void]$liveTexts.Add($ruleText)
        if ($null -ne $rule -and $generated.Contains($ruleText)) {
            if ($slotIndex -lt 0) { $slotIndex = $kept.Count }
            $movedRules.AddRange($betweenRules)
            $betweenRules.Clear()
            continue
        }
        # a deny in the place of a generated ask must follow it after the render, where the last match wins
        $deniesAsk = $rule -is [System.Collections.IDictionary] -and $rule['effect'] -eq 'deny' -and $askTargets.Contains("$($rule['action'])|$($rule['resource'])")
        if ($slotIndex -lt 0 -and $deniesAsk) { $slotIndex = $kept.Count }
        if ($slotIndex -ge 0) { $betweenRules.Add($ruleText) }
        $kept.Add($rule)
    }
    if ($movedRules.Count -gt 0) {
        Write-Warning "$($movedRules.Count) rule(s) of this PC stand between generated shell asks and will follow all of them after the next install: $($movedRules -join ', ')"
    }
    $missingCount = @($repoAsks | Where-Object { -not $liveTexts.Contains((Get-RuleText $_)) }).Count
    if ($missingCount -gt 0) {
        Write-Warning "$missingCount generated shell ask(s) are missing on this PC; they come from core/policy/shell-policy.json and return on the next install"
    }
    if ($slotIndex -lt 0 -and $repoSlotIndex -ge 0) { $slotIndex = [Math]::Min($repoSlotIndex, $kept.Count) }
    if ($slotIndex -lt 0) { return }
    $kept.Insert($slotIndex, $sentinel)
    $Portable['permissions'] = $kept
}

# The env.json text sync writes and the names it left out; $null without a live env.json or with an
# empty one.
function Get-PortableEnv {
    $environment = Read-LiveConfig $LiveEnvPath
    if ($null -eq $environment) { return $null }
    $secretNames = @(Get-SecretName $environment)
    foreach ($name in $secretNames) { $environment.Remove($name) }
    $environment = Get-RepoOrderedNode (ConvertTo-PortableNode $environment) (Read-RepoJson 'env.json')
    $text = (($environment | ConvertTo-Json -Depth 5) + "`n") -replace "`r`n", "`n"
    return [ordered]@{ text = $text; secretNames = $secretNames }
}

function Get-ClientExport {
    $config = Get-PortableConfig
    if ($config) { ConvertTo-ExportRecord 'opencode.json' $config.text @($LiveConfigPath) $true "opencode.json exported ($($config.secretPaths.Count) secret value(s) left out)" }
    else { ConvertTo-ExportRecord 'opencode.json' $null @() $false (Get-AbsentText $LiveConfigPath) }
    $environment = Get-PortableEnv
    if ($environment) { ConvertTo-ExportRecord 'env.json' $environment.text @($LiveEnvPath) $true "env.json exported ($($environment.secretNames.Count) secret env key(s) left out)" }
    else { ConvertTo-ExportRecord 'env.json' $null @() $false (Get-AbsentText $LiveEnvPath) }
    # the meta file only with an export; the names of a file not exported this time stay as the repo copy has them
    if (-not $config -and -not $environment) { return }
    $previous = Read-RepoJson 'opencode.meta.json'
    $meta = [ordered]@{
        secretEnvKeys    = @(if ($environment) { $environment.secretNames } else { Get-PreviousMetaList $previous 'secretEnvKeys' })
        secretConfigKeys = @(if ($config) { $config.secretPaths } else { Get-PreviousMetaList $previous 'secretConfigKeys' })
        tokens           = Get-PortableTokenMeaning
    }
    # the flag map only when a secret list item has one (a meta without it stays as it was)
    $listFlags = if ($config) { $config.listFlags } else { Get-PreviousMetaMap $previous 'secretListFlags' }
    if ($listFlags.Count -gt 0) { $meta.Insert(2, 'secretListFlags', $listFlags) }
    ConvertTo-ExportRecord 'opencode.meta.json' (($meta | ConvertTo-Json -Depth 10) + "`n") @() $false ''
}
