// Checks the skill tailor-cv's scripts/convert.ps1. Its code is the same in every render except the temp folder, so
// the conversions run only against the claude render, and every render is checked for its own temp folder. Bad
// arguments exit 2 with a message and write nothing; a small generated .docx becomes a PDF with the default engine and
// with LibreOffice, and that PDF turns back into a .docx through Word; a small generated .html page becomes a .docx
// with both engines, and that .docx a PDF; a TEMP path with a space neither hangs LibreOffice nor moves the folders
// beside it. A conversion whose program is not on this PC (Word, LibreOffice) is skipped with the script's own
// message as the reason. It also checks scripts/docx-hidden.ps1: every render has it and step 8 runs it, and it names the
// hidden parts of a generated .docx.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { SCRATCH_BASE, ALL_CLIENTS, FULL_RUN_CLIENT, renderClients } from '../support/rendered-clients.mjs';

const TREE_DIR = renderClients([FULL_RUN_CLIENT])[0].treeDir;
const CONVERT = path.join(TREE_DIR, 'skills', 'tailor-cv', 'scripts', 'convert.ps1');
// Above convert.ps1's own Word limit (240 s by default), so the script reports a time-out instead of being killed.
const RUN_TIMEOUT_MS = 300000;
const BAD_ARGUMENTS = 2;
const WORD_QUIT_TRIES = 30;
const MISSING_PROGRAM = /needs Microsoft Word|not installed|Neither Microsoft Word nor LibreOffice is installed/;
// a registered Word that fails is a failure of the script, not a missing program
const WORD_FAILED = /Microsoft Word could not be started/;

// The three parts Word and LibreOffice need to open a .docx.
const DOCX_PARTS = {
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Alex Example - Experience</w:t></w:r></w:p></w:body></w:document>',
};

// A job-notes page as a skill writes it: UTF-8, a heading, a list and a table.
const NOTES_HTML = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Job notes</title></head><body>' +
  '<h1>Job notes</h1><ul><li>Requirement: C# – strong</li></ul>' +
  '<table><tr><th>Keyword</th><th>Found</th></tr><tr><td>.NET</td><td>yes</td></tr></table></body></html>';

// A CV with parts its pages do not show: a photo no part uses any more, a comment file, a tracked insertion, a thumbnail
// and a relationship to a missing part. The logo the header shows is not one of them.
const OFFICE_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NAMESPACES = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE_RELATIONSHIPS}"`;
const relationships = entries => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  entries.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE_RELATIONSHIPS}/${type}" Target="${target}"/>`).join('') + '</Relationships>';
const HIDDEN_PARTS = {
  ...DOCX_PARTS,
  'word/document.xml': `<w:document ${NAMESPACES}><w:body><w:p><w:ins w:id="1" w:author="A"><w:r><w:t>Added</w:t></w:r></w:ins></w:p><w:sectPr><w:headerReference w:type="default" r:id="rId2"/></w:sectPr></w:body></w:document>`,
  'word/_rels/document.xml.rels': relationships([['rId2', 'header', 'header1.xml'], ['rId3', 'image', 'media/old.png'], ['rId4', 'comments', 'comments.xml'], ['rId5', 'image', 'media/gone.png']]),
  'word/header1.xml': `<w:hdr ${NAMESPACES}><w:p><w:r><w:pict r:id="rId1"/></w:r></w:p></w:hdr>`,
  'word/_rels/header1.xml.rels': relationships([['rId1', 'image', 'media/logo.png']]),
  'word/comments.xml': `<w:comments ${NAMESPACES}/>`,
  'word/media/old.png': 'old photo',
  'word/media/logo.png': 'logo',
  'docProps/thumbnail.jpeg': 'thumbnail',
};

let testDir;
let docxPath;
let htmlPath;

function runConvert(...argumentList) {
  return runConvertWithEnv({}, ...argumentList);
}

function runConvertWithEnv(extraEnv, ...argumentList) {
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', CONVERT, ...argumentList], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, ...extraEnv } });
}

