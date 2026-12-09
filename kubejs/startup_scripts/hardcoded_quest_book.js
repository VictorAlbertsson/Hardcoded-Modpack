// Hardcoded quest book: open each quest group with its first quest in the middle of the view.
//
// Heracles 2.0.3 centres a group it opens on a point worked out from the size of the group's
// layout rather than from where its quests are, so the book opened with the quests pushed towards
// the lower right. Every group's first quest is the one nearest the map origin (the pack puts it at
// 0, 0), and this moves the view onto it instead. It happens exactly when Heracles centres: when the
// group opened is not the one shown last. Reopening the same group, coming back from a quest's page
// or resizing the window keeps the view where the player left it, as before.
//
// Client only; runs each time the quest screen is set up. Nothing thrown here reaches the screen:
// the work runs inside a FutureTask, and after an error the script stops until the next launch.
// (KubeJS's Rhino: let inside blocks, and !x to test Java objects for null.)

function hardcodedRegisterQuestBookCentring() {
  const InitPre = Java.loadClass('net.neoforged.neoforge.client.event.ScreenEvent$Init$Pre')
  const InitPost = Java.loadClass('net.neoforged.neoforge.client.event.ScreenEvent$Init$Post')
  const HeraclesClient = Java.loadClass('earth.terrarium.heracles.client.HeraclesClient')
  const QuestsScreen = Java.loadClass('earth.terrarium.heracles.client.ui.quests.QuestsScreen')
  const QuestsWidget = Java.loadClass('earth.terrarium.heracles.client.components.quests.QuestsWidget')
  const QuestWidget = Java.loadClass('earth.terrarium.heracles.client.components.quests.QuestWidget')
  const FutureTask = Java.loadClass('java.util.concurrent.FutureTask')
  const state = { before: null, failed: false }

  function contained(fn) {
    const task = new FutureTask(() => { fn(); return true })
    task.run()
    try {
      task.get()
    } catch (e) {
      state.failed = true
      console.error('[Hardcoded] Quest book centring turned off after an error: ' + e)
    }
  }

  // The quest map on a quest screen, or null.
  function mapOf(screen) {
    const children = screen.children()
    for (let i = 0; i < children.size(); i++) {
      let child = children.get(i)
      if (child instanceof QuestsWidget) return child
    }
    return null
  }

  // Moves the map's view onto the middle of the shown quest nearest the origin.
  function centreOnFirstQuest(map) {
    const quests = map.children()
    let first = null
    let firstDistance = 0
    for (let i = 0; i < quests.size(); i++) {
      let quest = quests.get(i)
      if (!(quest instanceof QuestWidget)) continue
      let at = quest.position()
      let distance = at.x() * at.x() + at.y() * at.y()
      if (!first || distance < firstDistance) {
        first = quest
        firstDistance = distance
      }
    }
    if (!first) return
    const corner = first.position()
    const middleX = corner.x() + Math.floor(first.getWidth() / 2)
    const middleY = corner.y() + Math.floor(first.getHeight() / 2)
    // The middle of the view shows map position -offset, and center(0, 0, 2a, 2b) sets the offset to (a, b).
    map.bounds().center(0, 0, -2 * middleX, -2 * middleY)
  }

  // Heracles notes the group it shows in lastGroup while the screen is set up, and centres only
  // when that changes; read it before, compare after.
  NativeEvents.onEvent(InitPre, event => {
    if (state.failed || !(event.getScreen() instanceof QuestsScreen)) return
    contained(() => { state.before = '' + HeraclesClient.lastGroup })
  })

  NativeEvents.onEvent(InitPost, event => {
    const screen = event.getScreen()
    if (state.failed || !(screen instanceof QuestsScreen)) return
    contained(() => {
      const map = mapOf(screen)
      if (!map) throw new Error('the quest screen has no quest map')
      if ('' + map.group() != state.before) centreOnFirstQuest(map)
    })
  })
}

if (Platform.isClientEnvironment() && Platform.isLoaded('heracles')) hardcodedRegisterQuestBookCentring()
