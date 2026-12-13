// Test server only. Hex staffs for No Man's Land's woods (user's request, 2026-12-13): the pack's
// kubejs/startup_scripts/hex_staffs_nml_woods.js registers hardcoded:staff/{maple,pine,walnut,willow}.
// nml_wood_staffs, for each: registered as Hex's own ItemStaff (so it casts), stacks to 1 like Hex's, in
// #hexcasting:staves (the "craft a staff" quest's tag), crafted by Hex's staff recipe with that wood's NML planks,
// and its recipe-unlock advancement is loaded.
// Names carry an hs/Hs prefix: KubeJS server scripts share one scope. Inside an if block or a loop, names are let.
ServerEvents.loaded(event => {
  guarded('nml_wood_staffs', () => {
    const $HsRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const $HsBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
    const $HsRegs = Java.loadClass('net.minecraft.core.registries.Registries')
    const $HsTagKey = Java.loadClass('net.minecraft.tags.TagKey')
    const $HsStack = Java.loadClass('net.minecraft.world.item.ItemStack')
    const $HsStaff = Java.loadClass('at.petrak.hexcasting.common.items.ItemStaff')
    const hsServer = event.server
    const hsStaves = $HsTagKey.create($HsRegs.ITEM, $HsRL.parse('hexcasting:staves'))
    const hsOak = hsServer.getRecipeManager().byKey($HsRL.parse('hexcasting:staff/oak')).get().value()
    // Each recipe slot named by the first of these items it accepts ("-" for an empty slot).
    const hsCandidates = ["hexcasting:charged_amethyst", "minecraft:stick", "minecraft:oak_planks", "nomansland:maple_planks", "nomansland:pine_planks", "nomansland:walnut_planks", "nomansland:willow_planks"].map(id => [id, new $HsStack($HsBI.ITEM.get($HsRL.parse(id)))])
    const hsKeys = r => {
      const out = []
      r.getIngredients().forEach(ing => {
        let name = ing.isEmpty() ? "-" : "?"
        hsCandidates.forEach(c => { if (name == "?" && ing.test(c[1])) name = c[0] })
        out.push(name)
      })
      return out.join(",")
    }
    const hsProblems = [], hsLines = []
    ;['maple', 'pine', 'walnut', 'willow'].forEach(wood => {
      let id = 'hardcoded:staff/' + wood
      let rl = $HsRL.parse(id)
      if (!$HsBI.ITEM.containsKey(rl)) { hsProblems.push(id + ' not registered'); return }
      let item = $HsBI.ITEM.get(rl), stack = new $HsStack(item)
      if (!(item instanceof $HsStaff)) hsProblems.push(id + ' is not a Hex ItemStaff')
      if (stack.getMaxStackSize() != 1) hsProblems.push(id + ' stacks to ' + stack.getMaxStackSize())
      if (!stack['is(net.minecraft.tags.TagKey)'](hsStaves)) hsProblems.push(id + ' not in #hexcasting:staves')
      let recipe = hsServer.getRecipeManager().byKey(rl)
      if (!recipe.isPresent()) hsProblems.push('recipe ' + id + ' missing')
      else {
        let r = recipe.get().value()
        let keys = hsKeys(r), want = hsKeys(hsOak).replace('minecraft:oak_planks', 'nomansland:' + wood + '_planks')
        let out = String($HsBI.ITEM.getKey(r.getResultItem(hsServer.registryAccess()).getItem()))
        hsLines.push(wood + ': ' + keys.replace(/,-/g, ',_') + ' -> ' + out)
        if (keys != want) hsProblems.push(id + ' recipe is ' + keys + ', expected ' + want)
        if (out != id) hsProblems.push(id + ' recipe makes ' + out)
      }
      if (hsServer.getAdvancements().get($HsRL.parse('hardcoded:recipes/tools/staff/' + wood)) == null) hsProblems.push('unlock advancement for ' + id + ' missing')
    })
    report('nml_wood_staffs', hsProblems.length == 0, (hsProblems.length ? hsProblems.join('; ') + ' | ' : '') + hsLines.join('; '))
  })
})
