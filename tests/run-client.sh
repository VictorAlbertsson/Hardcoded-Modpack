#!/bin/bash
# Runs the client harness (Windows, Git Bash): the pack's real client on this PC, playing the scripted scenes in
# tests/client/ and taking screenshots. A Minecraft window opens on this PC's screen for the length of the run.
#   tests/run-client.sh
# Environment switches:
#   SCENES=journal,atlas  only these scene files (tests/client/scene_NN_<name>.js; the first-join kit scene always runs
#                         when any in-world scene does). Default: all.
#   CLIENT_SIZE=WxH       the window size, default 2560x1440 with GUI scale 4, as the pack's player has it. Windows
#                         may shrink a window bigger than the screen; the screenshots and SHOT lines show what it got.
#   GUI_SCALE=n           default 4.
#   JVM_ARGS="..."        extra Java options for the client.
# Setup (setup.sh client): NeoForge's client installed by its own installer, the vanilla libraries and assets, and
# the pack's mods minus server-only ones, all in tests/work/client. The game directory, tests/work/client/game,
# gets a fresh copy of the pack's config, kubejs and patchouli_books each run, plus the harness scripts; the world
# is created fresh by the harness (seed "hardcoded-selftest", peaceful, commands on).
# Output, in tests/work/client-out: the screenshots (NN-<scene>-<name>.png), the client log, the harness log
# (startup.log), any crash report, and log-scan.txt (the client log's errors and warnings, counted and grouped).
# Exit code 0 only when the harness finished, no check failed and the game didn't crash.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
PACK=$(cd "$HERE/.." && pwd)
WORK=${HC_TEST_WORK:-$HERE/work}
G=$WORK/client/game
OUT=$WORK/client-out
SIZE=${CLIENT_SIZE:-2560x1440}
bash "$HERE/setup.sh" client || exit 1
JAVA=$(ls -d "$WORK"/jre/*/bin/java.exe | head -1)

# The journal data the journal scene checks against, generated as run.sh does.
GEN=$WORK/generated-client
rm -rf "$GEN"; mkdir -p "$GEN"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$HERE/tools/gen-journal-refs.ps1")" \
  -Pack "$(cygpath -w "$PACK")" -Out "$(cygpath -w "$GEN/zz_journal_data.js")" > "$GEN/journal-check.txt" ||
  { cat "$GEN/journal-check.txt"; echo "== journal check failed"; exit 1; }

# Scenes
SCENE_FILES=()
if [ -z "${SCENES:-}" ]; then
  for f in "$HERE"/client/scene_*.js; do SCENE_FILES+=("$f"); done
else
  for s in ${SCENES//,/ }; do
    f=$(ls "$HERE"/client/scene_[0-9][0-9]_"$s".js 2>/dev/null | head -1)
    [ -n "$f" ] || { echo "== no scene called $s (tests/client/scene_NN_$s.js)"; exit 2; }
    SCENE_FILES+=("$f")
  done
  if [ "${SCENES}" != title ] && [[ ",$SCENES," != *",kit,"* ]]; then SCENE_FILES+=("$HERE/client/scene_10_kit.js"); fi
fi

# The game directory: the pack's files, fresh, and the harness.
cd "$G" || exit 1
rm -rf kubejs config defaultconfigs patchouli_books saves screenshots logs crash-reports options.txt
cp -r "$PACK/kubejs" "$PACK/config" .
[ -d "$PACK/defaultconfigs" ] && cp -r "$PACK/defaultconfigs" .
[ -d "$PACK/patchouli_books" ] && cp -r "$PACK/patchouli_books" .
mkdir -p kubejs/startup_scripts
cp "$HERE/client/00_harness.js" "${SCENE_FILES[@]}" "$GEN/zz_journal_data.js" kubejs/startup_scripts/
# Silent, no onboarding or tutorial, no pause when the window loses focus.
printf '%s\n' version:3955 "guiScale:${GUI_SCALE:-4}" pauseOnLostFocus:false onboardAccessibility:false \
  skipMultiplayerWarning:true joinedFirstServer:true tutorialStep:none soundCategory_master:0.0 narrator:0 \
  renderDistance:8 simulationDistance:6 maxFps:60 fullscreen:false > options.txt

# Launch arguments: setup's, with the game directory and window size filled in.
GW=$(cygpath -w "$G" | sed 's/\\/\\\\\\\\/g')
sed "s|\${game_directory}|$GW|" "$WORK/client/client_args.txt" > "$WORK/client/run_args.txt"
printf '"--width"\n"%s"\n"--height"\n"%s"\n' "${SIZE%x*}" "${SIZE#*x}" >> "$WORK/client/run_args.txt"

echo "== client: $(ls mods | wc -l) mods; scenes: $(for f in "${SCENE_FILES[@]}"; do basename "$f" .js | sed 's/^scene_[0-9]*_//'; done | tr '\n' ' ')(window $SIZE)"
timeout 1800 "$JAVA" -Xmx6G ${JVM_ARGS:-} "@$(cygpath -w "$WORK/client/run_args.txt")" < /dev/null > "$WORK/client-run.log" 2>&1
code=$?

# Results
rm -rf "$OUT"; mkdir -p "$OUT"
[ -d screenshots ] && cp screenshots/*.png "$OUT/" 2>/dev/null
[ -d crash-reports ] && cp crash-reports/* "$OUT/" 2>/dev/null
cp logs/latest.log "$OUT/client.log" 2>/dev/null
cp logs/kubejs/startup.log "$OUT/startup.log" 2>/dev/null
cp "$WORK/client-run.log" "$OUT/stdout.log"
# Antique Atlas's export bookmark (scene atlasplay) writes screenshots/atlas-<date>.png. Scripts can't read files, so the
# check is made here and added to the harness's lines.
if grep -q '\[CLIENTTEST\] atlas export clicked' "$OUT/startup.log" 2>/dev/null; then
  png=$(ls screenshots/atlas-*.png 2>/dev/null | head -1)
  if [ -n "$png" ] && [ -s "$png" ]; then r="PASS atlas_export_file: $(basename "$png"), $(stat -c %s "$png") bytes"
  else r="FAIL atlas_export_file: no image in screenshots/ (atlas-*.png)"; fi
  echo "[CLIENTTEST] $r" >> "$OUT/startup.log"
fi
# The pack's default keys (scene keys): Default Options found a key for every line of its file.
if grep -q '\[CLIENTTEST\] [A-Z]* keybinding_defaults' "$OUT/startup.log" 2>/dev/null; then
  lines=$(grep -c . "$PACK/config/defaultoptions/keybindings.txt")
  applied=$(grep -oE 'Applied [0-9]+ defaults to key mappings' "$OUT/client.log" | grep -oE '[0-9]+' | head -1)
  if [ "${applied:-x}" = "$lines" ]; then r="PASS keybindings_file: Default Options applied all $lines lines"
  else r="FAIL keybindings_file: the file has $lines lines, Default Options applied ${applied:-none}"; fi
  echo "[CLIENTTEST] $r" >> "$OUT/startup.log"
fi
grep -hE '\[CLIENTTEST\]' "$OUT/startup.log" 2>/dev/null | sed -E 's/^.*\[CLIENTTEST\]/[CLIENTTEST]/'
echo "== KubeJS script errors:"
grep -hE '^\[[0-9:]+\] \[ERROR\] ! .*\.js#[0-9]+' logs/kubejs/*.log 2>/dev/null | cut -c1-220

# The client log: errors and warnings, grouped by logger, with the commonest messages.
{
  echo "== client log: $(grep -cE '/ERROR\]' "$OUT/client.log" 2>/dev/null) errors, $(grep -cE '/WARN\]' "$OUT/client.log" 2>/dev/null) warnings"
  for lvl in ERROR WARN; do
    echo "== $lvl lines by logger"
    grep -E "/$lvl\]" "$OUT/client.log" 2>/dev/null | sed -E 's/^\[[^]]*\] \[[^]]*\] \[([^]/]*)[^]]*\].*/\1/' | sort | uniq -c | sort -rn | head -25
    echo "== $lvl messages (digits masked), commonest first"
    grep -E "/$lvl\]" "$OUT/client.log" 2>/dev/null | sed -E 's/^\[[^]]*\] \[[^]]*\] //; s/[0-9]+/N/g' | cut -c1-200 | sort | uniq -c | sort -rn | head -40
  done
  echo "== Antique Atlas: biomes given a texture set automatically"
  grep -E 'Auto-registered standard texture set' "$OUT/client.log" 2>/dev/null | sed -E 's/^.*Auto-registered/Auto-registered/' | sort | uniq | head -60
} > "$OUT/log-scan.txt"
head -1 "$OUT/log-scan.txt"

pass=$(grep -cE '\[CLIENTTEST\] PASS ' "$OUT/startup.log" 2>/dev/null); fail=$(grep -cE '\[CLIENTTEST\] FAIL ' "$OUT/startup.log" 2>/dev/null)
shots=$(ls "$OUT"/*.png 2>/dev/null | wc -l); crashes=$(ls crash-reports 2>/dev/null | wc -l)
done_line=$(grep -cE '\[CLIENTTEST\] DONE ' "$OUT/startup.log" 2>/dev/null)
echo "== client: ${pass:-0} passed, ${fail:-0} failed; $shots screenshots; crash reports: $crashes; finished: $([ "${done_line:-0}" -gt 0 ] && echo yes || echo no); exit code $code"
echo "== output: $OUT"
[ "${fail:-0}" = 0 ] && [ "$crashes" = 0 ] && [ "${done_line:-0}" -gt 0 ]
