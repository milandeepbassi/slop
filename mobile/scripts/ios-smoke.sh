#!/usr/bin/env bash
# Open a simulator build and save screenshots of the feed and an offline game.
set -euo pipefail
app=$1 shots=$2 id=uk.co.tradingstack.slop
mkdir -p "$shots"
device=$(xcrun simctl list devices available -j | node -e '
  const all=Object.entries(JSON.parse(require("fs").readFileSync(0)).devices).filter(([k])=>k.includes("iOS")).flatMap(([,d])=>d)
  console.log((all.find(d=>/^iPhone \d+ Pro$/.test(d.name))||all.find(d=>/iPhone/.test(d.name))).udid)')
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b >/dev/null
open_app() {
  xcrun simctl install "$device" "$app"
  xcrun simctl launch "$device" "$id"
  sleep "$2"
  xcrun simctl spawn "$device" launchctl list | grep -q "$id" || { echo "The app stopped before: $1"; exit 1; }
  xcrun simctl io "$device" screenshot "$shots/$1.png"
  xcrun simctl terminate "$device" "$id"
}
open_app 1-live-feed 30

# A simulator can't go offline or accept a custom link without a tap. Rebuild
# only the JavaScript in a scratch copy so it starts on the packed games.
cd "$(dirname "$0")/.."
bundle() { npx expo export:embed --platform ios --dev false --reset-cache --entry-file index.ts --bundle-output "$app/main.jsbundle" --assets-dest "$app" >/dev/null; }
cp src/App.tsx src/OfflineArcade.tsx "$shots/"
trap 'mv "$shots/App.tsx" "$shots/OfflineArcade.tsx" src/' EXIT
sed -i '' "s|Linking.getInitialURL()|Promise.resolve('slop://offline')|" src/App.tsx
bundle; open_app 2-offline-arcade 10
sed -i '' 's/useState<OfflineGame | null>(null)/useState<OfflineGame | null>(offlineGames[0])/' src/OfflineArcade.tsx
bundle; open_app 3-offline-game 12
