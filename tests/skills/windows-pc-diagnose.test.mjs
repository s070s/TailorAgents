// Checks the skill windows-pc-diagnose's scripts/collect.ps1. Its code is the same in every render except the temp
// folder, so the run happens only against the claude render and every render is checked for its own temp folder.
// The script must run without elevation, exit 0, write one JSON report with every section (ok, or skipped for a reason
// of the PC, never for an error of the script) and change nothing outside the output folder. The tests assert on the
// report's structure and the exit code, never on this PC's event log content. They skip with a reason when pwsh is not
// on the PC or is the Store alias. The jq queries SKILL.md quotes run on a made-up report (skipped without jq).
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
const SECTIONS = ['os', 'systemEvents', 'applicationEvents', 'bootPerformance', 'reliability', 'startupCommands', 'runKeys', 'disks'];
// Windows gives these only to some shells and PCs; the other sections need no elevation, so they must be ok.
const MAY_BE_SKIPPED = ['bootPerformance', 'reliability', 'disks'];
// How PowerShell 7 (English on every Windows) words an error of the script itself, such as a misspelled name.
const SCRIPT_ERROR = /cannot be found on this object|is not recognized as (?:a|the) name of|because it has not been set|on a null-valued expression|does not contain a method named|parameter cannot be found that|Cannot bind|Cannot convert|Cannot index into|Unable to find type|Missing an argument for parameter/;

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

// Loads the script's functions without its run, then reads the queries through a stand-in Get-WinEvent: each id
// answers as named (an event, no events, a failed read). An event's XML is `eventXml`; `call` is the section function.
function readEventSection(answers, { ids = answers.map((_, index) => index), eventXml = '<Event/>', call = "Get-EventSection -LogName 'System'" } = {}) {
  const command = [
    "$ErrorActionPreference = 'Stop'; Set-StrictMode -Version 3.0; $MAX_EVENTS_PER_LOG = 5; $MAX_MESSAGE_LENGTH = 50",
    '$ast = [Management.Automation.Language.Parser]::ParseFile($env:COLLECT_SCRIPT, [ref]$null, [ref]$null)',
    '$ast.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.FunctionDefinitionAst] } | ForEach-Object { . ([scriptblock]::Create($_.Extent.Text)) }',
    "$answers = $env:EVENT_ANSWERS -split ','; $ids = [int[]] ($env:EVENT_IDS -split ',')",
    'function Get-WinEvent { [CmdletBinding()] param($FilterHashtable, $MaxEvents)',
    '  $answer = $answers[$ids.IndexOf($FilterHashtable.Id)]',
    "  if ($answer -eq 'event') { return [pscustomobject]@{ TimeCreated = Get-Date; Id = $FilterHashtable.Id; ProviderName = 'P'; Message = 'm' } | Add-Member -PassThru ScriptMethod ToXml { $env:EVENT_XML } }",
    "  $errorId = if ($answer -eq 'none') { 'NoMatchingEventsFound' } else { 'Other' }",
    "  $PSCmdlet.WriteError([Management.Automation.ErrorRecord]::new([Exception]::new(\"$answer $MaxEvents\"), $errorId, 'NotSpecified', $null)) }",
    "$wanted = @($ids | ForEach-Object { @{ Provider = 'P'; Id = $_ } })",
    `${call} -Wanted $wanted -Since (Get-Date) | ConvertTo-Json -Compress -Depth 5`,
  ].join('\n');
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command],
    { encoding: 'utf8', timeout: RUN_TIMEOUT_MS, env: { ...process.env, COLLECT_SCRIPT: COLLECT, EVENT_ANSWERS: answers.join(','), EVENT_IDS: ids.join(','), EVENT_XML: eventXml } });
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

