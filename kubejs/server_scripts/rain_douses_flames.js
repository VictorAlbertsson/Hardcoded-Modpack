// Rain puts out flames left in the open. While it rains, a torch with open sky above it goes out on average a
// little over a minute after the rain reaches it. That covers standing and wall torches, soul torches and No Man's
// Land's sconce torches; campfires and candles go out too. Anything that keeps the rain off saves it: a roof,
// leaves, glass. Lanterns (their glass keeps the flame dry), jack o'lanterns and lights in hand are left alone.
//
// Snow puts nothing out. This asks the game's own "is it raining here?", which already says no where it snows, and
// which Serene Seasons makes follow the seasons: in winter, where rain turns to snow, flames survive.
//
// Torches become NML's extinguished torches, swapped the way NML's explosions do it: facing kept, NML's hiss.
// Flint and steel, a fire charge or a lit torch lights them again (NML). Campfires and candles go out the way a
// splash of water puts them out, and are relit the usual way.
//
// Like vanilla's snow and ice forming, it checks random spots around each player, so only flames near a player go
// out: a chunk-loaded base with nobody near keeps its torches. A spot is checked from the highest block that stops
// rain (a campfire may be that block) up to the highest block of any kind: everything in between is open to the sky.
//
// Performance: while it rains, RAIN_SAMPLES spot checks per player per tick, each a few block reads.
// Names carry a Rain prefix: KubeJS server scripts share one scope.

const $RainBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $RainHeightmap = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const $RainBlockTags = Java.loadClass('net.minecraft.tags.BlockTags')
const $RainProps = Java.loadClass('net.minecraft.world.level.block.state.properties.BlockStateProperties')
const $RainCampfire = Java.loadClass('net.minecraft.world.level.block.CampfireBlock')
const $RainCandle = Java.loadClass('net.minecraft.world.level.block.AbstractCandleBlock')
const $RainGameEvent = Java.loadClass('net.minecraft.world.level.gameevent.GameEvent')
const $RainSoundSource = Java.loadClass('net.minecraft.sounds.SoundSource')
const $RainParticles = Java.loadClass('net.minecraft.core.particles.ParticleTypes')
const $RainHashMap = Java.loadClass('java.util.HashMap')
const $RainNMLRegistries = Java.loadClass('com.farcr.nomansland.common.registry.NMLRegistries')
const $RainNMLSounds = Java.loadClass('com.farcr.nomansland.common.registry.NMLSounds')

const RAIN_RADIUS = 48  // spots are picked within this many blocks of a player, across and along
const RAIN_SAMPLES = 6  // spots per player per tick: (2 * 48 + 1)^2 / 6 = about 1,570 ticks (78 s) per spot on average
const RAIN_MAX_SCAN = 32 // most blocks checked in one spot (vines on a bare trunk, say)

// NML's lit -> extinguished torch pairs, from its own registry (read on first use, once registries are complete).
let rainTorchPairs = null
function rainPairs() {
  if (rainTorchPairs == null) {
    rainTorchPairs = new $RainHashMap()
    $RainNMLRegistries.EXTINGUISHABLE_BLOCKS.forEach(pair => rainTorchPairs.put(pair.litBlock(), pair.extinguishedBlock()))
  }
  return rainTorchPairs
}

function rainSmoke(level, pos) {
  level.sendParticles($RainParticles.SMOKE, pos.getX() + 0.5, pos.getY() + 0.7, pos.getZ() + 0.5, 6, 0.1, 0.1, 0.1, 0.01)
}

// What kind of flame rain puts out the block is: 'torch', 'campfire', 'candle', or null if none.
function rainFlame(state) {
  if (rainPairs().get(state.getBlock()) != null) return 'torch'
  if (!state.hasProperty($RainProps.LIT) || !state.getValue($RainProps.LIT)) return null
  if (state['is(net.minecraft.tags.TagKey)']($RainBlockTags.CAMPFIRES)) return 'campfire'
  if (state['is(net.minecraft.tags.TagKey)']($RainBlockTags.CANDLES) || state['is(net.minecraft.tags.TagKey)']($RainBlockTags.CANDLE_CAKES)) return 'candle'
  return null
}

// Puts out the flame at pos if it is one rain puts out and the rain reaches it. Returns whether it did.
function rainDouse(level, pos) {
  const state = level.getBlockState(pos)
  const flame = rainFlame(state)
  if (flame == null) return false
  // A block that stops rain (a campfire) is rained on from above; anything else where it stands.
  if (!level.isRainingAt(state.blocksMotion() ? pos.above() : pos)) return false
  if (flame == 'torch') {
    const unlit = rainPairs().get(state.getBlock())
    level['gameEvent(net.minecraft.world.entity.Entity,net.minecraft.core.Holder,net.minecraft.core.BlockPos)'](null, $RainGameEvent.BLOCK_CHANGE, pos)
    level.setBlock(pos, unlit.withPropertiesOf(state), 11)
    level['playSound(net.minecraft.world.entity.player.Player,net.minecraft.core.BlockPos,net.minecraft.sounds.SoundEvent,net.minecraft.sounds.SoundSource,float,float)'](
      null, pos, $RainNMLSounds.TORCH_EXTINGUISH.get(), $RainSoundSource.BLOCKS, 1, 1)
  } else if (flame == 'campfire') {
    level['levelEvent(net.minecraft.world.entity.player.Player,int,net.minecraft.core.BlockPos,int)'](null, 1009, pos, 0) // the fire-out hiss
    $RainCampfire.dowse(null, level, pos, state)
    level.setBlock(pos, state.cycle($RainProps.LIT), 11) // lit -> unlit (Rhino can't pass a JS boolean to setValue)
  } else {
    $RainCandle.extinguish(null, state, level, pos) // vanilla: unlit, its sound and game event
  }
  rainSmoke(level, pos)
  return true
}

// Checks one spot (a column of blocks): everything open to the sky, from the highest block that stops rain up.
// Returns how many flames went out.
function rainDouseColumn(level, x, z) {
  if (!level.isLoaded(new $RainBlockPos(x, level.getMinBuildHeight(), z))) return 0
  const top = level.getHeight($RainHeightmap.MOTION_BLOCKING, x, z) - 1 // the highest block that stops rain
  const last = Math.min(level.getHeight($RainHeightmap.WORLD_SURFACE, x, z) - 1, top + RAIN_MAX_SCAN)
  let doused = 0
  for (let y = Math.max(top, level.getMinBuildHeight()); y <= last; y++) {
    if (rainDouse(level, new $RainBlockPos(x, y, z))) doused++
  }
  return doused
}

ServerEvents.tick(event => {
  event.server.getAllLevels().forEach(level => {
    if (!level.isRaining()) return
    const players = level.getPlayers() // KubeJS: level.players() is shadowed by its own players property
    for (let i = 0; i < players.size(); i++) {
      const player = players.get(i)
      if (player.isSpectator()) continue
      const px = Math.floor(player.getX()), pz = Math.floor(player.getZ())
      for (let s = 0; s < RAIN_SAMPLES; s++) {
        rainDouseColumn(level,
          px + Math.floor(Math.random() * (2 * RAIN_RADIUS + 1)) - RAIN_RADIUS,
          pz + Math.floor(Math.random() * (2 * RAIN_RADIUS + 1)) - RAIN_RADIUS)
      }
    }
  })
})
