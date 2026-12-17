// Test client only. The pause screen: no UnionLib buttons there either.
hcScene('pause', 'world', [
  hc.run('pause', mc => mc.pauseGame(false)),
  hc.until('the pause screen', mc => hcScreen(mc).indexOf('PauseScreen') >= 0, 100),
  hc.shot('screen', 'the pause screen'),
  hc.check('pause_no_unionlib_buttons', mc => {
    let widgets = hcWidgets(mc)
    let union = widgets.filter(w => w[0].toLowerCase().indexOf('unionlib') >= 0)
    return { ok: union.length == 0, detail: 'buttons: ' + widgets.map(w => (w[1] || w[0].split('.').pop())).join(' | ') +
      '; from UnionLib: ' + (union.map(w => w[0]).join(' ') || 'none') }
  }),
  hc.close()
])