test('a Kernel-Power 41 in the report has its stop code and power button time, the other events only their message', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const eventXml = '<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event"><EventData><Data Name="BugcheckCode">159</Data>'
    + '<Data Name="BugcheckParameter1">0x3</Data><Data Name="PowerButtonTimestamp">0</Data></EventData></Event>';
  const { status, data } = readEventSection(['event', 'none', 'event'], { ids: [41, 6008, 1001], eventXml });
  assert.equal(status, 'ok');
  const [restart, blueScreen] = [41, 1001].map(id => data.find(event => event.id === id));
  assert.deepEqual([restart.BugcheckCode, restart.PowerButtonTimestamp], ['159', '0']);
  assert.deepEqual(Object.keys(restart).filter(key => !(key in blueScreen)), ['BugcheckCode', 'PowerButtonTimestamp']);
});

test('the boot log gives each start (event 100) and what slowed it (101 to 110), further back than -Days', () => {
  const script = fs.readFileSync(COLLECT, 'utf8');
  assert.match(script, /Provider = 'Microsoft-Windows-Diagnostics-Performance'; Id = 100 \}/);
  assert.match(script, /Provider = 'Microsoft-Windows-Diagnostics-Performance'; Id = 101\.\.110 \}/);
  assert.match(script, /-LogName 'Microsoft-Windows-Diagnostics-Performance\/Operational'/);
  assert.match(script, /\[math\]::Max\(\$Days, \$BOOT_MIN_DAYS\)/);
});

test('a boot event has its durations or the slow part\'s name and delay, never its path', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const fields = { BootTime: '95000', MainPathBootTime: '40000', BootPostBootTime: '55000', Name: 'sync.exe', FriendlyName: 'Sync', TotalTime: '30000', DegradationTime: '20000', Path: 'C:\\Users\\me\\sync.exe' };
  const data = Object.entries(fields).map(([name, value]) => `<Data Name="${name}">${value}</Data>`).join('');
  const eventXml = `<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event"><EventData>${data}</EventData></Event>`;
  const section = readEventSection(['event', 'event'], { ids: [100, 101], eventXml, call: 'Get-BootSection -Elevated $false' });
  assert.equal(section.status, 'ok');
  const [boot, slow] = [100, 101].map(id => section.data.find(event => event.id === id));
  assert.deepEqual([boot.BootTime, boot.MainPathBootTime, boot.BootPostBootTime], ['95000', '40000', '55000']);
  assert.deepEqual([slow.Name, slow.FriendlyName, slow.TotalTime, slow.DegradationTime], ['sync.exe', 'Sync', '30000', '20000']);
  assert.ok(!section.data.some(event => 'Path' in event));
});

test('without elevation an empty or unreadable boot log is skipped, never "no slow start"', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const read = (answers, elevated) => readEventSection(answers, { ids: [100, 101], call: `Get-BootSection -Elevated $${elevated}` });
  const empty = read(['none', 'none'], false);
  assert.equal(empty.status, 'skipped');
  assert.match(empty.reason, /without an elevated prompt/);
  assert.match(read(['denied', 'denied'], false).reason, /without an elevated prompt; denied 5/);
  assert.match(read(['none', 'denied'], false).reason, /without an elevated prompt; P 101: denied 5/);
  assert.deepEqual(read(['none', 'none'], true), { status: 'ok', data: [] });
});

test('the System queries include the hardware errors (WHEA) and the disk errors, so hardware shows beside a driver', () => {
  const script = fs.readFileSync(COLLECT, 'utf8');
  assert.match(script, /@\{ Provider = 'Microsoft-Windows-WHEA-Logger' \}/);
  assert.match(script, /@\{ Provider = 'disk'; Id = 7, 51, 153 \}/);
});

test('the skill makes and checks a restore point in Windows PowerShell, because pwsh has no such commands', () => {
  const commands = [...fs.readFileSync(SKILL, 'utf8').matchAll(/`([^`]*(?:Checkpoint-Computer|Get-ComputerRestorePoint)[^`]*)`/g)].map(match => match[1]);
  assert.equal(commands.length, 2, commands.join(' | '));
  for (const command of commands) assert.match(command, /^powershell\.exe -NoProfile -Command "[^"]+"$/);
});

