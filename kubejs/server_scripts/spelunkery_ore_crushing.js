// Create crushing for Spelunkery's stone-variant ores (granite iron ore, tuff diamond ore and so on).
//
// Spelunkery ships these recipes, but in data/create/recipes/, the folder name from before 1.21, so they never load
// and Create crushes only the plain ores. This copies Create's own recipe for the matching plain ore to each variant:
// - granite, andesite, diorite, calcite and sandstone variants copy the stone ore's recipe;
// - tuff and smooth basalt variants copy the deepslate ore's, as Spelunkery intended;
// - the by-product (cobblestone, cobbled deepslate) becomes the variant's own stone.
// Ores whose plain recipe takes a tag are skipped: the tag already covers the variants (silver, via c:ores/silver).
// It follows Create's numbers, so a Create update that changes them carries over.
//
// Names carry a Crush prefix: KubeJS server scripts share one scope.
ServerEvents.recipes(event => {
  let $CrushBI = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  let crushDeep = { tuff: true, smooth_basalt: true }
  let crushByproducts = { 'minecraft:cobblestone': true, 'minecraft:cobbled_deepslate': true }

  // Create's crushing recipes that take a single item, by that item. (Recipes taking a tag aren't listed, so a variant
  // whose plain ore is crushed through a tag finds no source below and is left to the tag.)
  let crushByInput = {}
  event.forEachRecipe({ type: 'create:crushing' }, recipe => {
    let json = JSON.parse(String(recipe.json))
    let ings = json.ingredients || []
    if (ings.length == 1 && ings[0].item) crushByInput[ings[0].item] = json
  })

  $CrushBI.ITEM.keySet().forEach(rl => {
    let id = String(rl)
    let m = id.match(/^spelunkery:(granite|andesite|diorite|tuff|calcite|sandstone|smooth_basalt)_([a-z_]+)_ore$/)
    if (!m || crushByInput[id]) return
    let stone = m[1], plainPath = (crushDeep[stone] ? 'deepslate_' : '') + m[2] + '_ore'
    let source = null
    ;['minecraft', 'create', 'iceandfire'].forEach(ns => { if (!source && crushByInput[ns + ':' + plainPath]) source = crushByInput[ns + ':' + plainPath] })
    if (!source) return
    let copy = JSON.parse(JSON.stringify(source))
    delete copy['neoforge:conditions']
    copy.ingredients = [{ item: id }]
    copy.results.forEach(r => { if (crushByproducts[r.id]) r.id = 'minecraft:' + stone })
    event.custom(copy).id('hardcoded:crushing/' + stone + '_' + m[2] + '_ore')
  })
})
