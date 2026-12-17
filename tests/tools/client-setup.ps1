# Usage: client-setup.ps1 -Work WORK_DIR -NeoForge VERSION -Java JAVA_EXE
# Builds or refreshes the test client's Minecraft side in WORK_DIR\client (called by setup.sh client; safe to re-run):
#   - install\: the NeoForge client, installed by NeoForge's own installer (WORK_DIR\dl), and the vanilla libraries
#     and assets a launcher would fetch, checked against Mojang's hashes. Assets already in Gradle's NeoForm cache on
#     this PC are copied instead of downloaded.
#   - client_args.txt: the Java arguments for a launch, as the vanilla launcher builds them from the two version
#     files (NeoForge's and the Minecraft version it inherits from), with an offline player. The game directory and
#     window size are added by run-client.sh.
# The mods, the pack's files and the game directory are run-client.sh's job.
param([Parameter(Mandatory = $true)][string]$Work, [Parameter(Mandatory = $true)][string]$NeoForge,
  [Parameter(Mandatory = $true)][string]$Java)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$UA = 'hardcoded-pack-tests/1.0'
$client = Join-Path $Work 'client'
$install = Join-Path $client 'install'
$libs = Join-Path $install 'libraries'
$assets = Join-Path $install 'assets'
$natives = Join-Path $client 'natives'
New-Item -ItemType Directory -Force $install, $natives | Out-Null

function Get-Sha1([string]$path) { (Get-FileHash -Algorithm SHA1 -LiteralPath $path).Hash.ToLowerInvariant() }
# Downloads url to path unless a file with that SHA-1 is already there.
function Get-Checked([string]$url, [string]$path, [string]$sha1) {
  if ((Test-Path -LiteralPath $path) -and (-not $sha1 -or (Get-Sha1 $path) -eq $sha1)) { return $false }
  New-Item -ItemType Directory -Force (Split-Path -Parent $path) | Out-Null
  & curl.exe -fsSL -A $UA -o "$path.part" $url
  if ($LASTEXITCODE -ne 0) { throw "download failed: $url" }
  if ($sha1 -and (Get-Sha1 "$path.part") -ne $sha1) { Remove-Item "$path.part"; throw "SHA-1 mismatch: $url" }
  Move-Item -Force "$path.part" $path
  return $true
}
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
  return $allowed
}

# NeoForge's installer: the vanilla client jar, NeoForge's libraries and the patched Minecraft.
$nfId = "neoforge-$NeoForge"
$nfJson = Join-Path $install "versions\$nfId\$nfId.json"
if (-not (Test-Path $nfJson)) {
  "setup: installing the NeoForge $NeoForge client"
  $installer = Join-Path $Work "dl\neoforge-$NeoForge-installer.jar"
  [void](Get-Checked "https://maven.neoforged.net/releases/net/neoforged/neoforge/$NeoForge/neoforge-$NeoForge-installer.jar" $installer $null)
  Set-Content -Encoding ascii (Join-Path $install 'launcher_profiles.json') '{"profiles":{}}'
  & $Java -jar $installer --install-client $install *> (Join-Path $client 'install.log')
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $nfJson)) { throw "NeoForge client install failed, see $client\install.log" }
}
$nf = Get-Content -Raw $nfJson | ConvertFrom-Json
$mcId = $nf.inheritsFrom
$mc = Get-Content -Raw (Join-Path $install "versions\$mcId\$mcId.json") | ConvertFrom-Json

