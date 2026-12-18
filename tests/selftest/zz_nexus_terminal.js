// priority: 0
// Test server only. The Mote Nexus terminal (the pack's own mod, hardcoded-mod/): a storage window on Hexal's Mote
// Nexus with a crafting grid. A test player, never added to the world (that crashes AppleSkin), stands two blocks
// from a fresh Nexus and uses the terminal the way the window's clicks reach the server:
// 1. nexus_terminal_loaded: the mod is loaded as a Java mod with its menu type, on a dedicated server (so nothing in
//    it needs the client's classes).
// 2. nexus_terminal_opens: right-clicking the Nexus opens the terminal, even with a block in hand, which isn't
//    placed; sneaking doesn't open it.
// 3. nexus_terminal_insert_new_records: a stack put in becomes a new record, as Mediafy Item makes one: records of
//    one item are never merged (the user's decision, 2026-12-17: merging stays Stacking Distillation's job).
//    Right-click puts in one item.
// 4. nexus_terminal_take: a click takes a stack (at most a stack, from a record that holds more), a right-click half,
//    a shift-click a stack into the inventory; a record taken to zero is gone.
// 5. nexus_terminal_shift_insert: shift-clicking a stack in the inventory puts it in as a new record.
// 6. nexus_terminal_crafting: the grid shows the result; taking it refills the grid from the Nexus, smallest
//    matching record first; shift-clicking it crafts until the Nexus runs out.
// 7. nexus_terminal_clear_grid: the clear button puts the grid into the Nexus, one record per kind of item.
// 8. nexus_terminal_full: a full Nexus (Hexal's record limit) refuses new records and the items stay with the player.
// 9. nexus_terminal_sync: what the server sends (through the real network codec, items with components included)
//    gives the client exactly the Nexus's records, in batches, then only what changed, then nothing.
// 10. nexus_terminal_close: closing the window gives the grid back to the player, as a crafting table does.
// Names carry an Nx prefix: KubeJS server scripts share one scope.
const $NxReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $NxRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $NxPos = Java.loadClass('net.minecraft.core.BlockPos')
const $NxStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $NxText = Java.loadClass('net.minecraft.network.chat.Component')
const $NxComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
const $NxUUID = Java.loadClass('java.util.UUID')
const $NxProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $NxServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $NxClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $NxFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $NxHit = Java.loadClass('net.minecraft.world.phys.BlockHitResult')
const $NxVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $NxDirection = Java.loadClass('net.minecraft.core.Direction')
const $NxHand = Java.loadClass('net.minecraft.world.InteractionHand')
const $NxClickType = Java.loadClass('net.minecraft.world.inventory.ClickType')
const $NxHexalConfig = Java.loadClass('ram.talia.hexal.api.config.HexalConfig')
const $NxStorage = Java.loadClass('ram.talia.hexal.common.blocks.entity.BlockEntityMediafiedStorage')
const $NxRecord = Java.loadClass('ram.talia.hexal.api.mediafieditems.ItemRecord')
const $NxMenu = Java.loadClass('com.hardcoded.nexus.NexusTerminalMenu')
const $NxSync = Java.loadClass('com.hardcoded.nexus.NexusSyncPayload')

const NX = { tick: 0, done: false }

function nxItem(id, n) {
  return new $NxStack($NxReg.ITEM.get($NxRL.parse(id)), n)
}

function nxId(stack) {
  return String($NxReg.ITEM.getKey(stack.getItem()))
}

// The Nexus's records of one item, oldest first: [{ index, count }].
function nxRecords(nexus, id) {
  const out = []
  const it = nexus.getStoredItems().entrySet().iterator()
  while (it.hasNext()) {
    let e = it.next()
    if (nxId(e.getValue().getTemplate()) == id) out.push({ index: Number(e.getKey()), count: Number(e.getValue().getCount()) })
  }
  out.sort((a, b) => a.index - b.index)
  return out
}

function nxCounts(records) {
  return '[' + records.map(r => r.count).join(', ') + ']'
}

function nxAddRecord(nexus, id, count) {
  nexus.assignItem(new $NxRecord(nxItem(id, 1), count))
}

