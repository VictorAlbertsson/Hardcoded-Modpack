#!/bin/bash
# Runs the test suite on a local dedicated server (Windows, Git Bash): tests/run.sh [pack|control]
#   pack (default)  the pack as it is in this folder.
#   control         Hexal and Akashic Tome unpatched, and without the pack's Hexal data fixes: shows whether the
#                   patches and fixes are still needed (expect failures).
# Environment switches:
#   PROBES=1            also run the measurement scripts in tests/probes (slower; they print [PROBE] lines).
#                       PROBES=roost_density (comma-separated) picks single ones (tests/probes/zz_<name>.js).
#   NO_SILT_OVERRIDE=1  drop the pack's No Man's Land ore-vein overrides (siltstone back on), as a control.
#   NML_CAVES_ON=1      turn No Man's Land's generic cave biomes back on, as a control.
#   NO_SILVER_DEPTH=1   drop the pack's silver ore placement (Ice and Fire's heights back), as a control.
#   JVM_ARGS="..."      extra Java options for the server, e.g. -XX:MaxJavaStackTraceDepth=100000.
#   TRY_MODS="a.jar b.jar"  try mods that aren't in the pack, for this run only (space-separated paths). Each jar
#                       replaces the pack's jar for the same mod ID, if there is one; the pack's jars go back after.
#   DROP_MODS="id id"   leave the pack's mods with these mod IDs out, for this run only (space-separated mod IDs).
#   TRY_CONFIG=dir      config files for this run only, copied over the pack's config/ (keep the paths below config/).
# Every run starts from a fresh world (seed "hardcoded-selftest"). The scripts in selftest/ print one
# "[SELFTEST] PASS|FAIL name: ..." line per check, and 00_hexal_selftest.js stops the server when done.
# Logs are kept in tests/work/logs-<variant>. Exit code 0 only when nothing failed.
set -u
V=${1:-pack}
case $V in pack|control) ;; *) echo "usage: $0 [pack|control]"; exit 2 ;; esac
HERE=$(cd "$(dirname "$0")" && pwd)
PACK=$(cd "$HERE/.." && pwd)
WORK=${HC_TEST_WORK:-$HERE/work}
SV=$WORK/server
LOGS=$WORK/logs-$V
bash "$HERE/setup.sh" || exit 1
JAVA=$(ls -d "$WORK"/jre/*/bin/java.exe | head -1)
NF=$(sed -n 's/^neoforge = "\(.*\)"\r\?$/\1/p' "$PACK/pack.toml")

# Test data generated from the pack: this also checks the journal's own structure.
GEN=$WORK/generated
rm -rf "$GEN"; mkdir -p "$GEN"
ps() { powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$@"; }
ps "$(cygpath -w "$HERE/tools/gen-journal-refs.ps1")" -Pack "$(cygpath -w "$PACK")" \
  -Out "$(cygpath -w "$GEN/zz_journal_data.js")" > "$GEN/journal-check.txt" ||
  { cat "$GEN/journal-check.txt"; echo "== journal check failed"; exit 1; }

cd "$SV" || exit 1
if [ "$V" = control ]; then
  rm -f mods/hexal-neoforge-*.jar mods/AkashicTome-*.jar
  cp "$WORK/dl/hexal-neoforge-1.21.1-0.3.0-4+1.21.1-neoforge.jar" "$WORK/dl/AkashicTome-1.8-30.jar" mods/
fi
modid() { unzip -p "$1" META-INF/neoforge.mods.toml 2>/dev/null |
  awk '/^[ \t]*\[\[mods\]\]/{m=1;next} /^[ \t]*\[/{m=0} m && /^[ \t]*modId[ \t]*=/{gsub(/.*=[ \t]*"|".*/,""); print; exit}'; }
