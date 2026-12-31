# OpenAI Codex CLI steps of install.ps1 (dot-sourced per step by Invoke-ClientStep in installer/common.ps1): the Codex
# CLI check, the managed block of config.toml (tools/toml-merge.mjs), the guard hook group in hooks.json, the managed
# block of AGENTS.md (the global rules with this PC's machine rules inline, since Codex reads no other rules file) and
# the trust, sign-in and secret reminders. auth.json (the sign-in), sessions and the PC's own keys, hooks, rules files
# and AGENTS.md text stay. Skills go to ~/.agents/skills through the manifest's roots. Reads the shared state that
# common.ps1 describes: $ConfigDir, $ClientTree, $Inventory, $Selection, $PcProfile, $ClientOptions, $StagingDir.

$CodexPackageId = 'OpenAI.Codex'
# the program's name in winget's package folder (the build target), and the command name it is linked to
$CodexBuildNamePattern = '^codex-(x86_64|aarch64)-pc-windows-msvc\.exe$'
$CodexCommandFile = 'codex.exe'
$CodexPackageDescriptionFile = 'codex-package.json'
$ConfigTemplateName = 'config.toml'
$HookTemplateName = 'codex-hooks.json'
$HookFileName = 'hooks.json'
$InstructionFileName = 'AGENTS.md'
# Codex reads AGENTS.override.md instead of AGENTS.md when both exist.
$OverrideFileName = 'AGENTS.override.md'
# The handler command that marks this repo's group in each hooks.json event.
$AdapterName = 'codex-adapter.mjs'
$TempToken = '<TEMP>'
$TempBashToken = '<TEMPB>'
$InstructionStartMarker = '<!-- >>> tailor-agents: written by install.ps1 (TailorAgents), which rewrites everything up to the end marker; keep your own text outside it -->'
$InstructionEndMarker = '<!-- <<< tailor-agents -->'
# The start of each marker line: a marker line with other wording still counts, so a hand-edited marker is not
# taken for missing markers (which would put a second block above it).
$InstructionStartPrefix = '<!-- >>> tailor-agents'
$InstructionEndPrefix = '<!-- <<< tailor-agents'
# The start marker line of a written block ends with the hash of the block's text, so uninstall.ps1 tells an edit of this
# PC from a rule the repo changed since. A short hash is enough for that.
$InstructionHashLength = 16
$InstructionHashPattern = ' \(sha256 ([0-9A-F]+)\) -->'
# The marker name before the repo was renamed from OptimizeAgentsForPc (2026-12-20): such a block counts as the managed
# one and is rewritten with the current markers.
$FormerInstructionMarker = '(?<=<!-- (?:>>>|<<<) )optimize-agents(?=[\s:(]|-->)'

# The Codex app (the ChatGPT desktop app, which shares this config dir with the CLI, docs/CLIENT-FACTS.md) first, then
# the CLI (-SkipApp: neither; -SkipCli: no CLI).
function Install-ClientApp {
    if ($ClientOptions.SkipApp) { return }
    $desktop = @(Get-ClientApp | Where-Object { $_['kind'] -eq 'desktop' })[0]
    Write-Output "--- $($desktop['name'])"
    Install-AppPackage $desktop
    if (-not $ClientOptions.SkipCli) { Install-CodexApp }
}

function Get-ClientApp {
    return @(
        [ordered]@{ kind = 'desktop'; name = 'Codex app (ChatGPT)'; package = 'OpenAI.ChatGPT'; command = ''; processes = @('ChatGPT', 'Codex') }
        [ordered]@{ kind = 'cli'; name = 'Codex CLI'; package = $CodexPackageId; command = 'codex'; npm = '@openai/codex'
            processes = @('codex', 'codex-x86_64-pc-windows-msvc', 'codex-aarch64-pc-windows-msvc')
        }
    )
}

function Get-ClientConfigFile {
    return @($ConfigTemplateName, $HookFileName)
}

# uninstall.ps1: the codex.exe hard link Sync-CodexCommand made beside winget's program goes before the program, so no
# `codex` is left pointing at it. After a winget upgrade it is a file of its own (the old build) and goes too.
function Clear-ClientAppLink {
    $program = Get-CodexWingetProgram
    if (-not $program) { return }
    $link = Get-Item -LiteralPath (Join-Path $program.DirectoryName $CodexCommandFile) -ErrorAction SilentlyContinue
    if (-not $link -or $link.PSIsContainer -or $link.FullName -ieq $program.FullName) { return }
    if (-not $DryRun) { Remove-Item -LiteralPath $link.FullName -Force }
    $RemovedFiles.Add($link.FullName)
    Write-Change 'removed' $link.FullName
}

# uninstall.ps1: config.toml's managed block, the guard hook group of hooks.json and the managed block of AGENTS.md go;
# the PC's own tables, hooks and text stay.
function Clear-ClientConfig {
    Add-SharedPluginRemovalStep 'codex' 'remove them with codex''s own plugin commands'
    $issuesBefore = $Issues.Count
    $oldCopiesBefore = $script:OldCopyIssueCount
    Clear-CodexConfig
    # a config that could not be cleaned keeps its set-up, so its guard hooks and rules stay too (an old copy the bin did
    # not take says nothing about it)
    if ($Issues.Count - $issuesBefore -gt $script:OldCopyIssueCount - $oldCopiesBefore) { return }
    Clear-CodexHook
    Clear-CodexInstruction
}

# Writes a text that keeps what it held of the PC's (the old copy goes to the Recycle Bin first); an empty one: the
# file goes.
function Save-ReducedText([string]$Path, [string]$Text, [string]$Label) {
    if ($Text.Trim() -eq '' -or $Text -eq [string][char]0xFEFF) { Move-PathToBin @($Path) $ConfigDir $Label; return }
    Save-OldCopy $Path
    if (-not $DryRun) { Write-RawFile $Path ([Text.UTF8Encoding]::new($false).GetBytes($Text)) }
    $TouchedConfigFiles.Add($Path)
    Write-Change 'reduced' $Label
}

