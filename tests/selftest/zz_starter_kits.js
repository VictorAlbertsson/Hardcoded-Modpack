// priority: 0
// Test server only. The starting kits (Starter Kit, config/serilum/starterkit/) and how Trinkets and Baubles is set up
// (kubejs/server_scripts/starting_kits.js, trinkets_and_baubles.js):
// 1. starter_kits_config: the active kits are exactly adventurer, fairy and wretch; a new player chooses one (not
//    randomised) and can't close the choice screen without choosing.
// 2. starter_kits_given: each kit as the choice screen gives it (ToServerSendKitChoicePacket calls
//    giveStarterKit(player, null, kit)) to a new test player. Adventurer: the Cryptic Journal in the first hotbar slot
//    (in hand on joining), a Tome, a recovery compass, and a backpack on the hotbar, not worn (user's decision,
//    2026-12-16: so it isn't missed). Fairy: the journal in the first slot, a Tome, an empty ring slot, the kit's player tag, and from starting_kits.js's check the
//    Fairy effect as the Fairy Dew potion gives it (endless, no particles, no icon). Wretch: nothing. The Adventurer
//    and Wretch don't become Fairies. Whether the Tome is the recipe-built one is zz_akashic_tome.js's
//    akashic_tome_kits.
//    The Adventurer and the Fairy also get an empty Antique Atlas (2.0.0), and neither the empty nor a numbered atlas
//    is kept on death.
// 3. starter_kits_old_players: someone who played before the kits existed is recorded as having had one at login;
//    a new player isn't, so they still get the choice.
// 4. trinkets_no_recipes_or_chest_loot: no Trinkets and Baubles recipes and its chest loot switched off (bosses drop
//    some: zz_cataclysm_artifacts.js's boss_trinkets).
// 5. curios_slots: players have one each of the expected Curios slots; Cataclysm's ring, belts and skull fit the
//    pack's ring, belt and charm slots, Trinkets and Baubles' inertia stones and Teddy Bear only charm; nothing that
//    goes on the back fits another slot; and a slot bonus for a slot players don't have (Cataclysm's belts add
//    talisman slots) adds nothing.
// 6. fairy_effect_kept: a Fairy keeps the effect through milk and a totem, gets it back from the check after
//    everything is cleared (/effect clear), and has it after dying and after leaving the End (each respawn done as
//    the server's player list does it, with the mods' Clone handlers and the pack's respawn check); the kit tag
//    survives both.
// The test players are never added to the world, except the one who dies (added, killed, respawned and removed in
// one tick): a test player left in the world crashes AppleSkin.
// Names carry a Kit prefix: KubeJS server scripts share one scope.
const $KitRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $KitReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $KitStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $KitUUID = Java.loadClass('java.util.UUID')
const $KitProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $KitServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $KitClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $KitFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $KitCurios = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
const $KitRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
const $KitTagKey = Java.loadClass('net.minecraft.tags.TagKey')
const $KitStats = Java.loadClass('net.minecraft.stats.Stats')
const $KitBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $KitRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const KITS = ['adventurer', 'fairy', 'wretch']
const KIT = { tick: 0, done: false }

function kitId(s) { return String($KitReg.ITEM.getKey(s.getItem())) }
function kitPlayer(server, name) {
  let level = server.overworld()
  let p = new $KitServerPlayer(server, level, new $KitProfile($KitUUID.randomUUID(), name), $KitClientInfo.createDefault())
  p.connection = $KitFakePlayers.getMinecraft(level).connection
  return p
}
function kitCurio(p, slot) {
  let h = $KitCurios.getCuriosInventory(p).get().getStacksHandler(slot)
  return h.isPresent() ? h.get().getStacks().getStackInSlot(0) : null
}
function kitFind(p, id) {
  let inv = p.getInventory()
  for (let i = 0; i < inv.getContainerSize(); i++) if (kitId(inv.getItem(i)) == id) return inv.getItem(i)
  return null
}
// The Cryptic Journal on its own (not filed in a Tome): Patchouli's book item for the pack's book.
function kitJournalSlot(p) {
  let inv = p.getInventory(), book = $KitReg.DATA_COMPONENT_TYPE.get($KitRL.parse('patchouli:book'))
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let s = inv.getItem(i)
    if (kitId(s) == 'patchouli:guide_book' && String(s.get(book)) == 'patchouli:hardcoded_guidebook') return i
  }
  return -1
}
function kitSlotOf(p, id) {
  let inv = p.getInventory()
  for (let i = 0; i < inv.getContainerSize(); i++) if (kitId(inv.getItem(i)) == id) return i
  return -1
}
function kitCount(p) {
  let inv = p.getInventory(), n = 0
  for (let i = 0; i < inv.getContainerSize(); i++) if (!inv.getItem(i).isEmpty()) n++
  return n
}
function kitFairyEffect(p) {
  return p.getEffect($KitReg.MOB_EFFECT.getHolder($KitRL.parse('trinketsandbaubles:fairy_dew')).get())
}
// The Fairy effect as the Fairy Dew potion gives it (endless, level I, no particles, no icon); or what's wrong.
function kitFairyProblem(p) {
  let e = kitFairyEffect(p)
  if (e == null) return 'no Fairy effect'
  if (!e.isInfiniteDuration()) return 'the Fairy effect lasts ' + e.getDuration() + ' ticks'
  if (e.getAmplifier() != 0) return 'the Fairy effect is level ' + (e.getAmplifier() + 1)
  if (e.isVisible() || e.showIcon()) return 'the Fairy effect shows particles or an icon'
  return null
}

