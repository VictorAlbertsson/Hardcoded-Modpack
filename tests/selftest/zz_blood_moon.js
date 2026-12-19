// Test server only. The blood moon (kubejs/startup_scripts/blood_moon.js and the EC2 overrides in
// kubejs/data/enhancedcelestials2defaultlunarevents/).
// blood_moon_event: the event is loaded as reworked: red sky and moon, its music, more monsters on the surface,
//   village sieges; no chat messages and no sleep block.
// blood_moon_no_random_schedule: no EC2 event has a dimension to happen in, and EC2 has scheduled nothing itself.
// blood_moon_rules: the script's rule over 2,000 simulated days: only full moons, none before day 24, at least
//   24 days apart (with the dice always saying yes, exactly every third full moon from day 24).
// blood_moon_live: the script decides real days on this server (dice fixed to yes): day 0 (the world's first full
//   moon) no, day 24 yes and red that night, days 32 and 40 no (too soon), day 48 yes. Runs in one tick, before
//   00_hexal_selftest.js starts its checks at tick 100, and puts the time, the schedule and the dice back.
// blood_moon_wrong_mobs (startup_scripts/blood_moon_mobs.js), at midnight of the day-48 blood moon: a natural zombie
//   spawn through NeoForge's spawn hook is made wrong (dice yes: swift, the first trait); a spawner zombie, a pig, and
//   a zombie with the dice saying no stay ordinary; hardy, burning (fire resistance until dawn, relit, sets what it
//   hits on fire) and flickering (hidden invisibility) work; on day 56's full moon (no blood moon) nothing is wrong.
//   The mobs are never added to the world.
// blood_moon_new_year: EC2 schedules by 100-day years, building a new year's schedule on its first tick of the
//   year's first day. Days 200 and 400 are full moons on such a boundary; a blood moon chosen there must survive
//   whether EC2's tick comes before the script's check (day 200) or after it (day 400). The test calls EC2's tick
//   itself, as the rest runs inside one server tick.
const $BmRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $BmRegistry = Java.loadClass('dev.corgitaco.enhancedcelestials2core.api.EnhancedCelestialsRegistry')
const $BmBuiltIn = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $BmBus = Java.loadClass('net.neoforged.neoforge.common.NeoForge').EVENT_BUS
const $BmFinalizeSpawn = Java.loadClass('net.neoforged.neoforge.event.entity.living.FinalizeSpawnEvent')
const $BmHashMap = Java.loadClass('java.util.HashMap')
const $BmSpawnType = Java.loadClass('net.minecraft.world.entity.MobSpawnType')
const $BmAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
const $BmEffects = Java.loadClass('net.minecraft.world.effect.MobEffects')
const BM_TICK = { n: 0 }

function bmReport(name, ok, detail) {
  console.info('[SELFTEST] ' + (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : ''))
}

// Runs fn in a FutureTask, so a thrown error (Java ones too, which a JS catch misses) fails the check instead of
// stopping the script.
function bmGuarded(name, fn) {
  const task = new (Java.loadClass('java.util.concurrent.FutureTask'))(() => { fn(); return true })
  task.run()
  try { task.get() } catch (e) { bmReport(name, false, 'threw ' + e) }
}

function bmUpcoming(forecast) {
  const out = []
  // Copied into a HashMap first: KubeJS looks up a Java map's methods as keys first, and EC2's map, keyed by
  // numbers, throws on a string key.
  new $BmHashMap(forecast.upcomingEventsByDaysInAdvance()).entrySet().forEach(e => {
    out.push(e.getKey() + ':' + e.getValue().getRegisteredName())
  })
  return out
}

