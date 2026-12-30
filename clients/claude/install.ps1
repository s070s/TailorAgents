# Claude Code steps of install.ps1 (dot-sourced per step by Invoke-ClientStep in installer/common.ps1): the
# settings.json merge (hooks, permissions, env, plugins) and the plugin installs. Reads the shared state that
# common.ps1 describes: $ConfigDir, $ClientTree, $ClientFiles, $Inventory, $Selection, $PcProfile, $ClientOptions.

# Plugin ids that belong to one PC or come with Claude Code: not listed, offered or installed (sync.ps1 and install.ps1).
$PluginIdsNotPortable = '@synced$|@inline$|@skills-dir$|@builtin$'
# Former "ask" rules: Claude Code shows them as dialogs even in Bypass permissions mode, so hooks/cc/pre-bash.js
# asks for these commands instead, outside Bypass only. A PC that still has them gets them removed.
$RetiredAskCommands = @('gh pr merge *', 'git branch --delete *', 'git branch -D *', 'git branch -d *', 'git push *',
    'mise use *', 'npm ci *', 'npm install *', 'rm *', 'Remove-Item *')
$RetiredAskRules = foreach ($command in $RetiredAskCommands) { "Bash($command)"; "PowerShell($command)" }
# Former deny rules that also blocked the safe forms (unstaging, reset --soft/--mixed); hooks/cc/pre-bash.js now
# blocks only the forms that discard changes, and a narrower "git reset --hard*" deny rule stays as a backstop.
$RetiredDenyRules = @('Bash(git reset *)', 'Bash(git reset:*)', 'Bash(git restore *)', 'Bash(git restore:*)',
    'PowerShell(git reset *)', 'PowerShell(git restore *)',
    'Bash(git clean *)', 'Bash(git clean:*)', 'PowerShell(git clean *)', 'Bash(git checkout --:*)')
# Former allow rules in the old ':*' spelling (one spelling of permission rules now: the ' *' one).
$RetiredAllowRules = @('Bash(fd:*)', 'Bash(gh pr checks:*)', 'Bash(gh pr view:*)', 'Bash(gh run list:*)', 'Bash(gh run view:*)',
    'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git status:*)', 'Bash(jq:*)', 'Bash(rg:*)', 'Bash(yq:*)')
# Former git stash deny rules: they also caught `git stash list` and `git stash show` in some forms; pre-bash.js now
# blocks every git stash except list and show.
$RetiredStashForms = @('git stash', 'git stash *', 'git stash -*', 'git stash:*', 'git stash apply *', 'git stash branch *',
    'git stash clear *', 'git stash drop *', 'git stash pop *', 'git stash push *', 'git stash save *')
