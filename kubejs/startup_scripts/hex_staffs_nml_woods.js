// Hex Casting staffs for No Man's Land's woods: maple, pine, walnut and willow.
//
// Hex has a staff for every vanilla wood but none for NML's. These are real Hex staffs (its ItemStaff class, one per
// stack, as Hex's own), so they cast exactly like an oak staff. Each is a recolour of one of Hex's drawings in that
// wood's planks colours: pine and willow follow the spruce staff, maple and walnut the oak staff.
//
// The rest:
//   kubejs/assets/hardcoded/          textures, models (handheld rod, as Hex's) and names
//   kubejs/data/hardcoded/recipe/staff/   Hex's staff recipe with the NML planks
//   kubejs/data/hardcoded/advancement/recipes/tools/staff/   unlocks the recipe with charged amethyst, as Hex's
//   kubejs/data/hexcasting/tags/item/staves.json   counts them as staffs (the "craft a staff" quest uses this tag)
StartupEvents.registry('item', event => {
  let $StaffItem = Java.loadClass('at.petrak.hexcasting.common.items.ItemStaff')
  let $StaffProperties = Java.loadClass('net.minecraft.world.item.Item$Properties')
  ;['maple', 'pine', 'walnut', 'willow'].forEach(wood => {
    event.createCustom('hardcoded:staff/' + wood, () => new $StaffItem(new $StaffProperties().stacksTo(1)))
  })
})
