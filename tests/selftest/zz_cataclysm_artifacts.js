// Test server only. How L_Ender's Cataclysm and Artifacts are set up (kubejs/server_scripts/cataclysm.js,
// config/artifacts/):
// 1. cataclysm_left_out: the Cursium Helmet and the Ignitium Elytra Chestplate have no recipe left (their own two are
//    gone, and no other recipe makes them), while the rest of their sets can still be made.
// 2. artifacts_left_out: Night Vision Goggles, Scarf of Invisibility and Helium Flamingo aren't generated as loot and
//    their effects are off, as the game loaded the config. 1000 rolls of Artifacts' own artifact table (chests,
//    mimics and archaeology all draw from it) give other artifacts but never these, and their own item tables give
//    nothing.
// 3. artifacts_config: artifacts half as common as by default (rarity 2), and campsites without light sources.
// 4. cataclysm_bosses_default: the bosses' health and attack multipliers are 1 (Hard difficulty already hits x1.5).
// 5. boss_trinkets: each boss's own loot table, rolled as a player kill, gives its Trinkets and Baubles trinket at the
//    planned rate (15%, the Amethyst Crab's Teddy Bear 5%; within four standard deviations) and no other trinket, and
//    still gives its own loot; rolled as a kill without a player it never gives the trinket
//    (kubejs/data/hardcoded/loot_modifiers/boss_trinkets/). Cataclysm rolls a boss's loot table the moment it dies,
//    before the death animation, so the player kill counts as it would for a vanilla mob.
// The Curios slots are checked by zz_starter_kits.js (curios_slots).
// Names carry a Ca prefix: KubeJS server scripts share one scope.
const $CaRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $CaReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $CaRegs = Java.loadClass('net.minecraft.core.registries.Registries')
const $CaResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const CA_LEFT_OUT = ['cataclysm:cursium_helmet', 'cataclysm:ignitium_elytra_chestplate']
const CA_LEFT_OUT_ARTIFACTS = ['night_vision_goggles', 'scarf_of_invisibility', 'helium_flamingo']

function caLeftOut(server) {
  let problems = [], recipes = {}, made = {}
  server.getRecipeManager().getRecipes().forEach(h => {
    let id = String(h.id())
    recipes[id] = true
    try {
      let out = String($CaReg.ITEM.getKey(h.value().getResultItem(server.registryAccess()).getItem()))
      if (CA_LEFT_OUT.indexOf(out) >= 0) made[out] = id
    } catch (e) { /* recipes without a fixed result */ }
  })
  ;['cataclysm:smithing/cursium_helmet', 'cataclysm:weapon_infusion/ignitium_elytra_chestplate'].forEach(id => {
    if (recipes[id]) problems.push(id + ' is still there')
  })
  for (let out in made) problems.push(out + ' is made by ' + made[out])
  // Controls: the rest of the Cursium set and another fusion recipe are still there.
  ;['cataclysm:smithing/cursium_chestplate', 'cataclysm:weapon_infusion/the_immolator'].forEach(id => {
    if (!recipes[id]) problems.push('control: ' + id + ' is missing')
  })
  report('cataclysm_left_out', problems.length == 0, problems.length ? problems.join('; ') :
    'no recipe makes ' + CA_LEFT_OUT.join(' or ') + '; the rest of their sets can still be made')
}

function caRoll(server, table, n) {
  const Builder = Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder')
  const Params = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams')
  const Sets = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')
  const Vec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
  let loot = server.reloadableRegistries().getLootTable($CaResourceKey.create($CaRegs.LOOT_TABLE, $CaRL.parse(table)))
  let got = {}
  for (let i = 0; i < n; i++) {
    let params = new Builder(server.overworld()).withParameter(Params.ORIGIN, new Vec3(0, 64, 0)).create(Sets.CHEST)
    loot.getRandomItems(params).forEach(s => {
      let id = String($CaReg.ITEM.getKey(s.getItem()))
      got[id] = (got[id] || 0) + s.getCount()
    })
  }
  return got
}

function caArtifactsLeftOut(server) {
  const Artifacts = Java.loadClass('artifacts.Artifacts')
  let items = Artifacts.CONFIG.items, problems = []
  // generateAsLoot can't be read here (it sits in a package-private class), so the loot rolls below check it: an
  // item's own table, artifacts:items/<name>, gives the item exactly when generateAsLoot is on.
  let settings = [
    ['scarf_of_invisibility enabled', items.scarfOfInvisibility.enabled.get(), false],
    ['night_vision_goggles strength', Number(items.nightVisionGoggles.strength.get()), 0],
    ['helium_flamingo flightDuration', Number(items.heliumFlamingo.flightDuration.get()), 0]
  ]
  settings.forEach(s => { if (s[1] != s[2]) problems.push(s[0] + ' is ' + s[1]) })
  let got = caRoll(server, 'artifacts:artifact', 1000), artifacts = 0
  for (let id in got) {
    if (id.indexOf('artifacts:') == 0) artifacts += got[id]
    if (CA_LEFT_OUT_ARTIFACTS.indexOf(id.replace('artifacts:', '')) >= 0) problems.push(id + ' dropped ' + got[id] + ' times')
  }
  if (artifacts < 500) problems.push('control: only ' + artifacts + ' artifacts in 1000 rolls of artifacts:artifact')
  CA_LEFT_OUT_ARTIFACTS.forEach(name => {
    let own = caRoll(server, 'artifacts:items/' + name, 50)
    if (Object.keys(own).length) problems.push('artifacts:items/' + name + ' gives ' + JSON.stringify(own))
  })
  report('artifacts_left_out', problems.length == 0, problems.length ? problems.join('; ') :
    'not loot and effects off: ' + CA_LEFT_OUT_ARTIFACTS.join(', ') + '; 1000 rolls gave ' + artifacts + ' other artifacts')
}

