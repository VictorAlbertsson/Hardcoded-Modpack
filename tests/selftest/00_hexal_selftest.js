// priority: 10
// Hardcoded: automated checks for the Hexal fixes (and the progress-advancement scripts, once the quest triggers, they share a pack with).
// Test server only; never part of the pack. Once the server is running it prints one "[SELFTEST]"
// line per check to the KubeJS server log, then stops the server.
// Note: KubeJS's Rhino ignores re-assignment of a const declared inside a loop, so loops use let.

const $ArrayList = Java.loadClass('java.util.ArrayList')
const $UUID = Java.loadClass('java.util.UUID')
const $FutureTask = Java.loadClass('java.util.concurrent.FutureTask')
const $GameProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $Block = Java.loadClass('net.minecraft.world.level.block.Block')
const $BuiltInRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $Registries = Java.loadClass('net.minecraft.core.registries.Registries')
const $BiomeTags = Java.loadClass('net.minecraft.tags.BiomeTags')
const $Decoration = Java.loadClass('net.minecraft.world.level.levelgen.GenerationStep$Decoration')
const $ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $Items = Java.loadClass('net.minecraft.world.item.Items')
const $InteractionHand = Java.loadClass('net.minecraft.world.InteractionHand')
const $FakePlayerFactory = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $CastingVM = Java.loadClass('at.petrak.hexcasting.api.casting.eval.vm.CastingVM')
const $CastingImage = Java.loadClass('at.petrak.hexcasting.api.casting.eval.vm.CastingImage')
const $StaffCastEnv = Java.loadClass('at.petrak.hexcasting.api.casting.eval.env.StaffCastEnv')
const $PatternIota = Java.loadClass('at.petrak.hexcasting.api.casting.iota.PatternIota')
const $HexPattern = Java.loadClass('at.petrak.hexcasting.api.casting.math.HexPattern')
const $HexDir = Java.loadClass('at.petrak.hexcasting.api.casting.math.HexDir')
const $Arithmetic = Java.loadClass('at.petrak.hexcasting.api.casting.arithmetic.Arithmetic')
const $Vec3Iota = Java.loadClass('at.petrak.hexcasting.api.casting.iota.Vec3Iota')
const $Vec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $IXplat = Java.loadClass('at.petrak.hexcasting.xplat.IXplatAbstractions')
const $MoteIota = Java.loadClass('ram.talia.hexal.api.casting.iota.MoteIota')
const $StorageEntity = Java.loadClass('ram.talia.hexal.common.blocks.entity.BlockEntityMediafiedStorage')
const $Everbook = Java.loadClass('ram.talia.hexal.api.everbook.Everbook')
const $HexalAttachments = Java.loadClass('ram.talia.hexal.neoforge.data.HexalAttachments')
const $Motes = Java.loadClass('ram.talia.hexal.api.mediafieditems.MediafiedItemManager').INSTANCE

const T = { tick: 0, pass: 0, fail: 0 }

function report(name, ok, detail) {
  if (ok) T.pass++; else T.fail++
  console.info('[SELFTEST] ' + (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : ''))
}

// Runs fn, catching Java Errors too (Rhino lets those through a JS catch): FutureTask stores
// whatever fn throws, and get() rethrows it wrapped in a catchable ExecutionException.
function guarded(name, fn) {
  const task = new $FutureTask(() => { fn(); return true })
  task.run()
  try { task.get() } catch (e) {
    // Unwrap to the root cause and print where it was thrown.
    let javaError = e.javaException ? e.javaException : e
    let cause = javaError.getCause ? javaError.getCause() : null
    while (cause != null && cause.getCause && cause.getCause() != null && cause.getCause() != cause) cause = cause.getCause()
    report(name, false, 'threw ' + (cause != null ? String(cause) : String(e)))
    if (cause != null && cause.getStackTrace) {
      let frames = cause.getStackTrace()
      for (let i = 0; i < frames.length && i < 16; i++) console.info('[SELFTEST]     at ' + frames[i])
    }
  }
}

function blockState(id) {
  return $BuiltInRegistries.BLOCK.get($ResourceLocation.parse(id)).defaultBlockState()
}

