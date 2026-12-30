// installer/apps.ps1 and the installer's per-PC helpers (drive text, Git Bash lookup, tree copy, GitHub login and Git
// identity checks) with stand-in programs first on PATH. These run outside AGENTS_INSTALL_TEST so the real lookups run
// against the fake winget, npm, mise, claude, gh and git of a scratch home; nothing real is installed or written.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, newHome, newScratchRoot, noPwsh, quotePwsh, removeScratchRoot, runPwsh, scratchEnv, wingetPackages, writeFakeProgram, writeFakeWinget } from './helpers.mjs';
import { renderClient } from '../../tools/render.mjs';

const CLIENTS = ['claude', 'opencode', 'copilot', 'codex'];
const NOTHING_TO_DO_EXIT = -1978335135;

let scratchRoot;

before(() => { scratchRoot = newScratchRoot(); });
after(() => removeScratchRoot(scratchRoot));

// Dot-sources common.ps1 and apps.ps1 with the state install.ps1 gives them, then runs the statements.
function appsScript(layout, statements) {
  return [
    "$ErrorActionPreference = 'Stop'", 'Set-StrictMode -Version 3.0',
    `$RepoDir = ${quotePwsh(REPO_DIR)}`,
    `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'common.ps1'))}`, `. ${quotePwsh(path.join(REPO_DIR, 'installer', 'apps.ps1'))}`,
    '$DryRun = $false', "$Timestamp = '20260101-000000-000-1'",
    '$Counts = [ordered]@{ created = 0; replaced = 0; merged = 0; unchanged = 0 }',
    '$Issues = [System.Collections.Generic.List[string]]::new()', '$ManualSteps = [System.Collections.Generic.List[string]]::new()',
    `$StagingDir = ${quotePwsh(path.join(layout.temp, 'staging'))}`,
    ...statements,
  ].join('\n');
}

function runApps(name, statements, { env = {}, fakes } = {}) {
  const layout = newHome(scratchRoot, name);
  const log = path.join(layout.home, 'calls.log');
  fs.writeFileSync(log, '');
  writeFakeWinget(layout);
  fakes?.(layout);
  const result = runPwsh(['-Command', appsScript(layout, statements)], scratchEnv(layout, { AGENTS_INSTALL_TEST: '', FAKE_LOG: log, FAKE_WINGET_INSTALL_EXIT: '0', FAKE_WINGET_LIST_EXIT: '1', ...env }));
  const calls = fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean);
  return { layout, calls, ...result };
}

const app = (name, package_) => `([ordered]@{ name = '${name}'; package = '${package_}'; command = ''; kind = 'desktop' })`;

test('two missing apps cost one winget export, and an app with only a winget package reads no other source', { skip: noPwsh }, () => {
  const { status, output, calls } = runApps('one-export', [
    `Install-AppPackage ${app('App A', 'Pkg.A')}`, `Install-AppPackage ${app('App B', 'Pkg.B')}`, `Install-AppPackage ${app('App A', 'Pkg.A')}`,
    '"issues=" + $Issues.Count',
  ], {
    env: { FAKE_WINGET_PACKAGES: wingetPackages(['Other.Thing']) },
    fakes: layout => { for (const name of ['npm', 'mise', 'claude']) writeFakeProgram(layout, name, [`echo ${name} %* >> "%FAKE_LOG%"`, 'echo {}']); },
  });
  assert.equal(status, 0, output);
  assert.equal(calls.filter(call => call.startsWith('winget export')).length, 1, calls.join('\n'));
  assert.deepEqual(calls.filter(call => call.startsWith('winget install')).map(call => call.match(/--id (\S+)/)[1]), ['Pkg.A', 'Pkg.B'], 'the third call finds Pkg.A in the cache');
  assert.deepEqual(calls.filter(call => /^(npm|mise|claude) /.test(call)), [], 'no other source is read');
  assert.match(output, /done: winget install Pkg\.A/);
  assert.match(output, /present: App A \(Pkg\.A\)/);
  assert.match(output, /^issues=0$/m);
});

