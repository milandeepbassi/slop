#!/usr/bin/env bash
# Install a test build on a fresh emulator, open the main screens and save
# screenshots. Fails if the app isn't running at the end of each step.
set -euo pipefail
apk=$1 shots=$2 id=uk.co.tradingstack.slop
image='system-images;android-36;google_apis;x86_64'
mkdir -p "$shots"
tools="$ANDROID_HOME/cmdline-tools/latest/bin"
adb="$ANDROID_HOME/platform-tools/adb"
sudo chmod 666 /dev/kvm
yes | "$tools/sdkmanager" --install "$image" emulator platform-tools >/dev/null || true
echo no | "$tools/avdmanager" create avd -n slop -k "$image" -d pixel_7 --force
"$ANDROID_HOME/emulator/emulator" -avd slop -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 >"$shots/emulator.log" 2>&1 &
trap '"$adb" logcat -d "*:E" >"$shots/errors.log" 2>/dev/null || true; "$adb" emu kill >/dev/null 2>&1 || true' EXIT
timeout 300 "$adb" wait-for-device
timeout 300 bash -c "until [ \"\$('$adb' shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')\" = 1 ]; do sleep 3; done"
"$adb" shell settings put global window_animation_scale 0
timeout 180 "$adb" install -r "$apk"

shot() {
  "$adb" shell pidof "$id" >/dev/null || { echo "The app stopped before: $1"; exit 1; }
  "$adb" exec-out screencap -p >"$shots/$1.png"
}
view() { "$adb" shell am start -W -a android.intent.action.VIEW -d "$1" "$id" >/dev/null; }

view slop://offline; sleep 12; shot 1-offline-arcade
"$adb" shell input tap 280 1100; sleep 8; shot 2-offline-game
"$adb" shell input keyevent BACK; sleep 2; shot 3-back-to-arcade
view slop://g/rush; sleep 20; shot 4-live-feed
"$adb" shell svc wifi disable; "$adb" shell svc data disable
"$adb" shell am force-stop "$id"; sleep 2
"$adb" shell monkey -p "$id" -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 12; shot 5-no-connection