test('a days value out of range is refused and writes no report', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const run = runCollect('-Days', '0', '-OutDir', outDir);
  assert.equal(run.status, 1);
  assert.match(fs.readFileSync(COLLECT, 'utf8'), /Exit codes: 0 report written, 1 bad arguments/);
  assert.deepEqual(fs.readdirSync(outDir), []);
});

test('an Application Error 1000 names its faulting module from the event data, and no other field (R4-SKWIN-23)', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const eventXml = '<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event"><EventData><Data Name="AppName">app.exe</Data>'
    + '<Data Name="ModuleName">one.dll</Data><Data Name="ModulePath">C:\\Users\\someone\\one.dll</Data></EventData></Event>';
  const { data } = readEventSection(['event', 'event'], { ids: [1000, 1002], eventXml });
  const [crash, hang] = [1000, 1002].map(id => data.find(event => event.id === id));
  assert.equal(crash.module, 'one.dll');
  assert.deepEqual(Object.keys(crash).filter(key => !(key in hang)), ['module']);
});

// What is wrong with one section of a report, or null.
function sectionProblem(name, section) {
  if (!section) return `${name} is missing`;
  const scriptError = [section.reason, ...(section.notRead ?? [])].find(reason => SCRIPT_ERROR.test(reason));
  if (scriptError) return `${name} has a script error: ${scriptError}`;
  if (section.status === 'skipped' && section.reason && MAY_BE_SKIPPED.includes(name)) return null;
  if (section.status !== 'ok') return `${name} is ${section.status}: ${section.reason}`;
  if (!Array.isArray(section.data)) return `${name}.data is not a list`;
  if (name === 'os' && !/^\d+$/.test(section.data[0]?.build)) return 'os has no build number';
  return null;
}

test('the report check refuses a section that a script error skipped, and accepts one that needs elevation or is not on the PC', () => {
  const skipped = reason => ({ status: 'skipped', reason });
  const misspelled = "The property 'Captoin' cannot be found on this object. Verify that the property exists.";
  const unknown = "The term 'Get-Dsik' is not recognized as a name of a cmdlet, function, script file, or executable program.";
  for (const name of SECTIONS) {
    for (const reason of [misspelled, unknown]) assert.match(sectionProblem(name, skipped(reason)) ?? '', /script error/, name);
    const expected = sectionProblem(name, skipped('needs an elevated prompt: Access denied'));
    if (MAY_BE_SKIPPED.includes(name)) assert.equal(expected, null, name);
    else assert.match(expected ?? '', / is skipped: /, name);
  }
  assert.match(sectionProblem('systemEvents', { status: 'ok', data: [], notRead: [`EventLog 6008: ${unknown}`] }) ?? '', /script error/);
  assert.equal(sectionProblem('systemEvents', { status: 'ok', data: [], notRead: ['EventLog 6008: The event log file is corrupted'] }), null);
  assert.equal(sectionProblem('os', { status: 'ok', data: [] }), 'os has no build number');
  assert.equal(sectionProblem('os', { status: 'ok', data: [{ build: '26100' }] }), null);
});

test('runs without elevation, exits 0 and writes a report whose sections are ok, or skipped for a reason of the PC', t => {
  if (pwshMissingReason) return t.skip(pwshMissingReason);
  const run = runCollect('-Days', '1', '-OutDir', outDir);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /report: .*report-\d{8}-\d{6}\.json/);
  const reports = fs.readdirSync(outDir).filter(name => name.endsWith('.json'));
  assert.equal(reports.length, 1);
  const report = JSON.parse(fs.readFileSync(path.join(outDir, reports[0]), 'utf8'));
  assert.equal(typeof report.elevated, 'boolean');
  assert.equal(report.days, 1);
  assert.deepEqual(SECTIONS.map(name => sectionProblem(name, report[name])).filter(Boolean), []);
  // a wrong provider name would only show as a query that was not read
  assert.deepEqual((report.systemEvents.notRead ?? []).filter(line => /^(Microsoft-Windows-WHEA-Logger|disk) /.test(line)), []);
});

