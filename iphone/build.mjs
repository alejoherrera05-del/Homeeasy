import {cpSync, readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync} from 'node:fs'
rmSync('www',{recursive:true,force:true})
mkdirSync('www')
for (const dir of ['assets','hommy-frames','production','products','clientes-prueba'])
  cpSync('../'+dir,'www/'+dir,{recursive:true,filter:path=>!path.split('/').at(-1).startsWith('.')})
for(const name of readdirSync('..')){
  if (/\.(js|css|png|jpe?g|webmanifest)$/i.test(name)) cpSync('../'+name,'www/'+name)
  if (!name.endsWith('.html')) continue
  let html=readFileSync('../'+name,'utf8')
  if (name==='login.html'){
    // Deja que el usuario decida cuándo abrir el teclado del iPhone.
    html=html.replace('setTimeout(()=>passwordInput.focus(),120)','')
    .replace('<div class="options">', `<label class="remember" style="display:flex;gap:8px;margin:12px 0"><input type="checkbox" id="iphone-face">Mantener mi sesión con Face ID</label><div class="options">`)
    .replace('await auth.signIn(email,password,{remember:rememberInput.checked});', 'const keep=await window.prepareFaceSession();await auth.signIn(email,password,{remember:keep||rememberInput.checked});')
  }
  if(name==='ar-homeeasy-v3.html'){
    html=html.replace('<div class="controls-body">', `<div class="controls-body">
      <div class="section"><button type="button" id="iphone-depth" class="ar-button">Medir con LiDAR</button>
      <p class="product-copy" id="iphone-depth-note" role="status">Medidas aproximadas. Comprueba con cinta antes de fabricar.</p></div>`)
  }
  if (name==='calendario.html'){
    const saves=/localStorage\.setItem\(["']CACHE_EVENTOS["'], JSON\.stringify\(eventosGlobales\)\);/g
    if (html.match(saves)?.length !== 6) throw Error('Revisar la integración de agenda')
    html=html.replace(saves,'$& window.actualizarAvisos?.(eventosGlobales);')
  }
  if(name==='configuracion.html'){
    const anchor='id="panel-seguridad" data-panel="seguridad">'
    if(!html.includes(anchor)) throw Error('Revisar el panel de seguridad')
    html=html.replace(anchor,anchor+readFileSync('settings.html','utf8'))
  }
  writeFileSync('www/'+name,html.replace(/<head[^>]*>/i,'$&<script src="iphone.js"></script>'))
}
cpSync('iphone.js','www/iphone.js')
