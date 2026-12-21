// Test server only. Antique Atlas (the pack's build from antique-atlas-mod/) on a dedicated server: the server side of
// what the fork fixed after checking the 1.21.1 port against the 2022 code (README, "Antique Atlas source").
// - atlas_config: every number setting as the server loaded it equals the mod's default (the pack ships no atlas
//   config). UnionLib loads a number setting without a range as 0, which crashed 2.0.0's atlas; a 0 scan interval
//   would divide by zero on every tick.
// - atlas_numbers: an atlas made in the Nether and one made in the overworld get different numbers. Every dimension
//   kept its own counter, so the first Nether atlas was another Atlas #1, sharing map and markers with the first one.
// - atlas_combine: two atlases crafted together (atlas_combine) give a new atlas with both atlases' markers and
//   tiles, and two copies of one atlas don't double its markers. The crafting hook that merged them was lost in the
//   port; the result now carries its sources and merges them on its first tick in a player's inventory (here a fake
//   player's; the client scene atlasplay shift-clicks it out of the grid).
// - atlas_combine_chained: a combined atlas taken straight back into the grid, not merged yet, keeps all its sources
//   when combined again, and isn't offered for cloning (each copy would merge into an atlas of its own).
// - atlas_fortress_tiles: generating a Nether fortress draws its pieces on the map as global tiles (UnionLib's
//   structure-piece hook, which replaced the 2022 mixin).
// - atlas_end_city_marker: generating an end city puts a global marker on it (UnionLib's structure hook).
// Names carry an Ats prefix: KubeJS server scripts share one scope.
ServerEvents.loaded(event => {
  const report = (name, ok, detail) => console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' ' + name + ': ' + detail)
  const guarded = (name, fn) => { try { fn() } catch (e) { report(name, false, 'threw ' + e) } }
  if (!Platform.isLoaded('antiqueatlas')) { report('atlas_config', false, 'Antique Atlas not loaded'); return }
  const server = event.server
  const $AtsAtlas = Java.loadClass('hunternif.mc.impl.atlas.AntiqueAtlas')
  const $AtsAPI = Java.loadClass('hunternif.mc.api.AtlasAPI')
  const $AtsItem = Java.loadClass('hunternif.mc.impl.atlas.item.AtlasItem')
  const $AtsComponents = Java.loadClass('hunternif.mc.impl.atlas.item.AntiqueAtlasItems$Components')
  // The component a combined atlas carries until it merges; builds before the fix (2.3.0) have none.
  const SOURCES = (() => { try { return $AtsComponents.COMBINE_SOURCES } catch (e) { return null } })()
  const $AtsFake = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
  const $AtsStack = Java.loadClass('net.minecraft.world.item.ItemStack')
  const $AtsReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  const $AtsRegs = Java.loadClass('net.minecraft.core.registries.Registries')
  const $AtsRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  const $AtsHand = Java.loadClass('net.minecraft.world.InteractionHand')
  const $AtsLevel = Java.loadClass('net.minecraft.world.level.Level')
  const $AtsComponent = Java.loadClass('net.minecraft.network.chat.Component')
  const $AtsRecipeType = Java.loadClass('net.minecraft.world.item.crafting.RecipeType')
  const $AtsInput = Java.loadClass('net.minecraft.world.item.crafting.CraftingInput')
  const $AtsList = Java.loadClass('java.util.ArrayList')
  const $AtsHolderSet = Java.loadClass('net.minecraft.core.HolderSet')
  const $AtsStructures = Java.loadClass('net.minecraft.world.level.levelgen.structure.BuiltinStructures')
  const $AtsBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
  // getLevel named by its argument: KubeJS adds a getLevel(ResourceLocation) of its own.
  const levelOf = key => server['getLevel(net.minecraft.resources.ResourceKey)'](key)
  const overworld = server.overworld(), nether = levelOf($AtsLevel.NETHER), end = levelOf($AtsLevel.END)
  const item = id => $AtsReg.ITEM.get($AtsRL.parse(id))
  // Rhino would pick the ItemStack overloads for a bare number, so these name the int ones.
  const tiles = (id, level) => $AtsAtlas.tileData['getData(int,net.minecraft.world.level.Level)'](id, level)
  const markers = (id, level) => $AtsAtlas.markersData['getMarkersData(int,net.minecraft.world.level.Level)'](id, level)
  // The overworld's, named: KubeJS hides a level's dimension() behind a property of its own.
  const labels = (id, level) => {
    const out = []
    markers(id, level).getMarkersInWorld($AtsLevel.OVERWORLD).forEach(m => out.push(String(m.getLabel().getString())))
    return out.sort()
  }
  // Uses an empty atlas as a right-click does, by a fake player in that level; returns the new atlas.
  const useEmpty = level => {
    const player = $AtsFake.getMinecraft(level)
    const empty = new $AtsStack(item('antiqueatlas:empty_antique_atlas'))
    player.setItemInHand($AtsHand.MAIN_HAND, empty)
    return empty.getItem().use(level, player, $AtsHand.MAIN_HAND).getObject()
  }
  const combine = (a, b, merge) => {
    const list = new $AtsList(); list.add(a); list.add(b)
    const input = $AtsInput.of(2, 1, list)
    let result = null
    server.getRecipeManager().getRecipesFor($AtsRecipeType.CRAFTING, input, overworld).forEach(h => {
      if (String(h.id()) == 'antiqueatlas:atlas_combine') result = h.value().assemble(input, server.registryAccess())
    })
    if (result == null) throw 'no atlas_combine recipe for two atlases'
    const sources = SOURCES != null && result.has(SOURCES) ? String(result.get(SOURCES).ids()) : 'none'
    // The merge happens on the atlas's first tick in a player's inventory, as after crafting.
    if (merge !== false) result.getItem().inventoryTick(result, overworld, $AtsFake.getMinecraft(overworld), 0, false)
    return { result: result, sources: sources }
  }

  guarded('atlas_config', () => {
    const C = $AtsAtlas.CONFIG
    const want = { scanRadius: 11, newScanInterval: 1, rescanRate: 4, markerLimit: 1024, tileSize: 8, markerSize: 16,
      playerIconWidth: 14, playerIconHeight: 16, defaultScale: 0.5, minScale: 1 / 32, maxScale: 4 }
    const wrong = [], seen = []
    Object.keys(want).forEach(k => {
      const v = Number(C[k])
      seen.push(k + ' ' + v)
      if (Math.abs(v - want[k]) > 1e-9) wrong.push(k + ' ' + v + ' (default ' + want[k] + ')')
    })
    report('atlas_config', wrong.length == 0, wrong.length ? 'not the defaults: ' + wrong.join(', ') : seen.join(', '))
  })

  guarded('atlas_numbers', () => {
    const inNether = $AtsItem.getAtlasID(useEmpty(nether))
    const inOverworld = $AtsItem.getAtlasID(useEmpty(overworld))
    report('atlas_numbers', inNether > 0 && inOverworld > 0 && inNether != inOverworld,
      'made in the Nether: Atlas #' + inNether + ', then in the overworld: Atlas #' + inOverworld)
  })

  guarded('atlas_combine', () => {
    const api = $AtsAPI.getMarkerAPI(), tileApi = $AtsAPI.getTileAPI()
    const a = useEmpty(overworld), b = useEmpty(overworld)
    const na = $AtsItem.getAtlasID(a), nb = $AtsItem.getAtlasID(b)
    const type = $AtsRL.parse('antiqueatlas:red_x_small')
    api.putMarker(overworld, true, na, type, $AtsComponent.literal('A mark'), 40, 40)
    api.putMarker(overworld, true, nb, type, $AtsComponent.literal('B mark'), 200, 200)
    tileApi.putTile(overworld, na, $AtsRL.parse('antiqueatlas:test'), 2, 2)
    tileApi.putTile(overworld, nb, $AtsRL.parse('antiqueatlas:test'), 12, 12)
    const both = combine(a, b)
    const n = $AtsItem.getAtlasID(both.result)
    const got = labels(n, overworld)
    const seen = tiles(n, overworld).getSeenChunksInWorld($AtsLevel.OVERWORLD)
    const tilesOk = seen.size() >= 2
    const pending = SOURCES != null && both.result.has(SOURCES)
    const okBoth = n != na && n != nb && got.join(',') == 'A mark,B mark' && tilesOk && !pending
    // Two copies of one atlas: its one marker, once.
    const twice = combine(a, a.copy())
    const n2 = $AtsItem.getAtlasID(twice.result)
    const got2 = labels(n2, overworld)
    const okTwice = n2 != na && got2.join(',') == 'A mark'
    report('atlas_combine', okBoth && okTwice,
      'Atlas #' + na + ' + #' + nb + ' (sources on the result: ' + both.sources + ') gave Atlas #' + n + ' with markers [' +
      got.join(', ') + '] and ' + seen.size() + ' chunks' + (pending ? ', still unmerged' : '') + '; #' + na + ' + a copy of it gave #' +
      n2 + ' with markers [' + got2.join(', ') + ']')
  })

  // A combined atlas carried straight from the result slot back into the grid, before its first tick merged it:
  // combined with a third atlas it keeps all its sources, and it can't be cloned until it has merged.
  guarded('atlas_combine_chained', () => {
    const api = $AtsAPI.getMarkerAPI(), type = $AtsRL.parse('antiqueatlas:red_x_small')
    const a = useEmpty(overworld), b = useEmpty(overworld), c = useEmpty(overworld)
    const ids = [a, b, c].map(s => $AtsItem.getAtlasID(s))
    ;['First', 'Second', 'Third'].forEach((label, i) => api.putMarker(overworld, true, ids[i], type, $AtsComponent.literal(label), 500 + 40 * i, 500))
    const ab = combine(a, b, false).result
    const list = new $AtsList(); list.add(ab); list.add(new $AtsStack(item('antiqueatlas:empty_antique_atlas')))
    const cloneInput = $AtsInput.of(2, 1, list), offered = []
    server.getRecipeManager().getRecipesFor($AtsRecipeType.CRAFTING, cloneInput, overworld).forEach(h => offered.push(String(h.id())))
    const chained = combine(ab, c, true)
    const n = $AtsItem.getAtlasID(chained.result), got = labels(n, overworld)
    const ok = SOURCES != null && got.join(',') == 'First,Second,Third' && offered.indexOf('antiqueatlas:atlas_clone') < 0
    report('atlas_combine_chained', ok, '#' + ids.join(' + #') + ', the first two not merged yet (sources ' + chained.sources +
      '), gave Atlas #' + n + ' with markers [' + got.join(', ') + ']; the unmerged pair and an empty atlas offer: ' +
      (offered.join(', ') || 'nothing'))
  })

  // Generates the chunks within r of a structure found from the given spot; returns the structure's position.
  const generateNear = (level, structureKey, x, z, r) => {
    const holder = server.registryAccess().registryOrThrow($AtsRegs.STRUCTURE).getHolderOrThrow(structureKey)
    const holders = new $AtsList(); holders.add(holder)
    const found = level.getChunkSource().getGenerator().findNearestMapStructure(level, $AtsHolderSet['direct(java.util.List)'](holders),
      new $AtsBlockPos(x, 64, z), 64, false)
    if (found == null) return null
    const pos = found.getFirst(), cx = pos.getX() >> 4, cz = pos.getZ() >> 4
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) level.getChunk(cx + dx, cz + dz)
    return pos
  }

  // A search finds where a structure could start; in the Nether, fortresses and bastions share their spots, so the
  // check takes the first spot where the chunk's own start is a fortress, and looks at the chunks of its pieces.
  guarded('atlas_fortress_tiles', () => {
    const fortress = server.registryAccess().registryOrThrow($AtsRegs.STRUCTURE).getHolderOrThrow($AtsStructures.FORTRESS).value()
    const tried = []
    let start = null, pos = null
    const origins = [[0, 0], [800, 300], [-800, -300], [300, -900], [-300, 900]]
    for (let i = 0; i < origins.length; i++) {
      let origin = origins[i]
      pos = generateNear(nether, $AtsStructures.FORTRESS, origin[0], origin[1], 5)
      if (pos == null) continue
      let s = nether.getChunk(pos.getX() >> 4, pos.getZ() >> 4).getStartForStructure(fortress)
      tried.push(pos.getX() + ', ' + pos.getZ() + (s != null && s.isValid() ? '' : ' (no fortress there)'))
      if (s != null && s.isValid()) { start = s; break }
    }
    if (start == null) { report('atlas_fortress_tiles', false, 'no fortress started at ' + (tried.join('; ') || 'any spot found')); return }
    const storage = $AtsAtlas.globalTileData.getData(nether), found = {}, chunks = {}
    const cx = pos.getX() >> 4, cz = pos.getZ() >> 4
    let pieces = 0, drawn = 0
    start.getPieces().forEach(piece => {
      const c = piece.getBoundingBox().getCenter(), x = c.getX() >> 4, z = c.getZ() >> 4
      if (Math.abs(x - cx) > 5 || Math.abs(z - cz) > 5 || chunks[x + ',' + z]) return
      chunks[x + ',' + z] = true
      pieces++
      const t = storage.getTile(x, z)
      if (t != null) { drawn++; found[String(t.getPath())] = true }
    })
    report('atlas_fortress_tiles', drawn > 0, 'fortress at ' + tried[tried.length - 1] + ': ' + drawn + ' of the ' + pieces +
      ' generated chunks its pieces centre on are drawn, as ' + (Object.keys(found).sort().join(', ') || 'nothing'))
  })

  guarded('atlas_end_city_marker', () => {
    const pos = generateNear(end, $AtsStructures.END_CITY, 1200, 0, 3)
    if (pos == null) { report('atlas_end_city_marker', false, 'no end city found near 1200, 0 in the End'); return }
    const near = []
    $AtsAtlas.globalMarkersData.getData().getMarkersInWorld($AtsLevel.END).forEach(m => {
      if (Math.abs(m.getX() - pos.getX()) < 96 && Math.abs(m.getZ() - pos.getZ()) < 96) near.push(String(m.getType()) + ' at ' + m.getX() + ', ' + m.getZ())
    })
    report('atlas_end_city_marker', near.some(s => s.indexOf('antiqueatlas:end_city') == 0),
      'end city at ' + pos.getX() + ', ' + pos.getZ() + '; global markers there: ' + (near.join('; ') || 'none'))
  })
})