function Clear-CodexConfig {
    Write-Output '--- config.toml'
    $targetPath = Join-Path $ConfigDir $ConfigTemplateName
    if (-not (Test-Path -LiteralPath $targetPath)) { return }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { $Issues.Add('config.toml: node is not on PATH, so its managed block stayed'); return }
    $arguments = @('remove', $targetPath)
    # the rendered block as install.ps1 merged it, so a repo value this PC changed is told apart and kept
    $template = Read-TreeText $ConfigTemplateName
    if ($null -ne $template) {
        $blockPath = Join-Path $StagingDir 'codex-config-block.toml'
        Write-Utf8LfFile $blockPath (Expand-CodexPathToken $template)
        $arguments += $blockPath
    }
    if ($RemoveChangedValues) { $arguments += '--remove-changed' }
    # -KeepMcpServers: the repo's server tables stay as the PC's own
    if ($KeepMcpServers) { $arguments += @('--keep', 'mcp_servers') }
    $merge = Invoke-TomlMerge $arguments
    if ($merge.failure) { $Issues.Add("config.toml: $($merge.failure)"); return }
    $result = $merge.result
    foreach ($note in @($result['notes'])) { if ($note) { Write-Output "note: $note" } }
    foreach ($kept in @($result['kept'])) { if ($kept) { $ChangedItems.Add("$ConfigTemplateName`: $kept") } }
    switch ($result['state']) {
        'refused' { $Issues.Add((@($result['notes']) -join '; ')) }
        'unchanged' { Write-Output "unchanged: $ConfigTemplateName" }
        default { Save-ReducedText -Path $targetPath -Text $result['text'] -Label $ConfigTemplateName }
    }
}

# The repo's handler leaves each hooks.json group that holds it; a group with only it goes. Codex keys its trust by a
# group's position, so the PC's own groups that move up need a new /hooks approval.
function Clear-CodexHook {
    Write-Output "--- $HookFileName"
    $moved = [System.Collections.Generic.List[string]]::new()
    $withoutAdapter = {
        param($Document)
        if ($Document['hooks'] -isnot [System.Collections.IDictionary]) { return $Document }
        $events = Merge-Dictionary $Document['hooks'] ([ordered]@{})
        foreach ($eventName in @($events.Keys)) {
            $groups = [System.Collections.Generic.List[object]]::new()
            $removedBefore = $false
            foreach ($group in @($events[$eventName] | Where-Object { $null -ne $_ })) {
                if (-not (Test-AdapterGroup $group)) {
                    if ($removedBefore) { $moved.Add($eventName) }
                    $groups.Add($group)
                    continue
                }
                $others = @(@($group['hooks']) | Where-Object { -not ($_ -is [System.Collections.IDictionary] -and "$($_['command'])".Contains($AdapterName)) })
                if ($others.Count -eq 0) { $removedBefore = $true; continue }
                $copy = Merge-Dictionary $group ([ordered]@{})
                $copy['hooks'] = $others
                $groups.Add($copy)
                $moved.Add($eventName)
            }
            if ($groups.Count -eq 0) { $events.Remove($eventName) } else { $events[$eventName] = $groups.ToArray() }
        }
        if ($events.Count -eq 0) { $Document.Remove('hooks') } else { $Document['hooks'] = $events }
        return $Document
    }
    Clear-RepoJson -Path (Join-Path $ConfigDir $HookFileName) -Label $HookFileName -Incoming ([ordered]@{}) -Prepare $withoutAdapter
    if ($moved.Count -gt 0) {
        $ManualSteps.Add("Codex: your own hooks of $(@($moved | Select-Object -Unique) -join ', ') moved in $HookFileName (or lost a handler beside them): start ``codex``, run ``/hooks`` and approve them again")
    }
}

# AGENTS.md without the managed block (and the blank line install.ps1 put after a block it placed first); the PC's
# text stays as it is, its BOM and line ends included. A broken marker pair is left alone.
function Clear-CodexInstruction {
    Write-Output "--- $InstructionFileName"
    $targetPath = Join-Path $ConfigDir $InstructionFileName
    if (-not (Test-Path -LiteralPath $targetPath)) { return }
    $original = Read-CodexInstruction $targetPath
    if ($null -eq $original) {
        if (Test-CodexMarkerByte $targetPath) { $Issues.Add("$InstructionFileName on this PC is not UTF-8, so it was left alone: save it as UTF-8 and run again, or delete its tailor-agents block by hand") }
        else { Write-Output "unchanged: $InstructionFileName (no managed block)" }
        return
    }
    $bom = if ($original.StartsWith([char]0xFEFF)) { [string][char]0xFEFF } else { '' }
    $live = $original.Substring($bom.Length) -replace $FormerInstructionMarker, 'tailor-agents'
    $startCount = ([regex]::Matches($live, [regex]::Escape($InstructionStartPrefix))).Count
    $endCount = ([regex]::Matches($live, [regex]::Escape($InstructionEndPrefix))).Count
    if ($startCount -eq 0 -and $endCount -eq 0) { Write-Output "unchanged: $InstructionFileName (no managed block)"; return }
    $start = $live.IndexOf($InstructionStartPrefix, [StringComparison]::Ordinal)
    $end = $live.IndexOf($InstructionEndPrefix, [StringComparison]::Ordinal)
    if ($startCount -ne 1 -or $endCount -ne 1 -or $end -lt $start) {
        $Issues.Add("$InstructionFileName on this PC has a broken tailor-agents block (its two marker lines are not one pair in order), so it was left alone: delete the block by hand")
        return
    }
    # text edited by hand inside the block stays and is reported, until a -RemoveChanged pass takes it after the backup
    if (-not $RemoveChangedValues -and (Test-CodexBlockChanged $live.Substring($start, $end - $start))) {
        $ChangedItems.Add("$InstructionFileName`: managed block")
        return
    }
    $lineEnd = $live.IndexOf("`n", $end)
    $after = if ($lineEnd -lt 0) { $live.Length } else { $lineEnd + 1 }
    $rest = $live.Substring($after)
    $before = $live.Substring(0, $start)
    if ($before -eq '') { $rest = $rest -replace '^\r?\n', '' }
    Save-ReducedText -Path $targetPath -Text ($bom + $before + $rest) -Label $InstructionFileName
}

