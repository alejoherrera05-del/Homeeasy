#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -sdk iphoneos -derivedDataPath "$PWD/build" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
cd build
stage=$(mktemp -d "$PWD/package.XXXXXX")
mkdir "$stage/Payload"
ditto Build/Products/Release-iphoneos/App.app "$stage/Payload/App.app"
cd "$stage"
app=Payload/App.app
test "$(plutil -extract DTPlatformName raw "$app/Info.plist")" = iphoneos
xcrun lipo "$app/App" -verify_arch arm64
test -s "$app/public/index.html"
test -s "$app/public/iphone.js"
ditto -c -k --norsrc --keepParent Payload ../Hommy.ipa
unzip -tq ../Hommy.ipa
shasum -a 256 ../Hommy.ipa
