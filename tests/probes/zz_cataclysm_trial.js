// Measurements for L_Ender's Cataclysm and Artifacts, written to decide how they came into the pack (2.0.0; Relics
// and Reliquified L_Ender's Cataclysm were tried first). Run: PROBES=cataclysm_trial bash tests/run.sh, with
// TRY_CONFIG=<dir holding cataclysm-common.toml> to measure other boss multipliers, or TRY_MODS for other versions.
// It prints [PROBE] lines:
// - cata_mods: the versions that loaded.
// - cata_config: each boss's multipliers and damage caps as the config set them.
// - cata_boss: every Cataclysm mob with 100+ health as created (the config's multipliers apply in its constructor):
//   health, attack, armor, and the health a player's 100-damage hit takes, then a second one at once (the caps).
// - cata_hits: health lost to one hit, per armor set, plain / Protection IV on all four pieces, at Normal and Hard:
//   Ice and Fire dragons (melee, breath) and the Cataclysm bosses' melee (their attack attribute). Lowest of four
//   hits, so Apothic Attributes' 5% crits don't show.
// - curio_slots, curio_items: the player's Curios slots, and per slot the trial mods' items that fit it.
// - art_loot: how often a roll of each vanilla chest table Artifacts adds to holds an artifact, and the commonest.
// - art_campsites: a 12x12-chunk area near spawn generated for the scan (campsites, mimics).
// - cata_structures: for each Cataclysm structure set, the starts within 4 km of spawn (0,0 in the Nether and End),
//   and for the cells without one, the biome there (a No Man's Land biome means NML took the spot).
// - cata_lootr, cata_blocks, cata_mobs, cata_boss_placed: the nearest start of several structures, generated and
//   kept loaded; around tick 90 their containers (vanilla ones and Lootr's), other block entities, mobs and bosses.
// Names carry a Ct prefix: KubeJS server scripts share one scope.
const $CtRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $CtReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $CtRegs = Java.loadClass('net.minecraft.core.registries.Registries')
const $CtResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $CtStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $CtUUID = Java.loadClass('java.util.UUID')
const $CtProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $CtServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $CtClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $CtFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $CtAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
const $CtSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
const $CtDifficulty = Java.loadClass('net.minecraft.world.Difficulty')
const $CtLevel = Java.loadClass('net.minecraft.world.level.Level')
const $CtHeight = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const $CtQuart = Java.loadClass('net.minecraft.core.QuartPos')
const $CtAABB = Java.loadClass('net.minecraft.world.phys.AABB')
const CT = { tick: 0, gen: [], done: false, on: false }
const CT_RADIUS = 4000 // blocks around spawn searched for structure starts

function ctOut(s) { console.info('[PROBE] ' + s) }
function ctTry(name, fn) {
  try { fn() } catch (e) {
    ctOut(name + ': ERROR ' + e)
    let j = e.javaException
    if (j && j.getStackTrace) { let f = j.getStackTrace(); for (let i = 0; i < f.length && i < 10; i++) ctOut('    at ' + f[i]) }
  }
}
function ctRound(x) { return Math.round(x * 10) / 10 }
function ctItem(id) { return new $CtStack($CtReg.ITEM.get($CtRL.parse(id)), 1) }
function ctEnchant(server, stack, id, lvl) {
  let key = $CtResourceKey.create($CtRegs.ENCHANTMENT, $CtRL.parse(id))
  stack.enchant(server.registryAccess().lookupOrThrow($CtRegs.ENCHANTMENT).getOrThrow(key), lvl)
}
function ctPlayer(server, name) {
  let level = server.overworld()
  let p = new $CtServerPlayer(server, level, new $CtProfile($CtUUID.randomUUID(), name), $CtClientInfo.createDefault())
  p.connection = $CtFakePlayers.getMinecraft(level).connection
  return p
}
// server.getLevel(key) is ambiguous under KubeJS, so find the level by its key.
function ctDim(server, key) {
  let found = null, want = String(key.location())
  server.getAllLevels().forEach(l => { if (String(l.dimension) == want || String(l.dimension).indexOf(want + ']') >= 0) found = l })
  return found
}
// A loot table key as its ID ('none' when there is none); String() because comparing a ResourceKey with null throws.
function ctTable(key) {
  let s = String(key)
  if (s == 'null') return 'none'
  let i = s.lastIndexOf(' / ') // "ResourceKey[minecraft:loot_table / artifacts:chests/campsite_chest]"
  return i < 0 ? s : s.substring(i + 3, s.length - 1)
}
function ctAttr(e, holder) { let a = e.getAttribute(holder); return a == null ? null : a.getValue() }

