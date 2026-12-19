// The blood moon's listeners. The logic is in startup_scripts/blood_moon.js (which nights) and
// startup_scripts/blood_moon_mobs.js (the wrong mobs); it sits in startup scripts because only those may set global.
// The listeners are here, and not native listeners in those files, so that they run under the server scripts'
// lock: a startup-script listener on the server thread deadlocked the client harness, whose own startup-script
// listener holds that lock while it waits for its world to load.
//
// Performance: the night check once a second (overworld only), the wrong mobs near players twice a second, and the
// spawn and hurt handlers return at their first test for nearly every call. KubeJS sends spawns in world generation
// to no script, only those in a running world.

if (Platform.isLoaded('enhancedcelestials2core')) {
  ServerEvents.tick(event => {
    const n = event.server.getTickCount()
    if (n % 20 == 10) global.hardcodedBloodMoon.check(event.server)
    if (n % 10 == 0) global.hardcodedWrongMobs.scan(event.server)
  })

  // Block bodies: a value returned from a checkSpawn handler would decide the spawn.
  EntityEvents.checkSpawn(event => {
    global.hardcodedWrongMobs.spawn(event.getEntity(), event.getLevel(), event.getType())
  })

  EntityEvents.afterHurt(event => {
    global.hardcodedWrongMobs.hit(event.getEntity(), event.getSource())
  })
}
