// Test client only. Antique Atlas as a player uses it after opening it (scene atlas, which makes Atlas #1): what the
// fork fixed after checking the 1.21.1 port against the 2022 code (README, "Antique Atlas source"), and what it
// didn't need to fix but nothing had tried.
// - A marker by hand: the add-marker bookmark, a click on the map, a label typed into the dialog, Done; the marker
//   comes back from the server with its label (atlas_marker_by_hand).
// - The export bookmark: the export finishes (atlas_export_ends). Scripts can't read files, so run-client.sh checks
//   the image it writes, screenshots/atlas-<date>.png (atlas_export_file).
// - A cartography table: Atlas #1 and a filled map with a treasure X, both shift-clicked in, show Atlas #1 as the
//   result (atlas_cartography_result); shift-clicking it out puts a treasure marker on the X
//   (atlas_cartography_marker). The port had left the table's mixins out, so an atlas didn't go in; and a shift-click
//   took no markers, upstream too.
// - Combining: Atlas #1 and a new Atlas #2 with a marker of its own, crafted together in the inventory's grid and
//   shift-clicked out, give the next atlas number with all three markers and #1's map (atlas_combine_by_hand). The
//   port lost the merge: the result was a copy of #1, and #2's map and markers were gone.
// - The Nether: the combined atlas maps it too (atlas_nether_map), shown in a screenshot.
// The atlas's buttons check the mouse position the window last reported, not the click's. So the scene reports one
// first, through the window's own cursor callback (taken from GLFW and put straight back), and this PC's cursor stays
// where it is. The scene leaves the combined atlas where Atlas #1 was, and the hotbar's last slot empty (scene nexus).
// Names carry an Ap prefix: KubeJS startup scripts share one scope.
const $ApGLFW = Java.loadClass('org.lwjgl.glfw.GLFW')
const $ApAtlas = Java.loadClass('hunternif.mc.impl.atlas.AntiqueAtlas')
const $ApAtlasItem = Java.loadClass('hunternif.mc.impl.atlas.item.AtlasItem')
const $ApAtlasComponents = Java.loadClass('hunternif.mc.impl.atlas.item.AntiqueAtlasItems$Components')
// The component a combined atlas carries until it merges; builds before the fix (2.3.0) have none.
const AP_SOURCES = (() => { try { return $ApAtlasComponents.COMBINE_SOURCES } catch (e) { return null } })()
const $ApExport = Java.loadClass('hunternif.mc.impl.atlas.util.ExportImageUtil')
const $ApMarkerApi = Java.loadClass('hunternif.mc.impl.atlas.api.client.impl.MarkerApiImplClient')
const $ApText = Java.loadClass('net.minecraft.network.chat.Component')
const $ApLevel = Java.loadClass('net.minecraft.world.level.Level')
const $ApClickType = Java.loadClass('net.minecraft.world.inventory.ClickType')
const $ApMapItem = Java.loadClass('net.minecraft.world.item.MapItem')
const $ApComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
const $ApInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
const $ApHit = Java.loadClass('net.minecraft.world.phys.BlockHitResult')
const $ApVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $ApDirection = Java.loadClass('net.minecraft.core.Direction')

const AP = { nether: 0, clicks: 0, clickAt: 0, id: 0, id2: 0, combined: 0, slot: 0, home: null, table: null, x: null, tiles1: 0, mouse: [0, 0] }

