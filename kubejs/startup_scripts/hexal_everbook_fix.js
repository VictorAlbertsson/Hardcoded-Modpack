// Hexal (y9dev 1.21.1 port): keep the Everbook when the client player is replaced.
//
// The port keeps the client's Everbook on the client player entity and uploads it to the server
// on that entity's first tick. Minecraft replaces the client player on every respawn and every
// dimension change, and the new entity loaded the book from disk again: the copy from login.
// Entries written since then were lost (and on death the server got the old copy too), and the
// old copy was written back to disk at logout. Hand the live book to the new entity instead:
// its first tick then uploads this one. It also closes the gap where a server update arrived
// before the new entity had a book.
//
// Runs once per respawn or dimension change, client only.
// (KubeJS's Rhino: no const inside top-level blocks, and null tests on Java objects use !x.)

let HardcodedEverbookType = null

// Moves the Everbook from the replaced player to its replacement; true if there was one to move.
function hardcodedCarryEverbook(oldPlayer, newPlayer) {
  if (!HardcodedEverbookType)
    HardcodedEverbookType = Java.loadClass('ram.talia.hexal.neoforge.data.HexalAttachments').EVERBOOK.get()
  if (!oldPlayer.hasData(HardcodedEverbookType)) return false
  const book = oldPlayer.getData(HardcodedEverbookType).getEverbook()
  if (!book) return false
  newPlayer.getData(HardcodedEverbookType).setEverbook(book)
  return true
}
global.hardcodedCarryEverbook = hardcodedCarryEverbook // also lets a test server call it

function hardcodedRegisterEverbookFix() {
  const CloneEvent = Java.loadClass('net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent$Clone')
  const FutureTask = Java.loadClass('java.util.concurrent.FutureTask')
  NativeEvents.onEvent(CloneEvent, event => {
    // In a FutureTask, so nothing thrown can reach the respawn code: a JS catch misses
    // exceptions that Rhino raises from inside its own interpreter.
    const task = new FutureTask(() => hardcodedCarryEverbook(event.getOldPlayer(), event.getNewPlayer()))
    task.run()
    try {
      task.get()
    } catch (e) {
      console.error('Could not carry the Everbook over to the new player: ' + e)
    }
  })
}

if (Platform.isClientEnvironment() && Platform.isLoaded('hexal')) hardcodedRegisterEverbookFix()
