# Steps only the owner can do

List these with exact clicks or commands, say why (elevation, reboot or GUI), and wait. Section numbers are those of SKILL.md.

- An elevated prompt: Start, type `PowerShell`, right-click, Run as administrator; then the section 3 commands or an approved fix.
- Boot times (`bootPerformance` is `skipped`): in an elevated prompt `pwsh -NoProfile -File "<full path of scripts/collect.ps1>" -OutDir "<folder of the first report>"`, both paths written out; read the new report it names.
- Clean boot: Win+R, `msconfig`, Services tab, tick Hide all Microsoft services, Disable all, then tick the services of security software (antivirus, firewall) again before OK; Startup tab, Open Task Manager, disable the items except those of security software; restart. Name the security software for the owner from the startup items in the report. Undo: Normal startup in the General tab, re-enable, restart.
- Device Manager driver rollback: Win+X, Device Manager, the device, Properties, Driver tab, Roll Back Driver.
- BitLocker recovery prompt: the owner finds the recovery key in their Microsoft account or their records and types it; the agent never reads or prints it. Before BIOS or firmware changes the owner suspends BitLocker (`Suspend-BitLocker -MountPoint C: -RebootCount 1`, elevated).
- A restore point or any repair when the shell is not elevated.
