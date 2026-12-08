# Probes a GLL's full balloon in the EASE GLL Viewer: the frequency spectrum (SPL at 10 m,
# AES2 broadband, 1/1 octave) on a grid of meridians and parallels. xargs.txt: line 1 the GLL
# below gll\in (a file with several models as <path>|<model>, as in export.ps1), line 2 the
# output folder below gll\balloon, line 3 meridian step, line 4 parallel step.
$ErrorActionPreference = "Stop"
. "$env:USERPROFILE\gll\tools\lib.ps1"
$a = Get-Content "$env:USERPROFILE\gll\tools\xargs.txt" -Encoding UTF8
$GllRel, $Variant = $a[0].Trim() -split '\|', 2
$Gll = "$env:USERPROFILE\gll\in\" + $GllRel
$Out = "$env:USERPROFILE\gll\balloon\" + $a[1].Trim()
$merStep = [int]$a[2]; $parStep = [int]$a[3]
New-Item -ItemType Directory -Force $Out | Out-Null
$x = "$env:USERPROFILE\gll\x"; New-Item -ItemType Directory -Force $x | Out-Null
$LogFile = "$x\log.txt"
function Log([string]$m) { Add-Content -Path $LogFile -Value $m -Encoding UTF8; Add-Content -Path (Join-Path $Out "probe.log") -Value ("{0}  {1}" -f (Get-Date -Format "HH:mm:ss"), $m) -Encoding UTF8 }
$work = Join-Path $Out "_work"; Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $work | Out-Null
Copy-Item $Gll (Join-Path $work "table.gll"); $workTxt = Join-Path $work "table.txt"
$script:Proc = Start-Process -FilePath $Viewer -ArgumentList "`"$(Join-Path $work 'table.gll')`"" -PassThru
try {
  $main = Wait-For { Main-Window } 90 "viewer"; Start-Sleep 1
  if ($Variant) {
    $box = Combo-With $main $Variant
    if (-not $box) { throw "the GLL offers no model '$Variant'" }
    Select-Item $box $Variant
    Start-Sleep -Milliseconds 600
    $now = [G]::Text((Combo-With (Main-Window) $Variant))
    if ($now -ne $Variant) { throw "model '$Variant' was not taken, the box says '$now'" }
    Log "model $Variant"
  }
  Calc-Balloon
  Menu "Graphs>Frequency Spectrum"
  $deg = [string][char]0xB0
  Wait-For { Combo-With (Main-Window) ("355" + $deg) } 300 "the spectrum view" | Out-Null
  Select-Item (Combo-With (Main-Window) "1/1 Octave") "1/1 Octave"
  $combos = @(Controls (Main-Window) "COMBOBOX" | Where-Object { [G]::IsWindowVisible($_) -and ([G]::Items($_) -contains ("5" + $deg)) })
  $merBox = $combos | Where-Object { [G]::Items($_) -contains ("355" + $deg) } | Select-Object -First 1
  $parBox = $combos | Where-Object { -not ([G]::Items($_) -contains ("355" + $deg)) } | Select-Object -First 1
  Log ("parallels offered: " + ([G]::Items($parBox) -join " "))
  $dirs = @(, @(0, 0))
  for ($par = $parStep; $par -lt 180; $par += $parStep) { for ($mer = 0; $mer -lt 360; $mer += $merStep) { $dirs += , @($mer, $par) } }
  if ([G]::Items($parBox) -contains ("180" + $deg)) { $dirs += , @(0, 180) }
  $n = 0
  foreach ($d in $dirs) {
    $mer = $d[0]; $par = $d[1]
    $target = Join-Path $Out ("spec_m{0}_p{1}.txt" -f $mer, $par)
    $n++
    if (Test-Path $target) { continue }
    Select-Item $merBox ("$mer" + $deg); Select-Item $parBox ("$par" + $deg)
    $want1 = "Mer: $mer" + $deg; $want2 = "Par: $par" + $deg
    Export-Table $workTxt $target { param($h) $h.Contains($want1) -and $h.Contains($want2) -and $h.Contains("(1/1 Octave)") }.GetNewClosure() "spectrum mer $mer par $par"
    if ($n % 25 -eq 0) { Log "$n / $($dirs.Count)" }
  }
  Log "ok $($dirs.Count)"
} catch { Log ("ERROR " + $_.Exception.Message) } finally {
  try { Clear-Dialogs } catch {}
  try { Menu "File>Exit" } catch {}; if (-not $script:Proc.WaitForExit(6000)) { Stop-Process -Id $script:Proc.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
  Log "done"
}
