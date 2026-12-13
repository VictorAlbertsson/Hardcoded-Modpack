// priority: 0
// Test server only. Serene Seasons with the pack's config/sereneseasons/*.toml. (Until 2026-12-13 this was
// zz_rain_douse.js, which also tested the rain-puts-out-flames script; the user removed that mechanic.)
// Its own window, ticks 81-82: after the ship-seat test and before the journal test. The crops stand on a stone
// platform in the air near spawn.
// 1. seasons_loaded: Serene Seasons runs with the pack's seasons.toml (a new world starts in late spring, sub-seasons
//    last 24 days), and /season set changes the season.
// 2. seasons_crops_stop: the pack's fertility.toml (out_of_season_crop_behavior = 1) is in effect: in winter, wheat
//    (a summer and autumn crop) in the open doesn't grow at all over 600 random ticks, while wheat with glass 3 blocks
//    above it grows, as the calendar quest says.
//    Also printed, not checked: whether bone meal applied the way a dispenser does it (no player) grows the open
//    wheat. Serene Seasons only stops bone meal from players.
// Names carry an Ss prefix: KubeJS server scripts share one scope.
const $SsBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $SsRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $SsReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $SsHeightmap = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
const $SsProps = Java.loadClass('net.minecraft.world.level.block.state.properties.BlockStateProperties')
const $SsSeasons = Java.loadClass('sereneseasons.api.season.SeasonHelper')

const SS = { tick: 0, seasonWas: null }

function ssBlock(id) { return $SsReg.BLOCK.get($SsRL.parse(id)) }
function ssSeason(level) { return String($SsSeasons.getSeasonState(level).getSubSeason()) }

ServerEvents.tick(event => {
  const server = event.server
  const level = server.overworld()
  SS.tick++
  if (SS.tick == 81) {
    guarded('seasons_loaded', () => {
      const state = $SsSeasons.getSeasonState(level)
      const before = ssSeason(level), days = state.getSubSeasonDuration() / state.getDayDuration()
      server.runCommandSilent('season set mid_winter')
      SS.seasonWas = before
      // config/sereneseasons/seasons.toml: 24-day sub-seasons, new worlds starting in late spring.
      report('seasons_loaded', before == 'LATE_SPRING' && days == 24 && ssSeason(level) == 'MID_WINTER',
        'a new world starts in ' + before + ' (day ' + state.getDay() + '), sub-seasons last ' + days + ' days (a year ' +
        state.getCycleDuration() / state.getDayDuration() + '); after /season set mid_winter: ' + ssSeason(level))
    })
    guarded('seasons_crops_stop', () => {
      // A stone platform 8 blocks above the ground near spawn, so nothing but the test's own glass covers the crops.
      const spawn = level.getSharedSpawnPos()
      const x = spawn.getX() + 20, z = spawn.getZ() + 20
      let ground = 0
      for (let dx = -1; dx <= 9; dx++) for (let dz = 1; dz <= 3; dz++) ground = Math.max(ground, level.getHeight($SsHeightmap.WORLD_SURFACE, x + dx, z + dz))
      const y = Math.min(ground + 8, level.getMaxBuildHeight() - 12)
      for (let dx = -1; dx <= 9; dx++) for (let dz = 1; dz <= 3; dz++) {
        level.setBlock(new $SsBlockPos(x + dx, y, z + dz), ssBlock('minecraft:stone').defaultBlockState(), 3)
        for (let dy = 1; dy <= 5; dy++) level.setBlock(new $SsBlockPos(x + dx, y + dy, z + dz), ssBlock('minecraft:air').defaultBlockState(), 3)
      }
      const mode = Java.loadClass('sereneseasons.init.ModConfig').fertility.outOfSeasonCropBehavior
      const wheat = ssBlock('minecraft:wheat').defaultBlockState()
      const open = new $SsBlockPos(x, y + 1, z + 2)
      const glassed = new $SsBlockPos(x + 4, y + 1, z + 2)
      const dispensed = new $SsBlockPos(x + 8, y + 1, z + 2)
      ;[open, glassed, dispensed].forEach(p => {
        level.setBlock(p.below(), ssBlock('minecraft:farmland').defaultBlockState(), 3)
        level.setBlock(p, wheat, 3)
      })
      level.setBlock(new $SsBlockPos(glassed.getX(), y + 4, glassed.getZ()), ssBlock('minecraft:glass').defaultBlockState(), 3)
      for (let i = 0; i < 600; i++) {
        level.getBlockState(open).randomTick(level, open, level.getRandom())
        level.getBlockState(glassed).randomTick(level, glassed, level.getRandom())
      }
      const age = p => level.getBlockState(p).getValue($SsProps.AGE_7)
      report('seasons_crops_stop', mode == 1 && age(open) == 0 && age(glassed) > 0,
        'out_of_season_crop_behavior ' + mode + '; in ' + ssSeason(level) + ' after 600 random ticks, wheat in the open is at age ' +
        age(open) + ' of 7, under glass at age ' + age(glassed))
      const grew = Java.loadClass('net.minecraft.world.item.BoneMealItem').growCrop(
        new (Java.loadClass('net.minecraft.world.item.ItemStack'))($SsReg.ITEM.get($SsRL.parse('minecraft:bone_meal'))), level, dispensed)
      console.info('[SELFTEST] INFO bone meal without a player (as a dispenser uses it) on out-of-season wheat: ' +
        (grew ? 'it grew, to age ' + age(dispensed) : 'nothing happened'))
    })
  } else if (SS.tick == 82) {
    server.runCommandSilent('season set ' + String(SS.seasonWas || 'EARLY_SPRING').toLowerCase())
    console.info('[SELFTEST] seasons test cleaned up: season back to ' + ssSeason(level))
  }
})