ServerEvents.loaded(event => {
  const registries = event.server.registryAccess()
  bmGuarded('blood_moon_event', () => {
    const holder = registries.registryOrThrow($BmRegistry.LUNAR_EVENT_KEY)
      .getHolder($BmRL.parse(global.hardcodedBloodMoon.id))
    if (!holder.isPresent()) { bmReport('blood_moon_event', false, 'not loaded'); return }
    const ev = holder.get().value()
    const mods = []
    ev.getModifiers().forEach(m => { mods.push(('' + m.getRegisteredName()).replace(/^.*:blood_moon_/, '')) })
    const issues = []
    if (ev.startNotification().isPresent() || ev.endNotification().isPresent()) issues.push('chat messages')
    if (mods.indexOf('block_sleeping') >= 0) issues.push('blocks sleep')
    if (!ev.getSkyLightColor().isPresent()) issues.push('no sky colour')
    if (!ev.getMoonTextureColor().isPresent()) issues.push('no moon colour')
    if (!ev.getSoundTrack().isPresent()) issues.push('no music')
    if (!ev.siegeProbability().isPresent()) issues.push('no sieges')
    if (!ev.forceSurfaceSpawning()) issues.push('no surface spawning')
    if (ev.getSpawnCategoryMultiplier().isEmpty()) issues.push('no spawn multiplier')
    bmReport('blood_moon_event', issues.length == 0, (issues.length ? issues.join(', ') + '; ' : '') +
      'modifiers: ' + mods.join(' '))
  })
  bmGuarded('blood_moon_probabilities', () => {
    const scheduled = []
    let count = 0
    registries.registryOrThrow($BmRegistry.LUNAR_EVENT_PROBABILITIES_KEY).holders().forEach(h => {
      count++
      if (!h.value().dimensionProbabilities().isEmpty()) scheduled.push(h.getRegisteredName())
    })
    bmReport('blood_moon_probabilities', count > 0 && scheduled.length == 0, count + ' event probabilities' +
      (scheduled.length ? ', still scheduled by EC2: ' + scheduled.join(' ') : ', none with a dimension'))
  })
  bmGuarded('blood_moon_rules', () => {
    const bm = global.hardcodedBloodMoon
    const issues = []
    // Dice always yes: exactly days 24, 48, 72, ...
    let last = -1
    const always = []
    for (let day = 0; day < 2000; day++) {
      if (bm.allowed(day, day % 8, last)) { always.push(day); last = day }
    }
    always.forEach((day, i) => {
      if (day != 24 * (i + 1)) issues.push('dice yes: day ' + day + ' as blood moon ' + (i + 1))
    })
    // Fair dice (a fixed sequence): only full moons, none before 24, gaps of at least 24.
    last = -1
    let seed = 12345
    const fair = []
    for (let day = 0; day < 2000; day++) {
      seed = (seed * 1103515245 + 12345) % 2147483648
      if (bm.allowed(day, day % 8, last) && seed / 2147483648 < 0.5) { fair.push(day); last = day }
    }
    fair.forEach((day, i) => {
      if (day % 8 != 0 || day < 24) issues.push('fair dice: day ' + day)
      if (i > 0 && day - fair[i - 1] < 24) issues.push('fair dice: ' + fair[i - 1] + ' then ' + day)
    })
    bmReport('blood_moon_rules', issues.length == 0 && always.length > 0 && fair.length > 0, always.length +
      ' blood moons with the dice always yes, ' + fair.length + ' with fair dice (on average every ' +
      Math.round(2000 / 8 / Math.max(1, fair.length) * 10) / 10 + ' full moons)' +
      (issues.length ? '; ' + issues.slice(0, 5).join('; ') : ''))
  })
})

