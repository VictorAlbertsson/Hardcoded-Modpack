// The blood moon: Enhanced Celestials 2's blood_moon event, reworked in
// kubejs/data/enhancedcelestials2defaultlunarevents/ (no chat messages, no sleep block; Grendel already forbids
// sleep). A red moon and sky, the event's music track, more monsters (spawned on the surface), and village sieges.
// The wrong mobs that come with it are in blood_moon_mobs.js.
//
// This script decides which full moons turn red. EC2's own random schedule is off (every event's event_probability
// file has no dimensions), because EC2 rolls its schedule in 100-day "years" and forgets past events at each new
// year: it could pick two full moons in a row, or a world's first night (always a full moon).
// Rules: only on a full moon, never before day 24 (a new world's fourth full moon), at least 24 days (three moon
// cycles) after the last blood moon, and then a 1 in 2 chance: on average every fourth full moon.
// Each day is decided once, at the first tick seen of it, and the server's persistent data remembers the day decided
// and the day of the last blood moon, so a restart changes nothing. A chosen night goes into EC2's schedule
// (insertLunarEvent); EC2 then starts it at nightfall, and holds it off while it rains (requires_clear_skies).
//
// server_scripts/blood_moon.js calls check() once a second (on the overworld only). This file is a startup script
// because only startup scripts may set global; the listener is a server script so that it runs under the server
// scripts' lock (a startup-script listener on the server tick deadlocked the client harness, which holds the startup
// scripts' lock while it waits for its world to load).

const BLOOD_MOON = 'enhancedcelestials2defaultlunarevents:blood_moon'
const BLOOD_MOON_FIRST_DAY = 24
const BLOOD_MOON_MIN_GAP = 24
const BLOOD_MOON_CHANCE = 0.5
const BLOOD_MOON_DECIDED = 'hardcodedBloodMoonDecided'
const BLOOD_MOON_LAST = 'hardcodedBloodMoonLast'

// True if a blood moon may fall on this day. lastDay is -1 if there was none yet; a lastDay after this day means
// the time was set back by a command, and doesn't count.
function bloodMoonAllowed(day, moonPhase, lastDay) {
  if (moonPhase != 0 || day < BLOOD_MOON_FIRST_DAY) return false
  return lastDay < 0 || lastDay > day || day - lastDay >= BLOOD_MOON_MIN_GAP
}

// EC2's lunar forecast for the level, or null.
function bloodMoonForecast(level) {
  const data = Java.loadClass('dev.corgitaco.enhancedcelestials2core.EnhancedCelestials').lunarForecastWorldData(level)
  return data.isPresent() ? data.get() : null
}

// Puts the blood moon into EC2's schedule, daysAhead days from today (0: tonight). True if EC2 took it.
function bloodMoonSchedule(level, daysAhead) {
  const forecast = bloodMoonForecast(level)
  if (!forecast) return false
  const Registry = Java.loadClass('dev.corgitaco.enhancedcelestials2core.api.EnhancedCelestialsRegistry')
  const holder = level.registryAccess().registryOrThrow(Registry.LUNAR_EVENT_KEY)
    .getHolder(Java.loadClass('net.minecraft.resources.ResourceLocation').parse(BLOOD_MOON))
  if (!holder.isPresent()) {
    console.error('[Hardcoded] Blood moon: EC2 has no lunar event ' + BLOOD_MOON)
    return false
  }
  return !!forecast.insertLunarEvent(holder.get(), daysAhead)
}

// Decides today, once. hooks.random is Math.random; the tests replace it.
function bloodMoonCheck(server) {
  const level = server.overworld()
  const day = Math.floor(level.getDayTime() / 24000)
  const data = server.persistentData
  if (data.contains(BLOOD_MOON_DECIDED) && data.getLong(BLOOD_MOON_DECIDED) == day) return
  data.putLong(BLOOD_MOON_DECIDED, day)
  const last = data.contains(BLOOD_MOON_LAST) ? data.getLong(BLOOD_MOON_LAST) : -1
  if (!bloodMoonAllowed(day, level.getMoonPhase(), last)) return
  if (global.hardcodedBloodMoon.random() >= BLOOD_MOON_CHANCE) return
  if (bloodMoonSchedule(level, 0)) data.putLong(BLOOD_MOON_LAST, day)
}

global.hardcodedBloodMoon = {
  id: BLOOD_MOON,
  firstDay: BLOOD_MOON_FIRST_DAY,
  minGap: BLOOD_MOON_MIN_GAP,
  decidedKey: BLOOD_MOON_DECIDED,
  lastKey: BLOOD_MOON_LAST,
  allowed: bloodMoonAllowed,
  forecast: bloodMoonForecast,
  schedule: bloodMoonSchedule,
  check: bloodMoonCheck,
  random: () => Math.random()
}