function caArtifactsConfig() {
  const Artifacts = Java.loadClass('artifacts.Artifacts')
  let general = Artifacts.CONFIG.general
  let rarity = Number(general.artifactRarity.get()), lights = general.campsite.allowLightSources.get()
  report('artifacts_config', rarity == 2 && lights == false, 'artifact rarity ' + rarity + ', campsite light sources ' + lights)
}

function caBossesDefault() {
  let bosses = ['AncientRemnant', 'EnderGuardian', 'Harbinger', 'Ignis', 'Leviathan', 'Maledictus', 'NetheriteMonstrosity', 'Scylla']
  let off = []
  bosses.forEach(b => {
    let c = Java.loadClass('com.github.L_Ender.cataclysm.config.CMCommonConfig$' + b)
    let h = Number(c.healthMultiplier), a = Number(c.attackMultiplier)
    if (h != 1 || a != 1) off.push(b + ' health x' + h + ', attack x' + a)
  })
  report('cataclysm_bosses_default', off.length == 0, off.length ? off.join('; ') : bosses.length + ' bosses at health x1, attack x1')
}

// Boss (entity and loot table cataclysm:entities/<boss>), its trinket, the chance per player kill.
const CA_BOSS_TRINKETS = [
  ['ender_guardian', 'ender_tiara', 0.15], ['netherite_monstrosity', 'damage_shield', 0.15],
  ['the_harbinger', 'wither_ring', 0.15], ['the_leviathan', 'sea_stone', 0.15], ['ancient_remnant', 'poison_stone', 0.15],
  ['scylla', 'inertia_null_stone', 0.15], ['maledictus', 'faelis_claw', 0.15], ['ignis', 'greater_inertia_stone', 0.15],
  ['amethyst_crab', 'teddy_bear', 0.05]
]

function caBossTrinkets(server) {
  const Builder = Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder')
  const Params = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams')
  const Sets = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')
  const Vec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
  const FakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
  let level = server.overworld(), player = FakePlayers.getMinecraft(level)
  let problems = [], results = []
  CA_BOSS_TRINKETS.forEach(b => {
    let boss = b[0], trinket = 'trinketsandbaubles:' + b[1], chance = b[2]
    let entity = $CaReg.ENTITY_TYPE.get($CaRL.parse('cataclysm:' + boss)).create(level)
    if (entity == null) { problems.push(boss + ': entity not created'); return }
    let table = server.reloadableRegistries().getLootTable($CaResourceKey.create($CaRegs.LOOT_TABLE, $CaRL.parse('cataclysm:entities/' + boss)))
    let roll = (byPlayer, n) => {
      let got = { trinket: 0, other: 0, own: 0 }
      for (let i = 0; i < n; i++) {
        let params = new Builder(level).withParameter(Params.THIS_ENTITY, entity).withParameter(Params.ORIGIN, new Vec3(0, 64, 0))
        if (byPlayer) params = params.withParameter(Params.DAMAGE_SOURCE, level.damageSources().playerAttack(player))
          .withParameter(Params.ATTACKING_ENTITY, player).withParameter(Params.DIRECT_ATTACKING_ENTITY, player)
          .withParameter(Params.LAST_DAMAGE_PLAYER, player)
        else params = params.withParameter(Params.DAMAGE_SOURCE, level.damageSources().generic())
        table.getRandomItems(params.create(Sets.ENTITY)).forEach(s => {
          let id = String($CaReg.ITEM.getKey(s.getItem()))
          if (id == trinket) got.trinket += s.getCount()
          else if (id.indexOf('trinketsandbaubles:') == 0) got.other++
          else got.own++
        })
      }
      return got
    }
    let n = chance < 0.1 ? 2000 : 1000
    let kill = roll(true, n), noPlayer = roll(false, 300)
    let rate = kill.trinket / n, slack = 4 * Math.sqrt(chance * (1 - chance) / n)
    if (Math.abs(rate - chance) > slack) problems.push(boss + ': ' + b[1] + ' in ' + kill.trinket + ' of ' + n + ' player kills, expected about ' + Math.round(chance * n))
    if (kill.other || noPlayer.other) problems.push(boss + ': other trinkets dropped ' + (kill.other + noPlayer.other) + ' times')
    if (noPlayer.trinket) problems.push(boss + ': ' + b[1] + ' in ' + noPlayer.trinket + ' of 300 kills without a player')
    if (kill.own == 0) problems.push('control: ' + boss + ' dropped none of its own loot in ' + n + ' rolls')
    results.push(boss + ' ' + b[1] + ' ' + (100 * rate).toFixed(1) + '%')
  })
  report('boss_trinkets', problems.length == 0, problems.length ? problems.join('; ') :
    'per player kill: ' + results.join(', ') + '; never without a player, no other trinkets, own loot still there')
}

ServerEvents.loaded(event => {
  const server = event.server
  guarded('cataclysm_left_out', () => caLeftOut(server))
  guarded('artifacts_left_out', () => caArtifactsLeftOut(server))
  guarded('artifacts_config', () => caArtifactsConfig())
  guarded('cataclysm_bosses_default', () => caBossesDefault())
  guarded('boss_trinkets', () => caBossTrinkets(server))
})
