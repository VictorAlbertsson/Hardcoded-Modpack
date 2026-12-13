param([Parameter(Mandatory = $true)][string]$Target, [Parameter(Mandatory = $true)][string[]]$Libs, [string]$Prefix = 'at/petrak/hexcasting/')
# Static link check: every field/method/class reference in $Target's classes that points into $Prefix
# must exist in one of the $Libs jars (searching superclasses and interfaces inside those jars).
# Usage: linkcheck.ps1 -Target ADDON.jar -Libs HEXCASTING.jar[,OTHER.jar] [-Prefix at/petrak/hexcasting/]
# Run it for each Hex add-on (Hexal, MoreIotas, HexJSNeo) before shipping a new Hex Casting build. About a minute.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Read-ClassBytes([byte[]]$b) {
    $p = 8
    $u2 = { param($o) [int]$b[$o] * 256 + $b[$o + 1] }
    $count = & $u2 $p; $p += 2
    $tags = New-Object int[] $count; $a = New-Object int[] $count; $c = New-Object int[] $count; $utf = @{}
    for ($i = 1; $i -lt $count; $i++) {
        $t = $b[$p]; $tags[$i] = $t; $p++
        switch ($t) {
            1 { $len = & $u2 $p; $utf[$i] = [System.Text.Encoding]::UTF8.GetString($b, $p + 2, $len); $p += 2 + $len }
            { $_ -in 7, 8, 16, 19, 20 } { $a[$i] = & $u2 $p; $p += 2 }
            15 { $p += 3 }
            { $_ -in 9, 10, 11, 12 } { $a[$i] = & $u2 $p; $c[$i] = & $u2 ($p + 2); $p += 4 }
            { $_ -in 3, 4, 17, 18 } { $p += 4 }
            { $_ -in 5, 6 } { $p += 8; $i++ }
            default { throw "bad cp tag $t" }
        }
    }
    $cls = { param($idx) $utf[$a[$idx]] }
    $this = & $cls (& $u2 ($p + 2)); $superIdx = & $u2 ($p + 4)
    $super = if ($superIdx) { & $cls $superIdx } else { $null }
    $ic = & $u2 ($p + 6); $p += 8
    $ifaces = @(); for ($k = 0; $k -lt $ic; $k++) { $ifaces += (& $cls (& $u2 $p)); $p += 2 }
    $members = New-Object System.Collections.Generic.HashSet[string]
    foreach ($kind in 'F', 'M') {
        $n = & $u2 $p; $p += 2
        for ($k = 0; $k -lt $n; $k++) {
            $name = $utf[(& $u2 ($p + 2))]; $desc = $utf[(& $u2 ($p + 4))]
            if ($kind -eq 'F') { [void]$members.Add("F $name") } else { [void]$members.Add("M $name$desc") }
            $ac = & $u2 ($p + 6); $p += 8
            for ($x = 0; $x -lt $ac; $x++) { $len = ([int]$b[$p + 2] -shl 24) + ([int]$b[$p + 3] -shl 16) + ([int]$b[$p + 4] -shl 8) + $b[$p + 5]; $p += 6 + $len }
        }
    }
    $refs = @()
    for ($i = 1; $i -lt $count; $i++) {
        $t = $tags[$i]
        if ($t -eq 7) { $refs += , @('C', $utf[$a[$i]], $null) }
        elseif ($t -in 9, 10, 11) {
            $owner = & $cls $a[$i]; $nt = $c[$i]; $nm = $utf[$a[$nt]]; $ds = $utf[$c[$nt]]
            if ($t -eq 9) { $refs += , @('F', $owner, "F $nm") } else { $refs += , @('M', $owner, "M $nm$ds") }
        }
    }
    [pscustomobject]@{ Name = $this; Super = $super; Ifaces = $ifaces; Members = $members; Refs = $refs }
}

function Read-Jar([string]$path) {
    $z = [System.IO.Compression.ZipFile]::OpenRead($path); $out = @{}
    foreach ($e in $z.Entries) {
        if ($e.FullName -notlike '*.class' -or $e.FullName -like 'META-INF/*') { continue }
        $ms = New-Object System.IO.MemoryStream; $s = $e.Open(); $s.CopyTo($ms); $s.Close()
        $ci = Read-ClassBytes $ms.ToArray(); $out[$ci.Name] = $ci
    }
    $z.Dispose(); $out
}

$lib = @{}; foreach ($l in $Libs) { $j = Read-Jar $l; foreach ($k in $j.Keys) { $lib[$k] = $j[$k] } }
$tgt = Read-Jar $Target
function Find-Member([string]$owner, [string]$m, $seen) {
    if (-not $owner -or $seen.Contains($owner)) { return 'no' }
    [void]$seen.Add($owner)
    $ci = $lib[$owner]; if (-not $ci) { $ci = $tgt[$owner] }
    if (-not $ci) { return 'external' }
    if ($ci.Members.Contains($m)) { return 'yes' }
    $r = Find-Member $ci.Super $m $seen; if ($r -ne 'no') { return $r }
    foreach ($i in $ci.Ifaces) { $r = Find-Member $i $m $seen; if ($r -ne 'no') { return $r } }
    'no'
}
$missing = New-Object System.Collections.Generic.SortedSet[string]; $checked = 0
foreach ($ci in $tgt.Values) {
    foreach ($r in $ci.Refs) {
        $owner = $r[1] -replace '^\[+L', '' -replace ';$', ''
        if (-not $owner.StartsWith($Prefix)) { continue }
        $checked++
        if (-not $lib.ContainsKey($owner)) { [void]$missing.Add("CLASS  $owner   (used by $($ci.Name))"); continue }
        if ($r[0] -ne 'C') {
            if ((Find-Member $owner $r[2] (New-Object System.Collections.Generic.HashSet[string])) -eq 'no') { [void]$missing.Add("MEMBER $owner.$($r[2].Substring(2))   (used by $($ci.Name))") }
        }
    }
}
"classes in target: $($tgt.Count); library classes: $($lib.Count); references into ${Prefix}: $checked; unresolved: $($missing.Count)"
$missing
