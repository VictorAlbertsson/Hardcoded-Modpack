// priority: 0
// Test server only. kubejs/server_scripts/nml_dream.js: No Man's Land's Friend Moon dream starts without sleep once a
// moon carving has been woken. The body NML leaves behind finds its player in the server's player list, so the test
// players really join: vanilla's game-test mock player, whose network channel is made on the Java side (KubeJS's class
// filter keeps Netty from scripts). The carving is simulated: waking it sets the dream's 3 days and the game time it
// woke, which is all the script reads. A real client tells the server when it has the new dream dimension; here the
// test does that for it.
// 1. nml_dream_starts: two players whose carving woke 70 ticks ago are taken into the dream, each leaving a body.
// 2. nml_dream_stale_waking: a waking from long ago is given up (its 3 days cleared) instead of starting a dream.
// 3. nml_dream_holds_without_bed: 20 ticks on, both still dream; the body, lying on no bed, didn't end it.
// 4. nml_dream_finishes: a finished dream brings the player back where they stood, with "First Contact".
// 5. nml_dream_cut_short: hurting the body brings the player back, and the script clears the 3 days so the carving
//    can be woken again.
// Names carry a Dt prefix: KubeJS server scripts share one scope.
const $DtTestFunction = Java.loadClass('net.minecraft.gametest.framework.TestFunction')
const $DtTestInfo = Java.loadClass('net.minecraft.gametest.framework.GameTestInfo')
const $DtTestHelper = Java.loadClass('net.minecraft.gametest.framework.GameTestHelper')
const $DtRetry = Java.loadClass('net.minecraft.gametest.framework.RetryOptions')
const $DtRotation = Java.loadClass('net.minecraft.world.level.block.Rotation')
const $DtNetwork = Java.loadClass('net.neoforged.neoforge.network.registration.NetworkRegistry')
const $DtPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
const $DtDatapackSync = Java.loadClass('net.neoforged.neoforge.event.OnDatapackSyncEvent')
const $DtSableConfig = Java.loadClass('dev.ryanhcode.sable.SableConfig')
const $DtHeightmap = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const $DtVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $DtLong = Java.loadClass('java.lang.Long')
const $DtRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $DtManager = Java.loadClass('com.farcr.nomansland.common.dreams.DreamManager')
const $DtTypes = Java.loadClass('com.farcr.nomansland.common.registry.NMLDreamTypes')
const $DtAttachments = Java.loadClass('com.farcr.nomansland.common.registry.NMLAttachmentTypes')
const $DtDreamLevel = Java.loadClass('com.farcr.nomansland.common.dreams.dreamlevel.DreamServerLevel')
const $DtHandler = Java.loadClass('com.farcr.nomansland.common.dreams.dreamlevel.DreamLevelHandler')

const DT = { tick: 0, p: {}, start: {}, joining: false }

// NeoForge refuses mod messages to a connection it hasn't set up for them (a real client's is set up while it
// connects). Mods send their first ones to a joining player right after this event, so the mock player's is set up here.
NativeEvents.onEvent($DtPriority.HIGHEST, $DtDatapackSync, e => {
  if (DT.joining && e.getPlayer() != null) $DtNetwork.configureMockConnection(e.getPlayer().connection.getConnection())
})

// The mock player is always in creative mode; nothing here depends on that.
function dtJoin(server, level, name, x, z) {
  const test = new $DtTestFunction('hardcoded', 'nml_dream', 'none', 100, 0, true, helper => {})
  const helper = new $DtTestHelper(new $DtTestInfo(test, $DtRotation.NONE, level, $DtRetry.noRetries()))
  // Sable starts its UDP handshake (a mod message) earlier in the join than the event above, so it is held off here.
  const udp = $DtSableConfig.ATTEMPT_UDP_NETWORKING
  const udpWas = udp.get()
  udp.set(false)
  DT.joining = true
  let p
  try { p = helper.makeMockServerPlayerInLevel() } finally { DT.joining = false; udp.set(udpWas) }
  const y = level.getHeight($DtHeightmap.MOTION_BLOCKING_NO_LEAVES, x, z)
  p.teleportTo(x + 0.5, y, z + 0.5) // the 6-argument form clashes with one KubeJS adds
  DT.p[name] = p
  DT.start[name] = new $DtVec3(x + 0.5, y, z + 0.5)
  return p
}

// What the carving does when it wakes for a player.
function dtWake(server, p, ticksAgo) {
  const dream = $DtTypes.FRIEND_MOON_DREAM.get()
  $DtManager.getOrDefault(server).getPlayerStorage(p).setTimeRemainingForDream(dream, 72000)
  p.setData($DtAttachments.LAST_MOON_CARVING_INTERACTION.get(), $DtLong.valueOf(server.overworld().getTime() - ticksAgo))
}

// getTime() and getDimensionKey() are KubeJS's names for Level.getGameTime() and Level.dimension(); getLevel() is its
// entity.level(), which Rhino reads as the field of the same name on these players.
function dtDim(entity) {
  return String(entity.getLevel().getDimensionKey().location())
}