function skipWhenMissing(t, run) {
  if (run.status === 1 && MISSING_PROGRAM.test(run.stderr) && !WORD_FAILED.test(run.stderr)) {
    t.skip(run.stderr.trim());
    return true;
  }
  return false;
}

function assertPdf(filePath) {
  assert.equal(fs.readFileSync(filePath).subarray(0, 5).toString('latin1'), '%PDF-', `${filePath} is a PDF`);
}

function zipParts(parts, partsDir, zipPath) {
  for (const [name, text] of Object.entries(parts)) {
    fs.mkdirSync(path.dirname(path.join(partsDir, name)), { recursive: true });
    fs.writeFileSync(path.join(partsDir, name), text);
  }
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command',
    '$ErrorActionPreference="Stop"; [IO.Compression.ZipFile]::CreateFromDirectory($env:FIXTURE_PARTS, $env:FIXTURE_DOCX)'],
  { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, FIXTURE_PARTS: partsDir, FIXTURE_DOCX: zipPath } });
}

before(() => {
  testDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'tailor-cv-'));
  docxPath = path.join(testDir, 'CV.docx');
  const zip = zipParts(DOCX_PARTS, path.join(testDir, 'parts'), docxPath);
  // without pwsh the tests that run the script fail by themselves; the checks of its text still run
  if (zip.error?.code !== 'ENOENT') assert.equal(zip.status, 0, zip.stderr);
  htmlPath = path.join(testDir, 'notes.html');
  fs.writeFileSync(htmlPath, NOTES_HTML);
});

function assertDocx(filePath) {
  assert.equal(fs.readFileSync(filePath).subarray(0, 2).toString('latin1'), 'PK', `${filePath} is a zip package`);
}

