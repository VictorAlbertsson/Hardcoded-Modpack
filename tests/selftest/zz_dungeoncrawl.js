// Test server only. Dungeon Crawl in No Man's Land's biomes, and its chests as Lootr's.
// Dungeon Crawl builds a dungeon where #dungeoncrawl:has_structure/dungeon allows it (checked at the surface, over 3 by
// 3 chunks) and picks the dungeon's type and themes by the exact biome ID, falling back to its defaults. The pack's
// kubejs/data/dungeoncrawl/ gives each NML biome what the vanilla biome it is closest to gets, as for Ice and Fire:
// the tag (NML's own vanilla tags already bring in most of them) and the type and theme mappings
// (dungeon/biome_mappings/nomansland.json, theming/mappings/{primary,secondary}/nomansland.json).
// dc_nml_biomes: every NML biome the overworld can generate is in the tag exactly when its model is (or it is in
// DC_TAG_EXTRA), and rolls the same dungeon types, primary themes and secondary themes as its model (DC_ROLLS rolls
// from one seed each). An NML biome missing from DC_MODEL (a new one after an NML update) fails too.
// dc_lootr: the dungeon nearest world spawn, generated whole and kept loaded. At tick 90 every Dungeon Crawl chest in
// its pieces is Lootr's, with one of the tables Dungeon Crawl uses, and still carries the theme Dungeon Crawl stores
// on each chest (its material_blocks loot function reads it). Dungeon Crawl has no Lootr code of its own: it gives
// its chests their tables the vanilla way, which Lootr converts.
// Names carry a Dc prefix: KubeJS server scripts share one scope.
const $DcRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $DcKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $DcRegs = Java.loadClass('net.minecraft.core.registries.Registries')
const $DcBuiltIn = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $DcRandom = Java.loadClass('net.minecraft.util.RandomSource')
const $DcHolderSet = Java.loadClass('net.minecraft.core.HolderSet')
const $DcList = Java.loadClass('java.util.List')
const DC = { tick: 0, gen: null, done: false }
const DC_ROLLS = 64

// NML biome -> the vanilla biome it takes its dungeons from, or [types and tag, primary themes, secondary themes]
// for one that mixes two.
const DC_MODEL = {
  autumnal_forest: 'forest',
  // Its model would be the mangrove swamp, which Dungeon Crawl's lists don't know (they predate it): the swamp's.
  bayou: 'swamp',
  blackwater_river: 'river',
  bog: 'swamp',
  boreal_forest: 'forest',
  cave_depths: 'deep_dark',
  caves: 'dripstone_caves',
  dark_swamp: ['dark_forest', 'swamp', 'dark_forest'],
  dark_taiga: 'old_growth_spruce_taiga',
  desert_river: 'river',
  frozen_shore: 'snowy_beach',
  frozen_woods: 'snowy_taiga',
  lavender_field: 'meadow',
  lush_river: 'river',
  maple_forest: 'forest',
  maple_grove: 'grove',
  mud_beach: 'beach',
  old_growth_forest: 'old_growth_birch_forest',
  old_growth_forest_clearing: 'old_growth_birch_forest',
  old_growth_forest_edge: 'old_growth_birch_forest',
  prairie: 'plains',
  tropical_beach: 'beach',
}
// In the tag although their model isn't: No Man's Land tags Lush River as a jungle itself.
const DC_TAG_EXTRA = ['lush_river']
// The tables Dungeon Crawl gives its chests: its own, and now and then a vanilla one.
const DC_TABLES = /^(dungeoncrawl:chests\/|minecraft:chests\/(jungle_temple|simple_dungeon|stronghold_crossing)$)/

function dcSay(s) { console.info('[SELFTEST] DC ' + s) }
function dcReport(name, ok, detail) { console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' ' + name + ': ' + detail) }
function dcTry(name, fn) {
  try { fn() } catch (e) { dcReport(name, false, 'error ' + e) }
}
// A loot table key as its ID ('none' when there is none); String() because comparing a ResourceKey with null throws.
function dcTable(key) {
  const s = String(key)
  if (s == 'null') return 'none'
  const i = s.lastIndexOf(' / ') // "ResourceKey[minecraft:loot_table / dungeoncrawl:chests/stage_1]"
  return i < 0 ? s : s.substring(i + 3, s.length - 1)
}
function dcCount(map, k) { map[k] = (map[k] || 0) + 1 }

