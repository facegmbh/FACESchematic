# Probes a GLL in the EASE GLL Viewer direction by direction: the frequency spectrum (SPL at
# 10 m, AES2 broadband, 1/1 octave) on the axis and at a set of meridians and parallels —
# the reference our own directivity model is checked against.
param([string]$Gll, [string]$Out)
$ErrorActionPreference = "Stop"
. "$env:USERPROFILE\gll\tools\lib.ps1"
New-Item -ItemType Directory -Force $Out | Out-Null
$LogFile = Join-Path $Out "probe.log"
function Log([string]$m) { Add-Content -Path $LogFile -Value ("{0}  {1}" -f (Get-Date -Format "HH:mm:ss"), $m) -Encoding UTF8 }
$work = Join-Path $Out "_work"; Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $work | Out-Null
Copy-Item $Gll (Join-Path $work "table.gll"); $workTxt = Join-Path $work "table.txt"
$script:Proc = Start-Process -FilePath $Viewer -ArgumentList "`"$(Join-Path $work 'table.gll')`"" -PassThru
try {
  Wait-For { Main-Window } 90 "viewer" | Out-Null; Start-Sleep 1
  Calc-Balloon
  Menu "Graphs>Frequency Spectrum"
  $deg = [string][char]0xB0
  Wait-For { Combo-With (Main-Window) ("355" + $deg) } 300 "the spectrum view" | Out-Null
  Select-Item (Combo-With (Main-Window) "1/1 Octave") "1/1 Octave"
  $dirs = @(, @(0, 0))
  foreach ($par in 30, 60, 90, 120) { foreach ($mer in 0, 45, 90, 135, 180, 225, 270, 315) { $dirs += , @($mer, $par) } }
  foreach ($d in $dirs) {
    $mer = $d[0]; $par = $d[1]
    # Two boxes offer angles: the one that goes to 355 is the meridian, the other the parallel.
    $combos = @(Controls (Main-Window) "COMBOBOX" | Where-Object { [G]::IsWindowVisible($_) -and ([G]::Items($_) -contains ("5" + $deg)) })
    $merBox = $combos | Where-Object { [G]::Items($_) -contains ("355" + $deg) } | Select-Object -First 1
    $parBox = $combos | Where-Object { -not ([G]::Items($_) -contains ("355" + $deg)) } | Select-Object -First 1
    Select-Item $merBox ("$mer" + $deg); Select-Item $parBox ("$par" + $deg)
    $want1 = "Mer: $mer" + $deg; $want2 = "Par: $par" + $deg
    Export-Table $workTxt (Join-Path $Out ("spec_m{0}_p{1}.txt" -f $mer, $par)) { param($h) $h.Contains($want1) -and $h.Contains($want2) -and $h.Contains("(1/1 Octave)") }.GetNewClosure() "spectrum mer $mer par $par"
  }
  Log "ok"
} catch { Log ("ERROR " + $_.Exception.Message) } finally {
  try { Clear-Dialogs } catch {}
  try { Menu "File>Exit" } catch {}; if (-not $script:Proc.WaitForExit(6000)) { Stop-Process -Id $script:Proc.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
  Log "done"
}
