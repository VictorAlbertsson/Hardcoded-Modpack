// Test client only. First join: Starter Kit's kit screen (a screenshot of each kit as the screen shows it), then the
// Adventurer kit chosen with the screen's own button, as a player would. Checks what the player then holds, and
// shows the hotbar and the inventory. Always runs: the kit screen opens on every first join.
const $HcKitScreenClass = 'com.serilum.starterkit_common_neoforge.inventory.StarterKitInventoryScreen'
const $HcKitClient = Java.loadClass('com.serilum.starterkit_common_neoforge.functions.StarterClientFunctions')
const $HcKitVars = Java.loadClass('com.serilum.starterkit_common_neoforge.data.VariablesClient')
const HC_KIT = { seen: [] }
function hcKitName() { return String($HcKitVars.cachedStarterKitName) }
function hcKitNext(mc) {
  $HcKitClient.cycleChooseKitScreen(mc.player, true)
}
// What the journal item is: Patchouli's guide book holding the Cryptic Journal.
function hcIsJournal(stack) {
  return hcItemId(stack) == 'patchouli:guide_book' && String(stack.getComponentsPatch()).indexOf('hardcoded_guidebook') >= 0
}

let hcKitSteps = [
  hc.until('the kit screen', mc => hcScreen(mc) == $HcKitScreenClass, 600),
  hc.wait(20)
]
// Three kits: a screenshot of each, stepping through with the screen's next button.
for (let i = 0; i < 3; i++) {
  hcKitSteps.push(hc.run('note the kit', mc => HC_KIT.seen.push(hcKitName())))
  hcKitSteps.push(hc.shot('choice-' + i, 'the kit screen'))
  hcKitSteps.push(hc.run('next kit', mc => hcKitNext(mc)))
  hcKitSteps.push(hc.wait(5))
}
hcKitSteps = hcKitSteps.concat([
  hc.check('kit_screen_kits', mc => {
    let names = HC_KIT.seen.map(n => n.toLowerCase()).sort()
    return { ok: names.join(',') == 'adventurer,fairy,wretch', detail: 'the screen offered ' + HC_KIT.seen.join(', ') }
  }),
  hc.until('the Adventurer kit on the screen', mc => {
    if (hcKitName().toLowerCase() == 'adventurer') return true
    hcKitNext(mc); return false
  }, 40),
  hc.run('press the button that takes the kit', mc => {
    let buttons = []
    mc.screen.children().forEach(w => { try { buttons.push([w, String(w.getMessage().getString()).trim()]) } catch (e) { } })
    hcLog('kit screen buttons: ' + buttons.map(b => '"' + b[1] + '"').join(' '))
    // The two arrows cycle; the other button takes the kit shown.
    let take = buttons.filter(b => b[1].length > 1 && b[1] != '<' && b[1] != '>')
    if (take.length != 1) throw 'expected one button besides the arrows, found ' + take.length
    take[0][0].onPress()
  }),
  hc.until('the kit screen closed and the journal in hand', mc => mc.screen == null && hcIsJournal(mc.player.getMainHandItem()), 200),
  hc.wait(20),
  hc.check('kit_adventurer_on_join', mc => {
    let inv = mc.player.getInventory()
    let have = {}
    for (let i = 0; i < inv.getContainerSize(); i++) { let s = inv.getItem(i); if (!s.isEmpty()) have[hcItemId(s)] = (have[hcItemId(s)] || []).concat([i]) }
    let want = ['akashictome:tome', 'antiqueatlas:empty_antique_atlas', 'minecraft:recovery_compass', 'reliable_backpacks:backpack']
    let missing = want.filter(id => !have[id])
    let journalFirst = hcIsJournal(inv.getItem(0)) && inv.selected == 0
    return { ok: missing.length == 0 && journalFirst, detail: 'journal in the first slot, selected: ' + journalFirst +
      '; missing: ' + (missing.join(' ') || 'none') + '; inventory: ' + Object.keys(have).map(k => k + ' ' + have[k].join('/')).join(', ') }
  }),
  hc.shot('in-hand', 'the world on first join, journal in hand'),
  hc.run('open the inventory', mc => mc.setScreen(new (Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen'))(mc.player))),
  hc.shot('inventory', 'the inventory after taking the kit'),
  hc.close(),
  hc.wait(10)
])
hcScene('kit', 'world', hcKitSteps)
