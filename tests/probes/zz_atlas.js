// Measurements for Antique Atlas 8 (the pack's build from antique-atlas-mod/, in the pack since 2.0.0; written for
// its trial, 2026-12-16):   PROBES=atlas bash tests/run.sh
// It prints [PROBE] lines:
// - aa_mods, aa_config: the versions that loaded and the settings the server uses.
// - aa_recipes: the mod's own recipes, and every crafting recipe that a book (or a book and quill) with a compass
//   matches, to show clashes.
// - aa_create: a test player uses an empty atlas and gets a numbered one.
// - aa_scan: the same player carries it at spawn for 70 ticks (the atlas scans once a second): chunks on the map
//   after each scan, the time each scan took, and the tiles (biome IDs, or the mod's own like water pools). The
//   chunks of the scan circle are generated and kept loaded first, as a client with a view distance of 11 or more
//   would have them. The player isn't added to the world (a test player the world ticks crashes AppleSkin); the
//   probe ticks the atlas in its inventory itself. The first scan includes the code warming up, so once the first
//   atlas has scanned twice, a second, new atlas scans once: a whole circle warm, about what a rescan costs.
// - aa_water: for the chunks drawn as river (any chunk about a fifth water or more: a water column counts four times
//   a land column), the biome the game has there and how much of the chunk's surface is water.
//   Generating the circle backs up light updates for a while; tests that depend on lighting can fail in such a run.
// - aa_clone: the copy recipe (atlas + empty atlas) gives an atlas with the same number, so the two share one map.
// - aa_death: a second player carrying a copy dies: grave markers on the shared map (one expected), whether the
//   atlas stays in the inventory (the graves mod takes it otherwise), and whether it is in the keep-on-death tag.
//   That player is added, killed and removed within one tick.
// Names carry an Aa prefix: KubeJS server scripts share one scope.
const $AaRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $AaReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $AaRegs = Java.loadClass('net.minecraft.core.registries.Registries')
const $AaStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $AaUUID = Java.loadClass('java.util.UUID')
const $AaProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $AaServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $AaClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $AaFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $AaRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $AaHand = Java.loadClass('net.minecraft.world.InteractionHand')
const $AaHeight = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const $AaLevel = Java.loadClass('net.minecraft.world.level.Level')
const $AaRecipeType = Java.loadClass('net.minecraft.world.item.crafting.RecipeType')
const $AaCraftingInput = Java.loadClass('net.minecraft.world.item.crafting.CraftingInput')
const $AaTagKey = Java.loadClass('net.minecraft.tags.TagKey')
const $AaArrayList = Java.loadClass('java.util.ArrayList')
const $AaBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const AA = { on: false, tick: 0, done: false, scanMs: [], seenAfter: [], scanError: false, forced: [] }
const AA_TICKS = 70

function aaOut(s) { console.info('[PROBE] ' + s) }
function aaTry(name, fn) {
  try { fn() } catch (e) {
    aaOut(name + ': ERROR ' + e)
    let j = e.javaException
    if (j && j.getStackTrace) { let f = j.getStackTrace(); for (let i = 0; i < f.length && i < 10; i++) aaOut('    at ' + f[i]) }
  }
}
function aaList(a, b) { let l = new $AaArrayList(); l.add(a); l.add(b); return l }
function aaItem(id) { return $AaReg.ITEM.get($AaRL.parse(id)) }
function aaId(stack) { return String($AaReg.ITEM.getKey(stack.getItem())) }
function aaNumber(stack) { return Java.loadClass('hunternif.mc.impl.atlas.item.AtlasItem').getAtlasID(stack) }
function aaMod() { return Java.loadClass('hunternif.mc.impl.atlas.AntiqueAtlas') }
function aaPlayer(server, level, name, x, z) {
  let p = new $AaServerPlayer(server, level, new $AaProfile($AaUUID.randomUUID(), name), $AaClientInfo.createDefault())
  p.connection = $AaFakePlayers.getMinecraft(level).connection
  p.setPos(x + 0.5, level.getHeight($AaHeight.MOTION_BLOCKING, x, z), z + 0.5)
  return p
}
function aaSeen(level) {
  return aaMod().tileData['getData(int,net.minecraft.world.level.Level)'](AA.id, level).getSeenChunksInWorld($AaLevel.OVERWORLD)
}

function aaMods() {
  let out = []
  ;['antiqueatlas', 'unionlib'].forEach(id => out.push(id + ' ' + (Platform.isLoaded(id) ? Platform.getInfo(id).getVersion() : 'missing')))
  aaOut('aa_mods: ' + out.join(', '))
}

function aaConfig() {
  let C = aaMod().CONFIG
  aaOut('aa_config: itemNeeded ' + C.itemNeeded + ', autoDeathMarker ' + C.autoDeathMarker + ', autoNetherPortalMarkers ' +
    C.autoNetherPortalMarkers + ', autoVillageMarkers ' + C.autoVillageMarkers + ', scanRadius ' + C.scanRadius +
    ', newScanInterval ' + C.newScanInterval + ' s, doRescan ' + C.doRescan + ' (every ' + C.rescanRate + ' scans), forceChunkLoading ' +
    C.forceChunkLoading + ', minimap ' + C.minimap)
}