test('every render\'s convert.ps1 keeps its scratch files in its own client\'s temp folder', () => {
  for (const target of renderClients(ALL_CLIENTS)) {
    const script = fs.readFileSync(path.join(target.treeDir, 'skills', 'tailor-cv', 'scripts', 'convert.ps1'), 'utf8');
    const tempFolders = [...script.matchAll(/Join-Path \$env:TEMP ['"]([^\\'"]+)\\tailor-cv\\/g)].map(match => match[1]);
    assert.deepEqual(tempFolders, [target.tempName], `${target.id}: temp folders ${tempFolders.join(', ')}`);
  }
});

test('the LibreOffice profile address is made by the Uri class, never by joining text (a space in it hangs LibreOffice)', () => {
  const script = fs.readFileSync(CONVERT, 'utf8');
  assert.doesNotMatch(script, /file:\/\//);
  assert.match(script, /\$profileUrl = \[Uri\]::new\(\(Join-Path \$workFolder 'profile'\)\)\.AbsoluteUri/);
});

test('every render has docx-hidden.ps1, and step 8 of its SKILL.md runs it', () => {
  for (const target of renderClients(ALL_CLIENTS)) {
    const skillDir = path.join(target.treeDir, 'skills', 'tailor-cv');
    assert.ok(fs.existsSync(path.join(skillDir, 'scripts', 'docx-hidden.ps1')), `${target.id}: no docx-hidden.ps1`);
    const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
    const checks = skill.slice(skill.indexOf('## 8. Check the CV'), skill.indexOf('## 9. Job document'));
    assert.match(checks, /\/tailor-cv\/scripts\/docx-hidden\.ps1" -Path /, target.id);
  }
});

test('docx-hidden.ps1 names each hidden part of a .docx, passes a clean one and changes neither', t => {
  const script = path.join(TREE_DIR, 'skills', 'tailor-cv', 'scripts', 'docx-hidden.ps1');
  const runHidden = target => spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', script, '-Path', target], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  const hiddenDocx = path.join(testDir, 'hidden.docx');
  const zip = zipParts(HIDDEN_PARTS, path.join(testDir, 'hidden-parts'), hiddenDocx);
  if (zip.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  assert.equal(zip.status, 0, zip.stderr);
  const before = fs.readFileSync(hiddenDocx);

  const found = runHidden(hiddenDocx);
  assert.equal(found.status, 1, found.stderr);
  assert.deepEqual(found.stdout.trim().split(/\r?\n/).sort(), [
    'comments: word/comments.xml',
    'picture no part uses: word/media/old.png',
    'relationship to a missing part: word/_rels/document.xml.rels rId5 -> word/media/gone.png',
    'thumbnail: docProps/thumbnail.jpeg',
    'tracked changes: word/document.xml',
  ]);
  assert.deepEqual(fs.readFileSync(hiddenDocx), before);

  const clean = runHidden(docxPath);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /^Nothing hidden found: /);
  assert.equal(runHidden(path.join(testDir, 'missing.docx')).status, BAD_ARGUMENTS);
  assert.equal(runHidden(htmlPath).status, BAD_ARGUMENTS);
});

test('a missing input file exits 2 with a message', () => {
  const run = runConvert('-In', path.join(testDir, 'missing.docx'), '-Out', path.join(testDir, 'missing.pdf'));
  assert.equal(run.status, BAD_ARGUMENTS);
  assert.match(run.stderr, /Input file not found/);
});

test('an unsupported pair of file types exits 2 and writes nothing', () => {
  const target = path.join(testDir, 'CV.txt');
  const run = runConvert('-In', docxPath, '-Out', target);
  assert.equal(run.status, BAD_ARGUMENTS);
  assert.match(run.stderr, /Only \.docx -> \.pdf, \.pdf -> \.docx and \.html -> \.docx are supported, not \.docx>\.txt/);
  assert.equal(fs.existsSync(target), false);
});

test('.html -> .pdf exits 2 and writes nothing', () => {
  const target = path.join(testDir, 'notes.pdf');
  const run = runConvert('-In', htmlPath, '-Out', target);
  assert.equal(run.status, BAD_ARGUMENTS);
  assert.match(run.stderr, /are supported, not \.html>\.pdf/);
  assert.equal(fs.existsSync(target), false);
});

test('the same file as input and output exits 2', () => {
  const run = runConvert('-In', docxPath, '-Out', docxPath);
  assert.equal(run.status, BAD_ARGUMENTS);
  assert.match(run.stderr, /same file/);
});

test('a missing output folder exits 2', () => {
  const run = runConvert('-In', docxPath, '-Out', path.join(testDir, 'no-such-folder', 'CV.pdf'));
  assert.equal(run.status, BAD_ARGUMENTS);
  assert.match(run.stderr, /Output folder not found/);
});

test('.docx -> .pdf with the default engine, then the PDF back to .docx through Word', t => {
  const pdfPath = path.join(testDir, 'CV-auto.pdf');
  const toPdf = runConvert('-In', docxPath, '-Out', pdfPath);
  if (skipWhenMissing(t, toPdf)) return;
  assert.equal(toPdf.status, 0, toPdf.stderr);
  assertPdf(pdfPath);

  const backPath = path.join(testDir, 'CV-from-pdf.docx');
  const toDocx = runConvert('-In', pdfPath, '-Out', backPath);
  if (skipWhenMissing(t, toDocx)) return;
  assert.equal(toDocx.status, 0, toDocx.stderr);
  assert.equal(fs.readFileSync(backPath).subarray(0, 2).toString('latin1'), 'PK', 'the .docx is a zip package');
});

function processIds(processName) {
  const list = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command',
    `@(Get-Process ${processName} -ErrorAction SilentlyContinue | ForEach-Object Id) -join ","`], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  return list.stdout.trim().split(',').filter(Boolean);
}

test('Word past -TimeoutSeconds exits 1 with a message and leaves no Word or PDF reflow helper of its own running', t => {
  const pdfPath = path.join(testDir, 'CV-for-timeout.pdf');
  const toPdf = runConvert('-In', docxPath, '-Out', pdfPath, '-Engine', 'word');
  if (skipWhenMissing(t, toPdf)) return;
  assert.equal(toPdf.status, 0, toPdf.stderr);

  const wordIdsBefore = processIds('WINWORD');
  const reflowIdsBefore = processIds('PDFREFLOW');
  // Opening a PDF makes Word reflow it, which takes far longer than one second.
  const run = runConvert('-In', pdfPath, '-Out', path.join(testDir, 'CV-timeout.docx'), '-TimeoutSeconds', '1');
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /Microsoft Word did not finish within 1 s and was stopped/);
  assert.deepEqual(processIds('WINWORD').filter(id => !wordIdsBefore.includes(id)), [], 'a Word started by the script is still running');
  // with another Word open the helper is left alone (the next test)
  if (wordIdsBefore.length > 0 || processIds('WINWORD').length > 0) return;
  assert.deepEqual(processIds('PDFREFLOW').filter(id => !reflowIdsBefore.includes(id)), [], 'a PDF reflow helper started by the script is still running');
});

// R4-SKMISC2-02: a document the user opens while a conversion runs can land in the script's Word. The script's functions
// run here with a New-Object that opens a second document in the Word it has just started, and keeps a hold on that Word
// (a second COM reference): the test looks at and ends this one only, never a Word of the user.
test('a Word that holds another document after the conversion stays open and visible; one without is ended', t => {
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    '$tree = [Management.Automation.Language.Parser]::ParseFile($env:CONVERT_SCRIPT, [ref]$null, [ref]$null)',
    'foreach ($statement in $tree.EndBlock.Statements) {',
    "  if ($statement.Extent.Text -like '$WORD_*' -or $statement -is [Management.Automation.Language.FunctionDefinitionAst]) { . ([scriptblock]::Create($statement.Extent.Text)) }",
    '}',
    'function New-Object([string] $ComObject) {',
    '  $word = Microsoft.PowerShell.Utility\\New-Object -ComObject $ComObject',
    "  if ($word.Visible -or $word.Documents.Count -gt 0) { [Console]::Out.WriteLine('handed back an open Word'); exit 0 }",
    '  $script:heldWord = [Runtime.InteropServices.Marshal]::GetUniqueObjectForIUnknown([Runtime.InteropServices.Marshal]::GetIUnknownForObject($word))',
    '  $script:alerts = $word.DisplayAlerts',
    // with text in it: Word drops an untouched blank document when it opens a file
    '  if ($script:addDocument) { $word.Documents.Add().Content.Text = "typed by the user" }',
    '  return $word',
    '}',
    'foreach ($addDocument in $true, $false) {',
    '  $heldWord = $null',
    "  $isConverted = Convert-WithWord -Source $env:FIXTURE_DOCX -Target $env:FIXTURE_PDF -Direction 'docx-to-pdf' -TimeLimitSeconds 200",
    "  if (-not $isConverted) { 'Microsoft Word is not installed'; exit 0 }",
    "  $state = try { \"documents $($heldWord.Documents.Count), visible $($heldWord.Visible), same alerts $($heldWord.DisplayAlerts -eq $alerts)\" } catch { 'ended' }",
    '  "other document $($addDocument): $state"',
    "  if ($state -ne 'ended') { $heldWord.Quit(0) }",
    '}'].join('\n')], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, CONVERT_SCRIPT: CONVERT, FIXTURE_DOCX: docxPath, FIXTURE_PDF: path.join(testDir, 'CV-kept-word.pdf') } });
  if (run.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  assert.equal(run.status, 0, run.stderr);
  if (/not installed|handed back/.test(run.stdout)) return t.skip(run.stdout.trim());
  assert.match(run.stdout, /^other document True: documents 1, visible True, same alerts True\s*$/m);
  assert.match(run.stdout, /^other document False: ended\s*$/m);
});

