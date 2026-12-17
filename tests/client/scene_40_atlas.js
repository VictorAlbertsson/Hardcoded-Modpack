// Test client only. The kit's empty Antique Atlas: the first use makes it Atlas #1, the second opens the map (which
// crashed every client in the first 2.0.0 build). A screenshot at the default zoom, a check of the screen, then the mouse
// wheel: up zooms in, down zooms out (the ported atlas read sideways scrolling as the wheel, so the wheel did nothing).
const ATLAS_ZOOM = { start: 0 }
function atlasScale(mc) { return Number(mc.screen.getMapScale()) }
function atlasWheel(mc, amount) { mc.screen.mouseScrolled(mc.screen.width / 2, mc.screen.height / 2, 0, amount) }
hcScene('atlas', 'world', [
  hc.require('atlas_in_inventory', mc => { let slot = hcHold(mc, 'antiqueatlas:empty_antique_atlas'); return { ok: slot >= 0, detail: 'empty atlas in slot ' + slot } }),
  hc.wait(10),
  hc.run('use the empty atlas', mc => hcUse(mc)),
  hc.until('Atlas #1 in hand', mc => hcItemId(mc.player.getMainHandItem()) == 'antiqueatlas:antique_atlas', 60),
  hc.wait(40),
  hc.run('open the atlas', mc => hcUse(mc)),
  hc.until('the atlas screen', mc => hcScreen(mc).indexOf('GuiAtlas') >= 0, 60),
  hc.wait(40),
  hc.shot('map', 'the atlas around spawn'),
  hc.check('atlas_opens', mc => ({ ok: hcScreen(mc).indexOf('GuiAtlas') >= 0, detail: 'screen ' + hcScreen(mc) })),
  hc.run('scroll the wheel up over the map', mc => { ATLAS_ZOOM.start = atlasScale(mc); atlasWheel(mc, 1) }),
  hc.wait(10),
  hc.shot('zoomed-in', 'after one notch of the wheel up'),
  hc.check('atlas_wheel_zooms_in', mc => ({ ok: atlasScale(mc) == ATLAS_ZOOM.start * 2,
    detail: 'scale ' + ATLAS_ZOOM.start + ' -> ' + atlasScale(mc) + ' (want ' + ATLAS_ZOOM.start * 2 + ')' })),
  hc.run('scroll the wheel down twice', mc => { atlasWheel(mc, -1); atlasWheel(mc, -1) }),
  hc.wait(10),
  hc.shot('zoomed-out', 'after two notches of the wheel down'),
  hc.check('atlas_wheel_zooms_out', mc => ({ ok: atlasScale(mc) == ATLAS_ZOOM.start / 2,
    detail: 'scale ' + atlasScale(mc) + ' (want ' + ATLAS_ZOOM.start / 2 + ')' })),
  hc.close(),
  hc.wait(10)
])