function apNumber(stack) { return Number($ApAtlasItem.getAtlasID(stack)) }
function apIsAtlas(stack, id) { return hcItemId(stack) == 'antiqueatlas:antique_atlas' && (id == null || apNumber(stack) == id) }
function apGui(mc) { return hcScreen(mc).indexOf('GuiAtlas') >= 0 ? mc.screen : null }
function apDimension(mc) { return String(mc.level.dimension) } // KubeJS's property (dimension() is hidden behind it)
// The first inventory index (hotbar 0-8, then 9-35) whose stack passes the test, or -1.
function apFind(mc, test) {
  const inv = mc.player.getInventory()
  for (let i = 0; i < inv.items.size(); i++) if (test(inv.items.get(i))) return i
  return -1
}
function apStack(mc, test) { const i = apFind(mc, test); return i < 0 ? null : mc.player.getInventory().getItem(i) }
// A click on a slot of the open menu, as the window sends it.
function apClickSlot(mc, slot, button, type) {
  mc.gameMode.handleInventoryMouseClick(mc.player.containerMenu.containerId, slot, button, type, mc.player)
}
// An atlas's markers in a dimension, from this client's copy.
function apMarkers(mc, id, dim) {
  const out = []
  $ApAtlas.markersData['getMarkersData(int,net.minecraft.world.level.Level)'](id, mc.level).getMarkersInWorld(dim || $ApLevel.OVERWORLD)
    .forEach(m => out.push({ type: String(m.getType()), label: String(m.getLabel().getString()), x: Number(m.getX()), z: Number(m.getZ()) }))
  return out
}
function apMarkerText(list) {
  return list.length ? list.map(m => m.type.replace('antiqueatlas:', '') + ' "' + m.label + '" at ' + m.x + ', ' + m.z).join('; ') : 'none'
}
function apChunks(mc, id, dim) {
  return Number($ApAtlas.tileData['getData(int,net.minecraft.world.level.Level)'](id, mc.level).getSeenChunksInWorld(dim).size())
}
// Reports the mouse at these GUI coordinates through the window's cursor callback, as a real mouse move does.
function apPoint(mc, x, y) {
  const win = mc.getWindow(), handle = win.getWindow()
  const callback = $ApGLFW.glfwSetCursorPosCallback(handle, null)
  $ApGLFW.glfwSetCursorPosCallback(handle, callback)
  callback.invoke(handle, x * win.getScreenWidth() / mc.screen.width, y * win.getScreenHeight() / mc.screen.height)
  AP.mouse = [x, y]
}
function apClick(mc) {
  mc.screen.mouseClicked(AP.mouse[0], AP.mouse[1], 0)
  mc.screen.mouseReleased(AP.mouse[0], AP.mouse[1], 0)
}
// Types as the keyboard does, a key press and then the character: lower-case letters and spaces only (see
// scene_50_nexus.js for why the codes are worked out this way).
const AP_ALPHABET = 'abcdefghijklmnopqrstuvwxyz'
function apType(s, text) {
  for (let i = 0; i < text.length; i++) {
    let ch = text.substring(i, i + 1), letter = AP_ALPHABET.indexOf(ch)
    s.keyPressed(ch == ' ' ? 32 : 65 + letter, 0, 0)
    s.charTyped(ch == ' ' ? 32 : 97 + letter, 0)
  }
}
// Waits until cond holds or n ticks pass, without failing the scene: the check after it reports.
function apSoftUntil(label, cond, n) {
  let start = -1
  return hc.until(label, mc => {
    if (start < 0) start = HC.t
    if (cond(mc) || HC.t - start >= n) { start = -1; return true }
    return false
  }, n + 20)
}
// Right-clicks the cartography table, as the window does for a click on its east face.
function apUseTable(mc) {
  mc.gameMode.useItemOn(mc.player, $HcHand.MAIN_HAND, new $ApHit($ApVec3.atCenterOf(AP.table), $ApDirection.EAST, AP.table, false))
}
// Closes the open menu screen as Escape does, telling the server (scripts can't see LocalPlayer.closeContainer).
function apCloseMenu(mc) { if (mc.screen != null) mc.screen.onClose() }
function apBlock(mc, pos) { return String($HcReg.BLOCK.getKey(mc.level.getBlockState(pos).getBlock())) }
function apXyz(pos) { return pos.getX() + ' ' + pos.getY() + ' ' + pos.getZ() }

