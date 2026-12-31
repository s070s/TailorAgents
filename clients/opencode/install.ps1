# OpenCode 2 steps of install.ps1 (dot-sourced per step by Invoke-ClientStep in installer/common.ps1): the OpenCode
# Desktop check, the opencode.json merge (an OpenCode 1 config moved to the 2.x keys, permissions, MCP servers, models,
# shell) and the secret and token reminders. Reads the shared state that common.ps1 describes: $ConfigDir,
# $ClientTree, $ClientManifest, $Inventory, $Selection, $PcProfile, $ClientOptions.

# provider/model, optionally #variant (the reasoning effort, such as low, medium, high)
$ModelPattern = '^[^/\s#]+/[^\s#]+(#[^\s#]+)?$'
$DesktopPackageId = 'Anomaly.OpenCode.Desktop'
# OpenCode 1 tool permission keys and the OpenCode 2 actions that replaced them.
$V1PermissionActions = @{ bash = 'shell'; task = 'subagent'; write = 'edit'; patch = 'edit'; multiedit = 'edit'; apply_patch = 'edit' }
# OpenCode 1 autoupdate values and their OpenCode 2 update values.
$V1UpdateValues = @{ 'true' = 'auto'; 'false' = 'disable'; 'notify' = 'notify' }
# Rules an install from before the rule record wrote that the repo no longer defines: an "edit" allow-all comes after
# the plan agent's own edit deny (the last match wins) and lets the plan agent edit; an "external_directory" ask-all
# comes after the repo's allows for OpenCode's own temp and config folders and turns every use of them into a dialog.
# They are removed only while the PC has no rule record; with one, the record says which rules the repo wrote.
$RetiredRuleKeys = @('edit|*|allow', 'external_directory|*|ask')
# The permission rules the last install took from the repo, kept beside opencode.json, so the next install can tell
# them from the PC's own rules.
$RuleRecordName = 'opencode-repo-rules.json'
# deny is stricter than ask, ask than allow
$EffectStrictness = @{ allow = 0; ask = 1; deny = 2 }
# The temp folder OpenCode shared with Claude Code before it got its own; durations.jsonl moves once from there.
$SharedTempName = 'claude'
$DurationsFileName = 'durations.jsonl'
# The action and resource of a rule about every call.
$CatchAllTarget = '*|*'
# The repo allows the last permission merge turned into asks (the PC asks for everything): the rule record holds them,
# so the next run tells them from the PC's own rules.
$TurnedRules = [System.Collections.Generic.List[object]]::new()
# One line per MCP server the merge removed, kept or replaced against what the PC might expect.
$McpNotes = [System.Collections.Generic.List[string]]::new()

function Test-ClientOption {
    $requestedAgentModel = Get-RequestedAgentModel
    $given = @(if ($ClientOptions.Model) { $ClientOptions.Model }) + @($requestedAgentModel.Values)
    foreach ($value in $given) {
        if ("$value" -notmatch $ModelPattern) { throw "model '$value' must look like provider/model-id or provider/model-id#variant (for example anthropic/claude-sonnet-5-5#high)" }
    }
    if ($requestedAgentModel.Count -eq 0) { return }
    # a misspelt name would add an agent of its own with only a model
    $knownAgents = Get-KnownAgentName
    foreach ($agentName in @($requestedAgentModel.Keys)) {
        if ($agentName -notin $knownAgents) { throw "-AgentModel names agent '$agentName', which is neither one of this repo's or OpenCode's agents nor one of this PC's: $($knownAgents -join ', ')" }
    }
}

# OpenCode's built-in agents (docs/OPENCODE-FACTS.md section 4).
$BuiltInAgentNames = @('build', 'plan', 'general', 'explore', 'compaction', 'title', 'summary')

# The agents -AgentModel may name: OpenCode's own, this repo's (core/agents, or the agents/ folder of -TreeDir) and
# this PC's (agents/*.md in the config dir and the agents of its opencode.json).
function Get-KnownAgentName {
    $names = [System.Collections.Generic.List[string]]::new()
    foreach ($name in $BuiltInAgentNames) { $names.Add($name) }
    $agentFolders = @((Join-Path $RepoDir 'core\agents'), (Join-Path $ClientFiles 'agents'), (Join-Path $ConfigDir 'agents'))
    foreach ($folder in $agentFolders) {
        if (-not (Test-Path -LiteralPath $folder)) { continue }
        foreach ($file in @(Get-ChildItem -LiteralPath $folder -Filter '*.md' -File)) { $names.Add($file.BaseName) }
    }
    $configPath = Join-Path $ConfigDir 'opencode.json'
    try { $config = Read-JsonFile $configPath } catch { $config = $null }
    foreach ($key in @('agents', 'agent')) {
        if ($config -is [System.Collections.IDictionary] -and $config[$key] -is [System.Collections.IDictionary]) {
            foreach ($name in @($config[$key].Keys)) { $names.Add("$name") }
        }
    }
    return @($names | Select-Object -Unique)
}

function Install-ClientApp {
    if (-not $ClientOptions.SkipApp) { Install-OpenCodeApp }
}

$CliPackageId = 'Anomaly.OpenCode'

# OpenCode Desktop and the OpenCode 2 CLI; both read this config dir (docs/CLIENT-FACTS.md). opencode-ai on npm is the
# OpenCode 1 CLI.
function Get-ClientApp {
    return @(
        [ordered]@{ kind = 'desktop'; name = 'OpenCode Desktop'; package = $DesktopPackageId; command = ''; processes = @('OpenCode', 'opencode-cli') }
        [ordered]@{ kind = 'cli'; name = 'OpenCode CLI'; package = $CliPackageId; command = 'opencode'; npm = 'opencode-ai'; processes = @('opencode') }
    )
}

function Get-ClientConfigFile {
    return @('opencode.json', 'env.json')
}