test('a failed winget export is an issue, and the installed app is then found with winget list', { skip: noPwsh }, () => {
  const failing = runApps('export-fails', [
    `$source = Get-AppSource ${app('App Z', 'Pkg.Z')}`, '"source=[$source]"', '$Issues | ForEach-Object { "issue: $_" }',
  ], { env: { FAKE_WINGET_EXPORT_FAIL: '1', FAKE_WINGET_LIST_EXIT: '0' } });
  assert.equal(failing.status, 0, failing.output);
  assert.match(failing.output, /^source=\[winget\]$/m, 'winget list finds it');
  assert.match(failing.output, /issue: winget could not list the installed packages \(exit 1: export broke\)/);
  assert.ok(failing.calls.some(call => /^winget list --id Pkg\.Z -e/.test(call)), failing.calls.join('\n'));
  const absent = runApps('export-fails-absent', [`$source = Get-AppSource ${app('App Z', 'Pkg.Z')}`, '"source=[$source]"'], { env: { FAKE_WINGET_EXPORT_FAIL: '1', FAKE_WINGET_LIST_EXIT: '1' } });
  assert.match(absent.output, /^source=\[\]$/m);
});

test('one winget install helper: --no-upgrade, nothing-to-do codes count as done, a failure keeps winget\'s text', { skip: noPwsh }, () => {
  const done = runApps('winget-nothing-to-do', ['$worked = Invoke-WingetInstall -PackageId Pkg.A -Name "App A"', '"worked=$worked issues=$($Issues.Count) changed=$ProgramChanged"'],
    { env: { FAKE_WINGET_INSTALL_EXIT: String(NOTHING_TO_DO_EXIT), FAKE_WINGET_INSTALL_TEXT: 'already installed' } });
  assert.equal(done.status, 0, done.output);
  assert.match(done.output, /worked=True issues=0 changed=False/, 'already installed is no failure and no change');
  assert.match(done.calls.find(call => call.startsWith('winget install')), /install -e --no-upgrade --id Pkg\.A /);
  const installed = runApps('winget-installed', ['$worked = Invoke-WingetInstall -PackageId Pkg.A -Name "App A"', '"worked=$worked changed=$ProgramChanged"']);
  assert.match(installed.output, /worked=True changed=True/);
  const failed = runApps('winget-failed', ['$worked = Invoke-WingetInstall -PackageId Pkg.A -Name "App A"', '"worked=$worked"', '$Issues | ForEach-Object { "issue: $_" }'],
    { env: { FAKE_WINGET_INSTALL_EXIT: '-1978335212', FAKE_WINGET_INSTALL_TEXT: 'No package found matching input criteria.' } });
  assert.match(failed.output, /worked=False/);
  assert.match(failed.output, /issue: App A install failed \(exit -1978335212\): No package found matching input criteria\.$/m);
  // winget prints a long license notice before its reason (a Store package that needs administrator rights): the
  // issue keeps the end of the text, where the reason is
  const preamble = 'Found ChatGPT [OpenAI.ChatGPT] Version 1 This application is licensed to you by its owner. Microsoft is not responsible for, nor does it grant any licenses to, third-party packages. Successfully verified installer hash Starting package install...';
  const reason = 'Installer failed with exit code: 0x80073d28 : The package installation failed because administrator privileges are required.';
  const late = runApps('winget-failed-late-reason', ['[void](Invoke-WingetInstall -PackageId Pkg.A -Name "App A")', '$Issues | ForEach-Object { "issue: $_" }'],
    { env: { FAKE_WINGET_INSTALL_EXIT: '-2147009240', FAKE_WINGET_INSTALL_TEXT: `${preamble} ${reason}` } });
  assert.match(late.output, /issue: App A install failed \(exit -2147009240\): .*administrator privileges are required\.$/m);
});

