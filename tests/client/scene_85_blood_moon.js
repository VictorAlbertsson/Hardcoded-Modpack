// Test client only. The blood moon (Enhanced Celestials 2, kubejs/startup_scripts/blood_moon.js picks the nights;
// the server tests check the rules). Here it is started by EC2's own command for tonight, then seen at midnight:
// 1. blood_moon_client: the client's lunar forecast (synced from the server) says the blood moon is up.
// 2. Screenshots: the moon overhead, and the land around (both red); no chat message announces it.
// Back to morning afterwards, which ends it.
const $BmcEC = Java.loadClass('dev.corgitaco.enhancedcelestials2core.EnhancedCelestials')
const BMC_ID = 'enhancedcelestials2defaultlunarevents:blood_moon'
function bmcDayTime(mc) { return Number(mc.level.getDayTime()) % 24000 }
function bmcEvent(mc) {
  let data = $BmcEC.lunarForecastWorldData(mc.level)
  return data.isPresent() ? String(data.get().currentLunarEventHolder().getRegisteredName()) : 'no forecast'
}
hcScene('blood_moon', 'world', [
  hc.command('clear @s minecraft:torch'), // the night scene's torch, in slot 9
  hc.run('empty hand', mc => { mc.player.getInventory().selected = 8 }),
  hc.command('weather clear'),
  hc.command('time set 18000'),
  hc.until('midnight on the client', mc => bmcDayTime(mc) >= 17500 && bmcDayTime(mc) < 19000, 400),
  hc.command('ec setLunarEvent ' + BMC_ID),
  hc.until('the blood moon on the client', mc => bmcEvent(mc) == BMC_ID, 400),
  hc.check('blood_moon_client', mc => {
    let ev = bmcEvent(mc)
    return { ok: ev == BMC_ID, detail: 'tonight: ' + ev }
  }),
  hc.wait(100),
  hc.command('tp @s ~ ~ ~ 90 -80'),
  hc.wait(40),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('moon', 'midnight of a blood moon, looking up at the moon'),
  hc.command('tp @s ~ ~ ~ 0 10'),
  hc.wait(40),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('land', 'midnight of a blood moon, looking at the land'),
  hc.command('time set 1000'),
  hc.until('morning on the client', mc => bmcDayTime(mc) < 2000, 400),
  hc.until('the blood moon over on the client', mc => bmcEvent(mc) != BMC_ID, 400)
])
