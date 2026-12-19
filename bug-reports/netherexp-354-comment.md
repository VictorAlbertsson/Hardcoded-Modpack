Where:
A comment on the existing issue https://github.com/ThatJadenXgamer/Jadens-Nether-Expansion/issues/354
("[1.21.1] 2.4.1: big_brain_time advancement parent has a bogus soul_sand_valley/ segment", open since 2026-10-09).
The same bug, so a new issue would be a duplicate.

Comment:

Same here, on 2.4.1 with NeoForge 1.21.1 (21.1.268). It's still on the `1.21.1` branch too:
`src/main/resources/data/netherexp/advancement/nether/soul_sand_valley/big_brain_time.json`, line 17.

In game, "Yeah, This is Big Brain Time" is dropped every time data loads, so nobody can see or earn it. The rest of
the mod's advancements are fine.

The whole fix is the one line:

```diff
-  "parent": "netherexp:nether/soul_sand_valley/brain_food",
+  "parent": "netherexp:nether/brain_food",
```

I checked it with a datapack override of just that file: the advancement loads under Brain-Food and the error is
gone.

---

Found and written up with an AI assistant (Claude Code), from the 2.4.1 jar, the server log and the branch's source.