# uninstall.ps1: opencode.json and env.json without the repo's part, and the rule record.
function Clear-ClientConfig {
    $issuesBefore = $Issues.Count
    $oldCopiesBefore = $script:OldCopyIssueCount
    Clear-OpenCodeConfig
    $envPath = Join-Path $ClientTree 'env.json'
    if (Test-Path -LiteralPath $envPath) {
        Write-Output '--- env.json'
        $record = Get-RepoRecord 'env.json'
        $incoming = if ($record) { $record } else { ConvertFrom-PortableNode (Read-JsonFile $envPath) }
        Clear-RepoJson -Path (Join-Path $ConfigDir 'env.json') -Label 'env.json' -Incoming $incoming
    }
    # a config that could not be read is cleaned by the next uninstall, which needs the rule record (an old copy the
    # bin did not take says nothing about the config)
    if ($Issues.Count - $issuesBefore -gt $script:OldCopyIssueCount - $oldCopiesBefore) { return }
    Clear-GeneratedFile $RuleRecordName
}

# The repo's permission rules (the record of the last install and the repo's current ones) go; a PC rule with a
# stricter effect for the same thing is the PC's and stays. The repo's MCP servers and agents go whole (with the PC's
# tokens and model for them: the agent files go too), unless the PC changed their repo keys. The Git Bash shell the
# install set goes while it still names this PC's Git Bash, unless the config held it before the first install. The rest
# as Select-NonRepoValue says.
function Clear-OpenCodeConfig {
    Write-Output '--- opencode.json'
    $incomingPath = Join-Path $ClientTree 'opencode.json'
    if (-not (Test-Path -LiteralPath $incomingPath)) { Write-Output 'absent in repo: opencode.json'; return }
    $record = Get-RepoRecord 'opencode.json'
    $incoming = Merge-Dictionary $(if ($record) { $record } else { ConvertFrom-PortableNode (Read-JsonFile $incomingPath) }) ([ordered]@{})
    $recordedRules = Read-RuleRecord -Consequence 'only the rules of the current repo version were taken out of opencode.json'
    $repoRules = @(@($(if ($incoming.Contains('permissions')) { $incoming['permissions'] })) + @($recordedRules) | Where-Object { $null -ne $_ })
    # a rule the PC had before the first install stays
    $before = Get-BeforeRecord 'opencode.json'
    $isOwnShell = $false
    if ($before -and $before['kept'] -is [System.Collections.IDictionary]) {
        $isOwnShell = $before['kept'].Contains('shell')
        $ownRules = @(@($before['kept']['permissions']) | ForEach-Object { ConvertTo-CompactJson $_ })
        $repoRules = @($repoRules | Where-Object { (ConvertTo-CompactJson $_) -cnotin $ownRules })
    }
    $repoRuleKeys = @($repoRules | ForEach-Object { Get-RuleKey $_ })
    $repoServers = if ($incoming['mcp'] -is [System.Collections.IDictionary] -and $incoming['mcp']['servers'] -is [System.Collections.IDictionary]) { $incoming['mcp']['servers'] } else { [ordered]@{} }
    $repoAgents = if ($incoming['agents'] -is [System.Collections.IDictionary]) { $incoming['agents'] } else { [ordered]@{} }
    # -AgentModel writes entries that only hold a model: such an entry of an agent the repo ships goes with its file
    $repoAgents = Merge-Dictionary $repoAgents ([ordered]@{})
    $agentFolder = Join-Path $ClientTree 'agents'
    if (Test-Path -LiteralPath $agentFolder) {
        foreach ($file in @(Get-ChildItem -LiteralPath $agentFolder -Filter '*.md' -File)) {
            if (-not $repoAgents.Contains($file.BaseName)) { $repoAgents[$file.BaseName] = [ordered]@{} }
        }
    }
    $gitBash = Get-GitBashPath
    $incoming.Remove('permissions')
    $incoming.Remove('agents')
    if ($incoming['mcp'] -is [System.Collections.IDictionary]) {
        $incoming['mcp'] = Merge-Dictionary $incoming['mcp'] ([ordered]@{})
        $incoming['mcp'].Remove('servers')
    }
    $withoutRepoEntries = {
        param($Document)
        if ($Document['permissions'] -is [System.Collections.IList]) {
            $kept = @($Document['permissions'] | Where-Object { (Get-RuleKey $_) -notin $repoRuleKeys })
            if ($kept.Count -eq 0) { $Document.Remove('permissions') } else { $Document['permissions'] = $kept }
        }
        # -KeepMcpServers: the repo's servers stay as the PC's own
        if (-not $KeepMcpServers -and $Document['mcp'] -is [System.Collections.IDictionary] -and $Document['mcp']['servers'] -is [System.Collections.IDictionary]) {
            $mcp = Merge-Dictionary $Document['mcp'] ([ordered]@{})
            $servers = Merge-Dictionary $mcp['servers'] ([ordered]@{})
            [void](Clear-RepoEntry $servers $repoServers 'opencode.json: mcp.servers' @('environment', 'headers', 'disabled'))
            if ($servers.Count -eq 0) { $mcp.Remove('servers') } else { $mcp['servers'] = $servers }
            if ($mcp.Count -eq 0) { $Document.Remove('mcp') } else { $Document['mcp'] = $mcp }
        }
        if ($Document['agents'] -is [System.Collections.IDictionary]) {
            $agents = Merge-Dictionary $Document['agents'] ([ordered]@{})
            [void](Clear-RepoEntry $agents $repoAgents 'opencode.json: agents' @('model'))
            if ($agents.Count -eq 0) { $Document.Remove('agents') } else { $Document['agents'] = $agents }
        }
        if ($gitBash -and -not $isOwnShell -and $Document.Contains('shell') -and "$($Document['shell'])" -eq $gitBash) { $Document.Remove('shell') }
        return $Document
    }
    Clear-RepoJson -Path (Join-Path $ConfigDir 'opencode.json') -Label 'opencode.json' -Incoming $incoming -Prepare $withoutRepoEntries
}

function Merge-ClientConfig {
    Install-OpenCodeConfig
    Install-EnvConfig
}