function aaRecipes(server, level) {
  let rm = server.getRecipeManager(), own = []
  rm.getRecipes().forEach(h => { if (String(h.id().getNamespace()) == 'antiqueatlas') own.push(String(h.id().getPath())) })
  aaOut('aa_recipes: the mod\'s own: ' + own.sort().join(', '))
  ;[['minecraft:book', 'minecraft:compass'], ['minecraft:writable_book', 'minecraft:compass']].forEach(pair => {
    let input = $AaCraftingInput.of(2, 1, aaList(new $AaStack(aaItem(pair[0])), new $AaStack(aaItem(pair[1]))))
    let hits = []
    rm.getRecipesFor($AaRecipeType.CRAFTING, input, level).forEach(h =>
      hits.push(String(h.id()) + ' -> ' + aaId(h.value().assemble(input, server.registryAccess()))))
    aaOut('aa_recipes: ' + pair.join(' + ') + ' matches ' + (hits.length ? hits.join('; ') : 'nothing'))
  })
}

// Uses an empty atlas from the player's main hand, as a right-click does; the result holds the new atlas.
function aaUseEmpty(level, p) {
  let empty = new $AaStack(aaItem('antiqueatlas:empty_antique_atlas'))
  p.setItemInHand($AaHand.MAIN_HAND, empty)
  return empty.getItem().use(level, p, $AaHand.MAIN_HAND)
}

function aaCreate(server, level) {
  let spawn = level.getSharedSpawnPos()
  let p = aaPlayer(server, level, 'AtlasMaker', spawn.getX(), spawn.getZ())
  AA.player = p
  let res = aaUseEmpty(level, p)
  let atlas = res.getObject()
  AA.atlas = atlas
  AA.id = aaNumber(atlas)
  AA.atlas2 = aaUseEmpty(level, p).getObject()
  p.setItemInHand($AaHand.MAIN_HAND, atlas)
  aaOut('aa_create: ' + res.getResult() + ', got ' + aaId(atlas) + ' x' + atlas.getCount() + ', atlas number ' + AA.id +
    ', shown as "' + atlas.getHoverName().getString() + '"')
}

// Generates the chunks of the scan circle around the player and keeps them loaded until the probe ends.
function aaLoadCircle(level) {
  let r = aaMod().CONFIG.scanRadius, cx = AA.player.chunkPosition().x, cz = AA.player.chunkPosition().z, t0 = Date.now()
  for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (dx * dx + dz * dz > r * r) continue
    level.getChunk(cx + dx, cz + dz)
    level.setChunkForced(cx + dx, cz + dz, true)
    AA.forced.push([cx + dx, cz + dz])
  }
  aaOut('aa_scan: generated and loaded ' + AA.forced.length + ' chunks around the player in ' + Math.round((Date.now() - t0) / 1000) + ' s')
}

function aaScanTick(level) {
  let t0 = Date.now()
  AA.atlas.getItem().inventoryTick(AA.atlas, level, AA.player, 0, true)
  let ms = Date.now() - t0
  if (level.getTime() % 20 != 0) return
  AA.scanMs.push(ms)
  AA.seenAfter.push(aaSeen(level).size())
  if (AA.scanMs.length == 2) {
    t0 = Date.now()
    AA.atlas2.getItem().inventoryTick(AA.atlas2, level, AA.player, 1, false)
    AA.warmMs = Date.now() - t0
    AA.warmSeen = aaMod().tileData['getData(int,net.minecraft.world.level.Level)'](aaNumber(AA.atlas2), level).getSeenChunksInWorld($AaLevel.OVERWORLD).size()
  }
}

function aaScanReport(level) {
  let seen = aaSeen(level), hist = {}
  seen.values().forEach(rl => { let k = String(rl); hist[k] = (hist[k] || 0) + 1 })
  let tiles = Object.keys(hist).sort((a, b) => hist[b] - hist[a]).map(k => k + ' ' + hist[k])
  let r = aaMod().CONFIG.scanRadius, cx = AA.player.chunkPosition().x, cz = AA.player.chunkPosition().z, inCircle = 0, loaded = 0
  for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (dx * dx + dz * dz > r * r) continue
    inCircle++
    if (level.getChunkSource().hasChunk(cx + dx, cz + dz)) loaded++
  }
  aaOut('aa_scan: ' + seen.size() + ' chunks on the map; after each scan: ' + AA.seenAfter.join(', ') + '; ms per scan: ' +
    AA.scanMs.join(', ') + '; chunks in the scan circle ' + inCircle + ', loaded ' + loaded +
    '; a second, new atlas scanned warm: ' + AA.warmSeen + ' chunks in ' + AA.warmMs + ' ms (atlas number ' + aaNumber(AA.atlas2) + ')')
  aaOut('aa_scan: tiles: ' + tiles.join(', '))
}

