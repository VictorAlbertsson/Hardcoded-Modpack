// Test server only. No Man's Land's generic cave biomes are switched off (user's choice, 2026-12-13): the pack's
// config/nomansland-common.toml sets genericCavesBiomes = false. With them on, NML turns nearly all the underground
// that isn't lush caves, dripstone caves or deep dark into nomansland:caves (from about y 40 down) and
// nomansland:cave_depths, which no Ice and Fire or Spelunkery tag lists, so trolls and Spelunkery's regional
// underground features were missing there. With them off, the underground takes the biome above it, as in vanilla.
// nml_caves_off: NML reads the switch as off, and no sampled point underground within 8 chunks of world spawn is in
// nomansland:caves or nomansland:cave_depths. Also printed: which biomes the samples are in.
// Names carry an nc/Nc prefix: KubeJS server scripts share one scope.
ServerEvents.loaded(event => {
  guarded('nml_caves_off', () => {
    const $NcBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
    const ncLevel = event.server.overworld()
    const ncOn = Java.loadClass('com.farcr.nomansland.NMLConfig').CAVES_BIOMES.get()
    const ncSpawn = ncLevel.getSharedSpawnPos()
    const ncCx0 = ncSpawn.getX() >> 4, ncCz0 = ncSpawn.getZ() >> 4, ncR = 8
    const ncCounts = {}
    let ncSamples = 0, ncNml = 0
    for (let ncCx = ncCx0 - ncR; ncCx <= ncCx0 + ncR; ncCx++) for (let ncCz = ncCz0 - ncR; ncCz <= ncCz0 + ncR; ncCz++) {
      ncLevel.getChunk(ncCx, ncCz)
      ;[-48, -16, 16, 32].forEach(ncY => {
        let ncId = String(ncLevel.getBiome(new $NcBlockPos(ncCx * 16 + 8, ncY, ncCz * 16 + 8)).unwrapKey().get().location())
        ncSamples++
        if (ncId == 'nomansland:caves' || ncId == 'nomansland:cave_depths') ncNml++
        ncCounts[ncId] = (ncCounts[ncId] || 0) + 1
      })
    }
    const ncTop = Object.keys(ncCounts).sort((a, b) => ncCounts[b] - ncCounts[a]).map(k => k.replace('minecraft:', '') + ' ' + ncCounts[k])
    report('nml_caves_off', !ncOn && ncNml == 0, 'genericCavesBiomes ' + ncOn + '; ' + ncNml + ' of ' + ncSamples +
      ' underground samples (y -48, -16, 16, 32) in NML cave biomes; by biome: ' + ncTop.join(', '))
  })
})
