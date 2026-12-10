// No Man's Land's Friend Moon dream, without sleep. In NML, waking a moon carving (looking at it for 2 seconds) gives
// a player 3 days in which sleeping in a bed for 5 seconds brings on a dream. Finishing the dream gives "First Contact"
// and shows the way to the Friend Moon's meeting point. Grendel never lets anyone sleep, and the pack teaches early on
// that beds are only for respawning, so here the dream starts as soon as the carving's zoom has played out.
//
// It starts the way NML's own `/nomansland dream start` does: forceNotify readies the dream and tells the client, and
// flagForStart has NML take the player in once the client is ready. That route also tells the body left behind that
// it needs no bed; without that, the body ends the dream at once.
//
// The player wakes where they stood. A dream cut short (say, something hurt the sleeping body), or a waking this
// script never got to act on (the player died or logged out during the zoom), clears the carving's 3 days so the
// carving can be woken again. Otherwise it would stay quiet until the 3 days ran out.
// Grendel never hunts inside the dream: NML gives the dream dimension no sky light.
//
// Performance: a few map lookups per online player, every 5 ticks.
// Names carry a Dream prefix: KubeJS server scripts share one scope.

const DreamManager = Java.loadClass('com.farcr.nomansland.common.dreams.DreamManager')
const DreamTypes = Java.loadClass('com.farcr.nomansland.common.registry.NMLDreamTypes')
const DreamAttachments = Java.loadClass('com.farcr.nomansland.common.registry.NMLAttachmentTypes')

const DREAM_ZOOM_TICKS = 70   // how long the zoom a waking carving sends lasts
const DREAM_GRACE_TICKS = 200 // a waking first seen later than this after the zoom is given up
const DREAM_WOKEN = 'hardcoded_dream_woken'     // persistent data: the carving waking a dream was started for
const DREAM_ENTERED = 'hardcoded_dream_entered' // persistent data: the player has been seen inside that dream

// Clears the carving's days, so it can be woken again.
function dreamGiveUp(manager, dream, player) {
  manager.getPlayerStorage(player).removeInformationAboutDream(dream)
  player.persistentData.remove(DREAM_WOKEN)
  player.persistentData.remove(DREAM_ENTERED)
}

function dreamCheck(manager, dream, woke, now, player) {
  const data = player.persistentData
  // A carving was woken for this player and the dream not yet had. (== compares the Java objects; KubeJS hides equals.)
  if (manager.playerGetDream(player) != dream) {
    if (data.contains(DREAM_WOKEN)) {
      data.remove(DREAM_WOKEN)
      data.remove(DREAM_ENTERED)
    }
    return
  }
  if (manager.playerIsDreaming(player)) {
    data.putBoolean(DREAM_ENTERED, true)
    return
  }
  if (data.getBoolean(DREAM_ENTERED) || !player.hasData(woke)) {
    dreamGiveUp(manager, dream, player)
    return
  }
  const wokenAt = Number(player.getData(woke)) // game time the carving woke; NML sets -1 after a finished dream
  if (wokenAt >= 0 && data.contains(DREAM_WOKEN) && data.getLong(DREAM_WOKEN) == wokenAt) return // NML is readying it
  const age = now - wokenAt
  if (wokenAt >= 0 && age < DREAM_ZOOM_TICKS) return
  if (wokenAt < 0 || age > DREAM_ZOOM_TICKS + DREAM_GRACE_TICKS || !player.isAlive()) {
    dreamGiveUp(manager, dream, player)
    return
  }
  manager.forceNotify(dream, player)
  manager.flagForStart(dream, player)
  data.putLong(DREAM_WOKEN, wokenAt)
}

ServerEvents.tick(event => {
  const server = event.server
  if (server.getTickCount() % 5 != 0) return
  const manager = DreamManager.getOrDefault(server)
  const dream = DreamTypes.FRIEND_MOON_DREAM.get()
  const woke = DreamAttachments.LAST_MOON_CARVING_INTERACTION.get()
  const now = server.overworld().getTime() // KubeJS's name for Level.getGameTime()
  const players = server.getPlayerList().getPlayers()
  for (let i = 0; i < players.size(); i++) dreamCheck(manager, dream, woke, now, players.get(i))
})
