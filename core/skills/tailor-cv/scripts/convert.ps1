#Requires -Version 7
<#
.SYNOPSIS
Converts a CV between Word and PDF: .docx -> .pdf (same look) or .pdf -> .docx (to edit a PDF master CV); also
.html -> .docx (job notes written as a web page).
.DESCRIPTION
Microsoft Word (COM) is used first because a .docx drawn by Word gives the PDF that looks exactly like it.
Without Word, .docx -> .pdf and .html -> .docx fall back to LibreOffice; .pdf -> .docx needs Word.
Word gets -TimeoutSeconds (default 240): a PDF can take minutes to open on a loaded PC and Word never gives up by
itself, so the Word instance this script started is stopped after that time.
Exit codes: 0 converted, 1 no converter, the conversion failed or Word ran out of time, 2 bad arguments.
.EXAMPLE
pwsh -NoProfile -NonInteractive -File convert.ps1 -In "C:\CV\CV.docx" -Out "C:\CV\CV.pdf"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $In,
    [Parameter(Mandatory)] [string] $Out,
    [ValidateSet('auto', 'word', 'libreoffice')] [string] $Engine = 'auto',
    [ValidateRange(1, 3600)] [int] $TimeoutSeconds = 240
)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$WORD_FORMAT_DOCX = 16          # wdFormatDocumentDefault
$WORD_EXPORT_PDF = 17           # wdExportFormatPDF
$WORD_CLOSE_WITHOUT_SAVING = 0  # wdDoNotSaveChanges
$CLEANUP_WAIT_MS = 15000        # what the time limit's own process gets to stop Word and its PDF helpers
$LIBREOFFICE_PROFILE = Join-Path $env:TEMP '{{agents:temp-name}}\tailor-cv\libreoffice-profile'
$LIBREOFFICE_CANDIDATES = @(
    'C:\Program Files\LibreOffice\program\soffice.com',
    'C:\Program Files (x86)\LibreOffice\program\soffice.com'
)

function Exit-WithMessage([string] $Message, [int] $Code) {
    [Console]::Error.WriteLine($Message)
    exit $Code
}

# The Word process that New-Object just started: the one WINWORD that was not running before. $null when there is not
# exactly one (COM may hand back a Word that was already open), so a Word the user opened is never stopped. Windows can also
# open a document of the user in the Word this script started: Close-Word keeps that one, but the time limit, which runs in
# another process and cannot see Word's documents, still stops it.
function Get-NewWordProcess([int[]] $IdsBefore) {
    $started = @(Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $_.Id -notin $IdsBefore })
    if ($started.Count -ne 1) { return $null }
    return $started[0]
}

# A hidden pwsh that stops $WordProcess after $Seconds. A COM call cannot be interrupted from this thread, so the
# limit runs in its own process; it also cleans up when a caller kills this script. It compares the start time, so a
# process that reused the id is left alone. Opening a PDF also starts Word's PDFREFLOW.EXE helper through COM, not as
# a child of Word, and it stays running after Word is stopped, so the helpers started since Word started go too, but
# only when no other Word is running: nothing says which Word a helper works for, and one may be opening a PDF of the
# user or of a second conversion. The helper left then stays until it is ended by hand or the user signs out.
# A Word stopped early may have asked for its helper just before, so the look for helpers goes on for 3 seconds.
function Register-WordTimeLimit([Diagnostics.Process] $WordProcess, [int] $Seconds) {
    $command = "Start-Sleep -Seconds $Seconds; " +
    "`$word = Get-Process -Id $($WordProcess.Id) -ErrorAction SilentlyContinue; " +
    "if (`$word -and `$word.StartTime.Ticks -eq $($WordProcess.StartTime.Ticks)) { " +
    "Stop-Process -Id $($WordProcess.Id) -Force; " +
    "foreach (`$try in 1..6) { Start-Sleep -Milliseconds 500; if (-not (Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { `$_.Id -ne $($WordProcess.Id) })) { " +
    "Get-Process PDFREFLOW -ErrorAction SilentlyContinue | Where-Object { `$_.StartTime.Ticks -ge $($WordProcess.StartTime.Ticks) } | Stop-Process -Force } } }"
    return Start-Process pwsh -ArgumentList '-NoProfile', '-NonInteractive', '-Command', $command -WindowStyle Hidden -PassThru
}

