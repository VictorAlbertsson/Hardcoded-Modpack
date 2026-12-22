<#
.SYNOPSIS
  Runs the Hardcoded pack in a throwaway Minecraft instance, apart from Prism and any other launcher.
.DESCRIPTION
  Takes the pack from the checkout this script is in, as it is now: uncommitted changes included, after a packwiz
  refresh (when packwiz is on the PATH) so new and changed files are part of it. -Pack takes another packwiz folder,
  -Ref a commit on GitHub instead. Fetches a Java 21 runtime, Minecraft and NeoForge, builds a fresh instance and starts it, with an offline player: single-player and LAN only. The game's
  output shows in this window. When the game exits, its logs and crash reports are kept in -Cache\logs\<time> and
  the instance is deleted, unless -Keep.

  Everything is checked against its hash: index.toml against pack.toml, the pack's files against index.toml, the mods
  against their .pw.toml, Minecraft's libraries and assets against Mojang's. Downloads are cached in -Cache, so later
  runs only fetch what changed; delete that folder to start from nothing. Instances left behind by a run whose window
  was closed early are deleted by the next run; kept ones (-Keep) stay in -Cache\instances until you delete them.

  Windows x64 only, with curl.exe (part of Windows 10 since 1803). With -Ref the script needs nothing else from this
  repository, so it can be copied to another PC on its own. The launch is built the way tests/tools/client-setup.ps1 builds
  the test client's (the vanilla launcher's rules for the two version files); a change there likely belongs here too.
.EXAMPLE
  Set-ExecutionPolicy -Scope Process Bypass; .\debug-instance.ps1
  The pack as it is in this checkout. The first line lets this PowerShell window run the script.
.EXAMPLE
  .\debug-instance.ps1 -Drop clumps, 'falling-leaves*' -Keep
  Without two mods (to bisect a problem); the instance, worlds included, stays after the game exits.
.EXAMPLE
  .\debug-instance.ps1 -Ref 0b37897
  The pack as it was at a commit on GitHub (2.3.1), to see whether a bug is older than a change.
.EXAMPLE
  .\debug-instance.ps1 -Drop hardcoded-1.3.0.jar -Add C:\path\to\hardcoded-1.3.1.jar
  A test build of a mod in place of the pack's.
.EXAMPLE
  .\debug-instance.ps1 -JvmArgs '-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005'
  With a port open for a Java debugger.
