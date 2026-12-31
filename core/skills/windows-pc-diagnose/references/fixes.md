# Fixes and their rollbacks

Section numbers are those of SKILL.md. Its restore point commands and hard limits apply to every row.

| Fix | Rollback prepared first |
|---|---|
| Registry edit | `reg export "<exact key>" "<temp>\<name>.reg"` of that key (a restore point too for several keys), and a list of every value and key the fix adds; undo = delete exactly those, then `reg import`: the import brings back what was changed or deleted, but leaves added values and keys in place. Never edit without the export. |
| Driver update or rollback | Note the current version (`Get-CimInstance Win32_PnPSignedDriver` filtered to the device) and keep the old package; undo = Device Manager rollback or reinstall that version. |
| Network reset (`netsh winsock reset`, `netsh int ip reset`, `ipconfig /flushdns`) | Save `netsh interface ip dump > <temp>\net.txt`, `netsh winsock show catalog > <temp>\winsock.txt` and the adapter settings first; needs a reboot. Undo of the ip reset = `netsh -f <temp>\net.txt` (IPv4 settings only). The winsock reset has no undo: programs that added their own network provider (some VPN, filter and security software; their entries are in `winsock.txt`) need a repair or reinstall, so name them before the owner approves. The DNS flush needs none. |
| Service start type | Record `(Get-Service <name>).StartupType` in `pwsh` (PowerShell 7): it shows a delayed start as `AutomaticDelayedStart`, while `StartType` and Windows PowerShell 5.1 do not. Undo = `Set-Service <name> -StartupType <old>` in an elevated `pwsh`. |
| Startup item off | Record the item's name, command and location from the report; undo = turn it back on. |
| `DISM /Online /Cleanup-Image /RestoreHealth`, `sfc /scannow` | Restore point first (SKILL.md section 4); both need an elevated prompt. |
