// Grave Danger (kubejs/data/hardcoded/advancement/world/grave.json): a player claims their own grave (You're in
// Grave Danger). yigd posts its claim event before it hands anything back, and gives up the claim if a listener
// refused it; listening last (LOWEST) sees the final answer.
// A startup script, so the listener is registered once per game launch and not again on every /reload.
// (KubeJS's Rhino: no const inside top-level blocks, and null tests on Java objects use !x.)

// True if the claim goes ahead and the grave is the player's own; grants the advancement then.
function hardcodedGraveClaimed(event) {
  if (event.isCanceled() || !event.allowClaim()) return false
  const player = event.getPlayer()
  const owner = event.getGrave().getOwner().id()
  // As strings: KubeJS renames getUUID (to getStringUuid for the string) and hides equals().
  if (!owner.isPresent() || '' + owner.get() != '' + player.getStringUuid()) return false
  if (!player.isAdvancementDone('hardcoded:world/grave')) player.unlockAdvancement('hardcoded:world/grave')
  return true
}

function hardcodedRegisterGraveHook() {
  const ClaimEvent = Java.loadClass('com.b1n_ry.yigd.events.YigdEvents$GraveClaimEvent')
  const EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
  const FutureTask = Java.loadClass('java.util.concurrent.FutureTask')
  NativeEvents.onEvent(EventPriority.LOWEST, ClaimEvent, event => {
    // In a FutureTask, so nothing thrown can reach yigd's claim: a JS catch misses exceptions that Rhino raises
    // from inside its own interpreter.
    const task = new FutureTask(() => hardcodedGraveClaimed(event))
    task.run()
    try {
      task.get()
    } catch (e) {
      console.error('[Hardcoded] Grave Danger: could not check a grave claim: ' + e)
    }
  })
}

if (Platform.isLoaded('yigd')) hardcodedRegisterGraveHook()
