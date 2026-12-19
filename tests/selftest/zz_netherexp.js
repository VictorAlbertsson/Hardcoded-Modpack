// Test server only. Jaden's Nether Expansion 2.4.1 names a parent that doesn't exist for "Yeah, This is Big Brain
// Time" (netherexp:nether/soul_sand_valley/brain_food; the real one is netherexp:nether/brain_food), so the game
// dropped it. kubejs/data/netherexp/advancement/nether/soul_sand_valley/big_brain_time.json fixes the parent.
// netherexp_big_brain_time: it loads, under Brain-Food.
ServerEvents.loaded(event => {
  const all = event.server.getAdvancements()
  const get = id => all.get(Java.loadClass('net.minecraft.resources.ResourceLocation').parse(id))
  const adv = get('netherexp:nether/soul_sand_valley/big_brain_time')
  const parent = adv && adv.value().parent().isPresent() ? '' + adv.value().parent().get() : null
  const ok = !!adv && parent == 'netherexp:nether/brain_food' && !!get('netherexp:nether/brain_food')
  console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' netherexp_big_brain_time: ' +
    (adv ? 'loaded, parent ' + parent : 'not loaded'))
})
