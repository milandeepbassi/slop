#!/bin/bash
# Installs what installer/build.sh or mac/build.sh made as a person would, opens it, and removes it again.
set -euo pipefail
cd "$(dirname "$0")/../build"
data="$(mktemp -d)"
if [ "$(uname)" = Darwin ]; then
  export SLOP_MAKER_DATA="$data"
  at="$(mktemp -d)"
  hdiutil attach -nobrowse -mountpoint "$at" Slop-Maker.dmg >/dev/null
  ditto "$at/Slop Maker.app" "$HOME/Applications/Slop Maker.app"
  hdiutil detach "$at" >/dev/null
  app="$HOME/Applications/Slop Maker.app/Contents/MacOS/slop-maker"
  lipo "$app" -verify_arch arm64 x86_64
  lipo "$(dirname "$app")/slop-hear" -verify_arch arm64 x86_64
  echo "Apple's speech recognition here: $("$(dirname "$app")/slop-hear" status || echo none)"
  grep -q "Fabrice Bellard" "$HOME/Applications/Slop Maker.app/Contents/Resources/licences.txt"
else
  export SLOP_MAKER_DATA="$(cygpath -w "$data")"
  ./Slop-Maker-Setup.exe //VERYSILENT //SUPPRESSMSGBOXES
  app="$LOCALAPPDATA/Programs/Slop Maker/slop-maker.exe"
  # Not every computer has these.
  ! grep -aqiE "vcruntime140|msvcp140" "$app" || { echo "It needs Microsoft’s runtime."; exit 1; }
  grep -q "Fabrice Bellard" "$LOCALAPPDATA/Programs/Slop Maker/licences.txt"
  test -f "$APPDATA/Microsoft/Windows/Start Menu/Programs/Slop Maker.lnk"
fi
"$app" & opened=$!
sleep 12
kill -0 $opened || { echo "It closed by itself."; exit 1; }
if [ "$(uname)" = Darwin ]; then
  kill $opened
  rm -rf "$HOME/Applications/Slop Maker.app"
else
  # The uninstaller also closes the app.
  "$LOCALAPPDATA/Programs/Slop Maker/unins000.exe" //VERYSILENT
  for n in $(seq 20); do [ -f "$app" ] || break; sleep 1; done
  test ! -f "$app"
fi
echo "It installs, opens and goes away again."