function dtWhere(p) {
  return dtDim(p) + ' ' + Math.round(p.getX()) + ',' + Math.round(p.getY()) + ',' + Math.round(p.getZ())
}

function dtState(server, name) {
  const p = DT.p[name]
  const manager = $DtManager.getOrDefault(server)
  const dream = $DtTypes.FRIEND_MOON_DREAM.get()
  const storage = manager.getPlayerStorage(p)
  const body = manager.getDreamingPlayer(p)
  return {
    name: name,
    p: p,
    dreaming: p.getLevel() instanceof $DtDreamLevel,
    body: body,
    home: dtDim(p) == 'minecraft:overworld' && p.position().distanceTo(DT.start[name]) < 3,
    days: storage.getTimeRemainingForDream(dream),
    had: storage.getHasExperiencedDream(dream),
    marked: p.persistentData.contains('hardcoded_dream_woken'),
    text: name + ' in ' + dtWhere(p) + ', body ' + (body == null ? 'none' : dtWhere(body)) +
      ', dream ticks left ' + storage.getTimeRemainingForDream(dream) + ', had ' + storage.getHasExperiencedDream(dream) +
      ', script mark ' + p.persistentData.contains('hardcoded_dream_woken')
  }
}

ServerEvents.tick(event => {
  const server = event.server
  const level = server.overworld()
  DT.tick++
  if (DT.tick > 20 && DT.tick < 60) {
    // Stand in for the clients: each says it has the dream dimensions (one notice per dimension made).
    let handler = $DtHandler.getInstance() // let: Rhino rejects a const in a block once the handler runs again
    Object.keys(DT.p).forEach(name => {
      for (let i = 0; i < 10 && !handler.playerIsUpdated(DT.p[name]); i++) handler.playerHasReceivedPacket(DT.p[name])
    })
  }
  if (DT.tick == 20) {
    guarded('nml_dream_setup', () => {
      // A new world's game time is near 0: too early for a carving to have woken 1000 ticks ago. (setTime is KubeJS's
      // setter for the game time; nothing else under test reads it.)
      level.setTime(level.getTime() + 2000)
      const spawn = level.getSharedSpawnPos()
      dtWake(server, dtJoin(server, level, 'DreamFinisher', spawn.getX() + 24, spawn.getZ() + 24), 70)
      dtWake(server, dtJoin(server, level, 'DreamWaker', spawn.getX() + 28, spawn.getZ() + 24), 70)
      dtWake(server, dtJoin(server, level, 'DreamLate', spawn.getX() + 32, spawn.getZ() + 24), 1000)
    })
  } else if (DT.tick == 35) {
    guarded('nml_dream_starts', () => {
      const a = dtState(server, 'DreamFinisher'), b = dtState(server, 'DreamWaker')
      const ok = [a, b].every(s => s.dreaming && s.body != null && dtDim(s.body) == 'minecraft:overworld' &&
        s.body.position().distanceTo(DT.start[s.name]) < 3)
      report('nml_dream_starts', ok, a.text + '; ' + b.text)
    })
    guarded('nml_dream_stale_waking', () => {
      const c = dtState(server, 'DreamLate')
      report('nml_dream_stale_waking', !c.dreaming && c.body == null && c.days == 0 && !c.had && !c.marked, c.text)
    })
  } else if (DT.tick == 55) {
    guarded('nml_dream_holds_without_bed', () => {
      const a = dtState(server, 'DreamFinisher'), b = dtState(server, 'DreamWaker')
      report('nml_dream_holds_without_bed', a.dreaming && b.dreaming && a.body != null && b.body != null, a.text + '; ' + b.text)
      if (a.dreaming) a.p.serverLevel().endDream(true)
      if (b.body != null) b.body.attack(level.damageSources().generic(), 1) // KubeJS's name for hurt()
    })
  } else if (DT.tick == 65) {
    guarded('nml_dream_finishes', () => {
      const a = dtState(server, 'DreamFinisher')
      const adv = server.getAdvancements().get($DtRL.parse('nomansland:main/dream_friend_moon'))
      const advanced = adv != null && a.p.getAdvancements().getOrStartProgress(adv).isDone()
      const woke = Number(a.p.getData($DtAttachments.LAST_MOON_CARVING_INTERACTION.get()))
      report('nml_dream_finishes', !a.dreaming && a.home && a.had && advanced && woke == -1 && !a.marked,
        a.text + ', First Contact ' + advanced + ', carving waking ' + woke)
    })
    guarded('nml_dream_cut_short', () => {
      const b = dtState(server, 'DreamWaker')
      report('nml_dream_cut_short', !b.dreaming && b.home && !b.had && b.days == 0 && !b.marked, b.text)
    })
  } else if (DT.tick == 70) {
    Object.keys(DT.p).forEach(name => server.getPlayerList().remove(DT.p[name]))
  }
})
