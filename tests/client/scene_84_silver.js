// Test client only. Silver ore looks alike in every rock: Ice and Fire's stone and deepslate silver ores wear
// Spelunkery's silver pattern (kubejs/assets/iceandfire/textures/block/). The pattern is the pixels Spelunkery's
// granite silver ore colours silver (bluish or near-white; the same 74 pixels on every rock). The check rebuilds both
// textures from Spelunkery's granite silver ore and vanilla's stone and deepslate, as the game resolves them, and
// compares every pixel with the texture the game uses for Ice and Fire's ores: an Ice and Fire update that renames
// them, or a pack that overrides them, shows here. Then a row of ores for the screenshot, left to right: Ice and
// Fire's stone silver, Spelunkery's granite and tuff silver, Ice and Fire's deepslate silver, vanilla iron and
// deepslate iron. The row is built south of the player and cleared afterwards.
// Names carry an Sv prefix: KubeJS startup scripts share one scope.
const $SvNative = Java.loadClass('com.mojang.blaze3d.platform.NativeImage')
const SV_ROW = ['iceandfire:silver_ore', 'spelunkery:granite_silver_ore', 'spelunkery:tuff_silver_ore',
  'iceandfire:deepslate_silver_ore', 'minecraft:iron_ore', 'minecraft:deepslate_iron_ore']
function svImage(mc, id) {
  const res = mc.getResourceManager().getResource($HcRL.parse(id))
  if (!res.isPresent()) throw new Error('no resource ' + id)
  const r = res.get(), input = r.open()
  // read() is overloaded; Rhino needs the signature spelled out.
  try { return { img: $SvNative['read(java.io.InputStream)'](input), pack: String(r.sourcePackId()) } }
  finally { input.close() }
}
// NativeImage pixels are ABGR.
function svSilver(p) {
  const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255
  return b - r >= 12 || (r + g + b) / 3 >= 205
}
function svCompare(mc, target, base) {
  const t = svImage(mc, 'iceandfire:textures/block/' + target + '.png')
  const pat = svImage(mc, 'spelunkery:textures/block/granite_silver_ore.png')
  const b = svImage(mc, 'minecraft:textures/block/' + base + '.png')
  let bad = 0, silver = 0
  try {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let p = pat.img.getPixelRGBA(x, y), isSilver = svSilver(p)
      if (isSilver) silver++
      if (t.img.getPixelRGBA(x, y) != (isSilver ? p : b.img.getPixelRGBA(x, y))) bad++
    }
  } finally { t.img.close(); pat.img.close(); b.img.close() }
  return { ok: bad == 0 && silver > 0,
    line: target + ' (from ' + t.pack + '): ' + bad + ' of 256 pixels differ, ' + silver + ' silver' }
}

hcScene('silver', 'world', [
  hc.check('silver_ore_textures', mc => {
    const a = svCompare(mc, 'silver_ore', 'stone'), b = svCompare(mc, 'deepslate_silver_ore', 'deepslate')
    return { ok: a.ok && b.ok, detail: a.line + '; ' + b.line }
  }),
  hc.command('time set 6000'),
  hc.command('weather clear'),
  hc.command('tp @s ~ ~ ~ 0 0'),
  hc.command('fill ~-4 ~ ~1 ~4 ~3 ~8 minecraft:air'),
  // Facing south, east (+x) is on the left. Six blocks away, at eye level, the row fills the middle of the view.
].concat(SV_ROW.map((id, i) => hc.command('setblock ~' + (3 - i) + ' ~1 ~6 ' + id)), [
  hc.wait(20),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.wait(2),
  hc.shot('ores', 'left to right: Ice and Fire stone silver, Spelunkery granite and tuff silver, ' +
    'Ice and Fire deepslate silver, vanilla iron, vanilla deepslate iron'),
  hc.command('fill ~-4 ~ ~1 ~4 ~3 ~8 minecraft:air')
]))
