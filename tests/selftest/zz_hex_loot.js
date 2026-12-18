// Test server only. Hex Casting's chest loot (scrolls of great spells, ancient cyphers, lore pages) in every chest a
// player can find, at half Hex's default rates (HEX_SHARE; since 2026-12-18). Hex's own loot modifiers cover 17 vanilla
// tables; kubejs/data/hexcasting/loot_modifiers/ replaces them with halved copies, and the pack's
// kubejs/data/hardcoded/loot_modifiers/hex_loot/ add each kind to every other chest table:
//   scrolls  count range 1 (0 to 1 scroll), Hex's value for ordinary chests (dungeon, mineshaft, fortress); its richer
//            tables keep their own 2 to 5. Every scroll modifier also has a 50% chance condition: a scroll in one
//            ordinary chest in six instead of three (a count range can't be halved, it's a whole number).
//   cyphers  20%, half Hex's DEFAULT_CYPHER_CHANCE
//   lore     20%, half Hex's DEFAULT_LORE_CHANCE
// A chest table is any loaded loot table with the chest parameter set, whatever mod it comes from, or one with no
// parameter set declared whose path says chest or barrel (Ice and Fire, Artifacts and Nether Expansion leave the type
// out of their chest tables; such a table loads with the generic set, like many mob and item tables), minus HEX_SKIP.
// hex_loot_everywhere: for every chest table, the loot modifiers for its ID are applied HEX_ROLLS times, as NeoForge
// applies them to every roll of it. Each kind must turn up; no single application may give more scrolls than the
// table's count range or more than one cypher or lore page (that would mean two modifiers cover it); each kind's hit
// rate must be within five standard deviations of HEX_SHARE of its default. HEX_ROLLS is high enough that the full
// default rate falls outside that (an override that stopped applying shows). A new mod's chest tables fail this
// until they are added to the hex_loot files or to HEX_SKIP.
// Also printed, for reading: one line per chest table with what it got, and the skipped ones.
// Names carry an Hl prefix: KubeJS server scripts share one scope.
const $HlRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $HlKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $HlRegs = Java.loadClass('net.minecraft.core.registries.Registries')
const $HlItems = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $HlSets = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')

const HEX_ROLLS = 1000
const HEX_SHARE = 0.5 // of Hex's default rates
// Chest tables a player never finds as a chest of their own (an entry ending in /, : or _ is a prefix):
const HEX_SKIP = [
  // pools that other tables pull in, never rolled on their own (Hex loot here would come on top of the table's own)
  'artifacts:inject/', 'artifacts:chests/campsite_barrel/', 'endrem:minecraft/', 'farmersdelight:chests/fd_',
  'nomansland:chests/hardtack_addition', 'nomansland:chests/warding_effigy_addition',
  'nomansland:chests/warding_effigy_extra_addition', 'minecraft:chests/trial_chambers/reward_common',
  'minecraft:chests/trial_chambers/reward_rare', 'minecraft:chests/trial_chambers/reward_unique',
  'minecraft:chests/trial_chambers/reward_ominous_common', 'minecraft:chests/trial_chambers/reward_ominous_rare',
  'minecraft:chests/trial_chambers/reward_ominous_unique', 'hexcasting:',
  // not chests: dispensers (No Man's Delight's dungeon trap is one), decorated pots and No Man's Land's clay pots
  // (its cave pots are in every cave), trial spawner drops, Lootr's own tables
  'minecraft:dispensers/', 'minecraft:chests/jungle_temple_dispenser', 'nomansdelight:blocks/bomb_trap',
  'minecraft:pots/', 'minecraft:spawners/', 'nomansland:chests/alchemist_pot_', 'nomansland:chests/ancient_pot_cave',
  'lootr:',
  // not found in the world: the bonus chest, No Man's Land's debug table, Tide's fishing crates
  'minecraft:chests/spawn_bonus_chest', 'nomansland:chests/debug_treasure_maps', 'tide:chests/crates/'
]
function hlSkipped(name) {
  return HEX_SKIP.some(s => {
    const last = s.charAt(s.length - 1)
    return last == '/' || last == ':' || last == '_' ? name.indexOf(s) == 0 : name == s
  })
}

