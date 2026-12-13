// priority: 0
// Test server only, an audit rather than a check. Starting from every item a quest asks for, follows
// recipe ingredients down and lists every item on the way that only recipe types the recipe book
// can't show will make (Create processing, Apothic infusion, ...). Those are what the custom guidebook
// would have to show. A recipe that only turns one item back into another (ingot <-> nugget <-> block)
// doesn't count as a visible way to make it. AUDIT_ITEMS comes from zz_guide_audit_data.js.
// Names carry an Audit prefix: KubeJS server scripts share one scope.
const $AuditReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')

// Shown in the vanilla recipe book, a block's own screen, or Farmer's Delight's cooking pot book.
const AUDIT_VISIBLE = ['minecraft:crafting', 'minecraft:smelting', 'minecraft:blasting', 'minecraft:smoking',
  'minecraft:campfire_cooking', 'minecraft:stonecutting', 'minecraft:smithing', 'farmersdelight:cooking']
const AUDIT = { tick: 0, done: false }

function auditLog(msg) { console.info('[SELFTEST]   guide audit: ' + msg) }
function auditId(stack) { return String($AuditReg.ITEM.getKey(stack.getItem())) }

// id -> [{ type, inputs: [[option ids], ...] }]
function auditRecipes(server) {
  const access = server.registryAccess()
  const byOutput = {}
  server.getRecipeManager().getRecipes().forEach(holder => {
    try {
      let recipe = holder.value()
      let type = String($AuditReg.RECIPE_TYPE.getKey(recipe.getType()))
      let outs = []
      let main = recipe.getResultItem(access)
      if (main && !main.isEmpty()) outs.push(auditId(main))
      try {
        if (recipe.getRollableResults) recipe.getRollableResults().forEach(r => { let s = r.getStack(); if (s && !s.isEmpty()) outs.push(auditId(s)) })
      } catch (e) { }
      let inputs = []
      try {
        recipe.getIngredients().forEach(ing => {
          let options = []
          let stacks = ing.getStackArray() // KubeJS hides Ingredient.getItems(); a Java array, so no forEach
          for (let i = 0; i < stacks.length; i++) { let id = auditId(stacks[i]); if (options.indexOf(id) < 0) options.push(id) }
          if (options.length) inputs.push(options)
        })
      } catch (e) { if (!AUDIT.err) { AUDIT.err = true; auditLog("ingredient error: " + e) } }
      outs.forEach(id => {
        if (!byOutput[id]) byOutput[id] = []
        byOutput[id].push({ type: type, inputs: inputs })
      })
    } catch (e) { }
  })
  return byOutput
}

ServerEvents.tick(event => {
  if (AUDIT.done) return
  AUDIT.tick++
  if (AUDIT.tick != 80) return
  AUDIT.done = true
  const server = event.server
  guarded('guide_audit', () => {
    const byOutput = auditRecipes(server)
    const recipesOf = id => byOutput[id] || []
    const visible = r => AUDIT_VISIBLE.indexOf(r.type) >= 0
    // ingot <- nuggets, when the nugget is itself made from that ingot
    const compression = (r, id) => {
      let all = []
      r.inputs.forEach(o => o.forEach(x => { if (all.indexOf(x) < 0) all.push(x) }))
      return all.length == 1 && recipesOf(all[0]).some(r2 => r2.inputs.some(o => o.indexOf(id) >= 0))
    }
    const realVisible = id => recipesOf(id).filter(r => visible(r) && !compression(r, id))
    const status = {}  // id -> 'visible' | 'hidden' | 'natural'
    const flagged = {} // id -> { types, quests }
    const seen = {}

    function walk(id, quest, depth) {
      let key = id + '|' + quest
      if (seen[key] || depth > 8) return
      seen[key] = true
      let all = recipesOf(id)
      if (all.length == 0) { status[id] = 'natural'; return }
      let shown = realVisible(id)
      let follow
      if (shown.length) {
        status[id] = 'visible'
        // Of several visible recipes, follow one whose ingredients are all easy to get, if there is one.
        let easyInput = options => options.some(o => recipesOf(o).length == 0 || realVisible(o).length > 0)
        let easiest = shown.filter(r => r.inputs.every(easyInput))
        follow = [easiest.length ? easiest[0] : shown[0]]
      } else {
        status[id] = 'hidden'
        if (!flagged[id]) flagged[id] = { types: [], quests: [] }
        all.forEach(r => { if (flagged[id].types.indexOf(r.type) < 0) flagged[id].types.push(r.type) })
        if (flagged[id].quests.indexOf(quest) < 0) flagged[id].quests.push(quest)
        follow = all.filter(r => !compression(r, id))
      }
      // Each ingredient: stop at one found in the world, else follow an option with a visible recipe,
      // else the first option (which will be flagged).
      follow.forEach(r => r.inputs.forEach(options => {
        if (options.some(o => recipesOf(o).length == 0)) return
        let vis = options.filter(o => realVisible(o).length > 0)
        walk((vis.length ? vis : options)[0], quest, depth + 1)
      }))
    }

    // Gathered items that also have a recipe (wheat from a hay bale, sand from crushing) are listed too;
    // the list needs reading by hand.
    AUDIT_ITEMS.forEach(entry => {
      let parts = entry.split('|')
      walk(parts[0], parts[1], 0)
    })
    let ids = Object.keys(flagged).sort()
    ids.forEach(id => auditLog('HIDDEN ' + id + ' made by ' + flagged[id].types.join(', ') + '; needed for ' + flagged[id].quests.slice(0, 4).join(', ') + (flagged[id].quests.length > 4 ? ' and ' + (flagged[id].quests.length - 4) + ' more' : '')))
    report('guide_audit', true, AUDIT_ITEMS.length + ' quest items; ' + ids.length + ' items on their recipe trees are made only by recipes the recipe book cannot show')
  })
})
