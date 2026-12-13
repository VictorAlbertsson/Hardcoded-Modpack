// priority: 0
// Test server only. Grendel and riders seated on a Sable sub-level, which is what Loconautics makes every train car
// and what Aeronautics makes every ship. Two sealed stone rooms, so the world inside is pitch black; in each, a small
// ship (a plank floor and a Create seat), one with a lantern aboard. A test player sits on each seat, and
// /grendel status (1 = hunted, 0 = safe) must say: safe in the lit car, hunted in the dark one.
// Names carry a Seat prefix: KubeJS server scripts share one scope with 00_hexal_selftest.js.
const $SeatAssembly = Java.loadClass('dev.ryanhcode.sable.api.SubLevelAssemblyHelper')
const $SeatBox3i = Java.loadClass('dev.ryanhcode.sable.companion.math.BoundingBox3i')
const $SeatBody = Java.loadClass('dev.ryanhcode.sable.api.physics.handle.RigidBodyHandle')
const $SeatMcBox = Java.loadClass('net.minecraft.world.level.levelgen.structure.BoundingBox')
const $SeatBlock = Java.loadClass('com.simibubi.create.content.contraptions.actors.seat.SeatBlock')
const $SeatBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $SeatVec3 = Java.loadClass('net.minecraft.world.phys.Vec3')
const $SeatVector3d = Java.loadClass('org.joml.Vector3d')
const $SeatQuaterniond = Java.loadClass('org.joml.Quaterniond')
const $SeatList = Java.loadClass('java.util.ArrayList')
const $SeatUUID = Java.loadClass('java.util.UUID')
const $SeatProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $SeatServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $SeatClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $SeatFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $SeatRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $SeatRegistry = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $SeatLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')

const SEAT = { tick: 0, cars: [], done: false }

function seatState(id) {
  return $SeatRegistry.BLOCK.get($SeatLocation.parse(id)).defaultBlockState()
}

function seatLog(msg) { console.info('[SELFTEST]   ship seat: ' + msg) }

// A sealed 7x6x7 stone room with a 3x3 plank floor and a seat inside, and a lantern if lit.
function seatBuildRoom(level, origin, lit) {
  const stone = seatState('minecraft:stone')
  for (let x = 0; x <= 6; x++) for (let y = 0; y <= 5; y++) for (let z = 0; z <= 6; z++) {
    let wall = x == 0 || x == 6 || y == 0 || y == 5 || z == 0 || z == 6
    level.setBlockAndUpdate(origin.offset(x, y, z), wall ? stone : seatState('minecraft:air'))
  }
  for (let x = 2; x <= 4; x++) for (let z = 2; z <= 4; z++) level.setBlockAndUpdate(origin.offset(x, 1, z), seatState('minecraft:oak_planks'))
  level.setBlockAndUpdate(origin.offset(3, 2, 3), seatState('create:white_seat'))
  if (lit) level.setBlockAndUpdate(origin.offset(2, 2, 2), seatState('minecraft:lantern'))
}

function seatAssemble(level, car) {
  const from = car.origin.offset(2, 1, 2)
  const to = car.origin.offset(4, 2, 4)
  const blocks = new $SeatList()
  for (let x = 2; x <= 4; x++) for (let y = 1; y <= 2; y++) for (let z = 2; z <= 4; z++) {
    let pos = car.origin.offset(x, y, z)
    if (!level.getBlockState(pos).isAir()) blocks.add(pos)
  }
  car.ship = $SeatAssembly.assembleBlocks(level, car.origin.offset(3, 1, 3), blocks, new $SeatBox3i($SeatMcBox.fromCorners(from, to)))
  const pose = car.ship.logicalPose()
  const p = pose.position()
  const q = pose.orientation()
  car.pos = new $SeatVector3d(p.x(), p.y(), p.z())
  car.rot = new $SeatQuaterniond(q.x(), q.y(), q.z(), q.w())
  // Where the seat went: the ship's blocks now live in its plot.
  const at = pose.transformPositionInverse($SeatVec3.atCenterOf(car.origin.offset(3, 2, 3)))
  car.plotSeat = $SeatBlockPos.containing(at.x(), at.y(), at.z())
  seatLog(car.name + ': ' + blocks.size() + ' blocks assembled, seat now at ' + car.plotSeat.toShortString() + ' (' +
    $SeatRegistry.BLOCK.getKey(level.getBlockState(car.plotSeat).getBlock()) + ')')
}