# Presses OK on the notice "Word will now convert your PDF to an editable Word document". Word's PDFREFLOW.EXE helper
# shows it in a dialog of its own, which DisplayAlerts does not reach, and Documents.Open waits for the answer for ever.
# It runs in a second thread, because Open holds this one; each dialog is answered once, and only one of a helper that
# started since $Since (this script's Word). Returns the job; the caller stops it.
function Start-PdfNoticeAnswer([datetime] $Since) {
    return Start-ThreadJob -ArgumentList $Since -ScriptBlock {
        param([datetime] $Since)
        $dialogClass = '#32770'
        $commandMessage = 0x0111  # WM_COMMAND
        $okButton = [IntPtr]1     # IDOK
        Add-Type -Namespace TailorCv -Name Dialog -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
'@
        $answered = [Collections.Generic.HashSet[IntPtr]]::new()
        while ($true) {
            $helperIds = @(Get-Process PDFREFLOW -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -ge $Since } | ForEach-Object Id)
            $dialog = [IntPtr]::Zero
            while ($helperIds.Count -gt 0 -and ($dialog = [TailorCv.Dialog]::FindWindowEx([IntPtr]::Zero, $dialog, $dialogClass, [NullString]::Value)) -ne [IntPtr]::Zero) {
                $ownerId = [uint32]0
                [void][TailorCv.Dialog]::GetWindowThreadProcessId($dialog, [ref]$ownerId)
                if ($ownerId -in $helperIds -and $answered.Add($dialog)) { [void][TailorCv.Dialog]::PostMessage($dialog, $commandMessage, $okButton, [IntPtr]::Zero) }
            }
            Start-Sleep -Milliseconds 300
        }
    }
}

# Ends Word, unless it is the user's: it was on the screen before this script used it, or it holds documents besides the
# script's own, which is closed by now. That one stays, visible and with its own setting for questions such as "save?".
function Close-Word($Word, [bool] $WasVisible, [int] $AlertsBefore) {
    if (-not $WasVisible -and $Word.Documents.Count -eq 0) {
        $Word.Quit($WORD_CLOSE_WITHOUT_SAVING)
        return
    }
    $Word.DisplayAlerts = $AlertsBefore
    $Word.Visible = $true
}

function Convert-WithWord([string] $Source, [string] $Target, [string] $Direction, [int] $TimeLimitSeconds) {
    $word = $null
    $startedAt = Get-Date
    $idsBefore = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object Id)
    try {
        $word = New-Object -ComObject Word.Application
    }
    catch {
        return $false
    }
    $wordProcess = Get-NewWordProcess $idsBefore
    $noticeAnswer = if ($Direction -eq 'pdf-to-docx') { Start-PdfNoticeAnswer $startedAt } else { $null }
    $watchdog = if ($wordProcess) { Register-WordTimeLimit $wordProcess $TimeLimitSeconds } else { $null }
    # a Word that COM starts is hidden from the beginning; one on the screen is the user's and stays there
    $wasVisible = [bool]$word.Visible
    $alertsBefore = [int]$word.DisplayAlerts
    try {
        $word.DisplayAlerts = 0
        # Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles): read-only so the source is never changed.
        $document = $word.Documents.Open($Source, $false, $true, $false)
        try {
            if ($Direction -eq 'docx-to-pdf') {
                $document.ExportAsFixedFormat($Target, $WORD_EXPORT_PDF)
            }
            else {
                $document.SaveAs2($Target, $WORD_FORMAT_DOCX)
            }
        }
        finally {
            if (-not ($wordProcess -and $wordProcess.HasExited)) { $document.Close($WORD_CLOSE_WITHOUT_SAVING) }
        }
    }
    catch {
        if ($wordProcess -and $wordProcess.HasExited) {
            Exit-WithMessage "Microsoft Word did not finish within $TimeLimitSeconds s and was stopped (-TimeoutSeconds sets the limit)." 1
        }
        throw
    }
    finally {
        if ($noticeAnswer) { Remove-Job $noticeAnswer -Force }
        # past the time limit the watchdog is still stopping the helpers: it ends by itself
        $isTimeUp = $wordProcess -and $wordProcess.HasExited
        if ($watchdog -and $isTimeUp) { [void]$watchdog.WaitForExit($CLEANUP_WAIT_MS) }
        if ($watchdog -and -not $watchdog.HasExited) { Stop-Process -Id $watchdog.Id -Force }
        if (-not ($wordProcess -and $wordProcess.HasExited)) { Close-Word $word $wasVisible $alertsBefore }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
    }
    return $true
}

