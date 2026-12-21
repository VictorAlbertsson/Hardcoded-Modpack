// Test client only (run-client.sh copies tests/client/*.js into the client's kubejs/startup_scripts). The scene
// runner: the scene files register scenes with hcScene(name, where, steps); this script plays them on client ticks.
//   1. Title-screen scenes ('title'), once the title screen shows with no loading overlay.
//   2. A fresh survival world, created the way the Create World screen does (seed "hardcoded-selftest", peaceful,
//      commands allowed), then the world scenes ('world') in file-name order. Starter Kit's kit screen opens on the
//      first join; scene_10_kit.js answers it, so it always runs.
//      A scene may leave the world and start another (hcCreateWorld with a new name); scene_95_newworld.js does.
//   3. Quits the game.
// Each scene is a list of steps (the hc.* builders below). A step that throws, or a wait that runs out, fails the
// scene: it takes a screenshot (<scene>-failed), closes any open screen and moves on to the next scene.
// Output, in logs/kubejs/startup.log:
//   [CLIENTTEST] PASS|FAIL name: detail   one per check (run-client.sh counts these)
//   [CLIENTTEST] SHOT file: what          one per screenshot, saved in screenshots/ as NN-<scene>-<name>.png
//   [CLIENTTEST] DONE n passed, m failed  the last line, when the run finished
// Names carry an Hc prefix: KubeJS startup scripts share one scope.
const $HcTick = Java.loadClass('net.neoforged.neoforge.client.event.ClientTickEvent$Post')
const $HcMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
const $HcScreenshot = Java.loadClass('net.minecraft.client.Screenshot')
const $HcRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $HcHand = Java.loadClass('net.minecraft.world.InteractionHand')
const $HcReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $HcPatchouli = Java.loadClass('vazkii.patchouli.api.PatchouliAPI')

const HC = { t: 0, phase: 'title', scenes: [], queue: [], stepStart: 0, titleSeen: 0, pass: 0, fail: 0, shots: 0, timeout: 36000 }

function hcLog(m) { console.info('[CLIENTTEST] ' + m) }
function hcReport(name, ok, detail) {
  if (ok) HC.pass++; else HC.fail++
  hcLog((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : ''))
}
// Rhino hides getClass(); screens and widgets don't override toString, so it gives "<class name>@<hash>".
function hcClass(o) { return o == null ? 'none' : String(o).split('@')[0] }
function hcScreen(mc) { return hcClass(mc.screen) }
function hcItemId(stack) { return String($HcReg.ITEM.getKey(stack.getItem())) }
function hcPad(n) { return (n < 10 ? '0' : '') + n }
function hcGrab(mc, name, what) {
  HC.shots++
  const file = hcPad(HC.shots) + '-' + name + '.png'
  $HcScreenshot.grab(mc.gameDirectory, file, mc.getMainRenderTarget(), msg => { })
  hcLog('SHOT ' + file + ': ' + (what || name) + ' (screen ' + hcScreen(mc) + ', ' + mc.getWindow().getWidth() + 'x' +
    mc.getWindow().getHeight() + ', GUI scale ' + mc.getWindow().getGuiScale() + ')')
}
// The widgets on the open screen, as [class name, label] pairs.
function hcWidgets(mc) {
  let out = []
  if (mc.screen != null) mc.screen.children().forEach(w => {
    let label = ''
    try { label = String(w.getMessage().getString()) } catch (e) { }
    out.push([hcClass(w), label])
  })
  return out
}
function hcCommand(mc, cmd) { mc.player.connection.sendCommand(cmd) }
function hcUse(mc) { mc.gameMode.useItem(mc.player, $HcHand.MAIN_HAND) }
// Puts the first inventory stack of this item in the selected hotbar slot (swapping), and returns its slot or -1.
function hcHold(mc, id) {
  const inv = mc.player.getInventory()
  for (let i = 0; i < inv.items.size(); i++) {
    if (hcItemId(inv.items.get(i)) != id) continue
    if (i < 9) { inv.selected = i; return i }
    mc.gameMode.handleInventoryMouseClick(mc.player.inventoryMenu.containerId, i, inv.selected, Java.loadClass('net.minecraft.world.inventory.ClickType').SWAP, mc.player)
    return i
  }
  return -1
}

// Step builders. A step's functions get the Minecraft instance.
const hc = {
  run: (label, fn) => ({ label: label, kind: 'run', fn: fn }),
  wait: n => ({ label: 'wait ' + n, kind: 'wait', n: n }),
  until: (label, cond, timeout) => ({ label: label, kind: 'until', cond: cond, timeout: timeout || 600 }),
  // Waits for the screen to settle (10 ticks), then saves NN-<scene>-<name>.png.
  shot: (name, what) => ({ label: 'screenshot ' + name, kind: 'shot', name: name, what: what }),
  // fn returns { ok, detail }.
  check: (name, fn) => ({ label: 'check ' + name, kind: 'run', fn: mc => { let r = fn(mc); hcReport(name, r.ok, r.detail) } }),
  // A check the rest of the scene depends on: when it fails, the scene stops there (no second FAIL line).
  require: (name, fn) => ({ label: 'check ' + name, kind: 'run', fn: mc => {
    let r = fn(mc); hcReport(name, r.ok, r.detail); if (!r.ok) throw HC_STOP } }),
  close: () => ({ label: 'close the screen', kind: 'run', fn: mc => mc.setScreen(null) }),
  command: cmd => ({ label: '/' + cmd, kind: 'run', fn: mc => hcCommand(mc, cmd) })
}
function hcScene(name, where, steps) { HC.scenes.push({ name: name, where: where, steps: steps }) }