# The text of AGENTS.md as it is, a BOM included (ReadAllText drops it); $null for a file that is not UTF-8 (ANSI or
# UTF-16, as Windows PowerShell 5.1 writes them): read as UTF-8 and written back it would lose its letters.
function Read-CodexInstruction([string]$Path) {
    try { $text = [Text.UTF8Encoding]::new($false, $true).GetString([IO.File]::ReadAllBytes($Path)) }
    catch [Text.DecoderFallbackException] { return $null }
    # UTF-16 without a BOM decodes, with a NUL after each plain letter
    if ($text.Contains([char]0)) { return $null }
    return $text
}

# True when a file that is not UTF-8 holds a marker of the managed block (the NULs of UTF-16 left out).
function Test-CodexMarkerByte([string]$Path) {
    $text = [Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes($Path)).Replace("`0", '') -replace $FormerInstructionMarker, 'tailor-agents'
    return $text.Contains($InstructionStartPrefix) -or $text.Contains($InstructionEndPrefix)
}

# The short hash of a block's text (LF line ends) for its start marker line.
function Get-InstructionHash([string]$Body) {
    return (Get-TextHash $Body).Substring(0, $InstructionHashLength)
}

# Whether the text of the managed block (start marker up to the end marker) was edited since install.ps1 wrote it: its
# hash differs from the one in the start marker line. A block of an older install has no hash: it counts as edited when
# it no longer starts with the repo's rules (the machine rules after them come from this PC's hardware), and as
# unchanged without the repo's copy.
function Test-CodexBlockChanged([string]$BlockText) {
    $block = $BlockText -replace "`r`n", "`n"
    $bodyStart = $block.IndexOf("`n") + 1
    $body = $block.Substring($bodyStart)
    $written = [regex]::Match($block.Substring(0, $bodyStart), $InstructionHashPattern)
    if ($written.Success) { return $written.Groups[1].Value -ne (Get-InstructionHash $body) }
    $rules = Read-TreeText $InstructionFileName
    if ($null -eq $rules) { return $false }
    return -not $body.StartsWith("$($rules.TrimEnd())`n`n", [StringComparison]::Ordinal)
}

# True when an AGENTS.md holds a managed block with text edited by hand. Only a block with the hash of what was written
# tells: without one, a repo that moved on since looks like an edit.
function Test-CodexTextEdited([string]$Text) {
    $live = $Text -replace $FormerInstructionMarker, 'tailor-agents'
    $start = $live.IndexOf($InstructionStartPrefix, [StringComparison]::Ordinal)
    $end = $live.IndexOf($InstructionEndPrefix, [StringComparison]::Ordinal)
    if ($start -lt 0 -or $end -lt $start) { return $false }
    $block = $live.Substring($start, $end - $start)
    return ($block -split "`n", 2)[0] -match $InstructionHashPattern -and (Test-CodexBlockChanged $block)
}

# The roles -CodexAgentModel may name: the role files of clients/codex/files/agent-roles.
$CodexRoleNames = @('searcher', 'implementer', 'reviewer', 'researcher', 'planner', 'writer', 'media-maker', 'tester', 'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst')
# A model id as Codex takes it (letters, digits and . _ : / - only, so it cannot break out of the TOML string).
$CodexModelPattern = '^[A-Za-z0-9][A-Za-z0-9._:/-]*$'

# -CodexAgentModel searcher=model-id,reviewer=model-id (pwsh -File passes "a,b" as one string); Codex model ids carry no
# provider prefix or variant.
function Get-CodexRequestedAgentModel {
    $requested = [ordered]@{}
    foreach ($pair in @($ClientOptions.CodexAgentModel | ForEach-Object { "$_" -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })) {
        $name, $value = $pair -split '=', 2
        $requested[$name.Trim()] = "$value".Trim()
    }
    return $requested
}

# install.ps1, before anything is written: -CodexAgentModel may name only the three roles and a plain model id.
function Test-ClientOption {
    $requested = Get-CodexRequestedAgentModel
    foreach ($roleName in @($requested.Keys)) {
        if ($roleName -notin $CodexRoleNames) { throw "-CodexAgentModel names role '$roleName', which Codex does not have here: $($CodexRoleNames -join ', ')" }
        if ($requested[$roleName] -notmatch $CodexModelPattern) { throw "-CodexAgentModel model '$($requested[$roleName])' of $roleName must be a model id such as gpt-5.5 (letters, digits and . _ : / - only)" }
    }
}

$CodexModelLinePattern = '(?m)^[ \t]*model[ \t]*=[ \t]*(?:"[^"\r\n]*"|''[^''\r\n]*'')[^\r\n]*(?=\r?$)'
# A model key in any other form TOML knows ("model" = ...), which the pattern above does not read.
$CodexAnyModelPattern = '(?m)^[ \t]*["'']?model["'']?[ \t]*='
$CodexTableHeaderPattern = '(?m)^[ \t]*\[\[?[A-Za-z0-9_."'' -]+\]\]?[ \t]*(?:#[^\r\n]*)?(?=\r?$)'

# The top-level keys of a role file: its text before the first table (a model key inside a table is another key).
function Get-CodexTopLevelText([string]$Text) {
    $header = [regex]::Match($Text, $CodexTableHeaderPattern)
    if ($header.Success) { return $Text.Substring(0, $header.Index) }
    return $Text
}