// The time limit's own command, run with stand-ins for the process commands: Word 11 is the script's, helpers 21 and 22
// started before and after it.
test('the time limit stops the PDF reflow helpers started since its Word only when no other Word is running', t => {
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    '$tree = [Management.Automation.Language.Parser]::ParseFile($env:CONVERT_SCRIPT, [ref]$null, [ref]$null)',
    "$limit = $tree.Find({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Register-WordTimeLimit' }, $true)",
    ". ([scriptblock]::Create($limit.Extent.Text.Replace('[Diagnostics.Process]', '[object]')))",
    'function Start-Process { param($FilePath, $ArgumentList, $WindowStyle, [switch] $PassThru) $ArgumentList[-1] }',
    'function Start-Sleep { }',
    'function Get-Process { param($Name, $Id, $ErrorAction) $script:running | Where-Object { if ($Id) { $_.Id -eq $Id } else { $_.Name -eq $Name } } }',
    'function Stop-Process { param([Parameter(ValueFromPipelineByPropertyName)] $Id, [switch] $Force) process { $script:stopped += $Id; $script:running = @($script:running | Where-Object Id -ne $Id) } }',
    'function New-StandIn($Name, $Id, $Ticks) { [pscustomobject]@{ Name = $Name; Id = $Id; StartTime = [datetime]::new($Ticks) } }',
    "$word = New-StandIn 'WINWORD' 11 500",
    '$command = Register-WordTimeLimit $word 1',
    "foreach ($others in @(), @(New-StandIn 'WINWORD' 12 400)) {",
    "  $running = @($word) + $others + @((New-StandIn 'PDFREFLOW' 21 400), (New-StandIn 'PDFREFLOW' 22 600))",
    '  $stopped = @()',
    '  . ([scriptblock]::Create($command))',
    '  "other Words $($others.Count): stopped $($stopped -join \',\')"',
    '}'].join('\n')], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, CONVERT_SCRIPT: CONVERT } });
  if (run.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^other Words 0: stopped 11,22\s*$/m);
  assert.match(run.stdout, /^other Words 1: stopped 11\s*$/m);
});

