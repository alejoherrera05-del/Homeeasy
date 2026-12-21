const fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8')
for(const n of ['homeeasy-auth.js','homeeasy-auth-config.js'])fs.writeFileSync('www/'+n,'// Local QA adapter is loaded before the page.')
for(const n of fs.readdirSync('www').filter(n=>n.endsWith('.html'))){
 const p='www/'+n
 fs.writeFileSync(p,read(p).replace(/<head[^>]*>/i,'$&<script src="local-data.js"></script><script src="tour.js"></script>'))
}
for(const [from,to] of [['data','local-data'],['run','tour']])fs.copyFileSync('qa/tour/'+from+'.js','www/'+to+'.js')
if(process.env.RUNNER_OS==='macOS'){
 const p='ios/App/App/SceneDelegate.swift'
 fs.writeFileSync(p,read(p).replace('["status",','["qaFrame", "status",').replace('    @objc func status(',read('qa/tour/bridge.swift')+'\n    @objc func status('))
}