// Keeps a ship where it was built (it may otherwise settle or sink through the room's floor).
function seatHold(car) {
  if (!car.ship) return
  const body = $SeatBody.of(car.ship)
  if (!body || !body.isValid()) return
  body.teleport(car.pos, car.rot)
  body.addLinearAndAngularVelocity(body.getLinearVelocity(new $SeatVector3d()).negate(), body.getAngularVelocity(new $SeatVector3d()).negate())
}

function seatCheck(server, level, car) {
  const player = new $SeatServerPlayer(server, level, new $SeatProfile($SeatUUID.randomUUID(), car.name), $SeatClientInfo.createDefault())
  player.connection = $SeatFakePlayers.getMinecraft(level).connection
  const seatWorld = car.origin.offset(3, 3, 3)
  player.setPos(seatWorld.getX() + 0.5, seatWorld.getY(), seatWorld.getZ() + 0.5)
  level.addNewPlayer(player)
  $SeatBlock.sitDown(level, car.plotSeat, player)
  const vehicle = player.getVehicle()
  seatLog(car.name + ' rides ' + (vehicle ? vehicle.getType() + ' at ' + vehicle.position() : 'nothing') + ', player at ' + player.position())
  server.runCommandSilent('data modify storage hardcoded:seat_test ' + car.name + ' set value -1')
  server.runCommand('execute store result storage hardcoded:seat_test ' + car.name + ' int 1 run grendel status ' + player.getStringUuid())
  car.result = server.getCommandStorage().get($SeatLocation.parse('hardcoded:seat_test')).getInt(car.name)
  car.seated = !!vehicle
  player.stopRiding()
  level.removePlayerImmediately(player, $SeatRemoval.DISCARDED)
}

ServerEvents.tick(event => {
  if (SEAT.done) return
  const server = event.server
  const level = server.overworld()
  SEAT.tick++
  SEAT.cars.forEach(car => seatHold(car))
  if (SEAT.tick == 25) {
    let spawn = level.getSharedSpawnPos()
    SEAT.cars = [
      { name: 'LitSeat', lit: true, origin: new $SeatBlockPos(spawn.getX() + 48, 200, spawn.getZ()) },
      { name: 'DarkSeat', lit: false, origin: new $SeatBlockPos(spawn.getX() + 80, 200, spawn.getZ()) }
    ]
    SEAT.cars.forEach(car => {
      level.setChunkForced(car.origin.getX() >> 4, car.origin.getZ() >> 4, true)
      seatBuildRoom(level, car.origin, car.lit)
    })
  } else if (SEAT.tick == 30) {
    SEAT.cars.forEach(car => guarded('ship_seat_assemble_' + car.name, () => seatAssemble(level, car)))
  } else if (SEAT.tick == 75) {
    SEAT.cars.forEach(car => guarded('ship_seat_check_' + car.name, () => seatCheck(server, level, car)))
    let lit = SEAT.cars[0]
    let dark = SEAT.cars[1]
    report('grendel_ship_seat', lit.seated && dark.seated && lit.result == 0 && dark.result == 1,
      'seated in the lit car: ' + lit.seated + ', Grendel says ' + (lit.result == 0 ? 'safe' : lit.result == 1 ? 'hunted' : 'no answer') +
      '; seated in the dark car: ' + dark.seated + ', Grendel says ' + (dark.result == 0 ? 'safe' : dark.result == 1 ? 'hunted' : 'no answer'))
    SEAT.done = true
  }
})
