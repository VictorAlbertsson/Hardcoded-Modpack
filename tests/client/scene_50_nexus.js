// Test client only. The Mote Nexus terminal (the pack's own mod, hardcoded-mod/), through the real window and network:
// a Nexus placed next to the player and filled with 46 records (three of cobblestone, kept apart, never merged;
// large counts; a renamed sword with a glint), opened by right-clicking it as a player does.
// Screenshots: the window sorted by name; a search; a mod search; sorted by count; scrolled; the crafting grid with a
// result; after shift-crafting.
// Checks: the records arrive and are listed one per slot, with "Cobblestone x320" tooltips; typing in the search bar
// filters (and E types instead of closing the window); @mod searches; sorting and scrolling; taking a stack, putting
// it back as a new record; crafting from the grid and shift-crafting; the clear button; E closing the window.
// The mouse isn't moved (that would move this PC's real cursor), so the screenshots show no tooltips: the tooltip
// text is checked instead. Clicks on the storage area and the buttons go through the window's own mouse handlers;
// clicks on vanilla slots go through the same call the window makes for them.
// Names carry an Nxs prefix: KubeJS startup scripts share one scope.
const $NxsRecord = Java.loadClass('ram.talia.hexal.api.mediafieditems.ItemRecord')
const $NxsStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $NxsComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
const $NxsText = Java.loadClass('net.minecraft.network.chat.Component')
const $NxsHit = Java.loadClass('net.minecraft.world.phys.BlockHitResult')
const $NxsVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $NxsDirection = Java.loadClass('net.minecraft.core.Direction')
const $NxsClickType = Java.loadClass('net.minecraft.world.inventory.ClickType')
const $NxsBool = Java.loadClass('java.lang.Boolean')

const NXS_RECORDS = [
  ['minecraft:cobblestone', 320], ['minecraft:cobblestone', 64], ['minecraft:cobblestone', 5000],
  ['minecraft:oak_log', 40], ['minecraft:iron_ingot', 1234], ['minecraft:diamond', 3],
  ['minecraft:redstone', 123456], ['minecraft:glass', 2000000], ['minecraft:amethyst_shard', 99],
  ['minecraft:ender_pearl', 16], ['minecraft:torch', 640], ['minecraft:gravel', 1], ['minecraft:dirt', 999],
  ['minecraft:sand', 1500], ['minecraft:coal', 77], ['minecraft:gold_ingot', 12], ['minecraft:emerald', 45],
  ['minecraft:lapis_lazuli', 300], ['minecraft:bone', 20], ['minecraft:string', 33], ['minecraft:leather', 8],
  ['minecraft:feather', 50], ['minecraft:flint', 25], ['minecraft:clay_ball', 128], ['minecraft:brick', 256],
  ['minecraft:stick', 200], ['minecraft:bread', 14], ['minecraft:apple', 6], ['minecraft:wheat_seeds', 90],
  ['minecraft:oak_planks', 333], ['minecraft:spruce_log', 18], ['minecraft:copper_ingot', 4096],
  ['minecraft:quartz', 64], ['minecraft:glowstone_dust', 200], ['minecraft:slime_ball', 12],
  ['minecraft:gunpowder', 40], ['minecraft:blaze_rod', 3], ['minecraft:prismarine_shard', 70],
  ['minecraft:honeycomb', 9], ['minecraft:ink_sac', 11], ['minecraft:paper', 300], ['minecraft:book', 5],
  ['hexcasting:amethyst_dust', 500], ['hexcasting:charged_amethyst', 10], ['minecraft:spider_eye', 2]
]
const NXS = { pos: null, filled: null, count: NXS_RECORDS.length + 1 }