function Find-LibreOffice {
    $onPath = Get-Command soffice.com -ErrorAction SilentlyContinue
    if ($onPath) { return $onPath.Source }
    foreach ($candidate in $LIBREOFFICE_CANDIDATES) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

function Convert-WithLibreOffice([string] $Source, [string] $Target, [string] $Direction) {
    $soffice = Find-LibreOffice
    if (-not $soffice) { return $false }
    # Its own profile keeps an open LibreOffice window from taking the job over. The address must be percent-encoded:
    # LibreOffice cuts it at a space, takes the folder above as its profile, hangs and moves what is in there.
    $profileUrl = [Uri]::new($LIBREOFFICE_PROFILE).AbsoluteUri
    if ($profileUrl.Contains(' ')) { Exit-WithMessage "The LibreOffice profile folder has no usable address: $profileUrl" 1 }
    # LibreOffice names its output after the source, so it writes into a private folder first.
    $workFolder = Join-Path $env:TEMP "{{agents:temp-name}}\tailor-cv\convert-$PID"
    New-Item -ItemType Directory -Force -Path $workFolder, $LIBREOFFICE_PROFILE | Out-Null
    $formatArguments = @('--convert-to', 'pdf')
    $extension = '.pdf'
    if ($Direction -eq 'html-to-docx') {
        # A web page opens in Writer/Web, which has no Word export, so it is loaded as a Writer document instead.
        $formatArguments = @('--infilter=HTML (StarWriter)', '--convert-to', 'docx:MS Word 2007 XML')
        $extension = '.docx'
    }
    & $soffice "-env:UserInstallation=$profileUrl" --headless --norestore @formatArguments --outdir $workFolder $Source | Out-Null
    $produced = Join-Path $workFolder ([IO.Path]::GetFileNameWithoutExtension($Source) + $extension)
    if (-not (Test-Path -LiteralPath $produced)) {
        Exit-WithMessage "LibreOffice did not produce a $extension file for $Source" 1
    }
    Move-Item -LiteralPath $produced -Destination $Target -Force
    Remove-Item -LiteralPath $workFolder -Recurse -Force
    return $true
}

$source = [IO.Path]::GetFullPath($In)
$target = [IO.Path]::GetFullPath($Out)
if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
    Exit-WithMessage "Input file not found: $source" 2
}
if ($source -eq $target) {
    Exit-WithMessage 'Input and output are the same file.' 2
}
$pair = [IO.Path]::GetExtension($source).ToLowerInvariant() + '>' + [IO.Path]::GetExtension($target).ToLowerInvariant()
$direction = switch ($pair) {
    '.docx>.pdf' { 'docx-to-pdf' }
    '.pdf>.docx' { 'pdf-to-docx' }
    '.html>.docx' { 'html-to-docx' }
    default { Exit-WithMessage "Only .docx -> .pdf, .pdf -> .docx and .html -> .docx are supported, not $pair" 2 }
}
$targetFolder = Split-Path -Parent $target
if (-not (Test-Path -LiteralPath $targetFolder -PathType Container)) {
    Exit-WithMessage "Output folder not found: $targetFolder" 2
}

if ($Engine -in 'auto', 'word') {
    if (Convert-WithWord -Source $source -Target $target -Direction $direction -TimeLimitSeconds $TimeoutSeconds) {
        Write-Output "Converted with Microsoft Word: $target"
        exit 0
    }
    if ($Engine -eq 'word') { Exit-WithMessage 'Microsoft Word is not installed.' 1 }
}
if ($direction -eq 'pdf-to-docx') {
    Exit-WithMessage 'Turning a PDF into an editable .docx needs Microsoft Word, which is not installed.' 1
}
if (Convert-WithLibreOffice -Source $source -Target $target -Direction $direction) {
    Write-Output "Converted with LibreOffice: $target"
    exit 0
}
Exit-WithMessage 'Neither Microsoft Word nor LibreOffice is installed.' 1
