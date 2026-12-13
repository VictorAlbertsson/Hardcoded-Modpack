// priority: 0
// Test server only. The pack's prefilled Akashic Tome (the reward for The First Night's first quest):
// 1. akashic_tome_build: the Tome built by the mod's own attachment recipe from the four guidebooks,
//    printed as JSON (that is what the quest reward must hold).
// 2. akashic_tome_reward: the reward Heracles loaded for night_hardcoded is that same Tome, plus a recovery compass.
// 3. akashic_tome_accepts: every item the attachment recipe accepts, so the blacklist can be checked.
// 4. akashic_tome_morph: flipping to each book and back keeps all four books; a Patchouli book flips to
//    itself, not to another Patchouli book.
// 5. akashic_tome_enchant: whether an enchantment on the Tome survives a flip (it should not; the
//    pack relies on the yigd:natural_soulbound tag instead).
// 6. akashic_tome_death: a player who dies holding the Tome flipped to the Bestiary, the Tome flipped to the
//    Journal of Secrets, a journal crafted on its own and a recovery compass gets all four back on respawn, while
//    an ordinary item goes to the grave. The compass is kept through spelunkery:keep_on_death inside the yigd tag;
//    Spelunkery's own keep-on-death never runs, because the graves mod takes the inventory first.
// 7. akashic_tome_mod_name: the Tome files the journal under "hardcoded" and its tooltip names that mod; the pack's
//    code-free mod (hardcoded-mod/) gives it the display name "Hardcoded" instead of the bare ID.
// Names carry a Tome prefix: KubeJS server scripts share one scope.
const $TomeRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $TomeReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $TomeRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
const $TomeResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $TomeTagKey = Java.loadClass('net.minecraft.tags.TagKey')
const $TomeStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $TomeInput = Java.loadClass('net.minecraft.world.item.crafting.CraftingInput')
const $TomeArrayList = Java.loadClass('java.util.ArrayList')
const $TomeJsonOps = Java.loadClass('com.mojang.serialization.JsonOps')
const $TomeEnchHelper = Java.loadClass('net.minecraft.world.item.enchantment.EnchantmentHelper')
const $TomeMorph = Java.loadClass('vazkii.akashictome.MorphingHandler')
const $TomeQuests = Java.loadClass('earth.terrarium.heracles.common.handlers.quests.QuestHandler')
const $TomeItemReward = Java.loadClass('earth.terrarium.heracles.api.rewards.defaults.ItemReward')
const $TomeBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $TomeUUID = Java.loadClass('java.util.UUID')
const $TomeProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $TomeServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $TomeClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $TomeFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $TomeRemoval = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason')
const $TomeDeathInfo = Java.loadClass('com.b1n_ry.yigd.data.DeathInfoManager')
const $TomeResolvableProfile = Java.loadClass('net.minecraft.world.item.component.ResolvableProfile')

// The guidebooks in the prefilled Tome, by the recipe that makes each one.
const TOME_BOOK_RECIPES = ['hexcasting:patchi_book', 'tide:fishing_journal', 'iceandfire:bestiary', 'hardcoded:hardcoded_guidebook']
const TOME = { tick: 0, full: null, dead: null, done: false }

function tomeLog(msg) { console.info('[SELFTEST]   akashic tome: ' + msg) }
function tomeId(stack) { return String($TomeReg.ITEM.getKey(stack.getItem())) }
function tomeComponent(id) { return $TomeReg.DATA_COMPONENT_TYPE.get($TomeRL.parse(id)) }

function tomeRecipe(server, id) {
  let holder = server.getRecipeManager().byKey($TomeRL.parse(id))
  if (!holder.isPresent()) throw new Error('no recipe ' + id)
  return holder.get().value()
}

// The Tome after the attachment recipe combines it with book, or null if the recipe refuses.
function tomeAttach(server, level, tome, book) {
  let items = new $TomeArrayList()
  items.add(tome)
  items.add(book)
  let input = $TomeInput.of(2, 1, items)
  let recipe = tomeRecipe(server, 'akashictome:attachment')
  if (!recipe.matches(input, level)) return null
  return recipe.assemble(input, server.registryAccess())
}

function tomeJson(server, stack) {
  let ops = server.registryAccess().createSerializationContext($TomeJsonOps.INSTANCE)
  return String($TomeStack.CODEC.encodeStart(ops, stack).result().get())
}

