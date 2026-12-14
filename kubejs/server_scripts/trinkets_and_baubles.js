// Trinkets and Baubles (user's decisions, 2026-12-14): its trinkets are meant as boss loot, a nod to RLCraft, given
// out boss by boss as boss mods come into the pack. Until then the only one in play is the Fairy kit's Ring of
// Fairies, and nothing of the mod can be crafted or found:
// - All its recipes are removed here (Glowing Ingots included, so there's no reforging either).
// - Its chest loot is switched off in config/trinketsandbaubles-common.toml.
// - Its items are hidden from JEI (kubejs/client_scripts/hide_trinkets.js); unhide each one that gets a source.
// Players get one each of the slots its keepers would use: ring, body, belt, curio, hands and necklace
// (kubejs/data/trinketsandbaubles/curios/entities/shipin.json). Left out on purpose: night vision (Ring of Magic
// Sight, Dragon's Eye), free flight (Stone of Weightlessness), the mana items and the race potions.
// Checked by tests/selftest/zz_starter_kits.js.
ServerEvents.recipes(event => {
  event.remove({ mod: 'trinketsandbaubles' })
})
