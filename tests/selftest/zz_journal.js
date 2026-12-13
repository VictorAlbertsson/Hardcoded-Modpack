// priority: 0
// Test server only. The Journal of Secrets: a Patchouli book in the pack's patchouli_books folder, its hidden
// unlock advancements (kubejs/data/hardcoded/advancement/journal), and its recipe. Page contents only load on a
// client, so tools/gen-journal-refs.ps1 checks the files and lists what they name in zz_journal_data.js.
// 1. journal_book_loaded: Patchouli loaded the book from the patchouli_books folder.
// 2. journal_refs: every item and advancement the book names exists.
// 3. journal_unlocks: a player who has never held the items has no journal unlocks; holding each one unlocks
//    its entry.
// 4. journal_the_dark: surviving a bite unlocks The Dark, and so does being eaten.
// 5. journal_tamed: taming an animal unlocks Who It Hunts.
// 6. journal_locks_reach_client: an unlock the player has is sent to their client (Patchouli only sees
//    advancements the client has), and one they don't have isn't.
// 7. journal_infusion_builds: every shelf build the Infusion pages give has the stats they quote and gets the
//    infusion they promise.
// 8. budding_amethyst_flay_mind_only: the pack switches off Apothic's budding amethyst infusion
//    (kubejs/data/apothic_enchanting/recipe/infusion/budding_amethyst.json), so a table that met its window makes
//    nothing, and Hex's Flay Mind is the only recipe left that makes budding amethyst.
// 9. journal_recipe: a book and a torch make Patchouli's own copy of the journal, nothing else claims that
//    grid, and holding a book puts the recipe in the recipe book.
// The players join through dtJoin from zz_nml_dream.js (vanilla's game-test mock player).
// Names carry a Jr prefix: KubeJS server scripts share one scope.
const $JrRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $JrReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $JrStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $JrBlockPos = Java.loadClass('net.minecraft.core.BlockPos')
const $JrTable = Java.loadClass('net.minecraft.world.level.block.EnchantingTableBlock')
const $JrTriggers = Java.loadClass('net.minecraft.advancements.CriteriaTriggers')
const $JrVisibility = Java.loadClass('net.minecraft.server.advancements.AdvancementVisibilityEvaluator')
const $JrEntityType = Java.loadClass('net.minecraft.world.entity.EntityType')
const $JrInput = Java.loadClass('net.minecraft.world.item.crafting.CraftingInput')
const $JrRecipeType = Java.loadClass('net.minecraft.world.item.crafting.RecipeType')
const $JrArrayList = Java.loadClass('java.util.ArrayList')
const $JrBooks = Java.loadClass('vazkii.patchouli.common.book.BookRegistry')
const $JrStats = Java.loadClass('dev.shadowsoffire.apothic_enchanting.table.EnchantmentTableStats')
const $JrInfusion = Java.loadClass('dev.shadowsoffire.apothic_enchanting.table.infusion.InfusionRecipe')

const JR = { tick: 0, a: null, b: null }
const JR_BOOK = 'patchouli:hardcoded_guidebook'
// Each unlock that comes from holding an item, with that item.
const JR_HELD = [
  ['create:andesite_alloy', 'hardcoded:journal/casings'],
  ['create:andesite_casing', 'hardcoded:journal/pressing'],
  ['create:golden_sheet', 'hardcoded:journal/precision_mechanism'],
  ['create:iron_sheet', 'hardcoded:journal/industrial_iron_sheet'],
  ['minecraft:enchanting_table', 'hardcoded:journal/infusion'],
  ['apothic_enchanting:seashelf', 'hardcoded:journal/infused_shelves']
]