function tomeContents(stack) {
  let content = stack.get(tomeComponent('akashictome:tool_content'))
  return content ? content.getItems() : new $TomeArrayList()
}

function tomeDescribe(stack) {
  let items = tomeContents(stack)
  let parts = []
  for (let i = 0; i < items.size(); i++) {
    let book = items.get(i)
    parts.push(tomeId(book) + ' (' + book.get(tomeComponent('akashictome:defined_mod')) + ')')
  }
  return tomeId(stack) + ' holding [' + parts.join(', ') + ']'
}

function tomeBuild(server, level) {
  let tome = new $TomeStack($TomeReg.ITEM.get($TomeRL.parse('akashictome:tome')))
  let books = TOME_BOOK_RECIPES
  for (let i = 0; i < books.length; i++) {
    let book = tomeRecipe(server, books[i]).getResultItem(server.registryAccess()).copy()
    let next = tomeAttach(server, level, tome, book)
    if (!next) throw new Error('the Tome refused ' + tomeId(book) + ' from recipe ' + books[i])
    tome = next
  }
  TOME.full = tome
  tomeLog('built: ' + tomeDescribe(tome))
  tomeLog('reward JSON: ' + tomeJson(server, tome))
  report('akashic_tome_build', tomeContents(tome).size() == TOME_BOOK_RECIPES.length, tomeDescribe(tome))
}

function tomeCheckReward(server) {
  let quest = $TomeQuests.get('night_hardcoded')
  if (!quest) { report('akashic_tome_reward', false, 'no quest night_hardcoded'); return }
  let rewards = quest.rewards().values().iterator()
  let found = null, compass = false
  while (rewards.hasNext()) {
    let reward = rewards.next()
    if (!(reward instanceof $TomeItemReward)) continue
    if (tomeId(reward.stack()) == 'akashictome:tome') found = reward.stack()
    if (tomeId(reward.stack()) == 'minecraft:recovery_compass') compass = true
  }
  let same = found != null && $TomeStack.isSameItemSameComponents(found, TOME.full)
  report('akashic_tome_reward', same && compass, (found == null ? 'night_hardcoded has no Tome reward' :
    (same ? 'the reward is the recipe-built Tome' : 'the reward differs: ' + tomeJson(server, found))) +
    (compass ? ', with a recovery compass' : ', but no recovery compass'))
}

function tomeSurvey(server, level) {
  let accepted = []
  let it = $TomeReg.ITEM.iterator()
  let empty = new $TomeStack($TomeReg.ITEM.get($TomeRL.parse('akashictome:tome')))
  while (it.hasNext()) {
    let item = it.next()
    let stack = new $TomeStack(item)
    if (stack.isEmpty() || tomeId(stack) == 'akashictome:tome') continue
    if (tomeAttach(server, level, empty.copy(), stack) != null) accepted.push(tomeId(stack))
  }
  tomeLog('accepts ' + accepted.length + ' items: ' + accepted.join(' '))
  // config/akashictome-common.toml lists exactly these, and no names.
  let wanted = ['patchouli:guide_book', 'tide:fishing_journal', 'iceandfire:bestiary', 'heracles:quest_book']
  let missing = wanted.filter(id => accepted.indexOf(id) < 0)
  let unwanted = accepted.filter(id => wanted.indexOf(id) < 0)
  report('akashic_tome_accepts', missing.length == 0 && unwanted.length == 0,
    accepted.length + ' accepted; guidebooks missing: ' + (missing.join(' ') || 'none') + '; others accepted: ' + (unwanted.join(' ') || 'none'))
}

function tomeMorphCheck() {
  let items = tomeContents(TOME.full)
  let results = []
  let ok = items.size() == TOME_BOOK_RECIPES.length
  for (let i = 0; i < items.size(); i++) {
    let mod = items.get(i).get(tomeComponent('akashictome:defined_mod'))
    let morphed = $TomeMorph.getShiftStackForMod(TOME.full.copy(), mod)
    let back = $TomeMorph.getShiftStackForMod(morphed.copy(), 'minecraft')
    let fine = tomeId(morphed) == tomeId(items.get(i)) && tomeId(back) == 'akashictome:tome' && tomeContents(back).size() == TOME_BOOK_RECIPES.length &&
      String(morphed.get(tomeComponent('patchouli:book'))) == String(items.get(i).get(tomeComponent('patchouli:book')))
    if (!fine) ok = false
    results.push(mod + ' -> ' + tomeId(morphed) + ' ' + morphed.get(tomeComponent('patchouli:book')) + ' (stored as ' +
      items.get(i).get(tomeComponent('patchouli:book')) + ') -> ' + tomeDescribe(back))
    if (mod == 'iceandfire') TOME.morphed = morphed
    if (mod == 'hardcoded') TOME.journalMorphed = morphed
  }
  report('akashic_tome_morph', ok, results.join('; '))
}