# Settings an earlier install wrote and the repo has since dropped (Clear-DroppedRepoValue). Permission rules have a
# record of their own (Merge-PermissionRule), and the values sync.ps1 keeps out of the repo ($SecretMetaKey) stay.
function Clear-DroppedOpenCodeValue($Live, [string]$Label, $Incoming, [string[]]$MapPaths, [string[]]$ListPaths, [string]$SecretMetaKey) {
    $meta = Read-JsonFile (Join-Path $ClientTree 'opencode.meta.json')
    $secretPaths = @(if ($meta) { $meta[$SecretMetaKey] })
    Clear-DroppedRepoValue $Live $Label $Incoming @{ mapPaths = $MapPaths; listPaths = $ListPaths; warnPaths = @(); keptPaths = @('permissions') + $secretPaths }
}

# env.json is not copied with the tree (manifest mergedFiles): sync.ps1 may have put <CFG>, <HOME> tokens in its
# values, so this is its only writer, with this PC's paths. It is merged: the PC's own keys and the secret values
# sync.ps1 keeps out of the repo stay, the repo wins per key it sets; unchanged content is left alone (no backup).
function Install-EnvConfig {
    $incomingPath = Join-Path $ClientTree 'env.json'
    if (-not (Test-Path -LiteralPath $incomingPath)) { return }
    $expanded = ConvertFrom-PortableNode (Read-JsonFile $incomingPath)
    $targetPath = Join-Path $ConfigDir 'env.json'
    $live = Read-LiveJson $targetPath 'env.json'
    if (-not $live) { return }
    Clear-DroppedOpenCodeValue $live.document 'env.json' $expanded @() @() 'secretEnvKeys'
    Save-MergedJson -Path $targetPath -Live $live -Merged (Merge-Dictionary $live.document $expanded) -Label 'env.json'
    Save-RepoRecord 'env.json' $expanded -LiveJson $live.json
}

function Complete-ClientInstall {
    Add-MissingSecretStep
    Add-McpTokenStep
    Copy-SharedDuration
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        $ManualSteps.Add('install Node.js (mise use -g node@lts): the guard plugin starts its scripts with node, and without it no guard runs')
    }
    if (Test-ClientChanged) { $ManualSteps.Add('quit OpenCode completely (the desktop app from its tray icon, and every terminal running opencode) and start it again, so the new config, plugin and skills load; OpenCode reads its config only at start') }
    $ManualSteps.Add('sign in to a model provider in OpenCode Desktop (or `opencode auth login` with the 2.x CLI), then choose the model; the sign-in is stored in OpenCode''s own data folder, never in this repo (skip this when you are signed in already)')
}

# -AgentModel searcher=provider/model,reviewer=provider/model (pwsh -File passes "a,b" as one string)
function Get-RequestedAgentModel {
    $requested = [ordered]@{}
    $knownAgents = @(if (@($ClientOptions.AgentModel | Where-Object { $_ }).Count -gt 0) { Get-KnownAgentName })
    foreach ($pair in @($ClientOptions.AgentModel | ForEach-Object { "$_" -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })) {
        $name, $value = $pair -split '=', 2
        # a name given in another letter case would add a second agent: the known spelling is written
        $knownName = $knownAgents | Where-Object { $_ -eq $name.Trim() } | Select-Object -First 1
        $requested[$(if ($knownName) { $knownName } else { $name.Trim() })] = "$value".Trim()
    }
    return $requested
}

# Folder names of OpenCode Desktop's per-user install under %LOCALAPPDATA%\Programs: 2.3 to 2.5 used the first, 2.0 the
# second. From 2.6 on its CLI lies in %APPDATA%\rune-opencode\cli\<version>-<arch> (docs/CLIENT-FACTS.md).
$DesktopFolderNames = @('@opencode-aidesktop', '@opencodedesktop')