// How many of an item the player has.
function nxHas(p, id) {
  const inv = p.getInventory()
  let n = 0
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let s = inv.getItem(i)
    if (!s.isEmpty() && nxId(s) == id) n += s.getCount()
  }
  return n
}

function nxRightClick(p, level, pos) {
  const hit = new $NxHit($NxVec3.atCenterOf(pos), $NxDirection.SOUTH, pos, false)
  return String(p.gameMode.useItemOn(p, level, p.getMainHandItem(), $NxHand.MAIN_HAND, hit))
}

// Closes the open window as the server does when a player closes it. KubeJS doesn't expose closeContainer.
function nxClose(p) {
  if (typeof p.doCloseContainer === 'function') p.doCloseContainer()
  else {
    p.containerMenu.removed(p)
    p.containerMenu = p.inventoryMenu
  }
}

function nxGridDesc(menu) {
  const out = []
  for (let i = 1; i <= 9; i++) {
    let s = menu.getSlot(i).getItem()
    if (!s.isEmpty()) out.push(s.getCount() + 'x ' + nxId(s))
  }
  return '[' + out.join(', ') + ']'
}

// Sends what the observer menu would send now through the network codec to the mirror (a client-side menu).
// Returns how many messages that took.
function nxShip(server, observer, mirror) {
  const payloads = observer.collectSync()
  for (let i = 0; i < payloads.size(); i++) mirror.applySync($NxSync.throughCodec(payloads.get(i), server.registryAccess()))
  return payloads.size()
}

// Where the mirror's records differ from the Nexus's (item, components and count), or [] if they don't.
function nxMirrorDiff(nexus, mirror) {
  const problems = []
  // The Nexus's records by index, in a JS object: Map.get with a JS number looks up a Double, never an Integer key.
  const records = {}
  const all = nexus.getStoredItems().entrySet().iterator()
  while (all.hasNext()) {
    let e = all.next()
    records[Number(e.getKey())] = e.getValue()
  }
  const seen = {}
  const it = mirror.getEntries().iterator()
  while (it.hasNext()) {
    let e = it.next()
    let index = Number(e.index())
    seen[index] = true
    let rec = records[index]
    if (rec == null) problems.push('record ' + index + ' is gone but the client still lists it')
    else if (!$NxStack.isSameItemSameComponents(e.template(), rec.getTemplate()) || Number(e.count()) != Number(rec.getCount()))
      problems.push('record ' + index + ': client ' + Number(e.count()) + 'x ' + e.template() + ', Nexus ' + Number(rec.getCount()) + 'x ' + rec.getTemplate())
  }
  Object.keys(records).forEach(key => {
    let index = Number(key)
    if (!seen[index]) problems.push('record ' + index + ' missing on the client')
  })
  return problems
}

