// Test client only. The title screen: no UnionLib buttons (config/unionlib-client.toml turns its config and
// cosmetics buttons off), as players see it. Also lists the screen's buttons in the log.
hcScene('title', 'title', [
  hc.shot('screen', 'the title screen'),
  hc.check('title_no_unionlib_buttons', mc => {
    let widgets = hcWidgets(mc)
    let union = widgets.filter(w => w[0].toLowerCase().indexOf('unionlib') >= 0)
    return { ok: union.length == 0, detail: 'buttons: ' + widgets.map(w => (w[1] || w[0].split('.').pop())).join(' | ') +
      '; from UnionLib: ' + (union.map(w => w[0]).join(' ') || 'none') }
  })
])