test('Invoke-WingetInstall refreshes the session PATH after a done install, also for "nothing to do", not after a failure (I5-02)', { skip: noPwsh }, () => {
  const statements = ['function Add-RegistryPathToSession { $script:Refreshes++ }', '$Refreshes = 0', '[void](Invoke-WingetInstall -PackageId Pkg.A -Name "App A")', '"refreshes=$Refreshes"'];
  assert.match(runApps('path-refresh-installed', statements).output, /^refreshes=1$/m);
  assert.match(runApps('path-refresh-nothing', statements, { env: { FAKE_WINGET_INSTALL_EXIT: String(NOTHING_TO_DO_EXIT) } }).output, /^refreshes=1$/m);
  assert.match(runApps('path-refresh-failed', statements, { env: { FAKE_WINGET_INSTALL_EXIT: '-1978335212' } }).output, /^refreshes=0$/m);
});

test('the claude plugin list is read once per run: the inventory keeps it for Install-Plugin (I5-03)', { skip: noPwsh }, () => {
  const { status, output, calls } = runApps('plugin-list-once', [
    '[void](Get-InstalledPackage -Toolkit)', '[void](Get-InstalledPackage -Toolkit)',
    '"kept=$(@($InstalledPluginList).Count) first=$($InstalledPluginList[0][\'id\']) enabled=$($InstalledPluginList[0][\'enabled\'])"',
  ], {
    fakes: layout => {
      writeFakeProgram(layout, 'claude', ['echo claude %* >> "%FAKE_LOG%"', 'echo [{"id":"a@m","scope":"user","enabled":false}]']);
      for (const name of ['npm', 'mise']) writeFakeProgram(layout, name, [`echo ${name} %* >> "%FAKE_LOG%"`, 'echo {}']);
    },
  });
  assert.equal(status, 0, output);
  assert.equal(calls.filter(call => call.startsWith('claude plugin list')).length, 1, calls.join('\n'));
  assert.match(output, /^kept=1 first=a@m enabled=False$/m);
});

test('no client keeps its own winget install call: every program goes through Invoke-WingetInstall', () => {
  for (const client of CLIENTS) {
    const text = fs.readFileSync(path.join(REPO_DIR, 'clients', client, 'install.ps1'), 'utf8');
    assert.ok(!/&\s*winget\s+install/.test(text), `${client}/install.ps1 calls winget install itself`);
  }
  assert.equal(CLIENTS.filter(client => fs.readFileSync(path.join(REPO_DIR, 'clients', client, 'install.ps1'), 'utf8').includes('Install-MissingProgram')).length >= 3, true);
});

