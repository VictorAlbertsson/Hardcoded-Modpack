// Test server only. The player guide: the Hardcoded advancement tab, and the pack's steps in Hex Casting's and Ice
// and Fire's tabs (kubejs/data/hardcoded/advancement/, and Grendel's two moved in by kubejs/data/grendel/).
// guide_tab: hardcoded:root is a tab (a display with a background, no parent), granted on joining, no toast.
// guide_tree: every guide advancement is loaded, under its parent, with a title and a description; toasts on;
//   chat only for goals and challenges; hidden only where meant. An advancement whose parent is gone (another mod
//   renamed it) isn't loaded at all, and shows here as missing.
// guide_journal_unlocks: the Cryptic Journal's unlocks hang under hardcoded:journal/root, which has no display, so
//   they never show on the advancements screen (the screen makes tabs only for roots with a display).
// guide_no_strays: every other hardcoded: advancement with a display is in the guide (none left over from the
//   quest book's hidden trackers).
const $GdTriggers = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').TRIGGER_TYPES

// id: [parent, frame, hidden]. Kept in step with the files by hand: a change to the tree changes this too.
const GUIDE = {
  'hardcoded:world/light_in_hand': ['hardcoded:root', 'task', false],
  'hardcoded:world/proper_light': ['hardcoded:world/light_in_hand', 'task', false],
  'hardcoded:world/new_moon': ['hardcoded:world/proper_light', 'challenge', false],
  'grendel:grendel/survived_bite': ['hardcoded:world/light_in_hand', 'task', false],
  'grendel:grendel/eaten': ['grendel:grendel/survived_bite', 'task', true],
  'hardcoded:world/no_rest': ['hardcoded:root', 'task', false],
  'hardcoded:world/grave': ['hardcoded:root', 'task', false],
  'hardcoded:gear/backpack_placed': ['hardcoded:root', 'task', false],
  'hardcoded:villagers/found': ['hardcoded:root', 'task', false],
  'hardcoded:villagers/cure_started': ['hardcoded:villagers/found', 'task', false],
  'hardcoded:villagers/second_chance': ['hardcoded:villagers/cure_started', 'task', false],
  'hardcoded:villagers/first_trade': ['hardcoded:villagers/second_chance', 'task', false],
  'hardcoded:villagers/experienced': ['hardcoded:villagers/first_trade', 'task', false],
  'hardcoded:villagers/master_cleric': ['hardcoded:villagers/experienced', 'goal', false],
  'hardcoded:villagers/baby': ['hardcoded:villagers/second_chance', 'task', false],
  'hardcoded:hex/first_cast': ['hardcoded:root', 'task', false],
  'hardcoded:hex/conjure_light': ['hardcoded:hex/first_cast', 'task', false],
  'hardcoded:hex/night_vision': ['hardcoded:hex/first_cast', 'task', false],
  'hardcoded:hex/flay_mind': ['hardcoded:hex/first_cast', 'challenge', false],
  'hardcoded:hexal/wisp': ['hexcasting:root', 'task', false],
  'hardcoded:hexal/cyclic_wisp': ['hardcoded:hexal/wisp', 'task', false],
  'hardcoded:hexal/wisp_light': ['hardcoded:hexal/cyclic_wisp', 'task', false],
  'hardcoded:hexal/wisp_smelt': ['hardcoded:hexal/cyclic_wisp', 'task', false],
  'hardcoded:hexal/wisp_use': ['hardcoded:hexal/cyclic_wisp', 'task', false],
  'hardcoded:hexal/wisp_mote': ['hardcoded:hexal/cyclic_wisp', 'task', false],
  'hardcoded:hexal/message': ['hardcoded:hexal/wisp', 'task', false],
  'hardcoded:hexal/slipway': ['hexcasting:root', 'task', false],
  'hardcoded:hexal/mote': ['hexcasting:root', 'task', false],
  'hardcoded:hexal/mote_craft': ['hardcoded:hexal/mote', 'task', false],
  'hardcoded:hexal/mote_trade': ['hardcoded:hexal/mote', 'task', false],
  'hardcoded:hexal/everbook': ['hexcasting:root', 'task', false],
  'hardcoded:hexal/accelerate': ['hexcasting:enlightenment', 'task', false],
  'hardcoded:hexal/gate': ['hexcasting:enlightenment', 'task', false],
  'hardcoded:hexal/familiar': ['hexcasting:enlightenment', 'task', false],
  'hardcoded:dragons/rider': ['iceandfire:iceandfire/dragon_egg', 'goal', false]
}