function ctMods() {
  ctOut('cata_mods: ' + ['cataclysm', 'lionfishapi', 'relics', 'octolib', 'reliquified_lenders_cataclysm', 'curios', 'lootr', 'iceandfire']
    .map(id => { return id + ' ' + (Platform.isLoaded(id) ? Platform.getInfo(id).getVersion() : 'absent') }).join(', '))
}

function ctConfig() {
  ;['AncientRemnant', 'EnderGuardian', 'Harbinger', 'Ignis', 'Leviathan', 'Maledictus', 'NetheriteMonstrosity', 'Scylla',
    'Clawdian', 'EnderGolem', 'Kobolediator', 'Prowler', 'Wadjet', 'Aptrgangr', 'AmethystCrab'].forEach(n => ctTry('cata_config ' + n, () => {
    let c = Java.loadClass('com.github.L_Ender.cataclysm.config.CMCommonConfig$' + n)
    let f = k => { try { let v = c[k]; return v === undefined ? '-' : String(v) } catch (e) { return '-' } }
    ctOut('cata_config ' + n + ': health x' + f('healthMultiplier') + ', attack x' + f('attackMultiplier') + ', hit cap ' + f('damageCap') +
      ', per second ' + f('dpsCap') + ', range ' + f('rangeCap') + ', heal ' + f('natureHeal'))
  }))
}

// Every Cataclysm mob with 100+ health, created but never added to the world.
function ctBosses(server) {
  let level = server.overworld(), list = []
  $CtReg.ENTITY_TYPE.keySet().forEach(rl => {
    if (rl.getNamespace() != 'cataclysm') return
    ctTry('cata_boss ' + rl, () => {
      let e = $CtReg.ENTITY_TYPE.get(rl).create(level)
      if (e == null || typeof e.getMaxHealth !== 'function' || e.getMaxHealth() < 100) return
      list.push({ id: String(rl.getPath()), e: e })
    })
  })
  let p = ctPlayer(server, 'CtHitter')
  list.forEach(b => ctTry('cata_boss ' + b.id, () => {
    let e = b.e
    e.setPos(0, 300, 0); p.setPos(0, 300, 0)
    let hits = []
    for (let i = 0; i < 2; i++) {
      e.invulnerableTime = 0
      let h = e.getHealth()
      e.attack(level.damageSources().playerAttack(p), 100)
      hits.push(ctRound(h - e.getHealth()))
    }
    let atk = ctAttr(e, $CtAttributes.ATTACK_DAMAGE)
    b.atk = atk
    ctOut('cata_boss ' + b.id + ': health ' + ctRound(e.getMaxHealth()) + ', attack ' + (atk == null ? '-' : ctRound(atk)) +
      ', armor ' + ctRound(ctAttr(e, $CtAttributes.ARMOR) || 0) + '; a 100 hit took ' + hits[0] + ', another at once ' + hits[1])
  }))
  return list
}