function nxsScreen(mc) {
  return hcScreen(mc) == 'com.hardcoded.client.NexusTerminalScreen' ? mc.screen : null
}
function nxsMenu(mc) {
  const s = nxsScreen(mc)
  return s == null ? null : s.getMenu()
}
// Window coordinates (GUI scale) of things in the terminal.
function nxsCell(s, c) { return [s.getGuiLeft() + 16 + (c % 9) * 18, s.getGuiTop() + 26 + Math.floor(c / 9) * 18] }
function nxsSearchBox(s) { return [s.getGuiLeft() + 110, s.getGuiTop() + 10] }
function nxsSortButton(s) { return [s.getGuiLeft() - 12, s.getGuiTop() + 14] }
function nxsOrderButton(s) { return [s.getGuiLeft() - 12, s.getGuiTop() + 36] }
function nxsClearButton(s) { return [s.getGuiLeft() + 20, s.getGuiTop() + 81] }
function nxsClick(s, xy, button) {
  s.mouseClicked(xy[0], xy[1], button)
  s.mouseReleased(xy[0], xy[1], button)
}
// Types into the window as the keyboard does: a key press, then the character.
// Lower-case letters, space and @ only. KubeJS's Rhino turns neither a one-letter string nor charCodeAt's result into a
// number, so the codes come from the letter's place in the alphabet: GLFW key codes are the upper-case letters'.
const NXS_ALPHABET = 'abcdefghijklmnopqrstuvwxyz'
function nxsType(s, text) {
  for (let i = 0; i < text.length; i++) {
    let ch = text.substring(i, i + 1)
    let letter = NXS_ALPHABET.indexOf(ch)
    let key = ch == '@' ? 50 : ch == ' ' ? 32 : 65 + letter
    let typed = ch == '@' ? 64 : ch == ' ' ? 32 : 97 + letter
    s.keyPressed(key, 0, 0)
    s.charTyped(typed, 0)
  }
}
// A click on a vanilla slot of the open menu (as the window sends it).
function nxsSlotClick(mc, slot, button, type) {
  mc.gameMode.handleInventoryMouseClick(mc.player.containerMenu.containerId, slot, button, type, mc.player)
}
// A Java list as a JS array.
function nxsArray(list) {
  const out = []
  for (let i = 0; i < list.size(); i++) out.push(list.get(i))
  return out
}
function nxsShown(s) {
  const out = []
  s.getShownRecords().forEach(e => out.push(hcItemId(e.template()) + ' x' + Number(e.count())))
  return out
}
function nxsRecordsOf(menu, id) {
  const out = []
  menu.getEntries().forEach(e => { if (hcItemId(e.template()) == id) out.push(Number(e.count())) })
  return out.sort((a, b) => a - b)
}
function nxsInventoryCount(mc, id) {
  const inv = mc.player.getInventory()
  let n = 0
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let st = inv.getItem(i)
    if (!st.isEmpty() && hcItemId(st) == id) n += st.getCount()
  }
  return n
}
// The menu slot (10 to 45) holding this item in the player's inventory, or -1.
function nxsInventorySlot(menu, id) {
  for (let i = 10; i < 46; i++) if (!menu.getSlot(i).getItem().isEmpty() && hcItemId(menu.getSlot(i).getItem()) == id) return i
  return -1
}
function nxsGrid(menu) {
  const out = []
  for (let i = 1; i <= 9; i++) if (!menu.getSlot(i).getItem().isEmpty()) out.push(menu.getSlot(i).getItem().getCount() + 'x ' + hcItemId(menu.getSlot(i).getItem()))
  return '[' + out.join(', ') + ']'
}

// Fills the Nexus on the integrated server's own thread.
function nxsFill(mc) {
  const server = mc.getSingleplayerServer()
  const pos = NXS.pos
  server.execute(() => {
    try {
      let nexus = server.overworld().getBlockEntity(pos)
      let reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
      let rl = Java.loadClass('net.minecraft.resources.ResourceLocation')
      NXS_RECORDS.forEach(r => nexus.assignItem(new $NxsRecord(new $NxsStack(reg.ITEM.get(rl.parse(r[0])), 1), r[1])))
      let sword = new $NxsStack(reg.ITEM.get(rl.parse('minecraft:diamond_sword')), 1)
      sword.set($NxsComponents.CUSTOM_NAME, $NxsText.literal('Nexus Test Blade'))
      sword.set($NxsComponents.ENCHANTMENT_GLINT_OVERRIDE, $NxsBool.TRUE)
      sword.setDamageValue(400)
      nexus.assignItem(new $NxsRecord(sword))
      NXS.filled = Number(nexus.getStoredItems().size())
    } catch (e) { NXS.filled = 'error: ' + e }
  })
}