function fakePlayer(level, name) {
  return $FakePlayerFactory.get(level, new $GameProfile($UUID.randomUUID(), name))
}

function runChecks(server, level, base) {
  const storagePos = base
  const relayPos = base.east(2)

  // 1. Relay: breaking it should drop a Relay (loot table fix).
  guarded('relay_drops_itself', () => {
    const drops = $Block.getDrops(level.getBlockState(relayPos), level, relayPos, level.getBlockEntity(relayPos))
    const names = []
    for (let i = 0; i < drops.size(); i++) names.push(drops.get(i).getCount() + 'x ' + $BuiltInRegistries.ITEM.getKey(drops.get(i).getItem()))
    report('relay_drops_itself', names.indexOf('1x hexal:relay') >= 0, 'drops [' + names.join(', ') + ']')
  })

  // 2. Slipways: the geode feature should be in every overworld biome (biome modifier fix).
  guarded('slipway_geode_in_overworld', () => {
    const geode = $ResourceLocation.parse('hexal:amethyst_slipway_geode')
    const step = $Decoration.UNDERGROUND_DECORATION.ordinal()
    const biomes = server.registryAccess().registryOrThrow($Registries.BIOME).getTag($BiomeTags.IS_OVERWORLD).orElseThrow()
    const missing = []
    let total = 0, found = 0
    const it = biomes.iterator()
    while (it.hasNext()) {
      let holder = it.next()
      let steps = holder.value().getGenerationSettings().features()
      let has = false
      if (step < steps.size()) {
        let fit = steps.get(step).iterator()
        while (fit.hasNext()) if (fit.next().is(geode)) { has = true; break }
      }
      total++
      if (has) found++; else if (missing.length < 4) missing.push(String(holder.unwrapKey().get().location()))
    }
    report('slipway_geode_in_overworld', total > 0 && found == total,
      found + ' of ' + total + ' overworld biomes' + (missing.length ? '; missing e.g. ' + missing.join(', ') : ''))
  })

  // 3. Motes: casting Additive Distillation on two motes of the same item should merge them.
  guarded('mote_addition', () => {
    const storage = level.getBlockEntity(storagePos)
    if (!(storage instanceof $StorageEntity)) {
      report('mote_storage_registers_itself', false, 'no mote storage at ' + storagePos.toShortString() + ' (block ' +
        $BuiltInRegistries.BLOCK.getKey(level.getBlockState(storagePos).getBlock()) + ')')
      return
    }
    const id = storage.getUuid()
    const registered = $Motes.isStorageLoaded(id)
    report('mote_storage_registers_itself', registered, registered ? 'registered while ticking' :
      'not registered after 80 ticks; block ticking here: ' + level.shouldTickBlocksAt(storagePos) +
      ', forced chunks: ' + level.getForcedChunks().size() + ' (registering it by hand to go on)')
    if (!registered) storage.serverTick()

    const a = $MoteIota.makeIfStorageLoaded(new $ItemStack($Items.COBBLESTONE, 10), id)
    const b = $MoteIota.makeIfStorageLoaded(new $ItemStack($Items.COBBLESTONE, 5), id)
    if (a == null || b == null) {
      report('mote_addition', false, 'could not make motes in the storage')
      return
    }
    const escape = new $PatternIota($HexPattern.fromAngleString('qqqaw', $HexDir.WEST))
    const hex = new $ArrayList()
    hex.add(escape); hex.add(a); hex.add(escape); hex.add(b); hex.add(new $PatternIota($Arithmetic.ADD))

    console.info('[SELFTEST] casting mote addition (a crash right after this line is the mote bug)')
    const caster = $FakePlayerFactory.getMinecraft(level)
    const vm = new $CastingVM(new $CastingImage(), new $StaffCastEnv(caster, $InteractionHand.MAIN_HAND))
    const view = vm.queueExecuteAndWrapIotas(hex, level)

    const stack = vm.getImage().getStack()
    const top = stack.size() == 1 ? stack.get(0) : null
    const merged = top instanceof $MoteIota && top.getCount() == 15
    const absorbed = !$Motes.contains(b.getItemIndex())
    report('mote_addition', merged && absorbed,
      'resolution ' + view.getResolutionType() + ', stack size ' + stack.size() +
      (top instanceof $MoteIota ? ', one mote of ' + top.getCount() : top != null ? ', top ' + top : '') +
      ', second mote ' + (absorbed ? 'absorbed' : 'still stored'))
  })

  // 5. Everbook: the pack's client fix, called with two server-side players standing in for the
  //    replaced and the new client player.
  guarded('everbook_carry', () => {
    const carry = global.hardcodedCarryEverbook
    if (!carry) {
      report('everbook_carry', false, 'hexal_everbook_fix.js did not share its function')
      return
    }
    const type = $HexalAttachments.EVERBOOK.get()
    const oldPlayer = fakePlayer(level, 'selftest_old')
    const newPlayer = fakePlayer(level, 'selftest_new')
    const nothing = carry(oldPlayer, newPlayer)
    const book = new $Everbook($UUID.randomUUID())
    oldPlayer.getData(type).setEverbook(book)
    const moved = carry(oldPlayer, newPlayer)
    const carried = newPlayer.getData(type).getEverbook()
    const same = carried != null && carried == book // KubeJS hides equals(); == compares the Java objects
    report('everbook_carry', !nothing && moved && same,
      'with no book: ' + (nothing ? 'claimed a move' : 'nothing moved') + '; with a book: ' +
      (same ? 'the same book is on the new player' : 'new player has ' + carried))
  })
}