// Health a wearer loses to one hit, per armor set. The wearer is a skeleton (no armor of its own, 1000 max health so
// no hit kills): a new test player can't be hurt for its first 60 ticks. Worn armor only counts once the wearer ticks,
// so each piece's attribute modifiers are applied here by hand. Difficulty scaling, which only players get, is done
// as Player.hurt does it for damage from a mob: Normal x1, Hard x1.5.
function ctHits(server, bosses) {
  let level = server.overworld()
  let sets = [['none', []], ['iron', ['minecraft:iron_']], ['diamond', ['minecraft:diamond_']], ['netherite', ['minecraft:netherite_']],
    ['dragonsteel', ['iceandfire:dragonsteel_fire_']]]
  let pieces = [[$CtSlot.HEAD, 'helmet'], [$CtSlot.CHEST, 'chestplate'], [$CtSlot.LEGS, 'leggings'], [$CtSlot.FEET, 'boots']]
  let wearer = (prefix, ench) => {
    let t = $CtReg.ENTITY_TYPE.get($CtRL.parse('minecraft:skeleton')).create(level)
    t.getAttribute($CtAttributes.MAX_HEALTH).setBaseValue(1000)
    if (prefix) pieces.forEach(pc => {
      let s = ctItem(prefix + pc[1])
      if (ench) ctEnchant(server, s, ench, 4)
      t.setItemSlot(pc[0], s)
      s.getAttributeModifiers().modifiers().forEach(en => {
        if (en.slot().test(pc[0])) t.getAttribute(en.attribute()).addTransientModifier(en.modifier())
      })
    })
    return t
  }
  // Lowest of four hits: Apothic Attributes gives every mob a 5% chance to crit for x1.5, which would add noise.
  let taken = (t, src, amt) => {
    let low = null
    for (let i = 0; i < 4; i++) { t.invulnerableTime = 0; t.setHealth(1000); t.attack(src, amt); let d = 1000 - t.getHealth(); if (low == null || d < low) low = d }
    t.setHealth(1000); return ctRound(low)
  }
  let hard = false
  let row = (label, src, amt, extra) => {
    let a0 = hard ? amt * 1.5 : amt
    let cells = sets.map(s => {
      let a = taken(wearer(s[1][0], null), src, a0)
      if (!s[1][0]) return s[0] + ' ' + a
      return s[0] + ' ' + a + '/' + taken(wearer(s[1][0], 'minecraft:protection'), src, a0)
    })
    if (extra) cells.push('netherite+FireProtIV ' + taken(wearer('minecraft:netherite_', 'minecraft:fire_protection'), src, a0))
    let w = wearer('minecraft:netherite_', null)
    ctOut('cata_hits ' + label + ' (' + ctRound(a0) + '): ' + cells.join(' | ') + (label.indexOf('fire_dragon 55d melee') == 0 ? '  [netherite wearer armor ' +
      ctRound(ctAttr(w, $CtAttributes.ARMOR)) + ', toughness ' + ctRound(ctAttr(w, $CtAttributes.ARMOR_TOUGHNESS)) + ']' : ''))
  }
  let dragon = (type, age) => {
    let d = $CtReg.ENTITY_TYPE.get($CtRL.parse('iceandfire:' + type)).create(level)
    d.setAgeInDays(age); d.refreshDirtyAttributes()
    return d
  }
  let $IafDmg = Java.loadClass('com.iafenvoy.iceandfire.registry.IafDamageTypes')
  ;[false, true].forEach(h => {
    hard = h
    ctOut('cata_hits difficulty ' + (h ? 'Hard' : 'Normal') + ' (plain/Protection IV)')
    ;[['fire_dragon', 55], ['fire_dragon', 115]].forEach(da => ctTry('cata_hits dragon', () => {
      let d = dragon(da[0], da[1])
      ctOut('cata_hits ' + da[0] + ' age ' + da[1] + ': stage ' + d.getDragonStage() + ', health ' + ctRound(d.getMaxHealth()) +
        ', attack ' + ctRound(ctAttr(d, $CtAttributes.ATTACK_DAMAGE)) + ', armor ' + ctRound(ctAttr(d, $CtAttributes.ARMOR)))
      row(da[0] + ' ' + da[1] + 'd melee', level.damageSources().mobAttack(d), ctAttr(d, $CtAttributes.ATTACK_DAMAGE), false)
      row(da[0] + ' ' + da[1] + 'd breath', $IafDmg.causeDragonFireDamage(d), d.getDragonStage() * 2.0, true)
    }))
    ctTry('cata_hits lightning', () => {
      let d = dragon('lightning_dragon', 115)
      row('lightning_dragon 115d breath', $IafDmg.causeDragonLightningDamage(d), d.getDragonStage() * 3.5, false)
    })
    // Each boss's melee as the config has it, and, when its attack multiplier isn't 1, as it would be at 1.
    let main = { ancient_remnant: 'AncientRemnant', ender_guardian: 'EnderGuardian', the_harbinger: 'Harbinger', ignis: 'Ignis',
      the_leviathan: 'Leviathan', maledictus: 'Maledictus', netherite_monstrosity: 'NetheriteMonstrosity', scylla: 'Scylla' }
    bosses.filter(b => main[b.id] && b.atk != null).forEach(b => ctTry('cata_hits ' + b.id, () => {
      let mult = Number(Java.loadClass('com.github.L_Ender.cataclysm.config.CMCommonConfig$' + main[b.id]).attackMultiplier)
      if (mult != 1) row(b.id + ' melee at x1', level.damageSources().mobAttack(b.e), b.atk / mult, false)
      row(b.id + ' melee at x' + mult, level.damageSources().mobAttack(b.e), b.atk, false)
    }))
  })
}

