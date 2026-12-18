// Test server only. No Man's Delight's cleaver in an anvil. Its bronze tier (the anonymous Tier in BronzeMaterial,
// No Man's Delight 2.2.0) returns null as its repair material. The anvil asks a damageable item whether the second
// item repairs it, so a cleaver and anything at all threw a NullPointerException. The pack's own mod
// (mixin/BronzeTierMixin) turns that null into an empty ingredient: nothing repairs a cleaver, as No Man's Delight
// means, and two cleavers still combine.
// nmd_cleaver_anvil: in an anvil, a damaged cleaver with a stick gives no result and no error, and with a second
// cleaver gives a less damaged cleaver.
ServerEvents.loaded(event => {
  const name = 'nmd_cleaver_anvil'
  const report = (ok, detail) => console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' ' + name + ': ' + detail)
  if (!Platform.isLoaded('nomansdelight')) { report(false, 'No Man\'s Delight not loaded'); return }
  const AnvilMenu = Java.loadClass('net.minecraft.world.inventory.AnvilMenu')
  const FakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
  const Stack = Java.loadClass('net.minecraft.world.item.ItemStack')
  const Reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  const RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  const item = id => Reg.ITEM.get(RL.parse(id))
  const player = FakePlayers.getMinecraft(event.server.overworld())
  const cleaver = damage => { const s = new Stack(item('nomansdelight:cleaver')); s.setDamageValue(damage); return s }
  // Inputs are slots 0 and 1, the result slot 2; putting an item in works out the result, as the anvil does.
  const anvil = second => {
    const menu = new AnvilMenu(0, player.getInventory())
    menu.getSlot(0).set(cleaver(300))
    menu.getSlot(1).set(second)
    return menu.getSlot(2).getItem()
  }
  try {
    let withStick = anvil(new Stack(item('minecraft:stick')))
    let withCleaver = anvil(cleaver(300))
    let combined = String(Reg.ITEM.getKey(withCleaver.getItem())) == 'nomansdelight:cleaver' && withCleaver.getDamageValue() < 300
    report(withStick.isEmpty() && combined, 'cleaver + stick: ' + (withStick.isEmpty() ? 'no result' : withStick) +
      '; cleaver + cleaver (300 damage each): ' + (withCleaver.isEmpty() ? 'no result' : withCleaver + ' with ' +
      withCleaver.getDamageValue() + ' damage'))
  } catch (e) {
    report(false, 'the anvil threw ' + e)
  }
})
