// Test server only. No Man's Land's biomes in the same places in every new world with the same seed.
// No Man's Land swaps its biomes in for parts of vanilla ones through Biolith: each vanilla biome it replaces (forest,
// taiga, swamp, ...) gets a list of replacements, the vanilla biome itself among them (biolith:vanilla), and the list's
// order decides which one sits where. Biolith 3.0.14 shuffles those lists with one shared random, in an order that
// changes from launch to launch, so two new worlds with the same seed differed. The pack's own mod
// (mixin/BiolithReplacementOrderMixin, worldgen/StableBiomeOrder) sorts each list by name and shuffles it with the world
// seed and the vanilla biome's name. Biolith stores the order with the world (biolith_overworld_state) and reuses it.
// biolith_stable_order: in this new world every list Biolith stored is in the order StableBiomeOrder gives for its
// seed (with Biolith's own shuffle, each list of four would match only one time in 24). Also printed, for reading:
// each list.
ServerEvents.loaded(event => {
  const name = 'biolith_stable_order'
  const report = (ok, detail) => console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' ' + name + ': ' + detail)
  const server = event.server
  try {
    let Factory = Java.loadClass('net.minecraft.world.level.saveddata.SavedData$Factory')
    let Registries = Java.loadClass('net.minecraft.core.registries.Registries')
    let ArrayList = Java.loadClass('java.util.ArrayList')
    let Order = Java.loadClass('com.hardcoded.worldgen.StableBiomeOrder')
    // Biolith put its state in the overworld's data storage when the world was made; this only looks it up there
    // (the factory, which would read it from disk, isn't used).
    let state = server.overworld().getDataStorage().get(new Factory(() => null, (tag, lookup) => null, null),
      'biolith_overworld_state')
    if (state == null) { report(false, 'no biolith_overworld_state in the overworld'); return }
    let lists = 0, wrong = []
    server.registryAccess().registryOrThrow(Registries.BIOME).holders().toList().forEach(h => {
      let key = h.key(), target = String(key.location())
      let got = new ArrayList(), names = []
      state.getBiomeReplacements(key).forEach(k => { names.push(String(k.location())); got.add(String(k.location())) })
      if (got.size() == 0) return
      lists++
      let want = Order.order(got, server, target)
      console.info('[SELFTEST] BIOLITH ' + target + ': ' + names.join(' | '))
      if (String(got) != String(want)) wrong.push(target + ' has ' + got + ', expected ' + want)
    })
    report(lists > 0 && wrong.length == 0, lists + ' vanilla biomes with replacements' +
      (lists == 0 ? '; none (is No Man\'s Land placing its biomes?)' : '') +
      (wrong.length ? '; ' + wrong.length + ' not in the stable order: ' + wrong.join('; ') : ', all in the stable order'))
  } catch (e) {
    report(false, 'error ' + e)
  }
})
