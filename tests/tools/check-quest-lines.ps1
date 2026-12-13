# Usage: check-quest-lines.ps1 QUEST_DIR [GROUP...]: in-chapter dependency lines that cross, or pass
# within 16 px of a quest that isn't one of their ends.
param([string]$QuestDir, [string[]]$Only)
$qm = @{}
foreach ($f in Get-ChildItem $QuestDir -Recurse -Filter *.json) { $j = Get-Content $f.FullName -Raw | ConvertFrom-Json; $g = @($j.display.groups.PSObject.Properties)[0]; $qm[$f.BaseName] = [pscustomobject]@{ G = $g.Name; X = [double]$g.Value.position[0]; Y = [double]$g.Value.position[1]; D = @($j.dependencies) } }
function Get-Orient($p, $r, $s) { ($r.X - $p.X) * ($s.Y - $p.Y) - ($r.Y - $p.Y) * ($s.X - $p.X) }
function Test-Cross($a, $b, $c, $d) { ((Get-Orient $c $d $a) * (Get-Orient $c $d $b) -lt 0) -and ((Get-Orient $a $b $c) * (Get-Orient $a $b $d) -lt 0) }
function Get-Dist($p, $a, $b) {
  $dx = $b.X - $a.X; $dy = $b.Y - $a.Y
  [double]$t = (($p.X - $a.X) * $dx + ($p.Y - $a.Y) * $dy) / ($dx * $dx + $dy * $dy)
  if ($t -lt 0.0) { $t = 0.0 } elseif ($t -gt 1.0) { $t = 1.0 }
  [Math]::Sqrt([Math]::Pow($a.X + $t * $dx - $p.X, 2) + [Math]::Pow($a.Y + $t * $dy - $p.Y, 2)) }
$groups = @($qm.Values | ForEach-Object { $_.G } | Sort-Object -Unique | Where-Object { -not $Only -or $Only -contains $_ })
$total = 0
foreach ($grp in $groups) {
  $ids = @($qm.Keys | Where-Object { $qm[$_].G -eq $grp })
  $lines = New-Object System.Collections.ArrayList
  foreach ($i in $ids) { foreach ($d in $qm[$i].D) { if ($d -and $qm.ContainsKey($d) -and $qm[$d].G -eq $grp) { [void]$lines.Add(@($d, $i)) } } }
  $issues = @()
  for ($m = 0; $m -lt $lines.Count; $m++) { $A = $qm[$lines[$m][0]]; $B = $qm[$lines[$m][1]]
    foreach ($k in $ids) { if ($lines[$m] -notcontains $k) { $dist = Get-Dist $qm[$k] $A $B; if ($dist -lt 16) { $issues += "line $($lines[$m] -join '->') passes $([int]$dist) px from $k" } } }
    for ($n = $m + 1; $n -lt $lines.Count; $n++) { if (Test-Cross $A $B $qm[$lines[$n][0]] $qm[$lines[$n][1]]) { $issues += "lines $($lines[$m] -join '->') and $($lines[$n] -join '->') cross" } } }
  $total += $issues.Count
  Write-Output ("{0,-20} {1,3} quests {2,3} lines {3}" -f $grp, $ids.Count, $lines.Count, $(if ($issues.Count) { '' } else { 'clean' })); foreach ($s in $issues) { Write-Output "    $s" } }
Write-Output "line problems: $total"
