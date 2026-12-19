// Wrong mobs under the blood moon (startup_scripts/blood_moon.js picks the nights). While the blood moon is up, 1 in 5
// monsters that spawn naturally is wrong in one way, with nothing on it (no name, no particles) that says so:
// - swift: 35% faster;
// - hardy: twice the health, and harder to knock back;
// - burning: on fire until dawn without being hurt by it, and sets whatever it hits on fire (with arrows too);
// - flickering: now and then invisible for a moment.
// The trait is saved with the mob (entity tags). Burning and flickering are kept up only near players (within 48
// blocks, checked twice a second). Burning ends at dawn: its fire resistance runs out then, so undead burn in the
// sun as usual. Village siege zombies stay ordinary (Minecraft spawns them without NeoForge's spawn event).
// To Grendel a burning mob is a light like any fire (what looks lit protects).
// The listeners are in server_scripts/blood_moon.js; this is a startup script because only those may set global.
// (KubeJS's Rhino: no const inside top-level blocks.)

const WRONG_BLOOD_MOON = 'enhancedcelestials2defaultlunarevents:blood_moon'
const WRONG_CHANCE = 0.2
const WRONG_TRAITS = ['swift', 'hardy', 'burning', 'flickering']
const WRONG_TAG = 'hardcoded_wrong'
const WRONG_REACH = 48

// True if the blood moon is up in this level right now.
function hardcodedWrongMoonUp(level) {
  const data = Java.loadClass('dev.corgitaco.enhancedcelestials2core.EnhancedCelestials').lunarForecastWorldData(level)
  return data.isPresent() && '' + data.get().currentLunarEventHolder().getRegisteredName() == WRONG_BLOOD_MOON
}

function hardcodedWrongModifier(mob, attribute, name, amount, operation) {
  const $Modifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
  const $Operation = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  const instance = mob.getAttribute(attribute)
  if (instance) instance.addOrReplacePermanentModifier(new $Modifier(
    Java.loadClass('net.minecraft.resources.ResourceLocation').parse('hardcoded:blood_moon_' + name), amount,
    $Operation.valueOf(operation)))
}

// A hidden effect: no particles, no icon.
function hardcodedWrongEffect(mob, effect, ticks) {
  const $Instance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')
  mob.addEffect(new $Instance(effect, ticks, 0, true, false, false))
}

// Makes the mob wrong with this trait. level is the mob's (KubeJS shadows mob.level() with a property).
function hardcodedWrongMake(mob, trait, level) {
  const $Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  mob.addTag(WRONG_TAG)
  mob.addTag(WRONG_TAG + '_' + trait)
  if (trait == 'swift') {
    hardcodedWrongModifier(mob, $Attributes.MOVEMENT_SPEED, 'swift', 0.35, 'ADD_MULTIPLIED_BASE')
  } else if (trait == 'hardy') {
    hardcodedWrongModifier(mob, $Attributes.MAX_HEALTH, 'hardy', 1.0, 'ADD_MULTIPLIED_TOTAL')
    hardcodedWrongModifier(mob, $Attributes.KNOCKBACK_RESISTANCE, 'hardy', 0.5, 'ADD_VALUE')
    mob.setHealth(mob.getMaxHealth())
  } else if (trait == 'burning') {
    // Until 6:00 (day time 24000), when the sun is up.
    const untilDawn = 24000 - level.getDayTime() % 24000
    const fireResistance = Java.loadClass('net.minecraft.world.effect.MobEffects').FIRE_RESISTANCE
    hardcodedWrongEffect(mob, fireResistance, Math.max(200, untilDawn))
    mob.setRemainingFireTicks(40)
  }
}

// Keeps a wrong mob's trait up: relights a burning one (rain and water put it out for a moment), and now and then
// hides a flickering one. Called twice a second for wrong mobs near players.
function hardcodedWrongTend(mob) {
  const $Effects = Java.loadClass('net.minecraft.world.effect.MobEffects')
  const tags = mob.getTags()
  if (tags.contains(WRONG_TAG + '_burning')) {
    if (mob.hasEffect($Effects.FIRE_RESISTANCE) && !mob.isInWaterRainOrBubble() && mob.getRemainingFireTicks() < 20) {
      mob.setRemainingFireTicks(40)
    }
  } else if (tags.contains(WRONG_TAG + '_flickering')) {
    if (!mob.hasEffect($Effects.INVISIBILITY) && global.hardcodedWrongMobs.random() < 0.15) {
      hardcodedWrongEffect(mob, $Effects.INVISIBILITY, 20 + Math.floor(global.hardcodedWrongMobs.random() * 20))
    }
  }
}

// A mob about to spawn (in a server level): wrong, if the blood moon is up, it is a monster spawning naturally, and
// the dice say so.
function hardcodedWrongSpawn(mob, level, spawnType) {
  if ('' + spawnType != 'NATURAL') return
  if ('' + mob.getClassification(false).getName() != 'monster' || !hardcodedWrongMoonUp(level)) return
  const hooks = global.hardcodedWrongMobs
  if (hooks.random() >= WRONG_CHANCE) return
  const pick = Math.min(WRONG_TRAITS.length - 1, Math.floor(hooks.random() * WRONG_TRAITS.length))
  hardcodedWrongMake(mob, WRONG_TRAITS[pick], level)
}

// A hit (or an arrow) from a burning mob sets the target on fire.
function hardcodedWrongHit(target, source) {
  const attacker = source.getActual() // KubeJS's name for DamageSource.getEntity()
  if (attacker && attacker.getTags().contains(WRONG_TAG + '_burning') && attacker.isOnFire()) {
    target.igniteForSeconds(4)
  }
}

function hardcodedWrongScan(server) {
  const $Mob = Java.loadClass('net.minecraft.world.entity.Mob')
  server.getAllLevels().forEach(level => {
    const players = level.getPlayers()
    if (players.isEmpty()) return
    const seen = {}
    players.forEach(player => {
      level.getEntitiesOfClass($Mob, player.getBoundingBox().inflate(WRONG_REACH)).forEach(mob => {
        if (!mob.getTags().contains(WRONG_TAG) || seen[mob.getId()]) return
        seen[mob.getId()] = true
        hardcodedWrongTend(mob)
      })
    })
  })
}

global.hardcodedWrongMobs = {
  chance: WRONG_CHANCE,
  traits: WRONG_TRAITS,
  tag: WRONG_TAG,
  moonUp: hardcodedWrongMoonUp,
  make: hardcodedWrongMake,
  tend: hardcodedWrongTend,
  scan: hardcodedWrongScan,
  spawn: hardcodedWrongSpawn,
  hit: hardcodedWrongHit,
  random: () => Math.random()
}