function aaWater(level) {
  let biomes = {}, fractions = [], n = 0
  aaSeen(level).entrySet().forEach(e => {
    if (String(e.getValue()) != 'minecraft:river') return
    n++
    let x0 = e.getKey().x * 16, z0 = e.getKey().z * 16, water = 0
    for (let dx = 0; dx < 16; dx++) for (let dz = 0; dz < 16; dz++) {
      let y = level.getHeight($AaHeight.MOTION_BLOCKING, x0 + dx, z0 + dz)
      if (String($AaReg.BLOCK.getKey(level.getBlockState(new $AaBlockPos(x0 + dx, y - 1, z0 + dz)).getBlock())) == 'minecraft:water') water++
    }
    fractions.push(Math.round(water * 100 / 256))
    let b = String(level.getBiome(new $AaBlockPos(x0 + 8, 63, z0 + 8)).unwrapKey().get().location())
    biomes[b] = (biomes[b] || 0) + 1
  })
  fractions.sort((a, b) => a - b)
  let pct = q => fractions.length ? fractions[Math.min(fractions.length - 1, Math.floor(q * fractions.length))] : '-'
  aaOut('aa_water: ' + n + ' chunks drawn as river; the biome there (chunk centre, sea level): ' +
    Object.keys(biomes).sort((a, b) => biomes[b] - biomes[a]).map(k => k + ' ' + biomes[k]).join(', ') +
    '; surface water per chunk: lowest ' + pct(0) + '%, quarter ' + pct(0.25) + '%, median ' + pct(0.5) + '%, three quarters ' + pct(0.75) +
    '%; chunks under 50% water: ' + fractions.filter(f => f < 50).length)
}

function aaClone(server, level) {
  let input = $AaCraftingInput.of(2, 1, aaList(AA.atlas.copy(), new $AaStack(aaItem('antiqueatlas:empty_antique_atlas'))))
  let r = server.getRecipeManager().getRecipeFor($AaRecipeType.CRAFTING, input, level)
  if (!r.isPresent()) { aaOut('aa_clone: no recipe matches atlas + empty atlas'); return }
  let out = r.get().value().assemble(input, server.registryAccess())
  aaOut('aa_clone: ' + r.get().id() + ' gives ' + aaId(out) + ' x' + out.getCount() + ', number ' + aaNumber(out) + ' (original ' + AA.id + ')')
}

function aaTombs(level) {
  let n = 0
  aaMod().markersData['getMarkersData(int,net.minecraft.world.level.Level)'](AA.id, level).getMarkersInWorld($AaLevel.OVERWORLD)
    .forEach(m => { if (String(m.getType()) == 'antiqueatlas:tomb') n++ })
  return n
}

function aaDeath(server, level) {
  let spawn = level.getSharedSpawnPos()
  let p = aaPlayer(server, level, 'AtlasMourner', spawn.getX() + 6, spawn.getZ() + 6)
  p.getInventory().setItem(0, AA.atlas.copy())
  let before = aaTombs(level)
  level.addNewPlayer(p)
  try {
    p.kill()
  } finally {
    level.removePlayerImmediately(p, $AaRemoval.DISCARDED)
  }
  let after = aaTombs(level), kept = false, inv = p.getInventory()
  for (let i = 0; i < inv.getContainerSize(); i++) if (aaId(inv.getItem(i)) == 'antiqueatlas:antique_atlas') kept = true
  let soulbound = $AaTagKey.create($AaRegs.ITEM, $AaRL.parse('yigd:natural_soulbound'))
  let tagged = ['antiqueatlas:antique_atlas', 'antiqueatlas:empty_antique_atlas']
    .filter(id => new $AaStack(aaItem(id))['is(net.minecraft.tags.TagKey)'](soulbound))
  aaOut('aa_death: grave markers on the shared map before ' + before + ', after one death ' + after +
    '; atlas still in the dead player\'s inventory: ' + kept + '; in yigd:natural_soulbound: ' + (tagged.length ? tagged.join(', ') : 'neither atlas'))
}

ServerEvents.loaded(event => {
  if (!Platform.isLoaded('antiqueatlas')) { aaOut('aa: Antique Atlas not loaded, nothing to do'); return }
  let server = event.server, level = server.overworld()
  aaTry('aa_mods', () => aaMods())
  aaTry('aa_config', () => aaConfig())
  aaTry('aa_recipes', () => aaRecipes(server, level))
  aaTry('aa_create', () => aaCreate(server, level))
  if (AA.player) aaTry('aa_scan', () => aaLoadCircle(level))
  AA.on = AA.atlas != null
})

ServerEvents.tick(event => {
  if (!AA.on || AA.done) return
  let server = event.server, level = server.overworld()
  if (++AA.tick <= AA_TICKS) {
    if (!AA.scanError) aaTry('aa_scan', () => { AA.scanError = true; aaScanTick(level); AA.scanError = false })
    return
  }
  AA.done = true
  aaTry('aa_scan', () => aaScanReport(level))
  aaTry('aa_water', () => aaWater(level))
  aaTry('aa_clone', () => aaClone(server, level))
  aaTry('aa_death', () => aaDeath(server, level))
  AA.forced.forEach(c => level.setChunkForced(c[0], c[1], false))
  aaOut('aa: done')
})
