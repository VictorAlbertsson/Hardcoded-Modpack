// Hidden progress advancements (kubejs/data/hardcoded/advancement/): world conditions a player has met, granted by
// this script. Spells are handled in startup_scripts/hardcoded_hex_quests.js. They were the quest book's steps; the
// quest book is gone (2.0.0), and they are kept for the player guide to be rebuilt on advancements (user's
// decision, 2026-12-16), so players' progress is already recorded when it arrives.
//
// Performance: the spawn handlers are filtered to one entity type by KubeJS itself, and the
// new-moon check runs once a second on the overworld only.

function grant(player, adv) {
  if (player && !player.isAdvancementDone(adv)) player.unlockAdvancement(adv)
}

function eachPlayer(level, fn) {
  const players = level.getPlayers() // KubeJS: level.players() is shadowed by its own players property
  for (let i = 0; i < players.size(); i++) fn(players.get(i))
}

// ---- Hex quest hook bookkeeping ----
ServerEvents.loaded(event => {
  const hooks = global.hardcodedHexQuests
  if (hooks && hooks.reset) hooks.reset()
})
PlayerEvents.loggedOut(event => {
  const hooks = global.hardcodedHexQuests
  if (hooks && hooks.forget) hooks.forget(event.player.getStringUuid())
})

// ---- Slipways: they spawn wandering wisps once a player comes near ----
if (Platform.isLoaded('hexal')) {
  EntityEvents.spawned('hexal:wisp/wandering', event => {
    grant(event.level.getNearestPlayer(event.entity, 24), 'hardcoded:hexal/slipway')
  })
}

// ---- Glowsticks: a thrown glowstick is an entity until it lands, and its owner is the thrower ----
// (Declared outside the `if`: KubeJS's Rhino rejects a const inside a top-level block.)
const HardcodedServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
if (Platform.isLoaded('spelunkery')) {
  EntityEvents.spawned('spelunkery:glowstick', event => {
    const owner = event.entity.getOwner()
    if (owner instanceof HardcodedServerPlayer) grant(owner, 'hardcoded:caving/glowstick_thrown')
  })
}

// ---- Beds at Last: there are no villages, so a baby villager was bred (or cured) nearby ----
EntityEvents.spawned('minecraft:villager', event => {
  if (event.entity.isBaby()) grant(event.level.getNearestPlayer(event.entity, 32), 'hardcoded:villagers/baby')
})

// ---- The Moon Is Gone: outdoors at midnight of a new moon, and still alive and outdoors at dawn ----
const NEW_MOON = 'hardcoded:world/new_moon'
const moon = { night: -1, marked: {} }

function outdoors(level, player) {
  return player.isAlive() && !player.isSpectator() && !player.isCreative() && level.canSeeSky(player.blockPosition())
}

ServerEvents.tick(event => {
  const server = event.server
  if (server.getTickCount() % 20 != 0) return
  const level = server.overworld()
  const time = level.getDayTime()
  const day = Math.floor(time / 24000)
  const timeOfDay = time % 24000

  if (moon.night >= 0 && day > moon.night) {
    if (day == moon.night + 1) {
      eachPlayer(level, player => {
        if (moon.marked[player.getStringUuid()] && outdoors(level, player)) grant(player, NEW_MOON)
      })
    }
    moon.night = -1
    moon.marked = {}
  }

  if (timeOfDay >= 18000 && moon.night != day && level.getMoonPhase() == 4) {
    moon.night = day
    moon.marked = {}
    eachPlayer(level, player => {
      if (outdoors(level, player) && !player.isAdvancementDone(NEW_MOON)) moon.marked[player.getStringUuid()] = true
    })
  }
})

EntityEvents.death('minecraft:player', event => {
  delete moon.marked[event.entity.getStringUuid()]
})
