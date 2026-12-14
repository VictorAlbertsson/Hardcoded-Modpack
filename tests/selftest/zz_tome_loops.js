// priority: 0
// Test server only. akashic_tome_no_loops: the books stored in an Akashic Tome never end up containing each other.
// Akashic Tome 1.8-30's flip (MorphingHandler.makeMorphedStack) set the Tome's remaining contents on the stored book's
// own stack object instead of a copy, and ItemStack.copy() shares those objects between copies of a Tome. Two copies
// flipped to different books then made book A list B while B listed A, and hashing or saving either recursed until a
// StackOverflowError (the graves mod failed to save a death record holding such a Tome). The pack ships the jar
// patched (../hardcoded-originals/patch-akashictome.ps1); "tests/run.sh control" runs the original, which fails here.
// Each scenario goes through the mod's own entry points:
//   one_player   take the Tome from the adventurer kit as the choice screen gives it, then flip and unflip it as
//                the flip packets do.
//   two_players  a second player takes the same kit in the same session and flips it to Tide. (Unpatched, this
//                closed a loop when both copies came from one stored Tome, as Heracles's quest reward did; Starter
//                Kit rebuilds the Tome from its saved text for each player, which the test keeps covered anyway.)
//   hud_preview  a fresh Tome (as loaded after a restart) previewed for two different books, as the client HUD does
//                every frame on a copy of the held Tome while you look at a block from a book's mod.
// Then every scenario's Tome must save.
// Names carry a Loop prefix: KubeJS server scripts share one scope.
const $LoopRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $LoopReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $LoopStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $LoopIdentity = Java.loadClass('java.util.IdentityHashMap')
const $LoopFutureTask = Java.loadClass('java.util.concurrent.FutureTask')
const $LoopMorph = Java.loadClass('vazkii.akashictome.MorphingHandler')
const $LoopServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $LoopProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $LoopUUID = Java.loadClass('java.util.UUID')
const $LoopClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $LoopFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $LoopHand = Java.loadClass('net.minecraft.world.InteractionHand')
const LOOP = { tick: 0, done: false }

function loopComponent(id) { return $LoopReg.DATA_COMPONENT_TYPE.get($LoopRL.parse(id)) }
function loopItems(stack) {
  let content = stack.get(loopComponent('akashictome:tool_content'))
  return content ? content.getItems() : null
}
function loopName(stack) {
  let mod = stack.get(loopComponent('akashictome:defined_mod'))
  return String($LoopReg.ITEM.getKey(stack.getItem())) + (mod ? ' (' + mod + ')' : '')
}

// The first chain of stored stacks that leads back to a stack already on the chain, or null. Walks by object
// identity, so it never recurses the way hashing does.
function loopFind(root) {
  let onPath = new $LoopIdentity(), names = [], found = null, budget = 200000
  function visit(stack) {
    if (found || --budget < 0) return
    let at = onPath.get(stack)
    if (at != null) { found = names.slice(Number(at)).concat([loopName(stack)]).join(' -> '); return }
    onPath.put(stack, names.length)
    names.push(loopName(stack))
    let items = loopItems(stack)
    for (let i = 0; items && i < items.size() && !found; i++) visit(items.get(i))
    names.pop()
    onPath.remove(stack)
  }
  visit(root)
  return found || (budget < 0 ? 'too large to walk' : null)
}

// Saves the stack as the game would (player file, grave, chest); a Java Error is caught by the FutureTask.
function loopSaves(server, stack) {
  const task = new $LoopFutureTask(() => { stack.save(server.registryAccess()); return true })
  task.run()
  try { task.get(); return null } catch (e) {
    let err = e.javaException ? e.javaException : e
    let cause = err.getCause ? err.getCause() : null
    return String(cause != null ? cause : e).substring(0, 120)
  }
}

function loopPlayer(server, level, name) {
  let p = new $LoopServerPlayer(server, level, new $LoopProfile($LoopUUID.randomUUID(), name), $LoopClientInfo.createDefault())
  p.connection = $LoopFakePlayers.getMinecraft(level).connection
  return p
}

// A new test player given the adventurer kit as the choice screen gives it (kitGive, in zz_starter_kits.js), holding
// the kit's Tome.
function loopClaim(server, name) {
  let p = kitGive(server, 'adventurer', name)
  let inv = p.getInventory()
  for (let i = 0; i < 9; i++) if (loopItems(inv.getItem(i)) != null) { inv.selected = i; return p }
  throw new Error('the adventurer kit put no Tome in the hotbar')
}

// As MessageMorphTome (flip to a book) and MessageUnmorphTome ('minecraft', back to the Tome) do on the server.
function loopFlip(p, mod) {
  p.setItemInHand($LoopHand.MAIN_HAND, $LoopMorph.getShiftStackForMod(p.getMainHandItem(), mod))
}

function loopCheck(server) {
  let level = server.overworld()
  let problems = [], held = {}

  let one = loopClaim(server, 'LoopOne')
  let flips = ['hexcasting', 'iceandfire', 'minecraft', 'tide', 'hardcoded', 'hexcasting', 'minecraft', 'iceandfire']
  flips.forEach(mod => loopFlip(one, mod))
  held.one_player = one.getMainHandItem()

  let two = loopClaim(server, 'LoopTwo')
  loopFlip(two, 'tide')
  held.two_players = two.getMainHandItem()

  // A Tome as loaded after a restart: the kit's Tome saved and read back.
  let kitTome = loopClaim(server, 'LoopKit').getMainHandItem()
  let fresh = $LoopStack.parse(server.registryAccess(), kitTome.save(server.registryAccess())).get()
  let three = loopPlayer(server, level, 'LoopThree')
  three.getInventory().setItem(0, fresh)
  three.getInventory().selected = 0
  $LoopMorph.getShiftStackForMod(three.getMainHandItem().copy(), 'hexcasting')
  $LoopMorph.getShiftStackForMod(three.getMainHandItem().copy(), 'iceandfire')
  held.hud_preview = three.getMainHandItem()

  for (let key in held) {
    let loop = loopFind(held[key])
    if (loop) problems.push(key + ': loop ' + loop)
    let failed = loopSaves(server, held[key])
    if (failed) problems.push(key + ': saving failed with ' + failed)
  }
  report('akashic_tome_no_loops', problems.length == 0, problems.length ? problems.join('; ') :
    'two players\' flips of the kit\'s Tome and a HUD preview of two books: no loops, all save')
}

ServerEvents.tick(event => {
  if (LOOP.done) return
  if (++LOOP.tick < 60) return
  LOOP.done = true
  guarded('akashic_tome_no_loops', () => loopCheck(event.server))
})
