// Test server only. QUEST_REFS comes from zz_quest_refs_data.js, which tests/run.sh generates from
// config/heracles/quests on every run (tests/tools/gen-quest-refs.ps1).

// Checks, once the server has loaded, that everything the quest book references exists here:
// items (tags must have members), entity types, structures (or structure tags) and advancements.
// An advancement also needs a display: Heracles' Tasks tab crashes the game on one without.
// Returns '' when fine, otherwise what is wrong.
const $QRBuiltIn = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
const $QRRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
const $QRTagKey = Java.loadClass('net.minecraft.tags.TagKey')
const $QRLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')

function questRefProblem(server, kind, id) {
  const isTag = id.charAt(0) == '#'
  const rl = $QRLocation.parse(isTag ? id.substring(1) : id)
  if (kind == 'item') {
    if (!isTag) return $QRBuiltIn.ITEM.containsKey(rl) ? '' : 'missing'
    let items = $QRBuiltIn.ITEM.getTag($QRTagKey.create($QRRegistries.ITEM, rl))
    return items.isPresent() && items.get().size() > 0 ? '' : 'empty or missing tag'
  }
  if (kind == 'entity') return $QRBuiltIn.ENTITY_TYPE.containsKey(rl) ? '' : 'missing'
  if (kind == 'structure') {
    let structures = server.registryAccess().registryOrThrow($QRRegistries.STRUCTURE)
    return (isTag ? structures.getTag($QRTagKey.create($QRRegistries.STRUCTURE, rl)).isPresent() : structures.containsKey(rl)) ? '' : 'missing'
  }
  const adv = server.getAdvancements().get(rl)
  if (!adv) return 'missing'
  return adv.value().display().isPresent() ? '' : 'has no display (the quest\'s Tasks tab crashes the game)'
}

ServerEvents.loaded(event => {
  const problems = []
  let checked = 0
  Object.keys(QUEST_REFS).forEach(kind => {
    Object.keys(QUEST_REFS[kind]).forEach(id => {
      checked++
      let problem = questRefProblem(event.server, kind, id)
      if (problem) problems.push(kind + ' ' + id + ' ' + problem + ' (first used in ' + QUEST_REFS[kind][id] + ')')
    })
  })
  console.info('[SELFTEST] ' + (problems.length == 0 ? 'PASS' : 'FAIL') + ' quest_references: ' + checked + ' checked, ' + problems.length + ' problems')
  problems.forEach(p => console.info('[SELFTEST]     ' + p))
})
