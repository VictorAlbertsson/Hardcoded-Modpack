Title:
[1.21.1] Flipping a Tome modifies the stored book stacks; copies of a Tome can end up with books containing each other (StackOverflowError on save)

Body:

**Version:** Akashic Tome 1.8-30 on NeoForge 1.21.1 (21.1.268). The code on `master` is the same.

**What happens**

`MorphingHandler.makeMorphedStack` gets the target book with `getStackFromMod(currentContent, targetMod)`, which returns the `ItemStack` object stored in the Tome's `ToolContentComponent`. It then calls `stack.set(Registries.TOOL_CONTENT, …)`, `IS_MORPHED` and the name components on that stored object itself. `ItemStack.copy()` copies the component map but not the component values, so all copies of a Tome share the same stored book objects, and flipping one copy changes the books stored in the others.

When two copies of the same Tome are flipped to different books, the books end up in each other's contents: book A's `tool_content` holds book B, and book B's holds book A. Anything that hashes or encodes such a stack then recurses until a `StackOverflowError`, saving it included.

**Where copies come from in normal play**

- `HUDHandler.onDrawScreen` calls `getShiftStackForMod` on a copy of the held Tome every frame while the player looks at a block from a mod that has a book in the Tome. Looking at a block from mod A and then one from mod B links A's and B's books inside the held Tome (client side).
- Quest mods give item rewards as `stack.copy()` of the quest's stored item (Heracles does). Every claimed Tome shares its books with the quest's stored Tome, so when two players claim the reward in the same session and flip their Tomes, the loop forms in their Tomes and in the quest's stored reward.

**Minimal reproduction (server side)**

```java
ItemStack tome = /* a Tome holding books from mods "a" and "b" */;
MorphingHandler.getShiftStackForMod(tome.copy(), "a");
MorphingHandler.getShiftStackForMod(tome.copy(), "b");
// tome's stored "a" book now holds the "b" book and vice versa
tome.save(registryAccess); // StackOverflowError
```

**Stack trace** (a graves mod saving a death record that held such a Tome)

```
java.lang.StackOverflowError: null
	at net.minecraft.world.item.ItemStack.hashStackList(ItemStack.java:637)
	at vazkii.akashictome.data_components.ToolContentComponent.hashCode(ToolContentComponent.java:67)
	at java.base/java.util.Objects.hashCode(Unknown Source)
	at java.base/java.util.Optional.hashCode(Unknown Source)
	at net.minecraft.core.component.PatchedDataComponentMap.hashPatch(PatchedDataComponentMap.java:246)
	at net.minecraft.core.component.PatchedDataComponentMap.hashCode(PatchedDataComponentMap.java:233)
	at net.minecraft.world.item.ItemStack.hashItemAndComponents(ItemStack.java:627)
	at net.minecraft.world.item.ItemStack.hashStackList(ItemStack.java:638)
	at vazkii.akashictome.data_components.ToolContentComponent.hashCode(ToolContentComponent.java:67)
	... (repeats)
	at net.minecraft.util.EncoderCache$Key.hashCode(EncoderCache.java:70)
	...
	at net.minecraft.world.item.ItemStack.save(ItemStack.java:412)
```

**Suggested fix**

Work on a copy of the found book, after removing the original from the contents (`Mutable.remove` matches by identity, so it has to come first):

```java
mutable.remove(stack);
stack = stack.copy(); // added

stack.set(Registries.TOOL_CONTENT, mutable.toImmutable());
```

I'm running 1.8-30 with exactly this change applied as a bytecode patch, and the cases above no longer produce a loop.

---

Found and written up with an AI assistant (Claude Code), from the decompiled 1.8-30 jar. The fix runs in my modpack, and a test there checks that the loop no longer forms.
