# Parse check of PowerShell files: prints one line per parse error, exit 1 when any file has one. Nothing is run.
# Files come from the PS_PARSE_FILES variable (one per line); empty means every tracked .ps1, .psm1, .psd1.
param([Parameter(Mandatory)][string]$Root)
$ErrorActionPreference = 'Stop'
$Files = @(($env:PS_PARSE_FILES -split "`n") | Where-Object { $_ })
if (-not $Files.Count) { $Files = @(git -C $Root ls-files '*.ps1' '*.psm1' '*.psd1') }
$bad = 0; $n = 0
foreach ($f in $Files) {
  $p = Join-Path $Root $f
  if (-not (Test-Path -LiteralPath $p)) { "missing: $f"; $bad++; continue }
  $n++
  $tokens = $null; $errs = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($p, [ref]$tokens, [ref]$errs)
  if ($errs.Count) { $bad++; foreach ($e in $errs) { "{0}:{1}:{2} {3}" -f $f, $e.Extent.StartLineNumber, $e.Extent.StartColumnNumber, $e.Message } }
}
"ps-parse: $n files, $bad with errors"
if ($bad) { exit 1 }