hcScene('atlasplay', 'world', [
  hc.require('atlasplay_atlas', mc => {
    const i = apFind(mc, s => apIsAtlas(s, null))
    return { ok: i >= 0 && i < 9, detail: 'an atlas in hotbar slot ' + i }
  }),
  hc.run('hold it', mc => {
    AP.slot = apFind(mc, s => apIsAtlas(s, null))
    mc.player.getInventory().selected = AP.slot
    AP.id = apNumber(mc.player.getInventory().getItem(AP.slot))
    AP.home = [Math.floor(mc.player.getX()) + 0.5, Math.floor(mc.player.getY()), Math.floor(mc.player.getZ()) + 0.5]
  }),
  hc.wait(5),

  // A marker by hand.
  hc.run('open the atlas', mc => hcUse(mc)),
  hc.until('the atlas screen', mc => apGui(mc) != null, 60),
  hc.wait(20),
  hc.run('point at the add-marker bookmark', mc => apPoint(mc, mc.screen.getGuiX() + 310, mc.screen.getGuiY() + 23)),
  hc.wait(2),
  hc.run('click it', mc => apClick(mc)),
  hc.wait(2),
  hc.run('point at the map, north-east of the player', mc => apPoint(mc, mc.screen.width / 2 + 24, mc.screen.height / 2 - 24)),
  hc.wait(2),
  hc.run('click the map', mc => apClick(mc)),
  hc.wait(5),
  hc.run('point at the label field', mc => apPoint(mc, mc.screen.width / 2, mc.screen.height / 2 - 71)),
  hc.wait(2),
  hc.run('click it', mc => apClick(mc)),
  hc.run('type a label', mc => apType(mc.screen, 'old oak')),
  hc.shot('marker-dialog', 'a marker placed by clicking the map, its label typed'),
  hc.run('point at Done', mc => apPoint(mc, mc.screen.width / 2 - 52, mc.screen.height / 2 + 50)),
  hc.wait(2),
  hc.run('click it', mc => apClick(mc)),
  apSoftUntil('the marker back from the server', mc => apMarkers(mc, AP.id).some(m => m.label == 'old oak'), 100),
  hc.check('atlas_marker_by_hand', mc => {
    const list = apMarkers(mc, AP.id)
    return { ok: list.some(m => m.label == 'old oak'),
      detail: 'Atlas #' + AP.id + ' markers: ' + apMarkerText(list) + '; screen ' + hcScreen(mc) }
  }),
  hc.wait(10),
  hc.shot('marker-placed', 'the marker on the map'),

  // The export bookmark.
  hc.run('point at the export bookmark', mc => apPoint(mc, mc.screen.getGuiX() + 310, mc.screen.getGuiY() + 84)),
  hc.wait(2),
  hc.run('click it', mc => { apClick(mc); hcLog('atlas export clicked') }),
  hc.wait(20),
  apSoftUntil('the export to finish', mc => !$ApExport.isExporting, 1200),
  hc.check('atlas_export_ends', mc => ({ ok: !$ApExport.isExporting,
    detail: $ApExport.isExporting ? 'still exporting after a minute' : 'the export finished (run-client.sh checks the file)' })),
  hc.close(),
  hc.wait(10),

  // A cartography table.
  hc.command('give @s minecraft:map'),
  hc.until('the empty map', mc => apFind(mc, s => hcItemId(s) == 'minecraft:map') >= 0, 100),
  hc.run('hold it', mc => hcHold(mc, 'minecraft:map')),
  hc.wait(5),
  hc.run('use it', mc => hcUse(mc)),
  hc.until('a filled map', mc => apFind(mc, s => hcItemId(s) == 'minecraft:filled_map') >= 0, 100),
  hc.wait(20),
  hc.run('give a copy with a treasure X on it', mc => {
    const map = apStack(mc, s => hcItemId(s) == 'minecraft:filled_map')
    const data = $ApMapItem['getSavedData(net.minecraft.world.item.ItemStack,net.minecraft.world.level.Level)'](map, mc.level)
    const cx = data != null ? Number(data.centerX) : Math.floor(mc.player.getX())
    const cz = data != null ? Number(data.centerZ) : Math.floor(mc.player.getZ())
    AP.x = [cx + 24, cz - 16]
    hcCommand(mc, 'give @s minecraft:filled_map[minecraft:map_id=' + map.get($ApComponents.MAP_ID).id() +
      ',minecraft:map_decorations={hardcoded_test:{type:"minecraft:red_x",x:' + AP.x[0] + '.0d,z:' + AP.x[1] + '.0d,rotation:180.0f}}]')
  }),
  hc.until('the marked map', mc => apFind(mc, s => hcItemId(s) == 'minecraft:filled_map' && s.has($ApComponents.MAP_DECORATIONS)) >= 0, 100),
  hc.wait(10),
  hc.run('place a cartography table', mc => {
    AP.table = mc.player.blockPosition().offset(-2, 1, 0)
    hcCommand(mc, 'setblock ' + apXyz(AP.table) + ' minecraft:cartography_table')
  }),
  hc.until('the table on the client', mc => apBlock(mc, AP.table) == 'minecraft:cartography_table', 200),
  hc.run('empty hand', mc => {
    const free = apFind(mc, s => s.isEmpty())
    if (free >= 0 && free < 9) mc.player.getInventory().selected = free
  }),
  hc.wait(5),
  hc.run('right-click it', mc => { AP.clicks = 1; AP.clickAt = HC.t; apUseTable(mc) }),
  hc.until('the table open', mc => {
    if (hcClass(mc.player.containerMenu).indexOf('CartographyTableMenu') >= 0) return true
    if (HC.t - AP.clickAt >= 20 && AP.clicks < 5) { AP.clicks++; AP.clickAt = HC.t; apUseTable(mc) }
    return false
  }, 120),
  hc.wait(10),
  hc.run('shift-click the marked map in', mc => {
    const i = apFind(mc, s => hcItemId(s) == 'minecraft:filled_map' && s.has($ApComponents.MAP_DECORATIONS))
    apClickSlot(mc, i < 9 ? 30 + i : i - 6, 0, $ApClickType.QUICK_MOVE)
  }),
  hc.wait(5),
  hc.run('shift-click Atlas #1 in', mc => {
    const i = apFind(mc, s => apIsAtlas(s, AP.id))
    apClickSlot(mc, i < 9 ? 30 + i : i - 6, 0, $ApClickType.QUICK_MOVE)
  }),
  apSoftUntil('an atlas in the result slot', mc => apIsAtlas(mc.player.containerMenu.getSlot(2).getItem(), null), 60),
  hc.shot('cartography', 'Atlas #1 and a treasure map in a cartography table'),
  hc.check('atlas_cartography_result', mc => {
    const m = mc.player.containerMenu, name = s => s.isEmpty() ? 'empty' : hcItemId(s) + (apIsAtlas(s, null) ? ' #' + apNumber(s) : '')
    const result = m.getSlot(2).getItem()
    return { ok: apIsAtlas(m.getSlot(1).getItem(), AP.id) && apIsAtlas(result, AP.id),
      detail: 'map slot ' + name(m.getSlot(0).getItem()) + ', second slot ' + name(m.getSlot(1).getItem()) + ', result ' + name(result) +
        '; the table opened on right-click ' + AP.clicks + (AP.clicks == 1 ? '' : ' (earlier ones did nothing)') }
  }),
  hc.run('shift-click the result out', mc => apClickSlot(mc, 2, 0, $ApClickType.QUICK_MOVE)),
  apSoftUntil('the treasure marker', mc => apMarkers(mc, AP.id).some(m => m.type == 'antiqueatlas:red_x_small'), 100),
  hc.check('atlas_cartography_marker', mc => {
    const list = apMarkers(mc, AP.id)
    const onX = list.some(m => m.type == 'antiqueatlas:red_x_small' && Math.abs(m.x - AP.x[0]) <= 2 && Math.abs(m.z - AP.x[1]) <= 2)
    const back = apFind(mc, s => apIsAtlas(s, AP.id)) >= 0
    return { ok: onX && back, detail: 'X at ' + AP.x.join(', ') + '; Atlas #' + AP.id + ' markers: ' + apMarkerText(list) +
      '; the atlas back in the inventory: ' + back }
  }),
  hc.run('close the table', mc => apCloseMenu(mc)),
  hc.wait(5),
  hc.run('take the table away, and the map', mc => {
    hcCommand(mc, 'setblock ' + apXyz(AP.table) + ' minecraft:air')
    hcCommand(mc, 'clear @s minecraft:filled_map')
  }),
  hc.wait(10),

  // Combining.
  hc.command('give @s antiqueatlas:empty_antique_atlas'),
  hc.until('the empty atlas', mc => apFind(mc, s => hcItemId(s) == 'antiqueatlas:empty_antique_atlas') >= 0, 100),
  hc.run('hold it', mc => hcHold(mc, 'antiqueatlas:empty_antique_atlas')),
  hc.wait(5),
  hc.run('use it', mc => hcUse(mc)),
  hc.until('a second atlas', mc => apFind(mc, s => apIsAtlas(s, null) && apNumber(s) != AP.id) >= 0, 100),
  hc.run('mark it', mc => {
    AP.id2 = apNumber(apStack(mc, s => apIsAtlas(s, null) && apNumber(s) != AP.id))
    new $ApMarkerApi().putMarker(mc.level, true, AP.id2, 'antiqueatlas:bed', $ApText.literal('second atlas'),
      Math.floor(mc.player.getX()) - 30, Math.floor(mc.player.getZ()) + 30)
  }),
  apSoftUntil('its marker back', mc => apMarkers(mc, AP.id2).some(m => m.label == 'second atlas'), 100),
  hc.run('open the inventory', mc => { AP.tiles1 = apChunks(mc, AP.id, $ApLevel.OVERWORLD); mc.setScreen(new $ApInventoryScreen(mc.player)) }),
  hc.wait(5),
  hc.run('put both atlases in the crafting grid', mc => {
    const menuSlot = i => i < 9 ? 36 + i : i
    const a = apFind(mc, s => apIsAtlas(s, AP.id)), b = apFind(mc, s => apIsAtlas(s, AP.id2))
    apClickSlot(mc, menuSlot(a), 0, $ApClickType.PICKUP); apClickSlot(mc, 1, 0, $ApClickType.PICKUP)
    apClickSlot(mc, menuSlot(b), 0, $ApClickType.PICKUP); apClickSlot(mc, 2, 0, $ApClickType.PICKUP)
  }),
  apSoftUntil('a result', mc => apIsAtlas(mc.player.inventoryMenu.getSlot(0).getItem(), null), 40),
  hc.shot('combine', 'Atlas #1 and #2 in the crafting grid'),
  hc.run('shift-click the result out', mc => apClickSlot(mc, 0, 0, $ApClickType.QUICK_MOVE)),
  apSoftUntil('the combined atlas', mc => apFind(mc, s => apIsAtlas(s, null) && apNumber(s) != AP.id && apNumber(s) != AP.id2 &&
    !(AP_SOURCES != null && s.has(AP_SOURCES))) >= 0, 100),
  hc.run('close the inventory; put the atlas where #1 was and hold it', mc => {
    apCloseMenu(mc)
    const i = apFind(mc, s => apIsAtlas(s, null) && apNumber(s) != AP.id && apNumber(s) != AP.id2)
    if (i < 0) return
    AP.combined = apNumber(mc.player.getInventory().getItem(i))
    if (i != AP.slot) apClickSlot(mc, i < 9 ? 36 + i : i, AP.slot, $ApClickType.SWAP)
    mc.player.getInventory().selected = AP.slot
  }),
  apSoftUntil('its markers on this client', mc => AP.combined > 0 && apMarkers(mc, AP.combined).length >= 3, 200),
  hc.check('atlas_combine_by_hand', mc => {
    const list = AP.combined > 0 ? apMarkers(mc, AP.combined) : [], labels = list.map(m => m.label)
    const chunks = AP.combined > 0 ? apChunks(mc, AP.combined, $ApLevel.OVERWORLD) : 0
    const left = [AP.id, AP.id2].filter(id => apFind(mc, s => apIsAtlas(s, id)) >= 0)
    const ok = AP.combined > 0 && list.length == 3 && labels.indexOf('old oak') >= 0 && labels.indexOf('second atlas') >= 0 &&
      list.some(m => m.type == 'antiqueatlas:red_x_small') && chunks >= AP.tiles1 && left.length == 0 &&
      AP.combined == AP.id2 + 1
    return { ok: ok, detail: 'Atlas #' + AP.id + ' + #' + AP.id2 + ' gave ' + (AP.combined > 0 ? 'Atlas #' + AP.combined : 'no new atlas') +
      ': markers ' + apMarkerText(list) + '; ' + chunks + ' chunks (#' + AP.id + ' had ' + AP.tiles1 + ')' +
      (left.length ? '; still in the inventory: #' + left.join(', #') : '') +
      (AP.combined == 0 || AP.combined == AP.id2 + 1 ? '' : '; not the next number, #' + (AP.id2 + 1) + ' (a merge into a copy of the result used one)') }
  }),

  // The Nether, with the combined atlas (or, if combining failed, whichever atlas is left).
  hc.run('hold an atlas', mc => {
    const i = apFind(mc, s => apIsAtlas(s, AP.combined > 0 ? AP.combined : null))
    AP.nether = i < 0 ? 0 : apNumber(mc.player.getInventory().getItem(i))
    if (i >= 0 && i < 9) mc.player.getInventory().selected = i
  }),
  hc.command('gamemode creative'),
  hc.command('execute in minecraft:the_nether run tp @s 0.5 80 0.5'),
  hc.until('in the Nether', mc => apDimension(mc).indexOf('the_nether') >= 0, 600),
  apSoftUntil('Nether chunks on the map', mc => AP.nether > 0 && apChunks(mc, AP.nether, $ApLevel.NETHER) > 0, 600),
  hc.check('atlas_nether_map', mc => {
    const n = AP.nether > 0 ? apChunks(mc, AP.nether, $ApLevel.NETHER) : 0
    return { ok: n > 0, detail: 'Atlas #' + AP.nether + ': ' + n + ' Nether chunks, ' +
      (AP.nether > 0 ? apChunks(mc, AP.nether, $ApLevel.OVERWORLD) : 0) + ' overworld chunks' }
  }),
  hc.wait(40),
  hc.run('open the atlas', mc => hcUse(mc)),
  apSoftUntil('the atlas screen', mc => apGui(mc) != null, 60),
  hc.wait(40),
  hc.shot('nether', 'the combined atlas in the Nether'),
  hc.close(),
  hc.run('back to where the scene began', mc => hcCommand(mc, 'execute in minecraft:overworld run tp @s ' + AP.home.join(' '))),
  hc.until('in the overworld', mc => apDimension(mc).indexOf('overworld') >= 0, 600),
  hc.command('gamemode survival'),
  hc.wait(40)
])
