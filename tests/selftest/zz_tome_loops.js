// priority: 0
// Test server only. akashic_tome_no_loops: the books stored in an Akashic Tome never end up containing each other.
// Akashic Tome 1.8-30's flip (MorphingHandler.makeMorphedStack) set the Tome's remaining contents on the stored book's
// own stack object instead of a copy, and ItemStack.copy() shares those objects between copies of a Tome. Two copies
// flipped to different books then made book A list B while B listed A, and hashing or saving either recursed until a
// StackOverflowError (the graves mod failed to save a death record holding such a Tome). The pack ships the jar
// patched (../hardcoded-originals/patch-akashictome.ps1); "tests/run.sh control" runs the original, which fails here.
// Each scenario goes through the mod's own entry points:
//   one_player   claim the first quest's reward as Heracles gives it (a copy of the quest's stored Tome), then flip
//                and unflip it as the flip packets do. The quest's stored Tome must not change.
//   two_players  a second player claims the same reward in the same session and flips it to Tide. (Unpatched, the
//                first player's flips left the quest's Hex book listing Tide, so flipping a second copy to Tide
//                closed a loop.)
//   hud_preview  a fresh Tome (as loaded after a restart) previewed for two different books, as the client HUD does
//                every frame on a copy of the held Tome while you look at a block from a book's mod.
// Then the quest's stored Tome and every scenario's Tome must save.
// Names carry a Loop prefix: KubeJS server scripts share one scope.
const $LoopRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $LoopReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $LoopStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $LoopIdentity = Java.loadClass('java.util.IdentityHashMap')
const $LoopFutureTask = Java.loadClass('java.util.concurrent.FutureTask')
const $LoopMorph = Java.loadClass('vazkii.akashictome.MorphingHandler')
const $LoopQuests = Java.loadClass('earth.terrarium.heracles.common.handlers.quests.QuestHandler')
const $LoopItemReward = Java.loadClass('earth.terrarium.heracles.api.rewards.defaults.ItemReward')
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

// How many distinct stacks stored inside this one carry contents of their own. A healthy Tome's books carry none.
function loopNested(root) {
  let seen = new $LoopIdentity(), count = 0, todo = []
  seen.put(root, true)
  let top = loopItems(root)
  for (let i = 0; top && i < top.size(); i++) todo.push(top.get(i))
  while (todo.length > 0) {
    let s = todo.pop()
    if (seen.containsKey(s)) continue
    seen.put(s, true)
    let items = loopItems(s)
    if (items == null) continue
    count++
    for (let i = 0; i < items.size(); i++) todo.push(items.get(i))
  }
  return count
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

// As Heracles gives an item reward: RewardUtils.giveItem(player, stack.copy()).
function loopClaim(p, reward) {
  reward.reward(p)
  let inv = p.getInventory()
  for (let i = 0; i < 9; i++) if (loopItems(inv.getItem(i)) != null) { inv.selected = i; return }
  throw new Error('the reward put no Tome in the hotbar')
}

// As MessageMorphTome (flip to a book) and MessageUnmorphTome ('minecraft', back to the Tome) do on the server.
function loopFlip(p, mod) {
  p.setItemInHand($LoopHand.MAIN_HAND, $LoopMorph.getShiftStackForMod(p.getMainHandItem(), mod))
}

function loopCheck(server) {
  let level = server.overworld()
  let reward = null
  let it = $LoopQuests.get('night_hardcoded').rewards().values().iterator()
  while (it.hasNext()) {
    let r = it.next()
    if (r instanceof $LoopItemReward && String($LoopReg.ITEM.getKey(r.stack().getItem())) == 'akashictome:tome') reward = r
  }
  if (!reward) { report('akashic_tome_no_loops', false, 'night_hardcoded has no Tome reward'); return }
  let template = reward.stack()
  let fresh = $LoopStack.parse(server.registryAccess(), template.save(server.registryAccess())).get()
  let problems = [], held = {}

  let one = loopPlayer(server, level, 'LoopOne')
  loopClaim(one, reward)
  let flips = ['hexcasting', 'iceandfire', 'minecraft', 'tide', 'hardcoded', 'hexcasting', 'minecraft', 'iceandfire']
  flips.forEach(mod => loopFlip(one, mod))
  held.one_player = one.getMainHandItem()
  let changed = loopNested(template)
  if (changed > 0) problems.push('one_player: the quest\'s stored Tome changed (' + changed + ' stored books now carry contents)')

  let two = loopPlayer(server, level, 'LoopTwo')
  loopClaim(two, reward)
  loopFlip(two, 'tide')
  held.two_players = two.getMainHandItem()

  let three = loopPlayer(server, level, 'LoopThree')
  three.getInventory().setItem(0, fresh)
  three.getInventory().selected = 0
  $LoopMorph.getShiftStackForMod(three.getMainHandItem().copy(), 'hexcasting')
  $LoopMorph.getShiftStackForMod(three.getMainHandItem().copy(), 'iceandfire')
  held.hud_preview = three.getMainHandItem()

  held['quest reward'] = template
  for (let key in held) {
    let loop = loopFind(held[key])
    if (loop) problems.push(key + ': loop ' + loop)
    let failed = loopSaves(server, held[key])
    if (failed) problems.push(key + ': saving failed with ' + failed)
  }
  report('akashic_tome_no_loops', problems.length == 0, problems.length ? problems.join('; ') :
    'two players\' flips, a HUD preview of two books and the quest\'s stored Tome: no loops, all save, quest Tome unchanged')
}

ServerEvents.tick(event => {
  if (LOOP.done) return
  if (++LOOP.tick < 60) return
  LOOP.done = true
  guarded('akashic_tome_no_loops', () => loopCheck(event.server))
})
