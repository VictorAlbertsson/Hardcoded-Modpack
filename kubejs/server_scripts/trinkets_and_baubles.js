// Trinkets and Baubles (user's decisions, 2026-12-14 and 2026-12-16): its trinkets are boss loot, a nod to RLCraft.
// Nothing of the mod can be crafted or found in chests:
// - All its recipes are removed here (Glowing Ingots included, so there's no reforging either).
// - Its chest loot is switched off in config/trinketsandbaubles-common.toml.
// Cataclysm's bosses drop one trinket each, as a rare bonus on top of their own loot: 15% per kill, 5% for the Amethyst
// Crab's Teddy Bear, only when a player gets the kill, Looting doesn't raise it
// (kubejs/data/hardcoded/loot_modifiers/boss_trinkets/, one file per boss). The Fairy kit gives the
// Fairy race as the ring's effect, not the ring (kubejs/server_scripts/starting_kits.js).
// Players get one each of the slots its keepers would use: ring, body, belt, hands and necklace
// (kubejs/data/trinketsandbaubles/curios/entities/shipin.json). Its two inertia stones and the Teddy Bear carry Curios'
// generic curio tag, which fits every slot, so they'd come on top of everything else; here they go in the charm slot
// only. Players get no generic curio slot (user's decision, 2026-12-19): the only items left that fit it (the Stone
// of Weightlessness and Artifacts' Whoopee Cushion) fit every other slot too.
// Trinkets left out of the boss loot on purpose: night vision (Ring of Magic Sight, Dragon's Eye), free flight (Stone
// of Weightlessness), the mana items (Arcane Orb, Magnetic Stone) and the race potions and rings.
// Checked by tests/selftest/zz_starter_kits.js and zz_cataclysm_artifacts.js.
ServerEvents.recipes(event => {
  event.remove({ mod: 'trinketsandbaubles' })
})

ServerEvents.tags('item', event => {
  const charms = ['trinketsandbaubles:inertia_null_stone', 'trinketsandbaubles:greater_inertia_stone', 'trinketsandbaubles:teddy_bear']
  event.remove('curios:curio', charms)
  event.add('curios:charm', charms)
})
