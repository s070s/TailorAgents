param([Parameter(ValueFromRemainingArguments)][string[]]$Files)
Import-Module PSScriptAnalyzer -ErrorAction Stop
$settings = if (Test-Path PSScriptAnalyzerSettings.psd1) { (Resolve-Path PSScriptAnalyzerSettings.psd1).Path } else { $null }
$bad = 0
foreach ($f in $Files) {
  $errs = $null; $toks = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile((Resolve-Path $f).Path, [ref]$toks, [ref]$errs)
  foreach ($e in $errs) { $bad++; "PARSE $f`:$($e.Extent.StartLineNumber) $($e.Message)" }
  $r = if ($settings) { Invoke-ScriptAnalyzer -Path $f -Settings $settings } else { Invoke-ScriptAnalyzer -Path $f -Severity Error,Warning }
  foreach ($x in $r) { $bad++; "$($x.Severity) $f`:$($x.Line) $($x.RuleName) $($x.Message)" }
}
"checked $($Files.Count) files, $bad finding(s), settings: $settings"
exit ([int]($bad -gt 0))
