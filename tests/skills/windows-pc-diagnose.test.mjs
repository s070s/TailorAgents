// Checks the skill windows-pc-diagnose's scripts/collect.ps1. Its code is the same in every render except the temp
// folder, so the run happens only against the claude render and every render is checked for its own temp folder.
// The script must run without elevation, exit 0, write one JSON report with every section (ok or skipped with a
// reason) and change nothing outside the output folder. The tests assert on the report's structure and the exit code,
// never on this PC's event log content. They skip with a reason when pwsh is not on the PC or is the Store alias.
// The jq queries SKILL.md quotes run on a made-up report (skipped without jq).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SCRATCH_BASE, ALL_CLIENTS, FULL_RUN_CLIENT, renderClients } from '../support/rendered-clients.mjs';

const TREE_DIR = renderClients([FULL_RUN_CLIENT])[0].treeDir;
const COLLECT = path.join(TREE_DIR, 'skills', 'windows-pc-diagnose', 'scripts', 'collect.ps1');
const SKILL = path.join(TREE_DIR, 'skills', 'windows-pc-diagnose', 'SKILL.md');
// The event logs and the reliability records are slow to read on a loaded PC with a large log.
const RUN_TIMEOUT_MS = 240000;
const SECTIONS = ['os', 'systemEvents', 'applicationEvents', 'reliability', 'startupCommands', 'runKeys', 'disks'];

let outDir;
let pwshMissingReason = null;

function runCollect(...argumentList) {
  return spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', COLLECT, ...argumentList], { encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
}

before(() => {
  outDir = fs.mkdtempSync(path.join(SCRATCH_BASE, 'windows-pc-diagnose-'));
  const probe = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8', timeout: 60000 });
  if (probe.status !== 0) pwshMissingReason = 'pwsh is not available on this PC';
  else if (process.platform !== 'win32') pwshMissingReason = 'collect.ps1 reads Windows event logs and runs only on Windows';
});

test('every render\'s collect.ps1 writes its report to its own client\'s temp folder', () => {
  for (const target of renderClients(ALL_CLIENTS)) {
    const script = fs.readFileSync(path.join(target.treeDir, 'skills', 'windows-pc-diagnose', 'scripts', 'collect.ps1'), 'utf8');
    const tempFolders = [...script.matchAll(/Join-Path \$env:TEMP ['"]([^\\'"]+)\\windows-pc-diagnose['"]/g)].map(match => match[1]);
    assert.deepEqual(tempFolders, [target.tempName], `${target.id}: temp folders ${tempFolders.join(', ')}`);
  }
});

test('collect.ps1 changes nothing: no write command outside its own report', () => {
  const script = fs.readFileSync(COLLECT, 'utf8');
  const writes = script.match(/\b(Set-ItemProperty|New-ItemProperty|Remove-Item|Remove-ItemProperty|Set-Service|Stop-Service|Start-Service|Stop-Process|reg\s+(add|delete|import)|netsh|DISM|sfc)\b/gi);
  assert.equal(writes, null, `write or repair commands in collect.ps1: ${writes}`);
});

test('collect.ps1 hides no Get-WinEvent error: only "no events found" counts as an empty result', () => {
  const script = fs.readFileSync(COLLECT, 'utf8');
  const calls = script.split(/\r?\n/).filter(line => /^[^#]*Get-WinEvent /.test(line));
  assert.ok(calls.length > 0, 'the script reads the event logs');
  for (const call of calls) assert.match(call, /-ErrorAction Stop\b/);
  assert.match(script, /FullyQualifiedErrorId -like 'NoMatchingEventsFound\*'/);
});

// Loads the script's functions without its run, then reads three queries through a stand-in Get-WinEvent: each id
// answers as named (an event, no events, a failed read).
function readEventSection(answers) {
  const command = [
    "$ErrorActionPreference = 'Stop'; Set-StrictMode -Version 3.0; $MAX_EVENTS_PER_LOG = 5; $MAX_MESSAGE_LENGTH = 50",
    '$ast = [Management.Automation.Language.Parser]::ParseFile($env:COLLECT_SCRIPT, [ref]$null, [ref]$null)',
    '$ast.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.FunctionDefinitionAst] } | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }',
    "$answers = $env:EVENT_ANSWERS -split ','",
    'function Get-WinEvent { [CmdletBinding()] param($FilterHashtable, $MaxEvents)',
    '  $answer = $answers[$FilterHashtable.Id]',
    "  if ($answer -eq 'event') { return [pscustomobject]@{ TimeCreated = Get-Date; Id = $FilterHashtable.Id; ProviderName = 'P'; Message = 'm' } }",
    "  $errorId = if ($answer -eq 'none') { 'NoMatchingEventsFound' } else { 'Other' }",
    "  $PSCmdlet.WriteError([Management.Automation.ErrorRecord]::new([Exception]::new(\"$answer $MaxEvents\"), $errorId, 'NotSpecified', $null)) }",
    "$wanted = @(0..2 | ForEach-Object { @{ Provider = 'P'; Id = $_ } })",
    "Get-EventSection -LogName 'System' -Wanted $wanted -Since (Get-Date) | ConvertTo-Json -Compress -Depth 5",
  ].join('\n');
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command],
    { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, COLLECT_SCRIPT: COLLECT, EVENT_ANSWERS: answers.join(',') } });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('a failed event-log read is never "0 items": some failed queries are listed, all failed queries skip the section', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  assert.deepEqual(readEventSection(['none', 'none', 'none']), { status: 'ok', data: [] });
  const partly = readEventSection(['event', 'none', 'damaged']);
  assert.equal(partly.status, 'ok');
  assert.deepEqual(partly.data.map(event => event.id), [0]);
  assert.deepEqual(partly.notRead, ['P 2: damaged 5']);
  assert.deepEqual(readEventSection(['damaged', 'damaged', 'damaged']), { status: 'skipped', reason: 'damaged 5' });
});

