#!/bin/bash
# Makes the program that lets the app use Apple's own speech recognition: build.sh <where to put it>
# It needs Xcode 26 or newer. It only starts on macOS 26 or newer, and the app goes without it elsewhere.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
made=()
for arch in arm64 x86_64; do
  xcrun swiftc -O -swift-version 5 -target "$arch-apple-macos26.0" "$here/main.swift" -o "$1.$arch"
  made+=("$1.$arch")
done
lipo -create "${made[@]}" -output "$1"
rm "${made[@]}"
