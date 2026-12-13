// Spelunkery's silver ores in granite, andesite, diorite and tuff, for Ice and Fire's silver.
//
// Spelunkery gives every ore a variant for the stone it sits in (granite iron ore and so on). It has
// these four for silver, but registers them only when Oreganized is installed, and Oreganized isn't in
// the pack, so Ice and Fire's silver showed up as plain stone silver ore inside granite and the rest.
// This registers them under Spelunkery's own IDs, so Spelunkery's textures, models, names and tags
// (c:ores/silver, needs_iron_tool, mineable/pickaxe, spelunkery:silver_ores) apply as they are.
// Properties are the ones Spelunkery itself gives these blocks: vanilla gold ore's (stone on maps, the bass drum
// under a note block) at strength 3, tuff's sound for the tuff one, and no XP, like its other metal-ore variants.
// Ice and Fire's plain silver ore differs only there: it gives 2 XP.
//
// The rest lives in kubejs/data:
//   iceandfire/worldgen/configured_feature/silver_ore.json   puts them in the world
//   spelunkery/loot_table/blocks/*_silver_ore.json            makes them drop Ice and Fire's raw silver
//   hardcoded/recipe/silver_ingot_from_*_spelunkery_silver_ores.json   smelting and blasting
// Create's crushing of silver ore takes the c:ores/silver tag, so it covers them already.
//
// If Oreganized is ever added (or Spelunkery starts registering these itself), the game will refuse
// to start with a duplicate registration: then delete this file and the loot tables.
StartupEvents.registry('block', event => {
  let $SilverSound = Java.loadClass('net.minecraft.world.level.block.SoundType')
  let $SilverMapColor = Java.loadClass('net.minecraft.world.level.material.MapColor')
  let $SilverInstrument = Java.loadClass('net.minecraft.world.level.block.state.properties.NoteBlockInstrument')
  ;[
    ['granite', $SilverSound.STONE],
    ['andesite', $SilverSound.STONE],
    ['diorite', $SilverSound.STONE],
    ['tuff', $SilverSound.TUFF]
  ].forEach(entry => {
    event.create('spelunkery:' + entry[0] + '_silver_ore')
      .soundType(entry[1])
      .mapColor($SilverMapColor.STONE)
      .instrument($SilverInstrument.BASEDRUM)
      .hardness(3)
      .resistance(3)
      .requiresTool(true)
  })
})