test('the jq queries of the skill count the events, name the oldest and the newest time and print no message', t => {
  if (spawnSync('jq', ['--version'], { encoding: 'utf8' }).status !== 0) return t.skip('jq is not available on this PC');
  const event = (id, day, message = 'a long message') => ({ time: `2026-12-${day}T08:00:00.0000000+02:00`, id, message });
  const power = 'Microsoft-Windows-Kernel-Power';
  const restart = (day, BugcheckCode, PowerButtonTimestamp) => ({ ...event(41, day), provider: power, BugcheckCode, PowerButtonTimestamp });
  const from = (provider, id, day) => ({ ...event(id, day), provider });
  const crash = (day, module) => event(1000, day, `Faulting application name: app.exe, version: 1.0\r\nFaulting module name: ${module}, version: 2.0`);
  // Newest first, as collect.ps1 writes them.
  const report = {
    systemEvents: { status: 'ok', data: [restart(25, '159', '0'), from('disk', 153, 25), from('EventLog', 6008, 24), from('Microsoft-Windows-WHEA-Logger', 18, 23), restart(22, '0', '131728546170882432'), restart(20, '0', '0')] },
    applicationEvents: { status: 'ok', data: [event(1002, 26, 'The program app.exe stopped interacting with Windows'), crash(25, 'one.dll'), crash(23, 'two.dll'), event(1000, 22, 'a message in another language'), crash(21, 'one.dll')] },
    bootPerformance: { status: 'ok', data: [
      { ...event(100, 25), BootTime: '300000', MainPathBootTime: '90000', BootPostBootTime: '210000' },
      { ...event(101, 25), Name: 'sync.exe', FriendlyName: 'Sync', DegradationTime: '9000' },
      { ...event(103, 24), Name: 'OldService', DegradationTime: '12000' },
      { ...event(101, 20), Name: 'sync.exe', FriendlyName: 'Sync', DegradationTime: '40000' },
      { ...event(100, 20), BootTime: '60000', MainPathBootTime: '30000', BootPostBootTime: '30000' },
    ] },
  };
  const file = path.join(outDir, 'made-up.json');
  fs.writeFileSync(file, JSON.stringify(report));
  t.after(() => fs.rmSync(file, { force: true }));
  const queries = [...fs.readFileSync(SKILL, 'utf8').matchAll(/`jq '([^']+)' <report>`/g)].map(match => match[1]);
  assert.equal(queries.length, 4, 'the skill quotes four whole jq commands');
  const [system, restarts, application, starts] = queries.map(query => {
    const result = spawnSync('jq', ['-c', query, file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /message|version/, 'a query prints whole events');
    return JSON.parse(result.stdout);
  });
  const time = day => event(0, day).time;
  assert.deepEqual(system, [
    { provider: 'EventLog', id: 6008, count: 1, first: time(24), last: time(24) },
    { provider: power, id: 41, count: 3, first: time(20), last: time(25) },
    { provider: 'Microsoft-Windows-WHEA-Logger', id: 18, count: 1, first: time(23), last: time(23) },
    { provider: 'disk', id: 153, count: 1, first: time(25), last: time(25) },
  ]);
  assert.deepEqual(restarts, [
    { time: time(25), BugcheckCode: '159', PowerButtonTimestamp: '0' },
    { time: time(22), BugcheckCode: '0', PowerButtonTimestamp: '131728546170882432' },
    { time: time(20), BugcheckCode: '0', PowerButtonTimestamp: '0' },
  ]);
  assert.deepEqual(application, [
    { module: 'not named', count: 1, first: time(22), last: time(22) },
    { module: 'one.dll', count: 2, first: time(21), last: time(25) },
    { module: 'two.dll', count: 1, first: time(23), last: time(23) },
  ]);
  assert.deepEqual(starts, {
    boots: ['2026-12-25 300000 90000 210000', '2026-12-20 60000 30000 30000'],
    slow: [
      { name: 'OldService', ids: [103], times: 1, worstMs: 12000 },
      { name: 'sync.exe', ids: [101], times: 2, worstMs: 40000 },
    ],
  });
});