test('an npm program counts as running only when its package folder ends at a slash', { skip: noPwsh }, () => {
  const { status, output } = runApps('running-npm', [
    'function Get-CimInstance { [pscustomobject]@{ CommandLine = "node C:\\Users\\a\\node_modules\\@github\\copilot-sdk\\x.js"; ProcessId = 11 }; [pscustomobject]@{ CommandLine = "node C:\\Users\\a\\node_modules\\@github\\copilot\\index.js --x"; ProcessId = 22 } }',
    '(Get-RunningNpmProgram @("@github/copilot")) -join "|"',
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^node @github\/copilot \(PID 22\)$/m);
  assert.ok(!output.includes('PID 11'), output);
});

test('a process list that cannot be read, or a command line that is withheld, is named and not taken for closed', { skip: noPwsh }, () => {
  const { status, output } = runApps('unchecked-npm', [
    'function Get-CimInstance { throw "the service is stopped" }',
    '"failed=$(@(Get-RunningNpmProgram @("@github/copilot")) -join "|")"',
    'function Get-CimInstance { [pscustomobject]@{ CommandLine = $null; ProcessId = 33 } }',
    '$withheld = @(Get-RunningNpmProgram @("@github/copilot", "@openai/codex"))', '"withheld=$($withheld -join "|")"',
    '"reason=$(Get-BusyReason $withheld)"', '"mixed=$(Get-BusyReason @($withheld + "codex (PID 5)"))"',
    'function Get-CimInstance { [pscustomobject]@{ CommandLine = "node C:\\other\\server.js"; ProcessId = 44 } }',
    '"others=$(@(Get-RunningNpmProgram @("@github/copilot")).Count)"',
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^failed=node cannot be checked: the process list could not be read \(the service is stopped\)/m);
  assert.match(output, /^withheld=node \(PID 33\) cannot be checked: run uninstall\.ps1 from an elevated terminal, or close it\r?$/m);
  assert.match(output, /^reason=whether it runs is not known \(node \(PID 33\) cannot be checked/m);
  assert.match(output, /^mixed=it is running \(codex \(PID 5\)\); node \(PID 33\) cannot be checked/m);
  assert.match(output, /^others=0\r?$/m);
});

test('the drive summary comes from CIM and reads like the Storage module\'s', { skip: noPwsh }, t => {
  const { status, output } = runApps('drives', [
    'if (-not (Get-Command Get-PhysicalDisk -ErrorAction SilentlyContinue)) { "no storage module"; return }',
    '$old = (@(foreach ($disk in @(Get-PhysicalDisk)) { $kind = Get-DriveKind $disk; foreach ($partition in @(Get-Partition -DiskNumber $disk.DeviceId -ErrorAction SilentlyContinue | Where-Object DriveLetter)) { "$($partition.DriveLetter): $kind" } }) | Sort-Object) -join ", "',
    '$new = Get-DriveSummary', '"old=$old"', '"new=$new"',
  ]);
  assert.equal(status, 0, output);
  if (output.includes('no storage module')) return t.skip('this PC has no storage module');
  const old = output.match(/^old=(.*)$/m)[1];
  assert.equal(output.match(/^new=(.*)$/m)[1], old);
  assert.match(old, /^[A-Z]: .+/);
});

test('Git Bash is found next to the git a shim leads to, without Program Files or a bash beside the shim', { skip: noPwsh }, t => {
  const realGit = spawnSync('git', ['--exec-path'], { encoding: 'utf8' });
  const execPath = (realGit.stdout || '').trim();
  const realBash = execPath ? path.resolve(execPath, '..', '..', '..', 'bin', 'bash.exe') : '';
  if (!realBash || !fs.existsSync(realBash)) return t.skip('Git Bash is not on this PC');
  const layout = newHome(scratchRoot, 'git-shim');
  const shimFolder = path.join(layout.home, 'scoop', 'shims');
  fs.mkdirSync(shimFolder, { recursive: true });
  // a shim that forwards to the real git, like Scoop's: nothing named bin\bash.exe sits above it
  fs.writeFileSync(path.join(shimFolder, 'git.cmd'), `@echo off\r\n"${path.resolve(execPath, '..', '..', '..', 'cmd', 'git.exe')}" %*\r\n`);
  const pwshHome = spawnSync('pwsh', ['-NoProfile', '-Command', '$PSHOME'], { encoding: 'utf8' }).stdout.trim();
  const script = appsScript(layout, ['Get-GitBashPath']);
  const env = { ...scratchEnv(layout, { AGENTS_INSTALL_TEST: '', ProgramFiles: path.join(layout.home, 'no-program-files') }), PATH: `${shimFolder};${path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')}` };
  const result = runPwsh(['-Command', script], env, { pwsh: path.join(pwshHome, 'pwsh.exe') });
  assert.equal(result.status, 0, result.output);
  assert.equal(path.resolve(result.output.trim()).toLowerCase(), path.resolve(realBash).toLowerCase());
});

test('the closing GitHub login step is asked for only when gh is signed out or git has no credential helper', { skip: noPwsh }, () => {
  const scenarios = [['signed in with a helper', '0', 'manager', true], ['signed out', '1', 'manager', false], ['signed in, no helper', '0', '', false]];
  for (const [label, ghExit, helper, expected] of scenarios) {
    const { status, output } = runApps(`gh-login-${expected}-${ghExit}-${helper.length}`, ['"done=" + (Test-GitHubLoginDone)'], {
      fakes: layout => {
        writeFakeProgram(layout, 'gh', [`exit /b ${ghExit}`]);
        writeFakeProgram(layout, 'git', helper ? [`echo ${helper}`] : ['exit /b 1']);
      },
    });
    assert.equal(status, 0, `${label}: ${output}`);
    assert.match(output, new RegExp(`^done=${expected ? 'True' : 'False'}$`, 'm'), label);
  }
});

test('the closing Git identity step names what Git lacks, and is left out when name and e-mail are set or in a test install', { skip: noPwsh }, () => {
  const identityStep = (label, setKeys, env = {}) => {
    const { status, output } = runApps(`git-identity-${label}`, ['"step=" + (Get-GitIdentityStep)'], {
      env,
      // called as: git -C <home> config --get <key>
      fakes: layout => writeFakeProgram(layout, 'git', [...setKeys.map(key => `if "%~5"=="${key}" (echo a value& exit /b 0)`), 'exit /b 1']),
    });
    assert.equal(status, 0, `${label}: ${output}`);
    return output.match(/^step=(.*?)\r?$/m)[1];
  };
  const nameCommand = '`git config --global user.name "Your Name"`';
  const emailCommand = '`git config --global user.email "you@example.com"`';
  const nothingSet = identityStep('empty', []);
  assert.ok(nothingSet.includes(`${nameCommand} and ${emailCommand}`), nothingSet);
  assert.match(nothingSet, /noreply/);
  const emailMissing = identityStep('no-email', ['user.name']);
  assert.ok(emailMissing.includes(emailCommand) && !emailMissing.includes('user.name'), emailMissing);
  const nameMissing = identityStep('no-name', ['user.email']);
  assert.ok(nameMissing.includes(nameCommand) && !/user\.email|noreply/.test(nameMissing), nameMissing);
  assert.equal(identityStep('set', ['user.name', 'user.email']), '');
  assert.equal(identityStep('test-install', [], { AGENTS_INSTALL_TEST: '1' }), '');
});

test('Copy-TreeFile records the source hash once, counts, and compares lengths before hashing', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'copy-tree-file');
  const source = path.join(layout.home, 'source.txt');
  const target = path.join(layout.home, 'out', 'target.txt');
  fs.writeFileSync(source, 'one\n');
  const { status, output } = runApps('copy-tree-file', [
    '$record = [ordered]@{}',
    `Copy-TreeFile -SourcePath ${quotePwsh(source)} -TargetPath ${quotePwsh(target)} -Label t -Record $record -RecordKey first`,
    '$hash = $record["first"]', '"first=$hash"',
    `Copy-TreeFile -SourcePath ${quotePwsh(source)} -TargetPath ${quotePwsh(target)} -Label t -Record $record -RecordKey again`,
    '"same=$($record["again"] -eq $hash)"', `[IO.File]::WriteAllText(${quotePwsh(target)}, 'two\n')`,
    `Copy-TreeFile -SourcePath ${quotePwsh(source)} -TargetPath ${quotePwsh(target)} -Label t -Record $record -RecordKey third`,
    '"counts=$($Counts.created),$($Counts.replaced),$($Counts.unchanged)"',
    `"hashOfTarget=$((Get-FileHash -LiteralPath ${quotePwsh(target)} -Algorithm SHA256).Hash -eq $hash)"`,
    `"files=$((Get-ChildItem -LiteralPath ${quotePwsh(path.dirname(target))} -Name | Sort-Object) -join ',')"`,
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^first=[0-9A-F]{64}$/m);
  assert.match(output, /^same=True$/m);
  assert.match(output, /^counts=1,1,1$/m);
  assert.match(output, /^hashOfTarget=True$/m);
  assert.match(output, /^files=target\.txt,target\.txt\.bak-20260101-000000-000-1$/m);
});

test('a path put into a bash double-quoted hook command is escaped only where bash would read it as syntax', { skip: noPwsh }, () => {
  const { status, output } = runApps('bash-quote', [
    '"1=" + (ConvertTo-BashDoubleQuoted \'C:/Users/a$b/x\')', '"2=" + (ConvertTo-BashDoubleQuoted \'C:/a`b"c\')',
    '"3=" + (ConvertTo-BashDoubleQuoted \'C:\\Users\\me\\bin\')', '"4=" + (ConvertTo-BashDoubleQuoted \'C:\\a\\$b\')',
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^1=C:\/Users\/a\\\$b\/x$/m);
  assert.match(output, /^2=C:\/a\\`b\\"c$/m);
  assert.match(output, /^3=C:\\Users\\me\\bin$/m, 'a backslash before an ordinary character stays');
  assert.match(output, /^4=C:\\a\\\\\\\$b$/m, 'a backslash before a dollar sign is doubled, the dollar sign escaped');
});

test('the toolkit step passes setup.ps1\'s "toolkit changed" line on as a program change, and only that line', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'toolkit-marker');
  const quiet = path.join(layout.home, 'quiet-setup.ps1');
  const changed = path.join(layout.home, 'changed-setup.ps1');
  fs.writeFileSync(quiet, "'ok: git config --global core.longpaths \"true\" (when not set)'\n'setup complete'\n");
  fs.writeFileSync(changed, "'ok: winget install Pkg.A'\n'toolkit changed: programs, PATH or shell profiles'\n'setup complete'\n");
  const { status, output } = runApps('toolkit-marker', [
    'function Add-RegistryPathToSession { }',
    `Install-Toolkit -SetupScript ${quotePwsh(quiet)} -ToolIds @('git')`, '"after-quiet=$ProgramChanged"',
    `Install-Toolkit -SetupScript ${quotePwsh(changed)} -ToolIds @('git')`, '"after-changed=$ProgramChanged"',
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^after-quiet=False$/m);
  assert.match(output, /^after-changed=True$/m);
  assert.match(output, /^setup complete$/m, 'the toolkit output still reaches the log');
});

test('the names of the tools this PC has come one by one, also with none or one of them', { skip: noPwsh }, () => {
  const result = runApps('toolkit-names', [
    '$found = [System.Collections.Generic.List[object]]::new()',
    'function Get-ToolkitCandidate { return , $found }',
    '$counts = foreach ($id in "", "jq", "fd") { if ($id) { $found.Add([ordered]@{ name = $id }) }; @(Get-ToolkitName).Count }',
    'Write-Output "counts: $($counts -join \' \')"',
    'Write-Output "names: $(@(Get-ToolkitName) -join \' \')"',
  ]);
  assert.match(result.output, /^counts: 0 1 2\r?$/m, result.output);
  assert.match(result.output, /^names: jq fd\r?$/m, result.output);
});

// What a run of the toolkit step records as installed: listed before with `before` (packages, unreadable sources), after with `after`.
function recordedTools(name, before, after) {
  // the skill as rendered: the repo's copy holds the blocks each client fills in
  const skill = path.join(scratchRoot, 'rendered-skill');
  if (!fs.existsSync(skill)) {
    const rendered = renderClient('claude');
    fs.mkdirSync(path.join(skill, 'scripts'), { recursive: true });
    for (const file of ['inventory.json', 'scripts/inventory.ps1', 'scripts/shared.ps1']) fs.writeFileSync(path.join(skill, file), rendered.get(`skills/fresh-pc-setup/${file}`));
  }
  const layout = newHome(scratchRoot, `${name}-record`);
  const selection = path.join(layout.home, 'selection.json');
  fs.writeFileSync(selection, '{ "chosen": [] }\n');
  const result = runApps(name, [
    ...['inventory.ps1', 'shared.ps1'].map(file => `. ${quotePwsh(path.join(skill, 'scripts', file))}`),
    `$Inventory = Read-JsonFile ${quotePwsh(path.join(skill, 'inventory.json'))}`, `$SelectionPath = ${quotePwsh(selection)}`,
    '$presentBefore = Get-ToolkitName', '$unlistedKinds = Get-UnlistedToolKind',
    `$env:AGENTS_TEST_INSTALLED_PACKAGES = ${quotePwsh(after)}`, '$env:AGENTS_TEST_UNREADABLE_SOURCES = ""',
    'Save-NewToolRecord $presentBefore $unlistedKinds',
  ], { env: { AGENTS_INSTALL_TEST: '1', AGENTS_TEST_INSTALLED_PACKAGES: before.packages, AGENTS_TEST_UNREADABLE_SOURCES: before.unreadable || '' } });
  assert.equal(result.status, 0, result.output);
  return { output: result.output, installed: JSON.parse(fs.readFileSync(selection, 'utf8')).installed };
}

// A listing that failed before the toolkit step made every tool the PC had look new, so uninstall "all" took them.
test('only a tool that was surely absent before the toolkit step is recorded as installed by it (R5-INST-02)', { skip: noPwsh }, () => {
  const plain = recordedTools('record-new', { packages: 'Git.Git' }, 'Git.Git,jdx.mise,mise:node,psmodule:PSScriptAnalyzer');
  assert.deepEqual(plain.installed.sort(), ['mise', 'node', 'psscriptanalyzer']);
  const noWinget = recordedTools('record-winget-failed', { packages: '', unreadable: 'winget,mise' }, 'Git.Git,jdx.mise,mise:node,psmodule:PSScriptAnalyzer');
  assert.deepEqual(noWinget.installed, ['psscriptanalyzer']);
  assert.match(noWinget.output, /^note: git, mise, node (?:was|were) not recorded as installed by the set-up: what winget, mise had installed before could not be listed/m);
  const noMise = recordedTools('record-mise-failed', { packages: 'jdx.mise', unreadable: 'mise' }, 'jdx.mise,mise:node,sharkdp.fd');
  assert.deepEqual(noMise.installed, ['fd']);
  const freshPc = recordedTools('record-no-mise', { packages: '', unreadable: 'mise,npm' }, 'jdx.mise,mise:node');
  assert.deepEqual(freshPc.installed.sort(), ['mise', 'node'], 'without mise there was no mise tool to miss');
});

test('a toolkit step that installed nothing leaves no empty record, and a plugin is not its work (R5-INST-01)', { skip: noPwsh }, () => {
  assert.equal(recordedTools('record-nothing', { packages: 'Git.Git' }, 'Git.Git').installed, undefined);
});

test('Write-Utf8LfFile replaces a file whole and leaves no temp file behind', { skip: noPwsh }, () => {
  const layout = newHome(scratchRoot, 'atomic-write');
  const target = path.join(layout.home, 'data', 'a.json');
  const { status, output } = runApps('atomic-write', [
    `Write-Utf8LfFile ${quotePwsh(target)} "first\`r\`n"`, `Write-Utf8LfFile ${quotePwsh(target)} "second\`r\`n"`,
    `"files=$((Get-ChildItem -LiteralPath ${quotePwsh(path.dirname(target))} -Name) -join ',')"`, `"text=$([IO.File]::ReadAllText(${quotePwsh(target)}).Replace("\`n", '|'))"`,
  ]);
  assert.equal(status, 0, output);
  assert.match(output, /^files=a\.json$/m);
  assert.match(output, /^text=second\|$/m);
});

test('a winget install that a restart finishes is done, with a step to restart (R4-ININSTALL-06)', { skip: noPwsh }, () => {
  const { status, output } = runApps('winget-restart', [
    'function Add-RegistryPathToSession { $script:Refreshes++ }', '$Refreshes = 0',
    '$worked = Invoke-WingetInstall -PackageId Pkg.A -Name "App A"',
    '"worked=$worked issues=$($Issues.Count) changed=$ProgramChanged refreshes=$Refreshes"', '$ManualSteps',
  ], { env: { FAKE_WINGET_INSTALL_EXIT: '-1978334967' } });
  assert.equal(status, 0, output);
  assert.match(output, /worked=True issues=0 changed=True refreshes=1/);
  assert.equal(output.split(/\r?\n/).filter(line => line === 'restart Windows to finish installing App A').length, 1, output);
});

test('without winget a dry run names no winget command, only the step to do by hand (R4-ININSTALL-11)', { skip: noPwsh }, () => {
  const { status, output } = runApps('dry-run-no-winget', [
    'function Get-Command { param($Name, $CommandType, $ErrorAction) }', '$DryRun = $true',
    `Install-AppPackage ${app('App A', 'Pkg.A')}`, '$ManualSteps',
  ]);
  assert.equal(status, 0, output);
  assert.doesNotMatch(output, /dry-run: winget install/);
  assert.match(output, /^install App A \(winget install -e --id Pkg\.A once winget is available\)/m);
});
