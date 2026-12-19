// The player guide's spell advancements: notices the spells the former Media and Wisp & Mote quests asked for and
// grants the advancements in kubejs/data/hardcoded/advancement/hex/ (the Hardcoded tab) and hexal/ (Hex Casting's
// tab) for them. See also kubejs/server_scripts/hardcoded_quests.js.
//
// Performance rules:
// - The per-pattern hook is attached to a cast only while its caster still lacks one of these
//   advancements. Once a player has them all, each cast costs one cheap check and nothing per pattern.
// - Only cyclic wisps' casts are hooked (for the quests about wisps at work), and only 1 in
//   WISP_SAMPLE of them, so a large wisp base adds little even before those quests are done.
// - Patterns are matched by their angle signature against a small table built once per world.
// - Any error disables the hook for the rest of the session instead of breaking casting. The hook's
//   work runs inside a FutureTask, which keeps whatever is thrown: a JS catch misses exceptions that
//   Rhino raises from inside its own interpreter.
//
// KubeJS's Rhino, things that broke this script before (found by the test server):
// - Inside a block (if, try, loop) declare with let: Rhino rejects or freezes a const there.
// - Test Java objects for null with !x, never x == null: KubeJS gives some Minecraft types
//   (ResourceKey among them) their own == that throws on null.
// - Entities' UUID strings come from getStringUuid(); KubeJS renames getStringUUID().
//
// The create listener is registered once per game launch (Hex keeps listeners in a static list), so
// `/kjs reload startup_scripts` replaces the behaviour below without stacking listeners.

const HexAPI = HexJS.APIFlat
const CastingEnvironment = HexAPI.CastingEnvironment
const PatternIota = HexAPI.PatternIota
const PatternRegistryManifest = HexAPI.PatternRegistryManifest
const IXplatAbstractions = HexAPI.IXplatAbstractions
const PostExecution = HexJS.CastingEnvironmentComponentJS.PostExecution
const ServerPlayer = Java.loadClass('net.minecraft.server.level.ServerPlayer')
const ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
const FutureTask = Java.loadClass('java.util.concurrent.FutureTask')

// Hex action id -> advancements granted when the caster's own cast runs it.
const PLAYER_ACTIONS = {
  'hexcasting:conjure_light': ['hardcoded:hex/conjure_light'],
  'hexcasting:potion/night_vision': ['hardcoded:hex/night_vision'],
  'hexcasting:brainsweep': ['hardcoded:hex/flay_mind'],
  'hexal:wisp/summon/projectile': ['hardcoded:hexal/wisp'],
  'hexal:wisp/summon/ticking': ['hardcoded:hexal/wisp', 'hardcoded:hexal/cyclic_wisp'],
  'hexal:tick': ['hardcoded:hexal/accelerate'],
  'hexal:gate/make': ['hardcoded:hexal/gate'],
  'hexal:everbook/write': ['hardcoded:hexal/everbook'],
  'hexal:wisp/seon/set': ['hardcoded:hexal/familiar'],
  'hexal:link/comm/send': ['hardcoded:hexal/message'],
  'hexal:mote/make': ['hardcoded:hexal/mote'],
  'hexal:mote/craft': ['hardcoded:hexal/mote_craft'],
  'hexal:mote/trade': ['hardcoded:hexal/mote_trade']
}
// Hex action id -> advancements granted when a cyclic wisp runs it for its owner. A wisp doing
// what a player quest asks for counts for that quest too.
const WISP_ACTIONS = {
  'hexal:smelt': ['hardcoded:hexal/wisp_smelt'],
  'hexcasting:conjure_light': ['hardcoded:hexal/wisp_light'],
  'hexal:mote/make': ['hardcoded:hexal/mote', 'hardcoded:hexal/wisp_mote'],
  'hexal:mote/use_on': ['hardcoded:hexal/wisp_use'],
  'hexal:link/comm/send': ['hardcoded:hexal/message'],
  'hexal:mote/craft': ['hardcoded:hexal/mote_craft'],
  'hexal:mote/trade': ['hardcoded:hexal/mote_trade']
}
// Great spells: their pattern differs per world, so it is read from the world's save.
const PER_WORLD = {
  'hexcasting:potion/night_vision': true,
  'hexcasting:brainsweep': true,
  'hexal:tick': true,
  'hexal:gate/make': true,
  'hexal:wisp/seon/set': true
}
const WISP_SAMPLE = 20

