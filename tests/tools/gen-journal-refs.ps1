# Usage: gen-journal-refs.ps1 -Pack PACK_DIR -Out OUT_FILE
# Checks the Cryptic Journal's files (patchouli_books/hardcoded_guidebook in the pack) and writes OUT_FILE
# (zz_journal_data.js): every item, advancement and recipe the book names, which zz_journal.js checks against the
# running game, and the spotlight pages (item, page lock, text without formatting codes), which zz_journal.js
# checks against the recipes they describe.
# Static checks: every file parses, every entry names a category that exists, has an advancement lock (except in
# the categories open from the start, whose entries must have none) and only page types used here, formatting codes
# are closed, and each page's text fits (estimated). A page can carry its own advancement lock (Patchouli hides it
# until then). Recipe pages (crafting, smithing) must have no text: the fit estimate doesn't know their layout.
# The fit estimate wraps words at 116 px using vanilla's default font widths, which are wider than the
# font Patchouli uses by default, so a page that passes here fits in game. Lines per page come from
# Patchouli's PageText/PageSpotlight: (156 - top offset) / 9. A key code such as $(k:use) shows the player's
# own key ("Right Button"); the estimate counts it as that wide.
param([Parameter(Mandatory = $true)][string]$Pack, [Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
# Categories whose entries are open from the start (2.0.0: the intro, which explains the Akashic Tome).
$OpenCategories = @('patchouli:first_pages')
$Book = "$Pack\patchouli_books\hardcoded_guidebook"
$problems = New-Object System.Collections.Generic.List[string]
$items = New-Object System.Collections.Generic.SortedSet[string]
$advs = New-Object System.Collections.Generic.SortedSet[string]
$recipes = New-Object System.Collections.Generic.SortedSet[string]
$spotlights = New-Object System.Collections.Generic.List[object]

function Read-Json($path) {
  try { return (Get-Content -Raw -Encoding UTF8 $path | ConvertFrom-Json) }
  catch { $problems.Add("does not parse: $path"); return $null }
}

# Pixel width of one character in vanilla's default font, spacing included.
function Get-CharWidth([char]$c) {
  if ('i!.,:;|''' -contains $c) { return 2 }
  if ($c -eq 'l') { return 3 }
  if ('tI[]`' -contains $c) { return 4 }
  if ('fk<>(){}"*' -contains $c) { return 5 }
  if ($c -eq ' ') { return 4 }
  return 6
}

# Lines the text takes at 116 px, following $(br), $(br2) and $(li) (a list item starts a line, indented).
function Get-Lines([string]$text) {
  $t = $text -replace '\$\(br2\)', "`n`n" -replace '\$\(br\)', "`n" -replace '\$\(li\)', "`n  - "
  $t = $t -replace '\$\(k:[^)]*\)', 'Right Button'
  $t = $t -replace '\$\([^)]*\)', ''
  $t = $t.TrimStart("`n")
  $lines = 0
  foreach ($para in $t -split "`n") {
    $lines++; $w = 0
    foreach ($word in ($para -split ' ')) {
      $ww = 0; foreach ($c in $word.ToCharArray()) { $ww += Get-CharWidth $c }
      $add = if ($w -eq 0) { $ww } else { 4 + $ww }
      if ($w -gt 0 -and $w + $add -gt 116) { $lines++; $w = $ww } else { $w += $add }
    }
  }
  return $lines
}

$bookJson = Read-Json "$Book\book.json"
$categories = @{}
foreach ($f in Get-ChildItem "$Book\en_us\categories" -Filter *.json) {
  $c = Read-Json $f.FullName
  if (-not $c) { continue }
  $categories["patchouli:$($f.BaseName)"] = $true
  [void]$items.Add([string]$c.icon)
}
$entries = Get-ChildItem -Recurse "$Book\en_us\entries" -Filter *.json
$report = @()
foreach ($f in $entries) {
  $rel = $f.FullName.Substring("$Book\en_us\entries\".Length).Replace('\', '/').Replace('.json', '')
  $e = Read-Json $f.FullName
  if (-not $e) { continue }
  foreach ($k in 'name', 'icon', 'category', 'pages') { if (-not $e.$k) { $problems.Add("$rel has no $k") } }
  if (-not $categories.ContainsKey([string]$e.category)) { $problems.Add("$rel names a missing category $($e.category)") }
  $open = $OpenCategories -contains [string]$e.category
  if ($open -and $e.advancement) { $problems.Add("$rel is open from the start (its category) but has an advancement lock") }
  if (-not $open -and -not $e.advancement) { $problems.Add("$rel has no advancement") }
  [void]$items.Add([string]$e.icon)
  if ($e.advancement) { [void]$advs.Add([string]$e.advancement) }
  for ($i = 0; $i -lt $e.pages.Count; $i++) {
    $p = $e.pages[$i]
    switch ($p.type) {
      'patchouli:text' { $top = if ($i -eq 0) { 22 } elseif ($p.title) { 12 } else { -4 } }
      'patchouli:spotlight' {
        $top = 40
        foreach ($id in ([string]$p.item -split ',')) { [void]$items.Add($id.Trim()) }
        $spotlights.Add([pscustomobject]@{ entry = $rel; item = [string]$p.item; advancement = [string]$p.advancement
          text = ([string]$p.text -replace '\$\((br2?|li)\)', ' ' -replace '\$\([^)]*\)', '') })
      }
      { $_ -in 'patchouli:crafting', 'patchouli:smithing' } {
        $top = 0
        foreach ($r in $p.recipe, $p.recipe2) { if ($r) { [void]$recipes.Add([string]$r) } }
        if (-not $p.recipe) { $problems.Add("$rel page $($i + 1) is a recipe page with no recipe") }
        if ($p.text) { $problems.Add("$rel page $($i + 1) is a recipe page with text, which this check can't fit") }
      }
      default { $problems.Add("$rel page $($i + 1) has page type $($p.type), which this check doesn't know"); $top = 0 }
    }
    if ($p.advancement) { [void]$advs.Add([string]$p.advancement) }
    $text = [string]$p.text
    $opened = ([regex]::Matches($text, '\$\(')).Count
    $closed = ([regex]::Matches($text, '\$\([^)]*\)')).Count
    if ($opened -ne $closed) { $problems.Add("$rel page $($i + 1) has an unclosed formatting code") }
    $fit = [math]::Floor((156 - $top) / 9)
    $used = Get-Lines $text
    $report += '{0,-38} page {1}: {2,2} of {3,2} lines' -f $rel, ($i + 1), $used, $fit
    if ($used -gt $fit) { $problems.Add("$rel page $($i + 1) needs about $used lines; $fit fit") }
  }
}
$landing = Get-Lines ([string]$bookJson.landing_text)
$report += '{0,-38}       : {1,2} lines' -f 'landing text', $landing

$js = @(
  '// Generated by tools/gen-journal-refs.ps1 from patchouli_books/hardcoded_guidebook; do not edit by hand.',
  "const JOURNAL_ITEMS = [$(($items | ForEach-Object { "'$_'" }) -join ', ')]",
  "const JOURNAL_ADVANCEMENTS = [$(($advs | ForEach-Object { "'$_'" }) -join ', ')]",
  "const JOURNAL_RECIPES = [$(($recipes | ForEach-Object { "'$_'" }) -join ', ')]",
  "const JOURNAL_SPOTLIGHTS = $(ConvertTo-Json -InputObject $spotlights.ToArray() -Compress)",
  "const JOURNAL_ENTRY_COUNT = $($entries.Count)")
[IO.File]::WriteAllText($Out, ($js -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
$report
"$($entries.Count) entries, $($items.Count) items, $($advs.Count) advancements, $($recipes.Count) recipes, $($spotlights.Count) spotlight pages -> $Out"
if ($problems.Count) { 'PROBLEMS:'; $problems; exit 1 } else { 'no problems' }