function dcBiomes(server) {
  const Type = Java.loadClass('xiroc.dungeoncrawl.dungeon.DungeonType')
  const Theme = Java.loadClass('xiroc.dungeoncrawl.theme.Theme')
  const biomes = server.registryAccess().registryOrThrow($DcRegs.BIOME)
  const structures = server.registryAccess().registryOrThrow($DcRegs.STRUCTURE)
  const dungeon = structures.get($DcRL.parse('dungeoncrawl:dungeon'))
  const possible = server.overworld().getChunkSource().getGenerator().getBiomeSource().possibleBiomes()
  const holder = id => biomes['getHolder(net.minecraft.resources.ResourceKey)']($DcKey.create($DcRegs.BIOME, $DcRL.parse(id)))
  // The same seed for both biomes: equal mappings give equal sequences.
  const rolls = (id, roll) => {
    const r = $DcRandom.create(4711), out = []
    for (let i = 0; i < DC_ROLLS; i++) out.push(String(roll(id, r)))
    return out
  }
  const summary = list => {
    const n = {}
    list.forEach(k => dcCount(n, k.replace('dungeoncrawl:', '')))
    return Object.keys(n).sort().map(k => k + ' ' + n[k]).join(', ')
  }
  const kinds = [
    ['dungeon types', (id, r) => Type.randomType($DcRL.parse(id), r).source()],
    ['primary themes', (id, r) => Theme.randomTheme(id, r).getKey()],
    ['secondary themes', (id, r) => Theme.randomSecondaryTheme(id, r).getKey()]
  ]
  const problems = [], inTag = []
  let checked = 0
  biomes.holders().toList().forEach(h => {
    const id = h.key().location()
    if (id.getNamespace() != 'nomansland' || !possible.contains(h)) return
    const name = String(id.getPath())
    const model = DC_MODEL[name]
    if (!model) { problems.push(name + ' is not in DC_MODEL (new NML biome?)'); return }
    checked++
    const models = typeof model == 'string' ? [model, model, model] : model
    const has = dungeon.biomes().contains(h)
    const modelHas = dungeon.biomes().contains(holder('minecraft:' + models[0]).get())
    if (has) inTag.push(name)
    if (has != (modelHas || DC_TAG_EXTRA.indexOf(name) >= 0))
      problems.push(name + (has ? ' gets' : ' gets no') + ' dungeons, its model ' + models[0] + (modelHas ? ' does' : ' doesn\'t'))
    kinds.forEach((k, i) => {
      const got = rolls(String(id), k[1]), want = rolls('minecraft:' + models[i], k[1])
      if (got.join() != want.join())
        problems.push(name + ' ' + k[0] + ': ' + summary(got) + '; ' + models[i] + ': ' + summary(want))
    })
  })
  Object.keys(DC_MODEL).forEach(name => {
    const h = holder('nomansland:' + name)
    if (!h.isPresent() || !possible.contains(h.get())) problems.push(name + ' is in DC_MODEL but not an overworld NML biome')
  })
  dcSay('NML biomes with dungeons (' + inTag.length + '): ' + inTag.sort().join(', '))
  dcReport('dc_nml_biomes', problems.length == 0, checked + ' NML overworld biomes checked' +
    (problems.length ? '; ' + problems.join('; ') : ', all as their models'))
}

