// priority: 0
// Test server only. The starting kits (Starter Kit, config/serilum/starterkit/) and how Trinkets and Baubles is set up
// (kubejs/server_scripts/starting_kits.js, trinkets_and_baubles.js):
// 1. starter_kits_config: the active kits are exactly adventurer, fairy and wretch; a new player chooses one (not
//    randomised) and can't close the choice screen without choosing.
// 2. starter_kits_given: each kit as the choice screen gives it (ToServerSendKitChoicePacket calls
//    giveStarterKit(player, null, kit)) to a new test player. Adventurer: a Tome, a recovery compass, and a backpack
//    worn on the back. Fairy: a Tome, and the Ring of Fairies worn in the ring slot with Curse of Binding and
//    Soulbound, which Curios won't let go of. Wretch: nothing. Whether the Tome is the recipe-built one is
//    zz_akashic_tome.js's akashic_tome_kits.
// 3. starter_kits_old_players: someone who played before the kits existed is recorded as having had one at login;
//    a new player isn't, so they still get the choice.
// 4. trinkets_unobtainable: no Trinkets and Baubles recipes and its chest loot switched off.
// 5. curios_slots: players have one each of the expected Curios slots, and only Trinkets and Baubles items fit the
//    slots it gives.
// 6. fairy_ring_death: a Fairy who dies gets the ring back on respawn, worn and still bound.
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
const $KitEnchHelper = Java.loadClass('net.minecraft.world.item.enchantment.EnchantmentHelper')
const $KitEffects = Java.loadClass('net.minecraft.world.item.enchantment.EnchantmentEffectComponents')
const $KitRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
const $KitResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $KitStats = Java.loadClass('net.minecraft.stats.Stats')
const $KitBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $KitRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $KitDeathInfo = Java.loadClass('com.b1n_ry.yigd.data.DeathInfoManager')
const $KitResolvableProfile = Java.loadClass('net.minecraft.world.item.component.ResolvableProfile')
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
function kitCount(p) {
  let inv = p.getInventory(), n = 0
  for (let i = 0; i < inv.getContainerSize(); i++) if (!inv.getItem(i).isEmpty()) n++
  return n
}
function kitHas(stack, enchantment) {
  let key = $KitResourceKey.create($KitRegistries.ENCHANTMENT, $KitRL.parse(enchantment))
  return stack.getEnchantments().keySet().stream().anyMatch(h => h.is(key))
}
// The ring in the ring slot, bound and soulbound, and Curios refuses to take it out; or what's wrong.
function kitRingProblem(p) {
  let ring = kitCurio(p, 'ring')
  if (ring == null) return 'no ring slot'
  if (kitId(ring) != 'trinketsandbaubles:fairies_ring') return 'ring slot holds ' + (ring.isEmpty() ? 'nothing' : kitId(ring))
  if (!kitHas(ring, 'minecraft:binding_curse')) return 'the ring lacks Curse of Binding'
  if (!kitHas(ring, 'yigd:soulbound')) return 'the ring lacks Soulbound'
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
  if (kitFind(a, 'akashictome:tome') == null) problems.push('adventurer: no Tome')
  if (kitFind(a, 'minecraft:recovery_compass') == null) problems.push('adventurer: no recovery compass')
  if (back == null || kitId(back) != 'reliable_backpacks:backpack') problems.push('adventurer: no backpack worn (back slot ' + (back == null ? 'missing' : kitId(back)) + ')')
  if (kitCount(a) != 2) problems.push('adventurer: ' + kitCount(a) + ' inventory stacks, not 2')

  let f = kitGive(server, 'fairy', 'KitFairy')
  if (kitFind(f, 'akashictome:tome') == null) problems.push('fairy: no Tome')
  let ring = kitRingProblem(f)
  if (ring) problems.push('fairy: ' + ring)
  else {
    let taken = $KitCurios.getCuriosInventory(f).get().getStacksHandler('ring').get().getStacks().extractItem(0, 1, true)
    notes.push('Curios ' + (taken.isEmpty() ? 'refuses' : 'allows') + ' taking the ring out directly')
  }
  if (kitCount(f) != 1) problems.push('fairy: ' + kitCount(f) + ' inventory stacks, not 1')

  let w = kitGive(server, 'wretch', 'KitWretch')
  if (kitCount(w) != 0) problems.push('wretch: ' + kitCount(w) + ' inventory stacks, not none')
  report('starter_kits_given', problems.length == 0, (problems.length ? problems.join('; ') :
    'adventurer: Tome, compass, backpack worn; fairy: Tome, ring worn, bound and soulbound; wretch: nothing') +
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
  report('trinkets_unobtainable', problems.length == 0, problems.length ? problems.join('; ') :
    'no recipes, its loot pool in none of ' + tables + ' loot tables')
}

// A player's Curios slots, one of each. Back comes from Reliable Backpacks and Elytra Slot, charm from Ice and Fire,
// head from Create and Hex, informational from Tide; Trinkets and Baubles gives ring, body, belt, curio, hands and
// necklace (not bracelet, which none of its items use). Then which items fit the slots it gives, besides its own: a
// backpack or elytra fitting the generic curio slot would make a second back slot.
function kitCuriosSlots(server) {
  const want = 'back, belt, body, charm, curio, hands, head, informational, necklace, ring'
  const added = ['ring', 'body', 'belt', 'curio', 'hands', 'necklace']
  let p = kitPlayer(server, 'KitSlots')
  let problems = [], slots = []
  $KitCurios.getCuriosInventory(p).get().getCurios().forEach((id, handler) => {
    slots.push(String(id))
    if (handler.getSlots() != 1) problems.push(id + ' has ' + handler.getSlots() + ' slots')
  })
  slots.sort()
  if (slots.join(', ') != want) problems.push('player slots are ' + slots.join(', '))
  // Controls, so an empty lookup can't pass: the backpack fits back, the Shield of Honor body.
  ;[['reliable_backpacks:backpack', 'back'], ['trinketsandbaubles:damage_shield', 'body']].forEach(c => {
    let stack = new $KitStack($KitReg.ITEM.get($KitRL.parse(c[0])), 1)
    if (!$KitCurios.getItemStackSlots(stack, p).containsKey(c[1])) problems.push('control: ' + c[0] + ' doesn\'t fit ' + c[1])
  })
  let fits = {}, items = 0
  $KitReg.ITEM.forEach(item => {
    let stack = new $KitStack(item, 1)
    if (stack.isEmpty()) return
    items++
    let id = kitId(stack)
    if (id.startsWith('trinketsandbaubles:')) return
    $KitCurios.getItemStackSlots(stack, p).keySet().forEach(slot => {
      if (added.indexOf(String(slot)) < 0) return
      ;(fits[slot] = fits[slot] || []).push(id)
    })
  })
  for (let slot in fits) problems.push(fits[slot].length + ' other items fit ' + slot + ': ' + fits[slot].slice(0, 8).join(', '))
  report('curios_slots', problems.length == 0, (problems.length ? problems.join('; ') : 'one each of ' + slots.join(', ')) +
    '; ' + items + ' items checked, ' + (Object.keys(fits).length ? 'see above' : 'only Trinkets and Baubles items fit the slots it gives'))
}

function kitDeath(server) {
  let level = server.overworld()
  let spawn = level.getSharedSpawnPos()
  let at = new $KitBlockPos(spawn.getX() + 128, 200, spawn.getZ())
  level.setChunkForced(at.getX() >> 4, at.getZ() >> 4, true)
  level.setBlockAndUpdate(at.below(), $KitReg.BLOCK.get($KitRL.parse('minecraft:stone')).defaultBlockState())
  let p = kitGive(server, 'fairy', 'KitFairyDies')
  p.setPos(at.getX() + 0.5, at.getY(), at.getZ() + 0.5)
  level.addNewPlayer(p)
  try {
    p.kill()
    let fresh = new $KitServerPlayer(server, level, p.getGameProfile(), $KitClientInfo.createDefault())
    fresh.connection = $KitFakePlayers.getMinecraft(level).connection
    let stored = $KitDeathInfo.INSTANCE.getRespawnComponent(new $KitResolvableProfile(p.getGameProfile()))
    if (!stored.isPresent()) { report('fairy_ring_death', false, 'the graves mod stored nothing to give back'); return }
    stored.get().apply(fresh)
    let worn = kitRingProblem(fresh)
    let loose = kitFind(fresh, 'trinketsandbaubles:fairies_ring')
    report('fairy_ring_death', worn == null, 'after respawn: ' + (worn == null ? 'the ring is worn, bound and soulbound' :
      worn + (loose ? '; the ring is in the inventory instead' : '; no ring in the inventory either')) +
      ', Tome ' + (kitFind(fresh, 'akashictome:tome') ? 'back' : 'gone'))
  } finally {
    if (p.isAddedToLevel()) level.removePlayerImmediately(p, $KitRemoval.DISCARDED)
  }
}

ServerEvents.tick(event => {
  if (KIT.done || ++KIT.tick < 70) return
  KIT.done = true
  const server = event.server
  guarded('starter_kits_config', () => kitConfig())
  guarded('starter_kits_given', () => kitGiven(server))
  guarded('starter_kits_old_players', () => kitOldPlayers(server))
  guarded('trinkets_unobtainable', () => kitTrinketsUnobtainable(server))
  guarded('curios_slots', () => kitCuriosSlots(server))
  guarded('fairy_ring_death', () => kitDeath(server))
})