# The tree copy (installer/common.ps1 Copy-TreeFile) installs agents/<role>.toml with its model line, so the file it
# compares and writes is the one this PC keeps: -CodexAgentModel's model wins, else a PC's own top-level
# `model = "..."` line of the installed file stays (single quotes and any line ends too), which lets the three tiers
# differ per PC. $null for any other file and for a role file without a model line (it is copied as it is).
function Get-ClientTreeFileText([string]$SourcePath, [string]$TargetPath) {
    $roleName = [IO.Path]::GetFileNameWithoutExtension($TargetPath)
    $isRoleFile = $roleName -in $CodexRoleNames -and [IO.Path]::GetExtension($TargetPath) -eq '.toml' -and (Split-Path -Parent $TargetPath) -ieq (Join-Path $ConfigDir 'agents')
    if (-not $isRoleFile) { return $null }
    $requested = Get-CodexRequestedAgentModel
    $isRequested = $requested.Contains($roleName)
    $modelLine = $null
    if ($isRequested) { $modelLine = "model = `"$($requested[$roleName])`"" }
    elseif (Test-Path -LiteralPath $TargetPath) {
        $topLevelText = Get-CodexTopLevelText ([IO.File]::ReadAllText($TargetPath))
        $targetMatch = [regex]::Match($topLevelText, $CodexModelLinePattern)
        if ($targetMatch.Success) { $modelLine = $targetMatch.Value.Trim() }
        elseif ($topLevelText -match $CodexAnyModelPattern) { $Issues.Add("agents/$roleName.toml: its model line is not of the form model = `"...`", so it was not carried over: write it that way again (the old file is beside it as .bak-*)") }
    }
    if (-not $modelLine) { return $null }
    # a top-level key must come before any table, so it goes in front of the effort line; a line already there is replaced
    $sourceText = [IO.File]::ReadAllText($SourcePath)
    $withoutOldLine = [regex]::new("$CodexModelLinePattern\r?\n?").Replace($sourceText, '')
    # by position, not as a regex replacement text: a $ in the kept line stays a $
    $effortIndex = [regex]::Match($withoutOldLine, '(?m)^model_reasoning_effort').Index
    $withModel = $withoutOldLine.Insert($effortIndex, "$modelLine`n")
    if ($withModel -eq $sourceText) { return $null }
    return @{ Text = $withModel; Note = "$(if ($isRequested) { 'set' } else { 'kept' }): the model line of agents/$roleName.toml" }
}

# After the tree copy: a role file still without a model line gets a manual step.
function Restore-CodexRoleModel {
    if ($DryRun) { return }
    $withoutModel = [System.Collections.Generic.List[string]]::new()
    foreach ($roleName in $CodexRoleNames) {
        $rolePath = Join-Path $ConfigDir "agents\$roleName.toml"
        if (-not (Test-Path -LiteralPath $rolePath)) { continue }
        if ((Get-CodexTopLevelText ([IO.File]::ReadAllText($rolePath))) -match $CodexModelLinePattern) { continue }
        $withoutModel.Add("agents/$roleName.toml")
    }
    if ($withoutModel.Count -gt 0) {
        $ManualSteps.Add("set a top-level 'model = ...' line in $($withoutModel -join ', ') in $ConfigDir (or run install.ps1 -CodexAgentModel <role>=<model id>) if the role should run another model than agents.default_subagent_model (install.ps1 keeps that line when it rewrites the file)")
    }
}

function Merge-ClientConfig {
    Restore-CodexRoleModel
    Install-CodexConfig
    Install-CodexHook
    Install-CodexInstruction
    Add-CodexOverrideStep
}

function Add-ClientInventoryItem {
    Add-SharedPluginItem
}

function Complete-ClientInstall {
    if (-not $ClientOptions.SkipPlugins) { Install-SharedPlugin 'codex' 'add' }
    Add-MissingCodexSecretStep
    Add-CodexMcpTokenStep
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        $ManualSteps.Add('install Node.js (mise use -g node@lts): Codex starts the guard hooks with node, and without it no guard runs')
    }
    $ManualSteps.Add('trust the guard hooks: start `codex`, run `/hooks` and approve the TailorAgents hooks, or in the app: Settings > Hooks, or "Review hooks" at the message box (Codex skips hooks it has not been told to trust; a session whose context lacks the "guards: active" line runs unguarded); again whenever /hooks lists them as new or changed')
    if (Test-ClientChanged) { $ManualSteps.Add('quit every running codex session and start it again, so the new hooks, rules, AGENTS.md, skills and agents load') }
    $ManualSteps.Add('sign in: `codex`, then sign in with ChatGPT (the sign-in stays in Codex''s own auth.json, never in this repo) (skip this when you are signed in already)')
}

# The program a package folder's codex-package.json names as its entrypoint (docs/CLIENT-FACTS.md), else the one
# with the build name; $null without either.
function Get-CodexFolderProgram([string]$Folder) {
    $description = Join-Path $Folder $CodexPackageDescriptionFile
    $entrypoint = $null
    if (Test-Path -LiteralPath $description) {
        try { $entrypoint = (ConvertFrom-JsonText (Get-Content -LiteralPath $description -Raw -ErrorAction Stop)).entrypoint }
        catch { $entrypoint = $null }
    }
    if ($entrypoint) {
        $named = Get-Item -LiteralPath (Join-Path $Folder $entrypoint) -ErrorAction SilentlyContinue
        if ($named -and -not $named.PSIsContainer) { return $named }
    }
    return Get-ChildItem -LiteralPath $Folder -File -ErrorAction SilentlyContinue | Where-Object Name -Match $CodexBuildNamePattern | Select-Object -First 1
}

# The Codex program of winget's package folder (%LOCALAPPDATA%\Microsoft\WinGet\Packages\OpenAI.Codex_<source>);
# $null without one.
function Get-CodexWingetProgram {
    $packages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
    if (-not (Test-Path -LiteralPath $packages)) { return $null }
    foreach ($folder in Get-ChildItem -LiteralPath $packages -Directory -Filter "$($CodexPackageId)_*" -ErrorAction SilentlyContinue) {
        $program = Get-CodexFolderProgram $folder.FullName
        if ($program) { return $program }
    }
    return $null
}

