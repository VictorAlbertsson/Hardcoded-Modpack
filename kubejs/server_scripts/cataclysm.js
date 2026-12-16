// L_Ender's Cataclysm and Artifacts (2.0.0, user's decisions 2026-12-15).
// Curios: players keep one slot of each kind, and Cataclysm's own extra kinds are left out.
// - kubejs/data/cataclysm/curios/entities/slots.json gives players only head, necklace, hands and feet from
//   Cataclysm (not its rings, waist and talisman slots). Its ring, belts and skull go in the pack's ring, belt and
//   charm slots instead (tags below). Its belts would add two talisman slots each; with no talisman slot on players
//   there's nothing for that to add to.
// - kubejs/data/{cataclysm,artifacts}/curios/slots/hands.json: one hands slot (both mods ask for two, and Curios
//   takes the largest size asked for).
// Left out, because they work around pack rules (their recipes are removed here):
// - Cursium Helmet: shows mobs through walls.
// - Ignitium Elytra Chestplate: an elytra in the chest slot, which gets around backpack and elytra sharing the back
//   slot.
// Artifacts' own exclusions (Night Vision Goggles, Scarf of Invisibility, Helium Flamingo) are in
// config/artifacts/items.toml: not generated as loot, effects off.
// Checked by tests/selftest/zz_cataclysm_artifacts.js and the curios_slots test in zz_starter_kits.js.
ServerEvents.recipes(event => {
  event.remove({ id: 'cataclysm:smithing/cursium_helmet' })
  event.remove({ id: 'cataclysm:weapon_infusion/ignitium_elytra_chestplate' })
})

ServerEvents.tags('item', event => {
  event.add('curios:ring', 'cataclysm:ring_of_grudged')
  event.add('curios:belt', ['cataclysm:belt_of_beginner', 'cataclysm:belt_of_monstrosity'])
  event.add('curios:charm', 'cataclysm:unbreakable_skull')
})
