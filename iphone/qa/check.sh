set -eu
if [ -f qa/tour/run.js ]; then
  cp ios/App/App/SceneDelegate.swift build/SceneDelegate.swift
  bash qa/tour/check.sh
  device=$(cat build/iphone-id)
  bundle=$(plutil -extract CFBundleIdentifier raw build/Build/Products/Debug-iphonesimulator/App.app/Info.plist)
  xcrun simctl terminate "$device" "$bundle" || true
  xcrun simctl launch "$device" "$bundle" -hommy.lock YES
  sleep 8
  xcrun simctl io "$device" screenshot --type=jpeg build/capturas/53-bloqueo.jpg
  xcrun simctl uninstall "$device" "$bundle"
  cp build/SceneDelegate.swift ios/App/App/SceneDelegate.swift
  node build.mjs
  node -e "const fs=require('fs'),f='www/avisos.js';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('setAlerts,changes,reminders}', 'setAlerts,changes,reminders,milestone,salesSummary}'))"
  cat simulator-captures.js >> www/iphone.js
  npx cap copy ios
fi
cp qa/notification.swift ios/App/
ruby -rxcodeproj -e 'puts Xcodeproj::VERSION' || gem install xcodeproj --user-install --no-document
ruby qa/add-tests.rb
mkdir -p build/capturas
xcodebuild -project ios/App/App.xcodeproj -scheme HommyTests -destination "platform=iOS Simulator,id=$(cat build/iphone-id)" -parallel-testing-enabled NO -derivedDataPath "$PWD/build" -resultBundlePath "$PWD/result.xcresult" test || failed=1
xcrun xcresulttool export attachments --path result.xcresult --output-path build/alerts
cp -R build/alerts build/capturas/
exit "${failed:-0}"