$RetiredDenyRules += foreach ($form in $RetiredStashForms) { "Bash($form)"; "PowerShell($form)" }
# Former Read deny rules: without // they covered only the folder the session started in, and .env.* also refused the
# example files (.env.example and its like).
$RetiredReadNames = @(
    '.env.*', '.env', '.env.local', '.env.*.local', '.env.development', '.env.production', '.env.test',
    '.env.staging', '.env.dev', '.env.prod', '.env.qa', '.env.ci', '.env.stage', '.env.preview', '.envrc',
    'mise.local.toml', '*.pem', '*.key', '*.pfx', '*.p12', '*.ppk', '.git-credentials', '.credentials.json',
    'mcp-auth.json', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ecdsa_sk', 'id_ed25519', 'id_ed25519_sk')
$RetiredDenyRules += foreach ($name in $RetiredReadNames) { "Read(**/$name)" }
# Former env values: a 10-minute default command timeout and 50,000 chars of command output per call cost time and
# context; Claude Code's defaults (2 minutes, 30,000 chars) apply instead. Removed only while they hold these values.
$RetiredEnvValues = @{ BASH_DEFAULT_TIMEOUT_MS = '600000'; BASH_MAX_OUTPUT_LENGTH = '50000' }
# Former settings values: includeCoAuthoredBy is deprecated (attribution replaces it) and newer models ignore the
# top-level effortLevel (docs/CLIENT-FACTS.md). Removed only while they hold these values.
$RetiredSettingValues = @{ includeCoAuthoredBy = $false; effortLevel = 'high' }

# A plugin in plugins.json that the inventory lacks (sync can add one) is an optional item without a group.
function Add-ClientInventoryItem {
    $pluginsDocument = Read-JsonFile (Join-Path $ClientFiles 'plugins.json')
    if (-not $Inventory.Contains('plugins')) { $Inventory['plugins'] = @() }
    $knownPluginIds = @($Inventory['plugins'] | ForEach-Object { $_['id'] })
    foreach ($plugin in @($(if ($pluginsDocument) { $pluginsDocument['plugins'] }) | Where-Object { $_ -and $_['id'] -notin $knownPluginIds -and $_['id'] -notmatch $PluginIdsNotPortable })) {
        $item = [ordered]@{ id = $plugin['id']; tier = 'optional'; why = 'not in inventory.json yet'; fromPluginList = $true }
        # the source PC's disabled state; an entry of another scope than user says nothing about this install
        if ($plugin['scope'] -eq 'user' -and $plugin.Contains('enabled')) { $item['enabled'] = $plugin['enabled'] }
        $Inventory['plugins'] += , $item
    }
}

function Merge-ClientConfig {
    Install-Setting
}

# The Claude desktop app and the Claude Code CLI; both read this config dir (docs/CLIENT-FACTS.md). nativeFiles: what
# Claude Code's own installer puts down (its uninstall removes them; ~/.claude and ~/.claude.json stay).
function Get-ClientApp {
    return @(
        [ordered]@{ kind = 'desktop'; name = 'Claude desktop app'; package = 'Anthropic.Claude'; command = ''; processes = @('claude'); dataStays = $true }
        [ordered]@{ kind = 'cli'; name = 'Claude Code CLI'; package = 'Anthropic.ClaudeCode'; command = 'claude'; npm = '@anthropic-ai/claude-code'
            nativeFiles = @('~/.local/bin/claude.exe', '~/.local/share/claude'); processes = @('claude')
        }
    )
}

# The desktop app, then the CLI (-SkipApp: neither; -SkipCli: no CLI).
function Install-ClientApp {
    if ($ClientOptions.SkipApp) { return }
    Write-Output '--- Claude programs'
    foreach ($app in @(Get-ClientApp)) {
        if ($app['kind'] -eq 'cli' -and $ClientOptions.SkipCli) { continue }
        Install-AppPackage $app
    }
}

function Get-ClientConfigFile {
    return @('settings.json')
}

# uninstall.ps1: settings.json without the repo's part: its hook handlers (known by their path), and the env values,
# permission rules and settings it wrote while they still hold the repo's values. The PC's own keys and hooks stay;
# enabledPlugins and the marketplaces belong to the plugins (the toolkit part uninstalls those with `claude plugin`).
function Clear-ClientConfig {
    Write-Output '--- settings.json'
    $incomingPath = Join-Path $ClientTree 'settings.json'
    if (-not (Test-Path -LiteralPath $incomingPath)) { Write-Output 'absent in repo: settings.json'; return }
    $incoming = ConvertFrom-PortableNode (Read-JsonFile $incomingPath)
    foreach ($key in @('enabledPlugins', 'extraKnownMarketplaces', 'hooks')) { $incoming.Remove($key) }
    Add-PcSetting $incoming
    $record = Get-RepoRecord 'settings.json'
    if ($record) { $incoming = $record }
    # for Clear-RepoMarketplace, which runs after the record went with the set-up
    $before = Get-BeforeRecord 'settings.json'
    $script:OwnMarketplaceNames = @(if ($before -and $before['kept'] -is [System.Collections.IDictionary] -and $before['kept']['extraKnownMarketplaces'] -is [System.Collections.IDictionary]) { $before['kept']['extraKnownMarketplaces'].Keys })
    $withoutOwnHooks = {
        param($Document)
        if ($Document['hooks'] -isnot [System.Collections.IDictionary]) { return $Document }
        $hooks = Merge-Dictionary $Document['hooks'] ([ordered]@{})
        foreach ($eventName in @($hooks.Keys)) {
            $kept = Select-ForeignHookEntry $hooks[$eventName]
            if ($kept.Count -eq 0) { $hooks.Remove($eventName) } else { $hooks[$eventName] = $kept.ToArray() }
        }
        if ($hooks.Count -eq 0) { $Document.Remove('hooks') } else { $Document['hooks'] = $hooks }
        return $Document
    }
    $withoutRepoLeftover = {
        param($Document)
        $Document = & $withoutOwnHooks $Document
        # without a record, what earlier versions wrote is known from the retired lists only
        if (-not $record) { Clear-RetiredSetting $Document }
        return $Document
    }
    Clear-RepoJson -Path (Join-Path $ConfigDir 'settings.json') -Label 'settings.json' -Incoming $incoming -MapPaths @('env', 'permissions', 'modelSettings') -Prepare $withoutRepoLeftover
}

# uninstall.ps1, after the plugins went: a marketplace of the repo that no plugin left on this PC comes from goes, from
# Claude Code's own list and from settings.json extraKnownMarketplaces. One settings.json held before the first install
# stays, and so does every one when claude cannot say which plugins are left.
function Clear-RepoMarketplace {
    $repoSettings = Read-JsonFile (Join-Path $ClientFiles 'settings.json')
    $repoPlugins = Read-JsonFile (Join-Path $ClientFiles 'plugins.json')
    $repoNames = @(
        if ($repoSettings -and $repoSettings['extraKnownMarketplaces'] -is [System.Collections.IDictionary]) { $repoSettings['extraKnownMarketplaces'].Keys }
        if ($repoPlugins) { @($repoPlugins['marketplaces']) | Where-Object { $_ } | ForEach-Object { $_['name'] } }
    ) | Select-Object -Unique
    $live = Read-ConfigJson (Join-Path $ConfigDir 'settings.json') 'settings.json'
    if (-not $live) { return }
    $settings = $live.document
    $usedIds = @(if ($settings['enabledPlugins'] -is [System.Collections.IDictionary]) { $settings['enabledPlugins'].Keys })
    $listedMarketplaces = @()
    if (Get-Command claude -ErrorAction SilentlyContinue) {
        $usedIds += @(Invoke-ClaudeJsonSafe @('plugin', 'list', '--json') | ForEach-Object { $_['id'] })
        if ($ClaudeJsonFailed) {
            $Issues.Add('claude: `claude plugin list` failed, so which plugins are left is not known and the marketplaces of the repo stayed: remove one no plugin comes from with `claude plugin marketplace remove <name>`')
            return
        }
        $listedMarketplaces = @(Invoke-ClaudeJsonSafe @('plugin', 'marketplace', 'list', '--json') | ForEach-Object { $_['name'] })
    }
    $usedNames = @($usedIds | Where-Object { $_ } | ForEach-Object { Get-PluginMarketplace "$_" })
    $unused = @($repoNames | Where-Object { $_ -and $_ -notin $usedNames -and $_ -notin $OwnMarketplaceNames })
    foreach ($name in @($unused | Where-Object { $_ -in $listedMarketplaces })) {
        Invoke-RemovalCommand 'claude' @('plugin', 'marketplace', 'remove', $name) "claude plugin marketplace remove $name"
    }
    # read again: claude may have rewritten the file
    $live = Read-ConfigJson (Join-Path $ConfigDir 'settings.json') 'settings.json'
    if (-not $live -or $live.document['extraKnownMarketplaces'] -isnot [System.Collections.IDictionary]) { return }
    $marketplaces = $live.document['extraKnownMarketplaces']
    foreach ($name in @($unused | Where-Object { $marketplaces.Contains($_) })) { $marketplaces.Remove($name) }
    if ($marketplaces.Count -eq 0) { $live.document.Remove('extraKnownMarketplaces') }
    Save-ReducedJson -Path (Join-Path $ConfigDir 'settings.json') -Live $live -Document $live.document -Label 'settings.json'
}

# What the retired lists take from a config that never held the set-up: its list items go into $Dropped (by dotted path),
# its env values and settings into $Removed.
function Get-RetiredOwnValue($Settings, $Written, $Dropped, $Removed) {
    if ($Settings['permissions'] -is [System.Collections.IDictionary]) {
        foreach ($pair in @(@('allow', $RetiredAllowRules), @('ask', $RetiredAskRules), @('deny', $RetiredDenyRules))) {
            $listName, $retiredRules = $pair
            $repoRules = if ($Written['permissions'] -is [System.Collections.IDictionary]) { @($Written['permissions'][$listName]) } else { @() }
            $items = @(@($Settings['permissions'][$listName]) | Where-Object { $_ -in $retiredRules -and $_ -notin $repoRules })
            if ($items.Count -gt 0) { $Dropped["permissions.$listName"] = $items }
        }
    }
    foreach ($name in @($RetiredEnvValues.Keys)) {
        if ($Settings['env'] -is [System.Collections.IDictionary] -and "$($Settings['env'][$name])" -eq $RetiredEnvValues[$name]) { $Removed["env.$name"] = $RetiredEnvValues[$name] }
    }
    foreach ($name in @($RetiredSettingValues.Keys)) {
        if ($Settings.Contains($name) -and $Settings[$name] -eq $RetiredSettingValues[$name]) { $Removed[$name] = "$($RetiredSettingValues[$name])" }
    }
}

# The former rules, env values and settings out of a parsed settings.json, each only while it holds what was written.
function Clear-RetiredSetting($Settings) {
    if ($Settings['env'] -is [System.Collections.IDictionary]) {
        $Settings['env'] = Select-CurrentEnvValue (Merge-Dictionary $Settings['env'] ([ordered]@{}))
        if ($Settings['env'].Count -eq 0) { $Settings.Remove('env') }
    }
    if ($Settings['permissions'] -is [System.Collections.IDictionary]) {
        $permissions = Merge-Dictionary $Settings['permissions'] ([ordered]@{})
        foreach ($pair in @(@('allow', $RetiredAllowRules), @('ask', $RetiredAskRules), @('deny', $RetiredDenyRules))) {
            $listName, $retiredRules = $pair
            if (-not $permissions.Contains($listName)) { continue }
            $kept = @(@($permissions[$listName]) | Where-Object { $_ -notin $retiredRules })
            if ($kept.Count -eq 0) { $permissions.Remove($listName) } else { $permissions[$listName] = $kept }
        }
        if ($permissions.Count -eq 0) { $Settings.Remove('permissions') } else { $Settings['permissions'] = $permissions }
    }
    Clear-RetiredSettingValue $Settings
}

function Clear-RetiredSettingValue($Settings) {
    foreach ($name in @($RetiredSettingValues.Keys)) {
        $retired = $RetiredSettingValues[$name]
        if ($Settings.Contains($name) -and $Settings[$name] -is $retired.GetType() -and $Settings[$name] -eq $retired) { $Settings.Remove($name) }
    }
}

function Complete-ClientInstall {
    if (-not $ClientOptions.SkipPlugins) { Install-Plugin }
    if (Test-ClientChanged) { $ManualSteps.Add('quit Claude Desktop completely (tray icon -> Quit) and close every Claude Code terminal, then relaunch, so PATH, env and hooks reload') }
    $ManualSteps.Add('sign in: `claude` then `/login` (skip this when you are signed in already)')
}

function Test-OwnHookHandler($Handler) {
    if ($Handler -isnot [System.Collections.IDictionary] -or -not $Handler.Contains('command')) { return $false }
    return Test-OwnHookCommand "$($Handler['command'])"
}

function Test-OwnHookEntry($Entry) {
    if ($Entry -isnot [System.Collections.IDictionary] -or -not $Entry.Contains('hooks')) { return $false }
    return @(@($Entry['hooks']) | Where-Object { Test-OwnHookHandler $_ }).Count -gt 0
}

# The hook entries without the repo's own handlers: an entry that also holds the PC's own handlers keeps those, and
# an entry left with no handler goes.
function Select-ForeignHookEntry($Entries) {
    $kept = [System.Collections.Generic.List[object]]::new()
    foreach ($entry in @($Entries)) {
        if ($null -eq $entry) { continue }
        if (-not (Test-OwnHookEntry $entry)) { $kept.Add($entry); continue }
        $handlers = @(@($entry['hooks']) | Where-Object { -not (Test-OwnHookHandler $_) })
        if ($handlers.Count -eq 0) { continue }
        $copy = Merge-Dictionary $entry ([ordered]@{})
        $copy['hooks'] = $handlers
        $kept.Add($copy)
    }
    return , $kept
}

function Select-KeptAskRule($Rules) {
    $kept = [System.Collections.Generic.List[object]]::new()
    foreach ($rule in @($Rules)) { if ($rule -notin $RetiredAskRules) { $kept.Add($rule) } }
    # a note, not a manual step: the PC may keep the rule on purpose, and a step would repeat after every install
    foreach ($rule in $kept) { Write-Information "note: settings.json permissions.ask still has `"$rule`" (not from this repo): ask rules show a dialog even in Bypass permissions mode; remove it if that is unwanted" -InformationAction Continue }
    return , $kept
}

function Select-CurrentEnvValue($Environment) {
    foreach ($name in @($RetiredEnvValues.Keys)) {
        if ($Environment.Contains($name) -and "$($Environment[$name])" -eq $RetiredEnvValues[$name]) { $Environment.Remove($name) }
    }
    return $Environment
}

# The PC's own plugins stay; an inventory plugin left out of this PC's choice goes, even if an earlier run added it. One
# that only plugins.json names (the PC's own, synced) goes only when the last choice named it and this one does not.
function Select-ChosenPlugin($EnabledPlugins) {
    $previousNames = @(Get-SelectionName $previousSelection)
    foreach ($plugin in @($Inventory['plugins'])) {
        $pluginId = $plugin['id']
        if (-not $EnabledPlugins.Contains($pluginId) -or $pluginId -in $Selection.pluginIds) { continue }
        if ($plugin.Contains('fromPluginList') -and (Get-PluginName $pluginId) -notin $previousNames) { continue }
        $EnabledPlugins.Remove($pluginId)
        Write-Information "switched off: $pluginId in settings.json enabledPlugins (this PC's choice leaves it out)" -InformationAction Continue
    }
    return $EnabledPlugins
}

# The repo's own hook handlers replace earlier copies of themselves, also in events the repo no longer defines (they
# would run a retired or moved hook file); every other handler stays, also one that shares an entry with a repo one.
function Merge-HookSetting($Existing, $Incoming) {
    $hooks = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($eventName in @($hooks.Keys | Where-Object { -not $Incoming.Contains($_) })) {
        $entries = @($hooks[$eventName])
        if (@($entries | Where-Object { Test-OwnHookEntry $_ }).Count -eq 0) { continue }
        $kept = Select-ForeignHookEntry $entries
        if ($kept.Count -eq 0) { $hooks.Remove($eventName) } else { $hooks[$eventName] = $kept }
    }
    foreach ($eventName in @($Incoming.Keys)) {
        $kept = Select-ForeignHookEntry $(if ($hooks.Contains($eventName)) { $hooks[$eventName] })
        $hooks[$eventName] = Add-NewHookHandler $kept $Incoming[$eventName]
    }
    return $hooks
}

# An entry's matcher and other keys, its handlers left out, as JSON.
function Get-HookEntryKey($Entry) {
    if ($Entry -isnot [System.Collections.IDictionary]) { return $Entry | ConvertTo-Json -Depth 50 -Compress }
    $rest = Merge-Dictionary $Entry ([ordered]@{})
    $rest.Remove('hooks')
    return $rest | ConvertTo-Json -Depth 50 -Compress
}

# The kept entries, then each repo entry with only the handlers that a kept entry of the same matcher lacks (compared
# as JSON): the repo copy can hold this PC's own entry, or the part of it without a token (sync.ps1), and a re-install
# on this PC must not double it.
function Add-NewHookHandler($Kept, $Incoming) {
    $merged = [System.Collections.Generic.List[object]]::new()
    foreach ($entry in @($Kept)) { $merged.Add($entry) }
    foreach ($entry in @($Incoming | Where-Object { $null -ne $_ })) {
        $entryKey = Get-HookEntryKey $entry
        $present = @(foreach ($keptEntry in @($Kept)) {
                if ((Get-HookEntryKey $keptEntry) -cne $entryKey) { continue }
                if ($keptEntry -isnot [System.Collections.IDictionary]) { $entryKey; continue }
                foreach ($handler in @($keptEntry['hooks'])) { $handler | ConvertTo-Json -Depth 50 -Compress }
            })
        if ($entry -isnot [System.Collections.IDictionary]) {
            if ($entryKey -cnotin $present) { $merged.Add($entry) }
            continue
        }
        $handlers = @(@($entry['hooks']) | Where-Object { ($_ | ConvertTo-Json -Depth 50 -Compress) -cnotin $present })
        if ($handlers.Count -eq 0) { continue }
        $copy = Merge-Dictionary $entry ([ordered]@{})
        $copy['hooks'] = $handlers
        $merged.Add($copy)
    }
    return , $merged
}

# Existing keys stay; the repo wins per key it defines, inside objects too (Merge-NestedSetting); permission lists are
# unioned; hooks as Merge-HookSetting says; retired values go.
function Merge-Setting($Existing, $Incoming) {
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($key in @($Incoming.Keys)) {
        $existingValue = if ($merged.Contains($key)) { $merged[$key] } else { $null }
        switch ($key) {
            'env' { $merged[$key] = Select-CurrentEnvValue (Merge-Dictionary $existingValue $Incoming[$key]) }
            'enabledPlugins' { $merged[$key] = Select-ChosenPlugin (Merge-Dictionary $existingValue $Incoming[$key]) }
            'permissions' {
                $permissions = Merge-Dictionary $existingValue $Incoming[$key]
                foreach ($listName in @('allow', 'ask', 'deny')) {
                    if ($Incoming[$key].Contains($listName)) { $permissions[$listName] = Merge-UniqueList $(if ($existingValue) { $existingValue[$listName] }) $Incoming[$key][$listName] }
                }
                if ($permissions.Contains('allow')) {
                    $permissions['allow'] = @(@($permissions['allow']) | Where-Object { $_ -notin $RetiredAllowRules })
                }
                if ($permissions.Contains('deny')) {
                    $permissions['deny'] = @(@($permissions['deny']) | Where-Object { $_ -notin $RetiredDenyRules })
                }
                if ($permissions.Contains('ask')) {
                    $keptAskRules = Select-KeptAskRule $permissions['ask']
                    if ($keptAskRules.Count -eq 0) { $permissions.Remove('ask') } else { $permissions['ask'] = $keptAskRules }
                }
                $merged[$key] = $permissions
            }
            'hooks' { $merged[$key] = Merge-HookSetting $existingValue $Incoming[$key] }
            default { $merged[$key] = Merge-NestedSetting $existingValue $Incoming[$key] }
        }
    }
    # after the loop: the plugins the merge keeps decide, so a marketplace of a plugin it just dropped goes in this run
    if ($Incoming.Contains('extraKnownMarketplaces')) {
        $merged['extraKnownMarketplaces'] = Select-UsedMarketplace -Marketplaces $merged['extraKnownMarketplaces'] -Incoming $Incoming['extraKnownMarketplaces'] -ExistingSettings $merged
    }
    Clear-RetiredSettingValue $merged
    return $merged
}

# Objects merge key by key, at every depth (the PC's own marketplaces, model settings and attribution keys stay); the
# repo wins every other value it defines. The comma keeps a list a list.
function Merge-NestedSetting($Existing, $Incoming) {
    if ($Incoming -isnot [System.Collections.IDictionary]) { return , $Incoming }
    # an Existing that is no object counts as empty
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    foreach ($key in @($Incoming.Keys)) {
        $merged[$key] = Merge-NestedSetting $(if ($merged.Contains($key)) { $merged[$key] }) $Incoming[$key]
    }
    return $merged
}

# The marketplace of a plugin id <name>@<marketplace>.
function Get-PluginMarketplace([string]$PluginId) {
    $at = $PluginId.LastIndexOf('@')
    if ($at -lt 0) { return '' }
    return $PluginId.Substring($at + 1)
}

# The marketplaces this PC uses: those of the chosen plugins and of the plugins its settings.json already names.
function Get-UsedMarketplace($ExistingSettings) {
    $pluginIds = @($Selection.pluginIds)
    if ($ExistingSettings -is [System.Collections.IDictionary] -and $ExistingSettings['enabledPlugins'] -is [System.Collections.IDictionary]) {
        $pluginIds += @($ExistingSettings['enabledPlugins'].Keys)
    }
    return @($pluginIds | ForEach-Object { Get-PluginMarketplace "$_" } | Where-Object { $_ } | Select-Object -Unique)
}

# A marketplace the repo defines stays only while a plugin of this PC comes from it (plugins.json can name one that
# only a plugin nobody chose needs); the PC's own marketplaces stay.
function Select-UsedMarketplace($Marketplaces, $Incoming, $ExistingSettings) {
    $used = Get-UsedMarketplace $ExistingSettings
    foreach ($name in @($Incoming.Keys)) {
        if ($name -notin $used) { $Marketplaces.Remove($name) }
    }
    return $Marketplaces
}

# This PC's values (sync.ps1 strips them again) and only the chosen plugins: an enabledPlugins entry for a plugin that
# is not installed makes Claude Code offer to install it.
function Add-PcSetting($Settings) {
    if (-not $Settings.Contains('env')) { $Settings['env'] = [ordered]@{} }
    $Settings['env']['CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS'] = "$($PcProfile.maxSubagents)"
    if ($PcProfile.gitBash) { $Settings['env']['CLAUDE_CODE_GIT_BASH_PATH'] = $PcProfile.gitBash }
    if (-not $Settings.Contains('enabledPlugins')) { return }
    foreach ($pluginId in @($Settings['enabledPlugins'].Keys)) {
        if ($pluginId -notin $Selection.pluginIds) { $Settings['enabledPlugins'].Remove($pluginId) }
    }
}

# The workflow setting guard_failure (the user file only): go-on takes onFailure out of the repo's PreToolUse hooks, so a
# guard that cannot run lets the call through. Without the setting, or with a file that cannot be read, they refuse it.
function Test-GuardFailureGoOn {
    try { $settings = Read-JsonFile (Join-Path $ConfigDir 'workflow.json') }
    catch { return $false }
    return $settings -is [System.Collections.IDictionary] -and "$($settings['guard_failure'])" -ceq 'go-on'
}

function Clear-GuardRefusal($Settings) {
    foreach ($entry in @($Settings['hooks']['PreToolUse'])) {
        foreach ($handler in @($entry['hooks'])) { $handler.Remove('onFailure') }
    }
}

function Install-Setting {
    Write-Output '--- settings.json'
    $incomingPath = Join-Path $ClientTree 'settings.json'
    if (-not (Test-Path -LiteralPath $incomingPath)) { Write-Output 'absent in repo: settings.json'; return }
    $incoming = ConvertFrom-PortableNode (Read-JsonFile $incomingPath) -BashCommand
    Add-PcSetting $incoming
    if (Test-GuardFailureGoOn) { Clear-GuardRefusal $incoming }
    $targetPath = Join-Path $ConfigDir 'settings.json'
    $live = Read-LiveJson $targetPath 'settings.json'
    if (-not $live) { return }
    Add-MissingSecretStep -Incoming $incoming -Live $live.document
    Clear-DroppedSetting $live.document $incoming
    $merged = Merge-Setting $live.document $incoming
    Save-MergedJson -Path $targetPath -Live $live -Merged $merged -Label 'settings.json'
    # hooks are known by their path, and the plugins are the toolkit part's: neither goes by the record
    $written = Merge-Dictionary $incoming ([ordered]@{})
    foreach ($key in @('enabledPlugins', 'extraKnownMarketplaces', 'hooks')) { $written.Remove($key) }
    $dropped = [ordered]@{}
    $removed = [ordered]@{}
    $own = [ordered]@{}
    if ($live.json -and (Test-FirstMerge 'settings.json')) {
        $settingsBefore = ConvertFrom-JsonText $live.json
        Get-RetiredOwnValue $settingsBefore $written $dropped $removed
        # the names alone: an address may hold a token
        $marketplaces = [ordered]@{}
        if ($settingsBefore['extraKnownMarketplaces'] -is [System.Collections.IDictionary]) { foreach ($name in @($settingsBefore['extraKnownMarketplaces'].Keys)) { $marketplaces[$name] = $true } }
        if ($marketplaces.Count -gt 0) { $own['extraKnownMarketplaces'] = $marketplaces }
    }
    Save-RepoRecord 'settings.json' $written @('permissions.allow', 'permissions.ask', 'permissions.deny') -LiveJson $live.json -Dropped $dropped -Removed $removed -Own $own
}

# Settings and allow rules an earlier install wrote and the repo has since dropped (Clear-DroppedRepoValue).
function Clear-DroppedSetting($Live, $Incoming) {
    $meta = Read-JsonFile (Join-Path $ClientTree 'settings.meta.json')
    $secretPaths = @(if ($meta) {
            @($meta['secretSettingKeys'])
            @($meta['secretEnvKeys'] | ForEach-Object { if ($_) { "env.$_" } })
        })
    Clear-DroppedRepoValue $Live 'settings.json' $Incoming @{
        mapPaths  = @('env', 'permissions', 'modelSettings')
        listPaths = @('permissions.allow', 'permissions.ask', 'permissions.deny')
        warnPaths = @('permissions.ask', 'permissions.deny')
        keptPaths = $secretPaths
    }
}

# The items of a list as JSON; of a hook list, its handlers that are not the repo's own.
function Get-ComparedListItem($List, [bool]$IsHookList) {
    $items = @($List | Where-Object { $null -ne $_ })
    if ($IsHookList) {
        $items = @($items | ForEach-Object { $_['hooks'] } | Where-Object { $null -ne $_ -and -not (Test-OwnHookHandler $_) })
    }
    return @($items | ForEach-Object { ConvertTo-Json -InputObject $_ -Depth 50 -Compress })
}

# True when a dotted path (statusLine.command, hooks.Stop.0.hooks.0.command) names a value this PC has. A list index
# is the source PC's and says nothing here: the value counts as set when the PC's list holds an item the repo's lacks.
function Test-SettingPathSet($Settings, $Incoming, [string]$DottedPath) {
    $node = $Settings
    $repoNode = $Incoming
    $parts = @($DottedPath -split '\.')
    foreach ($part in $parts) {
        if ($node -is [System.Collections.IList]) {
            $repoItems = Get-ComparedListItem $repoNode ($parts[0] -eq 'hooks')
            return @(Get-ComparedListItem $node ($parts[0] -eq 'hooks') | Where-Object { $_ -cnotin $repoItems }).Count -gt 0
        }
        if ($node -isnot [System.Collections.IDictionary] -or -not $node.Contains($part)) { return $false }
        $node = $node[$part]
        $repoNode = if ($repoNode -is [System.Collections.IDictionary] -and $repoNode.Contains($part)) { $repoNode[$part] }
    }
    return $null -ne $node -and "$node" -ne ''
}

# A step for each secret value sync.ps1 left out of the repo that this PC has not set yet: env values (settings.json
# env, or an environment variable) and other values (dotted paths in settings.meta.json secretSettingKeys). The PC's
# own values stay, as the merge keeps keys the repo copy lacks; an object the repo copy holds without the value this
# PC lacks (statusLine without its command) is not installed. Only names are printed, never values.
function Add-MissingSecretStep($Incoming, $Live) {
    $meta = Read-JsonFile (Join-Path $ClientTree 'settings.meta.json')
    if (-not $meta) { return }
    $environment = if ($Live -is [System.Collections.IDictionary] -and $Live.Contains('env')) { $Live['env'] } else { $null }
    foreach ($name in @($meta['secretEnvKeys'] | Where-Object { $_ })) {
        if (Test-EnvValueSet $name $environment) { continue }
        $ManualSteps.Add("set the env value `"$name`" as a user environment variable (or in settings.json env, where it is stored in plain text); sync.ps1 keeps secret values out of the repo")
    }
    foreach ($dottedPath in @($(if ($meta.Contains('secretSettingKeys')) { $meta['secretSettingKeys'] }) | Where-Object { $_ })) {
        if (Test-SettingPathSet $Live $Incoming $dottedPath) { continue }
        Clear-IncompleteSetting $Incoming $dottedPath
        $ManualSteps.Add("set `"$dottedPath`" in settings.json on this PC (best with the secret in a user environment variable it names); sync.ps1 keeps secret values out of the repo")
    }
}

# The object the repo copy holds without a secret value: a top-level one (statusLine without its command), or the named
# entry below a top-level key (extraKnownMarketplaces.<name> without its source url). A token inside a list item took
# the whole item out of the repo copy already (sync.ps1).
function Clear-IncompleteSetting($Incoming, [string]$DottedPath) {
    $parts = @($DottedPath -split '\.')
    if ($parts.Count -lt 2 -or @($parts -match '^\d+$').Count -gt 0) { return }
    if ($parts.Count -eq 2) { $Incoming.Remove($parts[0]); return }
    if ($Incoming[$parts[0]] -is [System.Collections.IDictionary]) { $Incoming[$parts[0]].Remove($parts[1]) }
}

# The marketplaces sync.ps1 left out of plugins.json because their address holds a token (settings.meta.json
# secretPluginKeys: marketplaces.<name>.url).
function Get-PrivateMarketplaceName {
    $meta = Read-JsonFile (Join-Path $ClientTree 'settings.meta.json')
    if (-not $meta -or -not $meta.Contains('secretPluginKeys')) { return @() }
    $pattern = '^marketplaces\.(.+)\.[^.]+$'
    $names = foreach ($path in @($meta['secretPluginKeys'])) { if ($path -match $pattern) { $Matches[1] } }
    return @($names | Select-Object -Unique)
}

function Install-Plugin {
    Write-Output '--- plugins'
    if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { $UnappliedRepoFiles.Add('plugins.json'); $ManualSteps.Add('install Claude Code, sign in (`claude`, then `/login`), then run install.ps1 -Clients claude again for the plugins'); return }
    $pluginsDocument = ConvertFrom-PortableNode (Read-JsonFile (Join-Path $ClientTree 'plugins.json'))
    $wanted = if ($pluginsDocument) { $pluginsDocument } else { [ordered]@{ marketplaces = @(); plugins = @() } }
    # a claude that prints no JSON (old or broken) leaves nothing to compare the repo's plugins with
    try {
        $marketplaceList = @(Invoke-ClaudeJson @('plugin', 'marketplace', 'list', '--json') -Required)
        # the inventory step already listed them (installer/apps.ps1); ask claude only when it did not
        $installedPlugins = if ($null -ne $script:InstalledPluginList) { $script:InstalledPluginList } else { Invoke-ClaudeJson @('plugin', 'list', '--json') -Required }
    }
    catch {
        $UnappliedRepoFiles.Add('plugins.json')
        $Issues.Add("plugins not installed: $($_.Exception.Message); update Claude Code, then run install.ps1 -Clients claude again")
        return
    }
    $presentMarketplaces = @($marketplaceList | ForEach-Object { $_['name'] })
    # only the marketplaces a chosen plugin comes from
    $chosenMarketplaces = Get-UsedMarketplace $null
    # a marketplace whose address holds a token is added by hand, and its plugins wait for that
    $privateMarketplaces = @(Get-PrivateMarketplaceName | Where-Object { $_ -in $chosenMarketplaces -and $_ -notin $presentMarketplaces })
    foreach ($name in $privateMarketplaces) { $ManualSteps.Add("add marketplace $name by hand (its address holds a token, which sync.ps1 keeps out of the repo), then run install.ps1 -Clients claude again for its plugins") }
    foreach ($marketplace in @($wanted['marketplaces'])) {
        if ($marketplace['name'] -in $presentMarketplaces -or $marketplace['name'] -notin $chosenMarketplaces) { continue }
        $location = switch ($marketplace['source']) { 'github' { $marketplace['repo'] } 'git' { $marketplace['url'] } 'url' { $marketplace['url'] } default { $null } }
        if (-not $location) { $ManualSteps.Add("add marketplace $($marketplace['name']) by hand (source $($marketplace['source']) is not portable)"); continue }
        if ($marketplace.Contains('ref') -and $marketplace['ref']) { $location = "$location#$($marketplace['ref'])" }
        Invoke-PluginCommand @('plugin', 'marketplace', 'add', $location) "marketplace add $($marketplace['name'])"
    }
    $present = @{}
    foreach ($plugin in @($installedPlugins)) { if ($plugin['scope'] -eq 'user') { $present[$plugin['id']] = [bool]$plugin['enabled'] } }
    $newNames = [System.Collections.Generic.List[string]]::new()
    # what this PC really has, for Save-PluginRecord
    $installedIds = [System.Collections.Generic.List[string]]::new([string[]]@($present.Keys))
    # the inventory decides what is wanted and which stay disabled (Add-ClientInventoryItem adds those of plugins.json)
    $inventoryPlugins = @{}
    foreach ($plugin in @($Inventory['plugins'])) { $inventoryPlugins[$plugin['id']] = $plugin }
    foreach ($id in $Selection.pluginIds) {
        if ($id -match $PluginIdsNotPortable -or (Get-PluginMarketplace $id) -in $privateMarketplaces) { continue }
        $entry = $inventoryPlugins[$id]
        $keepEnabled = -not ($entry.Contains('enabled') -and -not $entry['enabled'])
        if (-not $present.ContainsKey($id)) {
            $issueCountBefore = $Issues.Count
            Invoke-PluginCommand @('plugin', 'install', $id, '--scope', 'user', '--json') "install $id"
            if ($Issues.Count -eq $issueCountBefore) { $installedIds.Add($id); $newNames.Add((Get-PluginName $id)) }
            $present[$id] = $true
        }
        if (-not $keepEnabled -and $present[$id]) { Invoke-PluginCommand @('plugin', 'disable', $id, '--scope', 'user', '--json') "disable $id at user scope" }
    }
    if (-not $DryRun) {
        Save-PluginRecord $installedIds
        if ($newNames.Count -gt 0) { Add-InstalledRecord $newNames }
    }
}

function Invoke-PluginCommand([string[]]$Arguments, [string]$Label) {
    if ($DryRun) { Write-Output "dry-run: claude $($Arguments -join ' ')"; return }
    Assert-NotTestInstall 'the plugin step'
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & claude @Arguments 2>&1
    if ($LASTEXITCODE -eq 0) { Write-Output "done: $Label"; return }
    $text = ($output -join ' ')
    if ($text -match 'already_in_goal_state|already installed|already enabled|already disabled') { Write-Output "done: $Label (already)"; return }
    $UnappliedRepoFiles.Add('plugins.json')
    $Issues.Add("$Label failed: $($text.Substring(0, [Math]::Min(200, $text.Length)))")
}
