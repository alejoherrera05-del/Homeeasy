#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
device=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
devices=json.load(sys.stdin)["devices"]
phones=[(tuple(map(int,r.split("iOS-")[-1].split("-"))),d["name"],d["udid"]) for r in devices if ".iOS-" in r for d in devices[r] if d["name"].startswith("iPhone")]
if not phones: sys.exit("No hay simuladores de iPhone disponibles")
print(max(phones)[2])')
xcrun simctl bootstatus "$device" -b
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -destination "platform=iOS Simulator,id=$device" -derivedDataPath "$PWD/build" build
app=build/Build/Products/Debug-iphonesimulator/App.app
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
xcrun simctl install "$device" "$app"
mkdir -p build/capturas
pid=$(xcrun simctl launch "$device" "$bundle" | awk '{print $NF}')
for n in 1 2 3; do
  sleep 5
  kill -0 "$pid"
  xcrun simctl io "$device" screenshot "build/capturas/inicio-$n.png"
done
