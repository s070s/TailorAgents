# Steps only the owner can do

List these with exact clicks or commands, say why (elevation, reboot or GUI), and wait. Section numbers are those of SKILL.md.

- An elevated prompt: Start, type `PowerShell`, right-click, Run as administrator; then the section 3 commands or an approved fix.
- Boot times (`bootPerformance` is `skipped`): in an elevated prompt `pwsh -NoProfile -File "<full path of scripts/collect.ps1>" -OutDir "<folder of the first report>"`, both paths written out; read the new report it names.
- Clean boot: Win+R, `msconfig`, Services tab, tick Hide all Microsoft services, Disable all, then tick the services of security software (antivirus, firewall) again before OK; Startup tab, Open Task Manager, disable the items except those of security software; restart. Name the security software for the owner from the startup items in the report. Undo: Normal startup in the General tab, re-enable, restart.
- Device Manager driver rollback: Win+X, Device Manager, the device, Properties, Driver tab, Roll Back Driver.
- BitLocker recovery prompt: the owner finds the recovery key in their Microsoft account or their records and types it; the agent never reads or prints it. Before BIOS or firmware changes the owner suspends BitLocker (`Suspend-BitLocker -MountPoint C: -RebootCount 1`, elevated).
- A restore point or any repair when the shell is not elevated.

## From a blue screen to its driver, and the memory test

When the report names no cause. A dump holds memory of the PC: never upload, attach or print it; copy only the stop code and the module names.

- Dump (owner, elevated): `Get-ChildItem $env:SystemRoot\Minidump` lists them; `Copy-Item $env:SystemRoot\Minidump\<newest>.dmp "<folder of the first report>"` copies one out, that path written out (an elevated prompt's `$env:TEMP` can be another account's). None there: no small dump was written (`$env:SystemRoot\MEMORY.DMP` may hold the last crash). The owner deletes the copy afterwards.
- Driver: WinDbg is the optional toolkit item `windbg` (skill fresh-pc-setup): ask before installing it. Open the copy (File, Open dump file), run `!analyze -v`; `MODULE_NAME` and `IMAGE_NAME` name the suspect. `nt` or `ntkrnlmp.exe` (Windows itself) or a processor name (`GenuineIntel`, `AuthenticAMD`) there names no driver: look in `STACK_TEXT` for a driver that is not from Windows and compare further dumps; when none shows, do the memory test.
- Memory test (owner): save the work, Win+R, `mdsched`, Restart now and check for problems. The result shows after sign-in, and in the System log under the source MemoryDiagnostics-Results.
