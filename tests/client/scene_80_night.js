// Test client only. Night: the dark as Grendel makes it, outdoors at midnight with an empty hand, then with a torch
// in hand (LambDynamicLights lights the area around a held torch). Back to morning afterwards.
// The integrated server can take seconds to get to a command, and the client hears of a time change at the next
// time sync, so the scene waits for the client to see midnight rather than for a fixed time.
function hcDayTime(mc) { return Number(mc.level.getDayTime()) % 24000 }
hcScene('night', 'world', [
  hc.run('empty hand', mc => { mc.player.getInventory().selected = 8 }),
  hc.command('tp @s ~ ~ ~ ~ 10'),
  hc.command('time set 18000'),
  hc.until('midnight on the client', mc => hcDayTime(mc) >= 17500 && hcDayTime(mc) < 19000, 400),
  hc.wait(40),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('dark', 'midnight outdoors, empty hand'),
  hc.command('give @s minecraft:torch'),
  hc.until('a torch in the inventory', mc => hcHold(mc, 'minecraft:torch') >= 0, 200),
  hc.wait(40),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.shot('torch', 'midnight, a torch in hand'),
  hc.command('time set 1000'),
  hc.until('morning on the client', mc => hcDayTime(mc) < 2000, 400)
])
