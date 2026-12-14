// Starting kits (Starter Kit, config/serilum/starterkit/; user's decision, 2026-12-14): a new player chooses Adventurer,
// Fairy or Wretch on first joining. The kits replace the first quest's Tome and compass.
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

PlayerEvents.loggedIn(event => kitsMarkOldPlayer(event.player))
