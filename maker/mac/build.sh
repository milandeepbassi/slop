#!/bin/bash
# Makes maker/build/Slop Maker.app, and from it Slop-Maker.dmg (to download) and slop-maker-mac.zip (for
# the app's updater). Runs on a Mac with Rust and Node installed. ARCHS=arm64 builds for this kind of Mac alone.
# A release sets SLOP_MAKER_VERSION, SLOP_MAKER_BUILD and SLOP_MAKER_PUBLIC_KEY, as on Windows.
#
# Signing for Gatekeeper is optional:
#   SIGN_IDENTITY                            a "Developer ID Application: ..." identity. Without it the
#                                            app is signed ad hoc, and macOS asks before opening it.
#   NOTARY_KEY_FILE, NOTARY_KEY_ID, NOTARY_ISSUER   an App Store Connect API key, to notarise it too.
set -euo pipefail
cd "$(dirname "$0")/.."
version=${SLOP_MAKER_VERSION:-$(tr -d '[:space:]' < VERSION)}
app="build/Slop Maker.app"
export MACOSX_DEPLOYMENT_TARGET=13.0
rm -rf "$app" build/icon.iconset build/stage
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/icon.iconset

made=()
for arch in ${ARCHS:-arm64 x86_64}; do
  target="${arch/arm64/aarch64}-apple-darwin"
  rustup target add "$target" >/dev/null
  cargo build --release --locked --target "$target" ${FEATURES:+--features "$FEATURES"}
  made+=("target/$target/release/slop-maker")
done
node licences.mjs aarch64-apple-darwin x86_64-apple-darwin
cp build/licences.txt "$app/Contents/Resources/licences.txt"
lipo -create "${made[@]}" -output "$app/Contents/MacOS/slop-maker"
mac/hear/build.sh "$app/Contents/MacOS/slop-hear"

for size in 16 32 128 256 512; do
  sips -z $size $size assets/icon.png --out "build/icon.iconset/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2 > 512 ? 512 : size * 2))
  [ $size = 512 ] || sips -z $double $double assets/icon.png --out "build/icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns build/icon.iconset -o "$app/Contents/Resources/icon.icns"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDevelopmentRegion</key><string>en</string>
	<key>CFBundleExecutable</key><string>slop-maker</string>
	<key>CFBundleIconFile</key><string>icon</string>
	<key>CFBundleIdentifier</key><string>uk.co.tradingstack.slopmaker</string>
	<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
	<key>CFBundleName</key><string>Slop Maker</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>$version</string>
	<key>CFBundleVersion</key><string>${SLOP_MAKER_BUILD:-0}</string>
	<key>LSApplicationCategoryType</key><string>public.app-category.developer-tools</string>
	<key>LSMinimumSystemVersion</key><string>13.0</string>
	<key>NSHighResolutionCapable</key><true/>
	<key>NSMicrophoneUsageDescription</key><string>So you can speak instead of typing. Your voice is turned into text on this Mac and isn’t sent anywhere.</string>
</dict>
</plist>
PLIST

if [ -n "${SIGN_IDENTITY:-}" ]; then
  codesign --force --options runtime --timestamp --sign "$SIGN_IDENTITY" "$app/Contents/MacOS/slop-hear"
  codesign --force --options runtime --timestamp --entitlements mac/entitlements.plist --sign "$SIGN_IDENTITY" "$app"
else
  echo "No Developer ID given: signed ad hoc. macOS will ask before opening a downloaded copy the first time."
  codesign --force --sign - "$app/Contents/MacOS/slop-hear"
  codesign --force --sign - "$app"
fi
codesign --verify --deep --strict "$app"

notarise() {
  [ -n "${SIGN_IDENTITY:-}" ] && [ -n "${NOTARY_KEY_FILE:-}" ] && [ -n "${NOTARY_KEY_ID:-}" ] && [ -n "${NOTARY_ISSUER:-}" ] || return 0
  xcrun notarytool submit "$1" --key "$NOTARY_KEY_FILE" --key-id "$NOTARY_KEY_ID" --issuer "$NOTARY_ISSUER" --wait
  xcrun stapler staple "$2"
}
zip=build/slop-maker-mac.zip
rm -f "$zip" build/Slop-Maker.dmg
ditto -c -k --keepParent "$app" "$zip"
notarise "$zip" "$app"
rm -f "$zip"
ditto -c -k --keepParent "$app" "$zip"

mkdir -p build/stage
ditto "$app" "build/stage/Slop Maker.app"
ln -s /Applications build/stage/Applications
hdiutil create -volname "Slop Maker" -srcfolder build/stage -fs HFS+ -format UDZO -ov build/Slop-Maker.dmg >/dev/null
[ -z "${SIGN_IDENTITY:-}" ] || codesign --force --timestamp --sign "$SIGN_IDENTITY" build/Slop-Maker.dmg
notarise build/Slop-Maker.dmg build/Slop-Maker.dmg
rm -rf build/stage build/icon.iconset
ls -la "$zip" build/Slop-Maker.dmg
