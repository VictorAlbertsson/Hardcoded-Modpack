#!/bin/bash
# Builds or refreshes the test server in tests/work (Windows, Git Bash). Safe to re-run: only what's missing or
# out of date is fetched. run.sh calls it before every run.
#   - a Java 21 runtime (Eclipse Temurin JRE);
#   - the NeoForge server for the version in pack.toml;
#   - the pack's mods minus client-only ones: Modrinth and CurseForge downloads checked against the hashes in
#     mods/*.pw.toml, plus the jars bundled in mods/. Jars the pack no longer has are deleted;
#   - the unpatched Hexal and Akashic Tome jars for run.sh's control run, from ../hardcoded-originals or where
#     they were released.
# "setup.sh client" (run-client.sh) also builds the test client in tests/work/client: the pack's mods minus
# server-only ones in client/mods (jars the server already has are copied), and Minecraft and NeoForge's client
# side, by tools/client-setup.ps1.
# Set HC_TEST_WORK to keep the work folder elsewhere.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PACK=$(cd "$HERE/.." && pwd)
WORK=${HC_TEST_WORK:-$HERE/work}
SV=$WORK/server
UA='hardcoded-pack-tests/1.0'
mkdir -p "$WORK/dl" "$SV/mods"

val() { sed -n "s/^$1 = \"\\(.*\\)\"\\r\\?\$/\\1/p" "$2" | head -1; }

# Java 21
if ! ls "$WORK"/jre/*/bin/java.exe > /dev/null 2>&1; then
  echo "setup: downloading a Java 21 runtime"
  curl -fsSL -A "$UA" -o "$WORK/dl/jre21.zip" 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jre/hotspot/normal/eclipse'
  rm -rf "$WORK/jre"; mkdir -p "$WORK/jre"
  unzip -q "$WORK/dl/jre21.zip" -d "$WORK/jre"
fi
JAVA=$(ls -d "$WORK"/jre/*/bin/java.exe | head -1)

# NeoForge server
NF=$(val neoforge "$PACK/pack.toml")
if [ ! -f "$SV/libraries/net/neoforged/neoforge/$NF/win_args.txt" ]; then
  echo "setup: installing the NeoForge $NF server"
  curl -fsSL -A "$UA" -o "$WORK/dl/neoforge-$NF-installer.jar" \
    "https://maven.neoforged.net/releases/net/neoforged/neoforge/$NF/neoforge-$NF-installer.jar"
  (cd "$SV" && "$JAVA" -jar "$WORK/dl/neoforge-$NF-installer.jar" --install-server . > "$WORK/install.log" 2>&1) ||
    { echo "setup: NeoForge install failed, see $WORK/install.log"; exit 1; }
fi

# Mods: sync_mods DIR SKIP_SIDE [SHARED_DIR] fills DIR with the pack's mods except those for SKIP_SIDE only. A jar
# already in SHARED_DIR (the server's) is copied from there; the hash check is the same either way.
sync_mods() {
  local dir=$1 skip=$2 shared=${3:-} f fn url fid hf h got j fetched=0 removed=0
  local -A want=()
  mkdir -p "$dir"
  for f in "$PACK"/mods/*.pw.toml; do
    [ "$(val side "$f")" = "$skip" ] && continue
    fn=$(val filename "$f"); url=$(val url "$f"); hf=$(val hash-format "$f"); h=$(val hash "$f")
    # CurseForge metadata has no url, only a file-id; its CDN path is files/<id / 1000>/<id % 1000>/<filename>.
    if [ -z "$url" ] && [ "$(val mode "$f")" = "metadata:curseforge" ]; then
      fid=$(sed -n 's/^file-id = \([0-9]*\).*/\1/p' "$f")
      url="https://edge.forgecdn.net/files/$((fid / 1000))/$((fid % 1000))/$fn"
    fi
    want[$fn]=1
    [ -f "$dir/$fn" ] && continue
    if [ -n "$shared" ] && [ -f "$shared/$fn" ]; then cp "$shared/$fn" "$dir/$fn.part"
    # From inside mods/: Git Bash rewrites an absolute /c/... path for curl, and mangles names like "L_Ender's ...".
    else (cd "$dir" && curl -fsSL -A "$UA" -o "$fn.part" "$url"); fi
    got=$("${hf}sum" "$dir/$fn.part" | cut -d' ' -f1)
    if [ "$got" != "$h" ]; then rm -f "$dir/$fn.part"; echo "setup: $fn: $hf mismatch"; exit 1; fi
    mv "$dir/$fn.part" "$dir/$fn"; fetched=$((fetched + 1))
  done
  for j in "$PACK"/mods/*.jar; do
    fn=$(basename "$j"); want[$fn]=1
    cmp -s "$j" "$dir/$fn" || { cp "$j" "$dir/$fn"; fetched=$((fetched + 1)); }
  done
  for j in "$dir"/*.jar; do
    [ -n "${want[$(basename "$j")]:-}" ] || { rm -f "$j"; removed=$((removed + 1)); }
  done
  if [ $fetched -gt 0 ] || [ $removed -gt 0 ]; then echo "setup: ${dir#$WORK/}: $fetched mods added or updated, $removed removed"; fi
  return 0
}
sync_mods "$SV/mods" client

# The unpatched Hexal jar (control run)
HEXAL=hexal-neoforge-1.21.1-0.3.0-4+1.21.1-neoforge.jar
if [ ! -f "$WORK/dl/$HEXAL" ]; then
  if [ -f "$PACK/../hardcoded-originals/$HEXAL" ]; then cp "$PACK/../hardcoded-originals/$HEXAL" "$WORK/dl/"
  else curl -fsSL -A "$UA" -o "$WORK/dl/$HEXAL" "https://github.com/y9dev/Hexal/releases/download/v1.21.1-port.1/$HEXAL"; fi
fi

# The unpatched Akashic Tome jar (control run), checked against Modrinth's hash
TOME=AkashicTome-1.8-30.jar
TOME_SHA512=c0061c263e1d701e71a75355c3db11c9a975dd1e47da0fe6592973bf12d4f5b44aa476f5daaeec42a3146a8d94fe96f1d57f1a4e37dcd18357e4d752b1a194bb
if [ ! -f "$WORK/dl/$TOME" ]; then
  if [ -f "$PACK/../hardcoded-originals/$TOME" ]; then cp "$PACK/../hardcoded-originals/$TOME" "$WORK/dl/"
  else curl -fsSL -A "$UA" -o "$WORK/dl/$TOME" "https://cdn.modrinth.com/data/JBthPdnp/versions/MRro5nPG/$TOME"; fi
  if [ "$(sha512sum "$WORK/dl/$TOME" | cut -d' ' -f1)" != "$TOME_SHA512" ]; then
    rm -f "$WORK/dl/$TOME"; echo "setup: $TOME doesn't match Modrinth's hash"; exit 1
  fi
fi

# The test client (setup.sh client)
if [ "${1:-}" = client ]; then
  sync_mods "$WORK/client/game/mods" server "$SV/mods"
  out=$(powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$HERE/tools/client-setup.ps1")" \
    -Work "$(cygpath -w "$WORK")" -NeoForge "$NF" -Java "$(cygpath -w "$JAVA")" 2>&1) ||
    { echo "$out" | tr -d '\r'; echo "setup: the client setup failed"; exit 1; }
  echo "$out" | tr -d '\r' | grep -v '^setup: client ready' || true
fi
exit 0
