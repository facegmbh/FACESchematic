# Starts export.ps1 in the logged-in desktop session and returns at once (Task 10).
#
# The GLL Viewer needs a desktop; a shell that came in over SSH has none. A scheduled task
# with /it runs in the session of the user who is logged in at the screen. Follow the run
# in <Out>\export.log; it ends with a line "done".
#
#   powershell -ExecutionPolicy Bypass -File start.ps1 -List C:\...\glls.txt -Out C:\...\out
param(
  [Parameter(Mandatory = $true)][string]$List,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Limit = 0
)
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
# schtasks allows 261 characters for the command, so the arguments go through a small file.
$cmd = Join-Path $here "run-export.cmd"
$ps32 = "$env:WINDIR\SysWOW64\WindowsPowerShell\v1.0\powershell.exe"
"@echo off`r`n`"$ps32`" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$here\export.ps1`" -List `"$List`" -Out `"$Out`" -Limit $Limit" | Set-Content $cmd -Encoding ASCII
schtasks /create /tn gll-export /tr "`"$cmd`"" /sc once /st 23:59 /it /f | Out-Null
schtasks /run /tn gll-export | Out-Null
"started; follow $Out\export.log"
