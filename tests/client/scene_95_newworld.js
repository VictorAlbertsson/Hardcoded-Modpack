// Test client only. Leaving a world for another: the new world's atlas starts blank. Antique Atlas keeps maps and
// markers on the client in a cache by atlas ID, and IDs start again at 1 in every world; the NeoForge port never
// cleared that cache, so the last world's Atlas #1 (biomes and markers) showed in the next world's. Needs an atlas
// with a map (scene atlas makes Atlas #1; with scene atlasplay it is their combined atlas): puts a marker in it (as
// the atlas screen does, through the server), saves and quits to the title screen like the pause menu's button,
// creates a second world and checks the client holds nothing for that atlas number. Then back to the first world:
// the atlas must come back whole, map and markers, now that the client keeps no copy
// (the server sends an atlas again the first time a player holds it after joining). Runs last: it leaves the harness
// world, and opens it again.
const $HcAtlas = Java.loadClass('hunternif.mc.impl.atlas.AntiqueAtlas')
const $HcMarkerClient = Java.loadClass('hunternif.mc.impl.atlas.api.client.impl.MarkerApiImplClient')
const $HcComponent = Java.loadClass('net.minecraft.network.chat.Component')
const $HcTitleScreen = Java.loadClass('net.minecraft.client.gui.screens.TitleScreen')
const $HcMessageScreen = Java.loadClass('net.minecraft.client.gui.screens.GenericMessageScreen')
const $HcOverworld = Java.loadClass('net.minecraft.world.level.Level').OVERWORLD
const HC_NW = { stack: null, id: 0, tiles: 0, markers: 0, before: 0 }
// What the client holds for Atlas #1 in the overworld: explored chunks and markers. Looked up by the first world's
// Atlas #1 item (a copy, kept for the second world): given a bare 1, Rhino picks getData(ItemStack, Level) over
// getData(int, Level) and KubeJS fails to read 1 as an item, which crashes the client past the harness's catch.
// (Level.OVERWORLD, not level.dimension(): KubeJS gives levels a dimension property, which hides the method.)
function hcNwTiles(mc) { return $HcAtlas.tileData.getData(HC_NW.stack, mc.level).getSeenChunksInWorld($HcOverworld).size() }
function hcNwMarkers(mc) { return $HcAtlas.markersData.getMarkersData(HC_NW.stack, mc.level).getMarkersInWorld($HcOverworld).size() }
function hcNwInWorld(mc) {
  const scr = hcScreen(mc)
  return mc.player != null && mc.level != null && scr.indexOf('Loading') < 0 && scr.indexOf('Progress') < 0 && scr.indexOf('ReceivingLevel') < 0
}
// Save and quit to the title screen, as the pause menu's button does.
function hcNwQuit() {
  return [
    hc.run('save and quit to the title screen', mc => {
      mc.level.disconnect()
      mc.disconnect(new $HcMessageScreen($HcComponent.translatable('menu.savingLevel')))
      mc.setScreen(new $HcTitleScreen())
    }),
    hc.until('the title screen', mc => mc.level == null && hcScreen(mc) == 'net.minecraft.client.gui.screens.TitleScreen' &&
      mc.getOverlay() == null, 1200),
    hc.wait(20)
  ]
}
hcScene('newworld', 'world', [
  hc.require('newworld_atlas_has_map', mc => {
    const inv = mc.player.getInventory()
    for (let i = 0; i < inv.items.size() && HC_NW.stack == null; i++) {
      if (hcItemId(inv.items.get(i)) == 'antiqueatlas:antique_atlas') HC_NW.stack = inv.items.get(i).copy()
    }
    if (HC_NW.stack == null) return { ok: false, detail: 'no Antique Atlas in the inventory (the atlas scene makes Atlas #1)' }
    HC_NW.tiles = hcNwTiles(mc)
    HC_NW.id = Number(Java.loadClass('hunternif.mc.impl.atlas.item.AtlasItem').getAtlasID(HC_NW.stack))
    HC_NW.before = hcNwMarkers(mc)
    return { ok: HC_NW.tiles > 0, detail: 'Atlas #' + HC_NW.id + ' shows ' + HC_NW.tiles + ' chunks in the first world (the atlas scene makes it)' }
  }),
  hc.run('put a marker in the atlas', mc => new $HcMarkerClient().putMarker(mc.level, true, HC_NW.id,
    $HcRL.parse('antiqueatlas:bed'), $HcComponent.literal('First world'), mc.player.getBlockX(), mc.player.getBlockZ())),
  hc.until('the marker back from the server', mc => hcNwMarkers(mc) > HC_NW.before, 100),
  hc.run('note the markers', mc => { HC_NW.markers = hcNwMarkers(mc) }),
].concat(hcNwQuit()).concat([
  hc.run('create a second world', mc => hcCreateWorld(mc, 'harness-2')),
  hc.until('in the second world', mc => hcNwInWorld(mc), 3600),
  hc.wait(100),
  hc.check('newworld_atlas_blank', mc => {
    const tiles = hcNwTiles(mc), markers = hcNwMarkers(mc)
    return { ok: tiles == 0 && markers == 0, detail: 'Atlas #' + HC_NW.id + ' in the second world: ' + tiles + ' chunks and ' + markers +
      ' markers (the first world\'s had ' + HC_NW.tiles + ' and ' + HC_NW.markers + ')' }
  }),
  hc.shot('second-world', 'the second world after joining')
]).concat(hcNwQuit()).concat([
  hc.run('open the first world again', mc => mc.createWorldOpenFlows().openWorld('harness', () => hcLog('opening the first world failed'))),
  hc.until('back in the first world', mc => hcNwInWorld(mc), 3600),
  hc.wait(100),
  hc.check('newworld_atlas_back', mc => {
    const tiles = hcNwTiles(mc), markers = hcNwMarkers(mc)
    return { ok: tiles >= HC_NW.tiles && markers == HC_NW.markers, detail: 'Atlas #' + HC_NW.id + ' back in the first world: ' + tiles +
      ' chunks and ' + markers + ' markers (had ' + HC_NW.tiles + ' and ' + HC_NW.markers + ' when it left)' }
  }),
  hc.run('hold Atlas #1', mc => hcHold(mc, 'antiqueatlas:antique_atlas')),
  hc.wait(10),
  hc.run('open the atlas', mc => hcUse(mc)),
  hc.until('the atlas screen', mc => hcScreen(mc).indexOf('GuiAtlas') >= 0, 60),
  hc.wait(40),
  hc.shot('map-again', 'Atlas #1 back in the first world, with its marker'),
  hc.close(),
  hc.wait(10)
]))
