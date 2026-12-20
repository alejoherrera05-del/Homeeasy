set -eu
python3 -c "from pathlib import Path; p=Path('ios/App/App/SceneDelegate.swift'); p.write_text(p.read_text().replace('timeInterval: 10, repeats: false', 'timeInterval: 45, repeats: false'))"
cp qa/notification.swift ios/App/
ruby -rxcodeproj -e 'puts Xcodeproj::VERSION' || gem install xcodeproj --user-install --no-document
ruby qa/add-tests.rb
mkdir -p build/capturas
xcodebuild -project ios/App/App.xcodeproj -scheme HommyTests -destination "platform=iOS Simulator,id=$(cat build/iphone-id)" -parallel-testing-enabled NO -derivedDataPath "$PWD/build" -resultBundlePath "$PWD/result.xcresult" test || failed=1
xcrun xcresulttool export attachments --path result.xcresult --output-path build/capturas
exit "${failed:-0}"