# winget installs Codex as a portable package. Without the right to make symbolic links (Developer Mode off) it puts
# the package folder on the user PATH instead of a `codex` link, and the program there keeps its build name, so
# `codex` is not found (seen 2026-11-19). A codex.exe hard link beside it (no extra right needed) fixes that. A winget
# upgrade replaces the program but leaves the link on the old build, so the next install.ps1 run links it again (the
# link then no longer shares the program's file); with winget's own `codex` link (Developer Mode on) none is made.
function Sync-CodexCommand {
    $program = Get-CodexWingetProgram
    if (-not $program) { return }
    $link = Join-Path $program.DirectoryName $CodexCommandFile
    # a package whose program has the command name already needs no link
    if ($link -ieq $program.FullName) { return }
    $current = Get-Item -LiteralPath $link -ErrorAction SilentlyContinue
    if (-not $current) {
        $elsewhere = Get-Command codex -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($elsewhere -and (Split-Path -Parent $elsewhere.Source) -ne $program.DirectoryName) { return }
    }
    $sameFile = $current -and $current.LinkType -eq 'HardLink' -and $current.Length -eq $program.Length -and $current.LastWriteTimeUtc -eq $program.LastWriteTimeUtc
    if (-not $sameFile) {
        if ($DryRun) { Write-Output "dry-run: hard link $link to $($program.Name)"; return }
        # made under another name and moved over the old one, so a failed step never leaves the folder without a codex.exe
        $newLink = "$link.new"
        try {
            if (Test-Path -LiteralPath $newLink) { Remove-Item -LiteralPath $newLink -Force }
            New-Item -ItemType HardLink -Path $newLink -Target $program.FullName | Out-Null
            [IO.File]::Move($newLink, $link, $true)
            Write-Output "linked: $link (winget kept the build name $($program.Name))"
        }
        catch {
            Remove-Item -LiteralPath $newLink -Force -ErrorAction SilentlyContinue
            $Issues.Add("could not link $link to $($program.Name) (quit every codex window, then run install.ps1 again): $($_.Exception.Message)")
            return
        }
    }
    $ManualSteps.Add('after each `winget upgrade OpenAI.Codex` run install.ps1 -Clients codex again: `codex` is a link to the build installed before, which stays until then')
}

# The Codex CLI from winget; a copy on PATH counts as present.
function Install-CodexApp {
    Write-Output '--- OpenAI Codex CLI'
    Sync-CodexCommand
    $onPath = Get-Command codex -ErrorAction SilentlyContinue
    if ($onPath) { Write-Output "present: codex ($($onPath.Source))"; return }
    $program = Get-CodexWingetProgram
    if ($program) {
        Write-Output "present: Codex CLI ($($program.FullName))"
        # a dry run or a failed link (an issue already) leaves no codex.exe for a PATH to find
        if (-not $DryRun -and (Test-Path -LiteralPath (Join-Path $program.DirectoryName $CodexCommandFile))) { Add-CodexPathStep $program.DirectoryName }
        return
    }
    Install-MissingProgram -PackageId $CodexPackageId -Name 'Codex CLI'
    Sync-CodexCommand
    $installed = Get-CodexWingetProgram
    if ($installed -and -not (Get-Command codex -ErrorAction SilentlyContinue)) { Add-CodexPathStep $installed.DirectoryName }
}

