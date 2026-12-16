// priority: 0
// Test server only. A new player's guidebooks come only from the starting kit's Akashic Tome:
// 1. join_books_hex: Hex Casting's hexcasting:grant_patchi_book advancement (a tick trigger whose reward is
//    the Hex Notebook) fires for a fresh player and must not hand out a notebook.
// 2. join_books_tide: Tide's login handler (what its PlayerLoggedInEvent listener calls) must not hand out a
//    Fishing Journal.
// Names carry a Join prefix: KubeJS server scripts share one scope.
const $JoinReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $JoinRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $JoinUUID = Java.loadClass('java.util.UUID')
const $JoinProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $JoinServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $JoinClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $JoinFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $JoinRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $JoinTriggers = Java.loadClass('net.minecraft.advancements.CriteriaTriggers')
const $JoinTide = Java.loadClass('com.li64.tide.Tide')
const $JoinTideEvents = Java.loadClass('com.li64.tide.events.TideEventHandler')

const JOIN = { tick: 0, done: false }

// Every stack in the player's inventory, as "count id".
function joinInventory(p) {
  const inv = p.getInventory()
  const out = []
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let s = inv.getItem(i)
    if (!s.isEmpty()) out.push(s.getCount() + ' ' + $JoinReg.ITEM.getKey(s.getItem()))
  }
  return out
}

function joinHas(p, id) {
  return joinInventory(p).some(entry => entry.split(' ')[1] == id)
}

function joinWithPlayer(server, level, name, fn) {
  const p = new $JoinServerPlayer(server, level, new $JoinProfile($JoinUUID.randomUUID(), name), $JoinClientInfo.createDefault())
  p.connection = $JoinFakePlayers.getMinecraft(level).connection
  const spawn = level.getSharedSpawnPos()
  p.setPos(spawn.getX() + 0.5, 200, spawn.getZ() + 0.5)
  level.addNewPlayer(p)
  try {
    return fn(p)
  } finally {
    level.removePlayerImmediately(p, $JoinRemoval.DISCARDED)
  }
}

ServerEvents.tick(event => {
  if (JOIN.done) return
  const server = event.server
  const level = server.overworld()
  JOIN.tick++
  if (JOIN.tick != 70) return
  JOIN.done = true

  guarded('join_books_hex', () => {
    const id = $JoinRL.parse('hexcasting:grant_patchi_book')
    const holder = server.getAdvancements().get(id)
    const loaded = holder == null ? 'not loaded' : 'criteria ' + holder.value().criteria().keySet() + ', reward loot ' + holder.value().rewards().loot()
    joinWithPlayer(server, level, 'HexJoinTester', p => {
      $JoinTriggers.TICK.trigger(p)
      const done = holder != null && p.getAdvancements().getOrStartProgress(holder).isDone()
      const notebook = joinHas(p, 'patchouli:guide_book')
      report('join_books_hex', !notebook, 'advancement ' + loaded + '; after a tick trigger: granted ' + done + ', inventory [' + joinInventory(p).join(', ') + ']')
    })
  })

  guarded('join_books_tide', () => {
    const give = $JoinTide.SERVER_CONFIG.journal.giveJournal
    joinWithPlayer(server, level, 'TideJoinTester', p => {
      $JoinTideEvents.onPlayerJoinWorld(p)
      const journal = joinHas(p, 'tide:fishing_journal')
      report('join_books_tide', !journal, 'giveJournal ' + give + '; after the login handler: inventory [' + joinInventory(p).join(', ') + ']')
    })
  })
})
