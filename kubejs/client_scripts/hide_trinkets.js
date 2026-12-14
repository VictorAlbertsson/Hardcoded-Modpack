// Trinkets and Baubles items can't be crafted or found yet (kubejs/server_scripts/trinkets_and_baubles.js), so JEI
// doesn't list them. When a trinket becomes boss loot, exclude it here so JEI shows it.
RecipeViewerEvents.removeEntriesCompletely('item', event => {
  event.remove('@trinketsandbaubles')
})
