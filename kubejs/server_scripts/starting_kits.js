// Starting kits (Starter Kit, config/serilum/starterkit/; user's decision, 2026-12-14): a new player chooses Adventurer,
// Fairy or Wretch on first joining. The kits replaced the first quest's Tome and compass (the quest book is gone since
// 2.0.0). Since 2.0.0 the Adventurer and the Fairy also get an empty Antique Atlas and the Cryptic Journal on its own
// (in hand on joining) instead of inside the Tome, and the Adventurer's backpack comes on the hotbar, not worn. The
// Fairy kit's race is applied below.
//
// Starter Kit counts as new anyone it hasn't recorded, which includes everyone already in a world from before the
// kits (1.3.1 and earlier); they would be offered a kit on their next login. This records them as having had one:
// on a player's first login with this script, play time already counted means they joined before. The check runs
// once per player, so someone who joins for the first time and leaves before choosing still gets the choice.
// Starter Kit decides 10 ticks after the player spawns, after this login handler.
// Checked by tests/selftest/zz_starter_kits.js.
function kitsMarkOldPlayer(player) {
  const data = player.persistentData
  if (data.getBoolean('hardcoded_kit_checked')) return false
  data.putBoolean('hardcoded_kit_checked', true)
  if (player.stats.getPlayTime() <= 0) return false
  Java.loadClass('com.serilum.starterkit_common_neoforge.functions.StarterCheckFunctions').addPlayerToTrackingMap(player)
  console.info('Starting kits: ' + player.username + ' played before the kits existed, so gets no kit')
  return true
}

PlayerEvents.loggedIn(event => {
  kitsMarkOldPlayer(event.player)
  kitsFairyCheck(event.player)
})

// The Fairy kit (user's decision, 2026-12-16) makes the player a Fairy for good: Trinkets and Baubles' Fairy Dew
// effect, endless and hidden, as its Fairy Dew potion gives it. The Ring of Fairies only applies that same effect
// while worn, so this is the ring's Fairy without the ring, and the ring slot stays free. Starter Kit tags whoever
// it gives a kit with starterkit.kit.<kit>; anyone tagged Fairy who lacks the endless effect gets it back, once a
// second, on respawn and on login. A death (the mod's own handler) and leaving the End (the game copies effects then)
// keep the effect anyway; this is for /effect clear or a mod that clears all effects, which would otherwise remove it
// for good (milk and totems don't).
const $KitsEffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')
const KITS_FAIRY = { holder: null }
function kitsIsFairy(player) {
  let fairy = false
  player.getTags().forEach(t => { if (String(t).toLowerCase() == 'starterkit.kit.fairy') fairy = true })
  return fairy
}
// Returns true when it had to apply the effect.
function kitsFairyCheck(player) {
  if (!kitsIsFairy(player)) return false
  if (KITS_FAIRY.holder == null) {
    const Reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    KITS_FAIRY.holder = Reg.MOB_EFFECT.getHolder(Java.loadClass('net.minecraft.resources.ResourceLocation').parse('trinketsandbaubles:fairy_dew')).get()
  }
  let current = player.getEffect(KITS_FAIRY.holder)
  if (current != null && current.isInfiniteDuration()) return false
  player.addEffect(new $KitsEffectInstance(KITS_FAIRY.holder, -1, 0, false, false, false))
  return true
}

PlayerEvents.respawned(event => kitsFairyCheck(event.player))
PlayerEvents.tick(event => { if (event.player.tickCount % 20 == 0) kitsFairyCheck(event.player) })
