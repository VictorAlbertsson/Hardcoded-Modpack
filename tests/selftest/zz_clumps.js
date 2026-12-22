// priority: 0
// Test server only. Clumps: XP orbs of different values merge into one, keeping their XP. Vanilla merges only orbs of
// the same value, so 30 orbs worth 1 to 30 stay 30 without Clumps. They are spawned at tick 30 in a roofed
// one-block stone shaft (spawn +160 east, y 200, its own chunk) and counted at tick 75; a merged orb's XP is
// Clumps' map of value to count (IClumpedOrb.clumps$getClumpedMap). The orbs go afterwards.
// Names carry a Clump prefix: KubeJS server scripts share one scope.
const $ClumpPos = Java.loadClass('net.minecraft.core.BlockPos')
const $ClumpOrb = Java.loadClass('net.minecraft.world.entity.ExperienceOrb')
const $ClumpAABB = Java.loadClass('net.minecraft.world.phys.AABB')
const $ClumpBlocks = Java.loadClass('net.minecraft.world.level.block.Blocks')
const $ClumpRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')

const CLUMP = { tick: 0, done: false, at: null }

function clumpOrbs(level) {
  const at = CLUMP.at
  return level.getEntitiesOfClass($ClumpOrb, new $ClumpAABB(at.getX() - 3, at.getY() - 2, at.getZ() - 3,
    at.getX() + 4, at.getY() + 4, at.getZ() + 4))
}

// An orb's XP: Clumps' map when it has one, else its own value.
function clumpXp(orb) {
  let map = null
  try { map = orb.clumps$getClumpedMap() } catch (e) { map = null }
  if (map == null || map.isEmpty()) return Number(orb.getValue())
  let total = 0
  map.forEach((value, count) => { total += Number(value) * Number(count) })
  return total
}

ServerEvents.tick(event => {
  if (CLUMP.done) return
  const level = event.server.overworld()
  CLUMP.tick++
  if (CLUMP.tick == 30) {
    guarded('clumps_merge', () => {
      const spawn = level.getSharedSpawnPos()
      const at = CLUMP.at = new $ClumpPos(spawn.getX() + 160, 200, spawn.getZ())
      level.setChunkForced(at.getX() >> 4, at.getZ() >> 4, true)
      const stone = $ClumpBlocks.STONE.defaultBlockState(), air = $ClumpBlocks.AIR.defaultBlockState()
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 3; dy++) {
        let pos = at.offset(dx, dy, dz)
        level.setBlockAndUpdate(pos, (dx == 0 && dz == 0 && dy >= 0 && dy <= 2) ? air : stone)
      }
      for (let v = 1; v <= 30; v++) {
        level.addFreshEntity(new $ClumpOrb(level, at.getX() + 0.5, at.getY() + 0.1, at.getZ() + 0.5, v))
      }
    })
  } else if (CLUMP.tick == 75) {
    CLUMP.done = true
    guarded('clumps_merge', () => {
      const orbs = clumpOrbs(level)
      let total = 0
      orbs.forEach(o => { total += clumpXp(o) })
      report('clumps_merge', orbs.size() <= 3 && total == 465,
        '30 orbs worth 1 to 30 (465 XP) became ' + orbs.size() + ' orb(s) holding ' + total + ' XP after 45 ticks')
      orbs.forEach(o => o.remove($ClumpRemoval.DISCARDED))
    })
  }
})