HELD=$WORK/held-mods; rm -rf "$HELD"; mkdir -p "$HELD"
for t in ${TRY_MODS:-}; do
  id=$(modid "$t"); [ -n "$id" ] || { echo "== TRY_MODS: no mod ID found in $t"; exit 1; }
  for j in mods/*.jar; do [ "$(modid "$j")" = "$id" ] && mv "$j" "$HELD/"; done
  cp "$t" mods/ || exit 1
done
for id in ${DROP_MODS:-}; do
  dropped=0
  for j in mods/*.jar; do [ "$(modid "$j")" = "$id" ] && mv "$j" "$HELD/" && dropped=1; done
  [ $dropped = 1 ] || { echo "== DROP_MODS: no jar with mod ID $id in the pack"; mv "$HELD"/*.jar mods/ 2>/dev/null; exit 1; }
done
rm -rf kubejs config defaultconfigs patchouli_books "world-$V" logs crash-reports
cp -r "$PACK/kubejs" "$PACK/config" .
[ -n "${TRY_CONFIG:-}" ] && { cp -r "$TRY_CONFIG"/. config/ || exit 1; }
[ -d "$PACK/defaultconfigs" ] && cp -r "$PACK/defaultconfigs" .
[ -d "$PACK/patchouli_books" ] && cp -r "$PACK/patchouli_books" .
[ "$V" = control ] && rm -r kubejs/data/hexal
cp "$HERE"/selftest/*.js "$GEN"/*.js kubejs/server_scripts/
case ${PROBES:-0} in
  0) ;;
  1) cp "$HERE"/probes/*.js kubejs/server_scripts/ ;;
  *) for p in ${PROBES//,/ }; do cp "$HERE/probes/zz_$p.js" kubejs/server_scripts/ || exit 1; done ;;
esac
[ "${NO_SILT_OVERRIDE:-0}" = 1 ] && rm -r kubejs/data/nomansland/nomansland/worldgen/ore_vein
[ "${NML_CAVES_ON:-0}" = 1 ] && sed -i -b 's/genericCavesBiomes = false/genericCavesBiomes = true/' config/nomansland-common.toml
[ "${NO_SILVER_DEPTH:-0}" = 1 ] && rm kubejs/data/iceandfire/worldgen/placed_feature/silver_ore.json
echo "eula=true" > eula.txt
printf '%s\n' online-mode=false level-seed=hardcoded-selftest "level-name=world-$V" view-distance=4 simulation-distance=4 \
  max-tick-time=-1 spawn-protection=0 server-port=25599 enable-status=false > server.properties

echo "== $V: $(ls mods | grep -E 'hexal-neoforge|AkashicTome' | tr '\n' ' '); Hexal data fixes: $(ls kubejs/data/hexal 2>/dev/null | tr '\n' ' ')"
[ -n "${TRY_MODS:-}${DROP_MODS:-}" ] && echo "== trying: $(for t in ${TRY_MODS:-}; do basename "$t"; done | tr '\n' ' ')(left out: $(ls "$HELD" | tr '\n' ' '))"
[ -n "${TRY_CONFIG:-}" ] && echo "== trial config: $(cd "$TRY_CONFIG" && find . -type f | sed 's|^\./||' | tr '\n' ' ')"
timeout 1500 "$JAVA" -Xmx4G ${JVM_ARGS:-} "@libraries/net/neoforged/neoforge/$NF/win_args.txt" nogui < /dev/null > "$WORK/run-$V.log" 2>&1
code=$?
if [ "$V" = control ]; then
  rm -f mods/hexal-neoforge-*.jar mods/AkashicTome-*.jar; cp "$PACK"/mods/hexal-neoforge-*.jar "$PACK"/mods/AkashicTome-*.jar mods/
fi
for t in ${TRY_MODS:-}; do rm -f "mods/$(basename "$t")"; done
mv "$HELD"/*.jar mods/ 2>/dev/null; rm -rf "$HELD"
rm -rf "$LOGS"; cp -r logs "$LOGS"; cp "$WORK/run-$V.log" "$LOGS/stdout.log"

grep -hE '\[(SELFTEST|PROBE)\]' "$LOGS/kubejs/server.log" 2>/dev/null | sed -E 's/^.*\[(SELFTEST|PROBE)\]/[\1]/'
echo "== KubeJS script errors:"
# Errors while running ("! name.js#12: ...") and while loading ("! ...Exception: ... (server_scripts:name.js#12)").
grep -hE '^\[[0-9:]+\] \[ERROR\] ! .*\.js#[0-9]+' "$LOGS"/kubejs/*.log 2>/dev/null | cut -c1-220
pass=$(grep -cE '\[SELFTEST\] PASS ' "$LOGS/kubejs/server.log" 2>/dev/null); fail=$(grep -cE '\[SELFTEST\] FAIL ' "$LOGS/kubejs/server.log" 2>/dev/null)
crashes=$(ls crash-reports 2>/dev/null | wc -l)
stop=clean; grep -q 'Exception stopping the server' "$LOGS/latest.log" && stop='exception while stopping (see latest.log)'
echo "== $V: ${pass:-0} passed, ${fail:-0} failed; crash reports: $crashes; server exit code $code; shutdown: $stop"
echo "== logs: $LOGS"
[ "${fail:-0}" = 0 ] && [ "$crashes" = 0 ] && [ "${pass:-0}" -gt 0 ]