# winget adds its package folder to the user PATH, which reaches only terminals opened afterwards; a folder missing
# from the user PATH needs adding by hand. A run that added programs has the new-terminal step already (install.ps1
# prints it first for each client).
function Add-CodexPathStep([string]$Folder) {
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $entries = if ($userPath) { $userPath -split ';' | ForEach-Object { $_.TrimEnd('\') } } else { @() }
    if ($entries -contains $Folder.TrimEnd('\')) {
        if (-not $ProgramChanged) { $ManualSteps.Add('open a new terminal for `codex`: the PATH that reaches it applies to terminals opened after the install') }
        return
    }
    $ManualSteps.Add("add $Folder to your user PATH, so ``codex`` is found")
}

function Get-ForwardPath([string]$Path) {
    return $Path.Replace('\', '/')
}

# A text file of the rendered tree; $null when the tree lacks it (the caller says so: a line written here would join
# the returned value).
function Read-TreeText([string]$Name) {
    $path = Join-Path $ClientTree $Name
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    return [IO.File]::ReadAllText($path) -replace "`r`n", "`n"
}

# Writes a text as UTF-8 without adding a BOM (a BOM the text starts with is kept), after a backup.
function Save-CodexText([string]$Path, [string]$Text, [string]$State, [string]$Label, [scriptblock]$HoldsEdit = $null) {
    Backup-File $Path -KeepOldest -HoldsEdit $HoldsEdit
    if (-not $DryRun) { Write-RawFile $Path ([Text.UTF8Encoding]::new($false).GetBytes($Text)) }
    $Counts[$State]++
    Write-Change $State $Label
}

# The config.toml template with sync.ps1's path tokens filled with this PC's / paths: <TEMP> (the client temp folder),
# <CFG> (the config dir) and <HOME> (the home dir); <TEMPB>, <CFGB> and <HOMEB> are the same in Git Bash's /c/ form.
function Expand-CodexPathToken([string]$Template) {
    $tempDir = Get-ClientTempDir $ClientManifest
    $text = $Template.Replace($TempToken, (Get-ForwardPath $tempDir)).Replace($ForwardToken, (Get-ForwardPath $ConfigDir)).Replace($HomeForwardToken, (Get-ForwardPath $HOME))
    return $text.Replace($TempBashToken, (Get-BashPath $tempDir)).Replace($BashToken, (Get-BashPath $ConfigDir)).Replace($HomeBashToken, (Get-BashPath $HOME))
}

# The inventory MCP servers this PC did not choose, as config.toml table keys the merge leaves out.
function Get-OmittedServerKey {
    $omitted = foreach ($server in @($(if ($Inventory.Contains('mcp')) { $Inventory['mcp'] }) | Where-Object { $_ })) {
        if ($server['id'] -notin $Selection.mcpIds) { "mcp_servers.$($server['id'])" }
    }
    return @($omitted)
}

# config.toml: the repo's tables in the managed block, merged by tools/toml-merge.mjs, which keeps every key outside
# the block (comments, BOM and line endings included) and refuses a file it cannot read as TOML.
function Install-CodexConfig {
    Write-Output '--- config.toml'
    $template = Read-TreeText $ConfigTemplateName
    if ($null -eq $template) { Write-Output "absent in repo: $ConfigTemplateName"; return }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { $UnappliedRepoFiles.Add('config.toml'); $Issues.Add('config.toml: node is not on PATH, so it was not merged'); return }
    $blockPath = Join-Path $StagingDir 'codex-config-block.toml'
    Write-Utf8LfFile $blockPath (Expand-CodexPathToken $template)
    $targetPath = Join-Path $ConfigDir $ConfigTemplateName
    $arguments = @('merge', $targetPath, $blockPath)
    foreach ($key in Get-OmittedServerKey) { $arguments += @('--omit', $key) }
    $merge = Invoke-TomlMerge $arguments
    if ($merge.failure) { $UnappliedRepoFiles.Add('config.toml'); $Issues.Add("config.toml: $($merge.failure)"); return }
    $result = $merge.result
    foreach ($note in @($result['notes'])) { if ($note) { Write-Output "note: $note" } }
    foreach ($kept in @($result['kept'])) { if ($kept) { Write-Output "kept (this PC's own table): [$kept]" } }
    # a [features] table of the PC keeps the repo's whole table out, so its key is a step for the user
    if (@($result['kept']) -contains 'features' -and $result['text'] -notmatch '(?m)^\s*(features\.)?omit_skill_descriptions\s*=\s*false') {
        $ManualSteps.Add('Codex: set `omit_skill_descriptions = false` under [features] in config.toml (your own [features] table keeps the repo''s one out), or the model is given no skill descriptions')
    }
    switch ($result['state']) {
        'refused' { $UnappliedRepoFiles.Add('config.toml'); $Issues.Add((@($result['notes']) -join '; ')) }
        'unchanged' { Write-Output "unchanged: $ConfigTemplateName" }
        default {
            Save-CodexText -Path $targetPath -Text $result['text'] -State $(if ($result['state'] -eq 'created') { 'created' } else { 'merged' }) -Label $ConfigTemplateName
            # the notes name the reset keys only: an old value can hold a secret (a dry run makes no backup)
            if (-not $DryRun -and @($result['notes'] | Where-Object { $_ -match 'reset to the repo value$' }).Count -gt 0) { Write-Output "note: the values before the reset are in $targetPath.bak-$Timestamp" }
        }
    }
}

# True when a hooks.json group holds this repo's adapter.
function Test-AdapterGroup($Group) {
    if ($Group -isnot [System.Collections.IDictionary] -or -not $Group.Contains('hooks')) { return $false }
    return @(@($Group['hooks']) | Where-Object { $_ -is [System.Collections.IDictionary] -and "$($_['command'])".Contains($AdapterName) }).Count -gt 0
}

# This repo's group for an event, with the handlers the PC added to the live group kept after this repo's handler.
function Join-AdapterGroup($LiveGroup, $OurGroup) {
    $others = @(@($LiveGroup['hooks']) | Where-Object { -not ($_ -is [System.Collections.IDictionary] -and "$($_['command'])".Contains($AdapterName)) })
    if ($others.Count -eq 0) { return $OurGroup }
    $joined = Merge-Dictionary $OurGroup ([ordered]@{})
    $joined['hooks'] = @(@($OurGroup['hooks']) + $others)
    return $joined
}

# Per event: this repo's group replaces the one already there in place (Codex keys its trust by the group's position),
# else it is added at the end; the PC's own groups, handlers and events stay, also those beside a second adapter handler.
function Merge-CodexHook($Existing, $Incoming) {
    $merged = Merge-Dictionary $Existing ([ordered]@{})
    $events = if ($merged.Contains('hooks') -and $merged['hooks'] -is [System.Collections.IDictionary]) { Merge-Dictionary $merged['hooks'] ([ordered]@{}) } else { [ordered]@{} }
    $movedEvents = [System.Collections.Generic.List[string]]::new()
    foreach ($eventName in @($Incoming['hooks'].Keys)) {
        $ourGroup = @($Incoming['hooks'][$eventName])[0]
        $groups = [System.Collections.Generic.List[object]]::new()
        $laterGroups = [System.Collections.Generic.List[object]]::new()
        $placed = $false
        foreach ($group in @($(if ($events.Contains($eventName)) { $events[$eventName] }) | Where-Object { $null -ne $_ })) {
            if ($placed) { $laterGroups.Add($group); continue }
            if (-not (Test-AdapterGroup $group)) { $groups.Add($group); continue }
            $groups.Add((Join-AdapterGroup $group $ourGroup))
            $placed = $true
        }
        if (-not $placed) { $groups.Add($ourGroup) }
        # a second adapter handler would run the guard twice: it goes, the PC's handlers beside it stay
        foreach ($group in (Select-NonAdapterGroup $laterGroups $movedEvents $eventName)) { $groups.Add($group) }
        $events[$eventName] = $groups
    }
    # an event the repo no longer defines: the adapter's handler leaves it (its subcommand is retired), the PC's own stay
    foreach ($eventName in @($events.Keys | Where-Object { $_ -notin @($Incoming['hooks'].Keys) })) {
        $groups = Select-NonAdapterGroup $events[$eventName] $movedEvents $eventName
        if ($groups.Count -eq 0) { $events.Remove($eventName) } else { $events[$eventName] = $groups }
    }
    if ($movedEvents.Count -gt 0) {
        $ManualSteps.Add("Codex: your own hooks of $(@($movedEvents | Select-Object -Unique) -join ', ') moved in $HookFileName (or lost a handler beside them): start ``codex``, run ``/hooks`` and approve them again")
    }
    $merged['hooks'] = $events
    return $merged
}

# One event's hooks.json groups without this repo's adapter handler; a group with only it goes. $Moved gets the event
# name when a group of the PC moved up (Codex keys its trust by position) or lost the adapter beside its own handlers.
function Select-NonAdapterGroup($Groups, $Moved, [string]$EventName) {
    $kept = [System.Collections.Generic.List[object]]::new()
    $removedBefore = $false
    foreach ($group in @($Groups | Where-Object { $null -ne $_ })) {
        if (-not (Test-AdapterGroup $group)) {
            if ($removedBefore) { $Moved.Add($EventName) }
            $kept.Add($group)
            continue
        }
        $others = @(@($group['hooks']) | Where-Object { -not ($_ -is [System.Collections.IDictionary] -and "$($_['command'])".Contains($AdapterName)) })
        if ($others.Count -eq 0) { $removedBefore = $true; continue }
        $copy = Merge-Dictionary $group ([ordered]@{})
        $copy['hooks'] = $others
        $kept.Add($copy)
        $Moved.Add($EventName)
    }
    return , $kept
}

# hooks.json: the tree's hook template with this PC's config dir (quoted for the pwsh command line Codex runs).
function Install-CodexHook {
    Write-Output '--- hooks.json'
    $template = Read-TreeText $HookTemplateName
    if ($null -eq $template) { Write-Output "absent in repo: $HookTemplateName"; return }
    # PowerShell reads the typographic single quotes as quote marks too, so each is doubled like '
    $quotePattern = "['$(-join ([char[]](0x2018, 0x2019, 0x201A, 0x201B)))]"
    $quotedConfigDir = (Get-ForwardPath $ConfigDir) -replace $quotePattern, '$0$0'
    $incoming = $template.Replace($ForwardToken, $quotedConfigDir) | ConvertFrom-Json -AsHashtable -Depth 50
    $targetPath = Join-Path $ConfigDir $HookFileName
    $live = Read-LiveJson $targetPath $HookFileName
    # the repo names this file codex-hooks.json
    if (-not $live) { $UnappliedRepoFiles.Add('codex-hooks.json'); return }
    $document = $live.document
    if ($document -isnot [System.Collections.IDictionary] -or ($document.Contains('hooks') -and $document['hooks'] -isnot [System.Collections.IDictionary])) {
        $UnappliedRepoFiles.Add('codex-hooks.json')
        $Issues.Add("$HookFileName on this PC is not a JSON object with a `"hooks`" object, so it was left alone: fix it or delete it")
        return
    }
    $merged = Merge-CodexHook $live.document $incoming
    $changed = -not ($live.text -and $live.json -ceq ($merged | ConvertTo-Json -Depth 50))
    Save-MergedJson -Path $targetPath -Live $live -Merged $merged -Label $HookFileName
    Write-CodexTrustState -HookPath $targetPath -Merged $merged -EventNames @($incoming['hooks'].Keys) -Changed $changed
}

# A Codex event name as its trust keys spell it: PreToolUse -> pre_tool_use.
function ConvertTo-CodexEventKey([string]$EventName) {
    return ($EventName -creplace '(?<=[a-z0-9])(?=[A-Z])', '_').ToLowerInvariant()
}

# The trust keys config.toml holds (hooks.state.'<abs hooks.json>:<event>:<group>:<handler>', quoted either way; the
# other quote mark may stand in the path, as in a user folder with an apostrophe),
# spelled with forward slashes and in lower case for the comparison.
function Get-CodexTrustKey {
    $configPath = Join-Path $ConfigDir $ConfigTemplateName
    if (-not (Test-Path -LiteralPath $configPath)) { return @() }
    $text = [IO.File]::ReadAllText($configPath)
    $found = [regex]::Matches($text, '"([^"\r\n]*hooks\.json:[a-z_]+:\d+:\d+)"|''([^''\r\n]*hooks\.json:[a-z_]+:\d+:\d+)''')
    # one of the two groups holds the key, the other is empty
    return @($found | ForEach-Object { "$($_.Groups[1].Value)$($_.Groups[2].Value)".Replace('\\', '\').Replace('\', '/').ToLowerInvariant() })
}

# The trust key this setup's adapter handler of one event has in the merged hooks.json; $null when it holds none.
function Get-AdapterTrustKey([string]$HookPath, $Merged, [string]$EventName) {
    $groups = @($Merged['hooks'][$EventName])
    for ($groupIndex = 0; $groupIndex -lt $groups.Count; $groupIndex++) {
        if (-not (Test-AdapterGroup $groups[$groupIndex])) { continue }
        $handlers = @($groups[$groupIndex]['hooks'])
        for ($handlerIndex = 0; $handlerIndex -lt $handlers.Count; $handlerIndex++) {
            if ("$($handlers[$handlerIndex]['command'])".Contains($AdapterName)) {
                return "$(Get-ForwardPath $HookPath):$(ConvertTo-CodexEventKey $EventName):${groupIndex}:${handlerIndex}".ToLowerInvariant()
            }
        }
    }
    return $null
}

# Codex skips a hook it was not told to trust, silently: says which guard hooks config.toml holds no trust entry for,
# or that changed hooks need a new approval. A present entry is not proof (its hash is Codex's own), so the /hooks step
# stays; the trust gate is never bypassed.
function Write-CodexTrustState([string]$HookPath, $Merged, [string[]]$EventNames, [bool]$Changed) {
    $trusted = Get-CodexTrustKey
    $untrusted = @($EventNames | Where-Object { (Get-AdapterTrustKey -HookPath $HookPath -Merged $Merged -EventName $_) -notin $trusted })
    if ($untrusted.Count -gt 0) {
        Write-Output "not trusted yet: the guard hooks of $($untrusted -join ', ') (config.toml holds no Codex trust entry for them, so Codex skips them until /hooks approves them)"
    }
    elseif ($Changed) {
        Write-Output "not confirmed: Codex trust of the guard hooks ($HookFileName changed, so Codex treats them as changed until /hooks approves them again)"
    }
    else {
        Write-Output 'trust entries found: config.toml holds a Codex trust entry for every guard hook (Codex checks their hashes itself)'
    }
}

# The live AGENTS.md with the managed block replaced, or put first when there is none; $null when its markers are
# broken (left alone). The text outside the block is kept as it is, line ends included; $LineEnd ends the blank line
# between a new block and the PC's text.
function Merge-CodexInstruction([string]$Live, [string]$Block, [string]$LineEnd = "`n") {
    if ($Live.Trim() -eq '') { return $Block }
    $startCount = ([regex]::Matches($Live, [regex]::Escape($InstructionStartPrefix))).Count
    $endCount = ([regex]::Matches($Live, [regex]::Escape($InstructionEndPrefix))).Count
    if ($startCount -eq 0 -and $endCount -eq 0) { return "$Block$LineEnd$Live" }
    $start = $Live.IndexOf($InstructionStartPrefix, [StringComparison]::Ordinal)
    $end = $Live.IndexOf($InstructionEndPrefix, [StringComparison]::Ordinal)
    if ($startCount -ne 1 -or $endCount -ne 1 -or $end -lt $start) { return $null }
    # the block ends with the end marker's line (hand-edited words and its CRLF or LF included)
    $markerLineEnd = $Live.IndexOf("`n", $end)
    $after = if ($markerLineEnd -lt 0) { $Live.Length } else { $markerLineEnd + 1 }
    return $Live.Substring(0, $start) + $Block + $Live.Substring($after)
}

# AGENTS.md in the config dir: the managed block holds the rendered global rules and this PC's machine rules; the
# PC's own text outside the block stays.
function Install-CodexInstruction {
    Write-Output "--- $InstructionFileName"
    $rules = Read-TreeText $InstructionFileName
    if ($null -eq $rules) { Write-Output "absent in repo: $InstructionFileName"; return }
    $machine = Get-MachineRuleText -PcProfile $PcProfile -Inventory $MergedInventory -ChosenNames $Selection.chosen
    $body = ("$($rules.TrimEnd())`n`n$($machine.TrimEnd())`n") -replace "`r`n", "`n"
    $startLine = $InstructionStartMarker -replace ' -->$', " (sha256 $(Get-InstructionHash $body)) -->"
    $block = "$startLine`n$body$InstructionEndMarker`n"
    $targetPath = Join-Path $ConfigDir $InstructionFileName
    $exists = Test-Path -LiteralPath $targetPath
    # the PC's text outside the block keeps its own line ends, the block takes the line end most of its lines use, and
    # the BOM stays
    $original = if ($exists) { Read-CodexInstruction $targetPath } else { '' }
    if ($null -eq $original) { $Issues.Add("$InstructionFileName on this PC is not UTF-8, so it was left alone: save it as UTF-8 and run install.ps1 again"); return }
    $bom = if ($original.StartsWith([char]0xFEFF)) { [string][char]0xFEFF } else { '' }
    $live = $original.Substring($bom.Length) -replace $FormerInstructionMarker, 'tailor-agents'
    $crlfCount = ([regex]::Matches($live, "`r`n")).Count
    $lineEnd = if ($crlfCount -gt ([regex]::Matches($live, "`n")).Count - $crlfCount) { "`r`n" } else { "`n" }
    $merged = Merge-CodexInstruction -Live $live -Block $block.Replace("`n", $lineEnd) -LineEnd $lineEnd
    if ($null -eq $merged) {
        $Issues.Add("$InstructionFileName on this PC has a broken tailor-agents block (its two marker lines are not one pair in order), so it was left alone: fix the markers or delete the block")
        return
    }
    $merged = $bom + $merged
    if ($exists -and $merged -ceq $original) { Write-Output "unchanged: $InstructionFileName"; return }
    $holdsEdit = { param($BackupPath) Test-CodexTextEdited "$(Read-CodexInstruction $BackupPath)" }
    Save-CodexText -Path $targetPath -Text $merged -State $(if ($exists) { 'merged' } else { 'created' }) -Label $InstructionFileName -HoldsEdit $holdsEdit
    if (-not (Test-CodexTextEdited $original)) { return }
    if ($DryRun) { Write-Output "note: $InstructionFileName`: the text edited inside the tailor-agents block would be replaced (a backup keeps it)" }
    else { Write-Output "note: $InstructionFileName`: the text edited inside the tailor-agents block was replaced; your version is in $InstructionFileName.bak-$Timestamp (move your own text outside the block, where it stays)" }
}

# A manual step when AGENTS.override.md exists: Codex then reads it instead of AGENTS.md, whatever the merge did.
function Add-CodexOverrideStep {
    if (Test-Path -LiteralPath (Join-Path $ConfigDir $OverrideFileName)) {
        $ManualSteps.Add("$OverrideFileName in $ConfigDir replaces $InstructionFileName, so Codex ignores this setup's rules while it exists: move its text into $InstructionFileName (outside the marked block) and delete it")
    }
}

# The github MCP server reads its token from this variable (bearer_token_env_var); only a PC that chose that server
# needs it.
function Add-CodexMcpTokenStep {
    if ('github' -notin $Selection.mcpIds) { return }
    if (-not (Test-EnvValueSet 'GITHUB_MCP_TOKEN')) {
        $ManualSteps.Add('to use the github MCP server set the user environment variable GITHUB_MCP_TOKEN (a GitHub token of yours) and set enabled = true for [mcp_servers.github] in a project''s .codex/config.toml; gh covers GitHub without it')
    }
}

# Which of the dotted paths the TOML file sets no value at (installer/toml-unset.mjs reads it as TOML, so a name under
# another table does not count); all of them when it cannot be asked.
function Get-UnsetTomlPath([string]$ConfigPath, [string[]]$DottedPaths) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $DottedPaths }
    $PSNativeCommandUseErrorActionPreference = $false
    $output = & node (Join-Path $RepoDir 'installer\toml-unset.mjs') $ConfigPath @DottedPaths
    if ($LASTEXITCODE -ne 0) { return $DottedPaths }
    return @(($output -join "`n") | ConvertFrom-Json)
}

# A step for each secret value sync.ps1 left out of config.toml (dotted paths in codex.meta.json secretConfigKeys)
# whose key this PC's config.toml does not set yet. Only names are printed.
function Add-MissingCodexSecretStep {
    $meta = Read-JsonFile (Join-Path $ClientTree 'codex.meta.json')
    if (-not $meta -or -not $meta.Contains('secretConfigKeys')) { return }
    $secretPaths = @($meta['secretConfigKeys'] | Where-Object { $_ })
    if ($secretPaths.Count -eq 0) { return }
    foreach ($dottedPath in Get-UnsetTomlPath (Join-Path $ConfigDir $ConfigTemplateName) $secretPaths) {
        $ManualSteps.Add("set `"$dottedPath`" in config.toml on this PC (best as a user environment variable that bearer_token_env_var or env_http_headers names); sync.ps1 keeps secret values out of the repo")
    }
}