function tomeEnchantCheck(server) {
  let lookup = server.registryAccess().registryOrThrow($TomeRegistries.ENCHANTMENT)
  let soulbound = lookup.getHolderOrThrow($TomeResourceKey.create($TomeRegistries.ENCHANTMENT, $TomeRL.parse('yigd:soulbound')))
  let enchanted = TOME.full.copy()
  enchanted.enchant(soulbound, 1)
  let morphed = $TomeMorph.getShiftStackForMod(enchanted.copy(), 'tide')
  let back = $TomeMorph.getShiftStackForMod(morphed.copy(), 'minecraft')
  let levels = [enchanted, morphed, back].map(s => $TomeEnchHelper.getItemEnchantmentLevel(soulbound, s))
  // Informational: passes either way, the detail says what happened.
  report('akashic_tome_enchant', true, 'Soulbound level on the Tome ' + levels[0] + ', flipped to the journal ' + levels[1] + ', flipped back ' + levels[2])
}

// The pack's recipe advancement puts the Tome's own recipe (a book and a bookshelf) in the recipe book.
// Granting it to a test player must leave the recipe in that player's recipe book.
// What the Tome's tooltip shows as the journal's mod: the name it looks up for the journal's defined_mod. The Tome
// builds that table from NeoForge's mod list (ModList itself is off limits to KubeJS scripts).
function tomeModName() {
  let loaded = Platform.isLoaded('hardcoded')
  let defined = null
  let items = tomeContents(TOME.full)
  for (let i = 0; i < items.size(); i++) {
    let s = items.get(i)
    if (String(s.get(tomeComponent('patchouli:book'))) == 'patchouli:hardcoded_guidebook') defined = s.get(tomeComponent('akashictome:defined_mod'))
  }
  let shown = defined == null ? null : String($TomeMorph.getModNameForId(defined))
  report('akashic_tome_mod_name', loaded && shown == 'Hardcoded',
    'mod "hardcoded" loaded: ' + loaded + '; the journal is filed under ' + defined + ', which the Tome shows as ' + shown)
}

function tomeRecipeUnlock(server, level) {
  let holder = server.getAdvancements().get($TomeRL.parse('akashictome:recipes/misc/tome'))
  if (!holder) { report('akashic_tome_recipe_unlock', false, 'advancement akashictome:recipes/misc/tome not loaded'); return }
  let p = new $TomeServerPlayer(server, level, new $TomeProfile($TomeUUID.randomUUID(), 'TomeReader'), $TomeClientInfo.createDefault())
  p.connection = $TomeFakePlayers.getMinecraft(level).connection
  let recipe = $TomeRL.parse('akashictome:tome')
  let before = p.getRecipeBook()['contains(net.minecraft.resources.ResourceLocation)'](recipe)
  p.getAdvancements().award(holder, 'has_book')
  let after = p.getRecipeBook()['contains(net.minecraft.resources.ResourceLocation)'](recipe)
  report('akashic_tome_recipe_unlock', !before && after, 'recipe in the recipe book before: ' + before + ', after holding a book: ' + after)
}

function tomeTagged(stack) {
  return stack['is(net.minecraft.tags.TagKey)']($TomeTagKey.create($TomeRegistries.ITEM, $TomeRL.parse('yigd:natural_soulbound')))
}

