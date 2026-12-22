// Test client only. Toggle Sprint, and that the utility mods are loaded (Mouse Tweaks, Default Options, Clumps).
// Toggle Sprint: one tap of the sprint key locks sprinting, so the player keeps sprinting while walking forward, also
// after stopping and starting again. It sets sprinting on the client every tick; the server takes the client's word
// for it, so the check that matters is that sprinting still stops at low hunger (vanilla stops it at 6 or less): the
// player only walks (speed measured) and the server says so. The client keeps the sprint FOV then (cosmetic; printed,
// not checked). Each state is awaited on the server, which can lag behind the client late in a full run. Keys are
// held through their KeyMappings (setDown), never the real keyboard. The player runs south along a cleared runway (3
// wide, 46 long) and goes back to where it started; peaceful refills hunger, so the hunger part runs on easy for a
// moment.
const SP = { start: null, locked: null, again: null, stopped: null, hungry: null, mark: null, speed: {}, fov: {} }
function spServerPlayer(mc) { return mc.getSingleplayerServer().getPlayerList().getPlayers().get(0) }
function spState(mc) {
  let sp = spServerPlayer(mc)
  return { client: !!mc.player.isSprinting(), server: !!sp.isSprinting(),
    food: Number(sp.getFoodData().getFoodLevel()) }
}
function spLine(s) {
  return s == null ? 'not read' : 'client ' + s.client + ', server ' + s.server + ' (food ' + s.food + ')'
}
// Speed over the ticks since spMark, in blocks per tick on the ground: walking is about 0.216, sprinting 0.281.
function spMark(mc) { SP.mark = { x: mc.player.getX(), z: mc.player.getZ(), t: Number(mc.player.tickCount) } }
function spMeasure(mc, key) {
  let dx = mc.player.getX() - SP.mark.x, dz = mc.player.getZ() - SP.mark.z
  let dt = Number(mc.player.tickCount) - SP.mark.t
  SP.speed[key] = dt > 0 ? Math.sqrt(dx * dx + dz * dz) / dt : -1
  SP.fov[key] = Number(mc.player.getFieldOfViewModifier())
}
function spFig(key) {
  let n = (v, d) => v == null ? '-' : v.toFixed(d)
  return key + ' ' + n(SP.speed[key], 3) + ' b/t, FOV x' + n(SP.fov[key], 3)
}
function spFood(mc, n) { mc.getSingleplayerServer().execute(() => spServerPlayer(mc).getFoodData().setFoodLevel(n)) }
function spTap(label) {
  return [hc.run('press sprint (' + label + ')', mc => mc.options.keySprint.setDown(true)), hc.wait(3),
    hc.run('release sprint (' + label + ')', mc => mc.options.keySprint.setDown(false))]
}

hcScene('sprint', 'world', [
  hc.check('utility_mods_loaded', mc => {
    let ids = ['mousetweaks', 'defaultoptions', 'togglesprint', 'clumps', 'balm']
    let missing = ids.filter(id => !Platform.isLoaded(id))
    return { ok: missing.length == 0, detail: 'loaded: ' + ids.filter(id => missing.indexOf(id) < 0).join(', ') +
      '; missing: ' + (missing.join(', ') || 'none') }
  }),
  hc.run('note where the player is', mc => { SP.start = mc.player.blockPosition() }),
  hc.run('empty hand', mc => { mc.player.getInventory().selected = 8 }),
  hc.command('tp @s ~ ~ ~ 0 0'),
  hc.command('fill ~-1 ~-1 ~ ~1 ~-1 ~45 minecraft:stone'),
  hc.command('fill ~-1 ~ ~ ~1 ~3 ~45 minecraft:air'),
  hc.wait(10),
  hc.run('hold forward', mc => mc.options.keyUp.setDown(true))
].concat(spTap('lock'), [
  hc.until('sprinting on the server', mc => !!spServerPlayer(mc).isSprinting(), 100),
  hc.wait(5),
  hc.run('read: locked', mc => { SP.locked = spState(mc) }),
  hc.run('mark', mc => spMark(mc)), hc.wait(10), hc.run('measure: sprinting', mc => spMeasure(mc, 'sprinting')),
  hc.run('let go of forward', mc => mc.options.keyUp.setDown(false)),
  hc.until('not sprinting on the server', mc => !spServerPlayer(mc).isSprinting(), 100),
  hc.wait(5),
  hc.run('read: stopped', mc => { SP.stopped = spState(mc) }),
  hc.run('hold forward again', mc => mc.options.keyUp.setDown(true)),
  hc.until('sprinting on the server again', mc => !!spServerPlayer(mc).isSprinting(), 100),
  hc.wait(5),
  hc.run('read: walking again', mc => { SP.again = spState(mc) }),
  hc.command('difficulty easy'),
  hc.run('hunger to 4', mc => spFood(mc, 4)),
  hc.until('hungry on the server', mc => Number(spServerPlayer(mc).getFoodData().getFoodLevel()) <= 6, 100),
  hc.wait(15),
  hc.run('read: hungry', mc => { SP.hungry = spState(mc) }),
  hc.run('mark', mc => spMark(mc)), hc.wait(10), hc.run('measure: hungry', mc => spMeasure(mc, 'hungry')),
  hc.run('let go of forward', mc => mc.options.keyUp.setDown(false)),
  hc.run('hunger back', mc => spFood(mc, 20)),
  hc.command('difficulty peaceful')
], spTap('unlock'), [
  hc.wait(5),
  hc.run('hold forward, unlocked', mc => mc.options.keyUp.setDown(true)), hc.wait(15),
  hc.run('mark', mc => spMark(mc)), hc.wait(10), hc.run('measure: walking', mc => spMeasure(mc, 'walking')),
  hc.run('let go of forward', mc => mc.options.keyUp.setDown(false)),
  hc.run('back to the start', mc => {
    hcCommand(mc, 'tp @s ' + SP.start.getX() + ' ' + SP.start.getY() + ' ' + SP.start.getZ() + ' 0 10')
  }),
  hc.check('toggle_sprint', mc => ({
    ok: SP.locked != null && SP.locked.client && SP.locked.server && !SP.stopped.server && SP.again.client &&
      SP.again.server && !SP.hungry.server && SP.speed.hungry > 0 && SP.speed.hungry < 0.25,
    detail: 'after one tap, walking: ' + spLine(SP.locked) + '; stopped: ' + spLine(SP.stopped) +
      '; walking again: ' + spLine(SP.again) + '; hungry: ' + spLine(SP.hungry) + '; ' +
      ['sprinting', 'hungry', 'walking'].map(spFig).join(', ')
  }))
]))
