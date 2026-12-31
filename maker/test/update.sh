#!/bin/bash
# Installs an old build, offers it a newer one from this computer, presses "Restart to update", and waits
# for the new one to be in its place and open. Runs on Windows (in Git Bash) and on a Mac. Both builds
# trust a key made here, not the release key.
set -euo pipefail
cd "$(dirname "$0")/.."
out=build/update
rm -rf "$out"; mkdir -p "$out/data"
export SLOP_MAKER_RELEASE_KEY="only for this test $(date) $RANDOM $RANDOM $RANDOM"
export FEATURES=drive ARCHS=${ARCHS:-$(uname -m)}
export MACOSX_DEPLOYMENT_TARGET=13.0
target=(); [ "$(uname)" != Darwin ] || target=(--target "${ARCHS/arm64/aarch64}-apple-darwin")
SLOP_MAKER_PUBLIC_KEY=$(cargo run --quiet --release --locked --features drive ${target[@]+"${target[@]}"} -- public-key)
export SLOP_MAKER_PUBLIC_KEY
if [ "$(uname)" = Darwin ]; then
  system=mac; build() { mac/build.sh; mv build/slop-maker-mac.zip "$1"; }
  place="$HOME/Applications"; app="$place/Slop Maker.app/Contents/MacOS/slop-maker"
  install() { mkdir -p "$place"; rm -rf "$place/Slop Maker.app"; ditto -x -k "$1" "$place"; }
  installed() { plutil -extract CFBundleShortVersionString raw "$place/Slop Maker.app/Contents/Info.plist"; }
  running() { pgrep -f "Slop Maker.app/Contents/MacOS/slop-maker" >/dev/null; }
  stop() { pkill -f "Slop Maker.app/Contents/MacOS/slop-maker" || true; }
  path() { echo "$PWD/$1"; }
else
  system=windows; build() { installer/build.sh; mv build/Slop-Maker-Setup.exe "$1"; }
  app="$LOCALAPPDATA/Programs/Slop Maker/slop-maker.exe"
  install() { "$1" //VERYSILENT //SUPPRESSMSGBOXES; }
  installed() { reg query 'HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\{6E0B7C52-3E0F-4C0B-9C39-0B2D6A7F51D4}_is1' //v DisplayVersion | tr -d '\r' | awk '/DisplayVersion/ { print $3 }'; }
  running() { tasklist //FI "IMAGENAME eq slop-maker.exe" | grep -q slop-maker.exe; }
  stop() { taskkill //IM slop-maker.exe //F || true; }
  path() { cygpath -w "$PWD/$1"; }
fi
SLOP_MAKER_VERSION=0.0.2 SLOP_MAKER_BUILD=202601010002 build "$out/new.bin"
if [ $system = windows ]; then own=build/slop-maker.exe; else own="build/Slop Maker.app/Contents/MacOS/slop-maker"; fi
"$own" sign-update $system "$out/new.bin" 0.0.2 202601010002 http://127.0.0.1:8799/new.bin > "$out/feed.json"
SLOP_MAKER_VERSION=0.0.1 SLOP_MAKER_BUILD=202601010001 build "$out/old-setup.exe"

node -e 'require("http").createServer((q,r)=>{try{r.end(require("fs").readFileSync(process.argv[1]+q.url))}catch{r.statusCode=404;r.end()}}).listen(8799,"127.0.0.1")' "$out" & site=$!
trap 'kill $site 2>/dev/null || true; stop' EXIT
install "$out/old-setup.exe"
test "$(installed)" = 0.0.1
cat > "$out/drive.js" <<'JS'
// The feed is not there when the app opens, so only a person asking finds the update.
const press=name=>[...document.querySelectorAll('button')].find(b=>b.textContent===name && !b.disabled)?.click()
setInterval(()=>{if(place!=='settings')settings();else {press('Check for updates');press('Restart to update')}},1000)
JS
export SLOP_MAKER_DATA="$(path "$out/data")" SLOP_MAKER_DRIVE="$(path "$out/drive.js")" SLOP_MAKER_UPDATE_FEED=http://127.0.0.1:8799/feed.json SLOP_MAKER_SITE=http://127.0.0.1:8799
mv "$out/feed.json" "$out/later.json"
"$app" &
sleep 15; mv "$out/later.json" "$out/feed.json"
until_true() { local n; for n in $(seq "$1"); do "${@:2}" && return 0; sleep 1; done; echo "gave up waiting for: ${*:2}"; ls -laR "$out/data/update" || true; cat "$out/data/update/tried.log" 2>/dev/null || true; return 1; }
is_new() { [ "$(installed)" = 0.0.2 ]; }
until_true 60 is_new
sleep 3
until_true 20 running
sleep 5
running
echo "The old build replaced itself with the new one, which is open."