ServerEvents.loaded(event => {
  const server = event.server
  const Builder = Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder')
  const LootTable = Java.loadClass('net.minecraft.world.level.storage.loot.LootTable')
  const Params = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams')
  const Vec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
  const Hex = Java.loadClass('at.petrak.hexcasting.common.loot.HexLootHandler')
  const say = s => console.info('[SELFTEST] HEXLOOT ' + s)

  // Hex's own scroll count ranges; every other table gets 1.
  const scrollRange = {}
  Hex.DEFAULT_SCROLL_INJECTS.forEach(inj => { scrollRange[String(inj.injectee())] = Number(inj.countRange()) })
  const cypherRate = HEX_SHARE * Number(Hex.DEFAULT_CYPHER_CHANCE)
  const loreRate = HEX_SHARE * Number(Hex.DEFAULT_LORE_CHANCE)

  const loot = server.reloadableRegistries()
  const chests = [], skipped = [], untyped = []
  loot.getKeys($HlRegs.LOOT_TABLE).forEach(id => {
    const name = String(id), set = loot.getLootTable($HlKey.create($HlRegs.LOOT_TABLE, id)).getParamSet()
    if (set != $HlSets.CHEST && !(set == $HlSets.ALL_PARAMS && /chest|barrel/.test(name))) return
    if (hlSkipped(name)) { skipped.push(name); return }
    chests.push(name)
    if (set == $HlSets.ALL_PARAMS) untyped.push(name)
  })
  chests.sort(); skipped.sort(); untyped.sort()
  say('skipped (' + skipped.length + '): ' + skipped.join(', '))
  say('chest tables with no parameter set declared (' + untyped.length + '): ' + untyped.join(', '))

  const problems = []
  const within = (hits, p) => Math.abs(hits - HEX_ROLLS * p) <= 5 * Math.sqrt(HEX_ROLLS * p * (1 - p))
  chests.forEach(name => {
    const id = $HlRL.parse(name), r = scrollRange[name] || 1
    // An empty table carrying the chest table's ID: rolling it applies the loot modifiers for that ID, as NeoForge does
    // for every table, without rolling the table itself (some draw treasure maps, which search for structures).
    const empty = LootTable.lootTable().build()
    empty.setLootTableId(id)
    const hits = { scroll: 0, cypher: 0, lore: 0 }, most = { scroll: 0, cypher: 0, lore: 0 }
    const params = new Builder(server.overworld()).withParameter(Params.ORIGIN, new Vec3(0, 64, 0))
      .create($HlSets.CHEST)
    for (let i = 0; i < HEX_ROLLS; i++) {
      let n = { scroll: 0, cypher: 0, lore: 0 }
      empty.getRandomItems(params).forEach(s => {
        let item = String($HlItems.ITEM.getKey(s.getItem()))
        if (item == 'hexcasting:scroll') n.scroll += s.getCount()
        else if (item == 'hexcasting:ancient_cypher') n.cypher += s.getCount()
        else if (item == 'hexcasting:lore_fragment') n.lore += s.getCount()
      })
      Object.keys(n).forEach(k => { if (n[k] > 0) hits[k]++; if (n[k] > most[k]) most[k] = n[k] })
    }
    say(name + ': scrolls ' + hits.scroll + '/' + HEX_ROLLS + ' (up to ' + most.scroll + ', range ' + r + '), ' +
      'cyphers ' + hits.cypher + ', lore ' + hits.lore)
    const missing = Object.keys(hits).filter(k => hits[k] == 0)
    if (missing.length) { problems.push(name + ' has no ' + missing.join(', ')); return }
    if (most.scroll > r) problems.push(name + ': ' + most.scroll + ' scrolls at once (range ' + r + ')')
    if (most.cypher > 1 || most.lore > 1) {
      problems.push(name + ': ' + most.cypher + ' cyphers, ' + most.lore + ' lore pages at once')
    }
    const scrollRate = HEX_SHARE * r / (2 * r + 1)
    if (!within(hits.scroll, scrollRate)) problems.push(name + ': scrolls in ' + hits.scroll + ' of ' + HEX_ROLLS)
    if (!within(hits.cypher, cypherRate)) problems.push(name + ': cyphers in ' + hits.cypher + ' of ' + HEX_ROLLS)
    if (!within(hits.lore, loreRate)) problems.push(name + ': lore in ' + hits.lore + ' of ' + HEX_ROLLS)
  })
  if (chests.length < 50) problems.push('only ' + chests.length + ' chest tables found')
  console.info('[SELFTEST] ' + (problems.length == 0 ? 'PASS' : 'FAIL') + ' hex_loot_everywhere: ' + chests.length +
    ' chest tables (' + skipped.length + ' skipped), ' + HEX_ROLLS + ' rolls each' + (problems.length ?
      '; ' + problems.length + ' problems: ' + problems.join('; ') :
      '; scrolls, cyphers and lore in every one at ' + HEX_SHARE + ' of the default rates'))
})