// A kit as the choice screen gives it, to a new test player. The last step sends a packet to the client, which a
// test player has no channel for; the kit is given by then.
function kitGive(server, kit, name) {
  const Gear = Java.loadClass('com.serilum.starterkit_common_neoforge.functions.StarterGearFunctions')
  let p = kitPlayer(server, name)
  try { Gear.giveStarterKit(p, null, kit) } catch (e) { if (String(e).indexOf('channel()') < 0) throw e }
  return p
}

function kitConfig() {
  const Vars = Java.loadClass('com.serilum.starterkit_common_neoforge.data.Variables')
  const Config = Java.loadClass('com.serilum.starterkit_common_neoforge.config.ConfigHandler')
  let names = []
  Vars.starterGearEntries.keySet().forEach(k => names.push(String(k)))
  names.sort()
  let problems = []
  if (names.join(',') != KITS.join(',')) problems.push('active kits are [' + names.join(', ') + ']')
  if (Config.randomizeMultipleKitsToggle) problems.push('kits are randomised')
  if (!Config.giveStarterKitOnFirstJoin) problems.push('no kit on first join')
  if (Config.giveStarterKitOnRespawn) problems.push('a kit on every respawn')
  if (!Config.lockKitChoiceScreen) problems.push('the choice screen can be closed')
  report('starter_kits_config', problems.length == 0, problems.length ? problems.join('; ') :
    'kits [' + names.join(', ') + '], chosen on first join, screen locked')
}

