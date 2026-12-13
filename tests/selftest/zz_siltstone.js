// Test server only. No siltstone in the world's terrain (user's choice, 2026-12-13; No Man's Land stays).
// The pack's kubejs/data/nomansland/nomansland/worldgen/ore_vein/ overrides four of NML's ore veins: the three
// siltstone strata veins get probability 0 (a vein forms only when a random roll is at or below it), and the coal
// vein's siltstone filler becomes stone, or deepslate below y 8, so its coal stays.
// 1. siltstone_veins_off: the loaded registry has those values: the strata veins at probability 0, and the coal vein
//    still on, its filler giving stone at y 20 and deepslate at y -5, its core still coal.
// 2. siltstone_none_generated: no siltstone in the chunks within 8 chunks of world spawn (generated here if needed).
//    Each section is checked through its palette first and counted block by block only if it may hold siltstone.
// Names carry an sl/Sl prefix: KubeJS server scripts share one scope. Inside an if block or a loop, names are let, not
// const: Rhino reports a const there as redeclared.
ServerEvents.loaded(event => {
  const $SlRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  const $SlKey = Java.loadClass('net.minecraft.resources.ResourceKey')
  const $SlReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  const $SlBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
  const slServer = event.server
  const slLevel = slServer.overworld()
  const slSilt = $SlReg.BLOCK.get($SlRL.parse('nomansland:siltstone'))
  const slName = state => String($SlReg.BLOCK.getKey(state.getBlock()))

  guarded('siltstone_veins_off', () => {
    const slVeins = slServer.registryAccess().registryOrThrow($SlKey.createRegistryKey($SlRL.parse('nomansland:worldgen/ore_vein')))
    const slGet = id => slVeins.get($SlRL.parse('nomansland:' + id))
    const slLines = [], slProblems = []
    ;['siltstone_strata_vein', 'siltstone_strata_vein_sparse', 'siltstone_strata_vein_alchemist_ruins'].forEach(id => {
      const slVein = slGet(id)
      if (slVein == null) { slProblems.push(id + ' missing'); return }
      slLines.push(id + ' probability ' + slVein.probability())
      if (slVein.probability() != 0) slProblems.push(id + ' is still on')
    })
    const slCoal = slGet('coal_vein')
    if (slCoal == null) slProblems.push('coal_vein missing')
    else {
      let slRandom = slLevel.getRandom()
      let slHigh = slName(slCoal.filler().stateProvider().getState(slRandom, new $SlBlockPos(0, 20, 0)))
      let slLow = slName(slCoal.filler().stateProvider().getState(slRandom, new $SlBlockPos(0, -5, 0)))
      let slCore = slName(slCoal.core().stateProvider().getState(slRandom, new $SlBlockPos(0, 20, 0)))
      slLines.push('coal_vein probability ' + slCoal.probability() + ', filler ' + slHigh + ' at y 20 and ' + slLow +
        ' at y -5, core ' + slCore + ' at y 20')
      if (slCoal.probability() <= 0) slProblems.push('coal_vein is off')
      if (slHigh != 'minecraft:stone' || slLow != 'minecraft:deepslate') slProblems.push('coal_vein filler is not stone/deepslate')
      if (slCore.indexOf('coal') < 0) slProblems.push('coal_vein core is not coal')
    }
    report('siltstone_veins_off', slProblems.length == 0, (slProblems.length ? slProblems.join('; ') + ' | ' : '') + slLines.join('; '))
  })

  guarded('siltstone_none_generated', () => {
    const slSpawn = slLevel.getSharedSpawnPos()
    const slCx0 = slSpawn.getX() >> 4, slCz0 = slSpawn.getZ() >> 4, slR = 8
    const slIsSilt = state => state.getBlock() == slSilt
    // Siltstone inside NML's alchemist ruins is the huts' building material (kept on purpose), not terrain.
    const slStructs = slServer.registryAccess().registryOrThrow(Java.loadClass('net.minecraft.core.registries.Registries').STRUCTURE)
    const slInRuins = slPos => {
      let slHit = false
      slLevel.structureManager().getAllStructuresAt(slPos).keySet().forEach(s => { if (String(slStructs.getKey(s)) == 'nomansland:alchemist_ruins') slHit = true })
      return slHit
    }
    let slCount = 0, slRuins = 0, slChunks = 0, slFound = []
    for (let slCx = slCx0 - slR; slCx <= slCx0 + slR; slCx++) for (let slCz = slCz0 - slR; slCz <= slCz0 + slR; slCz++) {
      let slChunk = slLevel.getChunk(slCx, slCz)
      slChunks++
      let slSections = slChunk.getSections()
      for (let slI = 0; slI < slSections.length; slI++) {
        let slSection = slSections[slI]
        if (slSection.hasOnlyAir() || !slSection.maybeHas(slIsSilt)) continue
        for (let slX = 0; slX < 16; slX++) for (let slY = 0; slY < 16; slY++) for (let slZ = 0; slZ < 16; slZ++) {
          if (slSection.getBlockState(slX, slY, slZ).getBlock() == slSilt) {
            let slPos = new $SlBlockPos(slCx * 16 + slX, slChunk.getSectionYFromSectionIndex(slI) * 16 + slY, slCz * 16 + slZ)
            if (slInRuins(slPos)) { slRuins++; continue }
            slCount++
            if (slFound.length < 40) slFound.push(slPos)
          }
        }
      }
    }
    report('siltstone_none_generated', slCount == 0, slCount + ' siltstone blocks in the terrain of ' + slChunks + ' chunks around world spawn' +
      (slFound.length ? ' (first at ' + slFound[0].toShortString() + ')' : '') + '; ' + slRuins + ' more in alchemist ruins (building material)')
    // Where any found ones are: biome, structures around them, and what the blocks within 2 of them are.
    slFound.forEach(slPos => {
      let slAround = {}
      for (let slDx = -2; slDx <= 2; slDx++) for (let slDy = -2; slDy <= 2; slDy++) for (let slDz = -2; slDz <= 2; slDz++) {
        let slId = slName(slLevel.getBlockState(slPos.offset(slDx, slDy, slDz))).replace('minecraft:', '')
        slAround[slId] = (slAround[slId] || 0) + 1
      }
      let slIn = []
      slLevel.structureManager().getAllStructuresAt(slPos).keySet().forEach(s => slIn.push(String(slStructs.getKey(s))))
      console.info('[SELFTEST] INFO siltstone at ' + slPos.toShortString() + ' in ' + slLevel.getBiome(slPos).unwrapKey().get().location() +
        ', structures: ' + (slIn.join(',') || '-') + ', around: ' + Object.keys(slAround).map(k => k + ' ' + slAround[k]).join(', '))
    })
  })
})