function gdReport(name, ok, detail) {
  console.info('[SELFTEST] ' + (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : ''))
}

ServerEvents.loaded(event => {
  const all = {}
  event.server.getAdvancements().getAllAdvancements().forEach(holder => { all['' + holder.id()] = holder.value() })
  const parentOf = adv => adv.parent().isPresent() ? '' + adv.parent().get() : null

  // guide_tab
  let root = all['hardcoded:root']
  let tab = []
  if (!root) tab.push('missing')
  else {
    let d = root.display().isPresent() ? root.display().get() : null
    if (!d) tab.push('no display')
    else {
      if (!d.getBackground().isPresent()) tab.push('no background')
      if (d.shouldShowToast()) tab.push('shows a toast')
    }
    if (parentOf(root)) tab.push('has a parent')
    let triggers = []
    root.criteria().values().forEach(c => triggers.push('' + $GdTriggers.getKey(c.trigger())))
    if (triggers.join() != 'minecraft:tick') tab.push('criteria ' + triggers.join(' '))
  }
  gdReport('guide_tab', tab.length == 0, tab.length ? tab.join(', ') : 'a tab with a background, granted on joining')

  // guide_tree
  let wrong = []
  let missing = []
  Object.keys(GUIDE).forEach(id => {
    let want = GUIDE[id]
    let adv = all[id]
    if (!adv) { missing.push(id); return }
    let d = adv.display().isPresent() ? adv.display().get() : null
    if (!d) { wrong.push(id + ' has no display'); return }
    let frame = ('' + d.getType().getSerializedName())
    let issues = []
    if (parentOf(adv) != want[0]) issues.push('parent ' + parentOf(adv))
    if (frame != want[1]) issues.push('frame ' + frame)
    if (d.isHidden() != want[2]) issues.push('hidden ' + d.isHidden())
    if (!d.shouldShowToast()) issues.push('no toast')
    if (d.shouldAnnounceChat() != (frame != 'task')) issues.push('chat ' + d.shouldAnnounceChat())
    if (('' + d.getTitle().getString()).length == 0) issues.push('no title')
    if (('' + d.getDescription().getString()).length == 0) issues.push('no description')
    if (issues.length) wrong.push(id + ' (' + issues.join(', ') + ')')
  })
  gdReport('guide_tree', wrong.length == 0 && missing.length == 0, Object.keys(GUIDE).length + ' advancements' +
    (missing.length ? '; missing: ' + missing.join(' ') : '') + (wrong.length ? '; wrong: ' + wrong.join('; ') : ''))

  // guide_journal_unlocks
  let jroot = all['hardcoded:journal/root']
  let jrootOk = !!jroot && !jroot.display().isPresent() && !parentOf(jroot)
  let unlocks = 0
  let astray = []
  Object.keys(all).forEach(id => {
    if (id.indexOf('hardcoded:journal/') != 0 || id == 'hardcoded:journal/root') return
    unlocks++
    if (parentOf(all[id]) != 'hardcoded:journal/root') astray.push(id)
  })
  gdReport('guide_journal_unlocks', jrootOk && unlocks > 0 && astray.length == 0, 'root without display ' + jrootOk +
    ', ' + unlocks + ' unlocks' + (astray.length ? ', not under it: ' + astray.join(' ') : ' under it'))

  // guide_no_strays
  let strays = []
  Object.keys(all).forEach(id => {
    if (id.indexOf('hardcoded:') != 0 || id == 'hardcoded:root' || id.indexOf('hardcoded:journal/') == 0) return
    if (all[id].display().isPresent() && !GUIDE[id]) strays.push(id)
  })
  gdReport('guide_no_strays', strays.length == 0, strays.length ? 'not in the guide: ' + strays.join(' ') : 'none')
})
