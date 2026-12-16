// priority: 0
// Tool, not a measurement: writes the pack's starting kits. Starter Kit saves a kit from a player's inventory
// (/starterkit add), so a test player is dressed as each kit and the command run for it:
// - adventurer: the Cryptic Journal in the first hotbar slot (in hand on joining; its first chapter explains the
//   Tome), the prefilled Akashic Tome, an empty Antique Atlas, a recovery compass, and a backpack on the hotbar, not
//   worn, so it isn't missed (user's decision, 2026-12-16);
// - fairy: the journal, the Tome and an empty Antique Atlas (the Fairy race comes from
//   kubejs/server_scripts/starting_kits.js, keyed on the kit's player tag);
// - wretch: nothing.
// The atlas goes in empty: each player numbers their own by using it. A numbered one would give every player the same
// map.
// The Tome is built from the guidebook list in tests/selftest/zz_akashic_tome.js (KIT_TOME_BOOKS: every guidebook
// but the journal) by the Akashic Tome's own attachment recipe, so after a guidebook change, update that list and
// rerun this. The journal is the one its own recipe makes.
// Run:   PROBES=make_kits bash tests/run.sh
// Then:  copy tests/work/server/config/serilum/starterkit/kits/{adventurer,fairy,wretch}.txt to config/serilum/starterkit/kits/.
const $MkRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $MkReg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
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

function mkRun(server) {
  // The Tome as tests/selftest/zz_akashic_tome.js builds it (KubeJS scripts share one scope): its list
  // KIT_TOME_BOOKS, each attached in turn by the Akashic Tome's own recipe.
  let level = server.overworld()
  let tome = tomeBuildFrom(server, level, KIT_TOME_BOOKS)
  mkSay('tome built: ' + tomeDescribe(tome))
  let journal = tomeRecipe(server, 'hardcoded:hardcoded_guidebook').getResultItem(server.registryAccess()).copy()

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
  inv.setItem(0, journal.copy())
  inv.setItem(1, tome.copy())
  inv.setItem(2, mkItem('antiqueatlas:empty_antique_atlas'))
  inv.setItem(3, mkItem('minecraft:recovery_compass'))
  inv.setItem(4, mkItem('reliable_backpacks:backpack'))
  save('adventurer')

  reset()
  inv.setItem(0, journal.copy())
  inv.setItem(1, tome.copy())
  inv.setItem(2, mkItem('antiqueatlas:empty_antique_atlas'))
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