function jrItem(id) { return new $JrStack($JrReg.ITEM.get($JrRL.parse(id))) }
function jrAdv(server, id) { return server.getAdvancements().get($JrRL.parse(id)) }
function jrDone(server, p, id) {
  let holder = jrAdv(server, id)
  return holder != null && p.getAdvancements().getOrStartProgress(holder).isDone()
}
// Whether the server sends this advancement to the player's client (what PlayerAdvancements does).
function jrSent(server, p, id) {
  let node = server.getAdvancements().tree()['get(net.minecraft.resources.ResourceLocation)']($JrRL.parse(id))
  return $JrVisibility.isVisible(node, n => p.getAdvancements().getOrStartProgress(n.holder()).isDone())
}
function jrGive(p, id) {
  p.getInventory().add(jrItem(id))
  p.containerMenu.broadcastChanges() // what the player's tick does; it fires inventory_changed
}

// Builds a table with the given shelves ([[block, count], ...]) at pos, and returns its stats and what an
// item infuses into there (or 'nothing').
function jrBuild(level, pos, shelves, input) {
  let offsets = $JrTable.BOOKSHELF_OFFSETS
  let placed = []
  level.setBlockAndUpdate(pos, $JrReg.BLOCK.get($JrRL.parse('minecraft:enchanting_table')).defaultBlockState())
  let n = 0
  shelves.forEach(s => {
    let state = $JrReg.BLOCK.get($JrRL.parse(s[0])).defaultBlockState()
    for (let i = 0; i < s[1]; i++) {
      let at = pos.offset(offsets.get(n++))
      level.setBlockAndUpdate(at, state)
      placed.push(at)
    }
  })
  let stats = $JrStats.gatherStats(level, pos)
  let e = stats.eterna(), q = stats.quanta(), a = stats.arcana()
  let stack = jrItem(input)
  let recipe = $JrInfusion.findMatch(level, stack, e, q, a)
  let made = recipe == null ? 'nothing' : String($JrReg.ITEM.getKey(recipe.assemble(stack, e, q, a).getItem()))
  placed.forEach(at => level.removeBlock(at, false))
  level.removeBlock(pos, false)
  return { e: Math.round(e), q: Math.round(q), a: Math.round(a), made: made,
    text: input + ' with ' + shelves.map(s => s[1] + ' ' + s[0].split(':')[1]).join(' + ') + ': Eterna ' + Math.round(e) +
      ', Quanta ' + Math.round(q) + ', Arcana ' + Math.round(a) + ' -> ' + made }
}