function tomeKill(server, level) {
  let spawn = level.getSharedSpawnPos()
  let at = new $TomeBlockPos(spawn.getX() + 112, 200, spawn.getZ())
  level.setChunkForced(at.getX() >> 4, at.getZ() >> 4, true)
  level.setBlockAndUpdate(at.below(), $TomeReg.BLOCK.get($TomeRL.parse('minecraft:stone')).defaultBlockState())
  let p = new $TomeServerPlayer(server, level, new $TomeProfile($TomeUUID.randomUUID(), 'TomeKeeper'), $TomeClientInfo.createDefault())
  p.connection = $TomeFakePlayers.getMinecraft(level).connection
  p.setPos(at.getX() + 0.5, at.getY(), at.getZ() + 0.5)
  p.getInventory().setItem(0, TOME.morphed.copy())
  p.getInventory().setItem(1, new $TomeStack($TomeReg.ITEM.get($TomeRL.parse('minecraft:dirt')), 4))
  p.getInventory().setItem(2, tomeRecipe(server, 'hardcoded:hardcoded_guidebook').getResultItem(server.registryAccess()).copy())
  p.getInventory().setItem(3, TOME.journalMorphed.copy())
  p.getInventory().setItem(4, new $TomeStack($TomeReg.ITEM.get($TomeRL.parse('minecraft:recovery_compass')), 1))
  level.addNewPlayer(p)
  tomeLog('tags: Tome ' + tomeTagged(TOME.full) + ', flipped Tome (' + tomeId(TOME.morphed) + ') ' + tomeTagged(TOME.morphed) +
    ', crafted journal ' + tomeTagged(p.getInventory().getItem(2)) + ', recovery compass ' + tomeTagged(p.getInventory().getItem(4)))
  p.kill()
  TOME.dead = p
}

// What the graves mod does on respawn (ServerEventHandler.afterRespawn, on PlayerEvent.Clone): hand the
// new player the respawn data it stored at death. PlayerList.respawn itself can't be used: Xaero's map
// only sets up players that logged in for real and throws for a test player.
function tomeRespawn(server) {
  let level = server.overworld()
  let fresh = new $TomeServerPlayer(server, level, TOME.dead.getGameProfile(), $TomeClientInfo.createDefault())
  fresh.connection = $TomeFakePlayers.getMinecraft(level).connection
  let stored = $TomeDeathInfo.INSTANCE.getRespawnComponent(new $TomeResolvableProfile(TOME.dead.getGameProfile()))
  if (!stored.isPresent()) { report('akashic_tome_death', false, 'the graves mod stored nothing to give back'); return }
  stored.get().apply(fresh)
  let inv = fresh.getInventory()
  let bestiaryTome = false, journalTome = false, journal = false, compass = false, dirt = false
  for (let i = 0; i < inv.getContainerSize(); i++) {
    let s = inv.getItem(i)
    if (s.isEmpty()) continue
    let isJournal = String(s.get(tomeComponent('patchouli:book'))) == 'patchouli:hardcoded_guidebook'
    if (tomeContents(s).size() > 0 && tomeId(s) == 'iceandfire:bestiary') bestiaryTome = true
    if (tomeContents(s).size() > 0 && isJournal) journalTome = true
    if (tomeContents(s).size() == 0 && isJournal) journal = true
    if (tomeId(s) == 'minecraft:recovery_compass') compass = true
    if (tomeId(s) == 'minecraft:dirt') dirt = true
  }
  let say = b => b ? 'back' : 'gone'
  report('akashic_tome_death', bestiaryTome && journalTome && journal && compass && !dirt, 'after respawn: the Tome flipped to the Bestiary ' +
    say(bestiaryTome) + ', the Tome flipped to the journal ' + say(journalTome) + ', the crafted journal ' + say(journal) +
    ', the recovery compass ' + say(compass) + ', the dirt ' + (dirt ? 'still carried (not a real death?)' : 'gone'))
}

ServerEvents.tick(event => {
  if (TOME.done) return
  const server = event.server
  const level = server.overworld()
  TOME.tick++
  if (TOME.tick == 40) {
    guarded('akashic_tome_build', () => tomeBuild(server, level))
    if (TOME.full) {
      guarded('akashic_tome_reward', () => tomeCheckReward(server))
      guarded('akashic_tome_accepts', () => tomeSurvey(server, level))
      guarded('akashic_tome_morph', () => tomeMorphCheck())
      guarded('akashic_tome_enchant', () => tomeEnchantCheck(server))
      guarded('akashic_tome_mod_name', () => tomeModName())
    }
    guarded('akashic_tome_recipe_unlock', () => tomeRecipeUnlock(server, level))
  } else if (TOME.tick == 50 && TOME.morphed) {
    // Death, respawn and removal in one tick: a test player left in the world crashes the server the
    // next tick (AppleSkin syncs to it through the fake connection).
    guarded('akashic_tome_death', () => {
      tomeKill(server, level)
      tomeRespawn(server)
    })
    if (TOME.dead && TOME.dead.isAddedToLevel()) level.removePlayerImmediately(TOME.dead, $TomeRemoval.DISCARDED)
    TOME.done = true
  }
})