// ---- Quest scripts, with a test player that can earn advancements ----
// NeoForge's fake players never earn advancements and are never in the world, so the quest checks
// use a plain ServerPlayer with a fake player's network handler (which sends nothing). It joins the
// world only for the rest of one tick event: this script loads before hardcoded_quests.js, so its tick
// handler adds the player before the quest script's handler runs, and a lowest-priority listener takes
// it out again before the world ticks it (ticking it would crash: AppleSkin reads its missing channel).
const $ServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $ClientInformation = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $RemovalReason = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
const $TickPre = Java.loadClass('net.neoforged.neoforge.event.tick.ServerTickEvent$Pre')
const $TickPost = Java.loadClass('net.neoforged.neoforge.event.tick.ServerTickEvent$Post')
const $BedBlock = Java.loadClass('net.minecraft.world.level.block.BedBlock')
const $BedPart = Java.loadClass('net.minecraft.world.level.block.state.properties.BedPart')
const $Direction = Java.loadClass('net.minecraft.core.Direction')
const $CriteriaTriggers = Java.loadClass('net.minecraft.advancements.CriteriaTriggers')
const $ResolvableProfile = Java.loadClass('net.minecraft.world.item.component.ResolvableProfile')
const $DeathInfo = Java.loadClass('com.b1n_ry.yigd.data.DeathInfoManager')
const PROFILE = new $GameProfile($UUID.randomUUID(), 'selftest_player')
const W = { player: null, level: null, present: false, stage: 'idle', deaths: 0, endTick: -1 }

function enterWorld(server, level, base) {
  const p = new $ServerPlayer(server, level, PROFILE, $ClientInformation.createDefault())
  p.connection = $FakePlayerFactory.getMinecraft(level).connection
  p.setPos(base.getX() + 0.5, base.getY() + 1, base.getZ() + 0.5)
  p.getInventory().setItem(0, new $ItemStack($BuiltInRegistries.ITEM.get($ResourceLocation.parse('hexcasting:charged_amethyst')), 16))
  level.addNewPlayer(p)
  W.player = p
  W.level = level
  W.present = true
  return p
}

function leaveWorld() {
  if (!W.present) return
  W.present = false
  W.level.removePlayerImmediately(W.player, $RemovalReason.DISCARDED)
}

function registerLeaveListeners() {
  NativeEvents.onEvent($EventPriority.LOWEST, $TickPre, e => leaveWorld())
  NativeEvents.onEvent($EventPriority.LOWEST, $TickPost, e => leaveWorld())
}
registerLeaveListeners()

function quest(name, id) {
  const done = W.player.isAdvancementDone(id)
  report(name, done, id + (done ? ' granted' : ' not granted'))
  return done
}