// The player's Curios slots, and per slot the trial mods' items that fit it.
const CT_CURIO_MODS = ['artifacts', 'cataclysm', 'relics', 'reliquified_lenders_cataclysm', 'trinketsandbaubles']
function ctCurios(server) {
  let p = ctPlayer(server, 'CtCurios')
  let $Curios = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
  let slots = []
  $Curios.getCuriosInventory(p).get().getCurios().forEach((k, h) => slots.push(k + ' ' + h.getSlots()))
  slots.sort()
  ctOut('curio_slots: ' + slots.join(', '))
  let bySlot = {}
  $CtReg.ITEM.keySet().forEach(rl => {
    if (CT_CURIO_MODS.indexOf(String(rl.getNamespace())) < 0) return
    $Curios.getItemStackSlots(new $CtStack($CtReg.ITEM.get(rl), 1), p).keySet().forEach(k => {
      k = String(k); (bySlot[k] = bySlot[k] || []).push(String(rl))
    })
  })
  Object.keys(bySlot).sort().forEach(k => ctOut('curio_items ' + k + ' (' + bySlot[k].length + '): ' + bySlot[k].sort().join(' ')))
}

// How often a chest roll holds an artifact (Artifacts adds them to these vanilla tables with loot modifiers).
const CT_ART_TABLES = ['simple_dungeon', 'abandoned_mineshaft', 'stronghold_corridor', 'desert_pyramid', 'jungle_temple',
  'shipwreck_treasure', 'buried_treasure', 'underwater_ruin_big', 'ruined_portal', 'igloo_chest', 'pillager_outpost',
  'woodland_mansion', 'ancient_city', 'nether_bridge', 'bastion_treasure', 'end_city_treasure']