function kitGiven(server) {
  let problems = [], notes = []
  let a = kitGive(server, 'adventurer', 'KitAdventurer')
  let back = kitCurio(a, 'back')
  if (kitJournalSlot(a) != 0) problems.push('adventurer: the journal is ' + (kitJournalSlot(a) < 0 ? 'missing' : 'in slot ' + kitJournalSlot(a)) + ', not in the first slot')
  if (kitFind(a, 'akashictome:tome') == null) problems.push('adventurer: no Tome')
  if (kitFind(a, 'minecraft:recovery_compass') == null) problems.push('adventurer: no recovery compass')
  let pack = kitSlotOf(a, 'reliable_backpacks:backpack')
  if (pack < 0 || pack > 8) problems.push('adventurer: the backpack is ' + (pack < 0 ? 'missing' : 'in slot ' + pack) + ', not on the hotbar')
  // A test player with nothing in Curios may have no back-slot handler yet; curios_slots checks the slot exists.
  if (back != null && !back.isEmpty()) problems.push('adventurer: the back slot holds ' + kitId(back))
  // Antique Atlas: an empty atlas each for the Adventurer and the Fairy, which the player numbers by using it (a
  // numbered one in the kit file would give every player the same map), not kept on death.
  if (kitFind(a, 'antiqueatlas:empty_antique_atlas') == null) problems.push('adventurer: no empty atlas')
  if (kitCount(a) != 5) problems.push('adventurer: ' + kitCount(a) + ' inventory stacks, not 5')

  let f = kitGive(server, 'fairy', 'KitFairy')
  if (kitJournalSlot(f) != 0) problems.push('fairy: the journal is ' + (kitJournalSlot(f) < 0 ? 'missing' : 'in slot ' + kitJournalSlot(f)) + ', not in the first slot')
  if (kitFind(f, 'akashictome:tome') == null) problems.push('fairy: no Tome')
  if (kitFind(f, 'antiqueatlas:empty_antique_atlas') == null) problems.push('fairy: no empty atlas')
  if (kitCount(f) != 3) problems.push('fairy: ' + kitCount(f) + ' inventory stacks, not 3')
  let keepTag = $KitTagKey.create($KitRegistries.ITEM, $KitRL.parse('yigd:natural_soulbound'))
  ;['antiqueatlas:empty_antique_atlas', 'antiqueatlas:antique_atlas'].forEach(id => {
    if (new $KitStack($KitReg.ITEM.get($KitRL.parse(id)))['is(net.minecraft.tags.TagKey)'](keepTag)) problems.push(id + ' is kept on death')
  })
  let ring = kitCurio(f, 'ring')
  if (ring != null && !ring.isEmpty()) problems.push('fairy: the ring slot holds ' + kitId(ring))
  if (!kitsIsFairy(f)) problems.push('fairy: no starterkit.kit.fairy tag (tags: ' + f.getTags() + ')')
  // What the once-a-second check does when the player is in the world.
  if (!kitsFairyCheck(f)) notes.push('the Fairy effect was there before the check')
  let fairy = kitFairyProblem(f)
  if (fairy) problems.push('fairy: ' + fairy)

  let w = kitGive(server, 'wretch', 'KitWretch')
  if (kitCount(w) != 0) problems.push('wretch: ' + kitCount(w) + ' inventory stacks, not none')
  ;[['adventurer', a], ['wretch', w]].forEach(k => {
    if (kitsFairyCheck(k[1]) || kitFairyEffect(k[1]) != null) problems.push(k[0] + ': became a Fairy')
  })
  report('starter_kits_given', problems.length == 0, (problems.length ? problems.join('; ') :
    'adventurer: journal in hand, Tome, compass, empty atlas, backpack on the hotbar, back slot empty; fairy: journal in hand, ' +
    'Tome, empty atlas, ' +
    'ring slot empty, Fairy effect endless and hidden; wretch: nothing; neither atlas kept on death') +
    (notes.length ? ' (' + notes.join(', ') + ')' : ''))
}

function kitOldPlayers(server) {
  const Check = Java.loadClass('com.serilum.starterkit_common_neoforge.functions.StarterCheckFunctions')
  let level = server.overworld()
  let old = kitPlayer(server, 'KitVeteran')
  old.stats.set($KitStats.CUSTOM.get($KitStats.PLAY_TIME), 72000)
  let fresh = kitPlayer(server, 'KitNewcomer')
  let before = [Check.shouldPlayerReceiveStarterKit(level, old), Check.shouldPlayerReceiveStarterKit(level, fresh)]
  let marked = [kitsMarkOldPlayer(old), kitsMarkOldPlayer(fresh)]
  let after = [Check.shouldPlayerReceiveStarterKit(level, old), Check.shouldPlayerReceiveStarterKit(level, fresh)]
  let again = kitsMarkOldPlayer(fresh)
  let ok = before[0] && before[1] && marked[0] && !marked[1] && !after[0] && after[1] && !again
  report('starter_kits_old_players', ok, 'offered a kit before login: veteran ' + before[0] + ', newcomer ' + before[1] +
    '; marked as old: ' + marked[0] + ', ' + marked[1] + '; offered after: veteran ' + after[0] + ', newcomer ' + after[1] +
    '; a second login checks again: ' + again)
}

function kitTrinketsUnobtainable(server) {
  let problems = []
  let recipes = 0
  server.getRecipeManager().getRecipes().forEach(h => { if (String(h.id().getNamespace()) == 'trinketsandbaubles') recipes++ })
  if (recipes) problems.push(recipes + ' Trinkets and Baubles recipes')
  // Its chest loot: LootTableHandler adds a pool named trinketsandbaubles_config_loot to each chest type whose config
  // string isn't empty. Every loaded loot table is checked for that pool.
  const $KitLootKey = Java.loadClass('net.minecraft.resources.ResourceKey')
  const lootRegistry = $KitRegistries.LOOT_TABLE
  const loot = server.reloadableRegistries()
  let tables = 0, filled = []
  loot.getKeys(lootRegistry).forEach(id => {
    tables++
    if (loot.getLootTable($KitLootKey.create(lootRegistry, id)).getPool('trinketsandbaubles_config_loot') != null) filled.push(String(id))
  })
  if (tables == 0) problems.push('no loot tables found to check')
  if (filled.length) problems.push('it adds loot to ' + filled.join(', '))
  report('trinkets_no_recipes_or_chest_loot', problems.length == 0, problems.length ? problems.join('; ') :
    'no recipes, its loot pool in none of ' + tables + ' loot tables')
}

