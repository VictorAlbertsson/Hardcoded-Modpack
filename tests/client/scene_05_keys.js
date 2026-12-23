// Test client only. The pack's default keys (config/defaultoptions/keybindings.txt, read by Default Options): one key
// moved and the rest unbound, so that no two bound keys collide (user's request, 2026-12-23; README, "Keys").
// Default Options sets each listed key's default, so Reset in Controls goes to it, and moves a key still on its old
// default; the harness starts with no keys in options.txt, as a new install does, so every key is on its default.
// - keybinding_defaults: the keys below are where the file puts them, as key and as default, with no modifier.
//   Voice Chat's menu is on B (V is Cataclysm's Cursium boots); Curios (its inventory button stays), TreeChop's
//   settings, every Trinkets and Baubles key (their items and races are left out) and every JEI key (JEI is hidden;
//   Mod Recipe Book reads JEI's recipes but none of its keys) are unbound; Ice and Fire's dragon keys and
//   Cataclysm's armor keys keep their own defaults.
// - keybinding_collisions: no two bound keys collide (KeyMapping.same, which the Controls screen marks red), so a
//   mod that brings a clashing key fails here.
// run-client.sh adds keybindings_file: every line of the file matched a key (Default Options' "Applied N defaults"
// equals the line count), so a key a mod update renamed shows up. Scripts can't read files.
// Names carry a Ks prefix: KubeJS startup scripts share one scope.
const KS_KEYS = {
  'key.voice_chat': 'key.keyboard.b', 'key.curios.open.desc': '', 'treechop.key.open_settings_overlay': '',
  'key.dragon_strike': 'key.keyboard.g', 'key.dragon_fireAttack': 'key.keyboard.r', 'key.dragon_down': 'key.keyboard.x',
  'key.cataclysm.helmet_ability': 'key.keyboard.c', 'key.cataclysm.chestplate_ability': 'key.keyboard.y',
  'key.cataclysm.boots_ability': 'key.keyboard.v'
}
const KS_UNBOUND_MODS = ['key.jei.', 'key.trinketsandbaubles.']
function ksName(key, mod) { mod = String(mod); return (mod != 'NONE' ? mod + '+' : '') + String(key.getName()) }
function ksBound(k) { return String(k.getKey().getName()) != 'key.keyboard.unknown' }

hcScene('keys', 'title', [
  hc.check('keybinding_defaults', mc => {
    const maps = mc.options.keyMappings, problems = [], seen = {}
    let unbound = 0
    for (let i = 0; i < maps.length; i++) {
      let k = maps[i], name = String(k.getName()), want = KS_KEYS[name]
      if (want === undefined && KS_UNBOUND_MODS.some(p => name.startsWith(p))) { want = ''; unbound++ }
      if (want === undefined) continue
      seen[name] = true
      want = want || 'key.keyboard.unknown'
      let now = ksName(k.getKey(), k.getKeyModifier()), def = ksName(k.getDefaultKey(), k.getDefaultKeyModifier())
      if (now != want || def != want) problems.push(name + ' is ' + now + ' (default ' + def + '), not ' + want)
    }
    Object.keys(KS_KEYS).forEach(n => { if (!seen[n]) problems.push(n + ' missing') })
    return { ok: problems.length == 0 && unbound >= 50, detail: (problems.join('; ') || 'all as planned') + ' | ' +
      Object.keys(KS_KEYS).length + ' named keys, ' + unbound + ' JEI and Trinkets and Baubles keys unbound' }
  }),
  hc.check('keybinding_collisions', mc => {
    const maps = mc.options.keyMappings, pairs = []
    let bound = 0
    for (let i = 0; i < maps.length; i++) {
      let k = maps[i]
      if (!ksBound(k)) continue
      bound++
      for (let j = i + 1; j < maps.length; j++) {
        let o = maps[j]
        if (ksBound(o) && (k.same(o) || o.same(k)))
          pairs.push(ksName(k.getKey(), k.getKeyModifier()) + ': ' + k.getName() + ' / ' + o.getName())
      }
    }
    return { ok: pairs.length == 0, detail: maps.length + ' key mappings, ' + bound + ' bound; collisions: ' +
      (pairs.join('; ') || 'none') }
  })
])