ServerEvents.tick(event => {
  BM_TICK.n++
  if (BM_TICK.n != 40) return
  const server = event.server
  const level = server.overworld()
  const bm = global.hardcodedBloodMoon
  const forecast = bm.forecast(level)
  bmGuarded('blood_moon_no_random_schedule', () => {
    const upcoming = forecast ? bmUpcoming(forecast) : ['no forecast']
    bmReport('blood_moon_no_random_schedule', !!forecast && upcoming.length == 0,
      upcoming.length ? 'scheduled: ' + upcoming.join(' ') : 'nothing scheduled')
  })
  if (!forecast) return
  const data = server.persistentData
  const time = level.getDayTime()
  const random = bm.random
  bmGuarded('blood_moon_live', () => {
    data.remove(bm.decidedKey)
    data.remove(bm.lastKey)
    bm.random = () => 0
    level.setWeatherParameters(6000, 0, false, false)
    level.setRainLevel(0)
    const lastAfter = day => {
      level.setDayTime(day * 24000 + 1000)
      bm.check(server)
      return data.contains(bm.lastKey) ? data.getLong(bm.lastKey) : -1
    }
    const steps = []
    const issues = []
    const expect = (day, last) => {
      const got = lastAfter(day)
      steps.push('day ' + day + ' -> last ' + got)
      if (got != last) issues.push('day ' + day + ': last blood moon ' + got + ', expected ' + last)
    }
    expect(0, -1)
    expect(24, 24)
    level.setDayTime(24 * 24000 + 18000)
    const tonight = '' + forecast.currentLunarEventHolder().getRegisteredName()
    steps.push('midnight of day 24: ' + tonight)
    if (tonight != bm.id) issues.push('midnight of day 24 is ' + tonight)
    // A decided day isn't decided again.
    data.remove(bm.lastKey)
    bm.check(server)
    if (data.contains(bm.lastKey)) issues.push('day 24 decided twice')
    data.putLong(bm.lastKey, 24)
    expect(32, 24)
    expect(40, 24)
    expect(48, 48)
    bmReport('blood_moon_live', issues.length == 0, (issues.length ? issues.join('; ') + '. ' : '') + steps.join(', '))
  })
  const wm = global.hardcodedWrongMobs
  const wmRandom = wm.random
  bmGuarded('blood_moon_wrong_mobs', () => {
    const issues = []
    const steps = []
    const spawn = level.getSharedSpawnPos()
    const make = id => {
      const mob = $BmBuiltIn.ENTITY_TYPE.get($BmRL.parse(id)).create(level)
      mob.setPos(spawn.getX() + 0.5, level.getMaxBuildHeight() - 3, spawn.getZ() + 0.5)
      return mob
    }
    // The spawn event as NeoForge posts it before a mob's finalizeSpawn (EventHooks.finalizeMobSpawn, which Rhino
    // doesn't find).
    const finalize = (mob, type) => $BmBus.post(new $BmFinalizeSpawn(mob, level, mob.getX(), mob.getY(), mob.getZ(),
      level.getCurrentDifficultyAt(mob.blockPosition()), $BmSpawnType.valueOf(type), null, null))
    const wrong = mob => {
      const out = []
      mob.getTags().forEach(t => { if (('' + t).indexOf(wm.tag) == 0) out.push('' + t) })
      return out.sort().join(' ') || 'ordinary'
    }
    const expect = (what, got, want) => {
      steps.push(what + ': ' + got)
      if (got != want) issues.push(what + ' is ' + got + ', expected ' + want)
    }
    // Day 48 is a blood moon (blood_moon_live put it in the schedule).
    level.setDayTime(48 * 24000 + 18000)
    expect('moon up at midnight of day 48', wm.moonUp(level), true)
    wm.random = () => 0
    let zombie = make('minecraft:zombie')
    finalize(zombie, 'NATURAL')
    expect('natural zombie, dice yes', wrong(zombie), wm.tag + ' ' + wm.tag + '_swift')
    const speed = zombie.getAttribute($BmAttributes.MOVEMENT_SPEED)
    expect('swift speed modifier', !!speed.getModifier($BmRL.parse('hardcoded:blood_moon_swift')), true)
    zombie = make('minecraft:zombie')
    finalize(zombie, 'SPAWNER')
    expect('spawner zombie', wrong(zombie), 'ordinary')
    const pig = make('minecraft:pig')
    finalize(pig, 'NATURAL')
    expect('natural pig', wrong(pig), 'ordinary')
    wm.random = () => 0.99
    zombie = make('minecraft:zombie')
    finalize(zombie, 'NATURAL')
    expect('natural zombie, dice no', wrong(zombie), 'ordinary')
    wm.random = () => 0
    const hardy = make('minecraft:zombie')
    wm.make(hardy, 'hardy', level)
    expect('hardy health', hardy.getHealth() + '/' + hardy.getMaxHealth(), '40/40')
    expect('hardy knockback resistance', hardy.getAttributeValue($BmAttributes.KNOCKBACK_RESISTANCE) >= 0.5, true)
    const burning = make('minecraft:zombie')
    wm.make(burning, 'burning', level)
    const fireRes = burning.getEffect($BmEffects.FIRE_RESISTANCE)
    expect('burning fire resistance until dawn',
      fireRes ? fireRes.getDuration() + ' ticks, visible ' + fireRes.isVisible() : 'none',
      '6000 ticks, visible false')
    expect('burning on fire', burning.isOnFire(), true)
    burning.extinguish() // KubeJS's name for clearFire()
    wm.tend(burning)
    expect('burning relit', burning.isOnFire(), true)
    const victim = make('minecraft:pig')
    victim.attack(level.damageSources().mobAttack(burning), 1) // KubeJS hides hurt(); attack() calls it
    expect('pig hit by the burning zombie on fire', victim.isOnFire(), true)
    const flicker = make('minecraft:zombie')
    wm.make(flicker, 'flickering', level)
    wm.tend(flicker)
    const invisible = flicker.getEffect($BmEffects.INVISIBILITY)
    expect('flickering invisible', invisible ? 'yes, visible effect ' + invisible.isVisible() : 'no',
      'yes, visible effect false')
    // A full moon without the blood moon.
    level.setDayTime(56 * 24000 + 18000)
    expect('moon up at midnight of day 56', wm.moonUp(level), false)
    zombie = make('minecraft:zombie')
    finalize(zombie, 'NATURAL')
    expect('natural zombie on day 56, dice yes', wrong(zombie), 'ordinary')
    bmReport('blood_moon_wrong_mobs', issues.length == 0,
      (issues.length ? issues.join('; ') + '. ' : '') + steps.join(', '))
  })
  // After the wrong mobs: EC2's new year drops the old year's schedule, day 48's blood moon with it.
  bmGuarded('blood_moon_new_year', () => {
    const issues = []
    const steps = []
    bm.random = () => 0
    const newYear = (day, ecFirst) => {
      level.setDayTime(day * 24000 + 1000)
      if (ecFirst) forecast.tick()
      bm.check(server)
      if (!ecFirst) forecast.tick()
      level.setDayTime(day * 24000 + 18000)
      forecast.tick()
      const got = '' + forecast.currentLunarEventHolder().getRegisteredName()
      steps.push('midnight of day ' + day + ' (EC2 ' + (ecFirst ? 'first' : 'second') + '): ' + got)
      if (got != bm.id) issues.push('day ' + day + ' with EC2 ' + (ecFirst ? 'first' : 'second') + ': ' + got)
    }
    newYear(200, true)
    newYear(400, false)
    bmReport('blood_moon_new_year', issues.length == 0,
      (issues.length ? issues.join('; ') + '. ' : '') + steps.join(', '))
  })
  // Put everything back for 00_hexal_selftest.js.
  wm.random = wmRandom
  bm.random = random
  forecast.removeLunarEvents(h => true)
  data.remove(bm.decidedKey)
  data.remove(bm.lastKey)
  level.setDayTime(time)
})