test('a days value out of range is refused and writes no report', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const run = runCollect('-Days', '0', '-OutDir', outDir);
  assert.notEqual(run.status, 0);
  assert.deepEqual(fs.readdirSync(outDir), []);
});

test('runs without elevation, exits 0 and writes a report with every section ok or skipped with a reason', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const run = runCollect('-Days', '1', '-OutDir', outDir);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /report: .*report-\d{8}-\d{6}\.json/);
  const reports = fs.readdirSync(outDir).filter(name => name.endsWith('.json'));
  assert.equal(reports.length, 1);
  const report = JSON.parse(fs.readFileSync(path.join(outDir, reports[0]), 'utf8'));
  assert.equal(typeof report.elevated, 'boolean');
  assert.equal(report.days, 1);
  for (const name of SECTIONS) {
    const section = report[name];
    assert.ok(section, `section ${name} is present`);
    if (section.status === 'ok') assert.ok(Array.isArray(section.data), `${name}.data is a list`);
    else {
      assert.equal(section.status, 'skipped', `${name} status`);
      assert.ok(section.reason, `${name} says why it was skipped`);
    }
  }
});

test('the jq queries of the skill count the events, name the oldest and the newest time and print no message', t => {
  if (spawnSync('jq', ['--version'], { encoding: 'utf8' }).status !== 0) return t.skip('jq is not available on this PC');
  const event = (id, day, message = 'a long message') => ({ time: `2026-12-${day}T08:00:00.0000000+02:00`, id, message });
  const crash = (day, module) => event(1000, day, `Faulting application name: app.exe, version: 1.0\r\nFaulting module name: ${module}, version: 2.0`);
  // Newest first, as collect.ps1 writes them.
  const report = {
    systemEvents: { status: 'ok', data: [event(41, 25), event(6008, 24), event(41, 22), event(41, 20)] },
    applicationEvents: { status: 'ok', data: [event(1002, 26, 'The program app.exe stopped interacting with Windows'), crash(25, 'one.dll'), crash(23, 'two.dll'), event(1000, 22, 'a message in another language'), crash(21, 'one.dll')] },
  };
  const file = path.join(outDir, 'made-up.json');
  fs.writeFileSync(file, JSON.stringify(report));
  t.after(() => fs.rmSync(file, { force: true }));
  const queries = [...fs.readFileSync(SKILL, 'utf8').matchAll(/`jq '([^']+)' <report>`/g)].map(match => match[1]);
  assert.equal(queries.length, 2, 'the skill quotes two whole jq commands');
  const [system, application] = queries.map(query => {
    const result = spawnSync('jq', ['-c', query, file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /message|version/, 'a query prints whole events');
    return JSON.parse(result.stdout);
  });
  const time = day => event(0, day).time;
  assert.deepEqual(system, [{ id: 41, count: 3, first: time(20), last: time(25) }, { id: 6008, count: 1, first: time(24), last: time(24) }]);
  assert.deepEqual(application, [
    { module: 'not named', count: 1, first: time(22), last: time(22) },
    { module: 'one.dll', count: 2, first: time(21), last: time(25) },
    { module: 'two.dll', count: 1, first: time(23), last: time(23) },
  ]);
});
