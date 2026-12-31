#!/bin/bash
# Makes maker/build/Slop-Maker-Setup.exe. Runs on Windows, in Git Bash, with Rust and Node installed.
# A release sets SLOP_MAKER_VERSION, SLOP_MAKER_BUILD (when it is made, yyyyMMddHHmm) and
# SLOP_MAKER_PUBLIC_KEY. A build without them does not update itself.
set -e
cd "$(dirname "$0")"
version=${SLOP_MAKER_VERSION:-$(tr -d '[:space:]' < ../VERSION)}
[ -d node_modules/rcedit ] || npm ci --no-audit --no-fund
mkdir -p ../build
(cd .. && cargo build --release --locked ${FEATURES:+--features "$FEATURES"})
node ../licences.mjs x86_64-pc-windows-msvc
cp ../target/release/slop-maker.exe ../build/slop-maker.exe
# The icon and version that Explorer, the taskbar and Task Manager show.
node_modules/rcedit/bin/rcedit-x64.exe ../build/slop-maker.exe --set-icon ../assets/icon.ico --set-file-version "$version" --set-product-version "$version" \
  --set-version-string ProductName "Slop Maker" --set-version-string FileDescription "Slop Maker" --set-version-string CompanyName "Trading Stack Limited"
"$(find node_modules/innosetup -iname iscc.exe | head -1)" -Q "-DVersion=$version" slop-maker.iss
ls -la ../build/Slop-Maker-Setup.exe
