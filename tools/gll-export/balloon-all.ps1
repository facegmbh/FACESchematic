# Runs balloon.ps1 for every line of gll\tools\balloon-list.txt, one after the other — a night's
# work for a whole maker library (about 10 min per model on a 10° x 15° grid). A line is
#   <GLL below gll\in>[|<model>];<output folder below gll\balloon>
# A folder whose probe.log already ends in "ok" is skipped, and balloon.ps1 itself skips every
# table it already has: after an interruption just start this again. Progress: gll\balloon\all.log,
# one line per model with its result; the last line is "all done".
$ErrorActionPreference = "Stop"
$tools = "$env:USERPROFILE\gll\tools"
$root = "$env:USERPROFILE\gll\balloon"
$all = Join-Path $root "all.log"
New-Item -ItemType Directory -Force $root | Out-Null
function Note([string]$m) { Add-Content -Path $all -Value ("{0}  {1}" -f (Get-Date -Format "dd.MM. HH:mm:ss"), $m) -Encoding UTF8 }
$ps = "$env:WINDIR\SysWOW64\WindowsPowerShell\v1.0\powershell.exe"
$lines = @(Get-Content (Join-Path $tools "balloon-list.txt") -Encoding UTF8 | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith("#") })
Note "start, $($lines.Count) models"
$i = 0
foreach ($line in $lines) {
  $i++
  $gll, $folder = $line -split ';', 2
  $log = Join-Path (Join-Path $root $folder) "probe.log"
  if ((Test-Path $log) -and ((Get-Content $log -Encoding UTF8) -match '  ok \d+$')) { Note "$i/$($lines.Count) skip $folder (done before)"; continue }
  @($gll, $folder, "10", "15") | Set-Content (Join-Path $tools "xargs.txt") -Encoding UTF8
  $t0 = Get-Date
  & $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools "balloon.ps1") | Out-Null
  $tail = if (Test-Path $log) { (Get-Content $log -Encoding UTF8 | Where-Object { $_ -match '  (ok \d+|ERROR .*)$' } | Select-Object -Last 1) } else { "no log" }
  Note ("{0}/{1} {2}: {3} ({4:N0} min)" -f $i, $lines.Count, $folder, ($tail -replace '^\S+\s+', ''), ((Get-Date) - $t0).TotalMinutes)
}
Note "all done"
