// priority: 0
// Test server only. Double Doors: clicking one door of a pair opens both. Checked for vanilla oak doors
// and for Create's sliding doors, which already open in pairs by themselves (the two must not cancel
// each other out). The click goes through ServerPlayerGameMode.useItemOn, as a real player's does.
// Names carry a Door prefix: KubeJS server scripts share one scope.
const $DoorReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $DoorRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $DoorPos = Java.loadClass('net.minecraft.core.BlockPos')
const $DoorBlock = Java.loadClass('net.minecraft.world.level.block.DoorBlock')
const $DoorHalf = Java.loadClass('net.minecraft.world.level.block.state.properties.DoubleBlockHalf')
const $DoorHinge = Java.loadClass('net.minecraft.world.level.block.state.properties.DoorHingeSide')
const $DoorDirection = Java.loadClass('net.minecraft.core.Direction')
const $DoorHit = Java.loadClass('net.minecraft.world.phys.BlockHitResult')
const $DoorVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $DoorHand = Java.loadClass('net.minecraft.world.InteractionHand')
const $DoorStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $DoorUUID = Java.loadClass('java.util.UUID')
const $DoorProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $DoorServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $DoorClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $DoorFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $DoorRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $DoorBool = Java.loadClass('java.lang.Boolean')

const DOOR = { tick: 0, done: false }

// A pair facing north at x and x+1: hinge left, then hinge right, as a player would place them.
function doorPlacePair(level, id, at) {
  const block = $DoorReg.BLOCK.get($DoorRL.parse(id))
  const stone = $DoorReg.BLOCK.get($DoorRL.parse('minecraft:stone')).defaultBlockState()
  const hinges = [$DoorHinge.LEFT, $DoorHinge.RIGHT]
  for (let i = 0; i < 2; i++) {
    let pos = at.east(i)
    level.setBlockAndUpdate(pos.below(), stone)
    let base = block.defaultBlockState().setValue($DoorBlock.FACING, $DoorDirection.NORTH).setValue($DoorBlock.HINGE, hinges[i]).setValue($DoorBlock.OPEN, $DoorBool.FALSE)
    level.setBlock(pos, base.setValue($DoorBlock.HALF, $DoorHalf.LOWER), 2)
    level.setBlock(pos.above(), base.setValue($DoorBlock.HALF, $DoorHalf.UPPER), 2)
  }
}

function doorOpen(level, pos) {
  const state = level.getBlockState(pos)
  return state.hasProperty($DoorBlock.OPEN) && state.getValue($DoorBlock.OPEN)
}

function doorClick(server, level, at) {
  const p = new $DoorServerPlayer(server, level, new $DoorProfile($DoorUUID.randomUUID(), 'DoorTester'), $DoorClientInfo.createDefault())
  p.connection = $DoorFakePlayers.getMinecraft(level).connection
  p.setPos(at.getX() + 0.5, at.getY(), at.getZ() + 2.5)
  level.addNewPlayer(p)
  try {
    let hit = new $DoorHit($DoorVec3.atCenterOf(at), $DoorDirection.SOUTH, at, false)
    return String(p.gameMode.useItemOn(p, level, $DoorStack.EMPTY, $DoorHand.MAIN_HAND, hit))
  } finally {
    level.removePlayerImmediately(p, $DoorRemoval.DISCARDED)
  }
}

ServerEvents.tick(event => {
  if (DOOR.done) return
  const server = event.server
  const level = server.overworld()
  DOOR.tick++
  if (DOOR.tick != 60) return
  DOOR.done = true
  const spawn = level.getSharedSpawnPos()
  const pairs = [['minecraft:oak_door', 0], ['create:andesite_door', 6]]
  pairs.forEach(pair => {
    let id = pair[0]
    guarded('double_doors_' + id, () => {
      let at = new $DoorPos(spawn.getX() + 140 + pair[1], 200, spawn.getZ())
      level.setChunkForced(at.getX() >> 4, at.getZ() >> 4, true)
      doorPlacePair(level, id, at)
      let result = doorClick(server, level, at)
      let first = doorOpen(level, at)
      let second = doorOpen(level, at.east(1))
      report('double_doors_' + id, first && second, 'click: ' + result + '; clicked door open ' + first + ', its partner open ' + second)
    })
  })
})