test('.docx -> .pdf with LibreOffice', t => {
  const pdfPath = path.join(testDir, 'CV-libreoffice.pdf');
  const run = runConvert('-In', docxPath, '-Out', pdfPath, '-Engine', 'libreoffice');
  if (skipWhenMissing(t, run)) return;
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Converted with LibreOffice/);
  assertPdf(pdfPath);
});

test('.docx -> .pdf with LibreOffice under a TEMP path with a space, # and % moves nothing beside that folder', t => {
  const usersDir = path.join(testDir, 'users');
  const tempDir = path.join(usersDir, 'First Last', 'a#b 50%', 'temp');
  fs.mkdirSync(tempDir, { recursive: true });
  fs.mkdirSync(path.join(usersDir, 'Other'));
  const sentinels = [path.join(usersDir, 'sentinel.txt'), path.join(usersDir, 'Other', 'sentinel.txt'), path.join(usersDir, 'First Last', 'sentinel.txt')];
  for (const sentinel of sentinels) fs.writeFileSync(sentinel, 'kept');
  const pdfPath = path.join(testDir, 'CV-temp-with-space.pdf');
  const run = runConvertWithEnv({ TEMP: tempDir, TMP: tempDir }, '-In', docxPath, '-Out', pdfPath, '-Engine', 'libreoffice');
  if (run.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  if (skipWhenMissing(t, run)) return;
  assert.equal(run.status, 0, run.stderr);
  assertPdf(pdfPath);
  for (const sentinel of sentinels) assert.equal(fs.readFileSync(sentinel, 'utf8'), 'kept');
  assert.deepEqual(fs.readdirSync(usersDir).sort(), ['First Last', 'Other', 'sentinel.txt'], 'no SafeMode or profile folder beside the user folders');
});

// The .docx made from the page is checked by converting it on to a PDF with the same engine: that opens it.
for (const engine of ['auto', 'libreoffice']) {
  test(`.html -> .docx with the ${engine === 'auto' ? 'default engine' : 'LibreOffice engine'}, then that .docx to .pdf`, t => {
    const notesDocx = path.join(testDir, `notes-${engine}.docx`);
    const toDocx = runConvert('-In', htmlPath, '-Out', notesDocx, '-Engine', engine);
    if (skipWhenMissing(t, toDocx)) return;
    assert.equal(toDocx.status, 0, toDocx.stderr);
    if (engine === 'libreoffice') assert.match(toDocx.stdout, /Converted with LibreOffice/);
    assertDocx(notesDocx);

    const notesPdf = path.join(testDir, `notes-${engine}.pdf`);
    const toPdf = runConvert('-In', notesDocx, '-Out', notesPdf, '-Engine', engine);
    assert.equal(toPdf.status, 0, toPdf.stderr);
    assertPdf(notesPdf);
  });
}

function startConvert(...argumentList) {
  return new Promise(resolve => {
    const child = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-File', CONVERT, ...argumentList], { timeout: RUN_TIMEOUT_MS });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('close', status => resolve({ status, stderr }));
    child.on('error', error => resolve({ status: null, stderr: String(error) }));
  });
}

test('two LibreOffice conversions at once both give a PDF (R4-SKMISC2-05)', async t => {
  const targets = ['one', 'two'].map(name => path.join(testDir, `parallel-${name}.pdf`));
  const runs = await Promise.all(targets.map(target => startConvert('-In', docxPath, '-Out', target, '-Engine', 'libreoffice')));
  if (runs.some(run => skipWhenMissing(t, run))) return;
  for (const run of runs) assert.equal(run.status, 0, run.stderr);
  for (const target of targets) assertPdf(target);
});

// A small real program named soffice.com (a script cannot carry that name on Windows) that only sleeps.
test('a LibreOffice past -TimeoutSeconds is stopped, with a message and exit 1 (R4-SKMISC2-06)', t => {
  const compiler = path.join(process.env.WINDIR ?? '', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  if (!fs.existsSync(compiler)) return t.skip('the .NET Framework compiler is not on this PC');
  const folder = fs.mkdtempSync(path.join(testDir, 'sleeper-'));
  const source = path.join(folder, 'sleeper.cs');
  const pidFile = path.join(folder, 'pid.txt');
  fs.writeFileSync(source, 'class Sleeper { static void Main() { System.IO.File.WriteAllText(System.Environment.GetEnvironmentVariable("SLEEPER_PID"), System.Diagnostics.Process.GetCurrentProcess().Id.ToString()); System.Threading.Thread.Sleep(120000); } }');
  const built = spawnSync(compiler, ['/nologo', `/out:${path.join(folder, 'soffice.com')}`, source], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  assert.equal(built.status, 0, built.stdout);
  const pathName = Object.keys(process.env).find(name => name.toUpperCase() === 'PATH');
  const environment = { [pathName]: `${folder}${path.delimiter}${process.env[pathName]}`, SLEEPER_PID: pidFile };
  const run = runConvertWithEnv(environment, '-In', docxPath, '-Out', path.join(folder, 'CV.pdf'), '-Engine', 'libreoffice', '-TimeoutSeconds', '3');
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /LibreOffice did not finish within 3 s and was stopped/);
  const processId = Number(fs.readFileSync(pidFile, 'utf8'));
  assert.throws(() => process.kill(processId, 0), 'the stand-in is no longer running');
});

test('a Word that cannot be started is named with its reason, not as missing (R4-SKMISC2-07)', t => {
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    '$tree = [Management.Automation.Language.Parser]::ParseFile($env:CONVERT_SCRIPT, [ref]$null, [ref]$null)',
    'foreach ($statement in $tree.EndBlock.Statements) {',
    "  if ($statement.Extent.Text -like '$WORD_*' -or $statement -is [Management.Automation.Language.FunctionDefinitionAst]) { . ([scriptblock]::Create($statement.Extent.Text)) }",
    '}',
    'function New-Object { throw "the server said no" }',
    "Convert-WithWord -Source x -Target y -Direction 'docx-to-pdf' -TimeLimitSeconds 5"].join('\n')],
  { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, CONVERT_SCRIPT: CONVERT } });
  if (run.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^False\s*$/);
  assert.match(run.stderr, /Microsoft Word (could not be started: the server said no|is not installed)/);
});