function questChecksNow(server, level, base) {
  guarded('test_player_joins', () => {
    const p = enterWorld(server, level, base)
    p.unlockAdvancement('hardcoded:gear/backpack_placed')
    const inWorld = level.getPlayers().contains(p)
    report('test_player_joins', inWorld && p.isAdvancementDone('hardcoded:gear/backpack_placed'),
      'in the world: ' + inWorld + ', can earn advancements: ' + p.isAdvancementDone('hardcoded:gear/backpack_placed'))
  })
  if (!W.present) return

  // Spell quest (hardcoded_hex_quests.js): the player casts Conjure Light with charged amethyst.
  guarded('quest_conjure_light', () => {
    const target = base.west(2)
    const light = $IXplat.INSTANCE.getActionRegistry().get($ResourceLocation.parse('hexcasting:conjure_light')).prototype()
    const hex = new $ArrayList()
    hex.add(new $PatternIota($HexPattern.fromAngleString('qqqaw', $HexDir.WEST)))
    hex.add(new $Vec3Iota(new $Vec3(target.getX() + 0.5, target.getY() + 0.5, target.getZ() + 0.5)))
    hex.add(new $PatternIota(light))
    const vm = new $CastingVM(new $CastingImage(), new $StaffCastEnv(W.player, $InteractionHand.MAIN_HAND))
    const view = vm.queueExecuteAndWrapIotas(hex, level)
    console.info('[SELFTEST]   conjure light cast: ' + view.getResolutionType() + ', block now ' +
      $BuiltInRegistries.BLOCK.getKey(level.getBlockState(target).getBlock()))
    quest('quest_conjure_light', 'hardcoded:hex/conjure_light')
  })

  // The hook built its pattern table along the way (13 player spells, 7 wisp spells).
  guarded('quest_hook_pattern_table', () => {
    const H = global.hardcodedHexQuests
    const p = H && H.index ? Object.keys(H.index.player).length : -1
    const w = H && H.index ? Object.keys(H.index.wisp).length : -1
    const tracked = H && H.players ? Object.keys(H.players).length : -1
    report('quest_hook_pattern_table', H != null && !H.disabled && p == 13 && w == 7,
      'player spells ' + p + ', wisp spells ' + w + ', players tracked ' + tracked + ', hook ' +
      (H == null ? 'missing' : H.disabled ? 'disabled' : 'active'))
  })

  // Beds at Last (hardcoded_quests.js): a baby villager appears near the player.
  guarded('quest_baby_villager', () => {
    const baby = $BuiltInRegistries.ENTITY_TYPE.get($ResourceLocation.parse('minecraft:villager')).create(level)
    baby.setAge(-24000)
    baby.setPos(base.getX() + 3.5, base.getY() + 1, base.getZ() + 0.5)
    level.addFreshEntity(baby)
    baby.discard()
    quest('quest_baby_villager', 'hardcoded:villagers/baby')
  })

  // No Rest: the player tries to sleep in a bed. Grendel refuses and fires the "slept in bed" trigger instead.
  guarded('guide_no_rest', () => {
    const foot = base.above().north()
    const head = foot.north()
    const bed = blockState('minecraft:red_bed').setValue($BedBlock.FACING, $Direction.NORTH)
    level.setBlockAndUpdate(foot, bed.setValue($BedBlock.PART, $BedPart.FOOT))
    level.setBlockAndUpdate(head, bed.setValue($BedBlock.PART, $BedPart.HEAD))
    const result = W.player.startSleepInBed(head)
    const asleep = W.player.isSleeping()
    level.setBlockAndUpdate(head, blockState('minecraft:air'))
    level.setBlockAndUpdate(foot, blockState('minecraft:air'))
    const done = W.player.isAdvancementDone('hardcoded:world/no_rest')
    report('guide_no_rest', done && !asleep, 'hardcoded:world/no_rest ' + (done ? 'granted' : 'not granted') +
      ', bed answered ' + result + ', ' + (asleep ? 'asleep' : 'awake'))
  })

  // Players from before the guide: First Trade and A Second Chance also count the vanilla advancements for the same
  // things, checked by the location trigger (which fires once a second for every player).
  guarded('guide_backfill', () => {
    W.player.unlockAdvancement('minecraft:adventure/trade')
    W.player.unlockAdvancement('minecraft:story/cure_zombie_villager')
    $CriteriaTriggers.LOCATION.trigger(W.player)
    const trade = W.player.isAdvancementDone('hardcoded:villagers/first_trade')
    const cure = W.player.isAdvancementDone('hardcoded:villagers/second_chance')
    report('guide_backfill', trade && cure, 'First Trade ' + (trade ? 'granted' : 'not granted') +
      ', A Second Chance ' + (cure ? 'granted' : 'not granted'))
  })
  W.stage = 'moon-midnight'
}

