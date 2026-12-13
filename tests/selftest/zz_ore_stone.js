// Test server only. Ores match the stone around them (user's rule, 2026-12-13: No Man's Land must not override
// Spelunkery). Spelunkery's ore features pick the ore's stone variant (granite iron ore, tuff coal ore...) from the
// block they replace. NML lays its strata (granite, diorite, andesite, tuff, smooth basalt layers) while building
// the surface, before any ore is placed, so those ores match on their own. NML's own veins with ore in them are the
// exception: the pack overrides coal_vein (siltstone filler -> stone) and gold_vein_badlands (plain gold ore in an
// andesite filler -> Spelunkery's andesite gold ore; the vein lies above y 16, so its deepslate gold ore is unused).
// 1. nml_gold_vein_andesite: the loaded gold_vein_badlands has an andesite filler and a core of andesite gold ore
//    (or the raw gold blocks NML mixes in).
// 2. ores_match_stone: for the ore blocks within 5 chunks of world spawn that have stone of some kind beside them, a
//    "mismatch" is one with none of its own kind beside it (stone iron ore with only granite around it...).
//    - None may sit beside siltstone: Spelunkery has no siltstone ores, so with NML's siltstone on they came out as
//      plain stone ores (the NO_SILT_OVERRIDE control shows coal, silver and zinc ore in siltstone).
//    - For the ores with stone variants (coal, iron, copper, gold, redstone, lapis, diamond, emerald, and since
//      2026-12-13 Create's zinc and Ice and Fire's silver: see zz_zinc_silver.js), under 5% per ore. Not 0: NML's
//      strata are granite (etc.) and stone mixed block by block, and the stone/deepslate boundary and geode shells
//      are speckled too, so an ore that matches the block it replaced can still have only the other kind beside it.
//    - Other ores are printed, not judged: Ice and Fire's sapphire has no stone variants anywhere.
//    Also printed: ores per stone kind, and mismatches by pair with an example position each.
// Names carry an os/Os prefix: KubeJS server scripts share one scope. Inside an if block or a loop, names are let.
ServerEvents.loaded(event => {
  const $OsRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  const $OsKey = Java.loadClass('net.minecraft.resources.ResourceKey')
  const $OsReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  const $OsBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
  const osSides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  const $OsHashMap = Java.loadClass('java.util.HashMap')
  const osServer = event.server
  const osLevel = osServer.overworld()
  const osName = state => String($OsReg.BLOCK.getKey(state.getBlock()))

  guarded('nml_gold_vein_andesite', () => {
    const osVeins = osServer.registryAccess().registryOrThrow($OsKey.createRegistryKey($OsRL.parse('nomansland:worldgen/ore_vein')))
    const osGold = osVeins.get($OsRL.parse('nomansland:gold_vein_badlands'))
    if (osGold == null) { report('nml_gold_vein_andesite', false, 'gold_vein_badlands missing'); return }
    const osRandom = osLevel.getRandom()
    const osCore = {}
    for (let osI = 0; osI < 60; osI++) osCore[osName(osGold.core().stateProvider().getState(osRandom, new $OsBlockPos(0, 40, 0)))] = true
    const osFiller = osName(osGold.filler().stateProvider().getState(osRandom, new $OsBlockPos(0, 40, 0)))
    const osCoreIds = Object.keys(osCore).sort()
    const osOk = osFiller == 'minecraft:andesite' && osCore['spelunkery:andesite_gold_ore'] &&
      osCoreIds.every(id => id == 'spelunkery:andesite_gold_ore' || id == 'minecraft:raw_gold_block')
    report('nml_gold_vein_andesite', osOk, 'probability ' + osGold.probability() + ', filler ' + osFiller + ', core at y 40: ' + osCoreIds.join(', '))
  })

  guarded('ores_match_stone', () => {
    // Stone kinds an ore can sit in; each ore block's own kind and its material (iron, zinc...), from its name.
    const osHost = new $OsHashMap(), osKindOf = new $OsHashMap(), osMatOf = new $OsHashMap()
    ;['stone', 'deepslate', 'granite', 'andesite', 'diorite', 'tuff', 'calcite', 'smooth_basalt', 'sandstone'].forEach(k =>
      osHost.put($OsReg.BLOCK.get($OsRL.parse('minecraft:' + k)), k))
    osHost.put($OsReg.BLOCK.get($OsRL.parse('nomansland:siltstone')), 'siltstone')
    const osStoneRe = /^(granite|andesite|diorite|tuff|calcite|sandstone|smooth_basalt)_/
    $OsReg.BLOCK.keySet().forEach(rl => {
      let osId = String(rl)
      if (!osId.endsWith('_ore') || /nether|blackstone|end_/.test(osId)) return
      let osPath = osId.substring(osId.indexOf(':') + 1)
      let osM = osId.startsWith('spelunkery:') ? osPath.match(osStoneRe) : null
      let osBlock = $OsReg.BLOCK.get(rl)
      osKindOf.put(osBlock, osM ? osM[1] : (osPath.indexOf('deepslate') >= 0 ? 'deepslate' : 'stone'))
      osMatOf.put(osBlock, osPath.replace(osStoneRe, '').replace('deepslate_', '').replace(/_ore$/, ''))
    })
    const osJudged = { coal: 1, iron: 1, copper: 1, gold: 1, redstone: 1, lapis: 1, diamond: 1, emerald: 1, zinc: 1, silver: 1 }
    const osIsOre = state => osKindOf.containsKey(state.getBlock())
    const osSpawn = osLevel.getSharedSpawnPos()
    const osCx0 = osSpawn.getX() >> 4, osCz0 = osSpawn.getZ() >> 4, osR = 5
    const osPerKind = {}, osPerMat = {}, osBad = {}
    let osOres = 0, osBySilt = 0
    for (let osCx = osCx0 - osR; osCx <= osCx0 + osR; osCx++) for (let osCz = osCz0 - osR; osCz <= osCz0 + osR; osCz++) {
      let osChunk = osLevel.getChunk(osCx, osCz)
      let osSections = osChunk.getSections()
      for (let osI = 0; osI < osSections.length; osI++) {
        let osSection = osSections[osI]
        if (osSection.hasOnlyAir() || !osSection.maybeHas(osIsOre)) continue
        let osY0 = osChunk.getSectionYFromSectionIndex(osI) * 16
        for (let osX = 0; osX < 16; osX++) for (let osY = 0; osY < 16; osY++) for (let osZ = 0; osZ < 16; osZ++) {
          let osState = osSection.getBlockState(osX, osY, osZ)
          let osKind = osKindOf.get(osState.getBlock())
          if (osKind == null) continue
          osOres++
          osPerKind[osKind] = (osPerKind[osKind] || 0) + 1
          let osPos = new $OsBlockPos(osCx * 16 + osX, osY0 + osY, osCz * 16 + osZ)
          let osAround = {}, osAny = false
          osSides.forEach(d => {
            let osH = osHost.get(osLevel.getBlockState(osPos.offset(d[0], d[1], d[2])).getBlock())
            if (osH != null) { osAround[osH] = true; osAny = true }
          })
          if (!osAny) continue
          let osMat = String(osMatOf.get(osState.getBlock()))
          if (!osPerMat[osMat]) osPerMat[osMat] = { n: 0, bad: 0 }
          osPerMat[osMat].n++
          if (osAround.siltstone) osBySilt++
          if (osAround[osKind]) continue
          osPerMat[osMat].bad++
          let osPair = osName(osState) + ' in ' + Object.keys(osAround).sort().join('/')
          if (!osBad[osPair]) osBad[osPair] = { n: 0, at: osPos.toShortString() }
          osBad[osPair].n++
        }
      }
    }
    const osRate = m => osPerMat[m].bad / osPerMat[m].n
    const osMats = Object.keys(osPerMat).sort((a, b) => osPerMat[b].n - osPerMat[a].n)
    const osFailing = osMats.filter(m => osJudged[m] && osRate(m) >= 0.05)
    const osFmt = m => m + ' ' + osPerMat[m].bad + '/' + osPerMat[m].n + ' (' + (100 * osRate(m)).toFixed(1) + '%)'
    report('ores_match_stone', osOres > 0 && osBySilt == 0 && osFailing.length == 0,
      osBySilt + ' ore blocks beside siltstone; mismatches per ore (none of its own stone beside it), judged: ' +
      osMats.filter(m => osJudged[m]).map(osFmt).join(', ') + '; not judged (no stone variants): ' +
      (osMats.filter(m => !osJudged[m]).map(osFmt).join(', ') || '-') + ' | ' + osOres + ' ores in ' +
      (2 * osR + 1) * (2 * osR + 1) + ' chunks, per stone kind: ' +
      Object.keys(osPerKind).sort((a, b) => osPerKind[b] - osPerKind[a]).map(k => k + ' ' + osPerKind[k]).join(', '))
    const osPairs = Object.keys(osBad).sort((a, b) => osBad[b].n - osBad[a].n).map(p => p + ' ' + osBad[p].n + ' (e.g. ' + osBad[p].at + ')')
    if (osPairs.length) console.info('[SELFTEST] INFO ore mismatches by pair: ' + osPairs.slice(0, 25).join(' | '))
  })
})