function ctArtifactLoot(server) {
  let level = server.overworld(), n = 300
  let $Builder = Java.loadClass('net.minecraft.world.level.storage.loot.LootParams$Builder')
  let $Params = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParams')
  let $Sets = Java.loadClass('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')
  let $Vec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
  let tables = CT_ART_TABLES.map(t => 'minecraft:chests/' + t).concat(['artifacts:chests/campsite_chest', 'artifacts:chests/campsite_barrel'])
  tables.forEach(t => ctTry('art_loot ' + t, () => {
    let table = server.reloadableRegistries().getLootTable($CtResourceKey.create($CtRegs.LOOT_TABLE, $CtRL.parse(t)))
    let hits = 0, items = {}
    for (let i = 0; i < n; i++) {
      let got = false
      table.getRandomItems(new $Builder(level).withParameter($Params.ORIGIN, new $Vec3(0, 64, 0)).create($Sets.CHEST)).forEach(s => {
        let id = String($CtReg.ITEM.getKey(s.getItem()))
        if (id.indexOf('artifacts:') != 0) return
        got = true; items[id] = (items[id] || 0) + 1
      })
      if (got) hits++
    }
    let top = Object.keys(items).sort((a, b) => items[b] - items[a]).slice(0, 4).map(k => k.replace('artifacts:', '') + ' ' + items[k])
    ctOut('art_loot ' + t.replace('minecraft:chests/', '') + ': ' + Math.round(100 * hits / n) + '% of ' + n + ' rolls' + (top.length ? ' (' + top.join(', ') + ')' : ''))
  }))
}

// A square of chunks near spawn, generated and kept loaded like the structures, to count Artifacts' underground
// campsites (their chests and barrels, Lootr's or not) and mimics at the scan.
function ctCampsites(server) {
  let level = server.overworld(), s = level.getSharedSpawnPos(), r = 6
  let cx0 = (s.getX() >> 4) + 20, cz0 = s.getZ() >> 4, chunks = []
  for (let cx = cx0 - r; cx < cx0 + r; cx++) for (let cz = cz0 - r; cz < cz0 + r; cz++) chunks.push([cx, cz])
  chunks.forEach(c => { level.getChunk(c[0], c[1]); level.setChunkForced(c[0], c[1], true) })
  let $Box = Java.loadClass('net.minecraft.world.level.levelgen.structure.BoundingBox')
  let box = new $Box((cx0 - r) << 4, -64, (cz0 - r) << 4, ((cx0 + r) << 4) - 1, 320, ((cz0 + r) << 4) - 1)
  CT.gen.push({ id: 'campsite area', level: level, box: box, chunks: chunks, d: 0, tables: true })
  ctOut('art_campsites: generated ' + chunks.length + ' chunks around ' + box.getCenter().toShortString())
}

