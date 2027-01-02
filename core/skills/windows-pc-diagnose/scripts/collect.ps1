#Requires -Version 7
<#
.SYNOPSIS
Collects read-only evidence for a Windows PC problem (crash, freeze, slow boot) into one JSON report.
.DESCRIPTION
Changes nothing and needs no elevation: it only reads the event logs, the reliability records, the startup items, the
disk health and the OS build. A section that needs elevation or is unavailable says so ("status": "skipped" with the
reason) instead of failing the run; an event section of which only some queries failed lists them under "notRead".
The boot log usually needs an elevated prompt; it is read 90 days back, or -Days when longer.
The full report goes to -OutDir; the console gets a short summary and the path.
Event IDs: System log Kernel-Power 41 (restart without a clean shutdown, with its BugcheckCode and
PowerButtonTimestamp), EventLog 6008 (unexpected shutdown), BugCheck 1001 (blue screen), every WHEA-Logger event
(hardware error) and disk 7, 51, 153 (bad block, paging error, retried I/O); Application log Application
Error 1000 (crash, with its faulting module from the event's named fields, so in any Windows language), Application Hang
1002 (freeze); Diagnostics-Performance log 100 (how long one start took) and 101 to 110 (what slowed it), in ms.
Exit codes: 0 report written, 1 bad arguments (PowerShell itself refuses them) or the report could not be written.
.EXAMPLE
pwsh -NoProfile -NonInteractive -File collect.ps1 -Days 14
#>
[CmdletBinding()]
param(
    [ValidateRange(1, 365)] [int] $Days = 7,
    [string] $OutDir = (Join-Path $env:TEMP '{{agents:temp-name}}\windows-pc-diagnose')
)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$MAX_EVENTS_PER_LOG = 200
$MAX_RELIABILITY_RECORDS = 200
$MAX_MESSAGE_LENGTH = 300
$JSON_DEPTH = 5
# A start is rare and the question is often "since last month": the boot log is read further back than -Days.
$BOOT_MIN_DAYS = 90

# One report section: the result of $Body, or the reason it was skipped. The run never stops on one section.
function Get-Section([scriptblock] $Body) {
    try {
        return [ordered]@{ status = 'ok'; data = @(& $Body) }
    }
    catch [System.UnauthorizedAccessException] {
        return [ordered]@{ status = 'skipped'; reason = "needs an elevated prompt: $($_.Exception.Message)" }
    }
    catch {
        return [ordered]@{ status = 'skipped'; reason = $_.Exception.Message }
    }
}

function Test-Elevated {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# The named data fields of an event, which its message leaves out.
function Get-EventField($Record, [string[]] $Names) {
    $fields = [ordered]@{}
    foreach ($node in ([xml] $Record.ToXml()).GetElementsByTagName('Data')) {
        $name = $node.GetAttribute('Name')
        if ($name -in $Names) { $fields[$name] = $node.InnerText }
    }
    return $fields
}

# The wanted events of one log. "No events found" is an answer; any other error means the log was not read, so it goes
# to $NotRead, and to the caller when no query worked: a failed read must not look like a PC without crashes.
function Get-CrashEvent([string] $LogName, [hashtable[]] $Wanted, [datetime] $Since, [Collections.Generic.List[string]] $NotRead) {
    $lastError = $null
    $found = foreach ($want in $Wanted) {
        $filter = @{ LogName = $LogName; ProviderName = $want.Provider; StartTime = $Since }
        if ($want.ContainsKey('Id')) { $filter['Id'] = $want['Id'] }  # without one: every event of the provider
        try { Get-WinEvent -FilterHashtable $filter -MaxEvents $MAX_EVENTS_PER_LOG -ErrorAction Stop }
        catch {
            if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { continue }
            $lastError = $_
            $NotRead.Add("$($want.Provider) $($want['Id']): $($_.Exception.Message)")
        }
    }
    if ($NotRead.Count -eq $Wanted.Count) { throw $lastError }
    foreach ($record in @($found | Sort-Object TimeCreated -Descending)) {
        $message = [string] $record.Message
        if ($message.Length -gt $MAX_MESSAGE_LENGTH) { $message = $message.Substring(0, $MAX_MESSAGE_LENGTH) }
        $item = [ordered]@{
            time     = $record.TimeCreated.ToString('o')
            log      = $LogName
            id       = $record.Id
            provider = $record.ProviderName
            message  = $message
        }
        if ($record.Id -eq 41) { $item += Get-EventField $record 'BugcheckCode', 'PowerButtonTimestamp' }
        # a start and what slowed it; not the program's path, which can be a folder of the user
        if ($record.Id -eq 100) { $item += Get-EventField $record 'BootTime', 'MainPathBootTime', 'BootPostBootTime' }
        if ($record.Id -in 101..110) { $item += Get-EventField $record 'Name', 'FriendlyName', 'TotalTime', 'DegradationTime' }
        # only the module: the other fields of a crash hold folders of the user
        if ($record.Id -eq 1000) {
            $module = (Get-EventField $record 'ModuleName')['ModuleName']
            if ($module) { $item['module'] = $module }
        }
        $item
    }
}

# Get-CrashEvent as a report section, with the queries that failed beside the events the others found.
function Get-EventSection([string] $LogName, [hashtable[]] $Wanted, [datetime] $Since) {
    $notRead = [Collections.Generic.List[string]]::new()
    $section = Get-Section { Get-CrashEvent -LogName $LogName -Wanted $Wanted -Since $Since -NotRead $notRead }
    if ($section.status -eq 'ok' -and $notRead.Count -gt 0) { $section['notRead'] = $notRead.ToArray() }
    return $section
}

# The boot log as a section. Without elevation Windows may answer "no events found" for a log it does not let this
# user read, so an empty result then counts as not read: it must not look like a PC without a slow start.
function Get-BootSection([hashtable[]] $Wanted, [datetime] $Since, [bool] $Elevated) {
    $section = Get-EventSection -LogName 'Microsoft-Windows-Diagnostics-Performance/Operational' -Wanted $Wanted -Since $Since
    if ($Elevated -or ($section.status -eq 'ok' -and $section.data.Count -gt 0)) { return $section }
    $reasons = @(@($section['reason']) + @($section['notRead']) | Where-Object { $_ })
    return [ordered]@{ status = 'skipped'; reason = (@('no boot events read without an elevated prompt') + $reasons) -join '; ' }
}

function Get-RunKeyItem {
    $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run'
    foreach ($key in $keys) {
        if (-not (Test-Path -LiteralPath $key)) { continue }
        $item = Get-ItemProperty -LiteralPath $key
        foreach ($property in $item.PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' }) {
            [ordered]@{ key = $key; name = $property.Name; command = [string] $property.Value }
        }
    }
}

if (-not (Test-Path -LiteralPath $OutDir)) { New-Item -ItemType Directory -Path $OutDir | Out-Null }
$since = (Get-Date).AddDays(-$Days)
$elevated = Test-Elevated

$systemWanted = @(
    @{ Provider = 'Microsoft-Windows-Kernel-Power'; Id = 41 },
    @{ Provider = 'EventLog'; Id = 6008 },
    @{ Provider = 'Microsoft-Windows-WER-SystemErrorReporting'; Id = 1001 },
    # hardware errors, and the disk's bad block, paging and retried I/O errors: a failing part is not a driver
    @{ Provider = 'Microsoft-Windows-WHEA-Logger' },
    @{ Provider = 'disk'; Id = 7, 51, 153 }
)
$applicationWanted = @(
    @{ Provider = 'Application Error'; Id = 1000 },
    @{ Provider = 'Application Hang'; Id = 1002 }
)
# the starts and what slowed them are two queries, so the many of the second never push out the first
$bootWanted = @(
    @{ Provider = 'Microsoft-Windows-Diagnostics-Performance'; Id = 100 },
    @{ Provider = 'Microsoft-Windows-Diagnostics-Performance'; Id = 101..110 }
)
$bootSince = (Get-Date).AddDays(-[math]::Max($Days, $BOOT_MIN_DAYS))

$report = [ordered]@{
    collectedAt = (Get-Date).ToString('o')
    days        = $Days
    elevated    = $elevated
    os          = Get-Section {
        $os = Get-CimInstance Win32_OperatingSystem
        [ordered]@{ caption = $os.Caption; version = $os.Version; build = $os.BuildNumber; lastBoot = $os.LastBootUpTime.ToString('o') }
    }
    systemEvents      = Get-EventSection -LogName 'System' -Wanted $systemWanted -Since $since
    applicationEvents = Get-EventSection -LogName 'Application' -Wanted $applicationWanted -Since $since
    bootPerformance   = Get-BootSection -Wanted $bootWanted -Since $bootSince -Elevated $elevated
    reliability       = Get-Section {
        Get-CimInstance Win32_ReliabilityRecords |
            Where-Object { $_.TimeGenerated -ge $since } |
            Sort-Object TimeGenerated -Descending |
            Select-Object -First $MAX_RELIABILITY_RECORDS |
            ForEach-Object {
                $message = [string] $_.Message
                if ($message.Length -gt $MAX_MESSAGE_LENGTH) { $message = $message.Substring(0, $MAX_MESSAGE_LENGTH) }
                [ordered]@{ time = $_.TimeGenerated.ToString('o'); source = $_.SourceName; eventId = $_.EventIdentifier; product = $_.ProductName; message = $message }
            }
    }
    startupCommands = Get-Section {
        Get-CimInstance Win32_StartupCommand | ForEach-Object {
            [ordered]@{ name = $_.Name; command = $_.Command; location = $_.Location }
        }
    }
    runKeys = Get-Section { Get-RunKeyItem }
    disks   = Get-Section {
        Get-PhysicalDisk | ForEach-Object {
            [ordered]@{ name = $_.FriendlyName; mediaType = [string] $_.MediaType; health = [string] $_.HealthStatus; operational = [string] $_.OperationalStatus; sizeGB = [math]::Round($_.Size / 1GB, 1) }
        }
    }
}

$reportPath = Join-Path $OutDir ('report-{0}.json' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
$report | ConvertTo-Json -Compress -Depth $JSON_DEPTH | Set-Content -LiteralPath $reportPath -Encoding utf8

$summary = foreach ($name in 'os', 'systemEvents', 'applicationEvents', 'bootPerformance', 'reliability', 'startupCommands', 'runKeys', 'disks') {
    $section = $report[$name]
    if ($section.status -eq 'ok') {
        $notReadText = if ($section.Contains('notRead')) { "; not read: $($section.notRead -join '; ')" } else { '' }
        '{0}: {1} item(s){2}' -f $name, @($section.data).Count, $notReadText
    }
    else { '{0}: skipped ({1})' -f $name, $section.reason }
}
Write-Output ("elevated: $elevated; days: $Days")
Write-Output $summary
Write-Output "report: $reportPath"
