// Checks that the pack's advancements stay out of the advancements screen: each trigger advancement hangs under
// hardcoded:root, which has no display, and the screen makes tabs only for roots with one. An advancement with no
// display of its own (a recipe unlock) never shows, wherever it hangs.
ServerEvents.loaded(event => {
  const wrong = []
  const state = { children: 0, rootOk: false }
  event.server.getAdvancements().getAllAdvancements().forEach(holder => {
    let id = '' + holder.id()
    if (id.indexOf('hardcoded:') != 0) return
    let adv = holder.value()
    if (id == 'hardcoded:root') {
      state.rootOk = !adv.display().isPresent() && !adv.parent().isPresent()
      return
    }
    if (!adv.display().isPresent()) return
    state.children++
    if (!adv.parent().isPresent() || '' + adv.parent().get() != 'hardcoded:root') wrong.push(id)
  })
  const ok = state.rootOk && wrong.length == 0 && state.children > 0
  console.info('[SELFTEST] ' + (ok ? 'PASS' : 'FAIL') + ' hidden_advancements: root without display ' + state.rootOk +
    ', ' + state.children + ' under it' + (wrong.length ? ', not under it: ' + wrong.join(' ') : ''))
})
