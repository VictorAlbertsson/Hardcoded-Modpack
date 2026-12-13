// Checks that Grendel's No Villages datapack is active in a new world: the villages structure set is empty.
ServerEvents.loaded(event => {
  const Registries = Java.loadClass('net.minecraft.core.registries.Registries')
  const Location = Java.loadClass('net.minecraft.resources.ResourceLocation')
  const villages = event.server.registryAccess().registryOrThrow(Registries.STRUCTURE_SET).get(Location.parse('minecraft:villages'))
  if (!villages) {
    console.info('[SELFTEST] FAIL no_villages: there is no minecraft:villages structure set')
    return
  }
  const count = villages.structures().size()
  console.info('[SELFTEST] ' + (count == 0 ? 'PASS' : 'FAIL') + ' no_villages: the villages structure set holds ' + count + ' structures')
})