// Like /locate: for each placement cell of a Cataclysm structure set within CT_RADIUS, does a structure start there?
function ctStructures(server) {
  let access = server.registryAccess()
  let sets = access.registryOrThrow($CtRegs.STRUCTURE_SET)
  let found = []
  sets.keySet().forEach(rl => {
    if (rl.getNamespace() != 'cataclysm') return
    ctTry('cata_structures ' + rl, () => {
      let name = String(rl.getPath())
      let level = (name == 'burning_arena' || name == 'soul_black_smith') ? ctDim(server, $CtLevel.NETHER)
        : name == 'ruined_citadel' ? ctDim(server, $CtLevel.END) : server.overworld()
      let set = sets.get(rl), placement = set.placement(), spacing = placement.spacing()
      let src = level.getChunkSource(), state = src.getGeneratorState(), gen = src.getGenerator(), rnd = src.randomState()
      let seed = state.getLevelSeed()
      let centre = level == server.overworld() ? level.getSharedSpawnPos() : new (Java.loadClass('net.minecraft.core.BlockPos'))(0, 64, 0)
      let n = Math.ceil(CT_RADIUS / (spacing * 16)), seen = {}, cells = 0, excluded = 0, starts = {}, miss = {}
      for (let cx = -n; cx <= n; cx++) for (let cz = -n; cz <= n; cz++) {
        let p = placement.getPotentialStructureChunk(seed, (centre.getX() >> 4) + cx * spacing, (centre.getZ() >> 4) + cz * spacing)
        let key = p.x + ',' + p.z
        if (seen[key]) continue
        seen[key] = true
        let bx = p.getMiddleBlockX(), bz = p.getMiddleBlockZ()
        if (Math.hypot(bx - centre.getX(), bz - centre.getZ()) > CT_RADIUS) continue
        cells++
        if (!placement.isStructureChunk(state, p.x, p.z)) { excluded++; continue }
        let here = null
        set.structures().forEach(entry => {
          if (here) return
          let res = String(level.structureManager().checkStructurePresence(p, entry.structure().value(), placement, false))
          if (res == 'START_PRESENT' || res == 'CHUNK_LOAD_NEEDED') here = entry.structure()
        })
        if (here) {
          let sid = String(here.unwrapKey().get().location().getPath())
          starts[sid] = (starts[sid] || 0) + 1
          found.push({ id: sid, level: level, p: p, s: here.value(), d: Math.round(Math.hypot(bx - centre.getX(), bz - centre.getZ())) })
        } else {
          let y = level == server.overworld() ? gen.getBaseHeight(bx, bz, $CtHeight.WORLD_SURFACE_WG, level, rnd) : 64
          let b = String(gen.getBiomeSource().getNoiseBiome($CtQuart.fromBlock(bx), $CtQuart.fromBlock(y), $CtQuart.fromBlock(bz), rnd.sampler()).unwrapKey().get().location())
          miss[b] = (miss[b] || 0) + 1
        }
      }
      let missList = Object.keys(miss).sort((a, b) => miss[b] - miss[a]).map(b => b + ' ' + miss[b])
      let nml = Object.keys(miss).filter(b => b.indexOf('nomansland:') == 0).reduce((s, b) => s + miss[b], 0)
      ctOut('cata_structures ' + name + ' (spacing ' + spacing + ' chunks): ' + cells + ' cells, ' + excluded + ' excluded by placement, starts ' +
        JSON.stringify(starts) + '; no start in ' + (cells - excluded - Object.keys(starts).reduce((s, k) => s + starts[k], 0)) +
        ' (NML biome there: ' + nml + '): ' + missList.slice(0, 12).join(', '))
    })
  })
  return found
}

// Generate the nearest start of the first of the given structures that has one, fully, and keep its chunks loaded
// for the scan at tick 90.
function ctGenerate(found, ids) {
  let pick = null
  ids.forEach(id => { if (!pick) pick = found.filter(f => f.id == id).sort((a, b) => a.d - b.d)[0] || null })
  if (!pick) { ctOut('cata_lootr: no ' + ids.join('/') + ' within ' + CT_RADIUS + ' blocks'); return }
  let level = pick.level
  let start = level.getChunk(pick.p.x, pick.p.z).getStartForStructure(pick.s)
  if (start == null || !start.isValid()) { ctOut('cata_lootr ' + pick.id + ': no start in its chunk after generating it'); return }
  let box = start.getBoundingBox(), chunks = []
  for (let cx = box.minX() >> 4; cx <= box.maxX() >> 4; cx++) for (let cz = box.minZ() >> 4; cz <= box.maxZ() >> 4; cz++) chunks.push([cx, cz])
  if (chunks.length > 300) { ctOut('cata_lootr ' + pick.id + ': ' + chunks.length + ' chunks, too big; skipped'); return }
  chunks.forEach(c => { level.getChunk(c[0], c[1]); level.setChunkForced(c[0], c[1], true) })
  CT.gen.push({ id: pick.id, level: level, box: box, chunks: chunks, d: pick.d })
  ctOut('cata_lootr ' + pick.id + ': generated ' + chunks.length + ' chunks at ' + box.getCenter().toShortString() + ' (' + pick.d + ' blocks out)')
}