// The dungeon nearest world spawn (as /locate finds it), generated whole and kept loaded for the scan.
function dcGenerate(server) {
  const level = server.overworld()
  const structures = server.registryAccess().registryOrThrow($DcRegs.STRUCTURE)
  const holder = structures.getHolderOrThrow($DcKey.create($DcRegs.STRUCTURE, $DcRL.parse('dungeoncrawl:dungeon')))
  const spawn = level.getSharedSpawnPos()
  const found = level.getChunkSource().getGenerator().findNearestMapStructure(level,
    $DcHolderSet['direct(java.util.List)']($DcList.of(holder)), spawn, 100, false)
  if (found == null) { dcReport('dc_lootr', false, 'no dungeon found around world spawn'); return }
  const pos = found.getFirst()
  const start = level.getChunk(pos.getX() >> 4, pos.getZ() >> 4).getStartForStructure(holder.value())
  if (start == null || !start.isValid()) { dcReport('dc_lootr', false, 'no dungeon start at ' + pos.toShortString()); return }
  const box = start.getBoundingBox(), chunks = []
  for (let cx = box.minX() >> 4; cx <= box.maxX() >> 4; cx++) for (let cz = box.minZ() >> 4; cz <= box.maxZ() >> 4; cz++) chunks.push([cx, cz])
  if (chunks.length > 400) { dcReport('dc_lootr', false, 'the dungeon at ' + pos.toShortString() + ' spans ' + chunks.length + ' chunks'); return }
  const t0 = Date.now()
  chunks.forEach(c => { level.getChunk(c[0], c[1]); level.setChunkForced(c[0], c[1], true) })
  const biome = String(level.getBiome(pos).unwrapKey().get().location())
  const d = Math.round(Math.hypot(pos.getX() - spawn.getX(), pos.getZ() - spawn.getZ()))
  // The dungeon's own pieces: its overall box reaches from deep underground to the sky and takes in whatever else
  // generated there (campsites, mineshafts, NML's cave pots).
  const pieces = []
  start.getPieces().forEach(p => pieces.push(p.getBoundingBox()))
  DC.gen = { level: level, pieces: pieces, chunks: chunks, where: box.getCenter().toShortString() + ' (' + biome + ', ' +
    d + ' blocks from spawn, ' + chunks.length + ' chunks, ' + pieces.length + ' pieces)' }
  dcSay('generated the dungeon at ' + DC.gen.where + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s')
}

// Dungeon Crawl's chests are those with its theme on them (it stores one on every chest it fills, whatever the
// table) or with one of its own tables (a chest that lost its theme). Other containers inside its pieces (another
// structure overlapping it) are only listed.
function dcScan() {
  const g = DC.gen, tables = {}, unconverted = {}, unthemed = {}, foreign = {}, others = {}, problems = []
  let chests = 0, lootr = 0
  const inPieces = pos => g.pieces.some(b => b.isInside(pos))
  g.chunks.forEach(c => {
    const chunk = g.level.getChunkSource().getChunkNow(c[0], c[1])
    if (chunk == null) { problems.push('chunk ' + c.join(',') + ' not loaded'); return }
    chunk.getBlockEntities().values().forEach(be => {
      if (!inPieces(be.getBlockPos())) return
      const id = String($DcBuiltIn.BLOCK_ENTITY_TYPE.getKey(be.getType()))
      const isLootr = id.indexOf('lootr:') == 0
      if (!isLootr && typeof be.getLootTable !== 'function') { dcCount(others, id); return }
      const table = dcTable(isLootr ? be.getInfoLootTable() : be.getLootTable())
      const themed = be.getPersistentData().contains('dungeoncrawl')
      if (!themed && table.indexOf('dungeoncrawl:') != 0) { dcCount(foreign, id + ' ' + table); return }
      chests++
      if (isLootr) { lootr++; dcCount(tables, table) } else dcCount(unconverted, id + ' ' + table)
      if (!themed) dcCount(unthemed, table)
    })
  })
  g.chunks.forEach(c => g.level.setChunkForced(c[0], c[1], false))
  const strange = Object.keys(tables).filter(t => !DC_TABLES.test(t))
  if (chests == 0) problems.push('no Dungeon Crawl chests')
  if (Object.keys(unconverted).length) problems.push('not Lootr\'s: ' + JSON.stringify(unconverted))
  if (strange.length) problems.push('tables Dungeon Crawl doesn\'t use: ' + strange.join(', '))
  if (Object.keys(unthemed).length) problems.push('without Dungeon Crawl\'s theme: ' + JSON.stringify(unthemed))
  dcSay('other containers in the dungeon\'s pieces: ' + JSON.stringify(foreign))
  dcSay('other block entities in the dungeon\'s pieces: ' + JSON.stringify(others))
  dcReport('dc_lootr', problems.length == 0, 'dungeon at ' + g.where + ': ' + chests + ' Dungeon Crawl chests, ' +
    lootr + ' of them Lootr\'s ' + JSON.stringify(tables) + (problems.length ? '; ' + problems.join('; ') : ''))
}

ServerEvents.loaded(event => {
  if (!Platform.isLoaded('dungeoncrawl')) { dcReport('dc_nml_biomes', false, 'Dungeon Crawl not loaded'); return }
  dcTry('dc_nml_biomes', () => dcBiomes(event.server))
  dcTry('dc_lootr', () => dcGenerate(event.server))
})

ServerEvents.tick(event => {
  if (DC.done || DC.gen == null || ++DC.tick < 90) return
  DC.done = true
  dcTry('dc_lootr', () => dcScan())
})