function hcQueue(where) {
  HC.queue = []
  HC.scenes.filter(s => s.where == where).forEach(s => s.steps.forEach(st => HC.queue.push({ scene: s.name, step: st })))
  HC.stepStart = HC.t
}
const HC_STOP = 'the scene stops at a failed requirement'
function hcFailScene(mc, scene, why) {
  if (why != null) hcReport(scene, false, why)
  else hcLog('scene ' + scene + ' stopped at a failed requirement')
  try { hcGrab(mc, scene + '-failed', 'the screen when ' + scene + ' failed') } catch (e) { }
  try { if (mc.screen != null && mc.level != null) mc.setScreen(null) } catch (e) { }
  HC.queue = HC.queue.filter(q => q.scene != scene)
  HC.stepStart = HC.t
}
// Runs the step at the head of the queue; returns true once the queue is empty.
function hcRunQueue(mc) {
  const q = HC.queue[0]
  if (q == null) return true
  const st = q.step, age = HC.t - HC.stepStart
  let done = false
  try {
    if (st.kind == 'run') { st.fn(mc); done = true }
    else if (st.kind == 'wait') done = age >= st.n
    else if (st.kind == 'shot') { if (age >= 10) { hcGrab(mc, q.scene + '-' + st.name, st.what); done = true } }
    else if (st.kind == 'until') {
      if (st.cond(mc)) done = true
      else if (age >= st.timeout) { hcFailScene(mc, q.scene, 'waited ' + age + ' ticks for: ' + st.label + '; screen ' + hcScreen(mc)); return false }
    }
  } catch (e) { hcFailScene(mc, q.scene, e == HC_STOP ? null : 'step "' + st.label + '" threw ' + e); return false }
  if (done) { HC.queue.shift(); HC.stepStart = HC.t }
  return HC.queue.length == 0
}

function hcCreateWorld(mc, name) {
  name = name || 'harness'
  const LevelSettings = Java.loadClass('net.minecraft.world.level.LevelSettings')
  const GameType = Java.loadClass('net.minecraft.world.level.GameType')
  const Difficulty = Java.loadClass('net.minecraft.world.Difficulty')
  const GameRules = Java.loadClass('net.minecraft.world.level.GameRules')
  const WorldDataConfiguration = Java.loadClass('net.minecraft.world.level.WorldDataConfiguration')
  const WorldOptions = Java.loadClass('net.minecraft.world.level.levelgen.WorldOptions')
  const WorldPresets = Java.loadClass('net.minecraft.world.level.levelgen.presets.WorldPresets')
  const settings = new LevelSettings(name, GameType.SURVIVAL, false, Difficulty.PEACEFUL, true, new GameRules(), WorldDataConfiguration.DEFAULT)
  const options = new WorldOptions(WorldOptions.parseSeed('hardcoded-selftest').getAsLong(), true, false)
  hcLog('creating the world ' + name)
  mc.createWorldOpenFlows().createFreshLevel(name, settings, options, reg => WorldPresets.createNormalWorldDimensions(reg), mc.screen)
}

function hcTick() {
  const mc = $HcMinecraft.getInstance()
  HC.t++
  if (HC.t == HC.timeout && HC.phase != 'quit') {
    hcReport('harness', false, 'still in phase ' + HC.phase + ' after ' + HC.t + ' ticks; screen ' + hcScreen(mc))
    hcGrab(mc, 'timeout')
    HC.phase = 'quit'; HC.stepStart = HC.t
  }
  if (HC.phase == 'title') {
    // The title screen is set while the loading overlay still covers it.
    if (hcScreen(mc) == 'net.minecraft.client.gui.screens.TitleScreen' && mc.getOverlay() == null) {
      if (!HC.titleSeen) { HC.titleSeen = HC.t; hcLog('title screen at tick ' + HC.t + '; scenes: ' + HC.scenes.map(s => s.name).join(', ')) }
      if (HC.t - HC.titleSeen >= 20) { hcQueue('title'); HC.phase = 'title-scenes' }
    } else if (HC.t % 400 == 0) hcLog('waiting for the title screen; screen ' + hcScreen(mc))
  } else if (HC.phase == 'title-scenes') {
    if (hcRunQueue(mc)) {
      if (HC.scenes.some(s => s.where == 'world')) { hcCreateWorld(mc); HC.phase = 'loading'; HC.stepStart = HC.t }
      else { HC.phase = 'quit'; HC.stepStart = HC.t }
    }
  } else if (HC.phase == 'loading') {
    // In the world: a player, and no loading or progress screen in front.
    let scr = hcScreen(mc)
    if (mc.player != null && mc.level != null && scr.indexOf('Loading') < 0 && scr.indexOf('Progress') < 0 && scr.indexOf('ReceivingLevel') < 0) {
      hcLog('in the world at tick ' + HC.t + ' (' + Math.round((HC.t - HC.stepStart) / 20) + ' s to load), player at ' + mc.player.blockPosition() + '; screen ' + scr)
      hcQueue('world'); HC.phase = 'world-scenes'
    } else if ((HC.t - HC.stepStart) % 400 == 0) hcLog('loading the world; screen ' + scr)
  } else if (HC.phase == 'world-scenes') {
    if (hcRunQueue(mc)) { HC.phase = 'quit'; HC.stepStart = HC.t }
  } else if (HC.phase == 'quit' && HC.t - HC.stepStart >= 40) {
    hcLog('DONE ' + HC.pass + ' passed, ' + HC.fail + ' failed, ' + HC.shots + ' screenshots')
    HC.phase = 'done'
    mc.stop()
  }
}

NativeEvents.onEvent($HcTick, e => {
  try { hcTick() } catch (err) { hcLog('FAIL harness: ' + err + ' in phase ' + HC.phase); HC.fail++; HC.phase = 'quit'; HC.stepStart = HC.t }
})
