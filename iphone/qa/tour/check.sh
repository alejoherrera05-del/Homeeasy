set -euo pipefail
node build.mjs
node qa/tour/prepare.cjs
npx cap copy ios
bash simulator.sh build
device=$(cat build/iphone-id)
app=build/Build/Products/Debug-iphonesimulator/App.app
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
xcrun simctl install "$device" "$app"
dir=$(xcrun simctl get_app_container "$device" "$bundle" data)
mkdir -p build/capturas
xcrun simctl launch "$device" "$bundle"
python3 - "$dir/Documents/frame.json" "$device" <<'PY'
import sys,time,json,subprocess,pathlib,re
flag=pathlib.Path(sys.argv[1])
out=pathlib.Path('build/capturas')
for i in range(65):
 end=time.time()+180
 while not flag.exists():
  if time.time()>end:
   subprocess.run(['xcrun','simctl','io',sys.argv[2],'screenshot',str(out/'timeout.png')])
   raise SystemExit('Timeout')
  time.sleep(.2)
 r=json.loads(flag.read_text());name=r['id']; print(name,r['overflow'],r['errors'],flush=True)
 assert re.fullmatch('[A-Za-z0-9_-]+',name)
 if name=='fin':break
 subprocess.run(['xcrun','simctl','io',sys.argv[2],'screenshot','--type=jpeg',str(out/(name+'.jpg'))],check=True)
 (out/(name+'.json')).write_text(json.dumps(r,ensure_ascii=False))
 flag.unlink()
else:raise SystemExit('Tour incomplete')
PY
