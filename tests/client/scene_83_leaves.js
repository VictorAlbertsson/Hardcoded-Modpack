// Test client only. Falling Leaves Plus: leaf blocks drop leaf particles (with acorns, cones and twigs by tree type).
// It has no Serene Seasons support, so leaves fall all year. Two layers of oak leaves (17x17, air between) go up over
// the player in clear weather, and the mod's particles (classes named ...FallingLeavesParticle) are counted in late
// spring and in mid autumn (other particles are listed by class, for the record). Vanilla 1.21.1 oak leaves drop
// nothing in clear weather, so the leaves counted are all the mod's.
// Then No Man's Land's leaves, one kind at a time under the same canopy: the pack's settings files
// (kubejs/assets/nomansland/fallingleavesplus/leaves/) give the untinted ones a fixed colour, as without them Plus
// falls back to the default foliage green; pale cherry drops only No Man's Land's own petals (its FallingParticle;
// natural pale cherry trees near spawn add a few). Only particles younger than the wait count (Particle.toString():
// "Class, Pos (...), RGBA (r,g,b,a), Age n"). Plus reads a tint_color array as [r, g, b, a].
// Season and weather go back after.
const $LfSeasons = Java.loadClass('sereneseasons.api.season.SeasonHelper')
const LF = { seasonWas: null, spring: null, autumn: null, nml: {} }
const LF_WAIT = 120
// Block, expected tint (r,g,b as in the settings file; null: the block's own colour handler), screenshot.
const LF_NML = [
  ['red_maple_leaves', [0.812, 0.353, 0.314]], ['autumnal_oak_leaves', [0.875, 0.541, 0.290]],
  ['pear_fruit_leaves', [0.875, 0.541, 0.290]], ['yellow_birch_leaves', [1.0, 0.839, 0.353]],
  ['pine_leaves', [0.580, 0.612, 0.357]], ['frosted_leaves', [0.847, 0.941, 0.941]], ['apple_fruit_leaves', null],
  ['maple_leaves', null], ['walnut_leaves', null], ['willow_leaves', null], ['pale_cherry_leaves', 'petals']
]
const LF_GREEN = [72 / 255, 181 / 255, 24 / 255]  // FoliageColor.getDefaultColor(), 48b518
function lfSeason(mc) { return String($LfSeasons.getSeasonState(mc.level).getSubSeason()) }
// Particle.toString() starts with the class's simple name.
function lfCount(mc) {
  let leaves = 0, others = {}
  mc.particleEngine.iterateParticles(p => {
    let name = String(p).split(',')[0]
    if (/FallingLeavesParticle$/.test(name)) leaves++
    else others[name] = (others[name] || 0) + 1
  })
  let top = Object.keys(others).sort((a, b) => others[b] - others[a]).slice(0, 4).map(k => k + ' ' + others[k])
  return { leaves: leaves, others: top.join(', ') || 'none' }
}
function lfLine(c) { return c == null ? 'not counted' : c.leaves + ' leaves (others: ' + c.others + ')' }
function lfNear(a, b) { return [0, 1, 2].every(i => Math.abs(a[i] - b[i]) < 0.01) }
// Fresh particles under the current canopy (its 17x17 footprint, so natural trees nearby don't count): Plus's, by
// colour, and No Man's Land's petals.
function lfFresh(mc) {
  let r = { leaves: 0, green: 0, white: 0, colours: {}, petals: 0 }, px = mc.player.getX(), pz = mc.player.getZ()
  mc.particleEngine.iterateParticles(p => {
    let s = String(p), name = s.split(',')[0], m = s.match(/RGBA \(([^,]+),([^,]+),([^,]+),[^)]+\), Age (\d+)/)
    let at = s.match(/Pos \(([^,]+),([^,]+),([^)]+)\)/)
    if (!m || !at || Number(m[4]) >= LF_WAIT - 5) return
    if (Math.abs(Number(at[1]) - px) > 8.5 || Math.abs(Number(at[3]) - pz) > 8.5) return
    let rgb = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (name == 'FallingParticle') { r.petals++; return }
    if (!/FallingLeavesParticle$/.test(name)) return
    r.leaves++
    if (lfNear(rgb, LF_GREEN)) r.green++
    else if (lfNear(rgb, [1, 1, 1])) r.white++
    let key = rgb.map(v => v.toFixed(3)).join('/')
    r.colours[key] = (r.colours[key] || 0) + 1
  })
  return r
}
function lfNmlOk(kind, expect, r) {
  if (r == null) return false
  // A stray leaf blown in from a natural tree is allowed.
  if (expect == 'petals') return r.leaves <= 2 && r.petals >= 50
  if (r.leaves < 5 || r.green > 0) return false
  return expect == null || Object.keys(r.colours).some(k => lfNear(k.split('/').map(Number), expect))
}
function lfNmlLine(kind, r) {
  if (r == null) return kind + ': not counted'
  let top = Object.keys(r.colours).sort((a, b) => r.colours[b] - r.colours[a]).slice(0, 2)
    .map(k => k + ' x' + r.colours[k])
  return kind + ': ' + r.leaves + ' leaves (' + r.green + ' default green, ' + r.white + ' untinted debris' +
    (top.length ? '; ' + top.join(', ') : '') + ')' + (r.petals ? ', ' + r.petals + ' NML petals' : '')
}
let lfNmlSteps = []
LF_NML.forEach(([kind]) => {
  lfNmlSteps.push(
    hc.command('fill ~-8 ~4 ~-8 ~8 ~4 ~8 nomansland:' + kind + '[persistent=true]'),
    hc.command('fill ~-8 ~6 ~-8 ~8 ~6 ~8 nomansland:' + kind + '[persistent=true]'),
    hc.wait(LF_WAIT),
    hc.run('count under ' + kind, mc => { LF.nml[kind] = lfFresh(mc) }),
    hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
    hc.shot('nml-' + kind.replace(/_leaves$/, '').replace(/_/g, '-'),
      'mid autumn under No Man\'s Land ' + kind))
})

