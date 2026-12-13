# Usage: gen-quest-refs.ps1 QUEST_DIR OUT_FILE [GROUPS_FILE] [AUDIT_FILE]
# Writes OUT_FILE (zz_quest_refs_data.js): every item (icons included), entity, structure and
# advancement the quests use, each with the first quest file (in path order) that uses it; the test
# server checks them against its registries. Also checks the quest book's own structure and stops
# with an error on: a file that doesn't parse, a quest not in exactly one group, a group missing
# from groups.txt, a quest outside its group's folder, two quests on one spot, or a dependency on a
# missing quest (Heracles drops those silently).
# AUDIT_FILE (zz_guide_audit_data.js), if given: every item task (no tags) as 'item|folder/Quest title',
# the starting points of zz_guide_audit.js.
param([string]$QuestDir, [string]$OutFile, [string]$GroupsFile, [string]$AuditFile)
$ErrorActionPreference = 'Stop'
$ordinal = [StringComparer]::Ordinal
$refs = [ordered]@{ item = @{}; entity = @{}; structure = @{}; advancement = @{} }
$problems = New-Object System.Collections.ArrayList
$groupNames = if ($GroupsFile) { @(Get-Content $GroupsFile) } else { $null }

$audit = New-Object System.Collections.Generic.List[string]
$script:questLabel = ''

function Add-Ref([string]$Kind, $Ids, [string]$File) {
  foreach ($id in @($Ids)) { if ($id -and -not $refs[$Kind].ContainsKey([string]$id)) { $refs[$Kind][[string]$id] = $File } }
}
# Walks every task, composite tasks' members included.
function Add-TaskRefs($Task, [string]$File) {
  switch ($Task.type) {
    'heracles:item' {
      Add-Ref item $Task.item $File
      foreach ($id in @($Task.item)) { if ($id -and -not ([string]$id).StartsWith('#')) { $audit.Add("$id|$script:questLabel") } }
    }
    'heracles:kill_entity' { Add-Ref entity $Task.entity.type $File }
    'heracles:structure' { Add-Ref structure $Task.structures $File }
    'heracles:advancement' { Add-Ref advancement $Task.advancements $File }
    'heracles:composite' { foreach ($p in $Task.tasks.PSObject.Properties) { Add-TaskRefs $p.Value $File } }
  }
}

$root = (Resolve-Path $QuestDir).Path.TrimEnd('\')
$files = @(Get-ChildItem $root -Recurse -Filter *.json | ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') })
[Array]::Sort($files, $ordinal)
$quests = @{}
$spots = @{}
foreach ($rel in $files) {
  try { $j = Get-Content "$root\$rel" -Raw | ConvertFrom-Json } catch { [void]$problems.Add("$rel does not parse: $($_.Exception.Message)"); continue }
  $id = [IO.Path]::GetFileNameWithoutExtension($rel)
  if ($quests.ContainsKey($id)) { [void]$problems.Add("quest id $id used by $rel and $($quests[$id].File)") }
  $quests[$id] = @{ File = $rel; Deps = @($j.dependencies | Where-Object { $_ }) }
  if ($j.display.icon.type -eq 'heracles:item') { Add-Ref item $j.display.icon.item.id $rel }
  # The title is a JSON text component; the pack's are plain strings ("\"Hot Air\"").
  $title = [string]$j.display.title
  try { $parsed = $title | ConvertFrom-Json; if ($parsed -is [string]) { $title = $parsed } } catch { }
  $script:questLabel = ($rel -split '/')[0] + '/' + $title
  foreach ($p in $j.tasks.PSObject.Properties) { Add-TaskRefs $p.Value $rel }
  $groups = @($j.display.groups.PSObject.Properties)
  if ($groups.Count -ne 1) { [void]$problems.Add("$rel is in $($groups.Count) groups") }
  foreach ($g in $groups) {
    if ($groupNames -and $groupNames -notcontains $g.Name) { [void]$problems.Add("$rel group '$($g.Name)' is not in groups.txt") }
    $folder = $g.Name.ToLower() -replace '[^a-z0-9]', ''
    if ($rel -notlike "$folder/*") { [void]$problems.Add("$rel belongs in folder $folder/ (group '$($g.Name)')") }
    $spot = "$($g.Name) at $($g.Value.position -join ',')"
    if ($spots.ContainsKey($spot)) { [void]$problems.Add("$rel and $($spots[$spot]) share $spot") } else { $spots[$spot] = $rel }
  }
}
foreach ($id in $quests.Keys) {
  foreach ($d in $quests[$id].Deps) { if (-not $quests.ContainsKey($d)) { [void]$problems.Add("$($quests[$id].File) depends on missing quest $d") } }
}
if ($problems.Count) { $problems | ForEach-Object { Write-Output "PROBLEM $_" }; throw "$($problems.Count) quest book problems" }

$lines = @('// Generated from config/heracles/quests: every item, entity, structure and advancement the quests use, and the quest file that first uses it.', 'const QUEST_REFS = {')
foreach ($kind in $refs.Keys) {
  $keys = [string[]]@($refs[$kind].Keys)
  [Array]::Sort($keys, $ordinal)
  $lines += "  ${kind}: {"
  foreach ($k in $keys) { $lines += "    '$k': '$($refs[$kind][$k])'," }
  $lines += '  },'
}
$lines += '}'
[IO.File]::WriteAllText($OutFile, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
if ($AuditFile) {
  $entries = [string[]]@($audit)
  [Array]::Sort($entries, $ordinal)
  $alines = @("// Generated: quest item tasks, 'item|chapter/quest'.", 'const AUDIT_ITEMS = [')
  foreach ($e in $entries) { $alines += "  '" + ($e -replace '\\', '\\' -replace "'", "\'") + "'," }
  $alines += ']'
  [IO.File]::WriteAllText($AuditFile, ($alines -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
}
Write-Output ("{0} quests; refs: {1}" -f $quests.Count, (($refs.Keys | ForEach-Object { "$_ $($refs[$_].Count)" }) -join ', '))