ServerEvents.tick(event => {
  if (NX.done) return
  NX.tick++
  if (NX.tick != 90) return
  NX.done = true
  const server = event.server
  const level = server.overworld()
  const spawn = level.getSharedSpawnPos()
  const pos = new $NxPos(spawn.getX() + 170, 200, spawn.getZ())
  level.setChunkForced(pos.getX() >> 4, pos.getZ() >> 4, true)
  level.setBlockAndUpdate(pos, $NxReg.BLOCK.get($NxRL.parse('hexal:mediafied_storage')).defaultBlockState())
  const nexus = level.getBlockEntity(pos)
  const p = new $NxServerPlayer(server, level, new $NxProfile($NxUUID.randomUUID(), 'NexusTester'), $NxClientInfo.createDefault())
  p.connection = $NxFakePlayers.getMinecraft(level).connection
  p.setPos(pos.getX() + 0.5, pos.getY(), pos.getZ() + 2.5)
  const inv = p.getInventory()
  let menu = null

  guarded('nexus_terminal_loaded', () => {
    const loaded = Platform.isLoaded('hardcoded')
    const menuType = $NxReg.MENU.containsKey($NxRL.parse('hardcoded:mote_nexus'))
    report('nexus_terminal_loaded', loaded && menuType && nexus instanceof $NxStorage,
      'mod hardcoded loaded: ' + loaded + ', menu type: ' + menuType + ', Mote Nexus block entity: ' + (nexus instanceof $NxStorage))
  })
  if (!(nexus instanceof $NxStorage)) return

  guarded('nexus_terminal_opens', () => {
    p.setItemInHand($NxHand.MAIN_HAND, nxItem('minecraft:cobblestone', 16))
    const result = nxRightClick(p, level, pos)
    const opened = p.containerMenu instanceof $NxMenu
    const placed = !level.getBlockState(pos.south()).isAir()
    const held = p.getMainHandItem().getCount()
    nxClose(p)
    p.setItemInHand($NxHand.MAIN_HAND, $NxStack.EMPTY)
    p.setShiftKeyDown(true)
    const sneakResult = nxRightClick(p, level, pos)
    const sneakOpened = p.containerMenu instanceof $NxMenu
    nxClose(p)
    p.setShiftKeyDown(false)
    const again = nxRightClick(p, level, pos)
    if (p.containerMenu instanceof $NxMenu) menu = p.containerMenu
    report('nexus_terminal_opens', opened && !placed && held == 16 && !sneakOpened && menu != null,
      'with cobblestone in hand: ' + result + ', terminal ' + (opened ? 'open' : 'not open') + ', block placed: ' + placed +
      ', held ' + held + ' of 16; sneaking: ' + sneakResult + ', terminal ' + (sneakOpened ? 'open' : 'not open') +
      '; empty hand: ' + again + ', terminal ' + (menu != null ? 'open' : 'not open'))
  })
  if (menu == null) return

  guarded('nexus_terminal_insert_new_records', () => {
    menu.setCarried(nxItem('minecraft:cobblestone', 64))
    menu.handleClick($NxMenu.INSERT_ALL, -1)
    menu.setCarried(nxItem('minecraft:cobblestone', 10))
    menu.handleClick($NxMenu.INSERT_ALL, -1)
    menu.setCarried(nxItem('minecraft:cobblestone', 5))
    menu.handleClick($NxMenu.INSERT_ONE, -1)
    const records = nxCounts(nxRecords(nexus, 'minecraft:cobblestone'))
    const left = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    report('nexus_terminal_insert_new_records', records == '[64, 10, 1]' && left == 4,
      'cobblestone records after putting in 64, then 10, then one of 5: ' + records + ' (want [64, 10, 1]); ' + left + ' left on the cursor (want 4)')
  })

  guarded('nexus_terminal_take', () => {
    const problems = []
    let recs = nxRecords(nexus, 'minecraft:cobblestone')
    menu.handleClick($NxMenu.TAKE_STACK, recs[0].index)
    let carried = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    if (carried != 64 || nexus.contains(recs[0].index)) problems.push('click on the 64: took ' + carried + ', record ' + (nexus.contains(recs[0].index) ? 'still there' : 'gone'))
    menu.handleClick($NxMenu.TAKE_HALF, recs[1].index)
    carried = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    let rest = nxRecords(nexus, 'minecraft:cobblestone').filter(r => r.index == recs[1].index)
    if (carried != 5 || rest.length != 1 || rest[0].count != 5) problems.push('right-click on the 10: took ' + carried + ', left ' + nxCounts(rest))
    nxAddRecord(nexus, 'minecraft:cobblestone', 200)
    let big = nxRecords(nexus, 'minecraft:cobblestone').filter(r => r.count == 200)[0]
    menu.handleClick($NxMenu.TAKE_STACK, big.index)
    carried = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    rest = nxRecords(nexus, 'minecraft:cobblestone').filter(r => r.index == big.index)
    if (carried != 64 || rest.length != 1 || rest[0].count != 136) problems.push('click on a 200: took ' + carried + ', left ' + nxCounts(rest))
    inv.clearContent()
    menu.handleClick($NxMenu.TAKE_TO_INVENTORY, big.index)
    rest = nxRecords(nexus, 'minecraft:cobblestone').filter(r => r.index == big.index)
    if (nxHas(p, 'minecraft:cobblestone') != 64 || rest.length != 1 || rest[0].count != 72)
      problems.push('shift-click on the 136: ' + nxHas(p, 'minecraft:cobblestone') + ' in the inventory, left ' + nxCounts(rest))
    inv.clearContent()
    report('nexus_terminal_take', problems.length == 0, problems.length ? problems.join('; ') :
      'click took 64 and removed the empty record, right-click took half of 10, a click on 200 took a stack, shift-click put a stack in the inventory')
  })

  guarded('nexus_terminal_shift_insert', () => {
    inv.clearContent()
    const before = nxRecords(nexus, 'minecraft:dirt').length
    inv.setItem(9, nxItem('minecraft:dirt', 32))
    menu.clicked($NxMenu.INVENTORY_START, 0, $NxClickType.QUICK_MOVE, p)
    const after = nxRecords(nexus, 'minecraft:dirt')
    const newest = after.length ? after[after.length - 1].count : 0
    report('nexus_terminal_shift_insert', after.length == before + 1 && newest == 32 && inv.getItem(9).isEmpty(),
      'dirt records ' + before + ' -> ' + after.length + ', newest holds ' + newest + ' (want 32), inventory slot ' + (inv.getItem(9).isEmpty() ? 'empty' : 'still holds ' + inv.getItem(9)))
  })

  guarded('nexus_terminal_crafting', () => {
    const problems = []
    inv.clearContent()
    nxAddRecord(nexus, 'minecraft:oak_log', 5)
    nxAddRecord(nexus, 'minecraft:oak_log', 3)
    menu.getSlot(1).set(nxItem('minecraft:oak_log', 1))
    const result = menu.getSlot(0).getItem()
    if (nxId(result) != 'minecraft:oak_planks' || result.getCount() != 4) problems.push('one log in the grid shows ' + result)
    menu.clicked(0, 0, $NxClickType.PICKUP, p)
    const took = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    const afterOne = nxCounts(nxRecords(nexus, 'minecraft:oak_log'))
    const gridOne = nxGridDesc(menu)
    if (took != 4 || afterOne != '[5, 2]' || gridOne != '[1x minecraft:oak_log]')
      problems.push('taking the result: got ' + took + ' planks, log records [5, 3] -> ' + afterOne + ' (want [5, 2]), grid ' + gridOne)
    menu.clicked(0, 0, $NxClickType.QUICK_MOVE, p)
    const planks = nxHas(p, 'minecraft:oak_planks')
    const logsLeft = nxCounts(nxRecords(nexus, 'minecraft:oak_log'))
    const gridAll = nxGridDesc(menu)
    if (planks != 32 || logsLeft != '[]' || gridAll != '[]' || !menu.getSlot(0).getItem().isEmpty())
      problems.push('shift-clicking the result: ' + planks + ' planks (want 32), log records left ' + logsLeft + ', grid ' + gridAll + ', result ' + menu.getSlot(0).getItem())
    inv.clearContent()
    report('nexus_terminal_crafting', problems.length == 0, problems.length ? problems.join('; ') :
      'one log shows 4 planks; taking them refilled the grid from the smaller log record; shift-click crafted the other 8 logs into 32 planks')
  })

  guarded('nexus_terminal_clear_grid', () => {
    const before = nxRecords(nexus, 'minecraft:stone').length
    menu.getSlot(1).set(nxItem('minecraft:stone', 3))
    menu.getSlot(5).set(nxItem('minecraft:stone', 3))
    menu.getSlot(9).set(nxItem('minecraft:stick', 2))
    menu.handleClick($NxMenu.CLEAR_GRID, -1)
    const stone = nxRecords(nexus, 'minecraft:stone')
    const sticks = nxRecords(nexus, 'minecraft:stick')
    const ok = stone.length == before + 1 && stone[stone.length - 1].count == 6 && sticks.length == 1 && sticks[0].count == 2 && nxGridDesc(menu) == '[]'
    report('nexus_terminal_clear_grid', ok, 'two slots of 3 stone and 2 sticks -> stone records ' + nxCounts(stone) + ' (want one new record of 6), stick records ' +
      nxCounts(sticks) + ', grid left ' + nxGridDesc(menu))
  })

  guarded('nexus_terminal_full', () => {
    const cap = $NxHexalConfig.getServer().getMaxRecordsInMediafiedStorage()
    while (!nexus.isFull()) nxAddRecord(nexus, 'minecraft:gravel', 1)
    const size = nexus.getStoredItems().size()
    menu.setCarried(nxItem('minecraft:cobblestone', 16))
    menu.handleClick($NxMenu.INSERT_ALL, -1)
    const carried = menu.getCarried().getCount()
    menu.setCarried($NxStack.EMPTY)
    inv.setItem(9, nxItem('minecraft:dirt', 8))
    menu.clicked($NxMenu.INVENTORY_START, 0, $NxClickType.QUICK_MOVE, p)
    const kept = inv.getItem(9).getCount()
    inv.clearContent()
    const after = nexus.getStoredItems().size()
    report('nexus_terminal_full', size == cap && after == cap && carried == 16 && kept == 8,
      'records ' + size + ' of ' + cap + '; putting in 16 cobblestone left ' + carried + ' on the cursor, shift-clicking 8 dirt left ' + kept + ' in the slot; records after: ' + after)
  })

  guarded('nexus_terminal_sync', () => {
    const problems = []
    const named = nxItem('minecraft:diamond_sword', 1)
    named.set($NxComponents.CUSTOM_NAME, $NxText.literal('Nexus Test Blade'))
    named.setDamageValue(100)
    nexus.removeStoredItem(nxRecords(nexus, 'minecraft:gravel')[0].index)
    nexus.assignItem(new $NxRecord(named))
    const observer = new $NxMenu(77, inv, nexus)
    const mirror = $NxMenu.clientSide(77, inv, pos)
    const size = nexus.getStoredItems().size()
    const first = nxShip(server, observer, mirror)
    let diff = nxMirrorDiff(nexus, mirror)
    if (first != Math.ceil(size / 32) || diff.length) problems.push('opening: ' + first + ' messages for ' + size + ' records (want ' + Math.ceil(size / 32) + '); ' + diff.slice(0, 3).join('; '))
    if (mirror.getCapacity() != $NxHexalConfig.getServer().getMaxRecordsInMediafiedStorage()) problems.push('capacity on the client: ' + mirror.getCapacity())
    const gravel = nxRecords(nexus, 'minecraft:gravel')
    nexus.removeStoredItem(gravel[0].index)
    nexus.removeStoredItem(gravel[1].index)
    menu.handleClick($NxMenu.TAKE_STACK, nxRecords(nexus, 'minecraft:cobblestone')[0].index)
    menu.setCarried($NxStack.EMPTY)
    menu.setCarried(nxItem('minecraft:glass', 7))
    menu.handleClick($NxMenu.INSERT_ALL, -1)
    const second = nxShip(server, observer, mirror)
    diff = nxMirrorDiff(nexus, mirror)
    if (second != 1 || diff.length) problems.push('after changes: ' + second + ' messages (want 1); ' + diff.slice(0, 3).join('; '))
    const third = nxShip(server, observer, mirror)
    if (third != 0) problems.push('with nothing changed: ' + third + ' messages (want 0)')
    report('nexus_terminal_sync', problems.length == 0, problems.length ? problems.join('; ') :
      first + ' messages for ' + size + ' records (a named, damaged sword among them), 1 for the changes, none when nothing changed; the client matches the Nexus')
  })

  guarded('nexus_terminal_close', () => {
    inv.clearContent()
    const before = nxRecords(nexus, 'minecraft:stick').length
    menu.getSlot(1).set(nxItem('minecraft:stick', 2))
    nxClose(p)
    const sticks = nxHas(p, 'minecraft:stick')
    const after = nxRecords(nexus, 'minecraft:stick').length
    report('nexus_terminal_close', sticks == 2 && after == before && !(p.containerMenu instanceof $NxMenu),
      'closing with 2 sticks in the grid: ' + sticks + ' in the inventory, stick records ' + before + ' -> ' + after)
  })
})