EntityEvents.death('minecraft:player', event => { W.deaths++ })

ServerEvents.tick(event => {
  const server = event.server
  const level = server.overworld()
  T.tick++
  const spawn = level.getSharedSpawnPos()
  const base = new $BlockPos(spawn.getX(), level.getMaxBuildHeight() - 4, spawn.getZ())
  // hardcoded_quests.js checks the moon on ticks where the server tick count is a multiple of 20.
  const moonTick = server.getTickCount() % 20 == 0

  if (T.tick == 20) {
    console.info('[SELFTEST] start: placing a mote storage and a relay at ' + base.toShortString())
    level.setChunkForced(base.getX() >> 4, base.getZ() >> 4, true)
    level.setBlockAndUpdate(base, blockState('hexal:mediafied_storage'))
    level.setBlockAndUpdate(base.east(2), blockState('hexal:relay'))
  } else if (T.tick == 100) {
    runChecks(server, level, base)
    questChecksNow(server, level, base)
  } else if (W.stage == 'moon-midnight' && moonTick) {
    // The Moon Is Gone, part 1: midnight of a new moon (day 4 is moon phase 4), player outdoors.
    level.setDayTime(4 * 24000 + 18000)
    enterWorld(server, level, base)
    W.stage = 'moon-dawn'
  } else if (W.stage == 'moon-dawn' && moonTick) {
    // Part 2: dawn of the next day, the same player alive and outdoors again.
    level.setDayTime(5 * 24000 + 1000)
    enterWorld(server, level, base)
    W.stage = 'moon-check'
  } else if (W.stage == 'moon-check') {
    guarded('quest_new_moon', () => { quest('quest_new_moon', 'hardcoded:world/new_moon') })
    // The player death handler (hardcoded_quests.js) must run without a script error.
    guarded('player_death_handled', () => {
      const p = enterWorld(server, level, base)
      p.kill()
      report('player_death_handled', W.deaths > 0, 'death events seen: ' + W.deaths + ' (script errors, if any, are listed after the results)')
    })
    W.stage = 'grave'
    W.graveUntil = T.tick + 40
  } else if (W.stage == 'grave') {
    // Grave Danger (startup_scripts/hardcoded_graves.js): the player just killed left a grave (yigd); the same
    // player, back in the world, claims it. yigd may place the grave a few ticks late, so this waits for it.
    let graves = $DeathInfo.INSTANCE.getBackupData(new $ResolvableProfile(PROFILE))
    let open = []
    graves.forEach(g => { if ('' + g.getStatus() == 'UNCLAIMED') open.push(g) })
    if (open.length > 0 || T.tick >= W.graveUntil) {
      guarded('guide_grave', () => {
        let detail = graves.size() + ' graves, ' + open.length + ' unclaimed'
        if (open.length > 0) {
          let grave = open[open.length - 1]
          let p = enterWorld(server, level, base)
          let result = grave.claim(p, grave.getWorld(), grave.getWorld().getBlockState(grave.getPos()), grave.getPos(), $ItemStack.EMPTY)
          detail += '; claim at ' + grave.getPos().toShortString() + ': ' + result + ', grave now ' + grave.getStatus()
        }
        quest('guide_grave', 'hardcoded:world/grave')
        console.info('[SELFTEST]   ' + detail)
      })
      W.stage = 'done'
      W.endTick = T.tick + 5
    }
  } else if (T.tick == W.endTick || T.tick == 400) {
    console.info('[SELFTEST] DONE ' + T.pass + ' passed, ' + T.fail + ' failed' + (T.tick == 400 ? ' (timed out in stage ' + W.stage + ')' : ''))
    server.halt(false)
  }
})