function ctScan() {
  CT.gen.forEach(g => ctTry('cata_lootr ' + g.id, () => {
    let tally = {}, errors = {}, other = {}
    g.chunks.forEach(c => {
      let ents = g.level.getChunkSource().getChunkNow(c[0], c[1])
      if (ents == null) { tally['(chunk not loaded)'] = (tally['(chunk not loaded)'] || 0) + 1; return }
      ents.getBlockEntities().values().forEach(be => {
        let id = '?'
        try {
          if (!g.box.isInside(be.getBlockPos())) return
          id = String($CtReg.BLOCK_ENTITY_TYPE.getKey(be.getType()))
          let lootr = id.indexOf('lootr:') == 0
          let hasLoot = typeof be.getLootTable === 'function'
          if (!lootr && !hasLoot) { other[id] = (other[id] || 0) + 1; return }
          // String(): comparing a ResourceKey with null throws inside Rhino.
          let k = lootr ? id : id + (String(be.getLootTable()) != 'null' ? ' with loot table' : ' without')
          if (g.tables) k = id + ' ' + ctTable(lootr ? be.getInfoLootTable() : be.getLootTable())
          tally[k] = (tally[k] || 0) + 1
        } catch (e) { let k = id + ': ' + e; errors[k] = (errors[k] || 0) + 1 }
      })
    })
    ctOut('cata_lootr ' + g.id + ': ' + JSON.stringify(tally) + (Object.keys(errors).length ? ' errors ' + JSON.stringify(errors) : ''))
    ctOut('cata_blocks ' + g.id + ': ' + JSON.stringify(other))
  }))
  CT.gen.forEach(g => ctTry('cata_mobs ' + g.id, () => {
    let mobs = {}
    g.level.getEntities(null, $CtAABB.of(g.box).inflate(8)).forEach(e => {
      let id = String(e.getType()) // KubeJS's getType() is already the ID
      if (id == 'minecraft:item' || id == 'minecraft:experience_orb') return
      if (g.tables && id.indexOf('artifacts:') != 0) return
      mobs[id] = (mobs[id] || 0) + 1
      if (/^cataclysm:(netherite_monstrosity|the_harbinger|ignis|the_leviathan|ender_guardian|ancient_remnant|maledictus|scylla)$/.test(id))
        ctOut('cata_boss_placed ' + g.id + ': ' + id + ' at ' + e.blockPosition().toShortString() + ', entity ' + e.getId())
    })
    ctOut('cata_mobs ' + g.id + ': ' + JSON.stringify(mobs))
    g.chunks.forEach(c => g.level.setChunkForced(c[0], c[1], false))
  }))
}

ServerEvents.loaded(event => {
  if (!Platform.isLoaded('cataclysm')) { ctOut('cata_trial: Cataclysm not loaded, nothing to do'); return }
  CT.on = true
  let server = event.server, t0 = Date.now()
  ctTry('cata_mods', () => ctMods())
  ctTry('cata_config', () => ctConfig())
  let bosses = []
  ctTry('cata_boss', () => { bosses = ctBosses(server) })
  ctTry('cata_hits', () => ctHits(server, bosses))
  ctTry('curios', () => ctCurios(server))
  if (Platform.isLoaded('artifacts')) { ctTry('art_loot', () => ctArtifactLoot(server)); ctTry('art_campsites', () => ctCampsites(server)) }
  let found = []
  ctTry('cata_structures', () => { found = ctStructures(server) })
  // Structures whose files set loot tables (Lootr's to convert), then the lairs without any, for the bosses.
  ;[['frosted_prison', 'cursed_pyramid', 'acropolis', 'sunken_city'], ['amethyst_nest'], ['abandoned_spire', 'abandoned_temple', 'abandoned_village'],
    ['ruined_citadel'], ['ancient_factory'], ['soul_black_smith', 'burning_arena']].forEach(ids => ctTry('cata_lootr', () => ctGenerate(found, ids)))
  ctTry('cata_lootr', () => ctGenerate(found, ['desert_occupied_village']))
  ctOut('cata_trial: setup took ' + Math.round((Date.now() - t0) / 1000) + ' s')
})

ServerEvents.tick(event => {
  if (!CT.on || CT.done || ++CT.tick < 90) return
  CT.done = true
  ctScan()
  ctOut('cata_trial: done')
})
