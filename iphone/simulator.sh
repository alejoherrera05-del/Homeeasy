#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$1" == build ]]; then
  xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$PWD/build" \
    ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=NO build
  exit
fi
if [[ "$1" == boot ]]; then
device=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
devices=json.load(sys.stdin)["devices"]
phones=[(tuple(map(int,r.split("iOS-")[-1].split("-"))),d["name"],d["udid"]) for r in devices if ".iOS-" in r for d in devices[r] if d["name"].startswith("iPhone")]
if not phones: sys.exit("No hay simuladores de iPhone disponibles")
choice=min(phones,key=lambda p:(p[1]!="iPhone 16 Pro Max",p[1]!="iPhone 17 Pro Max",p[1]))
print(choice,file=sys.stderr)
print(choice[2])')
  echo "$device" > build/iphone-id
  xcrun simctl boot "$device"
  xcrun simctl bootstatus "$device"
  exit
fi
device=$(cat build/iphone-id)
app=build/Build/Products/Debug-iphonesimulator/App.app
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
xcrun simctl install "$device" "$app"
mkdir -p build/capturas
xcrun simctl launch "$device" "$bundle" -hommy.lock YES
sleep 12
xcrun simctl io "$device" screenshot "build/capturas/bloqueo.png"
xcrun simctl terminate "$device" "$bundle" || true
pid=$(xcrun simctl launch "$device" "$bundle" | awk '{print $NF}')
capture() {
  sleep "$1"
  xcrun simctl io "$device" screenshot "build/capturas/$2.png"
}
capture 19 acceso
kill -0 "$pid"
capture 28 permiso