ServerEvents.tick(event => {
  const server = event.server
  const level = server.overworld()
  JR.tick++
  if (JR.tick == 85) {
    guarded('journal_book_loaded', () => {
      let book = $JrBooks.INSTANCE.books.get($JrRL.parse(JR_BOOK))
      report('journal_book_loaded', book != null && book.isExternal && String(book.name) == 'Journal of Secrets',
        book == null ? 'Patchouli has no book ' + JR_BOOK : String(book.name) + ', from the patchouli_books folder: ' + book.isExternal)
    })
    guarded('journal_refs', () => {
      let noItem = JOURNAL_ITEMS.filter(id => !$JrReg.ITEM.containsKey($JrRL.parse(id)))
      let noAdv = JOURNAL_ADVANCEMENTS.filter(id => jrAdv(server, id) == null)
      report('journal_refs', noItem.length == 0 && noAdv.length == 0, JOURNAL_ENTRY_COUNT + ' entries, ' +
        JOURNAL_ITEMS.length + ' items, ' + JOURNAL_ADVANCEMENTS.length + ' advancements; missing items: ' +
        (noItem.join(' ') || 'none') + '; missing advancements: ' + (noAdv.join(' ') || 'none'))
    })
    guarded('journal_setup', () => {
      const spawn = level.getSharedSpawnPos()
      JR.a = dtJoin(server, level, 'JournalA', spawn.getX() + 20, spawn.getZ() - 20)
      JR.b = dtJoin(server, level, 'JournalB', spawn.getX() + 24, spawn.getZ() - 20)
    })
  } else if (JR.tick == 86) {
    guarded('journal_unlocks', () => {
      let before = JR_HELD.filter(h => jrDone(server, JR.a, h[1])).map(h => h[1])
      JR.before = before
      JR.sentBefore = jrSent(server, JR.b, 'hardcoded:journal/casings')
      JR_HELD.forEach(h => jrGive(JR.a, h[0]))
      jrGive(JR.a, 'minecraft:book')
      // The Dark: Grendel grants its own advancements; the unlock checks for them once a second.
      JR.a.getAdvancements().award(jrAdv(server, 'grendel:grendel/survived_bite'), 'grendel')
      JR.b.getAdvancements().award(jrAdv(server, 'grendel:grendel/eaten'), 'grendel')
      $JrTriggers.LOCATION.trigger(JR.a)
      $JrTriggers.LOCATION.trigger(JR.b)
      let wolf = $JrEntityType.WOLF.create(level)
      wolf.setPos(JR.b.getX(), JR.b.getY(), JR.b.getZ())
      level.addFreshEntity(wolf)
      wolf.tame(JR.b)
      wolf.discard()
    })
  } else if (JR.tick == 90) {
    guarded('journal_unlocks', () => {
      let missing = JR_HELD.filter(h => !jrDone(server, JR.a, h[1])).map(h => h[0] + ' -> ' + h[1])
      let strayB = JR_HELD.filter(h => jrDone(server, JR.b, h[1])).map(h => h[1])
      report('journal_unlocks', JR.before.length == 0 && missing.length == 0 && strayB.length == 0,
        JR_HELD.length + ' item unlocks; done before holding anything: ' + (JR.before.join(' ') || 'none') +
        '; not unlocked by holding: ' + (missing.join(', ') || 'none') + '; unlocked for the player who held nothing: ' +
        (strayB.join(' ') || 'none'))
    })
    guarded('journal_the_dark', () => {
      let a = jrDone(server, JR.a, 'hardcoded:journal/the_dark'), b = jrDone(server, JR.b, 'hardcoded:journal/the_dark')
      report('journal_the_dark', a && b, 'after surviving a bite: ' + a + '; after being eaten: ' + b)
    })
    guarded('journal_tamed', () => {
      let b = jrDone(server, JR.b, 'hardcoded:journal/tamed'), a = jrDone(server, JR.a, 'hardcoded:journal/tamed')
      report('journal_tamed', b && !a, 'the player who tamed a wolf: ' + b + '; the one who didn\'t: ' + a)
    })
    guarded('journal_locks_reach_client', () => {
      let ids = JR_HELD.map(h => h[1]).concat(['hardcoded:journal/the_dark'])
      let unsent = ids.filter(id => !jrSent(server, JR.a, id))
      report('journal_locks_reach_client', unsent.length == 0 && !JR.sentBefore,
        ids.length + ' unlocks the player has; not sent to their client: ' + (unsent.join(' ') || 'none') +
        '; an unlock a player doesn\'t have is sent: ' + JR.sentBefore)
    })
    guarded('journal_recipe', () => {
      let items = new $JrArrayList()
      items.add(jrItem('minecraft:book'))
      items.add(jrItem('minecraft:torch'))
      let input = $JrInput.of(2, 1, items)
      let all = server.getRecipeManager().getRecipesFor($JrRecipeType.CRAFTING, input, level)
      let ids = []
      all.forEach(h => ids.push(String(h.id())))
      let made = all.size() == 0 ? null : all.get(0).value().assemble(input, server.registryAccess())
      let own = $JrBooks.INSTANCE.books.get($JrRL.parse(JR_BOOK)).getBookItem()
      let same = made != null && $JrStack.isSameItemSameComponents(made, own)
      let holder = server.getRecipeManager().byKey($JrRL.parse('hardcoded:hardcoded_guidebook'))
      let known = holder.isPresent() && JR.a.getRecipeBook()['contains(net.minecraft.world.item.crafting.RecipeHolder)'](holder.get())
      report('journal_recipe', ids.length == 1 && ids[0] == 'hardcoded:hardcoded_guidebook' && same && known,
        'recipes for a book and a torch: ' + (ids.join(' ') || 'none') + '; makes Patchouli\'s own journal item: ' + same +
        '; in the recipe book after holding a book: ' + known)
    })
  } else if (JR.tick == 95) {
    guarded('journal_infusion_builds', () => {
      const spawn = level.getSharedSpawnPos()
      const pos = new $JrBlockPos(spawn.getX() + 8, 250, spawn.getZ() + 8)
      // [shelves, item, Eterna, Quanta, Arcana the page quotes (or null), what it must become]
      let builds = [
        [[], 'minecraft:amethyst_block', null, 15, null, 'nothing'],
        [[['apothic_enchanting:hellshelf', 15]], 'apothic_enchanting:hellshelf', null, null, null, 'apothic_enchanting:infused_hellshelf'],
        [[['apothic_enchanting:seashelf', 14], ['apothic_enchanting:hellshelf', 1]], 'apothic_enchanting:seashelf', null, null, null, 'apothic_enchanting:infused_seashelf'],
        [[['apothic_enchanting:infused_seashelf', 9], ['apothic_enchanting:infused_hellshelf', 6]], 'apothic_enchanting:dormant_deepshelf', null, null, null, 'apothic_enchanting:deepshelf']
      ]
      let ok = true, lines = []
      builds.forEach(b => {
        let r = jrBuild(level, pos, b[0], b[1])
        let fine = r.made == b[5] && (b[2] == null || r.e == b[2]) && (b[3] == null || r.q == b[3]) && (b[4] == null || r.a == b[4])
        if (!fine) ok = false
        lines.push((fine ? '' : 'WRONG ') + r.text)
      })
      // Honey: the page promises 1, 8 or 32 bottles at Eterna 20, 60 and 100.
      ;[[20, 1], [60, 8], [100, 32]].forEach(h => {
        let stack = jrItem('minecraft:honey_bottle')
        let recipe = $JrInfusion.findMatch(level, stack, h[0], 25, 25)
        let count = recipe == null ? 0 : recipe.assemble(stack, h[0], 25, 25).getCount()
        if (count != h[1]) ok = false
        lines.push((count == h[1] ? '' : 'WRONG ') + 'honey bottle at Eterna ' + h[0] + ' -> ' + count + ' bottles')
      })
      report('journal_infusion_builds', ok, lines.join('; '))
    })
    guarded('budding_amethyst_flay_mind_only', () => {
      const spawn = level.getSharedSpawnPos()
      const pos = new $JrBlockPos(spawn.getX() + 8, 250, spawn.getZ() + 8)
      let manager = server.getRecipeManager()
      let has = id => manager.byKey($JrRL.parse(id)).isPresent()
      // Every recipe whose result is budding amethyst.
      let makers = []
      manager.getRecipes().forEach(h => {
        try {
          let out = h.value().getResultItem(server.registryAccess())
          if (out && !out.isEmpty() && String($JrReg.ITEM.getKey(out.getItem())) == 'minecraft:budding_amethyst') makers.push(String(h.id()))
        } catch (e) { }
      })
      // A table that met Apothic's old window (Eterna 60+, Quanta 30 to 50, Arcana 50+).
      let r = jrBuild(level, pos, [['apothic_enchanting:infused_seashelf', 12], ['apothic_enchanting:hellshelf', 6]], 'minecraft:amethyst_block')
      let others = makers.filter(id => id != 'hexcasting:brainsweep/budding_amethyst')
      report('budding_amethyst_flay_mind_only', !has('apothic_enchanting:infusion/budding_amethyst') &&
        has('hexcasting:brainsweep/budding_amethyst') && r.made == 'nothing' && others.length == 0,
        'Apothic infusion loaded: ' + has('apothic_enchanting:infusion/budding_amethyst') + '; Flay Mind recipe loaded: ' +
        has('hexcasting:brainsweep/budding_amethyst') + '; ' + r.text + '; recipes with budding amethyst as their result: ' +
        (makers.join(' ') || 'none'))
    })
  } else if (JR.tick == 100) {
    ;[JR.a, JR.b].forEach(p => { if (p != null) server.getPlayerList().remove(p) })
  }
})
