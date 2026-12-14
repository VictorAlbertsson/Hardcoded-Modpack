// priority: 0
// Tool, not a measurement: writes the pack's starting kits. Starter Kit saves a kit from a player's inventory
// (/starterkit add), so a test player is dressed as each kit and the command run for it:
// - adventurer: the prefilled Akashic Tome, a recovery compass, and a backpack worn in the Curios back slot;
// - fairy: the Tome, and the Ring of Fairies with Curse of Binding and Soulbound worn in the ring slot;
// - wretch: nothing.
// The Tome is built from the guidebook list in tests/selftest/zz_akashic_tome.js (TOME_BOOK_RECIPES) by the Akashic
// Tome's own attachment recipe, so after a guidebook change, update that list and rerun this.
// Run:   PROBES=make_kits bash tests/run.sh
// Then:  copy tests/work/server/config/serilum/starterkit/kits/{adventurer,fairy,wretch}.txt to config/serilum/starterkit/kits/.
const $MkRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $MkReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $MkRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
const $MkResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
const $MkStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $MkUUID = Java.loadClass('java.util.UUID')
const $MkProfile = Java.loadClass('com.mojang.authlib.GameProfile')
const $MkServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const $MkClientInfo = Java.loadClass('net.minecraft.server.level.ClientInformation')
const $MkFakePlayers = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayerFactory')
const $MkCurios = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
const MK = { tick: 0, done: false }

function mkSay(msg) { console.info('[PROBE] make_kits ' + msg) }
function mkItem(id) { return new $MkStack($MkReg.ITEM.get($MkRL.parse(id)), 1) }
function mkEnchant(server, stack, id) {
  let key = $MkResourceKey.create($MkRegistries.ENCHANTMENT, $MkRL.parse(id))
  stack.enchant(server.registryAccess().lookupOrThrow($MkRegistries.ENCHANTMENT).getOrThrow(key), 1)
}

function mkRun(server) {
  // The Tome as tests/selftest/zz_akashic_tome.js builds it (KubeJS scripts share one scope): its guidebook list
  // TOME_BOOK_RECIPES, each attached in turn by the Akashic Tome's own recipe.
  let level = server.overworld()
  let tome = mkItem('akashictome:tome')
  TOME_BOOK_RECIPES.forEach(id => {
    tome = tomeAttach(server, level, tome, tomeRecipe(server, id).getResultItem(server.registryAccess()).copy())
    if (!tome) throw new Error('the Tome refused the book from ' + id)
  })
  mkSay('tome built: ' + tomeDescribe(tome))

  let p = new $MkServerPlayer(server, level, new $MkProfile($MkUUID.randomUUID(), 'KitMaker'), $MkClientInfo.createDefault())
  p.connection = $MkFakePlayers.getMinecraft(level).connection
  let curios = $MkCurios.getCuriosInventory(p).get()
  let slots = []
  curios.getCurios().keySet().forEach(k => slots.push(String(k)))
  mkSay('a player\'s Curios slots: ' + slots.sort().join(', '))
  let inv = p.getInventory()
  let run = cmd => server.getCommands().performPrefixedCommand(p.createCommandSourceStack().withPermission(4), cmd)
  // add writes the kit's file, overwriting the pack's own on a rerun. (set would first move every other kit to
  // inactive/, and Starter Kit then recreates its example kits.)
  const Vars = Java.loadClass('com.serilum.starterkit_common_neoforge.data.Variables')
  let save = kit => run('starterkit add ' + kit)
  let reset = () => { inv.clearContent(); curios.setEquippedCurio('back', 0, $MkStack.EMPTY); curios.setEquippedCurio('ring', 0, $MkStack.EMPTY) }

  reset()
  inv.setItem(0, tome.copy())
  inv.setItem(1, mkItem('minecraft:recovery_compass'))
  curios.setEquippedCurio('back', 0, mkItem('reliable_backpacks:backpack'))
  save('adventurer')

  reset()
  inv.setItem(0, tome.copy())
  let ring = mkItem('trinketsandbaubles:fairies_ring')
  mkEnchant(server, ring, 'minecraft:binding_curse')
  mkEnchant(server, ring, 'yigd:soulbound')
  curios.setEquippedCurio('ring', 0, ring)
  save('fairy')

  reset()
  save('wretch')

  ;['adventurer', 'fairy', 'wretch'].forEach(k => mkSay(k + ': gear ' + (Vars.starterGearEntries.get(k) == null ? 'MISSING' : 'saved') +
    ', slots ' + String(Vars.starterKitModSlotGear.get(k)).replace(/\s+/g, ' ').substring(0, 220)))
}

ServerEvents.tick(event => {
  if (MK.done || ++MK.tick < 60) return
  MK.done = true
  try { mkRun(event.server) } catch (e) { mkSay('failed: ' + e) }
})
