// Test server only. Create's zinc and Ice and Fire's silver get Spelunkery's stone variants (user's request,
// 2026-12-13). Spelunkery ships granite/andesite/diorite/tuff zinc ores for Create, but Create's own zinc_ore
// feature won the datapack order and the variants dropped stone; its silver variants exist only with Oreganized.
// The pack: kubejs/startup_scripts/spelunkery_silver_ores.js registers the silver ones; kubejs/data overrides
// create:zinc_ore and iceandfire:silver_ore (features), the eight loot tables, and adds smelting for the silver
// variants and Create crushing for the zinc ones.
// zinc_silver_variants, for each of the eight variant blocks:
//   - it is registered, with an item, and is in c:ores/<metal>;
//   - the loaded ore feature places it in its stone;
//   - mined with an iron pickaxe it drops the raw metal (create:raw_zinc, iceandfire:raw_silver), needs at least
//     that tier (iron, as Ice and Fire's silver ore and Create's zinc ore), and with silk touch drops itself;
//   - it smelts to the ingot, and Create crushes it to the crushed raw metal;
//   - as a block it matches Spelunkery's iron ore in the same stone (hardness, resistance, sound, map colour,
//     note-block instrument, needs-tool, no XP).
// Names carry a zs/Zs prefix: KubeJS server scripts share one scope. Inside an if block or a loop, names are let.
ServerEvents.loaded(event => {
  guarded('zinc_silver_variants', () => {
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
    const zsFeature = id => {
      const out = []
      zsAccess.registryOrThrow($ZsRegs.CONFIGURED_FEATURE).get($ZsRL.parse(id)).config().targetStates.forEach(ts => out.push(zsId($ZsBI.BLOCK, ts.state.getBlock())))
      return out
    }
    const zsFeatures = { zinc: zsFeature('create:zinc_ore'), silver: zsFeature('iceandfire:silver_ore') }
    const zsPick = id => new $ZsStack(zsItem(id))
    const zsSilk = zsPick('minecraft:iron_pickaxe')
    zsSilk.enchant(zsAccess.registryOrThrow($ZsRegs.ENCHANTMENT).getHolderOrThrow($ZsEnch.SILK_TOUCH), 1)
    const zsDrops = (state, tool) => {
      const got = {}
      $ZsBlock.getDrops(state, zsLevel, new $ZsBlockPos(0, 64, 0), null, null, tool).forEach(s => got[zsId($ZsBI.ITEM, s.getItem())] = true)
      return Object.keys(got).sort().join('+') || 'nothing'
    }
    // What each recipe of a type makes from a stack (first match), e.g. 'minecraft:smelting'.
    const zsRecipes = {}
    zsServer.getRecipeManager().getRecipes().forEach(h => {
      let t = zsId($ZsBI.RECIPE_TYPE, h.value().getType())
      if (t == 'minecraft:smelting' || t == 'create:crushing') (zsRecipes[t] = zsRecipes[t] || []).push(h.value())
    })
    const zsMakes = (type, stack) => {
      let out = 'none'
      ;(zsRecipes[type] || []).forEach(r => {
        if (out != 'none') return
        let hit = false
        r.getIngredients().forEach(ing => { if (!hit && ing.test(stack)) hit = true })
        if (hit) out = zsId($ZsBI.ITEM, r.getResultItem(zsAccess).getItem())
      })
      return out
    }
    const WANT = {
      zinc: { raw: 'create:raw_zinc', ingot: 'create:zinc_ingot', crushed: 'create:crushed_raw_zinc', tier: 'minecraft:iron_pickaxe', below: 'minecraft:stone_pickaxe' },
      silver: { raw: 'iceandfire:raw_silver', ingot: 'iceandfire:silver_ingot', crushed: 'create:crushed_raw_silver', tier: 'minecraft:iron_pickaxe', below: 'minecraft:stone_pickaxe' }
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
    ;['zinc', 'silver'].forEach(metal => {
      let w = WANT[metal]
      let oreTag = $ZsTagKey.create($ZsRegs.BLOCK, $ZsRL.parse('c:ores/' + metal))
      ;['granite', 'andesite', 'diorite', 'tuff'].forEach(stone => {
        let id = 'spelunkery:' + stone + '_' + metal + '_ore'
        let rl = $ZsRL.parse(id)
        if (!$ZsBI.BLOCK.containsKey(rl) || !$ZsBI.ITEM.containsKey(rl)) { zsProblems.push(id + ' not registered'); return }
        let state = $ZsBI.BLOCK.get(rl).defaultBlockState()
        let stack = new $ZsStack(zsItem(id))
        let drop = zsDrops(state, zsPick('minecraft:iron_pickaxe')), silk = zsDrops(state, zsSilk)
        let tierOk = zsPick(w.tier).isCorrectToolForDrops(state) && !zsPick(w.below).isCorrectToolForDrops(state)
        let smelt = zsMakes('minecraft:smelting', stack), crush = zsMakes('create:crushing', stack)
        zsLines.push(stone + ' ' + metal + ': drops ' + drop + ', silk ' + silk + ', smelts to ' + smelt + ', crushes to ' + crush)
        if (!state['is(net.minecraft.tags.TagKey)'](oreTag)) zsProblems.push(id + ' not in c:ores/' + metal)
        if (zsFeatures[metal].indexOf(id) < 0) zsProblems.push(id + ' not in the ' + metal + ' ore feature')
        if (drop != w.raw) zsProblems.push(id + ' drops ' + drop)
        if (silk != id) zsProblems.push(id + ' with silk touch drops ' + silk)
        if (!tierOk) zsProblems.push(id + ' tool tier is not ' + w.tier)
        if (smelt != w.ingot) zsProblems.push(id + ' smelts to ' + smelt)
        if (crush != w.crushed) zsProblems.push(id + ' crushes to ' + crush)
        // The block itself behaves like Spelunkery's iron ore in the same stone (the silver ones are the pack's own).
        let sib = zsBlockProps('spelunkery:' + stone + '_iron_ore'), own = zsBlockProps(id)
        if (own != sib) zsProblems.push(id + ' is ' + own + ', ' + stone + ' iron ore is ' + sib)
      })
    })
    report('zinc_silver_variants', zsProblems.length == 0, (zsProblems.length ? zsProblems.join('; ') + ' | ' : '') +
      'features: zinc ' + zsFeatures.zinc.join(',').replace(/spelunkery:|_ore/g, '') + '; silver ' +
      zsFeatures.silver.join(',').replace(/spelunkery:|_ore/g, '') + ' | ' + zsLines.join('; '))
  })
})

// spelunkery_variants_crush (2026-12-13, the pack's kubejs/server_scripts/spelunkery_ore_crushing.js): Create crushes
// every Spelunkery stone-variant ore, to the same main product as the plain ore it copies (the stone ore; for tuff and
// smooth basalt variants the deepslate ore). Spelunkery's own crushing recipes sit in the pre-1.21 folder and never load.
ServerEvents.loaded(event => {
  guarded('spelunkery_variants_crush', () => {
    const $CvRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const $CvBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    const $CvStack = Java.loadClass('net.minecraft.world.item.ItemStack')
    const cvServer = event.server, cvAccess = cvServer.registryAccess()
    const cvCrushing = []
    cvServer.getRecipeManager().getRecipes().forEach(h => {
      if (String($CvBI.RECIPE_TYPE.getKey(h.value().getType())) == 'create:crushing') cvCrushing.push(h)
    })
    // The first crushing recipe that takes an item: '<recipe id> -> <main product>', or null.
    const cvCrush = id => {
      let stack = new $CvStack($CvBI.ITEM.get($CvRL.parse(id))), out = null
      cvCrushing.forEach(h => {
        if (out) return
        let hit = false
        h.value().getIngredients().forEach(ing => { if (!hit && ing.test(stack)) hit = true })
        if (hit) out = { recipe: String(h.id()), product: String($CvBI.ITEM.getKey(h.value().getResultItem(cvAccess).getItem())) }
      })
      return out
    }
    const cvProblems = []
    let cvChecked = 0
    $CvBI.ITEM.keySet().forEach(rl => {
      let id = String(rl)
      let m = id.match(/^spelunkery:(granite|andesite|diorite|tuff|calcite|sandstone|smooth_basalt)_([a-z_]+)_ore$/)
      if (!m) return
      cvChecked++
      let got = cvCrush(id)
      let plainPath = (m[1] == 'tuff' || m[1] == 'smooth_basalt' ? 'deepslate_' : '') + m[2] + '_ore'
      let plain = null
      ;['minecraft', 'create', 'iceandfire'].forEach(ns => { if (!plain && $CvBI.ITEM.containsKey($CvRL.parse(ns + ':' + plainPath))) plain = ns + ':' + plainPath })
      let want = plain ? cvCrush(plain) : null
      if (!got) cvProblems.push(id + ' cannot be crushed')
      else if (!want) cvProblems.push(id + ': no crushing for its plain ore ' + (plain || plainPath))
      else if (got.product != want.product) cvProblems.push(id + ' crushes to ' + got.product + ', ' + plain + ' to ' + want.product)
    })
    report('spelunkery_variants_crush', cvChecked > 0 && cvProblems.length == 0, cvChecked + ' Spelunkery stone-variant ores' +
      (cvProblems.length ? '; ' + cvProblems.join('; ') : ', each crushed by Create to its plain ore\'s product'))
  })
})