// A player's Curios slots, one of each. Back comes from Reliable Backpacks and Elytra Slot, charm from Ice and Fire,
// head from Hex (and Cataclysm, Artifacts), informational from Tide, feet from Artifacts and Cataclysm;
// Trinkets and Baubles gives ring, body, belt, hands and necklace (not bracelet, which none of its items use, nor the
// generic curio slot, whose only items fit every other slot too).
// Cataclysm's rings, waist and talisman slots are left out, and hands stays one slot
// (kubejs/server_scripts/cataclysm.js). Then the back-slot trade-off: an item that fits back and also another slot
// would give a second back slot. Items that fit every slot (the generic curio tag) are allowed only if listed below;
// Trinkets and Baubles' inertia stones and Teddy Bear had that tag and go in charm only (trinkets_and_baubles.js).
function kitCuriosSlots(server) {
  const want = 'back, belt, body, charm, feet, hands, head, informational, necklace, ring'
  // Items that fit any slot: Artifacts' Whoopee Cushion, and Trinkets and Baubles' Stone of Weightlessness (unobtainable).
  const anySlot = ['artifacts:whoopee_cushion', 'trinketsandbaubles:weightless_stone']
  const charmOnly = ['trinketsandbaubles:inertia_null_stone', 'trinketsandbaubles:greater_inertia_stone', 'trinketsandbaubles:teddy_bear']
  let p = kitPlayer(server, 'KitSlots')
  let inv = $KitCurios.getCuriosInventory(p).get()
  let problems = [], slots = []
  inv.getCurios().forEach((id, handler) => {
    slots.push(String(id))
    if (handler.getSlots() != 1) problems.push(id + ' has ' + handler.getSlots() + ' slots')
  })
  slots.sort()
  if (slots.join(', ') != want) problems.push('player slots are ' + slots.join(', '))
  // Controls, so an empty lookup can't pass, and Cataclysm's items in the pack's slots.
  ;[['reliable_backpacks:backpack', 'back'], ['trinketsandbaubles:damage_shield', 'body'], ['artifacts:running_shoes', 'feet'],
    ['cataclysm:ring_of_grudged', 'ring'], ['cataclysm:belt_of_beginner', 'belt'], ['cataclysm:belt_of_monstrosity', 'belt'],
    ['cataclysm:unbreakable_skull', 'charm']].forEach(c => {
    let stack = new $KitStack($KitReg.ITEM.get($KitRL.parse(c[0])), 1)
    if (!$KitCurios.getItemStackSlots(stack, p).containsKey(c[1])) problems.push(c[0] + ' doesn\'t fit ' + c[1])
  })
  charmOnly.forEach(id => {
    let fits = []
    $KitCurios.getItemStackSlots(new $KitStack($KitReg.ITEM.get($KitRL.parse(id)), 1), p).keySet().forEach(slot => fits.push(String(slot)))
    if (fits.join(' ') != 'charm') problems.push(id + ' fits ' + (fits.length ? fits.join(' ') : 'nothing') + ', not just charm')
  })
  let backToo = [], everywhere = [], items = 0
  $KitReg.ITEM.forEach(item => {
    let stack = new $KitStack(item, 1)
    if (stack.isEmpty()) return
    items++
    let id = kitId(stack)
    let fits = []
    $KitCurios.getItemStackSlots(stack, p).keySet().forEach(slot => fits.push(String(slot)))
    if (fits.length == slots.length) { if (anySlot.indexOf(id) < 0) everywhere.push(id); return }
    if (fits.indexOf('back') >= 0 && fits.length > 1) backToo.push(id + ' (' + fits.join(' ') + ')')
  })
  if (backToo.length) problems.push('back items that fit another slot too: ' + backToo.slice(0, 8).join(', '))
  if (everywhere.length) problems.push('new items that fit every slot: ' + everywhere.slice(0, 8).join(', '))
  // Cataclysm's belts add talisman slots while worn; players have no talisman slot, so it must add nothing.
  const Multimap = Java.loadClass('com.google.common.collect.HashMultimap')
  const Modifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
  const Operation = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  let bonus = Multimap.create()
  bonus.put('talisman', new Modifier($KitRL.parse('hardcoded:test_talisman'), 2, Operation.ADD_VALUE))
  inv.addTransientSlotModifiers(bonus)
  let after = []
  inv.getCurios().forEach((id, handler) => after.push(String(id)))
  if (after.indexOf('talisman') >= 0) problems.push('a talisman slot bonus added a talisman slot')
  report('curios_slots', problems.length == 0, (problems.length ? problems.join('; ') : 'one each of ' + slots.join(', ')) +
    '; ' + items + ' items checked' + (problems.length ? '' : ': back items fit only back, any-slot items only ' + anySlot.length +
    ' known ones, inertia stones and Teddy Bear charm only; a talisman slot bonus adds nothing'))
}

