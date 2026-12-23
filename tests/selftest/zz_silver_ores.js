// Test server only. Ice and Fire's silver gets Spelunkery's stone variants (user's request, 2026-12-13). Spelunkery
// registers its granite/andesite/diorite/tuff silver ores only with Oreganized, so silver showed up as plain stone
// ore inside granite and the rest. The pack: kubejs/startup_scripts/spelunkery_silver_ores.js registers them;
// kubejs/data overrides iceandfire:silver_ore (the feature) and the four loot tables, and adds smelting.
// silver_variants, for each of the four variant blocks:
//   - it is registered, with an item, and is in c:ores/silver;
//   - the loaded ore feature places it in its stone;
//   - mined with an iron pickaxe it drops iceandfire:raw_silver, needs at least that tier (iron, as Ice and Fire's
//     silver ore), and with silk touch drops itself;
//   - it smelts to the silver ingot;
//   - as a block it matches Spelunkery's iron ore in the same stone (hardness, resistance, sound, map colour,
//     note-block instrument, needs-tool, no XP).
// silver_depth (user's choice, 2026-12-22): silver lies deeper than iron. Ice and Fire put it at y -16 to 112,
// densest at y 48, right in the gap between vanilla iron's middle band (up to y 56) and its mountain band (from
// y 80), so in the first caves silver outnumbered iron, and its pickaxe outdoes iron's. The pack's placed feature
// (kubejs/data/iceandfire/worldgen/placed_feature/silver_ore.json) moves it to y -48 to 48, densest at y 0, same
// count. Around spawn (11x11 chunks): no silver above y 52, and at least a third of it below y 0 (Ice and Fire's
// placement: about 3%). Iron and silver per 32-block band are printed. NO_SILVER_DEPTH=1 bash tests/run.sh drops
// the override, as a control.
// no_zinc_ore (2.0.0): Create and its zinc left the pack. Spelunkery's zinc variants generate only with Create, and
// the pack's old zinc overrides are gone; no ore feature may still place a zinc ore, which would drop nothing.
// Names carry a zs/Zs prefix (sd/Sd in silver_depth): KubeJS server scripts share one scope. Inside an if block
// or a loop, names are let.
ServerEvents.loaded(event => {
  guarded('silver_variants', () => {
    const $ZsRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const $ZsRegs = Java.loadClass('net.minecraft.core.registries.Registries')
    const $ZsBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    const $ZsBlock = Java.loadClass('net.minecraft.world.level.block.Block')
    const $ZsStack = Java.loadClass('net.minecraft.world.item.ItemStack')
    const $ZsBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
    const $ZsTagKey = Java.loadClass('net.minecraft.tags.TagKey')
    const $ZsEnch = Java.loadClass('net.minecraft.world.item.enchantment.Enchantments')
    const zsServer = event.server, zsLevel = zsServer.overworld(), zsAccess = zsServer.registryAccess()
    const zsId = (reg, obj) => String(reg.getKey(obj))
    const zsItem = id => $ZsBI.ITEM.get($ZsRL.parse(id))
    const zsFeature = []
    zsAccess.registryOrThrow($ZsRegs.CONFIGURED_FEATURE).get($ZsRL.parse('iceandfire:silver_ore')).config().targetStates
      .forEach(ts => zsFeature.push(zsId($ZsBI.BLOCK, ts.state.getBlock())))
    const zsPick = id => new $ZsStack(zsItem(id))
    const zsSilk = zsPick('minecraft:iron_pickaxe')
    zsSilk.enchant(zsAccess.registryOrThrow($ZsRegs.ENCHANTMENT).getHolderOrThrow($ZsEnch.SILK_TOUCH), 1)
    const zsDrops = (state, tool) => {
      const got = {}
      $ZsBlock.getDrops(state, zsLevel, new $ZsBlockPos(0, 64, 0), null, null, tool).forEach(s => got[zsId($ZsBI.ITEM, s.getItem())] = true)
      return Object.keys(got).sort().join('+') || 'nothing'
    }
    // What the first smelting recipe that takes a stack makes.
    const zsSmelting = []
    zsServer.getRecipeManager().getRecipes().forEach(h => {
      if (zsId($ZsBI.RECIPE_TYPE, h.value().getType()) == 'minecraft:smelting') zsSmelting.push(h.value())
    })
    const zsSmelts = stack => {
      let out = 'none'
      zsSmelting.forEach(r => {
        if (out != 'none') return
        let hit = false
        r.getIngredients().forEach(ing => { if (!hit && ing.test(stack)) hit = true })
        if (hit) out = zsId($ZsBI.ITEM, r.getResultItem(zsAccess).getItem())
      })
      return out
    }
    // Hardness, blast resistance, sound, map colour, note-block instrument, needs-tool, and XP over 20 breaks.
    const $ZsSound = Java.loadClass('net.minecraft.world.level.block.SoundType')
    const zsBlockProps = id => {
      let b = $ZsBI.BLOCK.get($ZsRL.parse(id)), st = b.defaultBlockState(), p = new $ZsBlockPos(0, 64, 0), xp = 0
      let sound = '?'
      ;['STONE', 'TUFF', 'DEEPSLATE'].forEach(k => { if ($ZsSound[k] == st.getSoundType()) sound = k })
      for (let i = 0; i < 20; i++) xp += b.getExpDrop(st, zsLevel, p, null, null, zsPick('minecraft:iron_pickaxe'))
      return 'hardness ' + st.getDestroySpeed(zsLevel, p) + ', resistance ' + b.getExplosionResistance() + ', sound ' + sound +
        ', map ' + st.getMapColor(zsLevel, p).id + ', ' + st.instrument() + ', needs tool ' + st.requiresCorrectToolForDrops() + ', xp ' + xp
    }
    const zsProblems = [], zsLines = []
    const oreTag = $ZsTagKey.create($ZsRegs.BLOCK, $ZsRL.parse('c:ores/silver'))
    ;['granite', 'andesite', 'diorite', 'tuff'].forEach(stone => {
      let id = 'spelunkery:' + stone + '_silver_ore'
      let rl = $ZsRL.parse(id)
      if (!$ZsBI.BLOCK.containsKey(rl) || !$ZsBI.ITEM.containsKey(rl)) { zsProblems.push(id + ' not registered'); return }
      let state = $ZsBI.BLOCK.get(rl).defaultBlockState()
      let drop = zsDrops(state, zsPick('minecraft:iron_pickaxe')), silk = zsDrops(state, zsSilk)
      let tierOk = zsPick('minecraft:iron_pickaxe').isCorrectToolForDrops(state) && !zsPick('minecraft:stone_pickaxe').isCorrectToolForDrops(state)
      let smelt = zsSmelts(new $ZsStack(zsItem(id)))
      zsLines.push(stone + ': drops ' + drop + ', silk ' + silk + ', smelts to ' + smelt)
      if (!state['is(net.minecraft.tags.TagKey)'](oreTag)) zsProblems.push(id + ' not in c:ores/silver')
      if (zsFeature.indexOf(id) < 0) zsProblems.push(id + ' not in the silver ore feature')
      if (drop != 'iceandfire:raw_silver') zsProblems.push(id + ' drops ' + drop)
      if (silk != id) zsProblems.push(id + ' with silk touch drops ' + silk)
      if (!tierOk) zsProblems.push(id + ' tool tier is not iron')
      if (smelt != 'iceandfire:silver_ingot') zsProblems.push(id + ' smelts to ' + smelt)
      // The block itself behaves like Spelunkery's iron ore in the same stone (the silver ones are the pack's own).
      let sib = zsBlockProps('spelunkery:' + stone + '_iron_ore'), own = zsBlockProps(id)
      if (own != sib) zsProblems.push(id + ' is ' + own + ', ' + stone + ' iron ore is ' + sib)
    })
    report('silver_variants', zsProblems.length == 0, (zsProblems.length ? zsProblems.join('; ') + ' | ' : '') +
      'feature: ' + zsFeature.join(',').replace(/spelunkery:|_ore/g, '') + ' | ' + zsLines.join('; '))
  })
  guarded('silver_depth', () => {
    const $SdRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const $SdBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    const $SdHashMap = Java.loadClass('java.util.HashMap')
    const sdLevel = event.server.overworld()
    // Every overworld iron and silver ore block (vanilla, Ice and Fire, Spelunkery's variants) -> 'iron' or 'silver'.
    const sdMat = new $SdHashMap()
    $SdBI.BLOCK.keySet().forEach(rl => {
      let id = String(rl)
      if (/nether|blackstone|end_/.test(id)) return
      if (/[_:]silver_ore$/.test(id)) sdMat.put($SdBI.BLOCK.get(rl), 'silver')
      else if (/[_:]iron_ore$/.test(id)) sdMat.put($SdBI.BLOCK.get(rl), 'iron')
    })
    const sdIs = state => sdMat.containsKey(state.getBlock())
    const sdSpawn = sdLevel.getSharedSpawnPos(), sdCx0 = sdSpawn.getX() >> 4, sdCz0 = sdSpawn.getZ() >> 4, sdR = 5
    const sdBands = {}, sdTotal = { iron: 0, silver: 0 }
    let sdTop = -999, sdLow = 0
    for (let cx = sdCx0 - sdR; cx <= sdCx0 + sdR; cx++) for (let cz = sdCz0 - sdR; cz <= sdCz0 + sdR; cz++) {
      let chunk = sdLevel.getChunk(cx, cz), sections = chunk.getSections()
      for (let i = 0; i < sections.length; i++) {
        let section = sections[i]
        if (section.hasOnlyAir() || !section.maybeHas(sdIs)) continue
        let y0 = chunk.getSectionYFromSectionIndex(i) * 16
        for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
          let m = sdMat.get(section.getBlockState(x, y, z).getBlock())
          if (m == null) continue
          m = String(m)
          let band = Math.floor((y0 + y) / 32) * 32
          if (!sdBands[band]) sdBands[band] = { iron: 0, silver: 0 }
          sdBands[band][m]++
          sdTotal[m]++
          if (m == 'silver') {
            if (y0 + y > sdTop) sdTop = y0 + y
            if (y0 + y < 0) sdLow++
          }
        }
      }
    }
    // The feature centres veins at y 48 at most; a size-4 vein reaches a few blocks above its centre.
    const sdShare = sdTotal.silver ? sdLow / sdTotal.silver : 0
    const sdRows = Object.keys(sdBands).map(Number).sort((a, b) => a - b)
      .map(b => 'y ' + b + '..' + (b + 31) + ' ' + sdBands[b].iron + '/' + sdBands[b].silver)
    report('silver_depth', sdTotal.silver > 0 && sdTop <= 52 && sdShare >= 1 / 3,
      'highest silver at y ' + sdTop + ', ' + (100 * sdShare).toFixed(0) + '% of it below y 0 | ' +
      'iron/silver per band: ' + sdRows.join(', ') + ' | ' + sdTotal.iron + ' iron, ' + sdTotal.silver +
      ' silver in ' + (2 * sdR + 1) * (2 * sdR + 1) + ' chunks')
  })
  guarded('no_zinc_ore', () => {
    const $NzRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const $NzRegs = Java.loadClass('net.minecraft.core.registries.Registries')
    const $NzBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    const nzFeatures = event.server.registryAccess().registryOrThrow($NzRegs.CONFIGURED_FEATURE)
    const nzHits = []
    let nzOreFeatures = 0
    nzFeatures.keySet().forEach(rl => {
      let config = nzFeatures.get(rl).config()
      if (!config || !config.targetStates) return
      nzOreFeatures++
      config.targetStates.forEach(ts => {
        let block = String($NzBI.BLOCK.getKey(ts.state.getBlock()))
        if (block.indexOf('zinc') >= 0) nzHits.push(rl + ' places ' + block)
      })
    })
    report('no_zinc_ore', nzOreFeatures > 0 && nzHits.length == 0, nzOreFeatures + ' ore features; placing a zinc ore: ' +
      (nzHits.join('; ') || 'none'))
  })
})