test('a PATH without pwsh still converts with Word and leaves no Word behind (R4-SKMISC2-08)', async t => {
  const found = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', '(Get-Process -Id $PID).Path'], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  if (found.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  const wordIdsBefore = processIds('WINWORD');
  const pathName = Object.keys(process.env).find(name => name.toUpperCase() === 'PATH');
  const environment = { ...process.env, [pathName]: path.join(process.env.WINDIR ?? '', 'System32') };
  const run = spawnSync(found.stdout.trim(), ['-NoProfile', '-NonInteractive', '-File', CONVERT, '-In', docxPath, '-Out', path.join(testDir, 'CV-no-pwsh.pdf'), '-Engine', 'word'],
    { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: environment });
  if (skipWhenMissing(t, run)) return;
  assert.equal(run.status, 0, run.stderr);
  // Word ends a little after it was told to quit
  const left = () => processIds('WINWORD').filter(id => !wordIdsBefore.includes(id));
  for (let tries = 0; tries < WORD_QUIT_TRIES && left().length > 0; tries++) await delay(1000);
  assert.deepEqual(left(), [], 'a Word started by the script is still running');
});

test('a parameter PowerShell itself rejects exits 1, as the script says (R4-SKMISC2-09)', () => {
  assert.equal(runConvert('-In', docxPath).status, 1);
  assert.equal(runConvert('-In', docxPath, '-Out', path.join(testDir, 'x.pdf'), '-TimeoutSeconds', '0').status, 1);
  assert.match(fs.readFileSync(CONVERT, 'utf8'), /PowerShell itself rejected a\s+parameter/);
});

