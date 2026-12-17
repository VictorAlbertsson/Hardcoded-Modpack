// Test client only. The other books, as two scenes: the Akashic Tome from the kit, opened by using it (its book
// list), and Hex Casting's guide, opened straight to its landing page.
hcScene('tome', 'world', [
  hc.require('tome_in_inventory', mc => { let slot = hcHold(mc, 'akashictome:tome'); return { ok: slot >= 0, detail: 'Tome in slot ' + slot } }),
  hc.wait(10),
  hc.run('use the Tome', mc => hcUse(mc)),
  hc.until('the Tome screen', mc => mc.screen != null, 60),
  hc.shot('screen', 'the Akashic Tome\'s screen'),
  hc.check('tome_screen', mc => ({ ok: hcScreen(mc).toLowerCase().indexOf('akashic') >= 0, detail: 'screen ' + hcScreen(mc) })),
  hc.close(),
  hc.wait(10)
])
hcScene('hexbook', 'world', [
  hc.run('open the Hex book', mc => $HcPatchouli.get().openBookGUI($HcRL.parse('hexcasting:thehexbook'))),
  hc.until('the Hex book screen', mc => hcScreen(mc).indexOf('patchouli') >= 0, 60),
  hc.shot('landing', 'Hex Casting\'s guide'),
  hc.close(),
  hc.wait(10)
])
