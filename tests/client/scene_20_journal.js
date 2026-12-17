// Test client only. The Cryptic Journal as the client loads and draws it (the server tests can't: Patchouli only
// builds pages on a client). Uses JOURNAL_* from zz_journal_data.js, which run-client.sh generates as run.sh does.
// 1. journal_client_loaded: Patchouli built the book's contents without an error, with every entry the files have.
// 2. journal_client_locks_new_player: a player who has just joined sees only First Pages open.
// 3. Screenshots: the landing page and every spread of First Pages, as a new player sees them (key names such as
//    "Right Button" come from the player's own key bindings).
// 4. journal_client_locks_all_open: with every unlock granted (/advancement), every entry opens, and the Fusion
//    entry shows all its pages (each has its own lock).
// 5. Screenshots: the landing page and every spread of every entry, unlocked.
const $HcBooks = Java.loadClass('vazkii.patchouli.common.book.BookRegistry')
const HC_BOOK = 'patchouli:hardcoded_guidebook'
const HC_JOURNAL = { entries: [] }

function hcBookContents() { return $HcBooks.INSTANCE.books.get($HcRL.parse(HC_BOOK)).getContents() }
// The book's entries as [id, category id, locked, page count], sorted by category then id.
function hcBookEntries() {
  let out = []
  hcBookContents().entries.forEach((id, e) => out.push([String(id), String(e.getCategory().getId()), e.isLocked(), e.getPages().size()]))
  out.sort((a, b) => (a[1] + ' ' + a[0]) < (b[1] + ' ' + b[0]) ? -1 : 1)
  return out
}
// Opens the book on its landing page: Patchouli otherwise reopens the page last read.
function hcOpenLanding() { let c = hcBookContents(); c.guiStack.clear(); c.currentGui = null; $HcPatchouli.get().openBookGUI($HcRL.parse(HC_BOOK)) }
function hcOpenEntry(id, page) { $HcPatchouli.get().openBookEntry($HcRL.parse(HC_BOOK), $HcRL.parse(id), page) }
// Steps that open each spread of each entry the filter accepts and take a screenshot of it. The entry list is read
// when the first of these steps runs, so it reflects the locks at that moment.
function hcEntryShots(tag, filter) {
  return [hc.run('list the entries (' + tag + ')', mc => {
    HC_JOURNAL.entries = hcBookEntries().filter(filter)
    let steps = []
    HC_JOURNAL.entries.forEach(e => {
      for (let p = 0; p < Math.max(1, e[3]); p += 2) {
        let id = e[0], page = p, name = tag + '-' + id.split(':').pop().replace(/\//g, '-') + (e[3] > 2 ? '-' + (p / 2 + 1) : '')
        steps.push({ scene: 'journal', step: hc.run('open ' + id + ' at page ' + page, mc => hcOpenEntry(id, page)) })
        steps.push({ scene: 'journal', step: hc.until('the entry screen', mc => hcScreen(mc).indexOf('GuiBookEntry') >= 0, 60) })
        steps.push({ scene: 'journal', step: hc.shot(name, id + ', pages ' + (page + 1) + '-' + Math.min(page + 2, e[3]) + ' of ' + e[3]) })
      }
    })
    // Run them next, before the rest of this scene.
    HC.queue = [HC.queue[0]].concat(steps).concat(HC.queue.slice(1))
  })]
}

hcScene('journal', 'world', [
  hc.check('journal_client_loaded', mc => {
    let c = hcBookContents()
    let n = hcBookEntries().length
    return { ok: !c.isErrored() && n == JOURNAL_ENTRY_COUNT, detail: 'errored: ' + c.isErrored() +
      (c.isErrored() ? ' (' + c.getException() + ')' : '') + '; entries: ' + n + ' of ' + JOURNAL_ENTRY_COUNT + ' in the files' }
  }),
  hc.check('journal_client_locks_new_player', mc => {
    let open = hcBookEntries().filter(e => !e[2])
    let wrong = open.filter(e => e[1] != 'patchouli:first_pages')
    let firstLocked = hcBookEntries().filter(e => e[1] == 'patchouli:first_pages' && e[2])
    return { ok: open.length > 0 && wrong.length == 0 && firstLocked.length == 0, detail: 'open: ' +
      open.map(e => e[0]).join(' ') + '; open outside First Pages: ' + (wrong.map(e => e[0]).join(' ') || 'none') +
      '; First Pages still locked: ' + (firstLocked.map(e => e[0]).join(' ') || 'none') }
  }),
  hc.run('open the journal', mc => hcOpenLanding()),
  hc.until('the landing page', mc => hcScreen(mc).indexOf('GuiBookLanding') >= 0, 60),
  hc.shot('new-landing', 'the journal\'s landing page, as a new player sees it')
].concat(hcEntryShots('new', e => e[1] == 'patchouli:first_pages')).concat([
  hc.close(),
  hc.run('grant every journal unlock', mc => JOURNAL_ADVANCEMENTS.forEach(id => hcCommand(mc, 'advancement grant @s only ' + id))),
  hc.wait(60),
  hc.run('clear the chat', mc => mc.gui.getChat().clearMessages(false)),
  hc.check('journal_client_locks_all_open', mc => {
    let entries = hcBookEntries()
    let locked = entries.filter(e => e[2])
    let fusion = entries.filter(e => e[0].indexOf('spoils/fusion') >= 0)[0]
    let fusionPages = JOURNAL_SPOTLIGHTS.filter(p => p.entry == 'spoils/fusion').length + 2
    return { ok: locked.length == 0 && fusion != null && fusion[3] == fusionPages, detail: 'still locked: ' +
      (locked.map(e => e[0]).join(' ') || 'none') + '; Fusion pages shown: ' + (fusion ? fusion[3] : 'no entry') + ' of ' + fusionPages +
      '; entries: ' + entries.map(e => e[0].split(':').pop() + ' (' + e[3] + ')').join(', ') }
  }),
  hc.run('open the journal', mc => hcOpenLanding()),
  hc.until('the landing page', mc => hcScreen(mc).indexOf('GuiBookLanding') >= 0, 60),
  hc.shot('all-landing', 'the journal\'s landing page with every entry unlocked')
]).concat(hcEntryShots('all', e => true)).concat([
  hc.close(),
  hc.wait(10)
]))