# Libraries: NeoForge's come first and win over vanilla's for the same artifact.
$classpath = New-Object System.Collections.Generic.List[string]
$seen = @{}
$fetched = 0
foreach ($lib in @($nf.libraries) + @($mc.libraries)) {
  if (-not (Test-Rules $lib.rules)) { continue }
  $a = $lib.downloads.artifact
  if (-not $a) { continue }
  $parts = $lib.name.Split(':')
  $key = $parts[0] + ':' + $parts[1] + ':' + ($(if ($parts.Count -gt 3) { $parts[3] } else { '' }))
  if ($seen.ContainsKey($key)) { continue }
  $seen[$key] = $true
  $path = Join-Path $libs ($a.path -replace '/', '\')
  if ($a.url) { if (Get-Checked $a.url $path $a.sha1) { $fetched++ } }
  elseif (-not (Test-Path $path)) { throw "library missing and no download for it: $($lib.name)" }
  $classpath.Add($path)
}
if ($fetched) { "setup: client libraries: $fetched downloaded" }

# Assets
$idx = $mc.assetIndex
$idxPath = Join-Path $assets "indexes\$($idx.id).json"
[void](Get-Checked $idx.url $idxPath $idx.sha1)
$objects = (Get-Content -Raw $idxPath | ConvertFrom-Json).objects
$cache = Join-Path $HOME '.gradle\caches\neoformruntime\assets\objects'
$want = New-Object System.Collections.Generic.List[string]
$copied = 0
foreach ($p in $objects.PSObject.Properties) {
  $h = $p.Value.hash; $rel = $h.Substring(0, 2) + '\' + $h
  $dest = Join-Path $assets "objects\$rel"
  if (Test-Path -LiteralPath $dest) { continue }
  $src = Join-Path $cache $rel
  if ((Test-Path -LiteralPath $src) -and (Get-Sha1 $src) -eq $h) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
    Copy-Item -LiteralPath $src $dest; $copied++
  } else { $want.Add($h) }
}
if ($want.Count) {
  # One curl, many transfers: a config file of url/output pairs, fetched in parallel, then each file checked.
  $cfg = Join-Path $client 'assets-curl.txt'
  $lines = foreach ($h in $want) {
    $dest = (Join-Path $assets ("objects\" + $h.Substring(0, 2) + '\' + $h)) -replace '\\', '/'
    New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
    "url = `"https://resources.download.minecraft.net/$($h.Substring(0, 2))/$h`""
    "output = `"$dest`""
  }
  [IO.File]::WriteAllLines($cfg, [string[]]$lines)
  & curl.exe -fsSL -A $UA --parallel --parallel-max 16 --config $cfg
  $bad = @($want | Where-Object { $d = Join-Path $assets ("objects\" + $_.Substring(0, 2) + '\' + $_); -not (Test-Path $d) -or (Get-Sha1 $d) -ne $_ })
  if ($bad.Count) { $bad | ForEach-Object { Remove-Item -ErrorAction SilentlyContinue (Join-Path $assets ("objects\" + $_.Substring(0, 2) + '\' + $_)) }; throw "$($bad.Count) asset downloads failed or didn't match" }
}
if ($copied -or $want.Count) { "setup: client assets: $copied copied from the Gradle cache, $($want.Count) downloaded" }

# Launch arguments, with the launcher's placeholders filled in. An offline player: single-player only.
$vars = @{
  natives_directory = $natives; launcher_name = 'hardcoded-pack-tests'; launcher_version = '1.0'
  classpath = ($classpath -join ';'); classpath_separator = ';'; library_directory = $libs; version_name = $nfId
  auth_player_name = 'Tester'; game_directory = '${game_directory}'; assets_root = $assets; assets_index_name = $idx.id
  auth_uuid = '00000000-0000-3000-8000-000000000001'; auth_access_token = '0'; clientid = '0'; auth_xuid = '0'
  user_type = 'msa'; version_type = 'release'
}
function Expand-Arg([string]$s) { [regex]::Replace($s, '\$\{([a-z_]+)\}', { param($m) $k = $m.Groups[1].Value; if ($vars.ContainsKey($k)) { $vars[$k] } else { throw "unknown launcher variable $k" } }) }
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
# Java argument files: one argument per line, quoted, with backslashes doubled.
$out = foreach ($a in $argv) { '"' + ($a -replace '\\', '\\' -replace '"', '\"') + '"' }
[IO.File]::WriteAllLines((Join-Path $client 'client_args.txt'), [string[]]$out)
"setup: client ready ($nfId, $($classpath.Count) libraries, asset index $($idx.id))"