#>
[CmdletBinding()]
param(
  # A branch or commit of the pack's GitHub repository, instead of the local checkout. Not with -Pack.
  [string]$Ref,
  # The pack's GitHub repository, owner/name.
  [string]$Repo = 'VictorAlbertsson/Hardcoded-Modpack',
  # The packwiz folder to run; default: the checkout this script is in (two folders up).
  [string]$Pack,
  # Mods to leave out, by slug (the .pw.toml's name), mod name or jar file name; wildcards allowed.
  [string[]]$Drop = @(),
  # Extra jars for mods\, such as a test build (with -Drop for the jar it replaces).
  [string[]]$Add = @(),
  # Keep the instance after the game exits.
  [switch]$Keep,
  # The Java heap, as -Xmx takes it.
  [string]$Memory = '6G',
  # Extra Java options.
  [string[]]$JvmArgs = @(),
  # The offline player's name.
  [ValidatePattern('^[A-Za-z0-9_]{3,16}$')][string]$Player = 'Debug',
  # Where downloads, instances and kept logs go.
  [string]$Cache = (Join-Path $env:LOCALAPPDATA 'hardcoded-debug')
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$UA = 'hardcoded-pack-tool/1.0'

function Say([string]$s) { Write-Host "debug-instance: $s" }
if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitOperatingSystem) { throw 'debug-instance: Windows x64 only' }
# Windows' own curl and tar: a Git Bash PATH puts GNU tar first, which reads "C:" as a host name.
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
if (-not (Test-Path -LiteralPath $curl)) { $curl = (Get-Command curl.exe -ErrorAction SilentlyContinue).Source }
if (-not $curl) { throw 'debug-instance: no curl.exe (Windows 10 1803 or later has it)' }
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if ($Pack -and $Ref) { throw 'debug-instance: -Ref and -Pack exclude each other' }
if (-not $Ref -and -not $Pack) {
  $Pack = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
  if (-not (Test-Path -LiteralPath (Join-Path $Pack 'pack.toml'))) {
    throw "debug-instance: no pack.toml in $Pack; give -Pack <packwiz folder> or -Ref <commit on GitHub>"
  }
}
# "-Drop a,b" from cmd.exe arrives as one string.
$Drop = @($Drop | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$Add = @($Add | ForEach-Object {
  $p = (Resolve-Path -LiteralPath $_).Path
  if ($p -notlike '*.jar') { throw "debug-instance: -Add takes jars: $p" }
  $p
})

function Get-Hash([string]$path, [string]$algo) { (Get-FileHash -Algorithm $algo -LiteralPath $path).Hash.ToLowerInvariant() }
# packwiz's hash format names as Get-FileHash takes them.
function Get-Algo([string]$name) {
  switch ($name.ToLowerInvariant()) {
    'sha1' { 'SHA1' } 'sha256' { 'SHA256' } 'sha512' { 'SHA512' } 'md5' { 'MD5' }
    default { throw "debug-instance: hash format $name isn't supported" }
  }
}
# The TOML packwiz writes: [table] and [[array]] headers, then key = "string" | number | true | false.
function Read-Toml([string]$text) {
  $root = @{}; $cur = $root
  foreach ($line in ($text -split "`r?`n")) {
    $l = $line.Trim()
    if (-not $l -or $l.StartsWith('#')) { continue }
    if ($l -match '^\[\[(.+)\]\]$') {
      $name = $Matches[1]; $cur = @{}
      if (-not $root.ContainsKey($name)) { $root[$name] = New-Object System.Collections.ArrayList }
      [void]$root[$name].Add($cur); continue
    }
    if ($l -match '^\[(.+)\]$') { $cur = @{}; $root[$Matches[1]] = $cur; continue }
    if ($l -match '^([A-Za-z0-9_.-]+)\s*=\s*(.*)$') {
      $k = $Matches[1]; $v = $Matches[2].Trim()
      if ($v -match '^"(.*)"$') { $v = $Matches[1] -replace '\\"', '"' -replace '\\\\', '\' }
      elseif ($v -match "^'(.*)'$") { $v = $Matches[1] }
      elseif ($v -eq 'true') { $v = $true } elseif ($v -eq 'false') { $v = $false }
      $cur[$k] = $v
    }
  }
  $root
}
function Get-UrlPath([string]$rel) { ($rel -split '/' | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/' }
function Get-Text([string]$url, [string[]]$headers = @()) {
  $h = foreach ($x in $headers) { '-H'; $x }
  $out = & $curl -fsSL -A $UA @h $url
  if ($LASTEXITCODE -ne 0) { throw "debug-instance: download failed: $url" }
  $out -join "`n"
}
# Fetches each item (Url, Path, Algo, Hash) whose file isn't there yet, many at a time. Each goes to Path.part, is
# checked against its hash and only then moved into place, so a file that exists is one that was checked.
function Save-Files($items, [string]$what) {
  # One download per path: identical pack files share a cached file.
  $byPath = @{}
  # Not @($items): Windows PowerShell 5.1 throws "Argument types do not match" on @() of a List[object].
  foreach ($t in $items) { if (-not $byPath.ContainsKey($t.Path) -and -not (Test-Path -LiteralPath $t.Path)) { $byPath[$t.Path] = $t } }
  $todo = @($byPath.Values)
  if ($todo.Count -eq 0) { return }
  Say "${what}: downloading $($todo.Count)"
  $lines = foreach ($t in $todo) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $t.Path) | Out-Null
    'url = "' + $t.Url + '"'
    'output = "' + (($t.Path + '.part') -replace '\\', '/') + '"'
  }
  $cfg = Join-Path $Cache 'curl-batch.txt'
  [IO.File]::WriteAllLines($cfg, [string[]]$lines)
  & $curl -fsSL -A $UA --retry 3 --parallel --parallel-max 8 --config $cfg
  Remove-Item -Force -LiteralPath $cfg
  $bad = @()
  foreach ($t in $todo) {
    $part = $t.Path + '.part'
    if ((Test-Path -LiteralPath $part) -and (-not $t.Hash -or (Get-Hash $part $t.Algo) -eq $t.Hash)) {
      Move-Item -Force -LiteralPath $part -Destination $t.Path
    } else { Remove-Item -Force -ErrorAction SilentlyContinue -LiteralPath $part; $bad += $t.Url }
  }
  if ($bad.Count) { throw "debug-instance: ${what}: $($bad.Count) downloads failed or didn't match their hash, such as $($bad[0])" }
}
function New-Download($url, $path, $algo, $hash) { [pscustomobject]@{ Url = $url; Path = $path; Algo = $algo; Hash = $hash } }
# A library or argument rule list, as the launcher reads it on 64-bit Windows with no optional features.
function Test-Rules($rules) {
  if (-not $rules) { return $true }
  $allowed = $false
  foreach ($r in $rules) {
    $match = $true
    if ($r.os) {
      if ($r.os.name -and $r.os.name -ne 'windows') { $match = $false }
      if ($r.os.arch -and $r.os.arch -ne 'x86_64') { $match = $false }
    }
    if ($r.features) { $match = $false }
    if ($match) { $allowed = $r.action -eq 'allow' }
  }
  $allowed
}
# The UUID an offline-mode server gives a player of this name.
function Get-OfflineUuid([string]$name) {
  $b = [Security.Cryptography.MD5]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes("OfflinePlayer:$name"))
  $b[6] = ($b[6] -band 0x0f) -bor 0x30; $b[8] = ($b[8] -band 0x3f) -bor 0x80
  $h = -join ($b | ForEach-Object { $_.ToString('x2') })
  '{0}-{1}-{2}-{3}-{4}' -f $h.Substring(0, 8), $h.Substring(8, 4), $h.Substring(12, 4), $h.Substring(16, 4), $h.Substring(20)
}

$dirs = @{}
foreach ($d in 'files', 'mods', 'dl', 'minecraft', 'instances', 'logs') { $dirs[$d] = Join-Path $Cache $d }
New-Item -ItemType Directory -Force @($dirs.Values) | Out-Null

# Instances whose run is over but weren't deleted (window closed early), unless kept.
foreach ($d in @(Get-ChildItem -Directory -LiteralPath $dirs.instances)) {
  if (Test-Path -LiteralPath (Join-Path $d.FullName '.keep')) { continue }
  $pidFile = Join-Path $d.FullName 'pid.txt'
  if ((Test-Path -LiteralPath $pidFile) -and (Get-Process -Id ([int](Get-Content -LiteralPath $pidFile)) -ErrorAction SilentlyContinue)) { continue }
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue -LiteralPath $d.FullName
}

# The pack: pack.toml, then index.toml, then the files it lists.
if ($Pack) {
  $Pack = (Resolve-Path -LiteralPath $Pack).Path
  # packwiz refresh first, so files added or changed since the last one are in the pack, as they will be once
  # committed. Native output redirected under 'Stop' would end the script at packwiz's first stderr line.
  $packwiz = Get-Command packwiz -ErrorAction SilentlyContinue
  if ($packwiz) {
    $ErrorActionPreference = 'Continue'
    Push-Location -LiteralPath $Pack
    $pwOut = & $packwiz.Source refresh 2>&1
    $pwCode = $LASTEXITCODE
    Pop-Location
    $ErrorActionPreference = 'Stop'
    if ($pwCode -ne 0) { $pwOut | ForEach-Object { Write-Host "$_" }; throw 'debug-instance: packwiz refresh failed' }
    Say 'packwiz refresh done'
  } else { Say 'no packwiz on the PATH: files new since the last packwiz refresh are left out' }
  $source = $Pack
  $git = Get-Command git -ErrorAction SilentlyContinue
  if ($git -and (Test-Path -LiteralPath (Join-Path $Pack '.git'))) {
    $head = & $git.Source -C $Pack rev-parse --short HEAD
    $dirty = @(& $git.Source -C $Pack status --porcelain).Count
    $source += " at commit $head" + $(if ($dirty) { ', with uncommitted changes' } else { '' })
  }
  $pk = Read-Toml ([IO.File]::ReadAllText((Join-Path $Pack 'pack.toml')))
} else {
  $commit = $null
  try { $commit = (Get-Text "https://api.github.com/repos/$Repo/commits/$Ref" @('Accept: application/vnd.github.sha')).Trim() } catch { }
  if ($commit -notmatch '^[0-9a-f]{40}$') { Say "couldn't pin $Ref to a commit (GitHub's API); using it as it is"; $commit = $Ref }
  $base = "https://raw.githubusercontent.com/$Repo/$commit"
  $source = "$Repo at $commit"
  $pk = Read-Toml (Get-Text "$base/pack.toml")
}
$mcVer = $pk['versions']['minecraft']; $nfVer = $pk['versions']['neoforge']
Say "$($pk['name']) $($pk['version']) from $source (Minecraft $mcVer, NeoForge $nfVer)"
$ix = $pk['index']
if ($Pack) {
  $ixPath = Join-Path $Pack ($ix['file'] -replace '/', '\')
  if ((Get-Hash $ixPath (Get-Algo $ix['hash-format'])) -ne $ix['hash']) { Say 'index.toml has changed since pack.toml was written (packwiz refresh)' }
} else {
  $ixPath = Join-Path $dirs.files $ix['hash']
  Save-Files @(New-Download "$base/$(Get-UrlPath $ix['file'])" $ixPath (Get-Algo $ix['hash-format']) $ix['hash']) 'index'
}
$index = Read-Toml ([IO.File]::ReadAllText($ixPath))
$packFiles = @(foreach ($e in $index['files']) {
  $algo = Get-Algo $(if ($e['hash-format']) { $e['hash-format'] } else { $index['hash-format'] })
  [pscustomobject]@{
    Rel = $e['file']; Hash = $e['hash']; Algo = $algo; Meta = ($e['metafile'] -eq $true)
    Path = $(if ($Pack) { Join-Path $Pack ($e['file'] -replace '/', '\') } else { Join-Path $dirs.files $e['hash'] })
    Url = $(if ($Pack) { $null } else { "$base/$(Get-UrlPath $e['file'])" })
  }
})
if ($Pack) {
  $missing = @($packFiles | Where-Object { -not (Test-Path -LiteralPath $_.Path) })
  if ($missing.Count) { throw "debug-instance: index.toml lists $($missing[0].Rel) and $($missing.Count - 1) more that aren't there (packwiz refresh)" }
  $changed = @($packFiles | Where-Object { (Get-Hash $_.Path $_.Algo) -ne $_.Hash })
  if ($changed.Count) { Say "changed since index.toml was written, used as they are now: $(($changed | ForEach-Object { $_.Rel }) -join ', ')" }
} else { Save-Files $packFiles 'pack files' }

# Mods: the .pw.toml files (client and both sides) and the jars bundled in mods/, minus -Drop.
$hit = @{}
function Test-Drop([string[]]$names) {
  foreach ($p in $Drop) { foreach ($n in $names) { if ($n -and $n -like $p) { $hit[$p] = $true; return $true } } }
  $false
}
$copies = New-Object System.Collections.Generic.List[object]
$mods = New-Object System.Collections.Generic.List[object]
$dropped = New-Object System.Collections.Generic.List[string]
foreach ($f in $packFiles) {
  if (-not $f.Meta) {
    $leaf = ($f.Rel -split '/')[-1]
    if ($f.Rel -like 'mods/*' -and (Test-Drop @($leaf))) { $dropped.Add($leaf); continue }
    $copies.Add([pscustomobject]@{ Src = $f.Path; Rel = $f.Rel }); continue
  }
  $t = Read-Toml ([IO.File]::ReadAllText($f.Path))
  if ($t['side'] -eq 'server') { continue }
  $fn = $t['filename']; $dl = $t['download']
  $slug = ($f.Rel -split '/')[-1] -replace '\.pw\.toml$', ''
  if (Test-Drop @($slug, $t['name'], $fn)) { $dropped.Add($slug); continue }
  $url = $dl['url']
  if (-not $url -and $dl['mode'] -eq 'metadata:curseforge') {
    # CurseForge's CDN path is files/<id / 1000>/<id % 1000>/<file name>.
    $fid = [long]$t['update.curseforge']['file-id']
    $url = "https://edge.forgecdn.net/files/$([long][Math]::Floor($fid / 1000))/$($fid % 1000)/$([Uri]::EscapeDataString($fn))"
  }
  if (-not $url) { throw "debug-instance: no download for $($f.Rel)" }
  $mods.Add([pscustomobject]@{
    Url = $url; Algo = (Get-Algo $dl['hash-format']); Hash = $dl['hash']; Rel = ($f.Rel -replace '[^/]+$', $fn)
    Path = (Join-Path $dirs.mods ($dl['hash'].Substring(0, 16) + '-' + $fn))
  })
}
$unmatched = @($Drop | Where-Object { -not $hit.ContainsKey($_) })
if ($unmatched.Count) { throw "debug-instance: no mod matches -Drop $($unmatched -join ', ')" }
Save-Files $mods 'mods'

# Java 21 (Eclipse Temurin), checked against Adoptium's checksum.
$jreDir = Join-Path $Cache 'jre'
function Find-Java {
  Get-ChildItem -Directory -ErrorAction SilentlyContinue -LiteralPath $jreDir | ForEach-Object { Join-Path $_.FullName 'bin\java.exe' } |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
$java = Find-Java
if (-not $java) {
  $rel = @(Get-Text 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jre&os=windows&vendor=eclipse' | ConvertFrom-Json)[0]
  $pkg = $rel.binary.package
  $zip = Join-Path $dirs.dl $pkg.name
  Save-Files @(New-Download $pkg.link $zip 'SHA256' $pkg.checksum) "Java ($($rel.release_name))"
  $tmp = "$jreDir.part"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue -LiteralPath $jreDir
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue -LiteralPath $tmp
  New-Item -ItemType Directory -Force $tmp | Out-Null
  if (Test-Path -LiteralPath $tar) {
    & $tar -xf $zip -C $tmp
    if ($LASTEXITCODE -ne 0) { throw "debug-instance: couldn't unpack $zip" }
  } else { Expand-Archive -LiteralPath $zip -DestinationPath $tmp }
  Move-Item -LiteralPath $tmp -Destination $jreDir
  Remove-Item -Force -LiteralPath $zip
  $java = Find-Java
}

# NeoForge's client, by NeoForge's own installer: the vanilla client jar, NeoForge's libraries, the patched Minecraft.
$mcDir = $dirs.minecraft
$libs = Join-Path $mcDir 'libraries'; $assets = Join-Path $mcDir 'assets'
$nfId = "neoforge-$nfVer"
$nfJson = Join-Path $mcDir "versions\$nfId\$nfId.json"
if (-not (Test-Path -LiteralPath $nfJson)) {
  Say "installing NeoForge $nfVer"
  $installer = Join-Path $dirs.dl "neoforge-$nfVer-installer.jar"
  Save-Files @(New-Download "https://maven.neoforged.net/releases/net/neoforged/neoforge/$nfVer/neoforge-$nfVer-installer.jar" $installer $null $null) 'NeoForge installer'
  $profiles = Join-Path $mcDir 'launcher_profiles.json'
  if (-not (Test-Path -LiteralPath $profiles)) { [IO.File]::WriteAllText($profiles, '{"profiles":{}}') }
  $log = Join-Path $Cache 'neoforge-install.log'
  # Native output redirected under 'Stop' would end the script at the installer's first stderr line. The installer
  # also writes a log of its own to the current folder.
  $ErrorActionPreference = 'Continue'
  Push-Location -LiteralPath $dirs.dl
  & $java -jar $installer --install-client $mcDir *> $log
  $code = $LASTEXITCODE
  Pop-Location
  $ErrorActionPreference = 'Stop'
  if ($code -ne 0 -or -not (Test-Path -LiteralPath $nfJson)) { throw "debug-instance: the NeoForge install failed, see $log" }
}
$nf = [IO.File]::ReadAllText($nfJson) | ConvertFrom-Json
$mcId = $nf.inheritsFrom
$mc = [IO.File]::ReadAllText((Join-Path $mcDir "versions\$mcId\$mcId.json")) | ConvertFrom-Json

# Libraries: NeoForge's come first and win over vanilla's for the same artifact.
$classpath = New-Object System.Collections.Generic.List[string]
$seen = @{}
$libDl = New-Object System.Collections.Generic.List[object]
foreach ($lib in @($nf.libraries) + @($mc.libraries)) {
  if (-not (Test-Rules $lib.rules)) { continue }
  $a = $lib.downloads.artifact
  if (-not $a) { continue }
  $parts = $lib.name.Split(':')
  $key = $parts[0] + ':' + $parts[1] + ':' + $(if ($parts.Count -gt 3) { $parts[3] } else { '' })
  if ($seen.ContainsKey($key)) { continue }
  $seen[$key] = $true
  $path = Join-Path $libs ($a.path -replace '/', '\')
  if ($a.url) { $libDl.Add((New-Download $a.url $path 'SHA1' $a.sha1)) }
  elseif (-not (Test-Path -LiteralPath $path)) { throw "debug-instance: library missing, with no download: $($lib.name)" }
  $classpath.Add($path)
}
Save-Files $libDl 'libraries'

# Assets, by hash (several names can share one).
$aIdx = $mc.assetIndex
$aIdxPath = Join-Path $assets "indexes\$($aIdx.id).json"
Save-Files @(New-Download $aIdx.url $aIdxPath 'SHA1' $aIdx.sha1) 'asset index'
$objects = ([IO.File]::ReadAllText($aIdxPath) | ConvertFrom-Json).objects
$assetDl = @{}
foreach ($p in $objects.PSObject.Properties) {
  $h = $p.Value.hash; $pre = $h.Substring(0, 2)
  if (-not $assetDl.ContainsKey($h)) {
    $assetDl[$h] = New-Download "https://resources.download.minecraft.net/$pre/$h" (Join-Path $assets "objects\$pre\$h") 'SHA1' $h
  }
}
Save-Files @($assetDl.Values) 'assets'

# The instance: the pack's files and mods, copied from the cache.
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$inst = Join-Path $dirs.instances $stamp
$game = Join-Path $inst 'minecraft'; $natives = Join-Path $inst 'natives'
New-Item -ItemType Directory -Force $game, $natives, (Join-Path $game 'mods') | Out-Null
[IO.File]::WriteAllText((Join-Path $inst 'pid.txt'), "$PID")
if ($Keep) { [IO.File]::WriteAllText((Join-Path $inst '.keep'), '') }
foreach ($c in $copies.ToArray() + $mods.ToArray()) {
  $src = $(if ($c.Src) { $c.Src } else { $c.Path })
  $dest = Join-Path $game ($c.Rel -replace '/', '\')
  New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
  Copy-Item -LiteralPath $src -Destination $dest
}
foreach ($j in $Add) { Copy-Item -LiteralPath $j -Destination (Join-Path $game 'mods') }

# Launch arguments, with the launcher's placeholders filled in.
$vars = @{
  natives_directory = $natives; launcher_name = 'hardcoded-debug'; launcher_version = '1.0'
  classpath = ($classpath -join ';'); classpath_separator = ';'; library_directory = $libs; version_name = $nfId
  auth_player_name = $Player; game_directory = $game; assets_root = $assets; assets_index_name = $aIdx.id
  auth_uuid = (Get-OfflineUuid $Player); auth_access_token = '0'; clientid = '0'; auth_xuid = '0'
  user_type = 'msa'; version_type = 'release'
}
function Expand-Arg([string]$s) {
  [regex]::Replace($s, '\$\{([a-z_]+)\}', {
    param($m) $k = $m.Groups[1].Value
    if ($vars.ContainsKey($k)) { $vars[$k] } else { throw "debug-instance: unknown launcher variable $k" }
  })
}
function Expand-Args($list) {
  foreach ($a in $list) {
    if ($a -is [string]) { Expand-Arg $a }
    elseif (Test-Rules $a.rules) { foreach ($v in @($a.value)) { Expand-Arg $v } }
  }
}
$argv = @()
$argv += Expand-Args $mc.arguments.jvm
$argv += Expand-Args $nf.arguments.jvm
$argv += $nf.mainClass
$argv += Expand-Args $mc.arguments.game
$argv += Expand-Args $nf.arguments.game
# A Java argument file: one argument per line, quoted, with backslashes doubled.
$argFile = Join-Path $inst 'args.txt'
[IO.File]::WriteAllLines($argFile, [string[]]@(foreach ($a in $argv) { '"' + ($a -replace '\\', '\\' -replace '"', '\"') + '"' }))

$modCount = @(Get-ChildItem -LiteralPath (Join-Path $game 'mods') -Filter '*.jar').Count
$note = "$modCount mods" + $(if ($dropped.Count) { "; left out: $($dropped -join ', ')" } else { '' }) +
  $(if ($Add.Count) { "; added: $(($Add | ForEach-Object { Split-Path -Leaf $_ }) -join ', ')" } else { '' })
Say "starting, $note; player $Player (offline); instance $inst"
$started = Get-Date
$code = $null
Push-Location -LiteralPath $game
try {
  & $java "-Xmx$Memory" @JvmArgs "@$argFile"
  $code = $LASTEXITCODE
} finally {
  Pop-Location
  # Keep what's needed to look into the run, then delete the instance.
  $out = Join-Path $dirs.logs $stamp
  New-Item -ItemType Directory -Force $out | Out-Null
  foreach ($d in 'logs', 'crash-reports') {
    $s = Join-Path $game $d
    if (Test-Path -LiteralPath $s) { Copy-Item -Recurse -LiteralPath $s -Destination (Join-Path $out $d) }
  }
  Get-ChildItem -LiteralPath $game -Filter 'hs_err_pid*.log' -ErrorAction SilentlyContinue | Copy-Item -Destination $out
  $crashes = @(Get-ChildItem -ErrorAction SilentlyContinue -LiteralPath (Join-Path $out 'crash-reports')).Count
  [IO.File]::WriteAllLines((Join-Path $out 'instance.txt'), [string[]]@(
    "$($pk['name']) $($pk['version']) from $source (Minecraft $mcVer, NeoForge $nfVer)",
    $note,
    ("Java $java, " + ((@("-Xmx$Memory") + $JvmArgs) -join ' ')),
    "player $Player (offline)",
    "started $($started.ToString('yyyy-MM-dd HH:mm:ss')), ended $((Get-Date).ToString('yyyy-MM-dd HH:mm:ss')), exit code $code, crash reports $crashes"))
  Say "game exited (code $code, crash reports: $crashes); logs kept in $out"
  if ($Keep) {
    Say "instance kept in $inst; to start it again:"
    Write-Host "  Push-Location '$game'; & '$java' -Xmx$Memory '@$argFile'; Pop-Location"
  } else {
    try { Remove-Item -Recurse -Force -LiteralPath $inst; Say 'instance deleted' }
    catch { Say "couldn't delete the instance yet; the next run will ($inst)" }
  }
}
exit $code