# The CLI OpenCode Desktop brings along: the newest one of 2.6 and later, else the first older install folder that holds
# it, else a path that does not exist.
function Get-DesktopCliPath {
    $newest = Get-ChildItem -Path (Join-Path $env:APPDATA 'rune-opencode\cli\*\opencode-cli.exe') -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($newest) { return $newest.FullName }
    foreach ($folderName in $DesktopFolderNames) {
        $candidate = Join-Path $env:LOCALAPPDATA "Programs\$folderName\resources\opencode-cli.exe"
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return Join-Path $env:LOCALAPPDATA "Programs\$($DesktopFolderNames[0])\resources\opencode-cli.exe"
}

# "opencode v2.0.29" or "1.19.5" -> the version number; '' when the program prints none.
function Get-OpenCodeVersion([string]$Program) {
    $PSNativeCommandUseErrorActionPreference = $false
    $text = "$(& $Program --version 2>$null | Select-Object -First 1)".Trim()
    return ($text -replace '^opencode\s+', '' -replace '^v', '')
}

# OpenCode Desktop (OpenCode 2, with its own CLI) and the 2.x CLI, from winget: this repo's config uses the 2.x schema.
# An OpenCode 1 CLI from npm (opencode-ai) rejects it; it is reported, never removed here (uninstall.ps1 can).
function Install-OpenCodeApp {
    Write-Output '--- OpenCode'
    $desktopCli = Get-DesktopCliPath
    if (Test-Path -LiteralPath $desktopCli) {
        Write-Output "present: OpenCode Desktop (CLI $(Get-OpenCodeVersion $desktopCli))"
    }
    else {
        Install-MissingProgram -PackageId $DesktopPackageId -Name 'OpenCode Desktop' -Download 'https://opencode.ai/download'
    }
    # the 2.x CLI for terminals (`opencode`), unless one is on PATH already (an OpenCode 1 one is reported below)
    if (-not $ClientOptions.SkipCli) { Install-AppPackage @(Get-ClientApp | Where-Object { $_['kind'] -eq 'cli' })[0] }
    $onPath = Get-Command opencode -ErrorAction SilentlyContinue
    if (-not $onPath) { return }
    $version = Get-OpenCodeVersion $onPath.Source
    Write-Output "present: opencode $version ($($onPath.Source))"
    if ($version -match '^1\.') {
        $ManualSteps.Add("the opencode on PATH ($($onPath.Source)) is OpenCode $version, which rejects this repo's OpenCode 2 config: remove it (npm uninstall -g opencode-ai) and use OpenCode Desktop, or for a terminal install the 2.x CLI (winget install -e --id Anomaly.OpenCode)")
    }
}

function ConvertTo-PermissionRule([string]$Action, [string]$Resource, [string]$Effect) {
    return [ordered]@{ action = $Action; resource = $Resource; effect = $Effect }
}

# What a rule is about (its action and resource), and the whole rule (with its effect).
function Get-RuleTarget($Rule) {
    if ($Rule -isnot [System.Collections.IDictionary]) { return "$Rule" }
    return "$($Rule['action'])|$($Rule['resource'])"
}

function Get-RuleKey($Rule) {
    if ($Rule -isnot [System.Collections.IDictionary]) { return "$Rule" }
    return "$(Get-RuleTarget $Rule)|$($Rule['effect'])"
}

# An OpenCode 1 "permission" object as OpenCode 2 rules, in its own order: a tool's single value becomes a "*" rule, a
# pattern map one rule per pattern; bash, task, write and patch become shell, subagent and edit.
function ConvertFrom-V1Permission($Permission) {
    $rules = [System.Collections.Generic.List[object]]::new()
    if ($Permission -is [string]) { $rules.Add((ConvertTo-PermissionRule -Action '*' -Resource '*' -Effect $Permission)); return , $rules }
    if ($Permission -isnot [System.Collections.IDictionary]) { return , $rules }
    foreach ($tool in @($Permission.Keys)) {
        $action = if ($V1PermissionActions.ContainsKey($tool)) { $V1PermissionActions[$tool] } else { $tool }
        $value = $Permission[$tool]
        if ($value -is [System.Collections.IDictionary]) {
            foreach ($pattern in @($value.Keys)) { $rules.Add((ConvertTo-PermissionRule -Action $action -Resource $pattern -Effect "$($value[$pattern])")) }
        }
        else { $rules.Add((ConvertTo-PermissionRule -Action $action -Resource '*' -Effect "$value")) }
    }
    return , $rules
}

# An OpenCode 1 "tools" object (tool name -> on or off) as OpenCode 2 rules. Several tools share one action (write and
# patch are edit): one switched off decides it.
function ConvertFrom-V1Tool($Tools) {
    $effects = [ordered]@{}
    if ($Tools -is [System.Collections.IDictionary]) {
        foreach ($tool in @($Tools.Keys)) {
            $action = if ($V1PermissionActions.ContainsKey($tool)) { $V1PermissionActions[$tool] } else { $tool }
            if ($effects.Contains($action) -and $effects[$action] -eq 'deny') { continue }
            $effects[$action] = if ($Tools[$tool]) { 'allow' } else { 'deny' }
        }
    }
    return @($effects.Keys | ForEach-Object { ConvertTo-PermissionRule -Action $_ -Resource '*' -Effect $effects[$_] })
}

# How strict a rule's effect is (-1 for an unknown one, which never counts as stricter).
function Get-EffectStrictness($Rule) {
    if ($Rule -isnot [System.Collections.IDictionary]) { return -1 }
    $effect = "$($Rule['effect'])".ToLowerInvariant()
    if ($EffectStrictness.ContainsKey($effect)) { return $EffectStrictness[$effect] }
    return -1
}

# The PC's own rules by target, in the PC's order: the position of a target's first rule and the effect of its last
# (OpenCode applies the last match). Without the rules the last install took from the repo ($Installed, the rule
# record; $null when the PC has none), and without the retired rules while it has none.
function Get-OwnRule($Existing, $Installed) {
    $installedKeys = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($rule in @($Installed | Where-Object { $null -ne $_ })) { [void]$installedKeys.Add((Get-RuleKey $rule)) }
    $own = [ordered]@{}
    foreach ($rule in @($Existing | Where-Object { $null -ne $_ })) {
        $key = Get-RuleKey $rule
        if ($installedKeys.Contains($key)) { continue }
        if ($null -eq $Installed -and $key -in $RetiredRuleKeys) { continue }
        # an ordered dictionary keeps a key's first position when its value is replaced
        $own[(Get-RuleTarget $rule)] = $rule
    }
    return $own
}

# The targets of the PC's rules that stand before the repo's: its list up to a catch-all allow or ask, which after the
# repo's rules would cancel every deny and ask of them. A catch-all deny stays behind them and refuses everything.
function Get-LeadingOwnTarget($Own) {
    if (-not $Own.Contains($CatchAllTarget)) { return @() }
    if ((Get-EffectStrictness $Own[$CatchAllTarget]) -notin @($EffectStrictness.allow, $EffectStrictness.ask)) { return @() }
    $targets = @($Own.Keys)
    return @($targets[0..[array]::IndexOf($targets, $CatchAllTarget)])
}

# OpenCode combines rules in order and the last match wins: the repo's rules come first (its "*" defaults first of all),
# then the PC's own rules for actions and resources the repo has no rule for, so such a rule still beats the repo's.
# For an action and resource both have a rule for, the stricter effect is kept in the repo's place (a PC that asks for
# every shell command keeps asking, before the repo's denies). A PC's catch-all allow or ask goes first of all
# (Get-LeadingOwnTarget); with a catch-all ask the repo's allows become asks, except where a rule of the PC follows it.
# Asks count only while node is missing: with node the guard plugin lifts every one but edit's (evaluatePermission in
# hooks/guard-core.mjs, the owner's choice).
# A rule the last install took from the repo is the repo's, not the PC's: the repo's current rules replace it, and one
# the repo no longer defines goes.
function Merge-PermissionRule($Existing, $Incoming, $Installed) {
    $own = Get-OwnRule $Existing $Installed
    $leading = @(Get-LeadingOwnTarget $own)
    $asksForAll = $leading.Count -gt 0 -and (Get-EffectStrictness $own[$CatchAllTarget]) -eq $EffectStrictness.ask
    # one rule per target: the last repo rule's effect (a synced rule stands after the repo's own) in the first one's
    # place. Targets the repo tells apart by letter case only (git branch -d, -D) both stay.
    $repoRules = [System.Collections.Specialized.OrderedDictionary]::new([StringComparer]::Ordinal)
    foreach ($rule in @($Incoming)) { $repoRules[(Get-RuleTarget $rule)] = $rule }
    $merged = [System.Collections.Generic.List[object]]::new()
    # a PC rule that differs from a repo rule only in letter case is the same target
    $seen = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($target in @($repoRules.Keys)) { [void]$seen.Add($target) }
    foreach ($target in $leading) { if ($seen.Add($target)) { $merged.Add($own[$target]) } }
    $TurnedRules.Clear()
    foreach ($target in @($repoRules.Keys)) {
        $rule = $repoRules[$target]
        $pcRule = if ($own.Contains($target)) { $own[$target] } else { $null }
        if ($null -ne $pcRule -and (Get-EffectStrictness $pcRule) -gt (Get-EffectStrictness $rule)) { $merged.Add($pcRule); continue }
        $isException = $null -ne $pcRule -and $target -notin $leading
        if ($asksForAll -and -not $isException -and (Get-EffectStrictness $rule) -eq $EffectStrictness.allow) {
            $rule = ConvertTo-PermissionRule -Action $rule['action'] -Resource $rule['resource'] -Effect 'ask'
            $TurnedRules.Add($rule)
        }
        $merged.Add($rule)
    }
    foreach ($target in @($own.Keys)) { if ($seen.Add($target)) { $merged.Add($own[$target]) } }
    return , $merged
}

# The PC's rules a merge gave way to the repo's stricter ones, as the names and effects an uninstall lists.
function Get-ReplacedRule($Existing, $Merged) {
    $mergedKeys = @($Merged | ForEach-Object { Get-RuleKey $_ })
    $replaced = [ordered]@{}
    $own = Get-OwnRule $Existing $null
    foreach ($target in @($own.Keys)) {
        $rule = $own[$target]
        if ((Get-RuleKey $rule) -notin $mergedKeys -and $rule -is [System.Collections.IDictionary]) { $replaced["permissions $($rule['action']) $($rule['resource'])"] = "$($rule['effect'])" }
    }
    return $replaced
}

# The rule record (the rules the last install took from the repo), or $null when this PC has none or it is unreadable.
function Read-RuleRecord([string]$Consequence = 'every rule of opencode.json counted as this PC''s own and the record is written anew: take out by hand any rule an earlier install wrote that you no longer want') {
    $path = Join-Path $ConfigDir $RuleRecordName
    try { $record = Read-JsonFile $path }
    catch { $Issues.Add("$RuleRecordName is not valid JSON, so $Consequence"); return $null }
    if ($record -isnot [System.Collections.IDictionary] -or $record['permissions'] -isnot [System.Collections.IList]) { return $null }
    return , @($record['permissions'])
}

# Records the repo's rules this install merged, for the next install.
function Save-RuleRecord($Incoming) {
    $rules = @(@(if ($Incoming -is [System.Collections.IDictionary] -and $Incoming.Contains('permissions')) { $Incoming['permissions'] }) + @($TurnedRules))
    $document = [ordered]@{ permissions = $rules }
    Install-GeneratedFile -Path (Join-Path $ConfigDir $RuleRecordName) -Text (($document | ConvertTo-Json -Depth 5) + "`n") -Label $RuleRecordName
}

# A server whose type the repo changed (local, remote) takes the repo's entry, since the keys of one type mean nothing
# to the other; only the PC's disabled choice and timeout stay, and its headers on a remote one.
function Switch-McpServerType([string]$Name, $Existing, $Incoming) {
    $entry = Merge-Dictionary $Incoming ([ordered]@{})
    $entry['disabled'] = if ($Existing.Contains('disabled')) { $Existing['disabled'] } else { $false }
    if ($Existing.Contains('timeout')) { $entry['timeout'] = $Existing['timeout'] }
    if ($entry['type'] -eq 'remote' -and $Existing['headers'] -is [System.Collections.IDictionary]) {
        $entry['headers'] = Merge-Dictionary $Existing['headers'] $(if ($Incoming.Contains('headers')) { $Incoming['headers'] } else { [ordered]@{} })
    }
    $McpNotes.Add("replaced: mcp.servers.$Name in opencode.json is now a $($entry['type']) server as the repo has it; your entry is in opencode.json.bak-*")
    return $entry
}

# One server: the repo wins per key it sets (type, command, url); the PC's other keys stay, and so do its environment
# and headers entries and a command list holding such a token (they hold its tokens, which sync.ps1 keeps out of the
# repo) and its disabled choice.
function Merge-McpServer([string]$Name, $Existing, $Incoming) {
    $merged = Merge-Dictionary $Existing $Incoming
    if ($Existing -isnot [System.Collections.IDictionary]) { return $merged }
    if ($Existing['type'] -and $Incoming['type'] -and $Existing['type'] -ne $Incoming['type']) { return Switch-McpServerType $Name $Existing $Incoming }
    # a command list that sync took a key out of stays the PC's own, key included
    if ($Existing['command'] -is [System.Collections.IList] -and $Incoming['command'] -is [System.Collections.IList]) {
        $secretList = Get-SecretListSpec (Join-Path $ClientTree 'opencode.meta.json') 'secretConfigKeys' "mcp.servers.$Name.command"
        $merged['command'] = Resolve-SecretList $Existing['command'] $Incoming['command'] $secretList
    }
    foreach ($mapName in @('environment', 'headers')) {
        if ($Existing[$mapName] -isnot [System.Collections.IDictionary] -or $Incoming[$mapName] -isnot [System.Collections.IDictionary]) { continue }
        $merged[$mapName] = Merge-Dictionary $Existing[$mapName] $Incoming[$mapName]
    }
    # an earlier install could leave a one-item command list as a string and an empty one as null
    if ($merged.Contains('command') -and $merged['command'] -isnot [System.Collections.IList]) {
        $merged['command'] = [object[]]@($merged['command'] | Where-Object { $null -ne $_ })
    }
    if ($Existing.Contains('disabled')) { $merged['disabled'] = $Existing['disabled'] }
    # a server the PC has (an entry with a type) without the key is on: written out, so later runs and sync carry that
    elseif ($Existing.Contains('type')) { $merged['disabled'] = $false }
    return $merged
}

# $true when a server holds something the repo never writes: a key its entry lacks, or a header or environment entry of
# the PC's own. Without a repo entry to compare with, everything is the PC's.
function Test-OwnServerContent($Server, $RepoServer) {
    if ($Server -isnot [System.Collections.IDictionary] -or $RepoServer -isnot [System.Collections.IDictionary]) { return $true }
    if (@($Server.Keys | Where-Object { -not $RepoServer.Contains($_) }).Count -gt 0) { return $true }
    foreach ($mapName in @('environment', 'headers')) {
        if ($Server[$mapName] -isnot [System.Collections.IDictionary]) { continue }
        foreach ($name in @($Server[$mapName].Keys)) {
            if ($RepoServer[$mapName] -isnot [System.Collections.IDictionary] -or "$($RepoServer[$mapName][$name])" -cne "$($Server[$mapName][$name])") { return $true }
        }
    }
    return $false
}

# The repo's server definitions are merged into this PC's (Merge-McpServer); its own servers stay. An inventory server
# left out of this PC's choice goes, even if an earlier run added it, unless it holds something of the PC's own.
function Merge-McpConfig($Existing, $Incoming) {
    $existingServers = Get-McpServerMap $Existing
    $incomingServers = if ($Incoming -is [System.Collections.IDictionary] -and $Incoming.Contains('servers')) { $Incoming['servers'] } else { [ordered]@{} }
    $inventoryServerIds = @($(if ($Inventory.Contains('mcp')) { $Inventory['mcp'] }) | ForEach-Object { $_['id'] })
    $unchosenIds = @($inventoryServerIds | Where-Object { $_ -notin $Selection.mcpIds })
    $servers = Merge-Dictionary $existingServers ([ordered]@{})
    foreach ($name in @($incomingServers.Keys | Where-Object { $_ -notin $unchosenIds })) {
        $servers[$name] = Merge-McpServer $name $(if ($servers.Contains($name)) { $servers[$name] }) $incomingServers[$name]
    }
    foreach ($name in @($servers.Keys | Where-Object { $_ -in $unchosenIds })) {
        if (Test-OwnServerContent $servers[$name] $(if ($incomingServers.Contains($name)) { $incomingServers[$name] })) {
            $McpNotes.Add("kept: mcp.servers.$name in opencode.json (not chosen, but it holds settings of this PC)")
            continue
        }
        $servers.Remove($name)
        $McpNotes.Add("removed: mcp.servers.$name from opencode.json (not chosen on this PC)")
    }
    $merged = [ordered]@{}
    if ($Existing -is [System.Collections.IDictionary] -and $Existing.Contains('timeout') -and $Existing['timeout'] -is [System.Collections.IDictionary]) { $merged['timeout'] = $Existing['timeout'] }
    if ($Incoming -is [System.Collections.IDictionary]) { foreach ($key in @($Incoming.Keys | Where-Object { $_ -ne 'servers' })) { $merged[$key] = $Incoming[$key] } }
    $merged['servers'] = $servers
    return $merged
}

# Per agent: the PC's keys stay (its model), the repo wins per key it defines.
function Merge-AgentSetting($Existing, $Incoming) {
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($name in @($Incoming.Keys)) {
        $existingAgent = if ($merged.Contains($name)) { $merged[$name] } else { $null }
        $merged[$name] = Merge-Dictionary $existingAgent $Incoming[$name]
    }
    return $merged
}

# The keys an OpenCode 1 set-up wrote, moved to their OpenCode 2 names: autoupdate -> update, tools and permission ->
# permissions (before the PC's 2.x rules), each agent's model and variant as Move-V1AgentModel says, flat MCP servers ->
# mcp.servers. Other OpenCode 1 keys stay: OpenCode 2 still reads them.
function ConvertFrom-V1Config($Config) {
    if ($Config.Contains('autoupdate')) {
        $value = "$($Config['autoupdate'])".ToLowerInvariant()
        if (-not $Config.Contains('update') -and $V1UpdateValues.ContainsKey($value)) { $Config['update'] = $V1UpdateValues[$value] }
        $Config.Remove('autoupdate')
    }
    if ($Config.Contains('permission') -or $Config.Contains('tools')) {
        # the last match wins: "permission" counts over "tools", and the PC's 2.x rules over both
        $rules = [System.Collections.Generic.List[object]]::new()
        foreach ($rule in (ConvertFrom-V1Tool $Config['tools'])) { $rules.Add($rule) }
        foreach ($rule in (ConvertFrom-V1Permission $Config['permission'])) { $rules.Add($rule) }
        foreach ($rule in @($Config['permissions'] | Where-Object { $null -ne $_ })) { $rules.Add($rule) }
        $Config['permissions'] = $rules
        $Config.Remove('permission')
        $Config.Remove('tools')
    }
    if ($Config.Contains('agent') -and $Config['agent'] -is [System.Collections.IDictionary]) { Move-V1AgentModel $Config }
    if ($Config.Contains('mcp') -and $Config['mcp'] -is [System.Collections.IDictionary]) { $Config['mcp'] = ConvertFrom-V1Mcp $Config['mcp'] }
    return $Config
}

# Each agent's OpenCode 1 model and variant as provider/model#variant. OpenCode drops the prompt and permissions of an
# agent that stands under both names, so only an entry with nothing else moves to "agents"; a fuller one stays whole
# under "agent" and takes back the model an earlier install had moved.
function Move-V1AgentModel($Config) {
    if (-not $Config.Contains('agents') -or $Config['agents'] -isnot [System.Collections.IDictionary]) { $Config['agents'] = [ordered]@{} }
    $agents = Merge-Dictionary $Config['agent'] ([ordered]@{})
    foreach ($name in @($agents.Keys)) {
        $agent = $agents[$name]
        if ($agent -isnot [System.Collections.IDictionary]) { continue }
        $moved = Merge-Dictionary $(if ($Config['agents'].Contains($name)) { $Config['agents'][$name] }) ([ordered]@{})
        # an "agents" entry with more than a model is a real 2.x one: both stay as they are
        if (@($moved.Keys | Where-Object { $_ -ne 'model' }).Count -gt 0) { continue }
        $model = "$($moved['model'])"
        if (-not $model -and $agent.Contains('model')) {
            $model = "$($agent['model'])"
            if ($agent.Contains('variant') -and "$($agent['variant'])" -and $model -notmatch '#') { $model = "$model#$($agent['variant'])" }
        }
        if (-not $model) { continue }
        $rest = Merge-Dictionary $agent ([ordered]@{})
        $rest.Remove('model')
        $rest.Remove('variant')
        if ($rest.Count -eq 0) {
            $Config['agents'][$name] = [ordered]@{ model = $model }
            $agents.Remove($name)
            continue
        }
        $rest['model'] = $model
        $agents[$name] = $rest
        $Config['agents'].Remove($name)
    }
    if ($agents.Count -eq 0) { $Config.Remove('agent') } else { $Config['agent'] = $agents }
    if ($Config['agents'].Count -eq 0) { $Config.Remove('agents') }
}

# Objects merge key by key, at every depth (the PC's own experimental flags stay); the repo wins every other value it
# defines, lists included. The comma keeps a list a list.
function Merge-NestedValue($Existing, $Incoming) {
    if ($Incoming -isnot [System.Collections.IDictionary]) { return , $Incoming }
    # an Existing that is no object counts as empty
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($key in @($Incoming.Keys)) {
        $merged[$key] = Merge-NestedValue $(if ($merged.Contains($key)) { $merged[$key] }) $Incoming[$key]
    }
    return $merged
}

# Existing keys stay; the repo wins per key it defines, inside objects too (Merge-NestedValue); permissions, mcp, agents
# and instructions merge as the functions say ($InstalledRules: the rule record, $null without one).
function Merge-OpenCodeConfig($Existing, $Incoming, $InstalledRules) {
    $merged = ConvertFrom-V1Config (Merge-Dictionary $Existing ([ordered]@{}))
    foreach ($key in @($Incoming.Keys)) {
        $existingValue = if ($merged.Contains($key)) { $merged[$key] } else { $null }
        switch ($key) {
            'permissions' { $merged[$key] = Merge-PermissionRule -Existing $existingValue -Incoming $Incoming[$key] -Installed $InstalledRules }
            'mcp' { $merged[$key] = Merge-McpConfig $existingValue $Incoming[$key] }
            'agents' { $merged[$key] = Merge-AgentSetting $existingValue $Incoming[$key] }
            'instructions' { $merged[$key] = Merge-UniqueList $existingValue $Incoming[$key] }
            default { $merged[$key] = Merge-NestedValue $existingValue $Incoming[$key] }
        }
    }
    if ($merged.Contains('permissions') -and -not $Incoming.Contains('permissions')) { $merged['permissions'] = Merge-PermissionRule -Existing $merged['permissions'] -Incoming @() -Installed $InstalledRules }
    if (-not $Incoming.Contains('mcp') -and $merged.Contains('mcp')) { $merged['mcp'] = Merge-McpConfig $merged['mcp'] ([ordered]@{}) }
    return $merged
}

# The shell tool runs Git Bash, which the rules, skills and the pre-bash guard assume (OpenCode 2's own default on
# Windows is Windows PowerShell 5.1). A shell this PC chose itself stays, but not the path of a bash.exe that is gone
# (Git moved since an install wrote it); a bare name such as pwsh is looked up on PATH.
function Add-ShellSetting($Config) {
    $shell = "$($Config['shell'])"
    $isGoneBash = [IO.Path]::IsPathRooted($shell) -and (Split-Path -Leaf $shell) -eq 'bash.exe' -and -not (Test-Path -LiteralPath $shell)
    if ($shell -and -not $isGoneBash) { return }
    if ($PcProfile.gitBash) { $Config['shell'] = $PcProfile.gitBash; return }
    $ManualSteps.Add('Git Bash was not found, so OpenCode''s shell tool stays on Windows PowerShell 5.1: install Git for Windows and run install.ps1 -Clients opencode again (the rules and the pre-bash guard expect Git Bash)')
}

# -Model and -AgentModel are explicit requests, so they replace what the PC has.
function Add-ModelSetting($Config) {
    if ($ClientOptions.Model) { $Config['model'] = $ClientOptions.Model }
    $requestedAgentModel = Get-RequestedAgentModel
    foreach ($agentName in @($requestedAgentModel.Keys)) {
        # an OpenCode 1 entry still under "agent" (it holds more than a model) takes the model itself
        $isUnderAgent = $Config['agent'] -is [System.Collections.IDictionary] -and $Config['agent'].Contains($agentName)
        $isUnderAgents = $Config['agents'] -is [System.Collections.IDictionary] -and $Config['agents'].Contains($agentName)
        $mapKey = if ($isUnderAgent -and -not $isUnderAgents) { 'agent' } else { 'agents' }
        if ($Config[$mapKey] -isnot [System.Collections.IDictionary]) { $Config[$mapKey] = [ordered]@{} }
        $agent = Merge-Dictionary $(if ($Config[$mapKey].Contains($agentName)) { $Config[$mapKey][$agentName] }) ([ordered]@{})
        $agent['model'] = $requestedAgentModel[$agentName]
        if ($mapKey -eq 'agent') { $agent.Remove('variant') }
        $Config[$mapKey][$agentName] = $agent
    }
}

function Install-OpenCodeConfig {
    Write-Output '--- opencode.json'
    $incomingPath = Join-Path $ClientTree 'opencode.json'
    if (-not (Test-Path -LiteralPath $incomingPath)) { Write-Output 'absent in repo: opencode.json'; return }
    $incoming = ConvertFrom-PortableNode (Read-JsonFile $incomingPath)
    $targetPath = Join-Path $ConfigDir 'opencode.json'
    $live = Read-LiveJson $targetPath 'opencode.json'
    if (-not $live) { return }
    if (Test-Path -LiteralPath (Join-Path $ConfigDir 'opencode.jsonc')) {
        $ManualSteps.Add('opencode.jsonc exists next to opencode.json: OpenCode reads both, single values such as shell and model come from the .jsonc, and its permission rules are added after this install''s rules, so they win where both match; this install writes only opencode.json, so move the keys of opencode.jsonc into it and delete opencode.jsonc')
    }
    Clear-DroppedOpenCodeValue $live.document 'opencode.json' $incoming @('agents', 'experimental', 'mcp', 'mcp.servers') @('instructions') 'secretConfigKeys'
    $merged = Merge-OpenCodeConfig -Existing $live.document -Incoming $incoming -InstalledRules (Read-RuleRecord)
    Add-ShellSetting $merged
    Add-ModelSetting $merged
    foreach ($note in $McpNotes) { Write-Output $note }
    if (-not $merged.Contains('model')) {
        $ManualSteps.Add('choose the model in OpenCode Desktop or set it in opencode.json ("model": "provider/model-id"); the repo leaves it to you because providers differ per PC; set agents.<name>.model of each subagent (searcher, implementer, reviewer and the others in agents/) the same way, as "provider/model#variant", or run install.ps1 -Clients opencode -Model <provider/model> -AgentModel searcher=<provider/model>,... (docs/MANUAL.md, section 2)')
    }
    Save-MergedJson -Path $targetPath -Live $live -Merged $merged -Label 'opencode.json'
    Save-RuleRecord $incoming
    $own = [ordered]@{}
    $replacedRules = [ordered]@{}
    if ($live.json -and (Test-FirstMerge 'opencode.json')) {
        $configBefore = ConvertFrom-V1Config (ConvertFrom-JsonText $live.json)
        if ($configBefore.Contains('shell') -and $configBefore['shell'] -eq $merged['shell']) { $own['shell'] = $configBefore['shell'] }
        $replacedRules = Get-ReplacedRule $configBefore['permissions'] $merged['permissions']
    }
    Save-RepoRecord 'opencode.json' $incoming @('instructions') -LiveJson $live.json -EntryPaths 'mcp.servers', 'agents' -Removed $replacedRules -Own $own
}

# A step for each secret env value sync.ps1 left out of the repo (names in opencode.meta.json) that this PC has not set
# yet, as an environment variable, and for each secret config value it left out. Only names are printed, never values.
function Add-MissingSecretStep {
    $meta = Read-JsonFile (Join-Path $ClientTree 'opencode.meta.json')
    if (-not $meta) { return }
    # env.json may hold the value already; a broken one counts as empty (the merge step has reported it)
    try { $environment = Read-JsonFile (Join-Path $ConfigDir 'env.json') }
    catch { $environment = $null }
    foreach ($name in @($meta['secretEnvKeys'] | Where-Object { $_ })) {
        if (Test-EnvValueSet $name $environment) { continue }
        $ManualSteps.Add("set the user environment variable `"$name`"; sync.ps1 keeps secret values out of the repo")
    }
    $configPath = Join-Path $ConfigDir 'opencode.json'
    # A dry run wrote nothing: the config as the merge would leave it is not on disk, so the PC's present one is read.
    # one that does not parse counts as absent: the merge step has reported it
    try { $config = Read-JsonFile $configPath }
    catch { $config = $null }
    $repoConfig = Read-JsonFile (Join-Path $ClientTree 'opencode.json')
    foreach ($dottedPath in @($meta['secretConfigKeys'] | Where-Object { $_ })) {
        if (Test-ConfigPathSet $config $dottedPath (Get-SecretListFlag $meta $dottedPath) $repoConfig) { continue }
        $ManualSteps.Add("set `"$dottedPath`" in opencode.json (best as a {env:NAME} reference to a user environment variable); sync.ps1 keeps secret values out of the repo")
    }
}

# The github MCP server reads its token from this variable; only a PC that chose that server needs it.
function Add-McpTokenStep {
    if ('github' -notin $Selection.mcpIds) { return }
    if (-not (Test-EnvValueSet 'GITHUB_MCP_TOKEN')) {
        $ManualSteps.Add('to use the github MCP server set the user environment variable GITHUB_MCP_TOKEN (a GitHub token of yours), copy the whole mcp.servers.github entry of the global opencode.json into a project''s opencode.json and set "disabled" to false there ("disabled" alone does not switch it on); gh covers GitHub without it')
    }
}

# OpenCode has a temp folder of its own since task T7, and the measured step durations move with it: durations.jsonl
# is copied once from the folder it shared with Claude Code. Should the manifest name the shared folder again, this
# does nothing.
function Copy-SharedDuration {
    $ownTemp = Get-ClientTempDir $ClientManifest
    if ($ClientManifest['install']['tempName'] -eq $SharedTempName) { return }
    $source = Join-Path $env:TEMP "$SharedTempName\$DurationsFileName"
    $target = Join-Path $ownTemp $DurationsFileName
    if ((Test-Path -LiteralPath $target) -or -not (Test-Path -LiteralPath $source)) { return }
    if (-not $DryRun) {
        New-Item -ItemType Directory -Force $ownTemp | Out-Null
        Copy-Item -LiteralPath $source -Destination $target
    }
    Write-Change 'created' "$target (copied once from $source)"
}