// R4-SKMISC2-08: a time limit that cannot be set up (a refused Start-Process) leaves no hidden Word open. The script's
// functions run here with a Register-WordTimeLimit that throws; the test looks at and ends only the Word it holds.
test('a Word whose time limit cannot be set up is ended (R4-SKMISC2-08)', t => {
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    '$tree = [Management.Automation.Language.Parser]::ParseFile($env:CONVERT_SCRIPT, [ref]$null, [ref]$null)',
    'foreach ($statement in $tree.EndBlock.Statements) {',
    "  if ($statement.Extent.Text -like '$WORD_*' -or $statement -is [Management.Automation.Language.FunctionDefinitionAst]) { . ([scriptblock]::Create($statement.Extent.Text)) }",
    '}',
    'function New-Object([string] $ComObject) {',
    '  $word = Microsoft.PowerShell.Utility\\New-Object -ComObject $ComObject',
    "  if ($word.Visible -or $word.Documents.Count -gt 0) { [Console]::Out.WriteLine('handed back an open Word'); exit 0 }",
    '  $script:heldWord = [Runtime.InteropServices.Marshal]::GetUniqueObjectForIUnknown([Runtime.InteropServices.Marshal]::GetIUnknownForObject($word))',
    '  return $word',
    '}',
    "function Register-WordTimeLimit { throw 'refused' }",
    '$heldWord = $null',
    "try { if (-not (Convert-WithWord -Source $env:FIXTURE_DOCX -Target $env:FIXTURE_PDF -Direction 'docx-to-pdf' -TimeLimitSeconds 200)) { 'Microsoft Word is not installed'; exit 0 } }",
    "catch { \"failed: $($_.Exception.Message)\" }",
    "$state = try { \"documents $($heldWord.Documents.Count)\" } catch { 'ended' }",
    '"Word: $state"',
    "if ($state -ne 'ended') { $heldWord.Quit(0) }"].join('\n')], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, CONVERT_SCRIPT: CONVERT, FIXTURE_DOCX: docxPath, FIXTURE_PDF: path.join(testDir, 'CV-no-limit.pdf') } });
  if (run.error?.code === 'ENOENT') return t.skip('pwsh is not installed');
  assert.equal(run.status, 0, run.stderr);
  if (/not installed|handed back/.test(run.stdout)) return t.skip(run.stdout.trim());
  assert.match(run.stdout, /^failed: refused\s*$/m, run.stdout);
  assert.match(run.stdout, /^Word: ended\s*$/m, run.stdout);
});
