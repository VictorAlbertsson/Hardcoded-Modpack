// Test client only. Mod Recipe Book, and JEI kept out of sight. JEI is in the pack only because Mod Recipe Book draws
// its recipe layouts with it; Mod Recipe Book's "hide JEI" setting (config/modrecipebook-categories.json, on by
// default) gives container screens no JEI screen properties. Without them JEI shows no item list or buttons, and its
// shortcuts (show recipe, show uses, toggle overlay) and recipe click areas don't run, since JEI checks for them first.
// That only holds while Mod Recipe Book's handler replaces JEI's own for AbstractContainerScreen, which depends on the
// order JEI loads plugins in, so it is checked here.
// Mod Recipe Book unlocks a recipe once the player has held its ingredients, which reaches the crafting recipes of mods
// that ship no recipe-unlock advancements (Cataclysm has none, so the vanilla book never showed them).
// Screenshots: the inventory with the recipe book open.
// Checks: JEI's runtime is up; holding an ancient metal ingot unlocks Cataclysm's ingot-to-nuggets recipe, and the
// black steel one stays locked; the inventory has no JEI screen properties and no JEI item list; the inventory has
// Mod Recipe Book's book, which opens.
// Names carry an Mrb prefix: KubeJS startup scripts share one scope.
const $MrbJei = Java.loadClass('mezz.jei.common.Internal')
const $MrbInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
const $MrbUnlocked = Java.loadClass('com.minemod.modrecipebook.client.ClientUnlockedRecipes')
const $MrbRL = Java.loadClass('net.minecraft.resources.ResourceLocation')

function mrbRuntime() { return $MrbJei.getOptionalJeiRuntime().orElse(null) }
function mrbBook(mc) { return mc.screen['modrecipebook$component']() }
function mrbUnlocked(id) { return $MrbUnlocked.isUnlocked($MrbRL.parse(id)) }
hcScene('recipebook', 'world', [
  hc.until('JEI runtime', mc => mrbRuntime() != null, 600),
  hc.command('give @s cataclysm:ancient_metal_ingot'),
  hc.until('the nugget recipe unlocked', mc => mrbUnlocked('cataclysm:ancient_metal_nugget'), 200),
  hc.check('recipe_unlocks_from_items', mc => {
    const got = mrbUnlocked('cataclysm:ancient_metal_nugget'), other = mrbUnlocked('cataclysm:black_steel_nugget')
    return { ok: got && !other, detail: 'ancient metal nuggets ' + got + ', black steel nuggets (no ingot held) ' + other }
  }),
  hc.run('open the inventory', mc => mc.setScreen(new $MrbInventoryScreen(mc.player))),
  hc.until('the inventory screen', mc => hcScreen(mc).indexOf('InventoryScreen') >= 0, 60),
  hc.wait(20),
  hc.check('jei_hidden', mc => {
    const rt = mrbRuntime(), props = rt.getScreenHelper().getGuiProperties(mc.screen).isPresent()
    const list = rt.getIngredientListOverlay().isListDisplayed()
    return { ok: !props && !list, detail: 'JEI screen properties ' + (props ? 'present' : 'none') + ', item list ' + (list ? 'shown' : 'hidden') }
  }),
  hc.require('recipe_book_in_inventory', mc => {
    let book = null
    try { book = mrbBook(mc) } catch (e) { return { ok: false, detail: 'no Mod Recipe Book component: ' + e } }
    return { ok: book != null, detail: hcClass(book) }
  }),
  hc.run('open the recipe book', mc => { if (!mrbBook(mc).isVisible()) mrbBook(mc).setVisible(true) }),
  hc.wait(10),
  hc.check('recipe_book_opens', mc => ({ ok: mrbBook(mc).isVisible(), detail: 'visible ' + mrbBook(mc).isVisible() })),
  hc.shot('inventory', 'the inventory with Mod Recipe Book open'),
  hc.run('close the recipe book', mc => mrbBook(mc).setVisible(false)),
  hc.close(),
  hc.wait(10)
])