hcScene('nexus', 'world', [
  hc.run('empty hand', mc => { mc.player.getInventory().selected = 8 }),
  hc.run('place a Mote Nexus beside the player', mc => {
    NXS.pos = mc.player.blockPosition().offset(2, 1, 0)
    hcCommand(mc, 'setblock ' + NXS.pos.getX() + ' ' + NXS.pos.getY() + ' ' + NXS.pos.getZ() + ' hexal:mediafied_storage')
  }),
  hc.until('the Nexus on the client', mc => String($HcReg.BLOCK.getKey(mc.level.getBlockState(NXS.pos).getBlock())) == 'hexal:mediafied_storage', 400),
  hc.run('fill it', mc => nxsFill(mc)),
  hc.until('filled on the server', mc => NXS.filled != null, 200),
  hc.require('nexus_client_filled', mc => ({ ok: NXS.filled === NXS.count, detail: 'records in the Nexus: ' + NXS.filled + ' (want ' + NXS.count + ')' })),
  hc.run('right-click the Nexus', mc => mc.gameMode.useItemOn(mc.player, $HcHand.MAIN_HAND, new $NxsHit($NxsVec3.atCenterOf(NXS.pos), $NxsDirection.WEST, NXS.pos, false))),
  hc.until('the terminal window', mc => nxsScreen(mc) != null, 200),
  hc.until('the records on the client', mc => nxsMenu(mc).getRecordCount() == NXS.count, 200),
  hc.wait(20),
  hc.shot('open', 'the terminal, sorted by name'),
  hc.require('nexus_client_records', mc => {
    const s = nxsScreen(mc), menu = s.getMenu(), shown = nxsShown(s)
    const cobble = nxsRecordsOf(menu, 'minecraft:cobblestone')
    const named = shown.slice(0, 27).join(', ')
    let tooltip = null
    s.getShownRecords().forEach(e => { if (hcItemId(e.template()) == 'minecraft:cobblestone' && Number(e.count()) == 320) tooltip = String(s.recordTooltip(e).get(0).getString()) })
    const ok = shown.length == NXS.count && cobble.join(',') == '64,320,5000' && tooltip == 'Cobblestone x320' && menu.getCapacity() == 1023
    return { ok: ok, detail: shown.length + ' records shown of ' + menu.getRecordCount() + ', capacity ' + menu.getCapacity() + '; cobblestone records ' +
      cobble.join(', ') + '; tooltip of the 320: "' + tooltip + '"; first page: ' + named }
  }),
  hc.check('nexus_client_sorted_by_name', mc => {
    const s = nxsScreen(mc)
    const names = nxsArray(s.getShownRecords()).map(e => String(e.template().getHoverName().getString()).toLowerCase())
    const sorted = names.slice().sort()
    return { ok: names.join('|') == sorted.join('|'), detail: 'first five: ' + names.slice(0, 5).join(', ') }
  }),

  hc.run('click the search bar and type "cobble"', mc => {
    const s = nxsScreen(mc)
    nxsClick(s, nxsSearchBox(s), 0)
    nxsType(s, 'cobble')
  }),
  hc.wait(5),
  hc.shot('search', 'searching "cobble"'),
  hc.check('nexus_client_search', mc => {
    const s = nxsScreen(mc)
    const shown = s == null ? [] : nxsShown(s)
    return { ok: s != null && shown.length == 3 && shown.every(r => r.indexOf('minecraft:cobblestone') == 0),
      detail: 'window ' + (s != null ? 'still open' : 'closed') + ' after typing (E included); shown: ' + shown.join(', ') }
  }),
  hc.run('right-click the search bar, type "@hexcasting"', mc => {
    const s = nxsScreen(mc)
    nxsClick(s, nxsSearchBox(s), 1)
    nxsType(s, '@hexcasting')
  }),
  hc.wait(5),
  hc.shot('search-mod', 'searching "@hexcasting"'),
  hc.check('nexus_client_search_mod', mc => {
    const shown = nxsShown(nxsScreen(mc))
    return { ok: shown.length == 2 && shown.every(r => r.indexOf('hexcasting:') == 0), detail: 'shown: ' + shown.join(', ') }
  }),
  hc.run('empty the search bar', mc => { const s = nxsScreen(mc); nxsClick(s, nxsSearchBox(s), 1) }),

  hc.run('sort by count, descending', mc => {
    const s = nxsScreen(mc)
    nxsClick(s, nxsSortButton(s), 0)
    nxsClick(s, nxsOrderButton(s), 0)
  }),
  hc.wait(5),
  hc.shot('by-count', 'sorted by count, largest first'),
  hc.check('nexus_client_sorted_by_count', mc => {
    const counts = nxsArray(nxsScreen(mc).getShownRecords()).map(e => Number(e.count()))
    let ok = counts.length == NXS.count
    for (let i = 1; i < counts.length; i++) if (counts[i] > counts[i - 1]) ok = false
    return { ok: ok, detail: 'counts: ' + counts.slice(0, 10).join(', ') + ' ...' }
  }),
  hc.run('scroll down two rows', mc => {
    const s = nxsScreen(mc), xy = nxsCell(s, 13)
    s.mouseScrolled(xy[0], xy[1], 0, -1)
    s.mouseScrolled(xy[0], xy[1], 0, -1)
  }),
  hc.wait(5),
  hc.shot('scrolled', 'scrolled down two rows'),
  hc.check('nexus_client_scroll', mc => {
    const s = nxsScreen(mc), rows = Math.ceil(NXS.count / 9)
    return { ok: s.getScrollRow() == Math.min(2, rows - 3), detail: 'first row shown: ' + s.getScrollRow() + ' of ' + rows + ' rows' }
  }),
  hc.run('back to name order, top', mc => {
    const s = nxsScreen(mc), xy = nxsCell(s, 13)
    nxsClick(s, nxsSortButton(s), 0)
    nxsClick(s, nxsSortButton(s), 0)
    nxsClick(s, nxsOrderButton(s), 0)
    for (let i = 0; i < 6; i++) s.mouseScrolled(xy[0], xy[1], 0, 1)
  }),

  hc.run('search "oak log", take the logs', mc => {
    const s = nxsScreen(mc)
    nxsClick(s, nxsSearchBox(s), 0)
    nxsType(s, 'oak log')
    nxsClick(s, nxsCell(s, 0), 0)
  }),
  hc.until('the logs on the cursor', mc => !nxsMenu(mc).getCarried().isEmpty(), 100),
  hc.check('nexus_client_take', mc => {
    const menu = nxsMenu(mc), carried = menu.getCarried()
    return { ok: hcItemId(carried) == 'minecraft:oak_log' && carried.getCount() == 40 && nxsRecordsOf(menu, 'minecraft:oak_log').length == 0,
      detail: 'cursor: ' + carried.getCount() + 'x ' + hcItemId(carried) + '; oak log records left: [' + nxsRecordsOf(menu, 'minecraft:oak_log').join(', ') + ']' }
  }),
  hc.run('one log into the grid, the rest back into the Nexus', mc => {
    nxsSlotClick(mc, 1, 1, $NxsClickType.PICKUP)
    const s = nxsScreen(mc)
    nxsClick(s, nxsCell(s, 4), 0)
  }),
  hc.until('the rest back in the Nexus, planks in the result slot', mc => {
    const menu = nxsMenu(mc)
    return menu.getCarried().isEmpty() && nxsRecordsOf(menu, 'minecraft:oak_log').length == 1 && hcItemId(menu.getSlot(0).getItem()) == 'minecraft:oak_planks'
  }, 100),
  hc.wait(5),
  hc.shot('crafting', 'one log in the grid, planks in the result slot, the other 39 logs a new record'),
  hc.check('nexus_client_insert', mc => {
    const menu = nxsMenu(mc)
    return { ok: nxsRecordsOf(menu, 'minecraft:oak_log').join(',') == '39' && nxsGrid(menu) == '[1x minecraft:oak_log]' && menu.getSlot(0).getItem().getCount() == 4,
      detail: 'oak log records [' + nxsRecordsOf(menu, 'minecraft:oak_log').join(', ') + '], grid ' + nxsGrid(menu) + ', result ' + menu.getSlot(0).getItem() }
  }),
  hc.run('shift-click the result', mc => nxsSlotClick(mc, 0, 0, $NxsClickType.QUICK_MOVE)),
  hc.until('the logs crafted', mc => nxsInventoryCount(mc, 'minecraft:oak_planks') >= 160 && nxsGrid(nxsMenu(mc)) == '[]', 200),
  hc.wait(5),
  hc.shot('crafted', 'after shift-clicking the result'),
  hc.check('nexus_client_shift_craft', mc => {
    const menu = nxsMenu(mc)
    return { ok: nxsInventoryCount(mc, 'minecraft:oak_planks') == 160 && nxsRecordsOf(menu, 'minecraft:oak_log').length == 0,
      detail: nxsInventoryCount(mc, 'minecraft:oak_planks') + ' planks in the inventory (want 160), oak log records left: [' + nxsRecordsOf(menu, 'minecraft:oak_log').join(', ') + ']' }
  }),

  hc.run('two planks into the grid, then the clear button', mc => {
    const menu = nxsMenu(mc), from = nxsInventorySlot(menu, 'minecraft:oak_planks')
    nxsSlotClick(mc, from, 0, $NxsClickType.PICKUP)
    nxsSlotClick(mc, 2, 1, $NxsClickType.PICKUP)
    nxsSlotClick(mc, 6, 1, $NxsClickType.PICKUP)
    nxsSlotClick(mc, from, 0, $NxsClickType.PICKUP)
    const s = nxsScreen(mc)
    nxsClick(s, nxsClearButton(s), 0)
  }),
  hc.until('the grid emptied', mc => nxsGrid(nxsMenu(mc)) == '[]' && nxsRecordsOf(nxsMenu(mc), 'minecraft:oak_planks').length == 2, 100),
  hc.check('nexus_client_clear', mc => {
    const menu = nxsMenu(mc)
    return { ok: nxsRecordsOf(menu, 'minecraft:oak_planks').join(',') == '2,333' && nxsInventoryCount(mc, 'minecraft:oak_planks') == 158,
      detail: 'oak plank records [' + nxsRecordsOf(menu, 'minecraft:oak_planks').join(', ') + '] (want a new record of 2), ' +
        nxsInventoryCount(mc, 'minecraft:oak_planks') + ' planks left in the inventory' }
  }),
  hc.run('shift-click a stack of planks into the Nexus', mc => {
    const menu = nxsMenu(mc), slot = nxsInventorySlot(menu, 'minecraft:oak_planks')
    NXS.moved = menu.getSlot(slot).getItem().getCount()
    nxsSlotClick(mc, slot, 0, $NxsClickType.QUICK_MOVE)
  }),
  hc.until('a new plank record', mc => nxsRecordsOf(nxsMenu(mc), 'minecraft:oak_planks').length == 3, 100),
  hc.check('nexus_client_shift_insert', mc => ({ ok: nxsRecordsOf(nxsMenu(mc), 'minecraft:oak_planks').join(',') == [2, NXS.moved, 333].sort((a, b) => a - b).join(','),
    detail: 'shift-clicked a stack of ' + NXS.moved + '; oak plank records [' + nxsRecordsOf(nxsMenu(mc), 'minecraft:oak_planks').join(', ') + ']' })),

  hc.run('click beside the grid, then press E', mc => {
    const s = nxsScreen(mc)
    nxsClick(s, [s.getGuiLeft() + 150, s.getGuiTop() + 76], 0)
    s.keyPressed(69, 0, 0)
  }),
  hc.until('the window closed', mc => mc.screen == null, 60),
  hc.check('nexus_client_e_closes', mc => ({ ok: mc.screen == null, detail: 'screen ' + hcScreen(mc) }))
])
