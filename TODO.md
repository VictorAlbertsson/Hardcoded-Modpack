TODOs
=====

This is a list of tasks to do.
Before making any changes make sure to discuss each task for clarification on details.
Explicit go-ahead required for implementation of any changes.
When a task is done the corresponding bullet point is removed.

* Debug instance froze leaving a world (2026-12-22): the server stopped after "Saving worlds", in the wait for pending chunk work, and never saved; no error, and the world went with the instance. Four forced exits during world generation didn't reproduce it. Windows had memory to spare; the 6 GB Java heap is unchecked (the user suspects memory). Next: the user drives the debug instance while I watch its log with a monitor
  * debug-instance.ps1 first: log garbage collection, keep the instance when the game doesn't exit normally, and fetch a JDK instead of the JRE so jcmd can take thread dumps of a hang
* Dragon blood from scales: investigate removing the dragonforge scale-to-blood recipes, so blood only comes from corpses (also: brushing a tamed dragon gives scales)
* Post the upstream bug reports drafted in bug-reports/: akashictome-issue.md (VazkiiMods/AkashicTome) and biolith-issue.md (TerraformersMC/Biolith, the cause of No Man's Land biomes differing between new worlds with the same seed), plus the comment in netherexp-354-comment.md for an existing issue (ThatJadenXgamer/Jadens-Nether-Expansion#354), iceandfire-ce-issue.md (IAFEnvoy/IceAndFire-CE: roosts, caves and mausoleums on water, in the Nether and in the End) and spellwheel-issue.md (drtheo/hex-spell-wheel on Codeberg: on NeoForge the jar doesn't load, never runs its client setup, and crashes on a book with unnamed pages)
* No Man's Land fish line (optional): override NML's c:fishes entity tag without the unregistered nomansland:cave_carp, so its dream line for fish can show; plus a bug report for No Man's Land
* Playtest 2.3, then decide:
  * Blood moon: how often (from day 24, at least 24 days apart, then 1 in 2), the wrong-mob chance (1 in 5) and traits, and sieges at 50%
  * Enhanced Celestials 2's Default Lunar Events add-on: keep it, or own the blood moon in kubejs/data with another music track
  * Ice and Fire's nine optional features switched on for testing: which to keep
  * Ice and Fire's dragon roost density (2.2.2's lists on land; kept off water, the Nether and the End since 2.3.2, about 0.9 per square km on the test seed, 1.4 with 2.1)
  * Mid-game pull: are the reasons to leave the base strong enough (plan: Hex long-term; Apothic, Dungeon Crawl, Friend Moon and Dragon Forge for the mid-game)
  * Hex loot: are the halved scroll and cypher rates right
  * Falling Leaves Plus (2.3.3): leaves fall all year; keep it, go back to the seasonal Falling Leaves port, or scale it by season in hardcoded-mod
* Planchette: parked until the pack is finished