function kitFairyKept(server) {
  let level = server.overworld()
  let spawn = level.getSharedSpawnPos()
  let at = new $KitBlockPos(spawn.getX() + 128, 200, spawn.getZ())
  level.setChunkForced(at.getX() >> 4, at.getZ() >> 4, true)
  level.setBlockAndUpdate(at.below(), $KitReg.BLOCK.get($KitRL.parse('minecraft:stone')).defaultBlockState())
  const Cures = Java.loadClass('net.neoforged.neoforge.common.EffectCures')
  let problems = [], passed = [], notes = []
  let check = (p, step) => {
    let wrong = kitFairyProblem(p) || (kitsIsFairy(p) ? null : 'the kit tag is gone')
    if (wrong) problems.push(step + ': ' + wrong); else passed.push(step)
  }
  let p = kitGive(server, 'fairy', 'KitFairyDies')
  kitsFairyCheck(p)
  // Milk and a totem: the mod lists only its Restoration Serum as a cure.
  p.removeEffectsCuredBy(Cures.MILK)
  check(p, 'milk')
  p.removeEffectsCuredBy(Cures.PROTECTED_BY_TOTEM)
  check(p, 'totem')
  p.removeAllEffects()
  if (kitFairyEffect(p) != null) notes.push('clearing all effects left the Fairy effect')
  kitsFairyCheck(p)
  check(p, 'everything cleared, then the check')
  p.setPos(at.getX() + 0.5, at.getY(), at.getZ() + 0.5)
  level.addNewPlayer(p)
  // A respawn as the server's player list does it (PlayerList.respawn): a new player restored from the old one
  // (restoreFrom fires the Clone event the mods' death handlers use), then every tag copied over, then the respawn
  // event, whose pack handler is kitsFairyCheck. The real call couldn't run while Xaero's World Map was in the pack
  // (until 2.0.0): it sent a packet in the middle of it, which needs a network channel a test player doesn't have.
  let respawn = (old, keepEverything, step) => {
    let fresh = new $KitServerPlayer(server, level, old.getGameProfile(), $KitClientInfo.createDefault())
    fresh.connection = old.connection
    fresh.restoreFrom(old, keepEverything)
    old.getTags().forEach(t => fresh.addTag(t))
    notes.push(step + ': ' + (kitFairyEffect(fresh) == null ? 'restored by the pack\'s check' : 'already there before the pack\'s check'))
    kitsFairyCheck(fresh)
    check(fresh, step)
    return fresh
  }
  try {
    p.kill()
    let fresh = respawn(p, false, 'death')
    // Leaving the End is a respawn that keeps everything; the mod's own handler skips it.
    respawn(fresh, true, 'leaving the End')
  } finally {
    if (p.isAddedToLevel()) level.removePlayerImmediately(p, $KitRemoval.DISCARDED)
  }
  report('fairy_effect_kept', problems.length == 0, (problems.length ? problems.join('; ') :
    'endless and hidden after ' + passed.join(', ')) + (notes.length ? ' (' + notes.join(', ') + ')' : ''))
}

ServerEvents.tick(event => {
  if (KIT.done || ++KIT.tick < 70) return
  KIT.done = true
  const server = event.server
  guarded('starter_kits_config', () => kitConfig())
  guarded('starter_kits_given', () => kitGiven(server))
  guarded('starter_kits_old_players', () => kitOldPlayers(server))
  guarded('trinkets_no_recipes_or_chest_loot', () => kitTrinketsUnobtainable(server))
  guarded('curios_slots', () => kitCuriosSlots(server))
  guarded('fairy_effect_kept', () => kitFairyKept(server))
})
