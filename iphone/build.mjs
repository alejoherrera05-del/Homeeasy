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
    html=html.replace(/Cuando el modelo esté listo,[^<]+/,'Ingresa tus medidas y apunta a la ventana. Puedes ajustar la posición arrastrando.')
      .replace('id="ar-button"', 'id="ar-button" aria-describedby="placement-note"')
      .replace('Ver en mi espacio','Colocar en mi ventana')
      .replace('<div class="viewer-footer">','<p id="placement-note" class="viewer-caption" role="status"></p><div class="viewer-footer">')
      .replace('id="viewer"', 'id="viewer" ar-usdz-max-texture-size="1024"')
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
  writeFileSync('www/'+name,html.replace(/<head[^>]*>/i,'$&<script src="avisos.js"></script><script src="iphone.js"></script>'))
}
cpSync('iphone.js','www/iphone.js')
cpSync('avisos.js','www/avisos.js')
