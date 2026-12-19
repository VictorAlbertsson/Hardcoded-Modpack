// Test client only. The player guide on the advancements screen (the server tests check the tree; this shows it).
// 1. guide_client_tabs: the client has the Hardcoded tab, and the Cryptic Journal's unlocks (granted by the journal
//    scene) are on no tab.
// 2. Screenshot: the Hardcoded tab as the test player sees it before anything below is granted (the screen opens
//    centred on the tree).
// 3. Everything in the Hardcoded tab and in Hex Casting's tab is granted (/advancement), then each tab is
//    screenshotted from the top down, 6 rows of 16 pixels per shot.
const $GdScreen = Java.loadClass('net.minecraft.client.gui.screens.advancements.AdvancementsScreen')
function gdAdv(mc) { return mc.player.connection.getAdvancements() }
function gdKnown(mc, id) { return gdAdv(mc).get($HcRL.parse(id)) != null }
function gdOpen(mc, id) {
  let adv = gdAdv(mc)
  adv.setSelectedTab(adv.get($HcRL.parse(id)), true)
  mc.setScreen(new $GdScreen(adv))
}
// Positive rows scroll up. The tab clamps the scroll to its tree, so a large number reaches the top.
function gdScroll(mc, rows) { mc.screen.mouseScrolled(0, 0, 0, rows) }
function gdTabShots(id, name, what, shots) {
  let steps = [
    hc.run('open the ' + what + ' tab', mc => gdOpen(mc, id)),
    hc.until('the advancements screen', mc => hcScreen(mc).indexOf('AdvancementsScreen') >= 0, 100),
    hc.wait(5),
    hc.run('scroll to the top', mc => gdScroll(mc, 100))
  ]
  for (let i = 1; i <= shots; i++) {
    if (i > 1) steps.push(hc.run('scroll down', mc => gdScroll(mc, -6)))
    steps.push(hc.shot(name + '-' + i, 'the ' + what + ' tab, all granted, part ' + i + ' from the top'))
  }
  steps.push(hc.close())
  return steps
}

hcScene('guide', 'world', [
  hc.until('the Hardcoded tab on the client', mc => gdKnown(mc, 'hardcoded:root'), 200),
  hc.check('guide_client_tabs', mc => {
    let tabs = []
    gdAdv(mc).getTree().roots().forEach(node => {
      if (node.holder().value().display().isPresent()) tabs.push(String(node.holder().id()))
    })
    let journal = tabs.filter(id => id.indexOf('hardcoded:journal') == 0)
    return { ok: tabs.indexOf('hardcoded:root') >= 0 && journal.length == 0, detail: 'tabs: ' + tabs.join(' ') }
  }),
  hc.run('open the Hardcoded tab', mc => gdOpen(mc, 'hardcoded:root')),
  hc.until('the advancements screen', mc => hcScreen(mc).indexOf('AdvancementsScreen') >= 0, 100),
  hc.shot('before', 'the Hardcoded tab before the grants below (what a new player sees, plus anything earlier scenes earned)'),
  hc.close(),
  hc.command('advancement grant @s from hardcoded:root'),
  hc.command('advancement grant @s from hexcasting:root'),
  hc.until('the grants on the client', mc => gdKnown(mc, 'grendel:grendel/eaten') && gdKnown(mc, 'hardcoded:hexal/familiar'), 200),
  hc.wait(20),
  hc.run('clear the toasts', mc => mc.getToasts().clear())
].concat(gdTabShots('hardcoded:root', 'hardcoded', 'Hardcoded', 3))
 .concat(gdTabShots('hexcasting:root', 'hex', "Hex Casting's", 4))
 .concat([hc.run('clear the toasts', mc => mc.getToasts().clear())]))
