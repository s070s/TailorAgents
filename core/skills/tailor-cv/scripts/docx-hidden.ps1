#Requires -Version 7
<#
.SYNOPSIS
Names what a CV .docx still holds that its pages may not show. It changes nothing.
.DESCRIPTION
One line each: a picture in word/media that no part uses, comments, their marks and the reviewers' names, the
thumbnail, tracked changes and a relationship that names a missing part. A picture is used when a part has a
relationship to it and still names that relationship's id.
Exit codes: 0 nothing found; 1 something found (on stdout), or PowerShell itself rejected a parameter; 2 the file is not
there or cannot be read as a .docx.
.EXAMPLE
pwsh -NoProfile -NonInteractive -File docx-hidden.ps1 -Path "C:\CV\CV.docx"
#>
[CmdletBinding()]
param([Parameter(Mandatory)] [string] $Path)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'

function Read-Part($Entry) {
    $reader = [IO.StreamReader]::new($Entry.Open())
    try { return $reader.ReadToEnd() }
    finally { $reader.Dispose() }
}

# The part a relationship target names, seen from the part that has the relationship (URI rules: "..", "%20").
function Resolve-PartName([string] $SourcePart, [string] $Target) {
    $resolved = [Uri]::new([Uri]::new("http://package/$SourcePart"), $Target)
    return [Uri]::UnescapeDataString($resolved.AbsolutePath).TrimStart('/')
}

$file = [IO.Path]::GetFullPath($Path)
if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
    [Console]::Error.WriteLine("File not found: $file")
    exit 2
}
$found = [Collections.Generic.List[string]]::new()
try {
    $zip = [IO.Compression.ZipFile]::OpenRead($file)
    try {
        $parts = @{}  # keys ignore case, as part names do
        foreach ($entry in $zip.Entries) {
            if (-not $entry.FullName.EndsWith('/')) { $parts[$entry.FullName] = $entry }
        }
        if (-not $parts.ContainsKey('word/document.xml')) { throw 'it has no word/document.xml' }

        $used = @{}
        foreach ($relationsPart in @($parts.Keys) -like '*_rels/*.rels') {
            $sourcePart = $relationsPart -replace '_rels/([^/]*)\.rels$', '$1'
            $sourceText = if ($parts.ContainsKey($sourcePart)) { Read-Part $parts[$sourcePart] } else { '' }
            $xml = [xml](Read-Part $parts[$relationsPart])
            foreach ($node in $xml.DocumentElement.ChildNodes) {
                if ($node.LocalName -ne 'Relationship' -or $node.GetAttribute('TargetMode') -eq 'External') { continue }
                $id = $node.GetAttribute('Id')
                $target = Resolve-PartName $sourcePart $node.GetAttribute('Target')
                if (-not $parts.ContainsKey($target)) { $found.Add("relationship to a missing part: $relationsPart $id -> $target") }
                elseif ($sourceText -cmatch "=\s*[`"']$([regex]::Escape($id))[`"']") { $used[$target] = $true }
            }
        }

        foreach ($name in @($parts.Keys) | Sort-Object) {
            if ($name -like 'word/media/*' -and -not $used.ContainsKey($name)) { $found.Add("picture no part uses: $name") }
            if ($name -like 'word/comments*.xml') { $found.Add("comments: $name") }
            if ($name -eq 'word/people.xml') { $found.Add("reviewers' names: $name") }
            if ($name -like 'docProps/thumbnail.*') { $found.Add("thumbnail: $name") }
            if ($name -like 'word/*.xml') {
                $text = Read-Part $parts[$name]
                if ($text -cmatch '<w:(del|ins|moveFrom|moveTo)[\s/>]') { $found.Add("tracked changes: $name") }
                if ($text -cmatch '<w:comment(RangeStart|RangeEnd|Reference)[\s/>]') { $found.Add("comment marks: $name") }
            }
        }
    }
    finally { $zip.Dispose() }
}
catch {
    [Console]::Error.WriteLine("Not readable as a .docx: $file ($($_.Exception.Message))")
    exit 2
}
if ($found.Count -eq 0) {
    Write-Output "Nothing hidden found: $file"
    exit 0
}
Write-Output $found
exit 1