let WispCastEnv = null
let TickingWisp = null
let hexalReady = !Platform.isLoaded('hexal')
try {
  if (!hexalReady) {
    WispCastEnv = Java.loadClass('ram.talia.hexal.api.casting.eval.env.WispCastEnv')
    TickingWisp = Java.loadClass('ram.talia.hexal.common.entities.TickingWisp')
    hexalReady = true
  }
} catch (e) {
  console.error('[Hardcoded] Could not load Hexal classes, so wisp casts cannot be told apart: ' + e)
}

const H = global.hardcodedHexQuests = global.hardcodedHexQuests || {}
H.disabled = !hexalReady // without telling wisp casts apart, every wisp cast would be hooked
H.index = null
H.players = {}

function fail(e) {
  if (!H.disabled) console.error('[Hardcoded] Hex quest hook disabled after an error: ' + e)
  H.disabled = true
}

// Runs fn so that nothing it throws can reach Hex: FutureTask.run() keeps any exception, and get()
// rethrows it as an ExecutionException, which a JS catch does see.
function contained(fn) {
  const task = new FutureTask(() => { fn(); return true })
  task.run()
  try {
    task.get()
  } catch (e) {
    fail(e)
  }
}

function signatureOf(pattern) {
  return '' + pattern.getSignature().toAnglesString()
}

// Builds { player: {signature: [advancement]}, wisp: {...} } for the current world.
function buildIndex(env) {
  const overworld = env.getWorld().getServer().overworld()
  const registry = IXplatAbstractions.INSTANCE.getActionRegistry()
  const index = { player: {}, wisp: {} }
  const add = (actions, into) => {
    Object.keys(actions).forEach(id => {
      const entry = registry.get(ResourceLocation.parse(id))
      if (!entry) {
        console.warn('[Hardcoded] Unknown Hex action ' + id)
        return
      }
      let pattern = entry.prototype()
      if (PER_WORLD[id]) {
        let key = registry.getResourceKey(entry)
        pattern = key.isPresent() ? PatternRegistryManifest.getCanonicalStrokesPerWorld(key.get(), overworld) : null
      }
      if (!pattern) {
        console.warn('[Hardcoded] No pattern found for Hex action ' + id)
        return
      }
      into[signatureOf(pattern)] = actions[id]
    })
  }
  add(PLAYER_ACTIONS, index.player)
  add(WISP_ACTIONS, index.wisp)
  return index
}

// The advancements from `actions` that the player still lacks.
function remaining(player, actions) {
  const todo = { left: {}, n: 0 }
  Object.keys(actions).forEach(id => {
    actions[id].forEach(adv => {
      if (!todo.left[adv] && !player.isAdvancementDone(adv)) {
        todo.left[adv] = true
        todo.n++
      }
    })
  })
  return todo
}

function stateOf(player) {
  const uuid = player.getStringUuid()
  let state = H.players[uuid]
  if (!state) {
    state = H.players[uuid] = { player: remaining(player, PLAYER_ACTIONS), wisp: remaining(player, WISP_ACTIONS) }
  }
  return state
}

function attach(env, player, table, todo) {
  env.addExtension(new PostExecution('hardcoded:quests', result => {
    if (H.disabled || todo.n == 0) return null
    contained(() => {
      const iota = result.getCast()
      if (!(iota instanceof PatternIota)) return
      const advs = table[signatureOf(iota.getPattern())]
      if (advs === undefined) return
      if ('' + result.getResolutionType().name() != 'EVALUATED') return
      advs.forEach(adv => {
        if (todo.left[adv]) {
          delete todo.left[adv]
          todo.n--
          player.unlockAdvancement(adv)
        }
      })
    })
    return null
  }))
}

H.onCreate = env => {
  if (H.disabled) return
  contained(() => {
    const caster = env.getCastingEntity() // for a wisp's cast, this is the wisp's owner
    if (!(caster instanceof ServerPlayer)) return
    const state = stateOf(caster)
    let todo
    let table
    if (WispCastEnv && env instanceof WispCastEnv) {
      if (state.wisp.n == 0 || !(env.getWisp() instanceof TickingWisp)) return
      if (Math.random() * WISP_SAMPLE >= 1) return
      todo = state.wisp
      if (!H.index) H.index = buildIndex(env)
      table = H.index.wisp
    } else {
      if (state.player.n == 0) return
      todo = state.player
      if (!H.index) H.index = buildIndex(env)
      table = H.index.player
    }
    attach(env, caster, table, todo)
  })
}

// Called from kubejs/server_scripts/hardcoded_quests.js.
H.reset = () => {
  H.index = null
  H.players = {}
}
H.forget = uuid => {
  delete H.players[uuid]
}

if (!H.installed) {
  H.installed = true
  CastingEnvironment.addCreateEventListener((env, image) => {
    const hooks = global.hardcodedHexQuests
    if (hooks && hooks.onCreate) hooks.onCreate(env)
  })
}