hcScene('leaves', 'world', [
  hc.run('note the season', mc => { LF.seasonWas = lfSeason(mc) }),
  hc.run('empty hand', mc => { mc.player.getInventory().selected = 8 }),
  hc.command('weather clear'),
  hc.command('tp @s ~ ~ ~ ~ 0'),
  hc.command('fill ~-8 ~ ~-8 ~8 ~3 ~8 minecraft:air'),
  hc.command('fill ~-8 ~4 ~-8 ~8 ~4 ~8 minecraft:oak_leaves[persistent=true]'),
  hc.command('fill ~-8 ~6 ~-8 ~8 ~6 ~8 minecraft:oak_leaves[persistent=true]'),
  hc.command('season set late_spring'),
  hc.until('late spring on the client', mc => lfSeason(mc) == 'LATE_SPRING', 400),
  hc.wait(300),
  hc.run('count in late spring', mc => { LF.spring = lfCount(mc) }),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('spring', 'late spring under two layers of oak leaves'),
  hc.command('season set mid_autumn'),
  hc.until('mid autumn on the client', mc => lfSeason(mc) == 'MID_AUTUMN', 400),
  hc.wait(300),
  hc.run('count in mid autumn', mc => { LF.autumn = lfCount(mc) }),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('autumn', 'mid autumn under the same leaves'),
  hc.check('leaves_fall', mc => ({
    ok: LF.spring != null && LF.autumn != null && LF.spring.leaves >= 30 && LF.autumn.leaves >= 30,
    detail: 'late spring: ' + lfLine(LF.spring) + '; mid autumn: ' + lfLine(LF.autumn) + ' (the season was ' +
      LF.seasonWas + ')'
  }))
].concat(lfNmlSteps, [
  hc.check('leaves_nml_colours', mc => ({
    ok: LF_NML.every(([kind, expect]) => lfNmlOk(kind, expect, LF.nml[kind])),
    detail: LF_NML.map(([kind, expect]) => (lfNmlOk(kind, expect, LF.nml[kind]) ? '' : 'WRONG ') +
      lfNmlLine(kind, LF.nml[kind])).join('; ')
  })),
  hc.command('fill ~-8 ~4 ~-8 ~8 ~6 ~8 minecraft:air'),
  hc.run('season back', mc => hcCommand(mc, 'season set ' + String(LF.seasonWas || 'LATE_SPRING').toLowerCase())),
  hc.until('the season back on the client', mc => LF.seasonWas == null || lfSeason(mc) == LF.seasonWas, 400),
  hc.command('tp @s ~ ~ ~ ~ 10')
]))
