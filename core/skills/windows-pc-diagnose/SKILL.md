---
name: windows-pc-diagnose
description: Use when Windows crashes, freezes or boots slowly. Not for setup (fresh-pc-setup).
---

# Windows PC diagnosis

Read-only first: collect evidence, name the likely cause from it, and only then propose fixes. Nothing changes on the PC until the owner approves a named fix (see "Fixes").

Neighbours: installs and the toolkit go to skill fresh-pc-setup, shell, encoding and process-kill traps to skill windows-agent-traps, slow Node/npm/builds to skill windows-dev-env.

## 1. Collect (read-only, no elevation)
Run `pwsh -NoProfile -NonInteractive -File "{{agents:skills-dir}}/windows-pc-diagnose/scripts/collect.ps1" -Days 7` (more days for a rare problem). It reads the System log (Kernel-Power 41 = restart without a clean shutdown, EventLog 6008 = unexpected shutdown, BugCheck 1001 = blue screen), the Application log (Application Error 1000 = crash, Application Hang 1002 = freeze), the reliability records (`Win32_ReliabilityRecords`), the startup items (`Win32_StartupCommand` and the Run keys), `Get-PhysicalDisk` health and the OS build. It prints a short summary and the report path (JSON under `{{agents:temp-git-bash}}/windows-pc-diagnose`). A section that needs an elevated prompt or is unavailable says `skipped` with the reason: report it, do not work around it.

## 2. Read the report with filters
Never print the whole report. Query it with `jq`; the three that fit most reports (the events are listed newest first):
- System events per ID: `jq '.systemEvents.data | group_by(.id) | map({id: .[0].id, count: length, first: (map(.time) | min), last: (map(.time) | max)})' <report>`
- What each 41 recorded (see Gotchas): `jq '.systemEvents.data | map(select(.id == 41) | {time, BugcheckCode, PowerButtonTimestamp})' <report>`
- Crashes per faulting module: `jq '.applicationEvents.data | map(select(.id == 1000) | {time, module: (.module // (.message | capture("Faulting module name: (?<m>[^,]+)").m) // "not named")}) | group_by(.module) | map({module: .[0].module, count: length, first: (map(.time) | min), last: (map(.time) | max)})' <report>`; `not named` = the event has no module field and its message is in another language or was cut: print one of them (`.message`) and adapt the pattern.

Look for patterns: the same faulting module or driver, the same time of day, a crash right after a boot or update, a 41 with no 1001 (Gotchas: what it can mean), a disk whose health is not `Healthy`. Cite event IDs and timestamps as the evidence for each claim, and say what the report cannot show.
Privacy: copy only what the diagnosis needs into the summary: no user names, serial numbers or keys. BitLocker recovery keys are never read or printed.

## 3. Read-only health checks
Run before any repair; they change nothing but need an elevated prompt, so the owner runs them (section 5) unless the shell is already elevated: `DISM /Online /Cleanup-Image /CheckHealth`, then `DISM /Online /Cleanup-Image /ScanHealth`, then `sfc /verifynonly`, and `chkdsk <drive>:` without `/f` (reports only). Also read-only: `Get-Volume` (free space), `Get-PhysicalDisk | Get-StorageReliabilityCounter` (wear, errors; may need elevation). `RestoreHealth` and `sfc /scannow` are repairs: they are fixes (section 4).

## 4. Fixes: ask first, rollback first
Present the likely cause, then each fix as one named step: what it changes, why the evidence points to it, its rollback. Run a fix only after the owner approves that step, and prepare its rollback before it runs:
| Fix | Rollback prepared first |
|---|---|
| Registry edit | `reg export "<exact key>" "<temp>\<name>.reg"` of that key (a restore point too for several keys), and a list of every value and key the fix adds; undo = delete exactly those, then `reg import`: the import brings back what was changed or deleted, but leaves added values and keys in place. Never edit without the export. |
| Driver update or rollback | Note the current version (`Get-CimInstance Win32_PnPSignedDriver` filtered to the device) and keep the old package; undo = Device Manager rollback or reinstall that version. |
| Network reset (`netsh winsock reset`, `netsh int ip reset`, `ipconfig /flushdns`) | Save `netsh interface ip dump > <temp>\net.txt`, `netsh winsock show catalog > <temp>\winsock.txt` and the adapter settings first; needs a reboot. Undo of the ip reset = `netsh -f <temp>\net.txt` (IPv4 settings only). The winsock reset has no undo: programs that added their own network provider (some VPN, filter and security software; their entries are in `winsock.txt`) need a repair or reinstall, so name them before the owner approves. The DNS flush needs none. |
| Service start type | Record `(Get-Service <name>).StartupType` in `pwsh` (PowerShell 7): it shows a delayed start as `AutomaticDelayedStart`, while `StartType` and Windows PowerShell 5.1 do not. Undo = `Set-Service <name> -StartupType <old>` in an elevated `pwsh`. |
| Startup item off | Record the item's name, command and location from the report; undo = turn it back on. |
| `DISM /Online /Cleanup-Image /RestoreHealth`, `sfc /scannow` | Restore point first (below); both need an elevated prompt. |

Restore point: `pwsh` has no command for it, so in an elevated prompt run `powershell.exe -NoProfile -Command "Checkpoint-Computer -Description 'Before repair' -RestorePointType MODIFY_SETTINGS"`, then `powershell.exe -NoProfile -Command "Get-ComputerRestorePoint | Select-Object -Last 1"`. Windows makes no point while System Protection is off, and no second one within 24 hours. When the newest point is not the one just made, tell the owner its date, or that there is none, and ask again before the fix.
Hard limits: never disable security software, Windows Update, Defender or BitLocker, and never edit the registry without an export first. Keep a fix to the one the evidence supports; re-run the collector afterwards to compare.

## 5. Steps only the owner can do
List these with exact clicks or commands, say why (elevation, reboot or GUI), and wait:
- An elevated prompt: Start, type `PowerShell`, right-click, Run as administrator; then the section 3 commands or an approved fix.
- Clean boot: Win+R, `msconfig`, Services tab, tick Hide all Microsoft services, Disable all, then tick the services of security software (antivirus, firewall) again before OK; Startup tab, Open Task Manager, disable the items except those of security software; restart. Name the security software for the owner from the startup items in the report. Undo: Normal startup in the General tab, re-enable, restart.
- Device Manager driver rollback: Win+X, Device Manager, the device, Properties, Driver tab, Roll Back Driver.
- BitLocker recovery prompt: the owner finds the recovery key in their Microsoft account or their records and types it; the agent never reads or prints it. Before BIOS or firmware changes the owner suspends BitLocker (`Suspend-BitLocker -MountPoint C: -RebootCount 1`, elevated).
- A restore point or any repair when the shell is not elevated.

## Gotchas
- Kernel-Power 41 only says the PC restarted without a clean shutdown; the cause is in the events before it. A 1001, or a `BugcheckCode` in the 41 that is not 0 (the stop code, in decimal), means a blue screen. With neither, a `PowerButtonTimestamp` that is not 0 means that the power button was held, often to end a freeze, which a driver can cause as well as hardware. With both 0 it was a power loss, a hardware fault, or a freeze or crash that Windows could not record: ask the owner what they saw and did before you name one.
- Event messages vary by Windows language: filter on IDs, providers and the report's own fields (`.module`), not on message text.
- A section that is `skipped` or has `notRead` is not healthy.
- SSD: do not defragment; for TRIM check `fsutil behavior query DisableDeleteNotify` (0 = on, read-only).
